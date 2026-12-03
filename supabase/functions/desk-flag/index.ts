// My desk (Kai, 27 Nov 2026; built 3 Dec 2026; 0273): Claude reads Kai's new
// unread emails and unread Beeper chats and flags the pressing ones with a
// one-line reason (deadline, money, safety, someone waiting on him).
// Called by desk_sync after each Apps Script post, and every 5 minutes by
// pg_cron `desk-flag` (new chats arrive without a sync). verify_jwt off: it
// only ever reads what hasn't been flagged yet (desk_flag_queue), so calling
// it again costs nothing.

import { createClient } from "npm:@supabase/supabase-js@2";

type Email = {
  id: string;
  from: string | null;
  fromEmail: string | null;
  subject: string | null;
  snippet: string | null;
  at: string;
};
type Chat = {
  id: string;
  title: string;
  network: string | null;
  unread: number;
  tag: string | null;
  messages: { from: string | null; text: string | null; at: string }[];
  preview: string | null;
};
type Item = { user_id: string; emails: Email[]; chats: Chat[] };
type Verdict = { id: string; pressing: boolean; reason?: string };

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const clip = (s: string | null | undefined, n: number) =>
  (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

const TAGS: Record<string, string> = {
  organiser: "a regional organiser Kai supports",
  team: "the We The Free staff team",
  local: "Kai's local Sydney team",
};

function prompt(emails: Email[], chats: Chat[], now: string) {
  const e = emails
    .map(
      (m) =>
        `[email ${m.id}] ${m.at}\nFrom: ${clip(m.from, 80)} <${clip(m.fromEmail, 80)}>\nSubject: ${clip(m.subject, 160)}\n${clip(m.snippet, 500)}`,
    )
    .join("\n\n");
  const c = chats
    .map((ch) => {
      const lines = ch.messages.length
        ? ch.messages
            .map((m) => `  ${clip(m.from, 40) || "Them"}: ${clip(m.text, 300)}`)
            .join("\n")
        : ch.preview
          ? `  Latest: ${clip(ch.preview, 300)}`
          : "  (no message text available)";
      return `[chat ${ch.id}] ${clip(ch.title, 80)} (${ch.network ?? "chat"}, ${ch.unread} unread${ch.tag && TAGS[ch.tag] ? `, ${TAGS[ch.tag]}` : ""})\n${lines}`;
    })
    .join("\n\n");

  return `You're helping Kai McBeth, community manager at We The Free (a grassroots animal rights movement; he runs WTF Sydney and supports organisers across Oceania). It is now ${now}. Below are his unread emails and unread chats. Decide which ones are pressing: things he should deal with today.

Pressing means at least one of:
- a deadline soon (today, tomorrow, this week) or something time-sensitive
- money: payments, invoices, grants, refunds, bank details, donations
- safety or wellbeing: someone hurt, unsafe, in distress, an incident, police, harassment
- a real person waiting on him personally for an answer or decision

Not pressing: newsletters, marketing, notifications, automated emails, receipts that need nothing, group chatter, FYIs, thanks, things that can wait a few days. When unsure, say not pressing. Only use what's written; don't guess.

For every item give a verdict. For pressing ones, a reason: one short line under 12 words, plain Australian English, saying what's needed (e.g. "Venue needs an answer by Friday", "Grant payment details requested", "Ruben is waiting on your OK"). No dashes.

${e ? `EMAILS\n\n${e}\n\n` : ""}${c ? `CHATS\n\n${c}` : ""}

Answer by calling the verdicts tool with every id.`;
}

async function judge(key: string, item: Item, now: string) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
      max_tokens: 4000,
      messages: [{ role: "user", content: prompt(item.emails, item.chats, now) }],
      tools: [
        {
          name: "verdicts",
          description: "Return a verdict for every email and chat.",
          input_schema: {
            type: "object",
            properties: {
              emails: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    pressing: { type: "boolean" },
                    reason: { type: "string" },
                  },
                  required: ["id", "pressing"],
                },
              },
              chats: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    pressing: { type: "boolean" },
                    reason: { type: "string" },
                  },
                  required: ["id", "pressing"],
                },
              },
            },
            required: ["emails", "chats"],
          },
        },
      ],
      tool_choice: { type: "auto" },
    }),
  });
  if (!res.ok) {
    console.error("anthropic", res.status, await res.text());
    return null;
  }
  const out = await res.json();
  const used = (out.content ?? []).find(
    (c: { type?: string }) => c.type === "tool_use",
  )?.input as { emails?: Verdict[]; chats?: Verdict[] } | undefined;
  if (!used) {
    console.error("no tool call", out.stop_reason);
    return null;
  }
  // Anything it skipped counts as not pressing, so it isn't asked again.
  const fill = (ids: string[], got: Verdict[] = []) => {
    const by = new Map(got.map((v) => [v.id, v]));
    return ids.map(
      (id) => by.get(id) ?? { id, pressing: false, reason: "" },
    );
  };
  return {
    emails: fill(
      item.emails.map((e) => e.id),
      used.emails,
    ),
    chats: fill(
      item.chats.map((c) => c.id),
      used.chats,
    ),
  };
}

Deno.serve(async (req) => {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "no ANTHROPIC_API_KEY" }, 500);
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  let only: string | null = null;
  try {
    only = ((await req.json()) as { user?: string }).user ?? null;
  } catch {
    // cron sends {}
  }

  const { data, error } = await supabase.rpc("desk_flag_queue");
  if (error) return json({ error: error.message }, 500);
  const queue = ((data ?? []) as Item[]).filter(
    (q) => !only || q.user_id === only,
  );
  const now = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date());

  const done: Record<string, { emails: number; chats: number }> = {};
  for (const item of queue) {
    const v = await judge(key, item, now);
    if (!v) continue;
    const { error: e } = await supabase.rpc("desk_save_flags", {
      p_user: item.user_id,
      p_emails: v.emails,
      p_chats: v.chats,
    });
    if (e) console.error("save", e.message);
    done[item.user_id] = { emails: v.emails.length, chats: v.chats.length };
  }
  return json({ ok: true, done });
});

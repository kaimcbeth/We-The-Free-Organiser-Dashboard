// My desk (Kai, 27 Nov 2026; built 3 Dec 2026; 0273): Claude reads Kai's new
// unread emails and unread Beeper chats and flags the pressing ones with a
// one-line reason (deadline, money, safety, someone waiting on him).
// v11 (9 Dec 2026, Kai: Ruben confirming Friday's call was "not pressing"):
// confirmations and acceptances with nothing left to do are never pressing.
// v10 (8 Dec 2026): gists are the only thing the desk shows for an email
// (Kai: "just a clear summary"), so up to 18 words with the key detail.
// v7 (7 Dec 2026, 0287): also a one-line gist for every item ("a brief
// preview … a summary of the message"), shown on the desk rows.
// Called by desk_sync after each Apps Script post, and every 5 minutes by
// pg_cron `desk-flag` (new chats arrive without a sync). verify_jwt off: it
// only ever reads what hasn't been flagged yet (desk_flag_queue), so calling
// it again costs nothing.
// v8 (7 Dec 2026, Kai: "$10 … got used up super quickly"): runs on Claude
// Haiku (DESK_FLAG_MODEL, not ANTHROPIC_MODEL, which is Opus for writing),
// with thinking off; stamps desk_links.flag_run_at before each run and
// flag_fail_at when the API fails, which desk_flag_queue uses to wait 3 min
// between runs and 30 min after a failure (0291).

import { createClient } from "npm:@supabase/supabase-js@2";
import { personalWho, whoIs, type Who } from "./who.ts";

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
type Verdict = {
  id: string;
  pressing: boolean;
  reason?: string;
  gist?: string;
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const clip = (s: string | null | undefined, n: number) =>
  (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

function prompt(emails: Email[], chats: Chat[], now: string, who: Who) {
  const TAGS = who.tags;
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

  return `You're helping ${who.intro}. It is now ${now}. Below are ${who.first}'s unread emails and unread chats. Decide which ones are pressing: things ${who.first} should deal with today.

Pressing means at least one of:
- a deadline soon (today, tomorrow, this week) or something time-sensitive
- money: payments, invoices, grants, refunds, bank details, donations
- safety or wellbeing: someone hurt, unsafe, in distress, an incident, police, harassment
- a real person waiting on ${who.first} personally for an answer or decision

Not pressing: newsletters, marketing, notifications, automated emails, receipts that need nothing, group chatter, FYIs, thanks, things that can wait a few days. Also never pressing: confirmations, acceptances and acknowledgements where nothing is left for ${who.first} to do (e.g. "See you Friday", someone accepting a meeting or call invite, "Got it, thanks", a thumbs up or a reaction). An upcoming meeting or deadline alone doesn't make it pressing: only an open question or request does. Ask yourself "what does ${who.first} have to do?": if the honest answer is nothing, it isn't pressing. When unsure, say not pressing. Only use what's written; don't guess.

For every item give a gist: a clear one-sentence summary (under 18 words) of what they want or are telling ${who.first}, with the key detail (what, when, how much), not a copy of the message or its subject line (e.g. "Asking if Saturday's picnic is still on and whether to bring chairs", "Sharing 40 photos from Sunday's potluck", "Newsletter about a Melbourne protest on 14 December"). For emails this is all ${who.first} sees on the desk, so make it stand on its own. Write it about them, plain Australian English, no dashes.

For every item give a verdict. For pressing ones, a reason: one short line under 12 words, plain Australian English, saying what ${who.first} has to do (e.g. "Venue needs an answer by Friday", "Grant payment details requested", "Ruben is waiting on your OK"). No dashes.

${e ? `EMAILS\n\n${e}\n\n` : ""}${c ? `CHATS\n\n${c}` : ""}

Answer by calling the verdicts tool with every id.`;
}

async function judge(key: string, item: Item, now: string, who: Who) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: Deno.env.get("DESK_FLAG_MODEL") ?? "claude-haiku-5-5",
      max_tokens: 4000,
      thinking: { type: "disabled" },
      messages: [
        { role: "user", content: prompt(item.emails, item.chats, now, who) },
      ],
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
                    gist: { type: "string" },
                  },
                  required: ["id", "pressing", "gist"],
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
                    gist: { type: "string" },
                  },
                  required: ["id", "pressing", "gist"],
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
      (id) => by.get(id) ?? { id, pressing: false, reason: "", gist: "" },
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
    await supabase
      .from("desk_links")
      .update({ flag_run_at: new Date().toISOString() })
      .eq("user_id", item.user_id);
    // Personal desks (0309) are judged as the person's personal life.
    const { data: dw } = await supabase.rpc("desk_who_for", {
      p_user: item.user_id,
    });
    const who = dw?.personal
      ? personalWho(dw.name)
      : await whoIs(supabase, item.user_id);
    const v = await judge(key, item, now, who);
    if (!v) {
      await supabase
        .from("desk_links")
        .update({ flag_fail_at: new Date().toISOString() })
        .eq("user_id", item.user_id);
      continue;
    }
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

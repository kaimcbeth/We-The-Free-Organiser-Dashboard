// My desk: a suggested reply for an open chat (Kai, 4 Dec 2026: "ai basic
// autoreplies … in grey text that you can hit enter or space and put them in
// the chat and then hit enter to send"). Returns one short reply in Kai's
// voice from the chat's recent messages. Nothing is sent from here: the desk
// shows it as grey text, Kai accepts it with Tab, then sends it himself.
// God accounts only (the desk is God only). verify_jwt on.
// Needs ANTHROPIC_API_KEY; optional DESK_REPLY_MODEL (default Sonnet).
//
// v2 (Kai, 4 Dec 2026: "upload lots of examples of my voice to tune the
// auto-replies … show how much it changes depending on how many examples"):
// reads Kai's own examples from desk_voice (own rows), picks the ones most
// like the message being answered plus the most recent, and shows them to
// the model. {preview: {message}} answers a made-up message with 0, 10, 50
// and all the examples, for the My voice menu.
//
// v3 (Kai, 6 Dec 2026: "reply to emails in my desk … write what I want like
// 'tell neil I'll forward his email to our eu rsl' and then it actually
// writes out a polished response like it does in gmail"): {email: {msg,
// instruction, draft?}} writes the email reply from Kai's note (or changes
// `draft` as the note asks). Nothing is sent from here either: the desk
// queues it in desk_outbox and Kai's desk script sends it from Gmail.
//
// v4 (Kai, 7 Dec 2026: "a greyed out suggested autofill for emails same as
// we do for the messages", and CC/forward): {email: {msg, suggest: true}}
// guesses a reply with no note ("" when none is needed);
// {email: {msg, instruction, forward: "to"}} writes a note for a forward.

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const clip = (s: string | null | undefined, n: number) =>
  (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

type Example = {
  prompt: string | null;
  body: string;
  sent_at: string | null;
  hash: string;
};

const words = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[a-z\u00c0-\u024f']{3,}/g) ?? []).filter(
      (w) => !STOP.has(w),
    ),
  );
const STOP = new Set(
  "the and for you are but not all can her was one our out has have this that with what when your from they will just about there their would could should been were them then than into its it's i'm don't".split(
    " ",
  ),
);

// Up to `max` examples: the closest to what's being answered, then the
// most recent.
function pick(pool: Example[], about: string, max = 80): Example[] {
  if (pool.length <= max) return pool;
  const want = words(about);
  const scored = pool
    .map((e, i) => {
      const have = words(`${e.prompt ?? ""} ${e.body}`);
      let hit = 0;
      for (const w of want) if (have.has(w)) hit++;
      return { e, i, score: want.size ? hit / Math.sqrt(have.size + 4) : 0 };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.round(max * 0.6));
  const chosen = new Set(scored.map((x) => x.e.hash));
  const recent = [...pool]
    .sort((a, b) => (b.sent_at ?? "").localeCompare(a.sent_at ?? ""))
    .filter((e) => !chosen.has(e.hash))
    .slice(0, max - chosen.size);
  return [...scored.map((x) => x.e), ...recent];
}

function examplesText(list: Example[]) {
  if (!list.length) return "";
  return `Real examples of how Kai writes (the message he was answering, then his reply):

${list
  .map(
    (e) =>
      `${e.prompt ? `Them: ${clip(e.prompt, 300)}\n` : ""}Kai: ${e.body.slice(0, 500)}`,
  )
  .join("\n---\n")}

Copy Kai's style from these examples: length, capitals, punctuation, emoji, greetings, sign-offs, the words he uses. They beat any general guidance below about style.

`;
}

async function ask(key: string, prompt: string, maxTokens = 300) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: Deno.env.get("DESK_REPLY_MODEL") ?? "claude-sonnet-5-5",
      max_tokens: maxTokens,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    console.error(res.status, await res.text());
    return null;
  }
  const out = await res.json();
  const text = (out.content ?? [])
    .filter((c: { type: string }) => c.type === "text")
    .map((c: { text: string }) => c.text)
    .join("")
    .trim()
    .replace(/^["']|["']$/g, "");
  return text === "NONE" ? "" : text.slice(0, maxTokens > 300 ? 8000 : 1000);
}

const RULES = `Usually one or two short sentences, like a real text. Australian spelling. No em dashes. Don't promise things, dates or money Kai hasn't already agreed to; if it needs his decision, acknowledge and say he'll get back to them. Don't invent facts. Reply with only the message text, nothing else. If no reply is needed (e.g. the conversation has naturally ended), reply with exactly: NONE`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    });
    const {
      data: { user },
    } = await asUser.auth.getUser();
    if (!user) return json({ error: "Sign in first." }, 401);
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "Not set up." }, 500);

    const { data: me } = await asUser
      .from("organisers")
      .select("access")
      .eq("id", user.id)
      .maybeSingle();
    if (me?.access !== "god") return json({ error: "Not allowed." }, 403);

    const body = await req.json();

    // Kai's own examples (RLS: own rows), newest 3,000.
    const examples: Example[] = [];
    for (let page = 0; page < 3; page++) {
      const { data, error } = await asUser
        .from("desk_voice")
        .select("prompt, body, sent_at, hash")
        .order("sent_at", { ascending: false, nullsFirst: false })
        .range(page * 1000, page * 1000 + 999);
      if (error || !data?.length) break; // table not there yet = no examples
      examples.push(...(data as Example[]));
      if (data.length < 1000) break;
    }

    if (body?.preview) {
      const message = clip(body.preview.message, 600);
      if (!message) return json({ error: "No message." }, 400);
      // A fixed shuffle (by hash), so "10 examples" is a fair sample.
      const shuffled = [...examples].sort((a, b) =>
        a.hash.localeCompare(b.hash),
      );
      const counts = [...new Set([0, 10, 50, examples.length])].filter(
        (n) => n <= examples.length,
      );
      const replies = await Promise.all(
        counts.map(async (n) => {
          const used = pick(shuffled.slice(0, n), message);
          const reply = await ask(
            key,
            `${examplesText(used)}You're writing a suggested reply for Kai McBeth, community manager at We The Free (a grassroots animal rights movement; he runs WTF Sydney and supports organisers across Oceania). Someone has just sent him this:

Them: ${message}

Write the reply Kai would send. ${RULES}`,
          );
          return { n, used: used.length, reply: reply ?? "" };
        }),
      );
      return json({ total: examples.length, replies });
    }

    if (body?.email) {
      const msg = typeof body.email.msg === "string" ? body.email.msg : "";
      const instruction = clip(body.email.instruction, 1500);
      const draft =
        typeof body.email.draft === "string"
          ? body.email.draft.slice(0, 8000)
          : "";
      // suggest: a reply guessed with no note from Kai (grey text in the
      // empty box, like chats). forward: a short note on top of a forward.
      const suggest = body.email.suggest === true;
      const forwardTo =
        typeof body.email.forward === "string" ? clip(body.email.forward, 300) : "";
      if (!msg) return json({ error: "No email." }, 400);
      if (!suggest && !instruction && !draft)
        return json({ error: "Say what you want to tell them." }, 400);

      // Own row (RLS). `messages` arrives with email_replies.sql; before
      // that, the snippet is all there is.
      let row = await asUser
        .from("desk_emails")
        .select("from_name, from_email, subject, snippet, messages")
        .eq("msg_id", msg)
        .maybeSingle();
      if (row.error)
        row = await asUser
          .from("desk_emails")
          .select("from_name, from_email, subject, snippet")
          .eq("msg_id", msg)
          .maybeSingle();
      const e = row.data as {
        from_name: string | null;
        from_email: string | null;
        subject: string | null;
        snippet: string | null;
        messages?: { from?: string; at?: string; body?: string }[] | null;
      } | null;
      if (!e) return json({ error: "That email isn't on your desk." }, 404);

      const thread =
        Array.isArray(e.messages) && e.messages.length
          ? e.messages
              .map(
                (m) =>
                  `From: ${clip(m.from, 120)}\n\n${(m.body ?? "").slice(0, 6000)}`,
              )
              .join("\n\n---\n\n")
          : `From: ${e.from_name ?? ""} <${e.from_email ?? ""}>\n\n${e.snippet ?? ""}`;

      const prompt = `${examplesText(pick(examples, `${instruction} ${e.snippet ?? ""}`, 40))}You're writing an email reply for Kai McBeth, community manager at We The Free (a grassroots animal rights movement; he runs WTF Sydney and supports organisers across Oceania). The examples above are his chat messages: use them for his tone and words, but this is an email, so write in full sentences.

The email he's answering (subject "${clip(e.subject, 200)}"):

${thread}

${
  draft
    ? `Kai's current draft:\n\n${draft}\n\nChange the draft as Kai asks: "${instruction}". Keep everything else as it is.`
    : suggest
      ? `Kai hasn't said anything yet. Write the reply he'd most likely send: a short acknowledgement or answer using only what's in the email. If it needs his decision or facts he hasn't given, acknowledge it and say he'll get back to them. If the email needs no reply (newsletters, receipts, notifications, automated messages), reply with exactly: NONE`
      : forwardTo
        ? `Kai is forwarding this email to ${forwardTo}. What he wants to say to them, in his own quick words: "${instruction}"\n\nTurn that into the short note that goes on top of the forward (greet them by first name if the address gives it, else "Hi,"). Write to ${forwardTo}, not to the sender.`
        : `What Kai wants to say, in his own quick words: "${instruction}"\n\nTurn that into the reply he'd send.`
}

Rules: say what Kai asked for, nothing more. Don't add facts, dates, promises, offers or questions he didn't give. Greet them by first name (e.g. "Hi Neil,"), keep it warm, clear and short (usually 2 to 5 sentences), then sign off on its own line with something like "Cheers," and "Kai" underneath. Australian spelling. No em dashes. No subject line. Reply with only the email text.`;

      const reply = await ask(key, prompt, 1200);
      if (suggest) return json({ reply: reply ?? "" });
      if (!reply) return json({ error: "Couldn't write that just now." }, 502);
      return json({ reply });
    }

    const chatId = typeof body?.chat === "string" ? body.chat : "";
    if (!chatId) return json({ error: "No chat." }, 400);

    // Own rows only (RLS), newest 30, oldest first.
    const [{ data: chat }, { data: rows }] = await Promise.all([
      asUser
        .from("beeper_chats")
        .select("title, network, tag, chat_type")
        .eq("chat_id", chatId)
        .maybeSingle(),
      asUser
        .from("beeper_messages")
        .select("sender_name, is_mine, body, has_attachment, sent_at")
        .eq("chat_id", chatId)
        .order("sent_at", { ascending: false })
        .limit(30),
    ]);
    const msgs = (rows ?? []).reverse();
    if (!msgs.length) return json({ reply: "" });
    // Nothing to answer when Kai spoke last.
    if (msgs[msgs.length - 1].is_mine) return json({ reply: "" });

    const who: Record<string, string> = {
      organiser: "a regional organiser Kai supports",
      team: "the We The Free staff team",
      local: "Kai's local Sydney team",
    };
    const lines = msgs
      .map(
        (m) =>
          `${m.is_mine ? "Kai" : clip(m.sender_name, 40) || "Them"}: ${clip(m.body, 600) || (m.has_attachment ? "[attachment]" : "")}`,
      )
      .join("\n");

    const about = msgs
      .filter((m) => !m.is_mine)
      .slice(-3)
      .map((m) => m.body ?? "")
      .join(" ");
    const prompt = `${examplesText(pick(examples, about))}You're writing a suggested reply for Kai McBeth, community manager at We The Free (a grassroots animal rights movement; he runs WTF Sydney and supports organisers across Oceania). This is his ${clip(chat?.network, 30) || "chat"} ${chat?.chat_type === "group" ? "group chat" : "chat"} "${clip(chat?.title, 80)}"${chat?.tag && who[chat.tag] ? ` with ${who[chat.tag]}` : ""}.

${lines}

Write the next message Kai would send. Match how Kai writes. ${RULES}`;

    const reply = await ask(key, prompt);
    if (reply === null) return json({ error: "No suggestion right now." }, 502);
    return json({ reply });
  } catch (e) {
    console.error(e);
    return json({ error: "No suggestion right now." }, 500);
  }
});

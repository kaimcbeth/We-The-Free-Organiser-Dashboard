// My desk: a suggested reply for an open chat (Kai, 4 Dec 2026: "ai basic
// autoreplies … in grey text that you can hit enter or space and put them in
// the chat and then hit enter to send"). Returns one short reply in Kai's
// voice from the chat's recent messages. Nothing is sent from here: the desk
// shows it as grey text, Kai accepts it with Tab, then sends it himself.
// God, Community Managers and RSLs (0280; v5, 7 Dec 2026: prompts use the
// person's own name and role from who.ts). verify_jwt on.
// Needs ANTHROPIC_API_KEY; optional DESK_REPLY_MODEL (default Sonnet).
//
// v8 (7 Dec 2026): learns from sent replies (desk_voice.how) and ratings
// (desk_voice_feedback); see WEIGHT and feedbackText.
// v9 (7 Dec 2026): emails keep their own tone (emailExamplesText): sent
// emails set the style, chat examples only lend words, no emoji by default;
// feedback notes stay with their own kind (chat or email).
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
import { personalWho, whoIs, type Who } from "./who.ts";
import { linksText as hubLinks } from "./links.ts";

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
  source?: string;
  // v5: who wrote a reply sent from the desk (typed / edited / ai), or
  // "liked" for a suggestion rated "sounds like me". null = imported.
  how?: string | null;
};
type Feedback = {
  kind: string;
  prompt: string | null;
  suggestion: string;
  verdict: "good" | "bad";
  note: string | null;
};

// v5 (Kai, 7 Dec 2026: "learn from what i send … whether i write it myself
// or have an auto generation"): what Kai wrote or changed counts most,
// suggestions sent unchanged least (else the model just copies itself).
const WEIGHT: Record<string, number> = {
  edited: 1.6,
  typed: 1.4,
  liked: 1.2,
  ai: 0.5,
};
const weight = (e: Example) => WEIGHT[e.how ?? ""] ?? 1;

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
function pick(
  pool: Example[],
  about: string,
  max = 80,
  prefer?: string,
): Example[] {
  if (pool.length <= max) return pool;
  const want = words(about);
  const scored = pool
    .map((e, i) => {
      const have = words(`${e.prompt ?? ""} ${e.body}`);
      let hit = 0;
      for (const w of want) if (have.has(w)) hit++;
      const base = want.size ? hit / Math.sqrt(have.size + 4) : 0;
      return {
        e,
        i,
        score: base * weight(e) * (prefer && e.source === prefer ? 1.5 : 1),
      };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.round(max * 0.6));
  const chosen = new Set(scored.map((x) => x.e.hash));
  // Most recent, Kai's own words before suggestions he sent unchanged.
  const recent = [...pool]
    .sort(
      (a, b) =>
        Number(a.how === "ai") - Number(b.how === "ai") ||
        (b.sent_at ?? "").localeCompare(a.sent_at ?? ""),
    )
    .filter((e) => !chosen.has(e.hash))
    .slice(0, max - chosen.size);
  return [...scored.map((x) => x.e), ...recent];
}

function examplesText(list: Example[], K = "Kai") {
  if (!list.length) return "";
  return `Real examples of how ${K} writes (the message ${K} was answering, then ${K}'s reply):

${list
  .map(
    (e) =>
      `${e.prompt ? `Them: ${clip(e.prompt, 300)}\n` : ""}${K}: ${e.body.slice(0, 500)}`,
  )
  .join("\n---\n")}

Copy ${K}'s style from these examples: length, capitals, punctuation, emoji, greetings, sign-offs, the words ${K} uses. They beat any general guidance below about style.

`;
}

// Emails keep their own tone (Kai, 7 Dec 2026: "too many emojis in the
// email generation … tone separation between messaging and emailing"):
// sent emails set the style; chat messages only lend words and warmth.
function emailExamplesText(list: Example[], K = "Kai") {
  const mails = list.filter((e) => e.source === "hub_email");
  const chats = list.filter((e) => e.source !== "hub_email").slice(0, 15);
  const row = (e: Example) =>
    `${e.prompt ? `Them: ${clip(e.prompt, 300)}\n` : ""}${K}: ${e.body.slice(0, 500)}`;
  let out = "";
  if (mails.length)
    out += `Emails ${K} has sent (the email ${K} was answering, then ${K}'s reply):

${mails.map(row).join("\n---\n")}

Copy ${K}'s email style from these: length, greetings, sign-offs, punctuation, the words ${K} uses.

`;
  if (chats.length)
    out += `Some of ${K}'s chat messages (WhatsApp, Messenger), only to show ${K}'s warmth and everyday words. Chat is a different register: do NOT copy their emoji, slang, abbreviations, missing capitals or one-line bursts into the email:

${chats.map(row).join("\n---\n")}

`;
  return out;
}

// Suggestions Kai rated "doesn't sound like me", and every note he left.
function feedbackText(list: Feedback[], kind: string, K = "Kai") {
  const misses = list
    .filter((f) => f.verdict === "bad" && f.kind === kind)
    .slice(0, 12);
  const notes = [
    ...new Set(
      list
        .filter((f) => f.kind === kind)
        .map((f) => clip(f.note, 200))
        .filter(Boolean),
    ),
  ].slice(0, 25);
  if (!misses.length && !notes.length) return "";
  return `${
    misses.length
      ? `Earlier suggestions ${K} said do NOT sound like ${K} (don't write like these):

${misses
  .map(
    (f) =>
      `${f.prompt ? `Them: ${clip(f.prompt, 200)}\n` : ""}Suggested: ${clip(f.suggestion, 400)}${f.note ? `\nWhy not: ${clip(f.note, 200)}` : ""}`,
  )
  .join("\n---\n")}

`
      : ""
  }${
    notes.length
      ? `${K}'s own notes on how ${K} writes (follow these):
${notes.map((n) => `- ${n}`).join("\n")}

`
      : ""
  }`;
}

async function ask(
  key: string,
  prompt: string,
  maxTokens = 900,
  model?: string,
) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: model ?? Deno.env.get("DESK_REPLY_MODEL") ?? "claude-sonnet-5-5",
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
  if (text === "NONE") return "";
  // Never hand back a reply cut off mid-sentence: if the model ran out of
  // room, keep only the complete sentences (or nothing).
  if (out.stop_reason === "max_tokens") {
    console.warn("desk-reply hit max_tokens", maxTokens);
    const end = Math.max(
      text.lastIndexOf(". "),
      text.lastIndexOf("! "),
      text.lastIndexOf("? "),
      text.lastIndexOf("\n"),
    );
    return end > 40 ? text.slice(0, end + 1).trim() : "";
  }
  return text.slice(0, 8000);
}

const rules = (K: string, personal = false) =>
  `Usually one or two short sentences, like a real text, but answer every question in their latest message (a few short sentences if there are several). ${personal ? `Where you don't know something they ask, say ${K} will check or get back to them` : `Where something they ask for isn't in the links you were given or the Hub, say so plainly (e.g. "those aren't in the Hub yet, I'll send them through")`} rather than skipping it. Always finish the message. Australian spelling. No em dashes. Don't promise things, dates or money ${K} hasn't already agreed to; if it needs ${K}'s decision, acknowledge and say ${K} will get back to them. Don't invent facts. Reply with only the message text, nothing else. If no reply is needed (e.g. the conversation has naturally ended), reply with exactly: NONE`;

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

    // v16 (0309): personal desks too, written as the person in their
    // personal life, with no Hub links or WTF context.
    const { data: dw, error: dwError } = await asUser.rpc("desk_who");
    let allowed = !!dw?.allowed;
    if (dwError) {
      // Before 0309.
      const { data } = await asUser
        .from("organisers")
        .select("id")
        .eq("id", user.id)
        .or(
          "access.in.(god,community_manager,regional_lead),lead_region_id.not.is.null",
        )
        .maybeSingle();
      allowed = !!data;
    }
    if (!allowed) return json({ error: "Not allowed." }, 403);
    const who: Who = dw?.personal
      ? personalWho(dw.name)
      : await whoIs(asUser, user.id);
    const K = who.first;
    const RULES = rules(K, !!who.personal);
    const linksText: typeof hubLinks = (...args) =>
      who.personal ? Promise.resolve("") : hubLinks(...args);

    const body = await req.json();

    // Kai's own examples (RLS: own rows), newest 3,000.
    const examples: Example[] = [];
    for (let page = 0; page < 3; page++) {
      const { data, error } = await asUser
        .from("desk_voice")
        .select("prompt, body, sent_at, hash, source, how")
        .order("sent_at", { ascending: false, nullsFirst: false })
        .range(page * 1000, page * 1000 + 999);
      if (error || !data?.length) break; // table not there yet = no examples
      examples.push(...(data as Example[]));
      if (data.length < 1000) break;
    }
    if (!examples.length) {
      // Before 0282 (no `how` column yet).
      const { data } = await asUser
        .from("desk_voice")
        .select("prompt, body, sent_at, hash")
        .order("sent_at", { ascending: false, nullsFirst: false })
        .limit(3000);
      examples.push(...((data ?? []) as Example[]));
    }

    // Kai's ratings of earlier suggestions (newest 80). Liked ones become
    // examples; misses and notes steer away.
    const { data: fb } = await asUser
      .from("desk_voice_feedback")
      .select("kind, prompt, suggestion, verdict, note")
      .order("created_at", { ascending: false })
      .limit(80);
    const feedback = (fb ?? []) as Feedback[];
    for (const f of feedback)
      if (f.verdict === "good")
        examples.push({
          prompt: f.prompt,
          body: f.suggestion,
          sent_at: null,
          hash: `fb:${f.suggestion.slice(0, 60)}`,
          source: f.kind === "email" ? "hub_email" : "hub_chat",
          how: "liked",
        });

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
            `${examplesText(used, K)}You're writing a suggested reply for ${who.intro}. Someone has just sent ${K} this:

Them: ${message}

Write the reply ${K} would send. ${RULES}`,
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
        typeof body.email.forward === "string"
          ? clip(body.email.forward, 300)
          : "";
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

      const about = `${instruction} ${e.snippet ?? ""}`;
      const prompt = `${emailExamplesText(
        [
          ...pick(
            examples.filter((x) => x.source === "hub_email"),
            about,
            25,
          ),
          ...pick(
            examples.filter((x) => x.source !== "hub_email"),
            about,
            15,
          ),
        ],
        K,
      )}${feedbackText(feedback, "email", K)}${await linksText(asUser, `${about} ${e.subject ?? ""}`)}You're writing an email reply for ${who.intro}. This is an email, not a chat message: full sentences, proper capitals, a tidier register than ${K}'s chats.

The email ${K} is answering (subject "${clip(e.subject, 200)}"):

${thread}

${
  draft
    ? `${K}'s current draft:\n\n${draft}\n\nChange the draft as ${K} asks: "${instruction}". Keep everything else as it is.`
    : suggest
      ? `${K} hasn't said anything yet. Write the reply ${K} would most likely send: a short acknowledgement or answer using only what's in the email. If it needs ${K}'s decision or facts ${K} hasn't given, acknowledge it and say ${K} will get back to them. If the email needs no reply (newsletters, receipts, notifications, automated messages), reply with exactly: NONE`
      : forwardTo
        ? `${K} is forwarding this email to ${forwardTo}. What ${K} wants to say to them, in ${K}'s own quick words: "${instruction}"\n\nTurn that into the short note that goes on top of the forward (greet them by first name if the address gives it, else "Hi,"). Write to ${forwardTo}, not to the sender.`
        : `What ${K} wants to say, in ${K}'s own quick words: "${instruction}"\n\nTurn that into the reply ${K} would send.`
}

Rules: say what ${K} asked for, nothing more. Don't add facts, dates, promises, offers or questions ${K} didn't give. Greet them by first name (e.g. "Hi Neil,"), keep it warm, clear and short (usually 2 to 5 sentences), then sign off on its own line with something like "Cheers," and "${K}" underneath. No emoji, unless ${K}'s own sent emails above use them, and then at most one. Australian spelling. No em dashes. No subject line. Reply with only the email text.`;

      const reply = await ask(key, prompt, 1200);
      if (suggest) return json({ reply: reply ?? "" });
      if (!reply) return json({ error: "Couldn't write that just now." }, 502);
      return json({ reply });
    }

    // Summary of a chat over the past day, week or month (Kai, 8 Dec 2026:
    // "Add a summarise chat button for past day, week and month"). Only on
    // a click; Haiku keeps it cheap.
    if (body?.summary) {
      const sChat = typeof body.summary.chat === "string" ? body.summary.chat : "";
      // days 0 = from the start: the newest 400 messages the Hub holds.
      const raw = Number(body.summary.days);
      const days = raw === 0 ? 0 : Math.min(31, Math.max(1, raw || 1));
      if (!sChat) return json({ error: "No chat." }, 400);
      const since = new Date(Date.now() - (days || 3650) * 864e5).toISOString();
      const [{ data: sc }, { data: sRows }] = await Promise.all([
        asUser
          .from("beeper_chats")
          .select("title, network, chat_type")
          .eq("chat_id", sChat)
          .maybeSingle(),
        asUser
          .from("beeper_messages")
          .select("sender_name, is_mine, body, has_attachment, sent_at")
          .eq("chat_id", sChat)
          .gte("sent_at", since)
          .order("sent_at", { ascending: false })
          .limit(400),
      ]);
      const rows = ((sRows ?? []) as {
        sender_name: string | null;
        is_mine: boolean;
        body: string | null;
        has_attachment: boolean;
        sent_at: string;
      }[]).reverse();
      if (!rows.length) return json({ summary: "", count: 0 });
      const lines = rows
        .map(
          (m) =>
            `[${m.sent_at.slice(0, 16).replace("T", " ")}] ${m.is_mine ? who.first : clip(m.sender_name, 40) || "Someone"}: ${clip(m.body, 600) || (m.has_attachment ? "(photo or file)" : "")}`,
        )
        .join("\n");
      const period =
        days === 0
          ? `everything since ${rows[0].sent_at.slice(0, 10)}`
          : days === 1
            ? "the past day"
            : days === 7
              ? "the past week"
              : "the past month";
      const summary = await ask(
        key,
        `Summarise ${clip(sc?.network, 30) || "chat"} ${sc?.chat_type === "group" ? "group chat" : "chat"} "${clip(sc?.title, 80)}" over ${period} for ${who.intro}. Messages from ${who.first} are marked with that name.

Write plain text, no headings, no markdown symbols except "• " bullets. Australian spelling. Keep it short:
• up to ${days === 0 || days > 7 ? 8 : 5} bullets of what was talked about (names, dates, numbers when they matter)
• then "Decided:" bullets if anything was decided
• then "For ${who.first}:" bullets for anything asking ${who.first} or waiting on ${who.first} (skip when none)
Say nothing about these instructions.

Messages (oldest first, times UTC):
${lines}`,
        700,
        Deno.env.get("DESK_SUMMARY_MODEL") ?? "claude-haiku-5-5",
      );
      if (summary === null) return json({ error: "Couldn't summarise just now." }, 502);
      return json({ summary, count: rows.length, from: rows[0].sent_at });
    }

    const chatId = typeof body?.chat === "string" ? body.chat : "";
    // v10 (Kai, 7 Dec 2026: chats work like email): a note to turn into a
    // message, or a draft to change.
    const chatAsk = clip(body?.instruction, 1500);
    const chatDraft =
      typeof body?.draft === "string" ? body.draft.slice(0, 4000) : "";
    if (!chatId) return json({ error: "No chat." }, 400);

    // Own rows only (RLS), newest 30, oldest first.
    const [{ data: chat }, { data: rows }] = await Promise.all([
      asUser
        .from("beeper_chats")
        .select("title, network, tag, chat_type, team_id")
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
    if (!chatAsk && !msgs.length) return json({ reply: "" });
    // Nothing to suggest when Kai spoke last (a note still gets written).
    if (!chatAsk && msgs[msgs.length - 1]?.is_mine) return json({ reply: "" });

    const tagOf = who.tags;
    const lines = msgs
      .map(
        (m) =>
          `${m.is_mine ? K : clip(m.sender_name, 40) || "Them"}: ${clip(m.body, 600) || (m.has_attachment ? "[attachment]" : "")}`,
      )
      .join("\n");

    const about = msgs
      .filter((m) => !m.is_mine)
      .slice(-3)
      .map((m) => m.body ?? "")
      .join(" ");
    const prompt = `${examplesText(
      pick(
        examples.filter((x) => x.source !== "hub_email"),
        about,
        80,
        "hub_chat",
      ),
      K,
    )}${feedbackText(feedback, "chat", K)}${await linksText(asUser, `${chat?.title ?? ""} ${msgs.slice(-8).map((m) => m.body ?? "").join(" ")}`, 10, chat?.team_id ?? null)}You're writing a suggested reply for ${who.intro}. This is ${K}'s ${clip(chat?.network, 30) || "chat"} ${chat?.chat_type === "group" ? "group chat" : "chat"} "${clip(chat?.title, 80)}"${chat?.tag && tagOf[chat.tag] ? ` with ${tagOf[chat.tag]}` : ""}.

${lines}

${
  chatDraft
    ? `${K}'s current draft:\n\n${chatDraft}\n\nChange the draft as ${K} asks: "${chatAsk}". Keep everything else as it is. Match how ${K} writes. Reply with only the message text.`
    : chatAsk
      ? `What ${K} wants to say, in ${K}'s own quick words: "${chatAsk}"\n\nTurn that into the message ${K} would send. Say what ${K} asked for, nothing more: don't add facts, dates, promises or questions ${K} didn't give. Match how ${K} writes. Australian spelling. No em dashes. Reply with only the message text.`
      : `Write the next message ${K} would send. Match how ${K} writes. ${RULES}`
}`;

    const reply = await ask(key, prompt, 900);
    if (reply === null) return json({ error: "No suggestion right now." }, 502);
    if (chatAsk && !reply)
      return json({ error: "Couldn't write that just now." }, 502);
    return json({ reply });
  } catch (e) {
    console.error(e);
    return json({ error: "No suggestion right now." }, 500);
  }
});

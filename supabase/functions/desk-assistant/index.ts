// My Desk assistant (Kai, 7 Dec 2026: "an ai assistant built into my desk
// that I can say, add a calendar event to book a call with someone").
// {text, tz} → a proposal the desk shows as a confirm card. Nothing is
// created here: v1 turns a calendar event into a Google Calendar "add event"
// link (prefilled title, time, guests, notes) that the person opens and
// saves. Contacts = people who've emailed them (desk_emails, own rows).
// Questions (Kai, 8 Dec 2026: "What's happening with Devin Campbell?"): the
// names in the question are looked up in the Hub (people, organisers,
// actions, desk email, chats, calendar, sent replies, notifications) and the
// answer cites them. When searching all of Gmail would help, a desk_lookups
// row asks the desk script to search Gmail + the last 6 months of calendar;
// the desk asks again with {lookup} once the results are in.
// God, Community Managers and RSLs. verify_jwt on. Needs ANTHROPIC_API_KEY;
// optional DESK_ASSISTANT_MODEL (default Haiku: on demand, kept cheap).
// v4 (Kai, 9 Dec 2026: "Need lana to be able to do these things"): lines up
// a chat message (sent through Beeper by lana_send_chat) and a real calendar
// invite (made by the desk script from desk_calendar_out, 0305), both only
// after a press of Send on the card; looks in Gmail for a guest's email;
// relative dates come from a day list in the user's time zone.

import { createClient } from "npm:@supabase/supabase-js@2";
import { whoIs } from "./who.ts";
import { linksText } from "./links.ts";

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

const TOOL = {
  name: "propose",
  description:
    "Propose what to do. Always call this exactly once with your answer.",
  input_schema: {
    type: "object",
    properties: {
      kind: {
        type: "string",
        enum: ["event", "message", "both", "answer"],
        description:
          "event = a calendar event or invite. message = a chat message to send. both = a chat message and an event. answer = anything else: an answer to a question, a question back, or saying it can't do that yet.",
      },
      message: {
        type: "string",
        description:
          "One or two short sentences to show above the cards (event/message/both: say what's lined up and that nothing sends until they press Send) or the whole answer (answer: a few short lines, plain text, newest first, dates included). Australian spelling, no em dashes.",
      },
      event: {
        type: "object",
        properties: {
          title: { type: "string" },
          date: {
            type: "string",
            description: "YYYY-MM-DD in the user's time zone",
          },
          start: {
            type: "string",
            description: "HH:MM 24h, empty for all day",
          },
          minutes: {
            type: "number",
            description: "Length; default 30 for calls",
          },
          attendees: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                email: {
                  type: "string",
                  description:
                    "Only an address written below (contacts, people, Hub accounts, Gmail results); empty if unknown",
                },
              },
              required: ["name"],
            },
          },
          location: { type: "string" },
          details: {
            type: "string",
            description: "Short description, can be empty",
          },
        },
        required: ["title", "date"],
      },
      chat_message: {
        type: "object",
        description: "For message/both: the chat message to send, ready to go.",
        properties: {
          chat: {
            type: "string",
            description:
              "The [ref] of the chat to send it in, from the Chats list (e.g. c1)",
          },
          text: {
            type: "string",
            description:
              "The message itself, written as the user would text it: short, warm, plain, no sign-off.",
          },
        },
        required: ["chat", "text"],
      },
      sources: {
        type: "array",
        description:
          "For answers: the found items you used, by their [ref] from the lists, most useful first (max 5).",
        items: { type: "string" },
      },
      search_gmail: {
        type: "boolean",
        description:
          "true when searching all their email (not just unread) would help (to answer, or to find a guest's email address) and no Gmail search results are given below.",
      },
      next: {
        type: "array",
        items: { type: "string" },
        description:
          "2 or 3 short follow-up questions or requests the user might want next, phrased as they'd type them and building on this answer, e.g. 'When did she last come to an event?' or 'Book a call with her next week'. Only things you can actually do.",
      },
    },
    required: ["kind", "message"],
  },
};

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
    const { data: allowed } = await asUser
      .from("organisers")
      .select("id")
      .eq("id", user.id)
      .or(
        "access.in.(god,community_manager,regional_lead),lead_region_id.not.is.null",
      )
      .maybeSingle();
    if (!allowed) return json({ error: "Not allowed." }, 403);

    const body = await req.json();
    const text = String(body?.text ?? "")
      .trim()
      .slice(0, 2000);
    if (!text) return json({ error: "Say what you'd like." }, 400);
    const tz = String(body?.tz || "Australia/Sydney");
    const who = await whoIs(asUser, user.id);
    const lookupId = Number(body?.lookup) || null;
    // The conversation so far (Kai, 8 Dec 2026: "more like a conversation
    // with follow-up qs"): last 6 turns, answers trimmed, so it stays cheap.
    const history = (Array.isArray(body?.history) ? body.history : [])
      .slice(-6)
      .map((h: { q?: unknown; a?: unknown }) => ({
        q: String(h?.q ?? "").slice(0, 400),
        a: String(h?.a ?? "").slice(0, 600),
      }))
      .filter((h: { q: string }) => h.q);
    // Follow-ups ("what about her emails?") search with the earlier
    // questions' names too.
    const searchText = [
      text,
      ...history.slice(-2).map((h: { q: string }) => h.q),
    ].join("\n");
    const found = await searchHub(asUser, searchText, tz, lookupId);

    // Contacts: everyone who's emailed them lately (newest first).
    const { data: mails } = await asUser
      .from("desk_emails")
      .select("from_name, from_email, received_at")
      .order("received_at", { ascending: false })
      .limit(300);
    const contacts = new Map<string, string>();
    for (const m of mails ?? []) {
      const e = String(m.from_email ?? "").toLowerCase();
      if (!e || contacts.has(e) || /no-?reply|notifications?@|mailer/.test(e))
        continue;
      contacts.set(e, String(m.from_name ?? "").trim());
      if (contacts.size >= 150) break;
    }
    // Their calendar for the next fortnight, to avoid clashes.
    const { data: evs } = await asUser
      .from("desk_events")
      .select("title, starts_at, ends_at, all_day")
      .gte("ends_at", new Date().toISOString())
      .order("starts_at")
      .limit(60);
    const fmt = (iso: string) =>
      new Intl.DateTimeFormat("en-AU", {
        timeZone: tz,
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(iso));
    // Relative dates (Kai, 9 Dec 2026): "tomorrow" etc. worked out in their
    // own time zone, spelled out so the model never counts from UTC.
    const dayIn = (d: Date) =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
    const longDay = (d: Date) =>
      new Intl.DateTimeFormat("en-AU", {
        timeZone: tz,
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(d);
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() + i * 864e5);
      const label = i === 0 ? "today" : i === 1 ? "tomorrow" : "";
      return `${dayIn(d)} = ${longDay(d)}${label ? ` (${label})` : ""}`;
    }).join("\n");
    const now = new Intl.DateTimeFormat("en-AU", {
      timeZone: tz,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date());

    const prompt = `You are Lana, the assistant built into "My Desk" for ${who.intro}. Right now it is ${now} (${tz}).

You can do these things:
1. Set up calendar events (calls, meetings, reminders) and send calendar invites to guests from their Google Calendar.
2. Send a chat message for them (WhatsApp, Messenger, Discord and so on, through their chat helper) to a chat in the Chats list below.
Nothing is sent or added until they check your card and press Send, so line it up ready to go (kind event, message or both) and say in message what you've lined up.
3. Answer questions about people and what's been happening, using ONLY what was found below (their Hub, desk inbox, chats, calendar and, when given, a search of all their Gmail). Give the answer in a few short lines with dates, the most recent first, then what it means if that's clear (e.g. "booked a 1:1 call, then cancelled it twice"). Say plainly what you couldn't find. Cite what you used in sources by [ref]. Never make up facts. If the question needs older email and there's no Gmail search below yet, set search_gmail true and say you're also searching their Gmail.
4. Say where to find We The Free resources (IBC, training, guides, Hub pages), giving the exact link from the resource list below.
For anything else, answer briefly and say that isn't something you can do yet.

Dates (${tz}):
${days}
Use this list for "today", "tomorrow", weekdays and "next week"; never work dates out any other way.

For a chat message: pick the chat from the Chats list whose title is the person, preferring a direct chat over a group and the most recently active; give its [ref]. Write the message as they'd text it themselves: short, friendly, first person, no sign-off, no emoji unless they used one. If no chat matches, say you couldn't find a chat with them and don't propose a message.

For an event: work out the title (e.g. "Call with Neil Smith"), date, start time and length (calls default to 30 minutes). Resolve "Thursday", "tomorrow", "next week" from today's date. If no time is given, pick a sensible free slot in working hours and say so in the message. Match guests by name to an email written below (contacts, people in the Hub, Hub accounts, Gmail results) and use it; never invent an email. If a guest's email isn't anywhere below and there's no Gmail search yet, set search_gmail true and say you're looking for their email in Gmail. If Gmail was searched and it's still not there, leave it empty and ask them for it in the message. Avoid clashes with the calendar below. Add a video call note in details only if they ask.

Always fill in message, even when you line up cards.

Contacts (name <email>):
${[...contacts].map(([e, n]) => `${n || "?"} <${e}>`).join("\n") || "(none)"}

Calendar:
${(evs ?? []).map((e) => `${e.all_day ? "all day " + e.starts_at.slice(0, 10) : fmt(e.starts_at) + "–" + fmt(e.ends_at)}: ${e.title}`).join("\n") || "(nothing)"}

${await linksText(asUser, searchText)}What was found for the words in the request:
${found.text || "(nothing found in the Hub)"}

${
  history.length
    ? `The conversation so far (oldest first). The request below may be a follow-up: work out who or what "they", "her", "that call" etc. mean from it.
${history.map((h: { q: string; a: string }) => `Them: ${h.q}\nYou: ${h.a}`).join("\n\n")}

`
    : ""
}Always answer by calling the propose tool.

The request:
${text}`;

    // Ask the model; one retry when the answer comes back cut off or empty
    // (Kai, 9 Dec 2026: "Lana's not responding" = an empty answer bubble).
    const callModel = async (maxTokens: number) => {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: Deno.env.get("DESK_ASSISTANT_MODEL") ?? "claude-haiku-5-5",
          max_tokens: maxTokens,
          tools: [TOOL],
          tool_choice: { type: "auto" },
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) {
        console.error(res.status, await res.text());
        return null;
      }
      return await res.json();
    };
    const usable = (o: {
      stop_reason?: string;
      content?: {
        type: string;
        text?: string;
        input?: Record<string, unknown>;
      }[];
    }) => {
      if (o.stop_reason === "max_tokens") return false;
      const u = (o.content ?? []).find((c) => c.type === "tool_use");
      if (!u)
        return (o.content ?? []).some(
          (c) => c.type === "text" && c.text?.trim(),
        );
      const inp = u.input ?? {};
      return (
        String(inp.message ?? "").trim() !== "" ||
        !!inp.event ||
        !!(inp.chat_message as { text?: string } | undefined)?.text
      );
    };
    let out = await callModel(1600);
    if (out && !usable(out)) {
      console.error(
        "unusable answer, retrying",
        out.stop_reason,
        JSON.stringify(out.content).slice(0, 1500),
      );
      out = await callModel(2400);
    }
    if (!out)
      return json({ error: "Lana couldn't answer just now. Try again." }, 502);
    if (!usable(out)) {
      console.error(
        "unusable answer twice",
        out.stop_reason,
        JSON.stringify(out.content).slice(0, 1500),
      );
      return json(
        { error: "Lana lost her train of thought. Try asking again." },
        502,
      );
    }
    const use = (out.content ?? []).find(
      (c: { type: string }) => c.type === "tool_use",
    );
    if (!use) {
      const said = (out.content ?? [])
        .filter((c: { type: string }) => c.type === "text")
        .map((c: { text: string }) => c.text)
        .join("")
        .trim();
      return json({ kind: "answer", message: said || "Sorry, try again." });
    }
    const input = use.input as {
      kind: string;
      sources?: string[];
      search_gmail?: boolean;
      chat_message?: { chat?: string; text?: string };
    };
    // The chat to send in, plus the other chats with the same name (Matt
    // on WhatsApp and on Messenger) to switch to on the card.
    let chatMessage: {
      chat_id: string;
      title: string;
      network: string;
      text: string;
      options: { chat_id: string; title: string; network: string }[];
    } | null = null;
    const cm = input.chat_message;
    const picked = cm?.chat
      ? found.chats.get(String(cm.chat).replace(/[[\]]/g, ""))
      : undefined;
    if (picked && cm?.text?.trim()) {
      const same = [...found.chats.values()].filter(
        (c) =>
          c.chat_id !== picked.chat_id &&
          c.title.toLowerCase() === picked.title.toLowerCase(),
      );
      chatMessage = {
        ...picked,
        text: cm.text.trim().slice(0, 4000),
        options: [picked, ...same],
      };
    }
    const sources = (input.sources ?? [])
      .map((r) => found.refs.get(String(r).replace(/[[\]]/g, "")))
      .filter(Boolean)
      .slice(0, 5);
    // Queue a search of all their Gmail (the desk script runs it).
    let lookup: number | null = null;
    let searching = false;
    if (input.search_gmail && !lookupId && found.terms.length) {
      const { data: row } = await asUser
        .from("desk_lookups")
        .insert({ query: found.terms.join(" ").slice(0, 300) })
        .select("id")
        .maybeSingle();
      if (row) {
        lookup = row.id;
        searching = true;
      }
    }
    const { chat_message: _cm, ...rest } = input;
    const ev = (input as { event?: unknown }).event;
    const said = String((input as { message?: string }).message ?? "").trim();
    const wantedChat = input.kind === "message" || input.kind === "both";
    const message =
      said ||
      (chatMessage || ev
        ? "Here's what I've lined up. Nothing sends until you press Send."
        : wantedChat
          ? "I couldn't find that chat in your desk. Which app do you talk to them on?"
          : "Sorry, I couldn't work that one out. Try asking another way.");
    const extra =
      wantedChat && !chatMessage && said
        ? "\n\nI couldn't find that chat in your desk, so there's no message to send."
        : "";
    return json({
      ...rest,
      message: message + extra,
      kind:
        chatMessage && input.kind === "event"
          ? "both"
          : !chatMessage && input.kind === "message"
            ? "answer"
            : !chatMessage && input.kind === "both"
              ? "event"
              : input.kind,
      chat: chatMessage,
      sources,
      lookup,
      searching,
      searched: !!lookupId,
      tz,
    });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong." }, 500);
  }
});

// ---- Looking things up in the Hub ----------------------------------------

type Ref = { label: string; href?: string };
type ChatRef = { chat_id: string; title: string; network: string };
type Found = {
  text: string;
  refs: Map<string, Ref>;
  terms: string[];
  chats: Map<string, ChatRef>;
};

const STOP = new Set(
  `what whats what's who whos who's when where why how is are was were the a an and or of to for with about in on at from
  any anything happening happened going latest update news tell me my our us did does do has have had can could would should
  find show give search check look see know there their them they he she his her it its this that these those any much many
  hi hey please thanks call email emails message messages chat chats week month today yesterday recently lately been
  monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september
  october november december wtf hub desk send invite invites calendar book booking meeting morning afternoon
  evening tonight saying say text reply lana`
    .split(/\s+/)
    .filter(Boolean),
);

// Names and words worth searching for, best first (max 4).
function termsOf(text: string): string[] {
  const out: string[] = [];
  const add = (t: string) => {
    const v = t.replace(/[^\p{L}\p{N}@.'-]/gu, "").replace(/'s$/i, "");
    if (v.length < 2 || STOP.has(v.toLowerCase())) return;
    if (!out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v);
  };
  for (const m of text.matchAll(/"([^"]{2,60})"/g))
    for (const w of m[1].split(/\s+/)) add(w);
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) add(m[0]);
  for (const m of text.matchAll(/\b\p{Lu}[\p{L}'-]+/gu)) add(m[0]);
  if (!out.length) for (const w of text.split(/\s+/)) if (w.length >= 4) add(w);
  return out.slice(0, 4);
}

// deno-lint-ignore no-explicit-any
type Db = any;

async function searchHub(
  db: Db,
  text: string,
  tz: string,
  lookupId: number | null,
): Promise<Found> {
  const terms = termsOf(text);
  const refs = new Map<string, Ref>();
  const chatRefs = new Map<string, ChatRef>();
  const lines: string[] = [];
  const day = (iso?: string | null) =>
    iso
      ? new Intl.DateTimeFormat("en-AU", {
          timeZone: tz,
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(new Date(iso))
      : "?";
  const clip = (s: unknown, n = 220) =>
    String(s ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, n);
  const or = (cols: string[]) =>
    terms.flatMap((t) => cols.map((c) => `${c}.ilike.%${t}%`)).join(",");
  // How many of the terms a row mentions (rows naming the whole name first).
  const score = (...vals: unknown[]) => {
    const hay = vals
      .map((v) => String(v ?? ""))
      .join(" ")
      .toLowerCase();
    return terms.filter((t) => hay.includes(t.toLowerCase())).length;
  };
  const best = <T>(rows: T[] | null, f: (r: T) => number, n: number) =>
    (rows ?? [])
      .map((r) => [r, f(r)] as const)
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .filter(([, s], _, all) => s >= Math.min(2, all[0][1]))
      .slice(0, n)
      .map(([r]) => r);
  const safe = async <T>(p: Promise<{ data: T | null }>) => {
    try {
      return (await p).data;
    } catch {
      return null;
    }
  };

  if (terms.length) {
    const [people, orgs, mails, sent, chats, msgs, events, notes] =
      await Promise.all([
        safe(
          db
            .from("people")
            .select(
              "id, first_name, last_name, email, phone, created_at, added_via, found_via, found_via_note, pending_role, moved_away_at, team:teams(name)",
            )
            .or(or(["first_name", "last_name", "email"]))
            .eq("is_test", false)
            .limit(40),
        ),
        safe(
          db
            .from("organisers")
            .select("id, name, email, access, created_at")
            .or(or(["name", "email"]))
            .limit(20),
        ),
        safe(
          db
            .from("desk_emails")
            .select(
              "msg_id, from_name, from_email, subject, snippet, gist, received_at, url, replied_at",
            )
            .or(or(["from_name", "from_email", "subject", "snippet"]))
            .order("received_at", { ascending: false })
            .limit(30),
        ),
        safe(
          db
            .from("desk_outbox")
            .select("id, body, mode, to_addr, created_at, done_at, error")
            .or(or(["body", "to_addr"]))
            .order("created_at", { ascending: false })
            .limit(10),
        ),
        safe(
          db
            .from("beeper_chats")
            .select(
              "chat_id, title, network, chat_type, last_activity, preview",
            )
            .or(or(["title"]))
            .order("last_activity", { ascending: false, nullsFirst: false })
            .limit(20),
        ),
        safe(
          db
            .from("beeper_messages")
            .select("chat_id, sender_name, is_mine, body, sent_at")
            .or(or(["body", "sender_name"]))
            .order("sent_at", { ascending: false })
            .limit(30),
        ),
        safe(
          db
            .from("desk_events")
            .select("title, starts_at, location, url")
            .or(or(["title"]))
            .order("starts_at", { ascending: false })
            .limit(10),
        ),
        safe(
          db
            .from("notifications")
            .select("title, body, url, created_at")
            .or(or(["title", "body"]))
            .order("created_at", { ascending: false })
            .limit(20),
        ),
      ]);

    // People + what they've come to, and actions about them.
    type P = {
      id: string;
      first_name: string;
      last_name: string | null;
      email: string | null;
      phone: string | null;
      created_at: string;
      added_via: string | null;
      found_via: string | null;
      found_via_note: string | null;
      pending_role: string | null;
      moved_away_at: string | null;
      team: { name: string } | null;
    };
    const ps = best(
      people as P[] | null,
      (p) => score(p.first_name, p.last_name, p.email),
      6,
    );
    if (ps.length) {
      const ids = ps.map((p) => p.id);
      const [att, tasks] = await Promise.all([
        safe(
          db
            .from("attendance")
            .select("person_id, checked_in_at")
            .in("person_id", ids)
            .order("checked_in_at", { ascending: false })
            .limit(500),
        ),
        safe(
          db
            .from("tasks")
            .select("kind, due_at, done_at, dismissed_at, note, person_id")
            .in("person_id", ids)
            .order("due_at", { ascending: false })
            .limit(20),
        ),
      ]);
      lines.push("People in the Hub:");
      ps.forEach((p, i) => {
        const ref = `p${i + 1}`;
        const name = `${p.first_name} ${p.last_name ?? ""}`.trim();
        refs.set(ref, { label: `${name} in the Hub`, href: `/people/${p.id}` });
        const mine = (
          (att as { person_id: string; checked_in_at: string }[]) ?? []
        ).filter((a) => a.person_id === p.id);
        lines.push(
          `[${ref}] ${name}${p.team ? ` (${p.team.name})` : ""}${p.email ? `, ${p.email}` : ""}; added ${day(p.created_at)}${p.added_via ? ` via ${p.added_via}` : ""}${p.found_via ? `; found us: ${p.found_via}${p.found_via_note ? ` (${clip(p.found_via_note, 80)})` : ""}` : ""}${p.pending_role ? `; invited as ${p.pending_role}` : ""}${p.moved_away_at ? "; moved away" : ""}; check-ins: ${mine.length}${mine.length ? `, last ${day(mine[0].checked_in_at)}` : ""}`,
        );
      });
      const ts = (tasks ?? []) as {
        kind: string;
        due_at: string;
        done_at: string | null;
        dismissed_at: string | null;
        note: string | null;
        person_id: string;
      }[];
      if (ts.length) {
        const { data: kinds } = await db
          .from("task_kinds")
          .select("key, title")
          .in("key", [...new Set(ts.map((t) => t.kind))]);
        const title = new Map(
          ((kinds ?? []) as { key: string; title: string }[]).map((k) => [
            k.key,
            k.title,
          ]),
        );
        lines.push("Actions about them:");
        ts.slice(0, 8).forEach((t, i) => {
          const ref = `t${i + 1}`;
          refs.set(ref, {
            label: title.get(t.kind) ?? "Action",
            href: "/tasks",
          });
          const p = ps.find((x) => x.id === t.person_id);
          lines.push(
            `[${ref}] ${title.get(t.kind) ?? t.kind} (${p?.first_name ?? ""}), due ${day(t.due_at)}, ${t.done_at ? `done ${day(t.done_at)}` : t.dismissed_at ? "dismissed" : "open"}${t.note ? `: ${clip(t.note, 120)}` : ""}`,
          );
        });
      }
    }

    type O = {
      id: string;
      name: string;
      email: string;
      access: string;
      created_at: string;
    };
    const os = best(orgs as O[] | null, (o) => score(o.name, o.email), 4);
    if (os.length) {
      lines.push("Hub accounts with a role:");
      os.forEach((o, i) =>
        lines.push(
          `[o${i + 1}] ${o.name} (${o.access})${o.email ? `, ${o.email}` : ""}, since ${day(o.created_at)}`,
        ),
      );
      os.forEach((o, i) =>
        refs.set(`o${i + 1}`, { label: `${o.name} (${o.access})` }),
      );
    }

    type M = {
      from_name: string;
      from_email: string;
      subject: string;
      snippet: string;
      gist: string | null;
      received_at: string;
      url: string;
      replied_at: string | null;
    };
    const ms = best(
      mails as M[] | null,
      (m) => score(m.from_name, m.from_email, m.subject, m.snippet),
      8,
    );
    if (ms.length) {
      lines.push("Unread email in their desk inbox:");
      ms.forEach((m, i) => {
        const ref = `e${i + 1}`;
        refs.set(ref, { label: clip(m.subject, 80) || "Email", href: m.url });
        lines.push(
          `[${ref}] ${day(m.received_at)} from ${m.from_name || m.from_email} <${m.from_email}>: "${clip(m.subject, 140)}" ${clip(m.gist || m.snippet)}${m.replied_at ? " (replied)" : ""}`,
        );
      });
    }

    type S = {
      body: string;
      mode: string;
      to_addr: string | null;
      created_at: string;
      error: string | null;
    };
    const ss = best(sent as S[] | null, (o) => score(o.body, o.to_addr), 4);
    if (ss.length) {
      lines.push("Things they sent from the desk:");
      ss.forEach((o, i) => {
        refs.set(`s${i + 1}`, { label: `Sent ${day(o.created_at)}` });
        lines.push(
          `[s${i + 1}] ${day(o.created_at)} ${o.mode}${o.to_addr ? ` to ${o.to_addr}` : ""}${o.error ? " (failed)" : ""}: ${clip(o.body)}`,
        );
      });
    }

    type C = {
      chat_id: string;
      title: string;
      network: string;
      chat_type: string | null;
      last_activity: string;
      preview: string | null;
    };
    type BM = {
      chat_id: string;
      sender_name: string;
      is_mine: boolean;
      body: string;
      sent_at: string;
    };
    const cs = best(chats as C[] | null, (c) => score(c.title), 6);
    const bms = best(
      msgs as BM[] | null,
      (m) => score(m.body, m.sender_name),
      10,
    );
    if (cs.length || bms.length) {
      lines.push("Chats:");
      cs.forEach((c, i) => {
        const ref = `c${i + 1}`;
        refs.set(ref, {
          label: `${c.title} (${c.network})`,
          href: `/chats?chat=${encodeURIComponent(c.chat_id)}`,
        });
        chatRefs.set(ref, {
          chat_id: c.chat_id,
          title: c.title,
          network: c.network,
        });
        lines.push(
          `[${ref}] ${c.chat_type === "single" ? "direct chat" : "group chat"} "${c.title}" on ${c.network}, last active ${day(c.last_activity)}${c.preview ? `: ${clip(c.preview, 140)}` : ""}`,
        );
      });
      bms.forEach((m, i) => {
        const ref = `m${i + 1}`;
        refs.set(ref, {
          label: `Chat message ${day(m.sent_at)}`,
          href: `/chats?chat=${encodeURIComponent(m.chat_id)}`,
        });
        lines.push(
          `[${ref}] ${day(m.sent_at)} ${m.is_mine ? "you" : m.sender_name}: ${clip(m.body)}`,
        );
      });
    }

    type E = {
      title: string;
      starts_at: string;
      location: string | null;
      url: string | null;
    };
    const es = best(events as E[] | null, (e) => score(e.title), 5);
    if (es.length) {
      lines.push("Their calendar (next 8 days only):");
      es.forEach((e, i) => {
        refs.set(`k${i + 1}`, {
          label: clip(e.title, 80),
          href: e.url ?? undefined,
        });
        lines.push(`[k${i + 1}] ${day(e.starts_at)}: ${clip(e.title, 140)}`);
      });
    }

    type N = {
      title: string;
      body: string | null;
      url: string | null;
      created_at: string;
    };
    const ns = best(notes as N[] | null, (n) => score(n.title, n.body), 5);
    if (ns.length) {
      lines.push("Hub notifications:");
      ns.forEach((n, i) => {
        refs.set(`n${i + 1}`, {
          label: clip(n.title, 80),
          href: n.url ?? undefined,
        });
        lines.push(
          `[n${i + 1}] ${day(n.created_at)}: ${clip(n.title, 120)} ${clip(n.body, 160)}`,
        );
      });
    }
  }

  // Results of the Gmail + calendar search the desk script ran.
  if (lookupId) {
    // context_results needs 0307; read without it until that's in.
    const row =
      (await safe(
        db
          .from("desk_lookups")
          .select("status, results, error, context_results")
          .eq("id", lookupId)
          .maybeSingle(),
      )) ??
      (await safe(
        db
          .from("desk_lookups")
          .select("status, results, error")
          .eq("id", lookupId)
          .maybeSingle(),
      ));
    const r = row as {
      status: string;
      error: string | null;
      results: {
        emails?: {
          from?: string;
          subject?: string;
          date?: string;
          snippet?: string;
          url?: string;
          mine?: boolean;
          to?: string;
        }[];
        events?: { title?: string; start?: string; location?: string }[];
      } | null;
      context_results?: {
        account?: string | null;
        error?: string | null;
        emails?: {
          from?: string;
          subject?: string;
          date?: string;
          snippet?: string;
          url?: string;
          mine?: boolean;
          to?: string;
        }[];
      }[];
    } | null;
    if (r?.status === "done") {
      const em = r.results?.emails ?? [];
      const ev = r.results?.events ?? [];
      lines.push(
        em.length
          ? "Search of all their Gmail (newest first):"
          : "Search of all their Gmail: nothing found.",
      );
      em.slice(0, 15).forEach((m, i) => {
        refs.set(`g${i + 1}`, {
          label: clip(m.subject, 80) || "Email",
          href: m.url,
        });
        lines.push(
          `[g${i + 1}] ${day(m.date)} ${m.mine ? `you sent to ${clip(m.to, 120)}` : `from ${clip(m.from, 80)}`}: "${clip(m.subject, 140)}" ${clip(m.snippet)}`,
        );
      });
      if (ev.length) {
        lines.push("Calendar, last 6 months and coming up:");
        ev.slice(0, 10).forEach((e, i) => {
          refs.set(`h${i + 1}`, { label: clip(e.title, 80) });
          lines.push(`[h${i + 1}] ${day(e.start)}: ${clip(e.title, 140)}`);
        });
      }
    } else if (r?.status === "error") {
      lines.push(`The Gmail search failed: ${clip(r.error, 120)}`);
    } else {
      lines.push("The Gmail search hasn't come back yet.");
    }
    // Extra inboxes connected for context only (0307), e.g. join@.
    let k = 0;
    for (const c of r?.context_results ?? []) {
      const who = c.account || "another inbox";
      if (c.error) {
        lines.push(`Search of the ${who} inbox failed: ${clip(c.error, 120)}`);
        continue;
      }
      const em = c.emails ?? [];
      lines.push(
        em.length
          ? `Search of the ${who} inbox (a shared inbox they can read; newest first):`
          : `Search of the ${who} inbox: nothing found.`,
      );
      em.slice(0, 10).forEach((m) => {
        k += 1;
        refs.set(`j${k}`, {
          label: clip(m.subject, 80) || "Email",
          href: m.url,
        });
        lines.push(
          `[j${k}] ${day(m.date)} ${m.mine ? `${who} sent to ${clip(m.to, 120)}` : `from ${clip(m.from, 80)}`}: "${clip(m.subject, 140)}" ${clip(m.snippet)}`,
        );
      });
    }
  }

  return { text: lines.join("\n"), refs, terms, chats: chatRefs };
}

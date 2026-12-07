// My Desk assistant (Kai, 7 Dec 2026: "an ai assistant built into my desk
// that I can say, add a calendar event to book a call with someone").
// {text, tz} → a proposal the desk shows as a confirm card. Nothing is
// created here: v1 turns a calendar event into a Google Calendar "add event"
// link (prefilled title, time, guests, notes) that the person opens and
// saves. Contacts = people who've emailed them (desk_emails, own rows).
// God, Community Managers and RSLs. verify_jwt on. Needs ANTHROPIC_API_KEY;
// optional DESK_ASSISTANT_MODEL (default Sonnet).

import { createClient } from "npm:@supabase/supabase-js@2";
import { whoIs } from "./who.ts";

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
        enum: ["event", "answer"],
        description:
          "event = a calendar event to add. answer = anything else (a question back, or saying it can't do that yet).",
      },
      message: {
        type: "string",
        description:
          "One short sentence to show above the card (event) or the whole answer (answer). Australian spelling, no em dashes.",
      },
      event: {
        type: "object",
        properties: {
          title: { type: "string" },
          date: { type: "string", description: "YYYY-MM-DD in the user's time zone" },
          start: { type: "string", description: "HH:MM 24h, empty for all day" },
          minutes: { type: "number", description: "Length; default 30 for calls" },
          attendees: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                email: { type: "string", description: "Only from the contact list; empty if unknown" },
              },
              required: ["name"],
            },
          },
          location: { type: "string" },
          details: { type: "string", description: "Short description, can be empty" },
        },
        required: ["title", "date"],
      },
      next: {
        type: "array",
        items: { type: "string" },
        description:
          "Up to 2 short follow-ups the user might want next, phrased as things they could type, e.g. 'Email Neil to say I've sent an invite'.",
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
    const text = String(body?.text ?? "").trim().slice(0, 2000);
    if (!text) return json({ error: "Say what you'd like." }, 400);
    const tz = String(body?.tz || "Australia/Sydney");
    const who = await whoIs(asUser, user.id);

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
    const now = new Intl.DateTimeFormat("en-AU", {
      timeZone: tz,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date());

    const prompt = `You are the assistant built into "My Desk" for ${who.intro}. Right now it is ${now} (${tz}).

For now you can only set up calendar events (calls, meetings, reminders). For anything else, answer briefly and say that isn't something you can do yet.

For an event: work out the title (e.g. "Call with Neil Smith"), date, start time and length (calls default to 30 minutes). Resolve "Thursday", "tomorrow", "next week" from today's date. If no time is given, pick a sensible free slot in working hours and say so in the message. Match people to the contact list by name and use their email; never invent an email (leave it empty and say so). Avoid clashes with the calendar below. Add a video call note in details only if they ask.

Contacts (name <email>):
${[...contacts].map(([e, n]) => `${n || "?"} <${e}>`).join("\n") || "(none)"}

Calendar:
${(evs ?? []).map((e) => `${e.all_day ? "all day " + e.starts_at.slice(0, 10) : fmt(e.starts_at) + "–" + fmt(e.ends_at)}: ${e.title}`).join("\n") || "(nothing)"}

Always answer by calling the propose tool.

The request:
${text}`;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: Deno.env.get("DESK_ASSISTANT_MODEL") ?? "claude-sonnet-5-5",
        max_tokens: 800,
        tools: [TOOL],
        tool_choice: { type: "auto" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      console.error(res.status, await res.text());
      return json({ error: "The assistant couldn't answer just now." }, 502);
    }
    const out = await res.json();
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
    return json({ ...use.input, tz });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong." }, 500);
  }
});

// GST meeting agendas (Kai, 10 Dec 2026: "drop an agenda document into the
// hub for our gst meeting (only for community manager and god mode)"). The
// Hub sends the document's text (Word / text / pasted) or a PDF; Claude
// reads it into a tidy agenda the Hub shows and makes graphics from.
// God / Community Manager only. Needs ANTHROPIC_API_KEY (optional
// GST_AGENDA_MODEL).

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

const PROMPT = `This is the agenda for a meeting of the We The Free Global Support Team (GST), the people who support local animal rights communities around the world.

Read it into the agenda tool:
- title: the meeting's name as the document gives it, tidied (e.g. "Global Support Team Monthly Meeting December 2026").
- date (YYYY-MM-DD), start and end (24-hour HH:MM) and timezone (an IANA name such as "Etc/UTC", "Australia/Sydney", "America/New_York") only when the document says them; GMT/UTC = "Etc/UTC". If there's no end time, add up the item minutes when they're all given, else leave end empty. Leave anything unknown empty.
- link: the meeting's video call link if there is one, else empty.
- intro: one short friendly sentence about what the meeting is for, only from what the document says. Empty if there's nothing to go on.
- items: every agenda item in order. title = the topic, as written (tidied). time = a clock time if the document gives one for the item, else empty. minutes = the item's length as a whole number (0 when not given or "remaining time"); length = the length as written ("10 min", "~10 min", "Remaining time"). who = who leads it, only if named. points = the item's details as short, plain points (keep the meaning, trim filler, at most 5).
- highlights: 3 or 4 short, upbeat promo lines (each under 8 words) from the actual agenda, for a graphic inviting the team. No dates in them.

Rules: be faithful, never invent items, people or times. Leave out the attendance list (who's present or apologies). Australian spelling. Say "members", never "volunteers". No em or en dashes. Always answer by calling the agenda tool.`;

const tool = {
  name: "agenda",
  description: "Return the meeting agenda.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string" },
      date: { type: "string" },
      start: { type: "string" },
      end: { type: "string" },
      timezone: { type: "string" },
      link: { type: "string" },
      intro: { type: "string" },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            time: { type: "string" },
            minutes: { type: "integer" },
            length: { type: "string" },
            who: { type: "string" },
            points: { type: "array", items: { type: "string" } },
          },
          required: ["title", "points"],
        },
      },
      highlights: { type: "array", items: { type: "string" } },
    },
    required: ["title", "items", "highlights"],
  },
};

const clean = (v: unknown, max = 300) =>
  String(v ?? "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\bvolunteers\b/gi, "members")
    .replace(/\bvolunteer\b/gi, "member")
    .trim()
    .slice(0, max);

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
    if (!user) return json({ error: "Sign in to the Hub to use this." }, 401);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: me } = await admin
      .from("organisers")
      .select("access")
      .eq("id", user.id)
      .maybeSingle();
    if (!me || !["god", "community_manager"].includes(me.access))
      return json(
        { error: "Only God or a Community Manager can add agendas." },
        403,
      );
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "The assistant isn't set up yet." }, 500);

    const body = await req.json();
    const text = String(body?.text ?? "").slice(0, 60000).trim();
    const pdf = typeof body?.pdf === "string" ? body.pdf : "";
    if (!text && !pdf)
      return json({ error: "There's nothing in that file to read." }, 400);
    if (pdf.length > 12_000_000)
      return json({ error: "That PDF is too big. Try a Word file." }, 400);

    const content = pdf
      ? [
          {
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: pdf },
          },
          { type: "text", text: PROMPT },
        ]
      : [{ type: "text", text: `${PROMPT}\n\n--- The document ---\n${text}` }];

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: Deno.env.get("GST_AGENDA_MODEL") ?? "claude-sonnet-5-5",
        max_tokens: 4000,
        messages: [{ role: "user", content }],
        tools: [tool],
        tool_choice: { type: "auto" },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      console.error(res.status, t);
      if (/credit balance/i.test(t))
        return json(
          {
            error:
              "The assistant is out of credit (Anthropic console → Billing).",
          },
          502,
        );
      return json(
        { error: "The assistant didn't answer. Try again in a moment." },
        502,
      );
    }
    const out = await res.json();
    const a = (out.content ?? []).find(
      (c: { type?: string }) => c.type === "tool_use",
    )?.input as Record<string, unknown> | undefined;
    if (!a) {
      console.error("no tool call", JSON.stringify(out.content).slice(0, 2000));
      return json({ error: "Couldn't read an agenda from that file." }, 422);
    }
    const items = (Array.isArray(a.items) ? a.items : [])
      .slice(0, 30)
      .map((i: Record<string, unknown>) => ({
        title: clean(i.title, 160),
        time: clean(i.time, 20),
        minutes: Math.max(0, Math.min(600, Math.round(Number(i.minutes) || 0))),
        length: clean(i.length, 40),
        who: clean(i.who, 120),
        points: (Array.isArray(i.points) ? i.points : [])
          .map((p) => clean(p, 400))
          .filter(Boolean)
          .slice(0, 6),
      }))
      .filter((i) => i.title);
    const hm = (v: unknown) =>
      /^\d{1,2}:\d{2}$/.test(String(v ?? "").trim())
        ? String(v).trim().padStart(5, "0")
        : "";
    return json({
      agenda: {
        title: clean(a.title, 160) || "GST Meeting",
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date ?? "")) ? a.date : "",
        start: hm(a.start),
        end: hm(a.end),
        timezone: clean(a.timezone, 60),
        link: /^https?:\/\//.test(String(a.link ?? "")) ? clean(a.link, 500) : "",
        intro: clean(a.intro, 400),
        items,
        highlights: (Array.isArray(a.highlights) ? a.highlights : [])
          .map((h) => clean(h, 80))
          .filter(Boolean)
          .slice(0, 4),
      },
    });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong reading that file." }, 500);
  }
});

// RSL panel on My Desk (Kai, 11 Dec 2026: one card per RSL he line-manages,
// "smart": current focus, open loops pulled out automatically, wins, 1:1
// prep). {rsl_id} → Lana reads that person's standups (copied from the
// staff Discord's #weekly-standup, 0313) and the desk owner's own notes,
// saves desk_rsl_briefs and adds any new open loops (origin 'lana'), and
// returns the brief. Everything is read and written as the signed-in user,
// so RLS keeps it to their own rows. verify_jwt on. Needs ANTHROPIC_API_KEY;
// optional DESK_RSL_MODEL (default Haiku: runs only when something new came
// in, or on Refresh).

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

const TOOL = {
  name: "brief",
  description: "Save your read of this person. Always call this exactly once.",
  input_schema: {
    type: "object",
    properties: {
      focus: {
        type: "string",
        description:
          "What they're focused on right now, one short sentence (under 20 words), from the newest standup and notes. Plain words, no 'They are'.",
      },
      capacity: {
        type: ["integer", "null"],
        description:
          "The capacity number (0-10) from their newest standup, if they gave one; else null.",
      },
      mood: {
        type: ["string", "null"],
        description:
          "Two to five words on how they seem lately (e.g. 'In a good flow', 'Tired, pushing through'), or null if there's nothing to go on.",
      },
      wins: {
        type: "array",
        maxItems: 4,
        description:
          "Things worth celebrating or a shout-out from the last 60 days, newest first. Concrete (a new team, a good call, a personal milestone they shared). Empty when there are none.",
        items: {
          type: "object",
          properties: {
            text: { type: "string", description: "Under 16 words." },
            date: { type: "string", description: "YYYY-MM-DD" },
          },
          required: ["text", "date"],
        },
      },
      new_loops: {
        type: "array",
        maxItems: 5,
        description:
          "Open loops not already listed: concrete things they said they'd do next (owner 'them') or that the manager promised them in the notes (owner 'me'), from the last 30 days, still likely open. Skip anything already in the open or closed lists, vague hopes and anything a later entry says is done.",
        items: {
          type: "object",
          properties: {
            text: {
              type: "string",
              description: "Starts with a verb, under 14 words.",
            },
            owner: { type: "string", enum: ["them", "me"] },
          },
          required: ["text", "owner"],
        },
      },
      changed: {
        type: "array",
        maxItems: 4,
        description:
          "For the next 1:1: what's new since the last 1:1 note (or the last two weeks if there's none), short lines.",
        items: { type: "string" },
      },
      talking_points: {
        type: "array",
        maxItems: 5,
        description:
          "3 to 5 suggested talking points for the next 1:1, short, practical, warm; include following up open loops and challenges they raised.",
        items: { type: "string" },
      },
      care: {
        type: ["string", "null"],
        description:
          "One gentle line on wellbeing worth checking in on (from personal updates, low capacity, tiredness), or null. Never diagnose.",
      },
    },
    required: ["focus", "wins", "new_loops", "changed", "talking_points"],
  },
};

const day = (iso: string) => iso.slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    });
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return json({ error: "Sign in first." }, 401);
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "Not set up." }, 500);

    const body = await req.json().catch(() => ({}));
    const rslId = String(body?.rsl_id ?? "");
    if (!/^[0-9a-f-]{36}$/.test(rslId))
      return json({ error: "Which person?" }, 400);

    const since = new Date(Date.now() - 90 * 864e5).toISOString();
    const [rsl, entries, loops, me] = await Promise.all([
      db.from("desk_rsls").select("id, name, role").eq("id", rslId).maybeSingle(),
      db
        .from("desk_rsl_entries")
        .select("kind, body, at")
        .eq("rsl_id", rslId)
        .gte("at", since)
        .order("at", { ascending: false })
        .limit(30),
      db
        .from("desk_rsl_loops")
        .select("text, owner, done_at, dismissed_at, created_at")
        .eq("rsl_id", rslId)
        .order("created_at", { ascending: false })
        .limit(60),
      db.from("organisers").select("name").eq("id", user.id).maybeSingle(),
    ]);
    if (!rsl.data) return json({ error: "Not found." }, 404);
    const list = entries.data ?? [];
    const manager = String(me.data?.name ?? "the manager").split(/\s+/)[0];
    const first = String(rsl.data.name).split(/\s+/)[0];
    if (!list.length) {
      const empty = {
        focus: null,
        mood: null,
        wins: [],
        prep: {},
        based_on: null,
      };
      return json(empty);
    }

    const label: Record<string, string> = {
      standup: `${first}'s weekly standup`,
      note: `${manager}'s note`,
      one_to_one: `${manager}'s 1:1 note`,
    };
    const lastOneToOne = list.find((e) => e.kind === "one_to_one");
    const open = (loops.data ?? []).filter((l) => !l.done_at && !l.dismissed_at);
    const closed = (loops.data ?? []).filter((l) => l.done_at || l.dismissed_at);
    const today = new Date().toISOString().slice(0, 10);

    const prompt = `${manager} is a community manager at We The Free (a grassroots animal rights movement) and line-manages ${rsl.data.name} (${rsl.data.role ?? "Regional Support Lead"}), who supports volunteer organisers across their region. Today is ${today}.

Below are ${first}'s weekly standups (posted to the staff Discord every Wednesday: worked on, challenge, next week, capacity 0-10, personal update) and ${manager}'s own notes about ${first}, newest first. Read them and call the brief tool.

Write as a thoughtful line manager's assistant: Australian spelling, plain words, no em dashes, call community members "members" (never "volunteers"). Personal updates are shared in trust: mention them only where it helps ${manager} care for ${first}, kindly.

Last 1:1 note: ${lastOneToOne ? day(lastOneToOne.at) : "none yet"}.

Open loops already listed:
${open.map((l) => `- (${l.owner}) ${l.text}`).join("\n") || "- none"}

Closed loops (done or dropped), don't add these again:
${closed.slice(0, 30).map((l) => `- ${l.text}`).join("\n") || "- none"}

Entries:
${list
  .map((e) => `--- ${label[e.kind] ?? e.kind}, ${day(e.at)}\n${String(e.body).slice(0, 2500)}`)
  .join("\n\n")}`;

    const call = async () => {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: Deno.env.get("DESK_RSL_MODEL") ?? "claude-haiku-5-5",
          max_tokens: 1500,
          tools: [TOOL],
          tool_choice: { type: "auto" },
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) {
        console.error(res.status, await res.text());
        return null;
      }
      const out = await res.json();
      const use = (out.content ?? []).find(
        (c: { type: string }) => c.type === "tool_use",
      );
      if (!use) console.error("no tool call", out.stop_reason);
      return use?.input ?? null;
    };
    const b = (await call()) ?? (await call());
    if (!b) return json({ error: "Lana couldn't read this just now." }, 502);

    const based = list[0].at;
    const brief = {
      rsl_id: rslId,
      user_id: user.id,
      focus: String(b.focus ?? "").slice(0, 300) || null,
      mood: b.mood ? String(b.mood).slice(0, 80) : null,
      wins: (Array.isArray(b.wins) ? b.wins : []).slice(0, 4),
      prep: {
        capacity: Number.isInteger(b.capacity) ? b.capacity : null,
        changed: (b.changed ?? []).slice(0, 4),
        talking_points: (b.talking_points ?? []).slice(0, 5),
        care: b.care ?? null,
      },
      based_on: based,
      updated_at: new Date().toISOString(),
    };
    const saved = await db.from("desk_rsl_briefs").upsert(brief);
    if (saved.error) console.error(saved.error);

    const known = new Set(
      (loops.data ?? []).map((l) => l.text.toLowerCase().replace(/\W+/g, " ").trim()),
    );
    const fresh = (Array.isArray(b.new_loops) ? b.new_loops : [])
      .map((l: { text?: string; owner?: string }) => ({
        text: String(l.text ?? "").trim().slice(0, 300),
        owner: l.owner === "me" ? "me" : "them",
      }))
      .filter(
        (l: { text: string }) =>
          l.text && !known.has(l.text.toLowerCase().replace(/\W+/g, " ").trim()),
      )
      .slice(0, 5)
      .map((l: { text: string; owner: string }) => ({
        ...l,
        rsl_id: rslId,
        user_id: user.id,
        origin: "lana",
      }));
    if (fresh.length) {
      const added = await db.from("desk_rsl_loops").insert(fresh);
      if (added.error) console.error(added.error);
    }

    return json({ ...brief, added_loops: fresh.length });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong." }, 500);
  }
});

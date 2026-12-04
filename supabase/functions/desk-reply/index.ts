// My desk: a suggested reply for an open chat (Kai, 4 Dec 2026: "ai basic
// autoreplies … in grey text that you can hit enter or space and put them in
// the chat and then hit enter to send"). Returns one short reply in Kai's
// voice from the chat's recent messages. Nothing is sent from here: the desk
// shows it as grey text, Kai accepts it with Tab, then sends it himself.
// God accounts only (the desk is God only). verify_jwt on.
// Needs ANTHROPIC_API_KEY; optional DESK_REPLY_MODEL (default Sonnet).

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

    const prompt = `You're writing a suggested reply for Kai McBeth, community manager at We The Free (a grassroots animal rights movement; he runs WTF Sydney and supports organisers across Oceania). This is his ${clip(chat?.network, 30) || "chat"} ${chat?.chat_type === "group" ? "group chat" : "chat"} "${clip(chat?.title, 80)}"${chat?.tag && who[chat.tag] ? ` with ${who[chat.tag]}` : ""}.

${lines}

Write the next message Kai would send. Match how Kai writes in this chat (length, casualness, emoji or not, capitals). Usually one or two short sentences, like a real text. Australian spelling. No dashes. Don't promise things, dates or money Kai hasn't already agreed to; if it needs his decision, acknowledge and say he'll get back to them. Don't invent facts. Reply with only the message text, nothing else. If no reply is needed (e.g. the conversation has naturally ended), reply with exactly: NONE`;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: Deno.env.get("DESK_REPLY_MODEL") ?? "claude-sonnet-5-5",
        max_tokens: 300,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      console.error(res.status, await res.text());
      return json({ error: "No suggestion right now." }, 502);
    }
    const out = await res.json();
    const text = (out.content ?? [])
      .filter((c: { type: string }) => c.type === "text")
      .map((c: { text: string }) => c.text)
      .join("")
      .trim()
      .replace(/^["']|["']$/g, "");
    return json({ reply: text === "NONE" ? "" : text.slice(0, 1000) });
  } catch (e) {
    console.error(e);
    return json({ error: "No suggestion right now." }, 500);
  }
});

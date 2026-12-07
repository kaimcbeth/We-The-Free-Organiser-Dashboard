// My Desk: My Voice keeps learning from what you send through the Hub
// (Kai, 7 Dec 2026). Every chat or email reply sent from the desk is saved as
// a voice example, marked by who wrote it, and suggestions can be rated
// "sounds like me" / "doesn't". desk-reply weights your own words above
// suggestions you sent unchanged, and steers away from rated misses.

import type { SupabaseClient } from "@supabase/supabase-js";
import { hash } from "@/lib/voice-import";

export type How = "typed" | "edited" | "ai";

// Who wrote what was sent: ai = sent exactly as the AI wrote it,
// edited = started from AI words and changed, typed = all yours.
export function howWritten(
  sent: string,
  aiTexts: string[],
  startedFromAi: boolean,
): How {
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const s = norm(sent);
  const ai = aiTexts.map(norm).filter(Boolean);
  if (ai.includes(s)) return "ai";
  return startedFromAi ? "edited" : "typed";
}

// Saved quietly: a failure never gets in the way of sending.
export function learnVoice(
  supabase: SupabaseClient,
  v: {
    kind: "chat" | "email";
    chat: string | null;
    prompt: string;
    body: string;
    how: How;
  },
) {
  const body = v.body.trim().slice(0, 2000);
  if (!body) return;
  const prompt = v.prompt.replace(/\s+/g, " ").trim().slice(0, 1000) || null;
  supabase
    .from("desk_voice")
    .upsert(
      {
        source: v.kind === "chat" ? "hub_chat" : "hub_email",
        chat: v.chat?.slice(0, 200) || null,
        prompt,
        body,
        how: v.how,
        sent_at: new Date().toISOString(),
        hash: hash(`${body}|${prompt ?? ""}`),
      },
      { onConflict: "user_id,hash", ignoreDuplicates: true },
    )
    .then(() => {});
}

export type Rating = {
  kind: "chat" | "email";
  chat: string | null;
  prompt: string;
  suggestion: string;
};

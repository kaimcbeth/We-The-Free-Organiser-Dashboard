"use client";

// A subtle "sounds like me / doesn't" on a suggested reply (Kai, 7 Dec 2026:
// "something that I can review autoreplies, like a subtle option to help
// tune the voice further"). A miss can say why; both feed desk-reply.

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Rating } from "@/lib/desk-learn";

function Thumb({ down }: { down?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="13"
      height="13"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={down ? { transform: "rotate(180deg)" } : undefined}
    >
      <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Z" />
      <path d="M7 10l4-7a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2.3l-1.4 7A2 2 0 0 1 17.6 21H7" />
    </svg>
  );
}

export function VoiceRate({ rating }: { rating: Rating }) {
  const [state, setState] = useState<
    | { at: "idle" }
    | { at: "saving" }
    | { at: "why"; id: number }
    | { at: "done"; good: boolean }
  >({ at: "idle" });
  const [why, setWhy] = useState("");

  // A new suggestion starts fresh.
  const [key, setKey] = useState(rating.suggestion);
  if (key !== rating.suggestion) {
    setKey(rating.suggestion);
    setState({ at: "idle" });
    setWhy("");
  }

  async function rate(good: boolean) {
    setState({ at: "saving" });
    const { data, error } = await createClient()
      .from("desk_voice_feedback")
      .insert({
        kind: rating.kind,
        chat: rating.chat?.slice(0, 200) || null,
        prompt:
          rating.prompt.replace(/\s+/g, " ").trim().slice(0, 1000) || null,
        suggestion: rating.suggestion.slice(0, 8000),
        verdict: good ? "good" : "bad",
      })
      .select("id")
      .single();
    if (error) return setState({ at: "idle" });
    setState(
      good ? { at: "done", good } : { at: "why", id: data.id as number },
    );
  }

  async function saveWhy(id: number) {
    const note = why.trim().slice(0, 500);
    if (note)
      await createClient()
        .from("desk_voice_feedback")
        .update({ note })
        .eq("id", id);
    setState({ at: "done", good: false });
  }

  if (state.at === "done")
    return (
      <span className="text-[11px] text-stone-400">
        {state.good ? "Noted: more like this" : "Noted: less like this"}
      </span>
    );
  if (state.at === "why")
    return (
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px]">
        <input
          autoFocus
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              saveWhy(state.id);
            } else if (e.key === "Escape")
              setState({ at: "done", good: false });
          }}
          placeholder="What's off? (optional) e.g. too formal, I'd never say that"
          className="min-w-0 flex-1 rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[11px] placeholder:text-stone-400 focus:border-navy/40 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => saveWhy(state.id)}
          className="text-stone-500 hover:text-navy"
        >
          {why.trim() ? "Save" : "Skip"}
        </button>
      </span>
    );
  return (
    <span className="flex items-center gap-1 text-stone-300">
      <button
        type="button"
        disabled={state.at === "saving"}
        onClick={() => rate(true)}
        title="Sounds like me"
        aria-label="Sounds like me"
        className="rounded p-0.5 hover:text-navy"
      >
        <Thumb />
      </button>
      <button
        type="button"
        disabled={state.at === "saving"}
        onClick={() => rate(false)}
        title="Doesn't sound like me"
        aria-label="Doesn't sound like me"
        className="rounded p-0.5 hover:text-navy"
      >
        <Thumb down />
      </button>
    </span>
  );
}

"use client";

import { useState } from "react";

// Copy the outreach line, or share the /savings page.
export function SavingsShare({ say }: { say: string }) {
  const [done, setDone] = useState<"" | "line" | "link">("");

  function flash(kind: "line" | "link") {
    setDone(kind);
    setTimeout(() => setDone(""), 2000);
  }

  async function copyLine() {
    try {
      await navigator.clipboard.writeText(say);
      flash("line");
    } catch {
      // Clipboard blocked.
    }
  }

  async function share() {
    const url = `${window.location.origin}/savings`;
    const title = "How much do you save eating vegan?";
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Cancelled: fall back to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash("link");
    } catch {
      // Clipboard blocked.
    }
  }

  return (
    <p className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
      <button
        type="button"
        onClick={copyLine}
        className="rounded-full bg-navy px-4 py-1.5 text-white hover:bg-navy/90"
      >
        {done === "line" ? "Copied" : "Copy this line"}
      </button>
      <button
        type="button"
        onClick={share}
        className="rounded-full px-4 py-1.5 text-navy ring-1 ring-navy/20 hover:ring-navy"
      >
        {done === "link" ? "Link copied" : "Share this page"}
      </button>
    </p>
  );
}

"use client";

import { useEffect, useState } from "react";
import { LANA_FRAMES, LANA_PALETTE, type LanaFrame } from "@/lib/lana-sprite";

export type LanaMood = "idle" | "thinking" | "happy" | "excited";

type Run = { x: number; y: number; w: number; c: string };

// Each frame drawn as runs of same-coloured pixels (fewer rects).
const RUNS = Object.fromEntries(
  (Object.keys(LANA_FRAMES) as LanaFrame[]).map((k) => {
    const runs: Run[] = [];
    LANA_FRAMES[k].forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        let w = 1;
        while (row[x + w] === ch) w++;
        if (ch !== ".") runs.push({ x, y, w, c: LANA_PALETTE[ch] });
        x += w;
      }
    });
    return [k, runs];
  }),
) as Record<LanaFrame, Run[]>;

function quiet() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Lana, the Hub's assistant (Kai's dog), as an animated 8-bit sprite.
 *  idle: blinks, now and then twitches an ear or flicks her tail; thinking: tilts her head;
 *  happy: wags her tail. */
export function Lana({
  mood = "idle",
  size = 64,
  className = "",
  title = "Lana",
}: {
  mood?: LanaMood;
  size?: number;
  className?: string;
  title?: string;
}) {
  const [frame, setFrame] = useState<LanaFrame>("idle");

  useEffect(() => {
    const still = quiet();
    let timer: ReturnType<typeof setTimeout>;
    let n = 0;
    const queue: LanaFrame[] = [];
    let nextExtra = Date.now() + 10_000 + Math.random() * 10_000;
    const later = (f: LanaFrame, ms: number) => {
      timer = setTimeout(() => step(f), ms);
    };
    const step = (f: LanaFrame) => {
      setFrame(f);
      n++;
      if (mood === "thinking") {
        if (still) return;
        const seq: LanaFrame[] = ["think", "think", "thinkEar", "think"];
        later(seq[n % seq.length], 450);
      } else if (mood === "excited") {
        // Hovered (Kai, 8 Dec 2026: "tail and ears move lots").
        if (still) return;
        // Tail goes the whole time; the ear only flicks once every ~1.3 s
        // (Kai, 8 Dec 2026: "ear is moving too much when hovering").
        const seq: LanaFrame[] = [
          "wag",
          "idle",
          "wag",
          "idle",
          "wag",
          "idle",
          "wag",
          "idle",
          "wag",
          "idle",
          "wagEar",
          "idle",
        ];
        later(seq[n % seq.length], 110);
      } else if (mood === "happy") {
        if (still) return;
        later(f === "wag" ? (n % 7 === 0 ? "wagBlink" : "idle") : "wag", 170);
      } else if (queue.length) {
        later(queue.shift()!, f === "wag" || f === "idle" ? 180 : 260);
      } else if (f === "idle") {
        // Idle (Kai, 8 Dec 2026: "Only blink (and move tail and ears but not
        // very regularly)"): a blink every few seconds, an ear twitch or a
        // tail flick only every 10–20 s.
        if (still) return;
        const wait = 2500 + Math.random() * 3000;
        if (Date.now() >= nextExtra) {
          nextExtra = Date.now() + wait + 10_000 + Math.random() * 10_000;
          if (Math.random() < 0.5) later("ear", wait);
          else {
            queue.push("idle", "wag", "idle");
            later("wag", wait);
          }
        } else later("blink", wait);
      } else {
        later("idle", f === "blink" ? 140 : 260);
      }
    };
    timer = setTimeout(
      () =>
        step(mood === "thinking" ? "think" : mood === "idle" ? "idle" : "wag"),
      0,
    );
    return () => clearTimeout(timer);
  }, [mood]);

  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      shapeRendering="crispEdges"
      className={`lana-sprite ${className}`}
    >
      <title>{title}</title>
      {RUNS[frame].map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.c} />
      ))}
    </svg>
  );
}

// Shown while one of the Hub's AI helpers is busy: Lana thinking + a line.
export function LanaWorking({
  text,
  dark = false,
  className = "",
}: {
  text: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <p
      role="status"
      className={`flex items-center gap-2 text-sm ${dark ? "text-white/80" : "text-stone-600"} ${className}`}
    >
      <Lana mood="thinking" size={32} />
      <span>{text}</span>
    </p>
  );
}

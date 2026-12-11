"use client";

import { PERSONAL } from "@/lib/desk";
import { useEffect, useState, type ReactNode } from "react";

// A short animated walkthrough of updating the desk script (Kai, 8 Dec 2026:
// "a little like gif/short video walkthrough of updating the script"). Drawn
// mockups, not a screen recording: update the existing project, never a new
// one (a second copy runs alongside and hits Gmail's limits).

const SCENES = [
  {
    title: "Open your existing project",
    text: "Go to script.google.com and open your desk project. Don't make a new project.",
  },
  {
    title: "Copy the newest script",
    text: "Back on the desk, press Copy the script.",
  },
  {
    title: "Paste over the old code",
    text: "Click in the code, press Ctrl+A (Cmd+A on a Mac), then Ctrl+V to paste.",
  },
  {
    title: "Save, then switch it on",
    text: "Click the save icon above the code. If Services on the left doesn't list Gmail, click the + next to it, pick Gmail API and click Add. Then click the box next to Debug, choose start, and click ▷ Run.",
  },
  {
    title: "Check it's on",
    text: "Click the little clock on the far left. You should see exactly one line there.",
  },
];

const STEP_MS = 4200;

export function ScriptWalkthrough() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  // `t` restarts the scene's little animation whenever the scene changes.
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      setI((n) => (n + 1) % SCENES.length);
      setT((n) => n + 1);
    }, STEP_MS);
    return () => clearTimeout(id);
  }, [playing, i]);

  function go(n: number) {
    setI(n);
    setT((x) => x + 1);
  }

  const s = SCENES[i];
  return (
    <div className="overflow-hidden rounded-xl ring-1 ring-stone-200">
      <style>{CSS}</style>
      <div className="relative h-56 bg-stone-100" key={t}>
        {i === 0 && <Projects />}
        {i === 1 && <CopyScene />}
        {i === 2 && <PasteScene />}
        {i === 3 && <RunScene />}
        {i === 4 && <TriggersScene />}
      </div>
      <div className="space-y-2 bg-white px-3 py-2.5">
        <p className="text-sm">
          <span className="mr-1.5 inline-grid h-5 w-5 place-items-center rounded-full bg-navy text-[11px] font-bold text-white">
            {i + 1}
          </span>
          <b>{s.title}.</b> <span className="text-stone-600">{s.text}</span>
        </p>
        <div className="flex items-center gap-1.5">
          {SCENES.map((_, n) => (
            <button
              key={n}
              type="button"
              aria-label={`Step ${n + 1}`}
              onClick={() => go(n)}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200"
            >
              <span
                className={`block h-full bg-pink ${n < i ? "w-full" : n === i && playing ? "wt-fill" : n === i ? "w-full" : "w-0"}`}
                key={n === i ? t : undefined}
              />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPlaying(!playing)}
            className="ml-1 text-xs text-stone-500 hover:text-navy"
          >
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Browser({
  children,
  url = "script.google.com",
}: {
  children: ReactNode;
  url?: string;
}) {
  return (
    <div className="absolute inset-3 overflow-hidden rounded-lg bg-white shadow ring-1 ring-black/5">
      <div className="flex items-center gap-1.5 border-b border-stone-100 bg-stone-50 px-2 py-1.5">
        <span className="h-2 w-2 rounded-full bg-red-300" />
        <span className="h-2 w-2 rounded-full bg-amber-300" />
        <span className="h-2 w-2 rounded-full bg-green-300" />
        <span className="ml-2 truncate rounded bg-white px-2 py-0.5 text-[10px] text-stone-500 ring-1 ring-stone-200">
          {url}
        </span>
      </div>
      <div className="relative h-[calc(100%-26px)]">{children}</div>
    </div>
  );
}

function Cursor({ cls }: { cls: string }) {
  return (
    <svg
      viewBox="0 0 16 20"
      className={`wt-cursor absolute h-5 w-4 drop-shadow ${cls}`}
      aria-hidden
    >
      <path d="M1 1l13 10-6 1 3 6-2 1-3-6-5 4z" fill="#071130" stroke="#fff" />
    </svg>
  );
}

function Projects() {
  return (
    <Browser>
      <div className="p-3">
        <p className="mb-2 text-[11px] font-semibold text-stone-500">
          My projects
        </p>
        <div className="wt-pick flex items-center gap-2 rounded-md px-2 py-1.5 text-xs ring-1 ring-stone-200">
          <span className="grid h-5 w-5 place-items-center rounded bg-[#4285f4] text-[9px] font-bold text-white">
            {"</>"}
          </span>
          <b>{PERSONAL ? "My Desk" : "We The Free Labs Desk"}</b>
          <span className="ml-auto text-[10px] text-stone-400">Open this</span>
        </div>
        <div className="mt-1.5 flex items-center gap-2 px-2 py-1.5 text-xs text-stone-400">
          <span className="grid h-5 w-5 place-items-center rounded bg-stone-200 text-[9px] font-bold">
            +
          </span>
          New project
          <span className="ml-auto rounded bg-red-50 px-1.5 text-[10px] text-red-600">
            not this
          </span>
        </div>
        <Cursor cls="wt-c-projects" />
      </div>
    </Browser>
  );
}

function CopyScene() {
  return (
    <Browser url="we-the-free-labs.vercel.app/desk">
      <div className="p-3">
        <p className="mb-2 text-xs font-bold">
          Connect your email and calendar
        </p>
        <span className="wt-copy relative inline-block rounded-lg bg-pink px-3 py-1.5 text-xs font-semibold text-white">
          <span className="wt-copy-a">Copy the script</span>
          <span className="wt-copy-b absolute inset-0 grid place-items-center">
            Copied
          </span>
        </span>
        <div className="mt-2 space-y-1 rounded-md bg-stone-100 p-2">
          {[70, 85, 55, 78].map((w, n) => (
            <div
              key={n}
              className="h-1.5 rounded bg-stone-300"
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
        <Cursor cls="wt-c-copy" />
      </div>
    </Browser>
  );
}

function PasteScene() {
  return (
    <Browser>
      <Editor>
        <div className="wt-old absolute inset-0 space-y-1.5 p-2">
          {[60, 80, 45, 70, 50, 65].map((w, n) => (
            <div
              key={n}
              className="h-1.5 rounded bg-stone-300"
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
        <div className="wt-new absolute inset-0 space-y-1.5 p-2">
          {[55, 75, 85, 40, 70, 60, 80].map((w, n) => (
            <div
              key={n}
              className="h-1.5 rounded bg-cyan"
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
        <span className="wt-keys absolute right-2 bottom-2 rounded bg-navy px-2 py-1 text-[10px] font-semibold text-white">
          <span className="wt-k1">Ctrl + A</span>
          <span className="wt-k2">Ctrl + V</span>
        </span>
      </Editor>
    </Browser>
  );
}

function RunScene() {
  return (
    <Browser>
      <Editor toolbar>
        <div className="space-y-1.5 p-2">
          {[55, 75, 85, 40, 70].map((w, n) => (
            <div
              key={n}
              className="h-1.5 rounded bg-cyan"
              style={{ width: `${w}%` }}
            />
          ))}
        </div>
        <div className="wt-log absolute inset-x-0 bottom-0 border-t border-stone-200 bg-stone-50 px-2 py-1 text-[10px] text-stone-600">
          Execution completed ✓
        </div>
      </Editor>
      <Cursor cls="wt-c-run" />
    </Browser>
  );
}

function TriggersScene() {
  return (
    <Browser url="script.google.com · Triggers">
      <div className="flex h-full">
        <div className="w-8 space-y-2 border-r border-stone-100 pt-2 text-center text-[11px] text-stone-400">
          <div>{"</>"}</div>
          <div className="wt-pick mx-1 rounded bg-[#e8f0fe] text-[#1a73e8]">
            ⏰
          </div>
        </div>
        <div className="flex-1 p-2">
          <p className="mb-1.5 text-[11px] font-semibold text-stone-500">
            Triggers
          </p>
          <div className="grid grid-cols-3 gap-1 border-b border-stone-100 pb-1 text-[10px] text-stone-400">
            <span>Function</span>
            <span>Event</span>
            <span>Every</span>
          </div>
          <div className="wt-row grid grid-cols-3 gap-1 rounded py-1 text-[11px]">
            <b>tick</b>
            <span>Time-based</span>
            <span>1 minute</span>
          </div>
          <p className="wt-ok mt-2 inline-block rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
            Just one: all good
          </p>
          <p className="mt-1 text-[10px] text-stone-400">
            Two or more? Delete the extras, or stop any old copy.
          </p>
        </div>
      </div>
    </Browser>
  );
}

function Editor({
  children,
  toolbar,
}: {
  children: ReactNode;
  toolbar?: boolean;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-stone-100 px-2 py-1 text-[10px] text-stone-600">
        <b className="text-stone-800">
          {PERSONAL ? "My Desk" : "We The Free Labs Desk"}
        </b>
        <span className="text-stone-400">Code.gs</span>
        {toolbar && (
          <span className="ml-auto flex items-center gap-1.5">
            <span className="wt-save rounded px-1">💾</span>
            <span className="wt-run rounded bg-[#1a73e8] px-1.5 py-0.5 font-semibold text-white">
              ▶ Run
            </span>
            <span className="rounded px-1.5 py-0.5 ring-1 ring-stone-200">
              Debug
            </span>
            <span className="wt-fn rounded px-1.5 py-0.5 ring-1 ring-stone-200">
              start ▾
            </span>
          </span>
        )}
      </div>
      <div className="relative flex-1 bg-white">{children}</div>
    </div>
  );
}

const CSS = `
.wt-fill{animation:wtFill ${STEP_MS}ms linear forwards;width:0}
@keyframes wtFill{to{width:100%}}
.wt-cursor{transition:none;animation-duration:2.6s;animation-fill-mode:forwards;animation-timing-function:ease-in-out}
.wt-c-projects{animation-name:wtCP}
@keyframes wtCP{0%{left:80%;top:85%}60%,100%{left:22%;top:38px}}
.wt-pick{animation:wtPick 2.6s forwards}
@keyframes wtPick{0%,60%{box-shadow:none}70%,100%{box-shadow:0 0 0 2px #e8399f;background:#fdf2f8}}
.wt-c-copy{animation-name:wtCC}
@keyframes wtCC{0%{left:75%;top:80%}55%,100%{left:70px;top:38px}}
.wt-copy-a{animation:wtHide 2.6s forwards}
.wt-copy-b{opacity:0;animation:wtShow 2.6s forwards;background:#00b5d6;border-radius:.5rem}
@keyframes wtHide{0%,62%{opacity:1}68%,100%{opacity:0}}
@keyframes wtShow{0%,62%{opacity:0}68%,100%{opacity:1}}
.wt-old{animation:wtSel 3.6s forwards}
@keyframes wtSel{0%,15%{background:transparent;opacity:1}25%,55%{background:#c7dcfb;opacity:1}62%,100%{opacity:0}}
.wt-new{opacity:0;animation:wtShow2 3.6s forwards}
@keyframes wtShow2{0%,60%{opacity:0}70%,100%{opacity:1}}
.wt-k1{animation:wtK1 3.6s forwards}
.wt-k2{display:none;animation:wtK2 3.6s forwards}
@keyframes wtK1{0%,55%{display:inline}56%,100%{display:none}}
@keyframes wtK2{0%,55%{display:none}56%,100%{display:inline}}
.wt-c-run{animation:wtCR 3.6s ease-in-out forwards}
@keyframes wtCR{0%{right:40%;top:75%}20%,30%{right:98px;top:16px}55%,65%{right:24px;top:16px}80%,100%{right:62px;top:16px}}
.wt-save{animation:wtFlash 3.6s forwards}
@keyframes wtFlash{0%,22%{background:transparent}26%,34%{background:#fde68a}40%,100%{background:transparent}}
.wt-fn{animation:wtFn 3.6s forwards}
@keyframes wtFn{0%,55%{box-shadow:none}60%,100%{box-shadow:0 0 0 2px #e8399f}}
.wt-run{animation:wtRun 3.6s forwards}
@keyframes wtRun{0%,78%{transform:scale(1)}82%{transform:scale(.9)}86%,100%{transform:scale(1)}}
.wt-log{opacity:0;animation:wtShow3 3.6s forwards}
@keyframes wtShow3{0%,88%{opacity:0}95%,100%{opacity:1}}
.wt-row{opacity:0;animation:wtShow4 2.6s forwards}
@keyframes wtShow4{0%,40%{opacity:0;background:transparent}55%{opacity:1;background:#fdf2f8}100%{opacity:1;background:transparent}}
.wt-ok{opacity:0;animation:wtShow5 2.6s forwards}
@keyframes wtShow5{0%,70%{opacity:0}85%,100%{opacity:1}}
@media (prefers-reduced-motion: reduce){.wt-cursor{display:none}}
`;

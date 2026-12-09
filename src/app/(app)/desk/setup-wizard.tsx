"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// One step at a time setup for the desk script (Kai, 9 Dec 2026: "Still feel
// like these instructions are really overwhelming"). One short sentence per
// step, a little picture of Google's script page with the spot to click, and
// only the steps this person still needs.

export type WizardNeeds = {
  token: boolean; // a script has been made
  fresh: boolean; // never connected: new Google project, permissions
  update: boolean; // has to paste the newest script
  gmail: "needed" | "maybe" | "no"; // Gmail API under Services
  projectUrl: string; // where their desk project is (or Google's list)
  newProject: string; // Google's new script page (in the right account)
  account?: string; // the Gmail it must be made in, when we know it
};

type StepId =
  | "start"
  | "copy"
  | "open"
  | "paste"
  | "gmail"
  | "run"
  | "allow"
  | "wait";

const noop = () => () => {};
function useIsMac() {
  return useSyncExternalStore(
    noop,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => true,
  );
}

export function SetupWizard({
  needs,
  busy,
  copied,
  error,
  onMake,
  onCopy,
  onRestart,
  onCheck,
}: {
  needs: WizardNeeds;
  busy: boolean;
  copied: boolean;
  error: string;
  onMake: () => void;
  onCopy: () => void | Promise<void>;
  onRestart: () => void;
  onCheck: () => void;
}) {
  const mac = useIsMac();
  const key = mac ? "Cmd" : "Ctrl";
  const steps: StepId[] = !needs.token
    ? ["start"]
    : [
        ...(needs.update
          ? (["copy", "open", "paste"] as StepId[])
          : (["open"] as StepId[])),
        ...(needs.gmail !== "no" ? (["gmail"] as StepId[]) : []),
        "run",
        "allow",
        "wait",
      ];
  const [at, setAt] = useState(0);
  const i = Math.min(at, steps.length - 1);
  const step = steps[i];
  const next = () => setAt(i + 1);

  // On the last step, look every 8 seconds for the script's first check-in.
  useEffect(() => {
    if (step !== "wait") return;
    const t = setInterval(onCheck, 8000);
    return () => clearInterval(t);
  }, [step, onCheck]);

  const openHref = needs.fresh ? needs.newProject : needs.projectUrl;

  const content: Record<
    StepId,
    { say: React.ReactNode; pic?: React.ReactNode; action: React.ReactNode }
  > = {
    start: {
      say: "Put your Gmail inbox and calendar on the desk. It takes about two minutes, once.",
      action: (
        <Big onClick={onMake} disabled={busy}>
          {busy ? "Getting it ready…" : "Get started"}
        </Big>
      ),
    },
    copy: {
      say: "Copy your desk script.",
      action: (
        <Big
          onClick={async () => {
            await onCopy();
            next();
          }}
        >
          Copy it
        </Big>
      ),
    },
    open: {
      say: (
        <>
          {copied && (
            <span className="mb-2 block text-sm font-semibold text-emerald-600">
              ✓ Copied
            </span>
          )}
          {needs.fresh
            ? needs.account
              ? `Open a new Google script page in ${needs.account}. If Google shows another account, switch to it first (your picture, top right).`
              : "Open a new Google script page. Use the Gmail account you want on the desk."
            : needs.projectUrl.includes("/projects/")
              ? "Open your desk script in Google."
              : "Open Google's script page, then click Untitled project. That's your desk script."}
        </>
      ),
      pic:
        !needs.fresh && !needs.projectUrl.includes("/projects/") ? (
          <ListPic />
        ) : undefined,
      action: (
        <a
          href={openHref}
          target="_blank"
          rel="noreferrer"
          onClick={() => setTimeout(next, 300)}
          className={BIG}
        >
          Open it in a new tab
        </a>
      ),
    },
    paste: {
      say: (
        <>
          Click in the code, press <b>{key}+A</b>, then <b>{key}+V</b>. Then
          click the save icon.
        </>
      ),
      pic: <EditorPic spot="paste" />,
      action: <Big onClick={next}>Done. Next</Big>,
    },
    gmail: {
      say: (
        <>
          Click the <b>+</b> next to <b>Services</b>, choose <b>Gmail API</b>,
          then click <b>Add</b>.
        </>
      ),
      pic: <EditorPic spot="gmail" />,
      action: (
        <div className="flex flex-col items-center gap-2">
          <Big onClick={next}>Done. Next</Big>
          {needs.gmail === "maybe" && (
            <button
              type="button"
              onClick={next}
              className="text-xs text-stone-500 underline"
            >
              Gmail is already under Services
            </button>
          )}
        </div>
      ),
    },
    run: {
      say: (
        <>
          In the box above the code, choose <b>start</b>. Then click{" "}
          <b>▷ Run</b>.
        </>
      ),
      pic: <EditorPic spot="run" />,
      action: <Big onClick={next}>Done. Next</Big>,
    },
    allow: {
      say: (
        <>
          If Google asks for permission, click <b>Review permissions</b>, then{" "}
          <b>Advanced</b>, then <b>Go to … (unsafe)</b>, then <b>Allow</b>.
        </>
      ),
      pic: <AllowPic />,
      action: (
        <div className="flex flex-col items-center gap-1">
          <Big onClick={next}>Done. Next</Big>
          <span className="text-xs text-stone-500">
            It says unsafe only because Google hasn&apos;t checked your own
            script.
          </span>
        </div>
      ),
    },
    wait: {
      say: "That's it. Your desk fills up within a minute, and this goes away by itself.",
      action: (
        <div className="flex flex-col items-center gap-2 text-sm text-stone-500">
          <span className="flex items-center gap-2">
            <span className="size-2 animate-pulse rounded-full bg-pink" />
            Waiting to hear from Google…
          </span>
          <span className="text-xs">
            Nothing after a few minutes?{" "}
            <button
              type="button"
              onClick={() => setAt(0)}
              className="underline"
            >
              Go through the steps again
            </button>{" "}
            or{" "}
            <button type="button" onClick={onRestart} className="underline">
              start over
            </button>
            .
          </span>
        </div>
      ),
    },
  };
  const c = content[step];

  return (
    <div className="space-y-4 text-center">
      {steps.length > 1 && (
        <div className="flex items-center justify-between text-xs text-stone-500">
          <button
            type="button"
            onClick={() => setAt(i - 1)}
            className={i === 0 ? "invisible" : "hover:text-navy"}
          >
            ‹ Back
          </button>
          <span
            className="flex gap-1.5"
            aria-label={`Step ${i + 1} of ${steps.length}`}
          >
            {steps.map((s, n) => (
              <span
                key={s}
                className={`size-2 rounded-full ${n === i ? "bg-pink" : n < i ? "bg-navy" : "bg-stone-200"}`}
              />
            ))}
          </span>
          <span className="invisible">‹ Back</span>
        </div>
      )}
      <p className="text-balance text-lg font-semibold text-navy">{c.say}</p>
      {c.pic && <div className="flex justify-center">{c.pic}</div>}
      <div className="flex justify-center">{c.action}</div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

const BIG =
  "inline-block rounded-xl bg-pink px-6 py-3 text-base font-semibold text-white shadow-sm hover:brightness-105 disabled:opacity-50";

function Big({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={BIG}>
      {children}
    </button>
  );
}

// A simplified drawing of Google's script page with the place to click ringed.
const RING = "rounded ring-2 ring-pink ring-offset-1 animate-pulse";

// Google's My Projects list, with the desk script ringed.
function ListPic() {
  return (
    <div className="mx-auto w-full max-w-md overflow-hidden rounded-xl bg-white text-left text-sm ring-1 ring-stone-300">
      <div className="border-b border-stone-200 px-4 py-2 font-medium text-navy">
        Apps Script <span className="ml-2 text-stone-400">My Projects</span>
      </div>
      <div className="flex px-4 py-1.5 text-xs text-stone-400">
        <span className="flex-1">Project</span>
        <span className="w-20">Owner</span>
      </div>
      <div className="px-3 pb-3">
        <div className={`flex items-center px-1 py-1.5 ${RING}`}>
          <span className="mr-2 inline-block h-4 w-4 rounded-sm bg-blue-500" />
          <span className="flex-1 font-medium text-navy">Untitled project</span>
          <span className="w-20 text-stone-500">Me</span>
        </div>
      </div>
    </div>
  );
}

function EditorPic({ spot }: { spot: "paste" | "gmail" | "run" }) {
  return (
    <div
      className={`relative w-80 overflow-hidden rounded-lg border border-stone-300 bg-white text-left text-[10px] text-stone-600 shadow-sm ${spot === "gmail" ? "h-40" : ""}`}
    >
      <div className="flex items-center gap-2 border-b border-stone-200 px-2 py-1.5">
        <span className="font-medium text-stone-700">Apps Script</span>
        <span className="text-stone-400">Untitled project</span>
      </div>
      <div className="flex">
        <div className="w-20 space-y-1.5 border-r border-stone-200 p-2">
          <div>Files</div>
          <div className="flex justify-between">
            Libraries <span>+</span>
          </div>
          <div
            className={`flex justify-between px-0.5 ${spot === "gmail" ? RING : ""}`}
          >
            Services <span className="font-bold">+</span>
          </div>
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2 border-b border-stone-200 px-2 py-1">
            <span
              className={`px-0.5 ${spot === "paste" ? RING : ""}`}
              title="Save"
            >
              <FloppyIcon />
            </span>
            <span className={`px-0.5 ${spot === "run" ? RING : ""}`}>
              ▷ Run
            </span>
            <span>Debug</span>
            <span
              className={`rounded border border-stone-300 px-1 ${spot === "run" ? RING : ""}`}
            >
              {spot === "run" ? "start" : "tick"} ▾
            </span>
          </div>
          <div
            className={`m-1.5 space-y-1 p-1.5 ${spot === "paste" ? RING : ""}`}
          >
            {[70, 50, 85, 40, 60].map((w, n) => (
              <div
                key={n}
                className="h-1.5 rounded bg-stone-200"
                style={{ width: `${w}%` }}
              />
            ))}
          </div>
        </div>
      </div>
      {spot === "gmail" && (
        <div className="absolute top-14 left-16 w-36 rounded-md border border-stone-300 bg-white p-2 shadow-lg">
          <div className="mb-1 font-medium text-stone-700">Add a service</div>
          <div className="text-stone-400">Drive API</div>
          <div className={`px-0.5 font-medium text-stone-800 ${RING}`}>
            Gmail API
          </div>
          <div className="text-stone-400">Sheets API</div>
          <div className="mt-1.5 flex justify-end">
            <span className="rounded bg-blue-600 px-2 py-0.5 text-white">
              Add
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function AllowPic() {
  return (
    <div className="w-72 space-y-1.5 rounded-lg border border-stone-300 bg-white p-3 text-left text-[10px] text-stone-600 shadow-sm">
      <div className="font-medium text-stone-800">
        Google hasn&apos;t verified this app
      </div>
      <div className="h-1.5 w-4/5 rounded bg-stone-200" />
      <div className="text-stone-500 underline">Advanced</div>
      <div className={`inline-block px-0.5 text-blue-700 underline ${RING}`}>
        Go to Untitled project (unsafe)
      </div>
      <div className="flex justify-end pt-1">
        <span className={`rounded bg-blue-600 px-2 py-0.5 text-white ${RING}`}>
          Allow
        </span>
      </div>
    </div>
  );
}

function FloppyIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="inline size-3"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M2.5 2.5h8.5l2.5 2.5v8.5h-11z" />
      <path d="M5 2.5v3.5h5V2.5M5 13.5V9.5h6v4" />
    </svg>
  );
}

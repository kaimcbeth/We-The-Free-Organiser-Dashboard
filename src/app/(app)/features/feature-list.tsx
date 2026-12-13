"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  FEATURE_AREAS,
  HUB_FEATURES,
  byUsage,
  bySaved,
  usageOf,
  type FeatureArea,
  type FeatureUsageData,
  type HubFeature,
} from "@/lib/hub-features";

const LOCAL_KEY = "wtf-feature-order";
const SQL_EDITOR =
  "https://supabase.com/dashboard/project/jmslxbygvmjtwwxuzkrt/sql/new";

type View = "used" | "mine";
type SaveState = "" | "saving" | "saved" | "error" | "local";

export function FeatureList({
  usage,
  saved,
  days,
  ranges,
}: {
  usage: FeatureUsageData | null;
  saved: string[] | null; // null = the order table isn't there yet
  days: number;
  ranges: number[];
}) {
  const used = useMemo(() => byUsage(HUB_FEATURES, usage), [usage]);
  const [view, setView] = useState<View>("used");
  const [mine, setMine] = useState<HubFeature[]>(() =>
    saved?.length ? bySaved(HUB_FEATURES, saved, usage) : used,
  );
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<FeatureArea | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>("");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localLoaded = useRef(false);

  const list = view === "used" ? used : mine;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtering = words.length > 0 || area !== null;
  const shown = list.filter(
    (f) =>
      (!area || f.area === area) &&
      words.every((w) =>
        `${f.name} ${f.about} ${f.area} ${f.who}`.toLowerCase().includes(w),
      ),
  );
  const rank = new Map(list.map((f, i) => [f.key, i + 1]));
  const top = Math.max(1, ...used.map((f) => usageOf(f, usage).total));
  const canDrag = view === "mine" && !filtering;

  function openMine() {
    // Before the database change, the order lives on this device.
    if (saved === null && !localLoaded.current) {
      localLoaded.current = true;
      try {
        const keys = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]");
        if (Array.isArray(keys) && keys.length)
          setMine(bySaved(HUB_FEATURES, keys, usage));
      } catch {}
    }
    setView("mine");
  }

  function store(next: HubFeature[]) {
    setMine(next);
    const keys = next.map((f) => f.key);
    if (timer.current) clearTimeout(timer.current);
    if (saved === null) {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(keys));
      setSave("local");
      return;
    }
    setSave("saving");
    timer.current = setTimeout(async () => {
      const { error } = await createClient().rpc("set_hub_feature_order", {
        p_keys: keys,
      });
      setSave(error ? "error" : "saved");
    }, 800);
  }

  function move(from: number, to: number, base = mine) {
    if (to < 0 || to >= base.length || from === to) return base;
    const n = [...base];
    const [x] = n.splice(from, 1);
    n.splice(to, 0, x);
    return n;
  }

  async function copyList() {
    const text = shown
      .map(
        (f) =>
          `${rank.get(f.key)}. ${f.icon} ${f.name} (${f.area}): ${f.about}`,
      )
      .join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const since = usage?.since
    ? new Date(usage.since).toLocaleDateString("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Australia/Sydney",
      })
    : null;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-navy">
        <span aria-hidden>🧪</span> Labs feature ranking
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        Every feature on the Hub, {HUB_FEATURES.length} in all. Most used ranks
        them by how much people use them; My order is yours to drag into the
        order you want to bring them over to the main system. Only you see this
        page.
      </p>

      {(usage === null || saved === null) && (
        <div className="mt-3 rounded-xl bg-yellow-50 p-3 text-sm text-stone-700 ring-1 ring-yellow-200">
          Usage numbers and saving your order need one database change. Paste{" "}
          <span className="font-semibold">hub_features.sql</span> into the{" "}
          <a
            href={SQL_EDITOR}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-navy underline"
          >
            SQL editor
          </a>{" "}
          and press Run. Until then, your order is kept on this device only.
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-full bg-white p-0.5 ring-1 ring-black/10">
          {(
            [
              ["used", "Most used"],
              ["mine", "My order"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => (v === "mine" ? openMine() : setView("used"))}
              className={`rounded-full px-3 py-1 text-sm font-medium ${
                view === v ? "bg-navy text-white" : "text-stone-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {usage && (
          <div className="flex gap-1">
            {ranges.map((d) => (
              <Link
                key={d}
                href={d ? `/features?days=${d}` : "/features"}
                className={`rounded-full px-2.5 py-1 text-xs ${
                  d === days
                    ? "bg-stone-800 text-white"
                    : "bg-white text-stone-600 ring-1 ring-black/10 hover:bg-stone-50"
                }`}
              >
                {d ? `${d} days` : "All time"}
              </Link>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={copyList}
          className="ml-auto text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
        >
          {copied ? "Copied" : "Copy as a list"}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search features"
          className="w-full rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-black/10 focus:ring-2 focus:ring-pink focus:outline-none sm:w-56"
        />
        <button
          type="button"
          onClick={() => setArea(null)}
          className={chip(area === null)}
        >
          All areas
        </button>
        {FEATURE_AREAS.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setArea(area === a ? null : a)}
            className={chip(area === a)}
          >
            {a}
          </button>
        ))}
      </div>

      <p className="mt-3 min-h-5 text-xs text-stone-500">
        {view === "used" ? (
          <>
            Uses = pages opened + things people made (check-ins, photos,
            answers…) + actions ticked off
            {since && <>, counted since {since}</>}. Features with no number
            work inside other pages and aren&apos;t counted on their own.
          </>
        ) : filtering ? (
          "Clear the search and area to drag features into a new order."
        ) : (
          <>
            Drag a feature, or use the arrows.{" "}
            <button
              type="button"
              onClick={() => store(used)}
              className="font-medium text-stone-600 underline"
            >
              Start again from most used
            </button>
            <span className="ml-2 font-medium">
              {save === "saving" && "Saving…"}
              {save === "saved" && "Saved"}
              {save === "local" && "Kept on this device"}
              {save === "error" && (
                <span className="text-red-600">
                  Couldn&apos;t save. Try again.
                </span>
              )}
            </span>
          </>
        )}
      </p>

      <ol className="mt-2 divide-y divide-black/5 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
        {shown.map((f) => {
          const u = usageOf(f, usage);
          const i = mine.findIndex((m) => m.key === f.key);
          return (
            <li
              key={f.key}
              draggable={canDrag}
              onDragStart={(e) => {
                setDragging(f.key);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!canDrag || !dragging) return;
                e.preventDefault();
                if (dragging === f.key) return;
                const from = mine.findIndex((m) => m.key === dragging);
                setMine(move(from, i));
              }}
              onDragEnd={() => {
                setDragging(null);
                store(mine);
              }}
              className={`flex items-start gap-3 px-3 py-3 sm:px-4 ${
                dragging === f.key ? "bg-pink/10" : ""
              } ${canDrag ? "cursor-grab" : ""}`}
            >
              {canDrag && (
                <span aria-hidden className="mt-2.5 text-stone-300">
                  ⠿
                </span>
              )}
              <span className="mt-2 w-6 shrink-0 text-right text-xs text-stone-400 tabular-nums">
                {rank.get(f.key)}
              </span>
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-xl"
              >
                {f.icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-navy">{f.name}</span>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">
                    {f.area}
                  </span>
                  {f.auto && (
                    <span className="rounded-full bg-cyan/20 px-2 py-0.5 text-[11px] text-cyan-800">
                      Runs by itself
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-stone-600">{f.about}</p>
                <p className="mt-0.5 text-xs text-stone-400">{f.who}</p>
                {u.total > 0 && (
                  <div className="mt-1.5 h-1 rounded-full bg-stone-100">
                    <div
                      className="h-1 rounded-full bg-pink"
                      style={{
                        width: `${Math.max(2, (u.total / top) * 100)}%`,
                      }}
                    />
                  </div>
                )}
              </div>
              <div className="w-14 shrink-0 text-right sm:w-28">
                {usage && u.tracked ? (
                  <>
                    <div className="text-lg font-bold text-navy tabular-nums">
                      {u.total.toLocaleString("en-AU")}
                    </div>
                    <div className="hidden text-[11px] leading-tight text-stone-400 sm:block">
                      {usageLine(u)}
                    </div>
                  </>
                ) : (
                  <div className="mt-2 text-[11px] text-stone-400">
                    {usage ? "Not counted" : ""}
                  </div>
                )}
                {canDrag && (
                  <div className="mt-1 flex justify-end gap-0.5">
                    <button
                      type="button"
                      aria-label={`Move ${f.name} up`}
                      disabled={i === 0}
                      onClick={() => store(move(i, i - 1))}
                      className="rounded px-1.5 text-stone-500 hover:text-navy disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${f.name} down`}
                      disabled={i === mine.length - 1}
                      onClick={() => store(move(i, i + 1))}
                      className="rounded px-1.5 text-stone-500 hover:text-navy disabled:opacity-30"
                    >
                      ↓
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="px-4 py-6 text-center text-sm text-stone-500">
            No features match.
          </li>
        )}
      </ol>
    </div>
  );
}

function chip(on: boolean) {
  return `rounded-full px-2.5 py-1 text-xs ${
    on
      ? "bg-pink font-semibold text-navy"
      : "bg-white text-stone-600 ring-1 ring-black/10 hover:bg-stone-50"
  }`;
}

function usageLine(u: { opens: number; made: number; ticked: number }) {
  const parts = [
    u.opens && `${u.opens.toLocaleString("en-AU")} opened`,
    u.made && `${u.made.toLocaleString("en-AU")} made`,
    u.ticked && `${u.ticked.toLocaleString("en-AU")} ticked`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "uses";
}

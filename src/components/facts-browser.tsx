"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  TOPICS,
  factPath,
  matchesFact,
  type FactCard,
  type Topic,
} from "@/lib/fact-cards";

// Phone-first fact cards for street outreach: search, topic chips, the
// common objections as questions to tap, and a share link per card. The page
// (and its scripts) is kept by the service worker, so it opens with no signal
// once it has been opened once.

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

export function FactsBrowser({
  facts,
  openSlug = null,
}: {
  facts: FactCard[];
  openSlug?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [open, setOpen] = useState<string | null>(openSlug);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

  // Keep this page (and the cards in it) on the phone for no-signal use.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.includes("/_next/static/"));
        reg.active?.postMessage({
          type: "cache-facts",
          urls: [location.pathname, "/facts", ...urls],
        });
      })
      .catch(() => {});
  }, []);

  // Shared links open straight on their card.
  useEffect(() => {
    if (!openSlug) return;
    document
      .getElementById(`fact-${openSlug}`)
      ?.scrollIntoView({ block: "center" });
  }, [openSlug]);

  const shown = useMemo(
    () =>
      facts.filter(
        (f) => (!topic || f.topic === topic) && matchesFact(f, query),
      ),
    [facts, topic, query],
  );
  const objections = shown.filter((f) => f.kind === "objection");
  const plain = shown.filter((f) => f.kind === "fact");

  function toggle(slug: string) {
    const next = open === slug ? null : slug;
    setOpen(next);
    history.replaceState(null, "", next ? factPath(next) : "/facts");
  }

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-4 bg-background/95 px-4 pb-2 pt-2 backdrop-blur">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search: protein, milk, cost…"
          aria-label="Search the facts"
          className="w-full rounded-full bg-white px-4 py-2.5 text-base text-navy shadow-sm ring-1 ring-black/10 outline-none focus:ring-2 focus:ring-pink"
        />
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 text-sm font-semibold [scrollbar-width:none]">
          <Chip on={topic === null} onClick={() => setTopic(null)}>
            All
          </Chip>
          {TOPICS.map((t) => (
            <Chip
              key={t.key}
              on={topic === t.key}
              onClick={() => setTopic(topic === t.key ? null : t.key)}
            >
              <span aria-hidden className="mr-1">
                {t.emoji}
              </span>
              {t.label}
            </Chip>
          ))}
        </div>
      </div>

      {!online && (
        <p className="mt-2 rounded-xl bg-yellow/40 px-3 py-2 text-sm text-navy">
          You&apos;re offline, so these are the cards saved on this phone.
        </p>
      )}

      {shown.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
          {facts.length === 0
            ? "No fact cards yet. Check back soon."
            : "Nothing matches that. Try another word."}
        </p>
      )}

      {objections.length > 0 && (
        <section className="mt-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-pink-ink">
            Common objections
          </h2>
          <p className="text-sm text-stone-500">
            Tap the question someone asked.
          </p>
          <ul className="mt-2 space-y-2">
            {objections.map((f) => (
              <Card
                key={f.id}
                fact={f}
                open={open === f.slug}
                onToggle={() => toggle(f.slug)}
              />
            ))}
          </ul>
        </section>
      )}

      {plain.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xs font-bold uppercase tracking-wider text-pink-ink">
            Quick facts
          </h2>
          <ul className="mt-2 space-y-2">
            {plain.map((f) => (
              <Card
                key={f.id}
                fact={f}
                open={open === f.slug}
                onToggle={() => toggle(f.slug)}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 ring-1 ${
        on
          ? "bg-navy text-white ring-navy"
          : "bg-white text-navy ring-black/10 hover:ring-navy/40"
      }`}
    >
      {children}
    </button>
  );
}

function Card({
  fact: f,
  open,
  onToggle,
}: {
  fact: FactCard;
  open: boolean;
  onToggle: () => void;
}) {
  const topic = TOPICS.find((t) => t.key === f.topic);
  const objection = f.kind === "objection" && f.question;
  return (
    <li
      id={`fact-${f.slug}`}
      className={`scroll-mt-32 overflow-hidden rounded-2xl bg-white text-navy shadow-sm ring-1 ${
        open ? "ring-pink" : "ring-black/5"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start gap-3 px-4 py-3 text-left"
      >
        <span aria-hidden className="mt-0.5 text-lg leading-none">
          {topic?.emoji}
        </span>
        <span className="min-w-0 flex-1 font-semibold leading-snug">
          {objection ? `“${f.question}”` : f.headline}
        </span>
        <span
          aria-hidden
          className={`mt-1 text-xs text-stone-400 transition-transform ${open ? "rotate-180" : ""}`}
        >
          ▼
        </span>
      </button>
      {open && (
        <div className="border-t border-stone-100 px-4 pb-4 pt-3">
          {objection && (
            <p className="text-lg font-bold leading-snug text-pink-ink">
              {f.headline}
            </p>
          )}
          <p
            className={`${objection ? "mt-1.5" : ""} text-[15px] leading-relaxed text-stone-700`}
          >
            {f.answer}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {f.source_url ? (
              <a
                href={f.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 text-xs text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-navy"
              >
                Source: {f.source_label ?? new URL(f.source_url).hostname} ↗
              </a>
            ) : (
              <span />
            )}
            <ShareButton fact={f} />
          </div>
        </div>
      )}
    </li>
  );
}

function ShareButton({ fact: f }: { fact: FactCard }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  async function share() {
    const url = `${location.origin}${factPath(f.slug)}`;
    const text = f.question ? `${f.question} ${f.headline}` : f.headline;
    if (navigator.share) {
      try {
        await navigator.share({ title: f.headline, text, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button
      type="button"
      onClick={share}
      className="rounded-full px-3 py-1 text-sm font-semibold text-navy ring-1 ring-navy/20 hover:ring-navy"
    >
      {copied ? "Link copied" : "Share"}
    </button>
  );
}

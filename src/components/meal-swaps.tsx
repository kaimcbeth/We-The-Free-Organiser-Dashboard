"use client";

import { useState } from "react";
import {
  CHEAPER_SWAPS,
  DEARER_SWAPS,
  MEALS,
  PRICES,
  PRICES_CHECKED,
  type Meal,
  type Swap,
  costOf,
  mealSavings,
  searchMeals,
  verdictOf,
} from "@/lib/meal-swaps";

const dollars = (n: number) => `$${n.toFixed(2)}`;

const BY_SAVING = [...MEALS].sort(
  (a, b) => mealSavings(b).saved - mealSavings(a).saved,
);
const GO_TO = 4;

// Search a meal you already eat, open it, see each swap and what it costs
// (Kai, 14 Dec 2026; lives on the savings page).
export function MealSwaps() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const searching = q.trim().length > 0;
  const found = searching
    ? searchMeals(q).sort((a, b) => mealSavings(b).saved - mealSavings(a).saved)
    : BY_SAVING;

  const list = (meals: Meal[]) => (
    <ul className="space-y-2">
      {meals.map((m) => (
        <MealRow
          key={m.key}
          meal={m}
          open={open === m.key}
          onToggle={() => setOpen(open === m.key ? null : m.key)}
        />
      ))}
    </ul>
  );

  return (
    <div>
      <label htmlFor="meal-search" className="sr-only">
        Search a meal
      </label>
      <input
        id="meal-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search a meal: spag bol, tacos, curry…"
        autoComplete="off"
        className="w-full rounded-xl bg-white px-4 py-2.5 text-navy shadow-sm ring-1 ring-black/10 outline-none focus:ring-2 focus:ring-pink"
      />

      <div className="mt-3">
        {searching ? (
          found.length ? (
            list(found)
          ) : (
            <p className="rounded-xl bg-stone-100 p-4 text-sm text-stone-600">
              No meal matches that yet. Try the swaps at a glance below: mince,
              chicken, butter, cream and eggs cover most meals.
            </p>
          )
        ) : (
          <>
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Go-to meals: the biggest savings
            </p>
            <div className="mt-2">{list(found.slice(0, GO_TO))}</div>
            <p className="mt-5 text-xs font-bold uppercase tracking-wider text-stone-500">
              More meals
            </p>
            <div className="mt-2">{list(found.slice(GO_TO))}</div>
          </>
        )}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-cyan/15 p-4 text-navy ring-1 ring-cyan/40">
          <p className="font-semibold">Swaps that are cheaper</p>
          <ul className="mt-2 space-y-2 text-sm">
            {CHEAPER_SWAPS.map((s) => (
              <li key={s.from}>
                <span className="font-semibold">{s.from}</span> → {s.to}
                <span className="block text-xs text-stone-600">{s.why}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-stone-100 p-4 text-navy">
          <p className="font-semibold">Swaps that cost more</p>
          <p className="mt-1 text-xs text-stone-600">
            Fine to enjoy, just don&apos;t count them as savings.
          </p>
          <ul className="mt-2 space-y-2 text-sm">
            {DEARER_SWAPS.map((s) => (
              <li key={s.item}>
                <span className="font-semibold">{s.item}</span>
                <span className="block text-xs text-stone-600">{s.why}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <details className="mt-3 text-xs text-stone-500">
        <summary className="cursor-pointer">
          Prices used ({PRICES_CHECKED})
        </summary>
        <p className="mt-2">
          Normal shelf prices for everyday packs, not specials. Prices change
          and vary by store.
        </p>
        <ul className="mt-2 space-y-0.5">
          {Object.values(PRICES).map((p) => (
            <li key={p.name}>{p.pack}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function MealRow({
  meal,
  open,
  onToggle,
}: {
  meal: Meal;
  open: boolean;
  onToggle: () => void;
}) {
  const { saved, dearer } = mealSavings(meal);
  const perServe = saved / meal.serves;
  return (
    <li className="rounded-2xl bg-white text-navy shadow-sm ring-1 ring-black/5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span aria-hidden className="text-2xl">
          {meal.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">{meal.name}</span>
          <span className="block text-xs text-stone-500">
            Serves {meal.serves}
          </span>
        </span>
        <SavingPill saved={meal.costsMore ? -1 : saved} />
        <span
          aria-hidden
          className={`text-xs text-stone-400 transition ${open ? "rotate-180" : ""}`}
        >
          ▼
        </span>
      </button>
      {open && (
        <div className="border-t border-stone-100 px-4 pb-4 pt-3">
          <ul className="space-y-3">
            {meal.swaps.map((s) => (
              <SwapLine key={s.from.what} swap={s} />
            ))}
          </ul>
          <p className="mt-4 rounded-xl bg-yellow/40 px-3 py-2 text-sm font-semibold">
            {meal.costsMore
              ? "This one costs more as a straight swap."
              : saved >= 0.1
                ? `The cheaper swaps save about ${dollars(saved)} a meal, ${dollars(perServe)} a serve.`
                : saved <= -0.1
                  ? `These swaps cost about ${dollars(-saved)} more a meal.`
                  : "These swaps cost about the same."}
            {dearer.length > 0 &&
              !meal.costsMore &&
              ` Not counting ${dearer.join(" or ").toLowerCase()}, which costs more.`}
          </p>
          {meal.note && (
            <p className="mt-2 text-xs text-stone-600">{meal.note}</p>
          )}
        </div>
      )}
    </li>
  );
}

function SavingPill({ saved }: { saved: number }) {
  if (saved >= 0.1)
    return (
      <span className="shrink-0 rounded-full bg-cyan/25 px-2.5 py-1 text-xs font-semibold">
        Save {dollars(saved)}
      </span>
    );
  if (saved <= -0.1)
    return (
      <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-600">
        Costs more
      </span>
    );
  return null;
}

function SwapLine({ swap }: { swap: Swap }) {
  const verdict = verdictOf(swap);
  const a = costOf(swap.from);
  const b = costOf(swap.to);
  return (
    <li className="text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-stone-500">{swap.from.what}</p>
          <p className="font-semibold">→ {swap.to.what}</p>
        </div>
        <div className="shrink-0 text-right">
          {verdict === "cheaper" && (
            <span className="rounded-full bg-cyan/25 px-2 py-0.5 text-xs font-semibold">
              Cheaper
            </span>
          )}
          {verdict === "dearer" && (
            <span className="rounded-full bg-pink/20 px-2 py-0.5 text-xs font-semibold text-pink-ink">
              Costs more
            </span>
          )}
          {verdict === "same" && (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">
              About the same
            </span>
          )}
          <p className="mt-1 text-xs text-stone-500">
            {a !== null && dollars(a)}
            {a !== null && " → "}
            {b === null ? "more" : b === 0 ? "free" : dollars(b)}
          </p>
        </div>
      </div>
      {swap.tip && <p className="mt-1 text-xs text-stone-600">{swap.tip}</p>}
    </li>
  );
}

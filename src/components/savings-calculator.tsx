"use client";

import { useState } from "react";
import { ESTIMATES, PERIODS, type Period, yearly } from "@/lib/vegan-savings";

const money = (n: number) =>
  `$${Math.round(n).toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

// Rounded to the nearest $10 so it doesn't look more exact than it is.
const round10 = (n: number) => Math.round(n / 10) * 10;

function range(bill: number, low: number, high: number) {
  const a = money(round10(bill * low));
  const b = money(round10(bill * high));
  return a === b ? a : `${a}–${b}`;
}

// Shopping bill → estimated yearly savings (Kai, 14 Dec 2026).
export function SavingsCalculator() {
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState<Period>("week");
  const [copied, setCopied] = useState(false);

  const value = Number(amount.replace(/[^0-9.]/g, ""));
  const bill = value > 0 ? yearly(value, period) : 0;
  const trial = ESTIMATES.find((e) => e.key === "trial")!;
  const lowest = Math.min(...ESTIMATES.map((e) => e.low));
  const highest = Math.max(...ESTIMATES.map((e) => e.high));
  const periodWord = PERIODS.find((p) => p.key === period)!.label.toLowerCase();

  async function copy() {
    const text = `On a ${money(value)} ${periodWord} shopping bill (${money(bill)} a year), eating vegan could save about ${money(round10(bill * trial.low))} a year, and somewhere between ${range(bill, lowest, highest)} depending on the study. Sources: Oxford (Lancet Planetary Health 2021), JAMA Network Open 2023. ${window.location.origin}/savings`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: nothing to do.
    }
  }

  return (
    <div className="rounded-2xl bg-navy p-5 text-white shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wider text-pink">
        Savings calculator
      </p>
      <label
        htmlFor="bill"
        className="mt-2 block text-lg font-semibold leading-snug"
      >
        How much is the shopping bill?
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl bg-white px-3 text-navy ring-2 ring-transparent focus-within:ring-pink">
          <span className="text-lg font-semibold text-stone-500">$</span>
          <input
            id="bill"
            inputMode="decimal"
            autoComplete="off"
            placeholder="200"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-28 bg-transparent px-1.5 py-2 text-lg font-semibold outline-none"
          />
        </div>
        <div className="flex gap-1 rounded-full bg-white/10 p-1">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              aria-pressed={period === p.key}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                period === p.key
                  ? "bg-pink text-navy"
                  : "text-white/80 hover:text-white"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-white/60">
        Groceries only, for however many people the bill feeds.
      </p>

      {bill > 0 ? (
        <>
          <div className="mt-5 rounded-xl bg-white/10 p-4">
            <p className="text-sm text-white/80">
              That&apos;s {money(bill)} a year. Eating vegan could save about
            </p>
            <p className="mt-1 text-4xl font-bold tracking-tight text-yellow">
              {money(round10(bill * trial.low))}
              <span className="ml-1.5 text-base font-semibold text-white/80">
                a year
              </span>
            </p>
            <p className="mt-1 text-sm text-white/80">
              and anywhere from {range(bill, lowest, highest)} depending on the
              study.
            </p>
          </div>
          <ul className="mt-3 space-y-2">
            {ESTIMATES.map((e) => (
              <li
                key={e.key}
                className="flex items-start justify-between gap-3 rounded-xl bg-white/5 px-3 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">
                    {e.label}{" "}
                    <span className="font-normal text-white/60">
                      ·{" "}
                      {e.low === e.high
                        ? `${Math.round(e.low * 100)}%`
                        : `${Math.round(e.low * 100)}–${Math.round(e.high * 100)}%`}
                    </span>
                  </span>
                  <span className="block text-xs text-white/60">{e.from}</span>
                </span>
                <span className="shrink-0 text-right text-sm font-semibold text-cyan">
                  {range(bill, e.low, e.high)}
                  <span className="block text-xs font-normal text-white/60">
                    a year
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-white/60">
            Estimates, rounded to the nearest $10. Based on eating mostly whole
            plant foods; lots of mock meats or eating out can shrink the
            savings.
          </p>
          <button
            type="button"
            onClick={copy}
            className="mt-3 rounded-full px-4 py-1.5 text-sm font-semibold text-white ring-1 ring-white/30 hover:ring-white"
          >
            {copied ? "Copied" : "Copy as text"}
          </button>
        </>
      ) : (
        <p className="mt-5 text-sm text-white/70">
          Type in a weekly, fortnightly or monthly shopping bill to see the
          estimated savings over a year.
        </p>
      )}
    </div>
  );
}

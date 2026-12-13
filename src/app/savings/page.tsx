import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { AccountPrompt } from "@/components/account-prompt";
import { SavingsCalculator } from "@/components/savings-calculator";
import { SavingsShare } from "@/components/savings-share";
import { MealSwaps } from "@/components/meal-swaps";
import { COUNTERPOINT, SAY_IT, STUDIES } from "@/lib/vegan-savings";

export const metadata: Metadata = {
  title: "How much do you save eating vegan? · We The Free",
  description:
    "What the research says about vegan grocery bills, with a calculator for your own shopping bill.",
};

// Public: anyone can open and share it (Kai, 14 Dec 2026).
export default async function SavingsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const signedIn = !!auth.user;

  return (
    <AttendeeShell>
      <h1 className="text-3xl font-semibold tracking-tight">
        How much do you save eating vegan?
      </h1>
      <p className="mt-1 text-stone-600">
        What the research says about grocery bills, and a calculator for your
        own.
      </p>

      <div className="mt-5 rounded-2xl bg-yellow/40 p-4 text-navy ring-1 ring-yellow">
        <p className="text-xs font-bold uppercase tracking-wider">
          The short answer
        </p>
        <p className="mt-1 font-semibold leading-snug">
          Usually somewhere between 10% and a third off the grocery bill.
        </p>
        <p className="mt-2 text-sm text-stone-700">
          A US trial found people who went vegan spent 16% less on food, and
          Oxford researchers found vegan diets up to a third cheaper in
          high-income countries like Australia. The savings come from beans,
          lentils, tofu, grains, fruit and veg, not from lots of mock meats.
        </p>
      </div>

      <div className="mt-5">
        <SavingsCalculator />
      </div>

      <h2 id="meals" className="mt-8 text-xl font-semibold tracking-tight">
        Swap it in the meals you already eat
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        Find a meal, tap it, and see exactly what to swap and what it costs at
        the supermarket.
      </p>
      <div className="mt-3">
        <MealSwaps />
      </div>

      <h2 className="mt-8 text-xl font-semibold tracking-tight">
        The evidence
      </h2>
      <div className="mt-3 space-y-3">
        {STUDIES.map((s) => (
          <details
            key={s.key}
            className="group rounded-2xl bg-white p-4 text-navy shadow-sm ring-1 ring-black/5"
          >
            <summary className="cursor-pointer list-none">
              <span className="inline-block rounded-full bg-cyan/25 px-2 py-0.5 text-[11px] font-semibold">
                {s.tag}
              </span>
              <span className="mt-1.5 flex items-start justify-between gap-3">
                <span className="font-semibold leading-snug">{s.title}</span>
                <span
                  aria-hidden
                  className="mt-0.5 text-xs text-stone-400 transition group-open:rotate-180"
                >
                  ▼
                </span>
              </span>
              <span className="mt-1 block text-sm text-stone-600">
                {s.headline}
              </span>
            </summary>
            <div className="mt-3 border-t border-stone-100 pt-3 text-sm text-stone-700">
              <p>{s.what}</p>
              <p className="mt-3 font-semibold text-navy">What it found</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {s.findings.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <p className="mt-3 font-semibold text-navy">Keep in mind</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {s.caveats.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-stone-500">{s.cite}</p>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
                {s.links.map((l) => (
                  <a
                    key={l.url}
                    href={l.url}
                    target="_blank"
                    rel="noopener"
                    className="text-pink-ink underline underline-offset-2"
                  >
                    {l.label} ↗
                  </a>
                ))}
              </p>
            </div>
          </details>
        ))}
      </div>

      <div className="mt-5 rounded-2xl bg-stone-100 p-4 text-navy">
        <p className="font-semibold">{COUNTERPOINT.title}</p>
        <p className="mt-1 text-sm text-stone-700">{COUNTERPOINT.text}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
          {COUNTERPOINT.links.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noopener"
              className="text-pink-ink underline underline-offset-2"
            >
              {l.label} ↗
            </a>
          ))}
        </p>
      </div>

      <div className="mt-5 rounded-2xl bg-pink/15 p-4 text-navy ring-1 ring-pink/40">
        <p className="text-xs font-bold uppercase tracking-wider">
          Saying it at outreach
        </p>
        <p className="mt-1 text-sm">&ldquo;{SAY_IT}&rdquo;</p>
        <SavingsShare say={SAY_IT} />
      </div>

      <p className="mt-5 text-xs text-stone-500">
        US figures are in US dollars; the calculator works in whatever currency
        you type. Figures checked against each source in December 2026.
      </p>

      {signedIn ? (
        <p className="mt-8 text-center text-sm text-stone-500">
          <Link href="/" className="underline underline-offset-2">
            Back to the Hub
          </Link>
        </p>
      ) : (
        <div className="mt-8">
          <AccountPrompt href="/login" />
        </div>
      )}
    </AttendeeShell>
  );
}

import { NextResponse, type NextRequest } from "next/server";

// GET /fx?to=AUD → { rate, date, source }: how much 1 US dollar is in a
// local currency today. The grant agreement is in USD (We The Free's base
// currency) and shows the local amount beside it as a guide (Kai, 3 Dec
// 2026). Public, because the Build Your Kit demo uses it too. Cached 6 hours.
const SIX_HOURS = 6 * 60 * 60;

export async function GET(req: NextRequest) {
  const to = (req.nextUrl.searchParams.get("to") ?? "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(to))
    return NextResponse.json({ error: "Which currency?" }, { status: 400 });

  // European Central Bank rates (Frankfurter), then a second free source.
  try {
    const r = await fetch(
      `https://api.frankfurter.dev/v1/latest?base=USD&symbols=${to}`,
      { next: { revalidate: SIX_HOURS } },
    );
    if (r.ok) {
      const j = (await r.json()) as {
        date?: string;
        rates?: Record<string, number>;
      };
      const rate = j.rates?.[to];
      if (rate)
        return NextResponse.json({
          rate,
          date: j.date,
          source: "European Central Bank",
        });
    }
  } catch {}
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", {
      next: { revalidate: SIX_HOURS },
    });
    if (r.ok) {
      const j = (await r.json()) as {
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      const rate = j.rates?.[to];
      if (rate) {
        const date = j.time_last_update_utc
          ? new Date(j.time_last_update_utc).toISOString().slice(0, 10)
          : null;
        return NextResponse.json({ rate, date, source: "ExchangeRate-API" });
      }
    }
  } catch {}
  return NextResponse.json({ error: "No rate just now" }, { status: 503 });
}

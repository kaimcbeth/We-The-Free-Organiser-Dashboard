import { NextResponse, type NextRequest } from "next/server";
import { searchStock, stockSource } from "@/lib/stock-photos";

// GET /stock-photos?q=pickleball → { source, photos } (public: the
// no-account graphic maker uses it too).
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2)
    return NextResponse.json({ source: stockSource(), photos: [] });
  try {
    const photos = await searchStock(q);
    return NextResponse.json(
      { source: stockSource(), photos },
      { headers: { "Cache-Control": "public, max-age=600" } },
    );
  } catch (e) {
    console.error("stock search", e);
    return NextResponse.json(
      { source: stockSource(), photos: [], error: "search_failed" },
      { status: 502 },
    );
  }
}

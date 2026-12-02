import { NextResponse, type NextRequest } from "next/server";
import { searchStock, stockSource } from "@/lib/stock-photos";

// GET /stock-photos?q=pickleball → { source, photos } (public: the
// no-account graphic maker uses it too).
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2)
    return NextResponse.json({ source: stockSource(), photos: [] });
  try {
    // Few results for several words (Pixabay needs every word to match):
    // top up with each word on its own, longest first.
    let photos = await searchStock(q);
    const words = q.split(/\s+/).filter((w) => w.length > 2);
    if (photos.length < 12 && words.length > 1) {
      const seen = new Set(photos.map((p) => p.id));
      for (const w of [...words].sort((a, b) => b.length - a.length)) {
        const more = await searchStock(w).catch(() => []);
        for (const p of more)
          if (!seen.has(p.id)) {
            seen.add(p.id);
            photos.push(p);
          }
        if (photos.length >= 24) break;
      }
      photos = photos.slice(0, 30);
    }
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

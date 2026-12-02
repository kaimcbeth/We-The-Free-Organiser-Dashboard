import { type NextRequest } from "next/server";
import { stockImageUrl } from "@/lib/stock-photos";

const MAX = 15 * 1024 * 1024;

// GET /stock-photos/image?id=pexels:123 → the photo itself, from our own
// address, so the graphic maker's canvas can use it (and export it).
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const url = await stockImageUrl(id).catch(() => null);
  if (!url) return new Response("Not found", { status: 404 });
  const r = await fetch(url, { redirect: "follow" }).catch(() => null);
  const type = r?.headers.get("content-type") ?? "";
  if (!r?.ok || !type.startsWith("image/"))
    return new Response("Couldn't load the photo", { status: 502 });
  const body = await r.arrayBuffer();
  if (body.byteLength > MAX)
    return new Response("Photo too big", { status: 413 });
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400",
    },
  });
}

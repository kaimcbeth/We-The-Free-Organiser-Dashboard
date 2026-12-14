import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

// GET /vote/<token>/photo/<photo id>[?full=1]: one shareable photo of the
// community whose voting link this is (0317). The Photo Hub's files are
// private, so this signs a link as a visitor without an account (the storage
// policy lets that through only for shareable photos of a community with a
// voting link) and passes the image on with a long
// cache header. Vercel's edge then keeps a copy, so a photo is fetched from
// Supabase about once, not once per voter (Supabase's free plan has a small
// monthly download allowance). The page adds ?v=<path hash>, so a re-cropped
// photo gets a fresh copy.
export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/vote/[token]/photo/[id]">,
) {
  const { token, id } = await ctx.params;
  if (!/^[0-9a-f]{16,64}$/.test(token) || !/^[0-9a-f-]{36}$/.test(id))
    return new Response("Not found", { status: 404 });
  const full = req.nextUrl.searchParams.get("full") === "1";

  // No cookies: always the anonymous role, whoever opens the page.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data: path } = await supabase.rpc("photo_vote_path", {
    p_token: token,
    p_photo_id: id,
    p_full: full,
  });
  if (typeof path !== "string" || !path)
    return new Response("Not found", { status: 404 });

  const { data: signed } = await supabase.storage
    .from("event-photos")
    .createSignedUrl(path, 60);
  if (!signed?.signedUrl) return new Response("Not found", { status: 404 });

  const img = await fetch(signed.signedUrl, { cache: "no-store" });
  if (!img.ok || !img.body) return new Response("Not found", { status: 404 });

  return new Response(img.body, {
    headers: {
      "Content-Type": img.headers.get("content-type") ?? "image/jpeg",
      // Browsers keep it a day; Vercel's edge keeps it 30 days.
      "Cache-Control": "public, max-age=86400, s-maxage=2592000, immutable",
    },
  });
}

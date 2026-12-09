import { NextResponse } from "next/server";

// GET /v: the big QR code on the V-Card's back (Kai, 9 Dec 2026: "make sure
// that qr code is dynamic so we can update if needed"; 0311). Sends people on
// to the link set on /vcard ("Card QR code"), default activism.wtf/vcard.
// A temporary redirect (307), so phones never remember an old target.
const FALLBACK = "https://activism.wtf/vcard";

export const dynamic = "force-dynamic";

export async function GET() {
  let target = FALLBACK;
  try {
    const r = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/short_link_target`,
      {
        method: "POST",
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_slug: "vcard" }),
        cache: "no-store",
      },
    );
    if (r.ok) {
      const url = (await r.json()) as string | null;
      if (typeof url === "string" && url.startsWith("https://")) target = url;
    }
  } catch {
    // keep the fallback: a card scan should always land somewhere
  }
  return NextResponse.redirect(target, {
    status: 307,
    headers: { "Cache-Control": "no-store" },
  });
}

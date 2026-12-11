import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Equipment } from "@/components/equipment-guide";
import { EQUIPMENT_GUIDE, photoKey } from "@/lib/resources";
import { createClient } from "@/lib/supabase/server";
import { DemoHeader } from "../../demo/demo-header";

// One item of the equipment guide, shared by link (Kai, 8 Dec 2026:
// "specific share links for every specific item in the equipment hub").
// No login: the whole guide, opened on that item and lit up.
function findItem(key: string) {
  for (const g of EQUIPMENT_GUIDE)
    for (const i of [...g.items, ...g.upgrades]) if (i.key === key) return i;
  return null;
}

// "[text](url)" and "**bold**" in the guide's text, as plain words.
const plain = (t: string) =>
  t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "");

export async function generateMetadata({
  params,
}: {
  params: Promise<{ key: string }>;
}): Promise<Metadata> {
  const { key } = await params;
  const item = findItem(key);
  if (!item) return { title: "Equipment guide · We The Free" };
  const opt = item.options?.[0];
  const about = plain([item.about, opt?.about].filter(Boolean).join(" "));
  const description = about.length > 200 ? about.slice(0, 197) + "…" : about;
  // The item's photo for link previews (uploaded in the Hub, else built in).
  let image = opt?.image ?? item.image ?? null;
  try {
    const db = await createClient();
    const keys = [photoKey(item.key, opt), item.key];
    const { data } = await db
      .from("equipment_photos")
      .select("photo_key, path")
      .in("photo_key", keys);
    const row =
      data?.find((r) => r.photo_key === keys[0]) ??
      data?.find((r) => r.photo_key === keys[1]);
    if (row)
      image = db.storage.from("equipment").getPublicUrl(row.path as string)
        .data.publicUrl;
  } catch {
    // No photo: the preview still has the name and description.
  }
  const title = `${item.name} · We The Free equipment guide`;
  return {
    // Built-in photos are site paths; previews need the full address.
    metadataBase: new URL("https://we-the-free-labs.vercel.app"),
    title,
    description,
    openGraph: {
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary" },
  };
}

export default async function GearItem({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  const item = findItem(key);
  if (!item) notFound();
  return (
    <div className="flex flex-1 flex-col">
      <DemoHeader label="Equipment guide" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 pt-6">
        <h1 className="text-2xl font-semibold tracking-tight">{item.name}</h1>
        <p className="mt-1 text-stone-600">
          From We The Free&apos;s equipment guide for Movie Challenge kits.
          It&apos;s highlighted below, with everything else in the kit around
          it.
        </p>
        <div className="mt-5">
          <Equipment teamId={null} focus={item.key} />
        </div>
      </main>
    </div>
  );
}

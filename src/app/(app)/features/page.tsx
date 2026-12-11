import { redirect } from "next/navigation";
import { requireOrganiser } from "@/lib/organiser";
import type { FeatureUsageData } from "@/lib/hub-features";
import { FeatureList } from "./feature-list";

// God only (Kai, 11 Dec 2026): every Hub feature in one list, most used first
// or in Kai's own order, to decide what to port to the main system.
const RANGES = [30, 90, 0]; // 0 = all time

export default async function FeaturesPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { supabase, organiser } = await requireOrganiser();
  if (organiser.access !== "god") redirect("/");
  const asked = Number((await searchParams).days ?? 0);
  const days = RANGES.includes(asked) ? asked : 0;

  const [usage, order] = await Promise.all([
    supabase.rpc("hub_feature_usage", { p_days: days || null }),
    supabase
      .from("hub_feature_order")
      .select("key, position")
      .order("position"),
  ]);

  return (
    <FeatureList
      usage={usage.error ? null : (usage.data as FeatureUsageData)}
      saved={
        order.error ? null : (order.data ?? []).map((r) => r.key as string)
      }
      days={days}
      ranges={RANGES}
    />
  );
}

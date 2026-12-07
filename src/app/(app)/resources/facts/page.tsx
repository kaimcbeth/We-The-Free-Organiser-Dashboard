import Link from "next/link";
import { requireOrganiser } from "@/lib/organiser";
import { isGlobal } from "@/lib/roles";
import { OutreachFacts } from "@/components/outreach-facts";

export default async function FactsPage() {
  const { supabase, organiser } = await requireOrganiser();
  // Kai (and any Community Manager) approves the public fact cards.
  const staff = isGlobal(organiser.access);
  const { count } = staff
    ? await supabase
        .from("outreach_facts")
        .select("id", { count: "exact", head: true })
        .eq("status", "draft")
    : { count: 0 };
  return (
    <>
      <Link
        href="/resources"
        className="text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
      >
        ← Resources &amp; Training
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Facts &amp; info for outreach
      </h1>
      <p className="mt-1 text-stone-600">
        Facts, research and guides to have on hand for conversations at
        outreach.
      </p>
      {staff && (
        <Link
          href="/resources/facts/review"
          className="mt-4 flex items-center justify-between rounded-2xl bg-navy px-4 py-3 text-sm font-semibold text-white hover:bg-navy/90"
        >
          <span>Review fact cards</span>
          <span className="text-pink">
            {count ? `${count} draft${count === 1 ? "" : "s"} to check →` : "→"}
          </span>
        </Link>
      )}
      <div className="mt-5">
        <OutreachFacts />
      </div>
    </>
  );
}

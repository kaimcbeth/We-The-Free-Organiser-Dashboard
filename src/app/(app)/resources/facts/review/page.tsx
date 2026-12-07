import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOrganiser } from "@/lib/organiser";
import { isGlobal } from "@/lib/roles";
import { FactReview } from "./fact-review";

// Approve, edit or hide the public fact cards (God / Community Manager).
export default async function FactReviewPage() {
  const { supabase, organiser } = await requireOrganiser();
  if (!isGlobal(organiser.access)) redirect("/resources/facts");
  const { data } = await supabase
    .from("outreach_facts")
    .select("*")
    .order("sort_order");
  return (
    <>
      <Link
        href="/resources/facts"
        className="text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
      >
        ← Facts &amp; info for outreach
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Review fact cards
      </h1>
      <p className="mt-1 text-stone-600">
        Drafted from the handbook and the activism.wtf blog. Check each one and
        its source, change any words, then Approve to put it on the public{" "}
        <Link href="/facts" className="underline underline-offset-2">
          facts page
        </Link>
        .
      </p>
      <div className="mt-5">
        <FactReview initial={data ?? []} />
      </div>
    </>
  );
}

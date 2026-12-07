import Link from "next/link";
import { requireCore } from "@/lib/organiser";
import { OutreachFacts } from "@/components/outreach-facts";

export default async function CoreFactsPage() {
  await requireCore();
  return (
    <>
      <Link
        href="/attendance/resources"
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
      <div className="mt-5">
        <OutreachFacts />
      </div>
    </>
  );
}

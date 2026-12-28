import { redirect } from "next/navigation";

// The old Outreach Companion list (Kai, 28 Dec 2026: "One menu for
// everything"): the Companion is now the /outreach menu, so old links land there.
export default function FactsPage() {
  redirect("/outreach");
}

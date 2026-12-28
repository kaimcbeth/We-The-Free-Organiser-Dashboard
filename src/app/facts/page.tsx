import { redirect } from "next/navigation";

// Fact cards were taken off the Outreach Companion (Kai, 28 Dec 2026: "Ditch
// fact cards as well"). The cards and their data are kept; old links go to the menu.
export default function Page() {
  redirect("/outreach");
}

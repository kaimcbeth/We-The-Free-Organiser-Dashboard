import type { Metadata } from "next";
import { loadPublicFacts } from "./load";
import { FactsPage } from "./facts-page";

export const metadata: Metadata = {
  title: "Facts for outreach · We The Free",
  description:
    "Quick, sourced answers for conversations about animals and food.",
};

// Public fact cards for street outreach (Kai, 7 Dec 2026). No login needed.
export default async function Page() {
  const { facts, signedIn } = await loadPublicFacts();
  return <FactsPage facts={facts} signedIn={signedIn} />;
}

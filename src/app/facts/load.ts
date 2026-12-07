import { createClient } from "@/lib/supabase/server";
import { FACT_COLUMNS, sortFacts, type FactCard } from "@/lib/fact-cards";

// Approved cards only (RLS lets anyone read those). Staff can also read
// drafts, so filter here too.
export async function loadPublicFacts() {
  const supabase = await createClient();
  const [{ data }, { data: auth }] = await Promise.all([
    supabase
      .from("outreach_facts")
      .select(FACT_COLUMNS)
      .eq("status", "approved")
      .returns<FactCard[]>(),
    supabase.auth.getUser(),
  ]);
  return { facts: sortFacts(data ?? []), signedIn: !!auth.user };
}

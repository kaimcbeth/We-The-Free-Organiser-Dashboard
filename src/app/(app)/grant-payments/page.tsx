import { redirect } from "next/navigation";
import { requireOrganiser } from "@/lib/organiser";
import { isGlobal } from "@/lib/roles";
import { GrantPayments } from "@/components/grant-bank";

// Grant payments: God and Community Managers (finance) only (Kai, 3 Dec 2026; 0268).
export default async function GrantPaymentsPage() {
  const { organiser } = await requireOrganiser();
  if (!isGlobal(organiser.role)) redirect("/resources");
  return <GrantPayments />;
}

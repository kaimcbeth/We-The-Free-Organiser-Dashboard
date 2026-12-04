import { redirect } from "next/navigation";
import { requireOrganiser } from "@/lib/organiser";
import { isGlobal } from "@/lib/roles";
import { VCardPartners } from "./partners";

// V-Card partner shops (Kai, 4 Dec 2026; 0274): God and Community Managers.
export default async function VCardPage() {
  const { organiser } = await requireOrganiser();
  if (!isGlobal(organiser.role)) redirect("/resources");
  return <VCardPartners />;
}

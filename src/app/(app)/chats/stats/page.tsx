import Link from "next/link";
import { requireOrganiser } from "@/lib/organiser";
import { isGlobal } from "@/lib/roles";
import { ChatStats } from "./chat-stats";

// Community chat stats (Kai, 8 Dec 2026: "how many messages per
// day/week/what sub chats"). Counts come from the Beeper helper (0295):
// message times only, no text, no AI.
export default async function ChatStatsPage() {
  const { organiser } = await requireOrganiser();
  const allowed =
    isGlobal(organiser.access) ||
    organiser.access === "regional_lead" ||
    organiser.leadRegionIds.length > 0;
  if (!allowed)
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">Chat stats</h1>
        <p className="text-sm text-stone-600">
          This page is for Regional Support Leads.{" "}
          <Link href="/tasks" className="underline">
            Back to Actions
          </Link>
        </p>
      </div>
    );
  return <ChatStats />;
}

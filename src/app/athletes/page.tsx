import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { AccountPrompt } from "@/components/account-prompt";
import { AthletesFeed } from "@/components/athletes-feed";
import { AthletesShare } from "@/components/resources-share";
import {
  ATHLETE_COLUMNS,
  sortAthletes,
  type Athlete,
} from "@/lib/vegan-athletes";

export const metadata: Metadata = {
  title: "Plant-based athletes · We The Free",
  description:
    "Scroll through athletes at the top of their sport, all fuelled by plants.",
};

// Public: anyone can scroll it and share it (Kai, 14 Dec 2026). God and
// Community Managers can edit or remove posts (⋯). "+ New post" was taken
// off at Kai's ask; new athletes are added by Claude from photos he sends.
export default async function AthletesPage() {
  const supabase = await createClient();
  const [{ data }, { data: auth }] = await Promise.all([
    supabase
      .from("vegan_athletes")
      .select(ATHLETE_COLUMNS)
      .returns<Athlete[]>(),
    supabase.auth.getUser(),
  ]);
  const signedIn = !!auth.user;
  let canEdit = false;
  if (signedIn) {
    const { data: can } = await supabase.rpc("can_edit_athletes");
    canEdit = can === true;
  }

  return (
    <AttendeeShell>
      <h1 className="text-3xl font-semibold tracking-tight">
        Plant-based athletes
      </h1>
      <p className="mt-1 text-stone-600">
        Strength, speed and stamina, fuelled by plants. Scroll on.
      </p>
      <p className="mt-3">
        <AthletesShare className="rounded-full bg-pink px-4 py-1.5 text-sm font-semibold text-navy hover:bg-pink-strong" />
      </p>
      <div className="mt-5">
        <AthletesFeed
          initial={sortAthletes(data ?? [])}
          canEdit={canEdit}
          supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}
        />
      </div>
      {!signedIn && (
        <div className="mt-8">
          <AccountPrompt href="/login" />
        </div>
      )}
    </AttendeeShell>
  );
}

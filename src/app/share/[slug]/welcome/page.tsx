import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { AccountPrompt } from "@/components/account-prompt";
import { WelcomeFlow } from "@/components/welcome-flow";

export const metadata: Metadata = {
  title: "Welcome to We The Free",
  description: "Who we are, what we stand for and what to expect at an event.",
};

// Welcome to We The Free for anyone (from /share/<slug>): the same cards as
// members' /me/welcome, nothing saved. Without an account, the last card's
// button creates one and the account prompt sits under the cards.
export default async function SharedWelcomePage({
  params,
}: PageProps<"/share/[slug]/welcome">) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_events", { p_slug: slug });
  const team = (data as { team: { name: string; slug: string } } | null)?.team;
  if (!team) notFound();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const s = encodeURIComponent(team.slug);
  return (
    <AttendeeShell
      community={team.name}
      right={
        <Link
          href={`/share/${s}`}
          className="rounded-lg px-3 py-2 text-sm text-white/80 hover:bg-white/10"
        >
          Resources
        </Link>
      }
    >
      <WelcomeFlow
        doneHref={user ? `/upcoming/${s}` : `/join/${s}`}
        doneLabel={user ? "See what's coming up" : "Create my account"}
      />
      {!user && <AccountPrompt href={`/join/${s}`} />}
    </AttendeeShell>
  );
}

import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { AccountPrompt } from "@/components/account-prompt";
import { WhatsAppGuidelines } from "@/app/me/whatsapp/guidelines";

export const metadata: Metadata = {
  title: "Join our WhatsApp community",
  description: "A quick welcome and our community guidelines, then the chat.",
};

// The WhatsApp joining page for anyone (Kai, 2 Dec 2026: link to "the
// onboarding for the whatsapp with the guidelines and stuff not just direct
// link"): the members' /me/whatsapp welcome + guidelines + tick to agree,
// with no account. Since 0264 they fill in their name and best contact first
// (like a newcomer at check-in); whatsapp_signup saves them and gives the link.
export default async function SharedWhatsAppPage({
  params,
}: PageProps<"/share/[slug]/whatsapp">) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_whatsapp", { p_slug: slug });
  const team = data as {
    name: string;
    slug: string;
    has_url: boolean | null;
  } | null;
  if (!team) notFound();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const s = encodeURIComponent(team.slug);
  const community = team.name.replace(/, (Australia|New Zealand)$/, "");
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
      <WhatsAppGuidelines
        community={community}
        url={team.has_url ? "pending" : null}
        slug={team.slug}
        guest
      />
      {!user && <AccountPrompt href={`/join/${s}`} />}
    </AttendeeShell>
  );
}

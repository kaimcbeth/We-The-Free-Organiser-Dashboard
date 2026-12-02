import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { AccountPrompt } from "@/components/account-prompt";
import { GraphicMakerShare } from "@/components/resources-share";
import { PublicGraphicMaker, type PublicEvent } from "./public-graphic-maker";

type Data = {
  team: { name: string; slug: string; timezone: string };
  events: PublicEvent[];
} | null;

const short = (n: string) => n.replace(/, (Australia|New Zealand)$/, "");

async function load(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_events", { p_slug: slug });
  return data as Data;
}

export async function generateMetadata({
  params,
}: PageProps<"/share/[slug]/graphic">): Promise<Metadata> {
  const data = await load((await params).slug);
  const name = data ? short(data.team.name) : "";
  return {
    title: `Graphic maker · We The Free ${name}`.trim(),
    description: `Make a We The Free ${name} graphic. No account needed.`,
  };
}

// The graphic maker for anyone (Kai, 2 Dec 2026: "I want one for the
// graphic generator as well"): the same GraphicMaker as the Hub, for this
// community's upcoming events (public_events) or anything else, with photos
// from the person's own device. No login, nothing saved; the account prompt
// shows to anyone signed out.
export default async function SharedGraphicPage({
  params,
}: PageProps<"/share/[slug]/graphic">) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { team, events } = data;
  const supabase = await createClient();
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
      <h1 className="text-3xl font-semibold tracking-tight">Graphic maker</h1>
      <p className="mt-1 text-stone-600">
        Make a We The Free {short(team.name)} graphic for Instagram, stories or
        a Facebook event. Free, no account needed.
      </p>
      <div className="mt-3">
        <GraphicMakerShare
          slug={team.slug}
          community={short(team.name)}
          label="Share this page"
        />
      </div>

      {!user && <AccountPrompt href={`/join/${s}`} />}

      <div className="mt-6">
        <PublicGraphicMaker
          events={events}
          tz={team.timezone}
          community={short(team.name)}
        />
      </div>
    </AttendeeShell>
  );
}

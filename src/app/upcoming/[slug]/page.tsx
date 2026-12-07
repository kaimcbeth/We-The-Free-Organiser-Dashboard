import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { AddToCalendar } from "@/components/add-to-calendar";
import { EventsShare } from "@/components/events-share";
import { AccountPrompt } from "@/components/account-prompt";
import { formatEventDate, formatTimeRange } from "@/lib/time";

type PublicEvent = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  address: string | null;
  moved_to?: string | null;
  description: string | null;
  image_url: string | null;
  url: string | null;
  // Set on nearby communities' events (0280).
  community?: string;
  km?: number;
};
type Data = {
  team: { name: string; slug: string; timezone: string; url: string | null };
  events: PublicEvent[];
  nearby?: PublicEvent[];
} | null;

const short = (n: string) => n.replace(/, (Australia|New Zealand)$/, "");

async function load(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_events", { p_slug: slug });
  return data as Data;
}

export async function generateMetadata({
  params,
}: PageProps<"/upcoming/[slug]">): Promise<Metadata> {
  const data = await load((await params).slug);
  const name = data ? short(data.team.name) : "We The Free";
  return {
    title: `Upcoming events · We The Free ${name}`,
    description: `What's on next with We The Free ${name}. Everyone's welcome.`,
  };
}

// Public list of a community's upcoming events: for sharing with people who
// don't have an account. No login needed.
export default async function UpcomingPage({
  params,
}: PageProps<"/upcoming/[slug]">) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { team } = data;
  // Nearby communities the organisers chose on their Events tab (Kai, 7 Dec
  // 2026), mixed in by date and labelled with their community.
  const events = [...data.events, ...(data.nearby ?? [])].sort((a, b) =>
    a.starts_at.localeCompare(b.starts_at),
  );
  const nearbyNames = [
    ...new Set((data.nearby ?? []).map((e) => e.community ?? "")),
  ].filter(Boolean);
  const tz = team.timezone;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <AttendeeShell community={team.name}>
      <h1 className="text-3xl font-semibold tracking-tight">Upcoming events</h1>
      <p className="mt-1 text-stone-600">
        We The Free {short(team.name)}
        {nearbyNames.length > 0 && (
          <>
            {" "}
            and nearby{" "}
            {nearbyNames.length > 1
              ? `${nearbyNames.slice(0, -1).join(", ")} and ${nearbyNames.at(-1)}`
              : nearbyNames[0]}
          </>
        )}
        . Everyone&apos;s welcome, no experience needed.
      </p>
      <div className="mt-3">
        <EventsShare
          slug={team.slug}
          community={short(team.name)}
          label="Share this list"
        />
      </div>

      {events.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
          Nothing on the calendar right now. Check back soon.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {events.map((e) => (
            <li
              key={e.id}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5"
            >
              <p className="text-sm font-semibold text-pink-ink">
                {formatEventDate(e.starts_at, tz)} ·{" "}
                {formatTimeRange(e.starts_at, e.ends_at, tz)}
              </p>
              <h2 className="mt-0.5 text-lg font-semibold">{e.title}</h2>
              {e.community && (
                <p className="mt-1">
                  <span className="rounded-full bg-cyan/20 px-2 py-0.5 text-xs font-semibold text-navy">
                    We The Free {e.community}
                  </span>
                </p>
              )}
              {e.moved_to ? (
                <p className="mt-1 text-sm">
                  <span className="rounded-full bg-yellow px-2 py-0.5 text-xs font-semibold text-navy">
                    New location
                  </span>{" "}
                  <span className="font-medium">{e.moved_to}</span>
                  {(e.venue || e.address) && (
                    <span className="text-stone-400 line-through">
                      {" "}
                      {[e.venue, e.address].filter(Boolean).join(", ")}
                    </span>
                  )}
                </p>
              ) : (
                (e.venue || e.address) && (
                  <p className="text-sm text-stone-600">
                    {[e.venue, e.address].filter(Boolean).join(", ")}
                  </p>
                )
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                {e.url && (
                  <a
                    href={e.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-pink-ink hover:underline"
                  >
                    Details and RSVP ↗
                  </a>
                )}
                <AddToCalendar
                  event={{
                    id: e.id,
                    title: e.title,
                    starts_at: e.starts_at,
                    ends_at: e.ends_at,
                    venue: e.moved_to ?? e.venue,
                    address: e.moved_to ? null : e.address,
                    description: e.description,
                    url: e.url,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {!user && (
        <div className="mt-8">
          <AccountPrompt href={`/join/${team.slug}`} />
        </div>
      )}
    </AttendeeShell>
  );
}

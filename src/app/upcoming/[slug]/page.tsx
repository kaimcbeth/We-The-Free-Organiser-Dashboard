import Link from "next/link";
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
  const [
    {
      data: { user },
    },
    { data: wa },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("public_whatsapp", { p_slug: team.slug }),
  ]);
  // WhatsApp community onboarding (Kai, 10 Dec 2026: for "join the WhatsApp
  // community via the link in bio"). Shown when the community has a chat.
  const hasWhatsApp = Boolean((wa as { has_url?: boolean } | null)?.has_url);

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

      {hasWhatsApp && (
        <Link
          href={`/share/${encodeURIComponent(team.slug)}/whatsapp`}
          className="mt-5 flex items-center gap-3 rounded-2xl bg-[#25D366] p-4 text-navy shadow-sm hover:brightness-95"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-9 w-9 shrink-0 fill-current"
          >
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
          </svg>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              Join our WhatsApp community
            </span>
            <span className="block text-sm text-navy/80">
              Event updates, photos and chats with members near you.
            </span>
          </span>
          <span aria-hidden="true" className="text-xl font-semibold">
            →
          </span>
        </Link>
      )}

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

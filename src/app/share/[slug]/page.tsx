import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AttendeeShell } from "@/components/attendee-shell";
import { AccountPrompt } from "@/components/account-prompt";
import { ResourcesShare } from "@/components/resources-share";
import { RESOURCE_CARD, ResourceCardBody } from "@/components/resource-card";
import { RESOURCE_SECTIONS } from "@/lib/resources";
import { MENTAL_HEALTH_URL } from "@/lib/welcome";

type Team = { name: string; slug: string };

const short = (n: string) => n.replace(/, (Australia|New Zealand)$/, "");

// The community comes from public_events (0157, anon), like /upcoming.
async function load(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_events", { p_slug: slug });
  return (data as { team: Team } | null)?.team ?? null;
}

export async function generateMetadata({
  params,
}: PageProps<"/share/[slug]">): Promise<Metadata> {
  const team = await load((await params).slug);
  const name = team ? short(team.name) : "";
  return {
    title: `Resources · We The Free ${name}`.trim(),
    description: `Handy resources from We The Free ${name}. No account needed.`,
  };
}

// Every resource that's fine to share, on one public page (Kai, 2 Dec 2026:
// "an easy way to share all resources for no account use with link or qr";
// "a make an account prompt in all instances"). No login needed; anyone
// without an account sees the prompt first (it never blocks anything).
export default async function SharedResourcesPage({
  params,
}: PageProps<"/share/[slug]">) {
  const { slug } = await params;
  const team = await load(slug);
  if (!team) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const s = encodeURIComponent(team.slug);

  const cards: {
    emoji: string;
    title: string;
    about: string;
    href: string;
    tag?: string;
    external?: boolean;
  }[] = [
    {
      emoji: "👋",
      title: "Welcome to We The Free",
      about: "Who we are, what we stand for and what to expect at an event.",
      href: `/share/${s}/welcome`,
    },
    {
      emoji: "📱",
      title: "Join our WhatsApp community",
      about: "A quick welcome and the community guidelines, then the chat.",
      href: `/share/${s}/whatsapp`,
    },
    {
      emoji: "📅",
      title: "Upcoming events",
      about: "What's on next. Everyone's welcome, no experience needed.",
      href: `/upcoming/${s}`,
    },
    {
      emoji: "💬",
      title: "Outreach guide",
      about: "The conversation questions, for between chats.",
      href: `/guide?c=${s}`,
    },
    {
      emoji: "🗣️",
      title: "Outreach Companion",
      about: "Plants vs animals nutrients, fact cards, savings and athletes.",
      href: "/outreach",
    },
    {
      emoji: "🎨",
      title: "Graphic maker",
      about: "Make a graphic for an upcoming event, with your own photo.",
      href: `/share/${s}/graphic`,
    },
    {
      emoji: "🎓",
      title: "IBC Masterclass",
      about: "How to stop debating and start coaching: the 15 questions.",
      href: "https://activism.wtf/ibc/masterclass",
      external: true,
    },
    ...RESOURCE_SECTIONS.flatMap((sec) => sec.items)
      .filter((r) => r.members && !r.organisersOnly)
      .map((r) => ({
        emoji: r.emoji ?? "📄",
        title: r.title,
        about: r.about,
        href: r.file,
        tag: r.area,
        external: true,
      })),
    {
      emoji: "💛",
      title: "Mental health support",
      about: "Support line, burnout course, support groups and more.",
      href: MENTAL_HEALTH_URL,
      external: true,
    },
  ];

  return (
    <AttendeeShell community={team.name}>
      <h1 className="text-3xl font-semibold tracking-tight">Resources</h1>
      <p className="mt-1 text-stone-600">
        From We The Free {short(team.name)}. Free to use, no account needed.
      </p>
      <div className="mt-3">
        <ResourcesShare
          slug={team.slug}
          community={short(team.name)}
          label="Share this page"
        />
      </div>

      {!user && <AccountPrompt href={`/join/${team.slug}`} />}

      <ul className="mt-6 grid gap-3">
        {cards.map((c) => (
          <li key={c.href}>
            <a
              href={c.href}
              {...(c.external
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
              className={RESOURCE_CARD}
            >
              <ResourceCardBody
                emoji={c.emoji}
                title={c.title}
                about={c.about}
                tag={c.tag}
                external={c.external}
              />
            </a>
          </li>
        ))}
      </ul>
    </AttendeeShell>
  );
}

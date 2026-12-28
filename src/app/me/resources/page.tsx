import { RESOURCE_SECTIONS } from "@/lib/resources";
import { createClient } from "@/lib/supabase/server";
import { ResourcesShare } from "@/components/resources-share";
import { VCardWallet } from "@/components/vcard-wallet";

// Resources for members. Starts with the legal resources.
export default async function MemberResourcesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: me } = user
    ? await supabase
        .from("people")
        .select("team:teams!people_team_id_fkey(slug)")
        .eq("user_id", user.id)
        .maybeSingle<{ team: { slug: string } | null }>()
    : { data: null };
  const slug = me?.team?.slug ?? null;
  const items = RESOURCE_SECTIONS.flatMap((s) => s.items).filter(
    (r) => r.members,
  );
  const groups = [...new Set(items.map((r) => r.members!))];
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Resources</h1>
      <p className="mt-1 text-stone-600">
        Handy to have on your phone at events.
      </p>
      {slug && (
        <p className="mt-2">
          <ResourcesShare slug={slug} label="Share these with a friend" />
        </p>
      )}
      <VCardWallet className="mt-6" />
      <a
        href="/me/welcome"
        className="mt-3 block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 hover:ring-pink"
      >
        <p className="font-semibold">
          <span className="mr-1.5">👋</span>Welcome to We The Free
        </p>
        <p className="mt-1 text-sm text-stone-600">
          Who we are, what we stand for and what to expect at an event.
        </p>
      </a>
      <a
        href="https://activism.wtf/ibc/masterclass"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 hover:ring-pink"
      >
        <p className="font-semibold">
          <span className="mr-1.5">🎓</span>IBC Masterclass ↗
        </p>
        <p className="mt-1 text-sm text-stone-600">
          The full Inspiring Behaviour Change handout: how to stop debating and
          start coaching, the 15 questions, handling objections, role plays and
          an AI practice tool.
        </p>
      </a>
      <section>
        <h2 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wide text-stone-500">
          Outreach Companion
        </h2>
        <a
          href="/outreach"
          target="_blank"
          rel="noopener"
          className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 hover:ring-pink"
        >
          <p className="font-semibold">
            <span className="mr-1.5">📘</span>Outreach Companion ↗
          </p>
          <p className="mt-1 text-sm text-stone-600">
            Plants vs animals nutrients, fact cards, savings, athletes and the
            handbook.
          </p>
        </a>
      </section>
      {groups.map((g) => (
        <section key={g}>
          <h2 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wide text-stone-500">
            {g}
          </h2>
          <ul className="space-y-3">
            {items
              .filter((r) => r.members === g)
              .map((r) => (
                <li key={r.file}>
                  <a
                    href={r.file}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 hover:ring-pink"
                  >
                    <p className="font-semibold">
                      {r.emoji && <span className="mr-1.5">{r.emoji}</span>}
                      {r.title}
                      {r.area && (
                        <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-500">
                          {r.area}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-sm text-stone-600">{r.about}</p>
                  </a>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}

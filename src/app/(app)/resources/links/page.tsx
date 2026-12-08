import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOrganiser } from "@/lib/organiser";
import { isGlobal } from "@/lib/roles";
import { LinkList, type ResourceLink } from "./link-list";

// Links Lana and the desk's suggested replies can give out (God / CM).
export default async function ResourceLinksPage() {
  const { supabase, organiser } = await requireOrganiser();
  if (!isGlobal(organiser.access)) redirect("/resources");
  const { data, error } = await supabase
    .from("resource_links")
    .select("id, title, url, about, keywords, sort_order, updated_by_name")
    .is("archived_at", null)
    .order("sort_order");
  return (
    <>
      <Link
        href="/resources"
        className="text-sm font-medium text-stone-500 hover:text-stone-800 hover:underline"
      >
        ← Resources
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Links Lana knows
      </h1>
      <p className="mt-1 text-stone-600">
        Lana and your suggested replies give out these links when someone asks
        where to find something. Keywords help her pick the right ones (e.g.
        &ldquo;methodology outreach&rdquo; for IBC).
      </p>
      <div className="mt-5">
        {error ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Not switched on yet. Until it is, Lana uses a built-in list (IBC,
            masterclass, workshops, training, fact cards, guides and Hub pages).
          </p>
        ) : (
          <LinkList initial={(data ?? []) as ResourceLink[]} />
        )}
      </div>
    </>
  );
}

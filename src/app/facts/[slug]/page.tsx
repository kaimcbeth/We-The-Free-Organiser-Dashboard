import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadPublicFacts } from "../load";
import { FactsPage } from "../facts-page";

export async function generateMetadata({
  params,
}: PageProps<"/facts/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { facts } = await loadPublicFacts();
  const f = facts.find((x) => x.slug === slug);
  if (!f) return { title: "Facts for outreach · We The Free" };
  return {
    title: `${f.question ?? f.headline} · We The Free`,
    description: f.question ? `${f.headline} ${f.answer}` : f.answer,
  };
}

// One card's share link: the full list, opened on that card.
export default async function Page({ params }: PageProps<"/facts/[slug]">) {
  const { slug } = await params;
  const { facts, signedIn } = await loadPublicFacts();
  if (!facts.some((f) => f.slug === slug)) notFound();
  return <FactsPage facts={facts} signedIn={signedIn} openSlug={slug} />;
}

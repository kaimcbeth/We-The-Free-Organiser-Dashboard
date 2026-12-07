// Fact cards for outreach (0284): short facts and answers to common
// objections, public once Kai approves them. Drafts are only seen by
// God / Community Manager on the review page.

export type FactCard = {
  id: string;
  slug: string;
  kind: "fact" | "objection";
  topic: Topic;
  question: string | null;
  headline: string | null; // a quick fact's title; objections use question
  answer: string;
  source_label: string | null;
  source_url: string | null;
  origin?: string | null;
  status?: "draft" | "approved" | "hidden";
  sort_order: number;
  approved_at?: string | null;
  approved_by_name?: string | null;
};

export type Topic =
  | "health"
  | "nutrition"
  | "animals"
  | "environment"
  | "everyday";

export const TOPICS: { key: Topic; label: string; emoji: string }[] = [
  { key: "health", label: "Health", emoji: "💪" },
  { key: "nutrition", label: "Nutrition", emoji: "🥦" },
  { key: "animals", label: "Animals", emoji: "🐮" },
  { key: "environment", label: "Environment", emoji: "🌏" },
  { key: "everyday", label: "Everyday", emoji: "💬" },
];

export const FACT_COLUMNS =
  "id, slug, kind, topic, question, headline, answer, source_label, source_url, sort_order";

export const topicOrder = (t: Topic) => TOPICS.findIndex((x) => x.key === t);

export function sortFacts<T extends FactCard>(facts: T[]): T[] {
  return [...facts].sort(
    (a, b) =>
      topicOrder(a.topic) - topicOrder(b.topic) ||
      a.sort_order - b.sort_order ||
      titleOf(a).localeCompare(titleOf(b)),
  );
}

export const titleOf = (f: Pick<FactCard, "question" | "headline">) =>
  f.question ?? f.headline ?? "";

export const factPath = (slug: string) => `/facts/${slug}`;

// Every word of the search has to appear somewhere on the card.
export function matchesFact(f: FactCard, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [
    f.question,
    f.headline,
    f.answer,
    f.source_label,
    TOPICS.find((t) => t.key === f.topic)?.label,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return words.every((w) => text.includes(w));
}

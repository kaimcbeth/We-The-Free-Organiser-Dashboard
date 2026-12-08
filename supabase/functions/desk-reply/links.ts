// WTF resources the AI can link to (Kai, 8 Dec 2026: "make sure context and
// auto reply suggestions knows exactly where to find IBC resources").
// Kai edits them at /resources/links (table resource_links, 0301). Until that
// table exists (or if it's empty) the built-in list below is used.
// Same file in desk-reply and desk-assistant: keep them in step.

type Link = { title: string; url: string; about?: string | null; keywords?: string | null };

const HUB = "https://wtf-movement-hub.vercel.app";
const BUILT_IN: Link[] = [
  { title: "IBC: Inspiring Behaviour Change (our outreach method)", url: "https://activism.wtf/ibc", about: "Awareness, Accountability, Action. The conversation method we use at outreach.", keywords: "ibc outreach method methodology conversation street talk script" },
  { title: "IBC Masterclass", url: "https://activism.wtf/ibc/masterclass", about: "Free online masterclass on the IBC method.", keywords: "ibc masterclass course learn outreach training video" },
  { title: "Workshops", url: "https://activism.wtf/workshops", about: "Free live workshops, incl. IBC.", keywords: "workshop live training ibc" },
  { title: "Training", url: "https://activism.wtf/training", about: "All We The Free training.", keywords: "training learn course" },
  { title: "Outreach guide (questions for street conversations)", url: `${HUB}/guide`, keywords: "outreach guide questions conversation newcomer" },
  { title: "Fact cards for the street", url: `${HUB}/facts`, about: "Common objections and quick facts.", keywords: "facts objections answers protein health" },
  { title: "The Animal Advocate's Handbook (ch. 1–2, Hub login)", url: `${HUB}/files/animal-advocates-handbook`, keywords: "handbook book advocate" },
  { title: "Mental health support", url: "https://activism.wtf/mental-health", keywords: "mental health burnout support" },
  { title: "Theory of change", url: "https://activism.wtf/blog/theory-of-change", keywords: "theory change strategy" },
  { title: "Constellation model of leadership", url: "https://activism.wtf/blog/the-constellation-model-of-leadership", keywords: "leadership constellation structure" },
  { title: "Events", url: "https://activism.wtf/events", keywords: "events upcoming calendar" },
  { title: "Start a community / apply", url: "https://activism.wtf/apply", keywords: "apply start community organiser" },
  { title: "Incident report form", url: "https://docs.google.com/forms/d/e/1FAIpQLSeTH5tQQFNhgtFqllx_uMjCaO7JhGKwKjXQiiNvnF8RfXExQw/viewform", keywords: "incident report police safety" },
  { title: "Sign splitter (print signs and banners)", url: `${HUB}/resources/signs`, keywords: "sign banner print diy" },
  { title: "Equipment guide + Build Your Kit", url: `${HUB}/resources/equipment`, keywords: "equipment gear kit laptop headphones buy" },
  { title: "Recommended prizes", url: `${HUB}/resources/prizes`, keywords: "prizes snacks donuts movie challenge" },
  { title: "Movie player", url: `${HUB}/resources/movie-player`, keywords: "movie player video laptop 3mmc" },
  { title: "Social Media Hub", url: `${HUB}/resources/social`, keywords: "social media instagram posts graphic" },
  { title: "Team fundraising guide", url: `${HUB}/resources/team-fundraising-guide-2025.pdf`, keywords: "fundraising sponsor money" },
];

// Each equipment item's own page (/gear/<key>), from the Hub's equipment
// guide so it stays current (Kai, 8 Dec 2026: "This auto reply should send
// the direct link"). Kept for an hour; nothing extra if the Hub can't answer.
let gear: { at: number; links: Link[] } | null = null;
async function gearLinks(): Promise<Link[]> {
  if (gear && Date.now() - gear.at < 3600_000) return gear.links;
  try {
    const r = await fetch(`${HUB}/gear-links`, { signal: AbortSignal.timeout(4000) });
    if (r.ok) {
      const links = (await r.json()) as Link[];
      if (Array.isArray(links)) gear = { at: Date.now(), links };
    }
  } catch {
    // Hub not reachable: general links only
  }
  return gear?.links ?? [];
}

// Each community's WhatsApp joining page (welcome, guidelines, then the chat
// link) from the Hub (Kai, 8 Dec 2026: "This should have the WA join link from
// the hub"). The user's own community, the chat's community and any community
// whose city comes up are offered.
// deno-lint-ignore no-explicit-any
async function waLinks(db: any, about: string, teamId?: string | null) {
  try {
    const { data: auth } = await db.auth.getUser();
    let home: string | null = null;
    if (auth?.user?.id) {
      const { data: o } = await db
        .from("organisers")
        .select("team_id, organiser_team_id")
        .eq("id", auth.user.id)
        .maybeSingle();
      home = o?.organiser_team_id ?? o?.team_id ?? null;
    }
    const { data: teams } = await db
      .from("teams")
      .select("id, name, slug")
      .not("whatsapp_url", "is", null)
      .not("slug", "is", null)
      .limit(300);
    const said = about.toLowerCase();
    const out: (Link & { home?: boolean })[] = [];
    for (const t of (teams ?? []) as { id: string; name: string; slug: string }[]) {
      const city = String(t.name).replace(/, .*$/, "");
      const named = !!city && new RegExp(`\\b${city.toLowerCase().replace(/[^a-z0-9 ]/g, "")}\\b`).test(said);
      if (t.id !== home && t.id !== teamId && !named) continue;
      out.push({
        title: `WhatsApp community joining page for We The Free ${city}`,
        url: `${HUB}/share/${t.slug}/whatsapp`,
        about: "Welcome and community guidelines, then the button to join the WhatsApp chat. Send this, not a bare chat link.",
        keywords: `whatsapp chat group community join joining link invite add ${city.toLowerCase()}`,
        home: t.id === home || t.id === teamId,
      });
    }
    return out;
  } catch {
    return [];
  }
}

const words = (s: string) =>
  new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);

// Up to `max` links, the ones whose words show up in `about` first, as a
// short block for the prompt ("" when nothing at all).
export async function linksText(
  // deno-lint-ignore no-explicit-any
  db: any,
  about: string,
  max = 10,
  teamId?: string | null,
) {
  let links: Link[] = BUILT_IN;
  try {
    const { data, error } = await db
      .from("resource_links")
      .select("title, url, about, keywords")
      .is("archived_at", null)
      .order("sort_order")
      .limit(200);
    if (!error && data?.length) links = data as Link[];
  } catch {
    // table not there yet
  }
  const [gearList, wa] = await Promise.all([gearLinks(), waLinks(db, about, teamId)]);
  links = [...links, ...gearList, ...wa];
  const said = words(about);
  const scored = links.map((l, i) => {
    let score = 0;
    for (const w of words(`${l.title} ${l.keywords ?? ""}`))
      if (said.has(w)) score++;
    // A specific item beats the general equipment guide on a tie.
    if (score && l.url.includes("/gear/")) score += 0.5;
    // The person's own community's WhatsApp page first.
    if (score && (l as { home?: boolean }).home) score += 0.5;
    return { l, score, i };
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  const pick = scored.slice(0, max).map((x) => x.l);
  if (!pick.length) return "";
  return `We The Free resources you can link to. When someone asks where to find something listed here, give the exact link in the reply; never offer to "grab the link" or "send it later". Use the most specific link that fits: for one piece of equipment, its own equipment guide link, not the general equipment guide; for joining a community's WhatsApp, that community's WhatsApp joining page. Don't invent links that aren't here or in the conversation:
${pick.map((l) => `- ${l.title}: ${l.url}${l.about ? ` (${l.about})` : ""}`).join("\n")}

`;
}

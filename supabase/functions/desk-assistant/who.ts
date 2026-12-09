// Who the desk belongs to, for the prompts (Kai, 7 Dec 2026: the desk is for
// RSLs and Community Managers too, not just Kai). Same file in desk-flag and
// desk-reply.
// deno-lint-ignore no-explicit-any
type Db = any;

export type Who = {
  name: string;
  first: string;
  intro: string;
  tags: Record<string, string>;
  personal?: boolean;
};

const ROLE: Record<string, string> = {
  god: "community manager",
  community_manager: "community manager",
  regional_lead: "Regional Support Lead",
  organiser: "organiser",
};

export async function whoIs(db: Db, userId: string): Promise<Who> {
  const { data: o } = await db
    .from("organisers")
    .select(
      "name, access, team_id, organiser_team_id, region_id, lead_region_id",
    )
    .eq("id", userId)
    .maybeSingle();
  const teamId = o?.organiser_team_id ?? o?.team_id ?? null;
  const regionId = o?.lead_region_id ?? o?.region_id ?? null;
  const [team, region] = await Promise.all([
    teamId
      ? db.from("teams").select("name").eq("id", teamId).maybeSingle()
      : Promise.resolve({ data: null }),
    regionId
      ? db.from("regions").select("name").eq("id", regionId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const name = String(o?.name ?? "").trim() || "the user";
  const first = name.split(/\s+/)[0];
  const city = team.data?.name
    ? String(team.data.name).replace(/, .*$/, "")
    : "";
  const area = region.data?.name ? String(region.data.name) : "";
  const bits = [
    city ? `runs WTF ${city}` : "",
    area ? `supports organisers across ${area}` : "",
  ].filter(Boolean);
  const intro = `${name}, ${ROLE[o?.access ?? ""] ?? "organiser"} at We The Free (a grassroots animal rights movement${bits.length ? `; ${first} ${bits.join(" and ")}` : ""})`;
  return {
    name,
    first,
    intro,
    tags: {
      organiser: `a regional organiser ${first} supports`,
      team: "the We The Free staff team",
      local: city ? `${first}'s local ${city} team` : `${first}'s local team`,
    },
  };
}

// The personal desk (0309, Kai 9 Dec 2026: "my personal accounts - no WTF
// branding"): friends, family and everyday life, nothing about We The Free.
export function personalWho(fullName: string | null | undefined): Who {
  const name = String(fullName ?? "").trim() || "the user";
  const first = name.split(/\s+/)[0];
  return {
    name,
    first,
    intro: `${name}, in their personal life (these are ${first}'s personal email and chats with friends, family and everyday contacts, not work)`,
    tags: { local: `someone from ${first}'s personal life` },
    personal: true,
  };
}

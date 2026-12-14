// Which part of the app a page belongs to, for the God Mode usage page.
// First match wins, so more specific paths go first.
const SECTIONS: [RegExp, string][] = [
  [/^\/$/, "Home (organiser)"],
  [/^\/events/, "Events"],
  [/^\/calendar/, "Calendar"],
  [/^\/tasks/, "Actions"],
  [/^\/people/, "People"],
  [/^\/insights/, "Insights"],
  [/^\/resources\/equipment/, "Equipment guide"],
  [/^\/resources\/social/, "Social Media Hub"],
  [/^\/(attendance\/)?resources\/photos/, "Photo Hub"],
  [/^\/resources\/movie-player/, "Movie player"],
  [/^\/resources\/prizes/, "Prizes"],
  [/^\/resources\/signs/, "Sign splitter"],
  [/^\/resources\/facts/, "Fact cards"],
  [/^\/resources\/prompts/, "Discussion prompts"],
  [/^\/resources\/hangouts/, "Hangout builder"],
  [/^\/resources\/meetings/, "Meeting planner"],
  [/^\/resources/, "Resources"],
  [/^\/desk/, "My Desk"],
  [/^\/personal-desk/, "My Desk"],
  [/^\/chats/, "Chats"],
  [/^\/vcard/, "V-Card"],
  [/^\/pdr/, "PDRs"],
  [/^\/gst/, "GST meetings"],
  [/^\/grant-payments/, "Grant payments"],
  [/^\/feedback-inbox/, "Feedback inbox"],
  [/^\/funding/, "Funding"],
  [/^\/whats-new/, "What's new"],
  [/^\/roles/, "Roles"],
  [/^\/facebook-groups/, "FB groups"],
  [/^\/attendance\/tasks/, "Core Team: actions"],
  [/^\/attendance\/resources/, "Core Team: resources"],
  [/^\/attendance/, "Core Team: attendance"],
  [/^\/me\/photos/, "Member: Photo Hub"],
  [/^\/me\/welcome/, "Member: Welcome"],
  [/^\/me\/guide/, "Member: Outreach guide"],
  [/^\/me\/profile/, "Member: profile"],
  [/^\/me\/support/, "Member: How you can help"],
  [/^\/me\/resources/, "Member: resources"],
  [/^\/me\/feedback/, "Member: feedback"],
  [/^\/me\/whatsapp/, "Member: WhatsApp"],
  [/^\/me/, "Member: my page"],
  [/^\/guide/, "Outreach guide"],
  [/^\/checkin/, "Check-in"],
  [/^\/feedback/, "Feedback form"],
  [/^\/approvals/, "Approvals"],
  [/^\/notifications/, "Notifications"],
  [/^\/(join|invite|invites)/, "Join / invites"],
  [/^\/facts/, "Fact cards"],
  [/^\/savings/, "Vegan savings"],
  [/^\/vote\//, "Photo vote (public)"],
  [/^\/resources\/photo-vote/, "Photo vote"],
  [/^\/athletes/, "Plant-based athletes"],
  [/^\/share\//, "Share pages"],
  [/^\/drop\//, "Photo upload link"],
];

export function sectionOf(path: string): string | null {
  if (/^\/(login|auth|usage|test-accounts|action-ranking|features)/.test(path))
    return null;
  if (path.startsWith("/checkin/zz")) return null;
  for (const [re, name] of SECTIONS) if (re.test(path)) return name;
  return "Other";
}

export type UsageSection = {
  section: string;
  views: number;
  people: number;
  by_who: Record<string, number>;
  last_at: string;
};
export type UsageSummary = {
  sections: UsageSection[];
  daily: { day: string; views: number; people: number }[];
  people: number;
  views: number;
  since: string | null;
};

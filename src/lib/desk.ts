// Who gets My Desk (Kai, 7 Dec 2026: "a section IN the hub for RSLs and
// Community Manager"). Matches private.can_use_desk (0280).
type DeskPerson = { access: string; leadRegionIds: string[]; role?: string };

export function canUseDesk(o: DeskPerson) {
  return (
    ["god", "community_manager", "regional_lead"].includes(o.access) ||
    o.leadRegionIds.length > 0
  );
}

// The tab in the top bar: their own desk, hidden while God previews a
// community role.
export function showDeskTab(o: DeskPerson) {
  return (
    canUseDesk(o) &&
    ["god", "community_manager", "regional_lead"].includes(o.role ?? o.access)
  );
}

// Kai's personal desk (9 Dec 2026: "a version of my desk … for my personal
// accounts, no WTF branding"): the same app deployed a second time on Vercel
// (project kai-desk) with NEXT_PUBLIC_DESK_MODE=personal. It signs in as his
// personal Google account (its own Supabase user, so its email and calendar
// stay apart from the Hub's), shows only the desk, and sorts chats into
// Personal / Not personal. See 0309_personal_desk.sql.
export const PERSONAL = process.env.NEXT_PUBLIC_DESK_MODE === "personal";

// The personal desk's look (Kai, 9 Dec 2026: distinct from work). One of
// sunday (warm cream + terracotta, serif headings), night (dark) or
// seaside; set NEXT_PUBLIC_DESK_THEME on kai-desk to change it.
export const PERSONAL_THEME = PERSONAL
  ? `desk-theme-${process.env.NEXT_PUBLIC_DESK_THEME || "sunday"}`
  : "";

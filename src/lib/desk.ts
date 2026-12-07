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

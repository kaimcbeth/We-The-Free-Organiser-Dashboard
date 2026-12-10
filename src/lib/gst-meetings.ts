import type { SupabaseClient } from "@supabase/supabase-js";
import { isGlobal, type ViewRole } from "@/lib/roles";

// GST (Global Support Team) meetings: listed on the Events tab for RSLs,
// Community Managers and God (Kai, 8 Dec 2026). Table `gst_meetings`
// (0299), read through `gst_meetings_between`.
export type GstMeeting = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  link: string | null;
  notes: string | null;
  has_agenda?: boolean;
};

// An agenda read from a dropped document (0312, Edge Function gst-agenda;
// Kai, 10 Dec 2026). Date / times / zone are what the document said and
// only used to fill in a new meeting.
export type AgendaItem = {
  title: string;
  time: string;
  minutes: number;
  length: string; // as written: "10 min", "~10 min", "Remaining time"
  who: string;
  points: string[];
};
export type Agenda = {
  title: string;
  date?: string;
  start?: string;
  end?: string;
  timezone?: string;
  link?: string;
  intro: string;
  items: AgendaItem[];
  highlights: string[];
};
export type GstMeetingFull = GstMeeting & {
  agenda: Agenda | null;
  agenda_file: string | null;
  agenda_at: string | null;
};

export const seesGst = (role: ViewRole) =>
  isGlobal(role) || role === "regional_lead";

// Meetings from a couple of hours ago to `to`. Empty when the role can't
// see them or the database doesn't have them yet.
export async function loadGstMeetings(
  supabase: SupabaseClient,
  role: ViewRole,
  from: string,
  to: string,
): Promise<GstMeeting[]> {
  if (!seesGst(role)) return [];
  const { data, error } = await supabase.rpc("gst_meetings_between", {
    p_from: from,
    p_to: to,
  });
  if (error) return [];
  const list = (data ?? []) as GstMeeting[];
  if (!list.length) return list;
  const { data: ids } = await supabase.rpc("gst_agenda_ids", {
    p_from: from,
    p_to: to,
  });
  const has = new Set((ids ?? []) as string[]);
  return list.map((m) => ({ ...m, has_agenda: has.has(m.id) }));
}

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
  return (data ?? []) as GstMeeting[];
}

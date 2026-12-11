import Link from "next/link";
import { GstMeetingButton } from "@/components/gst-meetings";
import type { GstMeeting } from "@/lib/gst-meetings";
import { formatEventDate, formatTimeRange } from "@/lib/time";

// The next GST meeting, near the top of the Events tab for RSLs, Community
// Managers and God (Kai, 11 Dec 2026: in Community Manager view he couldn't
// find it; the only way in was a small grey link beside Upcoming). With no
// meeting coming up, God / CM get a clear way to add one.
export function GstStrip({
  next,
  canEdit,
}: {
  next: GstMeeting | null;
  canEdit: boolean;
}) {
  if (!next && !canEdit) return null;
  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-violet-50 px-4 py-3 ring-1 ring-violet-200">
      <span className="shrink-0 rounded-full bg-violet-600 px-2 py-0.5 text-xs font-semibold text-white">
        GST
      </span>
      {next ? (
        <>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-navy">
              {next.title}
            </p>
            <p className="text-xs text-stone-600">
              {formatEventDate(next.starts_at)} ·{" "}
              {formatTimeRange(next.starts_at, next.ends_at)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {next.link && (
              <a
                href={next.link}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-violet-700 hover:underline"
              >
                Join ↗
              </a>
            )}
            {(next.has_agenda || canEdit) && (
              <Link
                href={`/gst/${next.id}`}
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
              >
                {next.has_agenda
                  ? canEdit
                    ? "Agenda and graphics"
                    : "Agenda"
                  : "Add the agenda"}
              </Link>
            )}
            {canEdit && (
              <GstMeetingButton
                label="+ Another"
                className="text-xs font-medium text-stone-500 hover:text-navy hover:underline"
              />
            )}
          </div>
        </>
      ) : (
        <>
          <p className="min-w-0 flex-1 text-sm text-stone-700">
            No GST meeting coming up. Add one and drop the agenda in: it fills
            itself in.
          </p>
          <GstMeetingButton
            label="Add a GST meeting"
            className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
          />
        </>
      )}
    </section>
  );
}

import Link from "next/link";
import { GstMeetingButton } from "@/components/gst-meetings";
import type { GstMeeting } from "@/lib/gst-meetings";
import { formatEventDate, formatTimeRange } from "@/lib/time";

// One GST meeting in an Upcoming list (organiser Events tab and the
// All communities view). A listing only: the row opens the meeting link.
export function GstRow({
  meeting: m,
  canEdit,
}: {
  meeting: GstMeeting;
  canEdit: boolean;
}) {
  const body = (
    <>
      <div className="w-11 shrink-0 text-xs font-medium leading-tight text-stone-500 sm:w-16 sm:text-sm">
        {formatEventDate(m.starts_at)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-start gap-2 font-medium leading-snug">
          <span className="line-clamp-2 sm:truncate">{m.title}</span>
          <span className="mt-0.5 shrink-0 rounded-full bg-violet-100 px-1.5 py-px text-[10px] font-semibold text-violet-800 sm:px-2 sm:py-0.5 sm:text-xs">
            GST
          </span>
        </p>
        <p className="truncate text-xs text-stone-500 sm:text-sm">
          Global Support Team · {formatTimeRange(m.starts_at, m.ends_at)}
          {m.notes ? ` · ${m.notes}` : ""}
        </p>
      </div>
      {m.link && (
        <span className="shrink-0 text-xs font-semibold text-violet-700">
          Join ↗
        </span>
      )}
    </>
  );
  const row =
    "flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 pr-3 sm:gap-4 sm:py-3.5 sm:pl-4 sm:pr-4";
  return (
    <li className="flex items-center bg-violet-50/60 hover:bg-stone-50">
      {m.link ? (
        <a href={m.link} target="_blank" rel="noreferrer" className={row}>
          {body}
        </a>
      ) : (
        <div className={row}>{body}</div>
      )}
      {(m.has_agenda || canEdit) && (
        <Link
          href={`/gst/${m.id}`}
          className={`shrink-0 pr-3 text-xs sm:pr-4 ${
            m.has_agenda
              ? "font-semibold text-violet-700 hover:underline"
              : "font-medium text-stone-400 hover:text-navy hover:underline"
          }`}
        >
          {m.has_agenda ? "Agenda" : "Add agenda"}
        </Link>
      )}
      {canEdit && (
        <GstMeetingButton
          meeting={m}
          label="Edit"
          className="shrink-0 pr-3 text-xs font-medium text-stone-400 hover:text-navy hover:underline sm:pr-4"
        />
      )}
    </li>
  );
}

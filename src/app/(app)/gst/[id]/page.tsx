import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrganiser } from "@/lib/organiser";
import { isGlobal } from "@/lib/roles";
import { seesGst, type GstMeetingFull } from "@/lib/gst-meetings";
import { AgendaPanel } from "@/components/gst-agenda";
import { GstGraphic } from "@/components/gst-graphic";
import { GstWhen } from "./gst-when";

// One GST meeting: its agenda (God / CM drop the document in) and promo
// graphics made from it (Kai, 10 Dec 2026). RSLs read the agenda.
export default async function GstMeetingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, organiser } = await requireOrganiser();
  if (!seesGst(organiser.role)) redirect("/");
  const { data } = await supabase.rpc("gst_meeting", { p_id: id });
  if (!data) notFound();
  const m = data as GstMeetingFull;
  const canEdit = isGlobal(organiser.role);
  return (
    <div className="space-y-8">
      <div>
        <Link href="/" className="text-sm text-stone-400 hover:text-navy">
          ← Events
        </Link>
        <p className="mt-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-700">
          <span className="rounded-full bg-violet-100 px-2 py-0.5">GST</span>
          Global Support Team
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {m.agenda?.title || m.title}
        </h1>
        <GstWhen startsAt={m.starts_at} endsAt={m.ends_at} />
        {m.link && (
          <a
            href={m.link}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block rounded-full bg-violet-700 px-4 py-1.5 text-sm font-semibold text-white"
          >
            Join the meeting ↗
          </a>
        )}
        {m.notes && <p className="mt-2 text-sm text-stone-600">{m.notes}</p>}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Agenda</h2>
        <AgendaPanel
          meetingId={m.id}
          agenda={m.agenda}
          file={m.agenda_file}
          canEdit={canEdit}
        />
      </section>

      {canEdit && m.agenda && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Promo graphics</h2>
          <GstGraphic
            agenda={m.agenda}
            title={m.title}
            startsAt={m.starts_at}
            link={m.link}
          />
        </section>
      )}
    </div>
  );
}

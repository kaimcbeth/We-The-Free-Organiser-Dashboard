"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Agenda, AgendaItem } from "@/lib/gst-meetings";

// GST meeting agendas (Kai, 10 Dec 2026: "drop an agenda document into the
// hub for our gst meeting (only for community manager and god mode) and it
// make that agenda in the hub"). A Word file, PDF, text file or pasted text
// goes to the gst-agenda Edge Function, which reads it into an Agenda.

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");

// Word's document.xml as plain text: paragraphs on their own lines, table
// cells split by " | " and rows by line breaks, so tables stay readable.
export function docxXmlToText(xml: string) {
  return decode(
    xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<\/w:tr>/g, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\n\s*\|\s*/g, "\n| ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function fileBody(file: File): Promise<{ text?: string; pdf?: string }> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".docx")) {
    const { unzipSync, strFromU8 } = await import("fflate");
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => f.name === "word/document.xml",
    });
    const xml = files["word/document.xml"];
    if (!xml) throw new Error("That Word file looks empty.");
    return { text: docxXmlToText(strFromU8(xml)) };
  }
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    if (file.size > 8_000_000) throw new Error("That PDF is too big.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { pdf: btoa(bin) };
  }
  if (name.endsWith(".doc"))
    throw new Error("Save it as a .docx (Word) or PDF first.");
  return { text: await file.text() };
}

async function readAgenda(body: { text?: string; pdf?: string }) {
  const { data, error } = await createClient().functions.invoke("gst-agenda", {
    body,
  });
  let msg = data?.error as string | undefined;
  if (!msg && error && "context" in error) {
    try {
      msg = (await (error.context as Response).json()).error;
    } catch {}
  }
  if (error || msg || !data?.agenda)
    throw new Error(msg ?? "Couldn't read that agenda. Try again.");
  return data.agenda as Agenda;
}

// Drop zone: drop or choose a file, or paste the agenda's text.
export function AgendaDrop({
  onAgenda,
  label = "Drop the agenda here",
}: {
  onAgenda: (a: Agenda, file: string) => void;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function run(
    body: () => Promise<{ text?: string; pdf?: string }>,
    file: string,
  ) {
    setBusy(true);
    setError("");
    try {
      onAgenda(await readAgenda(await body()), file);
      setPasting(false);
      setPasted("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that.");
    }
    setBusy(false);
  }
  const take = (f: File | undefined) => f && run(() => fileBody(f), f.name);

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => !busy && input.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!busy) take(e.dataTransfer.files[0]);
        }}
        className={`cursor-pointer rounded-2xl border-2 border-dashed px-4 py-5 text-center transition ${
          over
            ? "border-violet-500 bg-violet-50"
            : "border-violet-200 bg-violet-50/40 hover:border-violet-400"
        }`}
      >
        <p className="text-sm font-semibold text-violet-900">
          {busy ? "Reading the agenda…" : label}
        </p>
        <p className="mt-0.5 text-xs text-stone-500">
          {busy
            ? "This takes about half a minute."
            : "Word, PDF or text file, or click to choose one"}
        </p>
        <input
          ref={input}
          type="file"
          accept=".docx,.pdf,.txt,.md,application/pdf,text/plain"
          className="hidden"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {!busy && (
        <button
          type="button"
          onClick={() => setPasting((p) => !p)}
          className="mt-1.5 text-xs text-stone-400 hover:text-navy hover:underline"
        >
          {pasting ? "Hide" : "Or paste the agenda"}
        </button>
      )}
      {pasting && !busy && (
        <div className="mt-1.5 space-y-1.5">
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={6}
            placeholder="Paste the agenda here"
            className="block w-full rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-stone-300"
          />
          <button
            type="button"
            disabled={pasted.trim().length < 20}
            onClick={() => run(async () => ({ text: pasted }), "Pasted agenda")}
            className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
          >
            Read it
          </button>
        </div>
      )}
      {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  );
}

export const totalMinutes = (a: Agenda) =>
  a.items.reduce((n, i) => n + (i.minutes || 0), 0);

// The agenda as people read it in the Hub.
export function AgendaView({ agenda: a }: { agenda: Agenda }) {
  return (
    <div className="space-y-4">
      {a.intro && <p className="text-sm text-stone-600">{a.intro}</p>}
      <ol className="space-y-3">
        {a.items.map((it, i) => (
          <li
            key={i}
            className="flex gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/5"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-800">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2 font-semibold text-navy">
                {it.title}
                {(it.length || it.time) && (
                  <span className="text-xs font-medium text-stone-400">
                    {[it.time, it.length].filter(Boolean).join(" · ")}
                  </span>
                )}
              </p>
              {it.who && <p className="text-xs text-violet-700">{it.who}</p>}
              {it.points.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-stone-600">
                  {it.points.map((p, j) => (
                    <li key={j}>{p}</li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

const field =
  "mt-1 block w-full rounded-xl bg-white px-3 py-2 text-sm text-navy ring-1 ring-stone-300";

// Change the agenda's words after it's been read.
function AgendaEditor({
  agenda,
  onSave,
  onCancel,
  busy,
}: {
  agenda: Agenda;
  onSave: (a: Agenda) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [a, setA] = useState(agenda);
  const item = (i: number, change: Partial<AgendaItem>) =>
    setA({
      ...a,
      items: a.items.map((x, j) => (j === i ? { ...x, ...change } : x)),
    });
  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium text-navy">
        About this meeting
        <textarea
          value={a.intro}
          onChange={(e) => setA({ ...a, intro: e.target.value })}
          rows={2}
          className={field}
        />
      </label>
      {a.items.map((it, i) => (
        <div
          key={i}
          className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-black/5"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-violet-800">{i + 1}</span>
            <input
              value={it.title}
              onChange={(e) => item(i, { title: e.target.value })}
              className={`${field} mt-0 font-semibold`}
            />
            <button
              type="button"
              onClick={() =>
                setA({ ...a, items: a.items.filter((_, j) => j !== i) })
              }
              className="shrink-0 text-xs text-stone-400 hover:text-red-600"
            >
              Remove
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={it.who}
              onChange={(e) => item(i, { who: e.target.value })}
              placeholder="Who leads it"
              className={`${field} mt-0`}
            />
            <input
              value={it.length}
              onChange={(e) => {
                const m = e.target.value.match(/\d+/);
                item(i, {
                  length: e.target.value,
                  minutes: m ? Number(m[0]) : 0,
                });
              }}
              placeholder="How long"
              className={`${field} mt-0 w-32`}
            />
          </div>
          <textarea
            value={it.points.join("\n")}
            onChange={(e) => item(i, { points: e.target.value.split("\n") })}
            rows={Math.max(2, it.points.length)}
            placeholder="One point per line"
            className={field}
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          setA({
            ...a,
            items: [
              ...a.items,
              {
                title: "",
                time: "",
                minutes: 0,
                length: "",
                who: "",
                points: [],
              },
            ],
          })
        }
        className="text-sm font-medium text-violet-700 hover:underline"
      >
        + Add an item
      </button>
      <label className="block text-sm font-medium text-navy">
        Highlights for the graphic (one per line)
        <textarea
          value={a.highlights.join("\n")}
          onChange={(e) =>
            setA({ ...a, highlights: e.target.value.split("\n") })
          }
          rows={4}
          className={field}
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            onSave({
              ...a,
              items: a.items
                .filter((x) => x.title.trim())
                .map((x) => ({
                  ...x,
                  points: x.points.map((p) => p.trim()).filter(Boolean),
                })),
              highlights: a.highlights.map((h) => h.trim()).filter(Boolean),
            })
          }
          className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Save changes
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full px-4 py-2 text-sm text-stone-500 hover:text-navy"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// Save, change or clear a meeting's agenda (God / CM).
export async function saveAgenda(
  id: string,
  agenda: Agenda | null,
  file: string | null,
) {
  const { error } = await createClient().rpc("save_gst_agenda", {
    p_id: id,
    p_agenda: agenda,
    p_file: file,
  });
  return error ? "Couldn't save the agenda. Try again in a moment." : "";
}

// The agenda part of a GST meeting's page.
export function AgendaPanel({
  meetingId,
  agenda,
  file,
  canEdit,
}: {
  meetingId: string;
  agenda: Agenda | null;
  file: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(a: Agenda | null, f: string | null) {
    setBusy(true);
    setError("");
    const e = await saveAgenda(meetingId, a, f);
    setBusy(false);
    if (e) return setError(e);
    setEditing(false);
    setReplacing(false);
    router.refresh();
  }

  if (!agenda)
    return canEdit ? (
      <div className="space-y-2">
        <AgendaDrop onAgenda={(a, f) => save(a, f)} />
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    ) : (
      <p className="rounded-2xl bg-white p-4 text-sm text-stone-500 ring-1 ring-black/5">
        No agenda yet.
      </p>
    );

  if (editing)
    return (
      <AgendaEditor
        agenda={agenda}
        busy={busy}
        onSave={(a) => save(a, file)}
        onCancel={() => setEditing(false)}
      />
    );

  return (
    <div className="space-y-3">
      <AgendaView agenda={agenda} />
      {canEdit && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-400">
          {file && <span>From {file}</span>}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="hover:text-navy hover:underline"
          >
            Edit the agenda
          </button>
          <button
            type="button"
            onClick={() => setReplacing((r) => !r)}
            className="hover:text-navy hover:underline"
          >
            Drop a new version
          </button>
          <button
            type="button"
            onClick={() => confirm("Remove the agenda?") && save(null, null)}
            className="hover:text-red-600 hover:underline"
          >
            Remove
          </button>
        </div>
      )}
      {replacing && (
        <AgendaDrop
          label="Drop the new agenda here"
          onAgenda={(a, f) => save(a, f)}
        />
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

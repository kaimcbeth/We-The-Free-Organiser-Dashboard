"use client";

// My Desk → My voice (Kai, 4 Dec 2026: "upload lots of examples of my voice
// to tune the auto-replies, give me a menu where I can input it, have an
// example reply and show how much it changes depending on how many examples
// I give", plus a how-to for exporting WhatsApp and Messenger chats).
// Files are read in the browser; only Kai's own messages (with the message
// just before) are saved, to desk_voice (own rows only).

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  type Conversation,
  type VoiceExample,
  guessMe,
  looksLikeWhatsApp,
  parseWhatsApp,
  pasteToExamples,
  readExportFiles,
  senders,
  toExamples,
} from "@/lib/voice-import";

type Summary = { source: string; chat: string | null; n: number };
type Preview = { n: number; used: number; reply: string };

const ME_KEY = "wtf-desk-voice-me";
const SAMPLE =
  "Hey Kai! Is the outreach still on Saturday with this weather? Also I can't find the sign bag, do you know who has it?";
const SOURCE: Record<string, string> = {
  whatsapp: "WhatsApp",
  messenger: "Messenger",
  instagram: "Instagram",
  paste: "Pasted",
};

const plural = (n: number, one: string, many = one + "s") =>
  `${n.toLocaleString("en-AU")} ${n === 1 ? one : many}`;

export function VoiceMenu() {
  const supabase = useMemo(() => createClient(), []);
  const [summary, setSummary] = useState<Summary[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [convos, setConvos] = useState<Conversation[]>([]);
  const [me, setMe] = useState<string[]>([]);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [dragging, setDragging] = useState(false);

  const apply = useCallback(
    ({ data, error }: { data: unknown; error: unknown }) => {
      setMissing(!!error);
      setSummary(error ? [] : ((data as Summary[]) ?? []));
    },
    [],
  );
  const load = useCallback(
    async () => apply(await supabase.rpc("desk_voice_summary")),
    [supabase, apply],
  );

  useEffect(() => {
    supabase.rpc("desk_voice_summary").then(apply);
  }, [supabase, apply]);

  const total = (summary ?? []).reduce((s, r) => s + r.n, 0);
  const people = useMemo(() => senders(convos).slice(0, 15), [convos]);
  const ready = useMemo(
    () => (me.length ? toExamples(convos, me) : []),
    [convos, me],
  );

  function startPicking(found: Conversation[]) {
    const all = [...convos, ...found];
    setConvos(all);
    let saved: string[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(ME_KEY) ?? "[]");
    } catch {}
    setMe(guessMe(all, saved));
  }

  async function addFiles(files: File[]) {
    if (!files.length) return;
    setNote("");
    setBusy("Reading your files…");
    try {
      const { convos: found, skipped } = await readExportFiles(files);
      if (!found.length) {
        setNote(
          "Couldn't find any chats in that. Use a WhatsApp export (.txt or .zip) or a Facebook/Instagram download in JSON format.",
        );
      } else {
        startPicking(found);
        if (skipped.length)
          setNote(`Left out (not a chat export): ${skipped.join(", ")}`);
      }
    } catch {
      setNote("Couldn't read that file.");
    }
    setBusy("");
  }

  async function save(list: VoiceExample[]) {
    if (!list.length) return;
    let done = 0;
    for (let i = 0; i < list.length; i += 500) {
      setBusy(
        `Saving… ${done.toLocaleString("en-AU")} of ${list.length.toLocaleString("en-AU")}`,
      );
      const { error } = await supabase
        .from("desk_voice")
        .upsert(list.slice(i, i + 500), {
          onConflict: "user_id,hash",
          ignoreDuplicates: true,
        });
      if (error) {
        setBusy("");
        setNote(`Couldn't save: ${error.message}`);
        return;
      }
      done = Math.min(list.length, i + 500);
    }
    setBusy("");
    setNote(`Added ${plural(list.length, "example")} (repeats are skipped).`);
    await load();
  }

  async function saveChats() {
    try {
      localStorage.setItem(ME_KEY, JSON.stringify(me));
    } catch {}
    await save(ready);
    setConvos([]);
    setMe([]);
  }

  async function savePaste() {
    if (looksLikeWhatsApp(paste)) {
      startPicking(
        [parseWhatsApp(paste, "Pasted")].map((c) => ({
          ...c,
          source: "paste",
        })),
      );
    } else {
      await save(pasteToExamples(paste));
    }
    setPaste("");
  }

  async function remove(row: Summary | null) {
    if (
      !confirm(
        row
          ? `Remove the ${plural(row.n, "example")} from ${row.chat ?? "this chat"}?`
          : "Remove all your examples?",
      )
    )
      return;
    let q = supabase.from("desk_voice").delete();
    if (row) {
      q = q.eq("source", row.source);
      q = row.chat == null ? q.is("chat", null) : q.eq("chat", row.chat);
    } else q = q.not("id", "is", null);
    const { error } = await q;
    if (error) setNote(`Couldn't remove: ${error.message}`);
    await load();
  }

  return (
    <div className="rounded-2xl bg-white p-5 text-navy shadow-xl">
      <h2 className="text-xl font-bold">My voice</h2>
      <p className="mt-1 text-sm text-stone-600">
        Give the suggested chat replies real examples of how you write. Only
        your own messages are kept, each with the message you were answering.
        Only you can see them.
      </p>

      {missing ? (
        <p className="mt-4 rounded-lg bg-yellow/40 p-3 text-sm">
          Not switched on yet: paste <b>my_voice.sql</b> into Supabase&apos;s
          SQL editor and press Run, then open this again.
        </p>
      ) : (
        <>
          <Saved summary={summary} total={total} onRemove={remove} />

          <TryIt total={total} />

          <section className="mt-5">
            <h3 className="font-semibold">Add examples</h3>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles([...e.dataTransfer.files]).then(() => {});
              }}
              className={`mt-2 flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed p-4 text-center text-sm ${dragging ? "border-pink bg-pink/5" : "border-stone-300 hover:border-navy"}`}
            >
              <span className="font-semibold">Choose or drop chat exports</span>
              <span className="text-stone-500">
                WhatsApp .zip or .txt, Facebook or Instagram .zip or
                message_1.json. Several at once is fine.
              </span>
              <input
                type="file"
                multiple
                accept=".zip,.txt,.json,application/zip,text/plain,application/json"
                className="sr-only"
                onChange={(e) => {
                  addFiles([...(e.target.files ?? [])]).then(() => {});
                  e.target.value = "";
                }}
              />
            </label>

            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={3}
              placeholder="Or paste messages you've written (a blank line between each), or a copied chat"
              className="mt-2 w-full rounded-lg border border-stone-300 p-2 text-sm"
            />
            {paste.trim() && (
              <button
                type="button"
                onClick={() => savePaste().then(() => {})}
                className="mt-1 rounded-full bg-navy px-4 py-1.5 text-sm font-semibold text-white"
              >
                Add pasted text
              </button>
            )}

            {convos.length > 0 && (
              <div className="mt-3 rounded-xl bg-stone-50 p-3 text-sm">
                <p>
                  Found {plural(convos.length, "chat")}. Which of these is you?
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {people.map((p) => {
                    const on = me.includes(p.name);
                    return (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() =>
                          setMe(
                            on
                              ? me.filter((n) => n !== p.name)
                              : [...me, p.name],
                          )
                        }
                        className={`rounded-full border px-3 py-1 ${on ? "border-navy bg-navy text-white" : "border-stone-300 bg-white"}`}
                      >
                        {p.name}{" "}
                        <span className="opacity-60">
                          {p.n.toLocaleString("en-AU")}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!ready.length || !!busy}
                    onClick={() => saveChats().then(() => {})}
                    className="rounded-full bg-pink px-4 py-1.5 font-semibold text-white disabled:opacity-40"
                  >
                    {ready.length
                      ? `Add ${plural(ready.length, "example")}`
                      : "Pick your name first"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConvos([]);
                      setMe([]);
                    }}
                    className="text-stone-500 hover:text-navy"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {(busy || note) && (
              <p className="mt-2 text-sm text-stone-600">{busy || note}</p>
            )}
          </section>
        </>
      )}

      <HowTo />
    </div>
  );
}

function Saved({
  summary,
  total,
  onRemove,
}: {
  summary: Summary[] | null;
  total: number;
  onRemove: (row: Summary | null) => void;
}) {
  const [all, setAll] = useState(false);
  if (!summary) return <p className="mt-4 text-sm text-stone-500">Loading…</p>;
  const shown = all ? summary : summary.slice(0, 6);
  return (
    <section className="mt-4">
      <p className="text-sm">
        <b>{plural(total, "example")}</b> saved
        {total > 0 && total < 50 && ". Aim for a few hundred."}
        {total >= 50 && total < 300 && ". A good start."}
        {total >= 300 && ". Plenty."}
      </p>
      {shown.length > 0 && (
        <ul className="mt-2 divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">
          {shown.map((r) => (
            <li
              key={`${r.source}:${r.chat}`}
              className="flex items-center gap-2 px-3 py-1.5"
            >
              <span className="w-20 shrink-0 text-xs text-stone-500">
                {SOURCE[r.source] ?? r.source}
              </span>
              <span className="min-w-0 flex-1 truncate">{r.chat ?? "—"}</span>
              <span className="tabular-nums text-stone-500">
                {r.n.toLocaleString("en-AU")}
              </span>
              <button
                type="button"
                onClick={() => onRemove(r)}
                className="text-xs text-stone-400 hover:text-pink"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-1 flex gap-4 text-xs text-stone-500">
        {summary.length > 6 && (
          <button
            type="button"
            onClick={() => setAll(!all)}
            className="hover:text-navy"
          >
            {all ? "Show fewer" : `Show all ${summary.length} chats`}
          </button>
        )}
        {total > 0 && (
          <button
            type="button"
            onClick={() => onRemove(null)}
            className="hover:text-pink"
          >
            Remove everything
          </button>
        )}
      </div>
    </section>
  );
}

function TryIt({ total }: { total: number }) {
  const supabase = useMemo(() => createClient(), []);
  const [message, setMessage] = useState(SAMPLE);
  const [replies, setReplies] = useState<Preview[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    const { data, error } = await supabase.functions.invoke("desk-reply", {
      body: { preview: { message } },
    });
    setBusy(false);
    if (error || !data?.replies) {
      setError("Couldn't write the examples just now. Try again in a minute.");
      return;
    }
    setReplies(data.replies as Preview[]);
  }

  return (
    <section className="mt-5 rounded-xl bg-navy p-4 text-white">
      <h3 className="font-semibold">See the difference</h3>
      <p className="mt-0.5 text-sm text-white/70">
        Someone sends you this. Here&apos;s the suggested reply with no
        examples, 10, 50 and all of yours.
      </p>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={2}
        className="mt-2 w-full rounded-lg bg-white/10 p-2 text-sm text-white placeholder:text-white/40"
      />
      <button
        type="button"
        disabled={busy || !message.trim()}
        onClick={() => run().then(() => {})}
        className="mt-1 rounded-full bg-yellow px-4 py-1.5 text-sm font-semibold text-navy disabled:opacity-50"
      >
        {busy ? "Writing…" : replies ? "Try again" : "Show me"}
      </button>
      {error && <p className="mt-2 text-sm text-pink">{error}</p>}
      {replies && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {replies.map((r) => (
            <div key={r.n} className="rounded-lg bg-white p-3 text-navy">
              <p className="text-xs font-semibold uppercase tracking-wide text-pink">
                {r.n === 0
                  ? "No examples"
                  : r.n === total
                    ? `All ${r.n.toLocaleString("en-AU")} examples`
                    : plural(r.n, "example")}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm">
                {r.reply || (
                  <span className="text-stone-400">(no reply needed)</span>
                )}
              </p>
            </div>
          ))}
        </div>
      )}
      {replies && total > 80 && (
        <p className="mt-2 text-xs text-white/60">
          Each reply uses up to 80 examples: the ones most like the message,
          then your most recent.
        </p>
      )}
    </section>
  );
}

function HowTo() {
  return (
    <details className="mt-5 rounded-xl border border-stone-200 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        How to export your chats
      </summary>
      <div className="mt-3 space-y-4">
        <div>
          <h4 className="font-semibold">WhatsApp (one chat at a time)</h4>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>On your phone, open the chat (a group or a person).</li>
            <li>
              iPhone: tap the chat&apos;s name at the top. Android: tap ⋮ then
              More.
            </li>
            <li>
              Tap <b>Export chat</b>, then <b>Without media</b>.
            </li>
            <li>
              Save it to Files or Google Drive, or email it to yourself, then
              upload the .zip here.
            </li>
          </ol>
          <p className="mt-1 text-stone-500">
            Do your busiest work chats: organiser chats, the team chat, your
            local group. Repeat for each.
          </p>
        </div>
        <div>
          <h4 className="font-semibold">Messenger (all chats at once)</h4>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>
              Facebook → Settings → <b>Accounts Centre</b> →{" "}
              <b>Your information and permissions</b> →{" "}
              <b>Download your information</b>.
            </li>
            <li>
              <b>Download or transfer information</b> → your Facebook profile →{" "}
              <b>Specific types of information</b> → tick only <b>Messages</b>.
            </li>
            <li>
              <b>Download to device</b>. Date range: the last year or two.
              Format: <b>JSON</b> (not HTML). Media quality: <b>Low</b>.
            </li>
            <li>
              Facebook emails you when it&apos;s ready (minutes to a few hours).
              Download the zip and drop it here as it is.
            </li>
          </ol>
          <p className="mt-1 text-stone-500">
            Want only work chats? Unzip it, open messages → inbox, and upload
            just those chats&apos; message_1.json files. Newer end-to-end
            encrypted chats may be missing from this download: Messenger has its
            own download under Settings → Privacy and safety → End-to-end
            encrypted chats → Message storage.
          </p>
        </div>
        <div>
          <h4 className="font-semibold">Instagram</h4>
          <p className="mt-1">
            Same steps as Messenger, but pick your Instagram account and tick
            Messages. Upload the zip.
          </p>
        </div>
        <div>
          <h4 className="font-semibold">Tips</h4>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>
              A few hundred of your messages is plenty; thousands is fine too.
            </li>
            <li>
              Work chats teach the best replies. Leave out chats you
              wouldn&apos;t want copied (family, private ones).
            </li>
            <li>
              Nothing leaves your browser except your own messages and the
              message each one answered.
            </li>
          </ul>
        </div>
      </div>
    </details>
  );
}

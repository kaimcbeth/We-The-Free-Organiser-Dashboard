"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { TOPICS, factPath, sortFacts, type FactCard } from "@/lib/fact-cards";

// Kai's review list for the public fact cards (God / Community Manager):
// drafts first, each editable, then Approve (goes live on /facts), Hide or
// Delete. RLS only lets global staff write.

type Status = "draft" | "approved" | "hidden";
type Row = FactCard & { status: Status };

const TABS: { key: Status; label: string }[] = [
  { key: "draft", label: "Drafts" },
  { key: "approved", label: "Live" },
  { key: "hidden", label: "Hidden" },
];

const BLANK = {
  kind: "objection" as const,
  topic: "everyday" as const,
  question: "",
  headline: "",
  answer: "",
  source_label: "",
  source_url: "",
};

export function FactReview({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState<Row[]>(initial);
  const [tab, setTab] = useState<Status>("draft");
  const [adding, setAdding] = useState(false);
  const shown = sortFacts(rows.filter((r) => r.status === tab));
  const count = (s: Status) => rows.filter((r) => r.status === s).length;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-full px-3 py-1.5 ring-1 ${
              tab === t.key
                ? "bg-navy text-white ring-navy"
                : "bg-white text-navy ring-black/10"
            }`}
          >
            {t.label} · {count(t.key)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="ml-auto rounded-full bg-pink px-3 py-1.5 text-white"
        >
          + New card
        </button>
      </div>

      {adding && (
        <div className="mt-4">
          <Editor
            row={{
              ...BLANK,
              id: "",
              slug: "",
              sort_order: 100,
              status: "draft",
            }}
            isNew
            onDone={(r) => {
              setAdding(false);
              if (r) {
                setRows((all) => [...all, r]);
                setTab("draft");
              }
            }}
          />
        </div>
      )}

      {shown.length === 0 && !adding && (
        <p className="mt-6 rounded-2xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
          {tab === "draft"
            ? "No drafts waiting. Every card has been looked at."
            : "Nothing here."}
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {shown.map((r) => (
          <li key={r.id}>
            <Editor
              row={r}
              onDone={(next) =>
                setRows((all) =>
                  next === null
                    ? all.filter((x) => x.id !== r.id)
                    : all.map((x) => (x.id === r.id ? next : x)),
                )
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "card"
  );
}

function Editor({
  row,
  isNew = false,
  onDone,
}: {
  row: Row;
  isNew?: boolean;
  onDone: (r: Row | null) => void;
}) {
  const [f, setF] = useState({
    kind: row.kind,
    topic: row.topic,
    question: row.question ?? "",
    headline: row.headline ?? "",
    answer: row.answer,
    source_label: row.source_label ?? "",
    source_url: row.source_url ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const changed =
    isNew ||
    f.kind !== row.kind ||
    f.topic !== row.topic ||
    f.question !== (row.question ?? "") ||
    f.headline !== (row.headline ?? "") ||
    f.answer !== row.answer ||
    f.source_label !== (row.source_label ?? "") ||
    f.source_url !== (row.source_url ?? "");

  async function save(status: Status) {
    const objection = f.kind === "objection";
    if (objection ? !f.question.trim() : !f.headline.trim()) {
      setError(
        objection ? "Add what someone asks." : "Add a title for the fact.",
      );
      return;
    }
    if (!f.answer.trim()) {
      setError("Add the answer to say out loud.");
      return;
    }
    if (f.source_url.trim() && !/^https?:\/\//.test(f.source_url.trim())) {
      setError("The source link has to start with https://");
      return;
    }
    setBusy(true);
    setError(null);
    const values = {
      kind: f.kind,
      topic: f.topic,
      question: objection ? f.question.trim() : null,
      headline: objection ? null : f.headline.trim(),
      answer: f.answer.trim(),
      source_label: f.source_label.trim() || null,
      source_url: f.source_url.trim() || null,
      status,
    };
    const supabase = createClient();
    const { data, error: err } = isNew
      ? await supabase
          .from("outreach_facts")
          .insert({
            ...values,
            slug: `${slugify(values.question ?? values.headline ?? "card")}-${Math.random().toString(36).slice(2, 6)}`,
            origin: "hub",
          })
          .select("*")
          .single<Row>()
      : await supabase
          .from("outreach_facts")
          .update(values)
          .eq("id", row.id)
          .select("*")
          .single<Row>();
    setBusy(false);
    if (err || !data) {
      setError(err?.message ?? "Couldn't save that.");
      return;
    }
    onDone(data);
  }

  async function remove() {
    setBusy(true);
    const { error: err } = await createClient()
      .from("outreach_facts")
      .delete()
      .eq("id", row.id);
    setBusy(false);
    if (err) setError(err.message);
    else onDone(null);
  }

  const input =
    "mt-1 w-full rounded-lg bg-white px-3 py-2 text-sm text-navy ring-1 ring-black/10 outline-none focus:ring-2 focus:ring-pink";
  const label = "block text-xs font-semibold text-stone-500";

  return (
    <div className="rounded-2xl bg-white p-4 text-navy shadow-sm ring-1 ring-black/5">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={f.kind}
          onChange={(e) => setF({ ...f, kind: e.target.value as Row["kind"] })}
          className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold"
          aria-label="Kind of card"
        >
          <option value="objection">Objection</option>
          <option value="fact">Quick fact</option>
        </select>
        <select
          value={f.topic}
          onChange={(e) =>
            setF({ ...f, topic: e.target.value as Row["topic"] })
          }
          className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold"
          aria-label="Topic"
        >
          {TOPICS.map((t) => (
            <option key={t.key} value={t.key}>
              {t.emoji} {t.label}
            </option>
          ))}
        </select>
        {row.status === "approved" && !isNew && (
          <a
            href={factPath(row.slug)}
            target="_blank"
            rel="noopener"
            className="ml-auto text-xs text-stone-500 underline underline-offset-2"
          >
            See it live ↗
          </a>
        )}
      </div>

      {f.kind === "objection" ? (
        <label className={`${label} mt-3`}>
          What someone asks
          <input
            value={f.question}
            onChange={(e) => setF({ ...f, question: e.target.value })}
            className={`${input} font-semibold`}
          />
        </label>
      ) : (
        <label className={`${label} mt-3`}>
          Title
          <input
            value={f.headline}
            onChange={(e) => setF({ ...f, headline: e.target.value })}
            className={`${input} font-semibold`}
          />
        </label>
      )}
      <label className={`${label} mt-3`}>
        Answer to say out loud (2–3 sentences)
        <textarea
          value={f.answer}
          onChange={(e) => setF({ ...f, answer: e.target.value })}
          rows={3}
          className={input}
        />
      </label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={label}>
          Source name
          <input
            value={f.source_label}
            onChange={(e) => setF({ ...f, source_label: e.target.value })}
            className={input}
          />
        </label>
        <label className={label}>
          Source link
          <input
            value={f.source_url}
            onChange={(e) => setF({ ...f, source_url: e.target.value })}
            placeholder="https://"
            className={input}
          />
        </label>
      </div>
      {f.source_url && /^https?:\/\//.test(f.source_url) && (
        <a
          href={f.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-xs text-stone-500 underline underline-offset-2"
        >
          Check the source ↗
        </a>
      )}

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold">
        {row.status !== "approved" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => save("approved")}
            className="rounded-full bg-navy px-4 py-1.5 text-white disabled:opacity-50"
          >
            {isNew ? "Save and publish" : "Approve"}
          </button>
        )}
        {(changed || row.status === "approved") && (
          <button
            type="button"
            disabled={busy || !changed}
            onClick={() => save(isNew ? "draft" : row.status)}
            className="rounded-full px-4 py-1.5 text-navy ring-1 ring-navy/20 hover:ring-navy disabled:opacity-40"
          >
            {isNew ? "Save as draft" : "Save changes"}
          </button>
        )}
        {isNew ? (
          <button
            type="button"
            onClick={() => onDone(null)}
            className="text-stone-500 hover:underline"
          >
            Cancel
          </button>
        ) : (
          <span className="ml-auto flex items-center gap-3 text-xs font-medium text-stone-500">
            {row.status === "approved" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => save("hidden")}
                className="hover:underline"
              >
                Take it down
              </button>
            )}
            {row.status === "draft" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => save("hidden")}
                className="hover:underline"
              >
                Not this one
              </button>
            )}
            {row.status === "hidden" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => save("draft")}
                className="hover:underline"
              >
                Back to drafts
              </button>
            )}
            {confirmDelete ? (
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                className="text-red-600 hover:underline"
              >
                Yes, delete it
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="hover:underline"
              >
                Delete
              </button>
            )}
          </span>
        )}
      </div>
      {row.status === "approved" && row.approved_by_name && (
        <p className="mt-2 text-xs text-stone-400">
          Approved by {row.approved_by_name}
        </p>
      )}
    </div>
  );
}

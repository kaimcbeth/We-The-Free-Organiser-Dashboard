"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Kai's list of resource links for the AI (table resource_links, 0301).
// RLS only lets God / Community Manager write.

export type ResourceLink = {
  id: string;
  title: string;
  url: string;
  about: string | null;
  keywords: string | null;
  sort_order: number;
  updated_by_name?: string | null;
};

type Draft = { title: string; url: string; about: string; keywords: string };
const BLANK: Draft = { title: "", url: "", about: "", keywords: "" };

export function LinkList({ initial }: { initial: ResourceLink[] }) {
  const [rows, setRows] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const open = (r: ResourceLink | null) => {
    setError("");
    setEditing(r ? r.id : "new");
    setDraft(
      r
        ? {
            title: r.title,
            url: r.url,
            about: r.about ?? "",
            keywords: r.keywords ?? "",
          }
        : BLANK,
    );
  };

  const save = async () => {
    const row = {
      title: draft.title.trim(),
      url: draft.url.trim(),
      about: draft.about.trim() || null,
      keywords: draft.keywords.trim() || null,
    };
    if (!row.title || !/^https?:\/\/\S+$/.test(row.url)) {
      setError("Add a name and a link starting with https://");
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const res =
      editing === "new"
        ? await supabase
            .from("resource_links")
            .insert({
              ...row,
              sort_order: (rows.at(-1)?.sort_order ?? 0) + 1,
            })
            .select()
            .single()
        : await supabase
            .from("resource_links")
            .update(row)
            .eq("id", editing!)
            .select()
            .single();
    setBusy(false);
    if (res.error) {
      setError("Couldn't save that just now.");
      return;
    }
    const saved = res.data as ResourceLink;
    setRows((rs) =>
      editing === "new"
        ? [...rs, saved]
        : rs.map((r) => (r.id === saved.id ? saved : r)),
    );
    setEditing(null);
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this link? Lana will stop giving it out.")) return;
    const { error } = await createClient()
      .from("resource_links")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", id);
    if (!error) setRows((rs) => rs.filter((r) => r.id !== id));
    setEditing(null);
  };

  const form = (
    <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
      <input
        value={draft.title}
        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        placeholder="Name, e.g. Sydney follow-up cards"
        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
      />
      <input
        value={draft.url}
        onChange={(e) => setDraft({ ...draft, url: e.target.value })}
        placeholder="https://…"
        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
      />
      <input
        value={draft.about}
        onChange={(e) => setDraft({ ...draft, about: e.target.value })}
        placeholder="What it is, in a few words (optional)"
        maxLength={200}
        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
      />
      <input
        value={draft.keywords}
        onChange={(e) => setDraft({ ...draft, keywords: e.target.value })}
        placeholder="Keywords people might use (optional)"
        maxLength={300}
        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex items-center gap-3 text-sm">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="rounded-lg bg-[#071130] px-4 py-2 font-semibold text-white disabled:opacity-50"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => setEditing(null)}
          className="text-stone-500 hover:underline"
        >
          Cancel
        </button>
        {editing !== "new" && (
          <button
            type="button"
            onClick={() => remove(editing!)}
            className="ml-auto text-red-600 hover:underline"
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-2">
      {rows.map((r) =>
        editing === r.id ? (
          <div key={r.id}>{form}</div>
        ) : (
          <button
            key={r.id}
            type="button"
            onClick={() => open(r)}
            className="block w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-left hover:border-stone-400"
          >
            <span className="block font-medium text-stone-900">{r.title}</span>
            <span className="block truncate text-sm text-cyan-700">
              {r.url}
            </span>
            {r.about && (
              <span className="block text-sm text-stone-500">{r.about}</span>
            )}
          </button>
        ),
      )}
      {editing === "new" ? (
        form
      ) : (
        <button
          type="button"
          onClick={() => open(null)}
          className="text-sm font-semibold text-[#e8399f] hover:underline"
        >
          + Add a link
        </button>
      )}
    </div>
  );
}

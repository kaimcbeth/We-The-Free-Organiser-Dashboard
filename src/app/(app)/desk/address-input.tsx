"use client";

// Contacts dropdown for the CC and Forward "To" boxes (Kai, 7 Dec 2026: "a
// dropdown of my regular contacts in the CC field"). Ranked by how often
// you've CC'd or forwarded to them from the desk, then people in your inbox,
// then organisers you can see in the Hub. Typing filters by name or email;
// in a comma list only the last address is matched.
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Contact = { name: string; email: string; score: number };

let cache: Promise<Contact[]> | null = null;

const EMAIL = /[^\s<>,;"']+@[^\s<>,;"']+\.[^\s<>,;"']+/g;

function loadContacts(): Promise<Contact[]> {
  if (cache) return cache;
  cache = (async () => {
    const supabase = createClient();
    const [{ data: me }, outbox, inbox, orgs] = await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from("desk_outbox")
        .select("cc, to_addr")
        .order("created_at", { ascending: false })
        .limit(500),
      supabase.from("desk_emails").select("from_name, from_email").limit(500),
      supabase.from("organisers").select("name, email").limit(1000),
    ]);
    const mine = (me.user?.email ?? "").toLowerCase();
    const map = new Map<string, Contact>();
    const add = (email: string, name: string, score: number) => {
      const key = email.trim().toLowerCase();
      if (!key || key === mine || !key.includes("@")) return;
      if (/no-?reply|notifications?@|mailer-daemon/.test(key)) return;
      const c = map.get(key) ?? { name: "", email: key, score: 0 };
      if (!c.name && name) c.name = name.trim();
      c.score += score;
      map.set(key, c);
    };
    for (const r of outbox.data ?? [])
      for (const s of [r.cc, r.to_addr])
        for (const e of String(s ?? "").match(EMAIL) ?? []) add(e, "", 5);
    for (const r of inbox.data ?? [])
      if (r.from_email) add(r.from_email, r.from_name ?? "", 2);
    for (const r of orgs.data ?? []) if (r.email) add(r.email, r.name ?? "", 1);
    return [...map.values()].sort(
      (a, b) => b.score - a.score || a.email.localeCompare(b.email),
    );
  })().catch(() => {
    cache = null;
    return [];
  });
  return cache;
}

export function AddressInput({
  value,
  onChange,
  placeholder,
  className,
  multi = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  multi?: boolean;
}) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    loadContacts().then((c) => {
      if (live) setContacts(c);
    });
    return () => {
      live = false;
    };
  }, []);

  const parts = multi ? value.split(",") : [value];
  const last = parts[parts.length - 1].trim().toLowerCase();
  const taken = new Set(parts.slice(0, -1).map((p) => p.trim().toLowerCase()));
  const matches = useMemo(
    () =>
      contacts
        .filter(
          (c) =>
            !taken.has(c.email) &&
            c.email !== last &&
            (!last ||
              c.email.includes(last) ||
              c.name.toLowerCase().includes(last)),
        )
        .slice(0, 8),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contacts, value],
  );
  const show = open && matches.length > 0;

  function choose(c: Contact) {
    const head = parts
      .slice(0, -1)
      .map((p) => p.trim())
      .filter(Boolean);
    onChange(multi ? [...head, c.email].join(", ") + ", " : c.email);
    setAt(0);
    if (!multi) setOpen(false);
    box.current?.focus();
  }

  return (
    <span className="relative min-w-0 flex-1">
      <input
        ref={box}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setAt(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAt((i) => (i + 1) % matches.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setAt((i) => (i - 1 + matches.length) % matches.length);
          } else if ((e.key === "Enter" || e.key === "Tab") && last) {
            e.preventDefault();
            choose(matches[at] ?? matches[0]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        type="text"
        inputMode="email"
        autoComplete="off"
        placeholder={placeholder}
        className={`${className ?? ""} w-full`}
      />
      {show && (
        <ul className="absolute top-full right-0 left-0 z-[90] mt-1 max-h-64 overflow-y-auto rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
          {matches.map((c, i) => (
            <li key={c.email}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(c);
                }}
                onMouseEnter={() => setAt(i)}
                className={`block w-full px-3 py-1.5 text-left text-xs ${
                  i === at ? "bg-stone-100" : ""
                }`}
              >
                {c.name && (
                  <span className="font-semibold text-navy">{c.name} </span>
                )}
                <span className="text-stone-500">{c.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

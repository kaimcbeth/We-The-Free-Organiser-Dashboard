"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ago, chatText } from "@/lib/beeper";
import type { DeskAction, DeskChat, DeskEmail } from "./desk";

// Search on My Desk (Kai, 7 Dec 2026: "a search function for chats, emails
// and actions … a little magnifying glass at the top"). Chats: every chat's
// name and the messages the Hub keeps (sorted chats). Emails: what's on the
// desk, replied ones included, and replies sent from the desk; archived ones
// only live in Gmail, so there's a Gmail search link. Actions: the desk's.

type ChatHit = {
  chat: DeskChat;
  line: string | null;
  at: string | null;
};
type EmailHit = {
  key: string;
  title: string;
  who: string;
  line: string;
  at: string;
  open?: string; // msg_id when it's on the desk
  url?: string | null;
};

const clean = (q: string) => q.replace(/[%,()*\\]/g, " ").trim();

export function DeskSearch({
  now,
  emails,
  actions,
  onOpenChat,
  onOpenEmail,
  onClose,
}: {
  now: number;
  emails: DeskEmail[];
  actions: DeskAction[];
  onOpenChat: (c: DeskChat) => void;
  onOpenEmail: (msgId: string) => void;
  onClose: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [chats, setChats] = useState<ChatHit[]>([]);
  const [mails, setMails] = useState<EmailHit[]>([]);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);

  const term = clean(q);
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true);
      const like = `%${term}%`;
      const [byName, byText, desk, sent] = await Promise.all([
        supabase
          .from("beeper_chats")
          .select("chat_id, title, network, unread, tag, last_activity")
          .ilike("title", like)
          .order("last_activity", { ascending: false, nullsFirst: false })
          .limit(15),
        supabase
          .from("beeper_messages")
          .select("chat_id, body, sent_at, is_mine")
          .ilike("body", like)
          .order("sent_at", { ascending: false })
          .limit(30),
        supabase
          .from("desk_emails")
          .select(
            "msg_id, from_name, from_email, subject, snippet, received_at, url",
          )
          .or(
            `subject.ilike.${like},from_name.ilike.${like},from_email.ilike.${like},snippet.ilike.${like}`,
          )
          .order("received_at", { ascending: false })
          .limit(20),
        supabase
          .from("desk_outbox")
          .select("id, msg_id, to_addr, body, created_at")
          .in("mode", ["send", "forward"])
          .or(`body.ilike.${like},to_addr.ilike.${like}`)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);
      if (!live) return;

      // Chats: name matches first, then message matches (one per chat).
      type Row = {
        chat_id: string;
        title: string | null;
        network: string | null;
        unread: number;
        tag: string | null;
        last_activity: string | null;
      };
      const msgRows = (byText.data ?? []) as {
        chat_id: string;
        body: string | null;
        sent_at: string;
      }[];
      const named = (byName.data ?? []) as Row[];
      const need = [...new Set(msgRows.map((m) => m.chat_id))].filter(
        (id) => !named.some((c) => c.chat_id === id),
      );
      const extra = need.length
        ? (((
            await supabase
              .from("beeper_chats")
              .select("chat_id, title, network, unread, tag, last_activity")
              .in("chat_id", need)
          ).data ?? []) as Row[])
        : [];
      if (!live) return;
      const toChat = (c: Row): DeskChat => ({
        id: c.chat_id,
        title: c.title || "Chat",
        network: c.network,
        unread: c.unread,
        tag: c.tag,
        at: c.last_activity,
        preview: null,
        flag: null,
        reason: null,
      });
      const byId = new Map([...named, ...extra].map((c) => [c.chat_id, c]));
      const hits: ChatHit[] = named.map((c) => ({
        chat: toChat(c),
        line: null,
        at: c.last_activity,
      }));
      const seen = new Set(named.map((c) => c.chat_id));
      for (const m of msgRows) {
        if (seen.has(m.chat_id) || !byId.has(m.chat_id)) continue;
        seen.add(m.chat_id);
        hits.push({
          chat: toChat(byId.get(m.chat_id)!),
          line: chatText(m.body),
          at: m.sent_at,
        });
      }
      setChats(hits);

      const onDesk = new Set(emails.map((e) => e.msg_id));
      const mailHits: EmailHit[] = [
        ...(
          (desk.data ?? []) as {
            msg_id: string;
            from_name: string | null;
            from_email: string | null;
            subject: string | null;
            snippet: string | null;
            received_at: string;
            url: string | null;
          }[]
        ).map((e) => ({
          key: `e:${e.msg_id}`,
          title: e.subject || "(no subject)",
          who: e.from_name || e.from_email || "",
          line: e.snippet ?? "",
          at: e.received_at,
          open: onDesk.has(e.msg_id) ? e.msg_id : undefined,
          url: e.url,
        })),
        ...(
          (sent.data ?? []) as {
            id: number;
            msg_id: string;
            to_addr: string | null;
            body: string;
            created_at: string;
          }[]
        ).map((o) => ({
          key: `o:${o.id}`,
          title: o.to_addr ? "You forwarded" : "Your reply",
          who: o.to_addr ? `to ${o.to_addr}` : "",
          line: o.body,
          at: o.created_at,
          url: gmail(`in:sent "${o.body.split(/\s+/).slice(0, 6).join(" ")}"`),
          open: onDesk.has(o.msg_id) ? o.msg_id : undefined,
        })),
      ].sort((a, b) => b.at.localeCompare(a.at));
      setMails(mailHits);
      setBusy(false);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [supabase, term, emails]);

  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  const acts =
    term.length < 2
      ? []
      : actions.filter((a) =>
          words.every((w) => `${a.title} ${a.where}`.toLowerCase().includes(w)),
        );
  const ready = term.length >= 2;
  const nothing =
    ready && !busy && !chats.length && !mails.length && !acts.length;

  return (
    <div className="rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-black/5">
      <input
        ref={box}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        placeholder="Search chats, emails and actions"
        className="w-full rounded-xl border border-stone-200 px-3 py-2 pr-16 text-sm focus:border-navy/40 focus:outline-none"
      />
      <div className="mt-3 max-h-[70vh] space-y-4 overflow-y-auto">
        {!ready && (
          <p className="text-xs text-stone-500">
            Type at least two letters: a name, a subject or words from a
            message.
          </p>
        )}
        {ready && busy && <p className="text-xs text-stone-500">Searching…</p>}
        {nothing && <p className="text-sm text-stone-500">Nothing found.</p>}

        {ready && chats.length > 0 && (
          <Group title="Chats">
            {chats.map((h) => (
              <Hit
                key={h.chat.id}
                onClick={() => onOpenChat(h.chat)}
                title={h.chat.title}
                meta={[h.chat.network, h.at ? ago(h.at, now) : ""]
                  .filter(Boolean)
                  .join(" · ")}
                line={h.line}
              />
            ))}
          </Group>
        )}

        {ready && mails.length > 0 && (
          <Group title="Emails">
            {mails.map((m) => (
              <Hit
                key={m.key}
                onClick={m.open ? () => onOpenEmail(m.open!) : undefined}
                href={m.open ? undefined : (m.url ?? gmail(m.title))}
                title={m.title}
                meta={[m.who, ago(m.at, now)].filter(Boolean).join(" · ")}
                line={m.line}
              />
            ))}
          </Group>
        )}

        {acts.length > 0 && (
          <Group title="Actions">
            {acts.map((a) => (
              <li key={a.id}>
                <Link
                  href="/tasks"
                  className="block rounded-lg px-2 py-1.5 hover:bg-stone-50"
                >
                  <span className="block truncate text-sm font-medium">
                    {a.title}
                  </span>
                  <span className="block text-[11px] text-stone-500">
                    {a.where} · due {ago(a.dueAt, now)}
                  </span>
                </Link>
              </li>
            ))}
          </Group>
        )}

        {ready && (
          <a
            href={gmail(term)}
            target="_blank"
            rel="noreferrer"
            className="block text-xs text-stone-500 hover:text-navy"
          >
            Search all of Gmail for “{term}” ↗
          </a>
        )}
      </div>
    </div>
  );
}

const gmail = (q: string) =>
  `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(q)}`;

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="px-2 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        {title}
      </h3>
      <ul className="mt-1 space-y-0.5">{children}</ul>
    </section>
  );
}

function Hit({
  title,
  meta,
  line,
  onClick,
  href,
}: {
  title: string;
  meta: string;
  line: string | null;
  onClick?: () => void;
  href?: string;
}) {
  const inner = (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium">{title}</span>
        {href && <span className="shrink-0 text-[11px] text-stone-400">↗</span>}
      </span>
      <span className="block truncate text-[11px] text-stone-500">{meta}</span>
      {line && (
        <span className="line-clamp-1 text-xs text-stone-500">{line}</span>
      )}
    </>
  );
  const cls = "block w-full rounded-lg px-2 py-1.5 text-left hover:bg-stone-50";
  return (
    <li>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className={cls}>
          {inner}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  );
}

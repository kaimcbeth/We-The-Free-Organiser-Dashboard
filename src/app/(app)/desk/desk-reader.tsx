"use client";

// My desk: read a whole email or chat without leaving the desk (Kai, 4 Dec
// 2026: "should be able to read email and messages in full inside it").
// Emails need desk script version 2026-12-04a (it sends whole messages);
// chats show what the Beeper helper has brought in (sorted chats only).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ago, chatHref } from "@/lib/beeper";
import type { DeskChat, DeskEmail } from "./desk";

type FullMessage = { from?: string; at?: string; body?: string };
type ChatMsg = {
  message_id: string;
  sender_name: string | null;
  is_mine: boolean;
  body: string | null;
  has_attachment: boolean;
  sent_at: string;
};

const when = new Intl.DateTimeFormat("en-AU", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function Frame({
  onClose,
  children,
}: {
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

// A letter pulled out of the tray.
export function EmailReader({
  email,
  now,
  onClose,
  onNotPressing,
}: {
  email: DeskEmail;
  now: number;
  onClose: () => void;
  onNotPressing?: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [messages, setMessages] = useState<FullMessage[] | null | "none">(null);

  useEffect(() => {
    supabase
      .from("desk_emails")
      .select("messages")
      .eq("msg_id", email.msg_id)
      .maybeSingle()
      .then(({ data, error }) => {
        // Before the column exists (or with an older script) there's none.
        const m = !error && Array.isArray(data?.messages) ? data.messages : [];
        setMessages(m.length ? (m as FullMessage[]) : "none");
      });
  }, [supabase, email.msg_id]);

  return (
    <Frame onClose={onClose}>
      <article className="desk-letter flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-md shadow-2xl">
        <header className="shrink-0 border-b border-stone-200 px-5 pb-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-snug">
                {email.subject || "(no subject)"}
              </h2>
              <p className="mt-0.5 text-sm text-stone-600">
                {email.from_name || email.from_email}
                {email.from_name && email.from_email && (
                  <span className="text-stone-400"> · {email.from_email}</span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 text-sm text-stone-500 hover:text-navy"
            >
              Close
            </button>
          </div>
          {email.flag === "pressing" && email.flag_reason && (
            <p className="mt-2 text-sm font-medium text-pink-ink">
              {email.flag_reason}
            </p>
          )}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {messages === null ? (
            <p className="text-sm text-stone-500">Opening…</p>
          ) : messages === "none" ? (
            <>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                {email.snippet}
              </p>
              <p className="mt-4 rounded bg-yellow/40 px-3 py-2 text-xs text-navy">
                This is the start of the email. To read whole emails here,
                update your desk script (Setup at the top of the desk).
              </p>
            </>
          ) : (
            <div className="space-y-6">
              {messages.map((m, i) => (
                <section key={i}>
                  {messages.length > 1 && (
                    <p className="mb-1 text-xs font-semibold text-stone-500">
                      {m.from}
                      {m.at && ` · ${when.format(new Date(m.at))}`}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {m.body?.trim() || "(no text)"}
                  </p>
                </section>
              ))}
            </div>
          )}
        </div>
        <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-stone-200 px-5 py-3 text-sm">
          <a
            href={email.url ?? "https://mail.google.com"}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-navy px-3 py-1.5 font-semibold text-white hover:bg-navy/90"
          >
            Reply in Gmail ↗
          </a>
          {onNotPressing && (
            <button
              type="button"
              onClick={onNotPressing}
              className="text-stone-500 hover:text-navy"
            >
              Not pressing
            </button>
          )}
          <span className="ml-auto text-xs text-stone-400">
            {ago(email.received_at, now)}
          </span>
        </footer>
      </article>
    </Frame>
  );
}

const KEPT = new Set(["organiser", "local", "team"]);

// The phone picked up off the desk.
export function ChatReader({
  chat,
  now,
  onClose,
  onNotPressing,
}: {
  chat: DeskChat;
  now: number;
  onClose: () => void;
  onNotPressing?: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // Suggested reply, shown as grey text in the empty box (Tab or Space puts
  // it in, Enter sends). Keyed by the message it answers.
  const [ghost, setGhost] = useState<{ after: string; text: string } | null>(
    null,
  );
  const bottom = useRef<HTMLDivElement>(null);
  const kept = !!chat.tag && KEPT.has(chat.tag);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("beeper_messages")
      .select("message_id, sender_name, is_mine, body, has_attachment, sent_at")
      .eq("chat_id", chat.id)
      .order("sent_at", { ascending: true });
    setMsgs((data ?? []) as ChatMsg[]);
  }, [supabase, chat.id]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const count = msgs?.length ?? 0;
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [count]);

  const last = msgs?.[msgs.length - 1];
  const lastId = last && !last.is_mine ? last.message_id : "";
  useEffect(() => {
    if (!kept || !lastId) return;
    let live = true;
    supabase.functions
      .invoke("desk-reply", { body: { chat: chat.id } })
      .then(({ data }) => {
        const reply = typeof data?.reply === "string" ? data.reply : "";
        if (live && reply) setGhost({ after: lastId, text: reply });
      });
    return () => {
      live = false;
    };
  }, [supabase, kept, chat.id, lastId]);
  const suggestion = ghost && ghost.after === lastId ? ghost.text : "";

  const group = new Set(msgs?.map((m) => m.sender_name)).size > 2;

  async function send() {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setNote("");
    const { error } = await supabase.rpc("beeper_send", {
      p_chat: chat.id,
      p_body: body,
    });
    setBusy(false);
    if (error) return setNote("Couldn't send that. Try again.");
    setText("");
    setGhost(null);
    setNote("Sending through your Mac…");
    load();
  }

  return (
    <Frame onClose={onClose}>
      <div className="flex h-full max-h-[52rem] w-full max-w-md flex-col rounded-[2.2rem] bg-stone-900 p-2.5 shadow-2xl">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.8rem] bg-white">
          <div className="mx-auto mt-2 h-4 w-20 shrink-0 rounded-full bg-stone-900" />
          <header className="flex shrink-0 items-center gap-2 border-b border-stone-100 px-4 py-2">
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-bold">{chat.title}</h2>
              <p className="truncate text-[11px] text-stone-500">
                {chat.network}
                {chat.at && ` · ${ago(chat.at, now)}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-sm text-stone-500 hover:text-navy"
            >
              Close
            </button>
          </header>
          {chat.reason && (
            <p className="shrink-0 bg-pink/10 px-4 py-1.5 text-xs font-medium text-pink-ink">
              {chat.reason}
            </p>
          )}
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto bg-stone-50 px-3 py-3">
            {msgs === null ? (
              <p className="text-sm text-stone-500">Opening…</p>
            ) : msgs.length === 0 ? (
              <div className="space-y-3 text-sm text-stone-600">
                {chat.preview && (
                  <p className="rounded-2xl rounded-bl-sm bg-white px-3 py-2 shadow-sm">
                    {chat.preview}
                  </p>
                )}
                <p className="text-xs text-stone-500">
                  {kept
                    ? "The rest of this chat comes through within a minute or two while Beeper is linked."
                    : "Only the latest message shows until you sort this chat. "}
                  {!kept && (
                    <Link href={chatHref(chat.id)} className="underline">
                      Sort it on the Chats page
                    </Link>
                  )}
                </p>
              </div>
            ) : (
              msgs.map((m) => (
                <div
                  key={m.message_id}
                  className={`flex ${m.is_mine ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm shadow-sm ${m.is_mine ? "rounded-br-sm bg-[#2f7cf6] text-white" : "rounded-bl-sm bg-white"}`}
                  >
                    {group && !m.is_mine && m.sender_name && (
                      <p className="text-[11px] font-semibold text-pink-ink">
                        {m.sender_name}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words">
                      {m.body || (m.has_attachment ? "📎 Attachment" : "")}
                    </p>
                    <p
                      className={`mt-0.5 text-right text-[10px] ${m.is_mine ? "text-white/70" : "text-stone-400"}`}
                    >
                      {when.format(new Date(m.sent_at))}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div ref={bottom} />
          </div>
          {kept ? (
            <div className="shrink-0 border-t border-stone-100 p-2">
              <div className="flex items-end gap-2">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      suggestion &&
                      !text &&
                      (e.key === "Tab" || e.key === " ")
                    ) {
                      e.preventDefault();
                      setText(suggestion);
                    } else if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={suggestion && !text ? 3 : 2}
                  placeholder={suggestion || "Reply"}
                  className="min-w-0 flex-1 resize-none rounded-2xl border border-stone-300 px-3 py-2 text-sm placeholder:text-stone-400"
                />
                <button
                  type="button"
                  disabled={busy || !text.trim()}
                  onClick={send}
                  className="rounded-full bg-[#2f7cf6] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                >
                  Send
                </button>
              </div>
              <p className="mt-1 flex justify-between px-1 text-[11px] text-stone-400">
                <span>
                  {note ||
                    (suggestion && !text
                      ? "Tab or Space to use the suggestion, Enter to send"
                      : "Enter to send, Shift + Enter for a new line")}
                </span>
                {onNotPressing && (
                  <button
                    type="button"
                    onClick={onNotPressing}
                    className="hover:text-navy"
                  >
                    Not pressing
                  </button>
                )}
              </p>
            </div>
          ) : (
            onNotPressing && (
              <button
                type="button"
                onClick={onNotPressing}
                className="shrink-0 border-t border-stone-100 py-2 text-xs text-stone-500 hover:text-navy"
              >
                Not pressing
              </button>
            )
          )}
          <div className="mx-auto mb-1.5 mt-1 h-1 w-24 shrink-0 rounded-full bg-stone-300" />
        </div>
      </div>
    </Frame>
  );
}

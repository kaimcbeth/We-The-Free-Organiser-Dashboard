"use client";

// My Desk: read a whole email or chat without leaving the desk (Kai, 4 Dec
// 2026: "should be able to read email and messages in full inside it").
// Emails need desk script version 2026-12-04a (it sends whole messages);
// chats show what the Beeper helper has brought in (sorted chats only).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { PERSONAL } from "@/lib/desk";
import { AddressInput } from "./address-input";
import { ago, chatText } from "@/lib/beeper";
import type { DeskChat, DeskEmail } from "./desk";
import { howWritten, learnVoice } from "@/lib/desk-learn";
import { VoiceRate } from "./voice-rate";
import type { Rating } from "@/lib/desk-learn";

type FullMessage = { from?: string; at?: string; body?: string; html?: string };
type ChatMsg = {
  message_id: string;
  sender_name: string | null;
  is_mine: boolean;
  body: string | null;
  has_attachment: boolean;
  sent_at: string;
  reply_to?: string | null;
  reactions?: { key: string; n: number }[] | null;
  attachments?: ChatAttachment[] | null;
};
type ChatAttachment = {
  type: string;
  name?: string | null;
  w?: number | null;
  h?: number | null;
  gif?: boolean;
  sticker?: boolean;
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
      className="fixed inset-0 z-[70] flex items-center justify-center bg-navy/40 p-3 backdrop-blur-sm sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

// An email, opened on the desk. Reply (Kai, 6 Dec 2026): say what you want
// in a few words ("tell Neil I'll forward his email to our EU RSL"), the
// desk writes the email (desk-reply), you check it, then Send or Save as a
// Gmail draft. It goes into desk_outbox and the desk script sends it from
// your Gmail within a minute (needs email_replies.sql + script 2026-12-07a).
export function EmailReader({
  email,
  now,
  onClose,
  onTidy,
  onNotPressing,
  tools,
}: {
  email: DeskEmail;
  now: number;
  onClose: () => void;
  onTidy: (mode: "read" | "archive") => void;
  onNotPressing?: () => void;
  // Star and Reply later (desk-marks.tsx).
  tools?: ReactNode;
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
      <article className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <header className="shrink-0 border-b border-stone-100 px-5 pb-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-snug tracking-tight">
                {email.subject || "(no subject)"}
              </h2>
              <p className="mt-0.5 text-sm text-stone-600">
                {email.from_name || email.from_email}
                {email.from_name && email.from_email && (
                  <span className="text-stone-400"> · {email.from_email}</span>
                )}
                <span className="text-stone-400">
                  {" "}
                  · {ago(email.received_at, now)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="shrink-0 rounded-md px-2 py-1 text-sm text-stone-500 hover:bg-stone-100 hover:text-navy"
            >
              Close
            </button>
          </div>
          {email.flag === "pressing" && email.flag_reason && (
            <p className="mt-2 rounded-lg bg-pink/10 px-3 py-1.5 text-sm font-medium text-pink-ink">
              {email.flag_reason}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
            {tools}
            <button
              type="button"
              onClick={() => onTidy("read")}
              className="rounded-full px-2.5 py-1 font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50 hover:text-navy"
            >
              Mark as read
            </button>
            {onNotPressing && (
              <button
                type="button"
                onClick={onNotPressing}
                className="rounded-full px-2.5 py-1 font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50 hover:text-navy"
              >
                Not pressing
              </button>
            )}
            <a
              href={email.url ?? "https://mail.google.com"}
              target="_blank"
              rel="noreferrer"
              className="ml-auto text-stone-400 hover:text-navy"
            >
              Open in Gmail ↗
            </a>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {messages === null ? (
            <p className="text-sm text-stone-500">Opening…</p>
          ) : messages === "none" ? (
            <>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                {email.snippet}
              </p>
              <p className="mt-4 rounded-lg bg-yellow/40 px-3 py-2 text-xs text-navy">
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
                  {m.html ? (
                    <EmailHtml html={m.html} />
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                      {m.body?.trim() ? (
                        <EmailText text={m.body} />
                      ) : (
                        "(no text)"
                      )}
                    </p>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
        <EmailReply email={email} />
      </article>
    </Frame>
  );
}

// An email's text with its links tidied (Kai, 7 Dec 2026: long raw links
// and image addresses made emails hard to read). [words](url) from the desk
// script shows the words as the link; Gmail's "words [url]" gets a small
// ↗ link; a [url] on its own (an image) is dropped; "* " lists get bullets.
const LINKS =
  /\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)|(^|[ \t]*)\[(https?:\/\/[^\]\s]+)\]|(https?:\/\/[^\s<>"\]]+)/gm;

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "link";
  }
}

// The email as Gmail shows it, in a locked-down frame: no scripts, no forms,
// nothing it can reach on the Hub; images and styles load, links open in a
// new tab.
function emailDoc(html: string) {
  const clean = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<(iframe|object|embed|form|meta|base)\b[^>]*>/gi, "")
    .replace(/<\/(iframe|object|embed|form)>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src * data: blob:; style-src * 'unsafe-inline'; font-src * data:">
<base target="_blank">
<style>body{margin:0;padding:8px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1c1917;word-wrap:break-word}img{max-width:100%;height:auto}table{max-width:100%}</style>
</head><body>${clean}</body></html>`;
}

function EmailHtml({ html }: { html: string }) {
  return (
    <iframe
      title="Email"
      srcDoc={emailDoc(html)}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      className="h-[65vh] w-full rounded-lg border border-stone-200 bg-white"
    />
  );
}

function EmailText({ text }: { text: string }) {
  const clean = text
    .trim()
    .replace(/^[ \t]*[*\-][ \t]+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n");
  const out: ReactNode[] = [];
  let at = 0;
  let k = 0;
  const link =
    "text-pink underline decoration-pink/40 underline-offset-2 hover:decoration-pink";
  for (const m of clean.matchAll(LINKS)) {
    const i = m.index ?? 0;
    const before = clean.slice(at, i);
    at = i + m[0].length;
    if (m[2]) {
      out.push(before);
      out.push(
        <a
          key={k++}
          href={m[2]}
          target="_blank"
          rel="noreferrer"
          className={link}
        >
          {m[1]}
        </a>,
      );
    } else if (m[4]) {
      // At the start of a line = an image's address: leave it out.
      const lineStart = i === 0 || clean[i - 1] === "\n";
      out.push(before);
      if (!lineStart)
        out.push(
          " ",
          <a
            key={k++}
            href={m[4]}
            target="_blank"
            rel="noreferrer"
            title={m[4]}
            className={"text-xs " + link}
          >
            {hostOf(m[4])} ↗
          </a>,
        );
    } else if (m[5]) {
      const url = m[5].replace(/[.,;:!?]+$/, "");
      at = i + url.length;
      out.push(before);
      out.push(
        <a
          key={k++}
          href={url}
          target="_blank"
          rel="noreferrer"
          title={url}
          className={link}
        >
          {url.length > 60 ? `${hostOf(url)} ↗` : url}
        </a>,
      );
    }
  }
  out.push(clean.slice(at));
  // Lines left empty by dropped images.
  const joined = out.map((n, j) =>
    typeof n === "string"
      ? (j === 0 ? n.trimStart() : n).replace(/\n{3,}/g, "\n\n")
      : n,
  );
  return <>{joined}</>;
}

type SendMode = "send" | "draft" | "forward" | "forward_draft";
type Sent = { id: number; mode: SendMode; started: number; to?: string };

// Plain paper aeroplane (Kai, 7 Dec 2026: "a little aeroplane for that direct
// sending button").
// Photos in chat replies (0308; Kai, 9 Dec 2026: "Want to be able to attach
// images to the chats"). Shrunk to at most 1600 px as JPEG before they go in
// the queue; the computer's helper uploads them to Beeper.
export type ChatPhoto = {
  data: string;
  url: string;
  name: string;
  w: number;
  h: number;
};
export const MAX_CHAT_PHOTOS = 4;

export async function shrinkChatPhoto(file: File): Promise<ChatPhoto | null> {
  if (!file.type.startsWith("image/")) return null;
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = src;
    });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const url = c.toDataURL("image/jpeg", 0.85);
    const name =
      (file.name || "photo").replace(/\.[a-z0-9]+$/i, "").slice(0, 80) + ".jpg";
    return { data: url.split(",")[1] ?? "", url, name, w, h };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function imagesFrom(list: FileList | DataTransferItemList | null) {
  const out: File[] = [];
  if (!list) return out;
  for (const it of Array.from(list as ArrayLike<File | DataTransferItem>)) {
    const f =
      it instanceof File ? it : it.kind === "file" ? it.getAsFile() : null;
    if (f && f.type.startsWith("image/")) out.push(f);
  }
  return out;
}

function ClipIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l9.2-9.2a3.7 3.7 0 015.2 5.2l-9.2 9.2a1.8 1.8 0 01-2.6-2.6l8.5-8.5" />
    </svg>
  );
}

function PlaneIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5" fill="none">
      <path
        d="M21 3 3 10.5l7 2.5 2.5 7L21 3Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="m10 13 4.5-4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function EmailReply({ email }: { email: DeskEmail }) {
  const supabase = useMemo(() => createClient(), []);
  const first = (email.from_name || "").split(/\s+/)[0] || "them";
  const [ask, setAsk] = useState("");
  const [draft, setDraft] = useState("");
  // Reply or Forward (Kai, 7 Dec 2026: "CC and forward in mydesk"), with
  // optional CC on either.
  const [forward, setForward] = useState(false);
  const [to, setTo] = useState("");
  const [cc, setCc] = useState("");
  const [showCc, setShowCc] = useState(false);
  // Suggested reply as grey text in the empty box, like chats (Kai, 7 Dec
  // 2026). Tab or Space puts it in.
  const [suggestion, setSuggestion] = useState("");
  // The box holds the suggestion (Tab/Space): the pink button then opens it
  // for AI changes instead of treating it as a note (Kai, 7 Dec 2026: "use
  // the autoreply as a base but have ai writing modification").
  const [based, setBased] = useState(false);
  // The last thing the AI wrote (Write it / Modify), to tell what Kai sent
  // as is from what he wrote or changed (My Voice learning).
  const [written, setWritten] = useState("");
  const changeBox = useRef<HTMLInputElement>(null);
  function startChanging(text: string) {
    setDraft(text);
    setAsk("");
    setBased(false);
    setTimeout(() => changeBox.current?.focus(), 50);
  }
  const [change, setChange] = useState("");
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [state, setState] = useState<{
    done: boolean;
    error: string | null;
    taken: boolean;
  } | null>(null);
  const [nowMs, setNowMs] = useState(0);

  async function write(how: "new" | "change") {
    const instruction = (how === "new" ? ask : change).trim();
    if (!instruction) return;
    setBusy(true);
    setError("");
    const { data, error } = await supabase.functions.invoke("desk-reply", {
      body: {
        email: {
          msg: email.msg_id,
          instruction,
          ...(how === "change" ? { draft } : {}),
          ...(forward && to.trim() ? { forward: to.trim() } : {}),
        },
      },
    });
    setBusy(false);
    const reply = typeof data?.reply === "string" ? data.reply : "";
    if (error || !reply)
      return setError("Couldn't write that just now. Try again.");
    setDraft(reply);
    setWritten(reply);
    setChange("");
  }

  useEffect(() => {
    let live = true;
    supabase.functions
      .invoke("desk-reply", {
        body: { email: { msg: email.msg_id, suggest: true } },
      })
      .then(({ data }) => {
        const reply = typeof data?.reply === "string" ? data.reply : "";
        if (live) setSuggestion(reply);
      });
    return () => {
      live = false;
    };
  }, [supabase, email.msg_id]);

  async function queue(how: "send" | "draft", body = draft) {
    const mode: SendMode = forward
      ? how === "send"
        ? "forward"
        : "forward_draft"
      : how;
    if (!forward && !body.trim()) return;
    if (forward && !to.trim())
      return setError("Who should it go to? Add their email address.");
    setBusy(true);
    setError("");
    const { data, error } = await supabase.rpc("desk_queue_email", {
      p_msg: email.msg_id,
      p_body: body,
      p_mode: mode,
      p_all: all && !forward,
      p_cc: showCc ? cc : "",
      p_to: forward ? to : "",
    });
    setBusy(false);
    if (error)
      return setError(
        /function|schema cache/i.test(error.message)
          ? "Sending from the desk isn't switched on yet. Try again in a minute."
          : error.message.replace(/^.*?: /, "") ||
              "Couldn't send that. Try again.",
      );
    if (mode === "send")
      learnVoice(supabase, {
        kind: "email",
        chat: email.subject,
        prompt: email.snippet ?? "",
        body,
        how: howWritten(body, [suggestion, written], draft ? true : based),
      });
    setSent({ id: data as number, mode, started: Date.now(), to: to.trim() });
    setState(null);
  }

  // Follow it until the desk script has sent it.
  const sentId = sent?.id;
  useEffect(() => {
    if (!sentId) return;
    let live = true;
    const check = () =>
      supabase
        .from("desk_outbox")
        .select("done_at, error, taken_at")
        .eq("id", sentId)
        .maybeSingle()
        .then(({ data }) => {
          if (!live) return;
          setNowMs(Date.now());
          if (data)
            setState({
              done: !!data.done_at,
              error: data.error,
              taken: !!data.taken_at,
            });
        });
    check();
    const t = setInterval(check, 4000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [supabase, sentId]);

  async function cancel() {
    if (!sent) return;
    const { data } = await supabase.rpc("desk_cancel_reply", {
      p_id: sent.id,
    });
    if (data) {
      setSent(null);
      setState(null);
    } else setError("Too late: it's already on its way.");
  }

  async function copy() {
    await navigator.clipboard.writeText(draft);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (sent) {
    const slow = !state?.done && nowMs - sent.started > 3 * 60_000;
    return (
      <footer className="shrink-0 border-t border-stone-100 bg-stone-50 px-5 py-3 text-sm">
        {state?.error ? (
          <p className="text-red-700">
            Gmail couldn&apos;t send it: {state.error}{" "}
            <button
              type="button"
              onClick={() => {
                setSent(null);
                setState(null);
              }}
              className="underline"
            >
              Back to the email
            </button>
          </p>
        ) : state?.done ? (
          <p className="font-medium text-green-700">
            {sent.mode === "draft" || sent.mode === "forward_draft"
              ? "Saved in your Gmail drafts."
              : sent.mode === "forward"
                ? `Forwarded to ${sent.to}.`
                : `Sent to ${first}.`}
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-stone-600">
            <span className="h-2 w-2 animate-pulse rounded-full bg-pink" />
            {sent.mode === "draft" || sent.mode === "forward_draft"
              ? "Saving it in your Gmail drafts (within 3 minutes)…"
              : "Sending from your Gmail (within 3 minutes)…"}
            {!state?.taken && (
              <button
                type="button"
                onClick={cancel}
                className="text-stone-400 underline hover:text-navy"
              >
                Cancel
              </button>
            )}
          </p>
        )}
        {slow && (
          <p className="mt-1 text-xs text-amber-700">
            Still waiting. Your Gmail connection may be off: click Setup at the
            top of the desk to see what to fix.
          </p>
        )}
        {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      </footer>
    );
  }

  const addressBox =
    "min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-sm placeholder:text-stone-400 focus:border-navy/40 focus:outline-none";
  const ghost = !forward && !ask && suggestion;
  const rating = (text: string) => ({
    kind: "email" as const,
    chat: email.subject,
    prompt: email.snippet ?? "",
    suggestion: text,
  });

  return (
    <footer className="shrink-0 space-y-2 border-t border-stone-100 bg-stone-50 px-5 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <span className="flex rounded-lg bg-stone-200/60 p-0.5">
          {[false, true].map((f) => (
            <button
              key={String(f)}
              type="button"
              onClick={() => {
                setForward(f);
                setError("");
              }}
              className={
                "rounded-md px-2.5 py-1 font-medium " +
                (forward === f
                  ? "bg-white text-navy shadow-sm"
                  : "text-stone-500 hover:text-navy")
              }
            >
              {f ? "Forward" : "Reply"}
            </button>
          ))}
        </span>
        {!showCc && (
          <button
            type="button"
            onClick={() => setShowCc(true)}
            className="text-stone-400 hover:text-navy"
          >
            + CC
          </button>
        )}
      </div>
      {forward && (
        <label className="flex items-center gap-2 text-xs text-stone-500">
          <span className="w-6">To</span>
          <AddressInput
            value={to}
            onChange={setTo}
            placeholder="Name or email"
            className={addressBox}
          />
        </label>
      )}
      {showCc && (
        <label className="flex items-center gap-2 text-xs text-stone-500">
          <span className="w-6">CC</span>
          <AddressInput
            multi
            value={cc}
            onChange={setCc}
            placeholder="Name or email, separated by commas"
            className={addressBox}
          />
          <button
            type="button"
            onClick={() => {
              setShowCc(false);
              setCc("");
            }}
            aria-label="Remove CC"
            className="px-1 text-stone-400 hover:text-navy"
          >
            ×
          </button>
        </label>
      )}
      {!draft ? (
        <>
          <div className="rounded-xl border border-stone-200 bg-white focus-within:border-navy/40">
            <textarea
              value={ask}
              onChange={(e) => {
                setAsk(e.target.value);
                if (!e.target.value) setBased(false);
              }}
              onKeyDown={(e) => {
                if (ghost && (e.key === "Tab" || e.key === " ")) {
                  e.preventDefault();
                  setAsk(suggestion);
                  setBased(true);
                } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  // Cmd/Ctrl+Enter sends what's typed (Kai, 9 Dec 2026);
                  // add Shift to have it written instead.
                  e.preventDefault();
                  if (busy) return;
                  if (e.shiftKey) write("new");
                  else if (forward ? to.trim() : ask.trim()) queue("send", ask);
                }
              }}
              rows={ghost ? ghostRows(suggestion, 6, 14) : 3}
              placeholder={
                ghost
                  ? suggestion
                  : forward
                    ? "Add a note, or tell me what to say and I'll write it"
                    : `Type your reply, or tell me what to say to ${first} and I'll write it`
              }
              className="block w-full resize-y rounded-t-xl bg-transparent px-3 pt-2 pb-1 text-sm leading-relaxed [overflow-wrap:anywhere] placeholder:text-stone-400 focus:outline-none"
            />
            <div className="flex items-center gap-2 px-2 pb-2">
              <p className="min-w-0 flex-1 truncate pl-1 text-[11px] text-stone-400">
                {ghost
                  ? "Tab or Space uses the suggestion"
                  : based
                    ? "Change it to ask the AI for changes"
                    : "Write it turns your note into an email"}
              </p>
              {ghost && <VoiceRate rating={rating(suggestion)} />}
              <button
                type="button"
                disabled={busy || (!ask.trim() && !ghost)}
                onClick={() =>
                  ghost
                    ? startChanging(suggestion)
                    : based
                      ? startChanging(ask)
                      : write("new")
                }
                title={
                  ghost || based
                    ? "Keep this reply and tell the AI what to change"
                    : "Write it with AI from what you typed"
                }
                className="h-9 rounded-full border border-pink/40 px-4 text-sm font-semibold text-pink hover:bg-pink/5 disabled:opacity-40"
              >
                {busy ? "Writing…" : ghost || based ? "Change it" : "Write it"}
              </button>
              <button
                type="button"
                disabled={busy || (forward ? !to.trim() : !ask.trim())}
                onClick={() => queue("send", ask)}
                title={
                  forward ? "Forward it now" : "Send exactly what's in the box"
                }
                aria-label={forward ? "Forward it now" : "Send as is"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-white hover:bg-navy/90 disabled:opacity-30"
              >
                <PlaneIcon />
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={8}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !busy) {
                e.preventDefault();
                if (draft.trim()) queue("send");
              }
            }}
            aria-label="Your reply"
            className="block max-h-[40vh] w-full resize-y rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm leading-relaxed focus:border-navy/40 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              value={change}
              onChange={(e) => setChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  write("change");
                }
              }}
              ref={changeBox}
              placeholder="Tell the AI what to change: e.g. add a bit more about the venue, shorter, warmer"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-sm placeholder:text-stone-400 focus:border-navy/40 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || !change.trim()}
              onClick={() => write("change")}
              className="rounded-xl px-3 py-1.5 text-sm font-medium text-navy ring-1 ring-stone-200 hover:bg-white disabled:opacity-40"
            >
              {busy ? "Writing…" : "Modify"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              disabled={busy || !draft.trim()}
              onClick={() => queue("send")}
              className="rounded-xl bg-pink px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {forward ? "Forward" : "Send"}
            </button>
            <button
              type="button"
              disabled={busy || !draft.trim()}
              onClick={() => queue("draft")}
              className="rounded-xl px-3 py-2 text-sm font-medium text-navy ring-1 ring-stone-200 hover:bg-white disabled:opacity-40"
            >
              Save as Gmail draft
            </button>
            <label
              className={
                "flex items-center gap-1.5 text-xs text-stone-600" +
                (forward ? " hidden" : "")
              }
            >
              <input
                type="checkbox"
                checked={all}
                onChange={(e) => setAll(e.target.checked)}
              />
              Reply all
            </label>
            <span className="ml-auto flex items-center gap-3 text-xs text-stone-400">
              {written && <VoiceRate rating={rating(written)} />}
              <button type="button" onClick={copy} className="hover:text-navy">
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft("");
                  setChange("");
                  setWritten("");
                }}
                className="hover:text-navy"
              >
                Start over
              </button>
            </span>
          </div>
        </>
      )}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </footer>
  );
}

// The chat reply box, the same way email works (Kai, 7 Dec 2026): grey
// suggestion (Tab or Space puts it in), the paper aeroplane sends what's in
// the box as is, Write it / Change it hands it to the AI, then Modify.
function ChatComposer({
  text,
  setText,
  suggestion,
  lastId,
  noSuggest,
  busy,
  note,
  rating,
  onSuggestionUsed,
  onWrite,
  draft,
  setDraft,
  written,
  onSend,
  onStartOver,
  onNotPressing,
  members,
  onTag,
  photos,
  onAddPhotos,
  onRemovePhoto,
}: {
  photos: ChatPhoto[];
  onAddPhotos: (files: File[]) => void;
  onRemovePhoto: (i: number) => void;
  members: Member[];
  onTag: (m: Member) => void;
  text: string;
  setText: (t: string) => void;
  suggestion: string;
  lastId: string;
  noSuggest: string;
  busy: boolean;
  note: string;
  rating: Rating;
  onSuggestionUsed: () => void;
  onWrite: (instruction: string, current?: string) => Promise<boolean>;
  draft: string | null;
  setDraft: (t: string) => void;
  written: string;
  onSend: () => void;
  onStartOver: () => void;
  onNotPressing?: () => void;
}) {
  const [based, setBased] = useState(false);
  const [change, setChange] = useState("");
  const changeBox = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const filePick = useRef<HTMLInputElement>(null);
  // @-tag picker: the word being typed after "@", where it starts, and the
  // highlighted match.
  const [tagAt, setTagAt] = useState<{ start: number; q: string } | null>(null);
  const [tagPick, setTagPick] = useState(0);
  const matches = tagAt
    ? members
        .filter(
          (m) =>
            m.name
              .toLowerCase()
              .split(/\s+/)
              .some((w) => w.startsWith(tagAt.q.toLowerCase())) ||
            m.name.toLowerCase().startsWith(tagAt.q.toLowerCase()),
        )
        .slice(0, 6)
    : [];
  function findTag(value: string, caret: number) {
    if (!members.length) return setTagAt(null);
    const m = /(^|\s)@([^\s@]{0,30})$/.exec(value.slice(0, caret));
    setTagAt(m ? { start: caret - m[2].length - 1, q: m[2] } : null);
    setTagPick(0);
  }
  function putTag(m: Member) {
    if (!tagAt) return;
    const end = tagAt.start + 1 + tagAt.q.length;
    const insert = `@${m.name} `;
    const next = text.slice(0, tagAt.start) + insert + text.slice(end);
    setText(next);
    onTag(m);
    setTagAt(null);
    const at = tagAt.start + insert.length;
    setTimeout(() => {
      box.current?.focus();
      box.current?.setSelectionRange(at, at);
    }, 0);
  }
  const ghost = !text && !photos.length && suggestion;
  function startChanging(t: string) {
    setDraft(t);
    setText("");
    setBased(false);
    setTimeout(() => changeBox.current?.focus(), 50);
  }
  const hint = ghost
    ? "Tab or Space uses the suggestion, Ctrl+Enter or ⌘+Enter sends"
    : based
      ? "Change it to ask the AI for changes"
      : noSuggest && noSuggest === lastId && !text
        ? "No suggested reply right now"
        : "Ctrl+Enter or ⌘+Enter sends, Write it turns your note into a message";
  return (
    <div className="shrink-0 space-y-2 border-t border-stone-100 p-2">
      {draft === null ? (
        <div className="relative rounded-xl border border-stone-200 bg-white focus-within:border-navy/40">
          {matches.length > 0 && (
            <ul className="absolute inset-x-2 bottom-full z-10 mb-1 overflow-hidden rounded-xl bg-white py-1 text-sm shadow-lg ring-1 ring-black/10">
              {matches.map((m, i) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      putTag(m);
                    }}
                    className={`block w-full px-3 py-1.5 text-left ${i === tagPick ? "bg-navy/5 font-medium text-navy" : "text-stone-700"}`}
                  >
                    {m.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {photos.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3 pt-2">
              {photos.map((p, i) => (
                <div key={p.url.slice(-40) + i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.url}
                    alt=""
                    className="h-16 w-16 rounded-lg object-cover ring-1 ring-stone-200"
                  />
                  <button
                    type="button"
                    onClick={() => onRemovePhoto(i)}
                    aria-label="Remove this photo"
                    className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-navy text-xs text-white"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          <textarea
            ref={box}
            onPaste={(e) => {
              const files = imagesFrom(e.clipboardData.files);
              if (files.length) {
                e.preventDefault();
                onAddPhotos(files);
              }
            }}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value) setBased(false);
              findTag(e.target.value, e.target.selectionStart);
            }}
            onClick={(e) =>
              findTag(e.currentTarget.value, e.currentTarget.selectionStart)
            }
            onBlur={() => setTagAt(null)}
            onKeyDown={(e) => {
              if (matches.length) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const d = e.key === "ArrowDown" ? 1 : -1;
                  setTagPick((tagPick + d + matches.length) % matches.length);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  putTag(matches[tagPick] ?? matches[0]);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setTagAt(null);
                  return;
                }
              }
              if (ghost && (e.key === "Tab" || e.key === " ")) {
                e.preventDefault();
                setText(suggestion);
                setBased(true);
                onSuggestionUsed();
              } else if (
                e.key === "Enter" &&
                (e.metaKey || e.ctrlKey) &&
                e.shiftKey
              ) {
                e.preventDefault();
                onWrite(text);
              } else if (
                // Only Cmd/Ctrl+Enter sends; plain Enter is a new line
                // (Kai, 9 Dec 2026).
                e.key === "Enter" &&
                (e.metaKey || e.ctrlKey)
              ) {
                e.preventDefault();
                onSend();
              }
            }}
            rows={ghost ? ghostRows(suggestion, 3, 10) : 2}
            placeholder={
              ghost ||
              (photos.length
                ? "Add a message with the photo (optional)"
                : "Type your reply, or tell me what to say and I'll write it")
            }
            className="block w-full resize-none rounded-t-xl bg-transparent px-3 pt-2 pb-1 text-sm [overflow-wrap:anywhere] placeholder:text-stone-400 focus:outline-none"
          />
          <div className="flex items-center gap-2 px-2 pb-2">
            <p className="flex min-w-0 flex-1 items-center gap-2 truncate pl-1 text-[11px] text-stone-400">
              <span className="truncate">{note || hint}</span>
              {ghost && !note && <VoiceRate rating={rating} />}
            </p>
            <input
              ref={filePick}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                onAddPhotos(imagesFrom(e.target.files));
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={busy || photos.length >= MAX_CHAT_PHOTOS}
              onClick={() => filePick.current?.click()}
              title="Add a photo (or paste one, or drag it in)"
              aria-label="Add a photo"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-navy disabled:opacity-30"
            >
              <ClipIcon />
            </button>
            <button
              type="button"
              disabled={busy || (!text.trim() && !ghost)}
              onClick={() =>
                ghost
                  ? startChanging(suggestion)
                  : based
                    ? startChanging(text)
                    : onWrite(text)
              }
              title={
                ghost || based
                  ? "Keep this reply and tell the AI what to change"
                  : "Write it with AI from what you typed"
              }
              className="h-9 rounded-full border border-pink/40 px-4 text-sm font-semibold text-pink hover:bg-pink/5 disabled:opacity-40"
            >
              {busy ? "Writing…" : ghost || based ? "Change it" : "Write it"}
            </button>
            <button
              type="button"
              disabled={busy || (!text.trim() && !photos.length)}
              onClick={onSend}
              title="Send exactly what's in the box"
              aria-label="Send as is"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-white hover:bg-navy/90 disabled:opacity-30"
            >
              <PlaneIcon />
            </button>
          </div>
        </div>
      ) : (
        <>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            aria-label="Your reply"
            className="block max-h-[30vh] w-full resize-y rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm focus:border-navy/40 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              value={change}
              onChange={(e) => setChange(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (await onWrite(change, draft)) setChange("");
                }
              }}
              ref={changeBox}
              placeholder="Tell the AI what to change: e.g. shorter, warmer, mention the time"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-sm placeholder:text-stone-400 focus:border-navy/40 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy || !change.trim()}
              onClick={async () => {
                if (await onWrite(change, draft)) setChange("");
              }}
              className="rounded-xl px-3 py-1.5 text-sm font-medium text-navy ring-1 ring-stone-200 hover:bg-white disabled:opacity-40"
            >
              {busy ? "Writing…" : "Modify"}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busy || !draft.trim()}
              onClick={onSend}
              className="rounded-xl bg-pink px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              Send
            </button>
            {photos.length > 0 && (
              <span className="text-[11px] text-stone-500">
                + {photos.length} photo{photos.length > 1 ? "s" : ""}
              </span>
            )}
            {note && <span className="text-[11px] text-stone-400">{note}</span>}
            <span className="ml-auto flex items-center gap-3 text-xs text-stone-400">
              {written && (
                <VoiceRate rating={{ ...rating, suggestion: written }} />
              )}
              <button
                type="button"
                onClick={() => {
                  setChange("");
                  onStartOver();
                }}
                className="hover:text-navy"
              >
                Start over
              </button>
            </span>
          </div>
        </>
      )}
      {onNotPressing && (
        <p className="px-1 text-right text-[11px] text-stone-400">
          <button
            type="button"
            onClick={onNotPressing}
            className="hover:text-navy"
          >
            Not pressing
          </button>
        </p>
      )}
    </div>
  );
}

const KEPT = new Set(["organiser", "local", "team", "misc"]);

type Member = { id: string; name: string };

// The personal desk (0309) has two: Personal (kept as 'local') and Not
// personal ('other').
const TAG_NAMES: Record<string, string> = PERSONAL
  ? { local: "Personal", other: "Not personal" }
  : {
      organiser: "Regional organiser",
      local: "Local community",
      team: "WTF team",
      misc: "Other",
      other: "Not relevant",
    };

// The chat's category as a quiet drop-down: click it to sort the chat again
// (Kai, 7 Dec 2026: "marked this chat as the wrong category").
export function ChatTagPicker({
  chat,
  teams,
  onSorted,
  className = "",
  short = false,
}: {
  short?: boolean;
  chat: { id: string; tag: string | null; team?: string | null };
  teams: { id: string; name: string }[];
  onSorted?: (tag: string, team: string | null) => void;
  className?: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [value, setValue] = useState(
    chat.tag === "organiser"
      ? `organiser:${chat.team ?? ""}`
      : (chat.tag ?? ""),
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label =
    value === ""
      ? "To sort"
      : value.startsWith("organiser:")
        ? [
            "Regional organiser",
            !short &&
              teams.find((t) => t.id === value.slice(10))?.name.split(",")[0],
          ]
            .filter(Boolean)
            .join(" · ")
        : TAG_NAMES[value];

  async function pick(v: string) {
    const [tag, team] = v.startsWith("organiser:")
      ? ["organiser", v.slice(10) || null]
      : [v, null];
    const before = value;
    setValue(v);
    setBusy(true);
    setFailed(false);
    const { error } = await supabase.rpc("beeper_tag_chat", {
      p_chat: chat.id,
      p_tag: tag,
      p_team: team,
    });
    setBusy(false);
    if (error) {
      setValue(before);
      setFailed(true);
      return;
    }
    onSorted?.(tag, team);
  }

  return (
    <label
      className={`relative inline-flex cursor-pointer items-center gap-0.5 text-stone-500 hover:text-navy ${className}`}
      title="Change this chat's category"
      onClick={(e) => e.stopPropagation()}
    >
      <span className={busy ? "opacity-50" : ""}>
        {failed ? "Couldn't change it" : label}
      </span>
      <span aria-hidden className="text-[9px]">
        ▾
      </span>
      <select
        aria-label="Chat category"
        value={value}
        disabled={busy}
        onChange={(e) => pick(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {value === "" && (
          <option value="" disabled>
            To sort
          </option>
        )}
        {PERSONAL ? (
          <>
            <option value="local">Personal</option>
            <option value="other">Not personal</option>
          </>
        ) : (
          <>
            <optgroup label="Regional organiser">
              <option value="organiser:">
                Regional organiser (community not set)
              </option>
              {teams.map((t) => (
                <option key={t.id} value={`organiser:${t.id}`}>
                  Regional organiser · {t.name}
                </option>
              ))}
            </optgroup>
            <option value="local">Local community</option>
            <option value="team">WTF team</option>
            <option value="misc">Other</option>
            <option value="other">Not relevant</option>
          </>
        )}
      </select>
    </label>
  );
}

// Same choices as the Chats page (Kai, 13 Nov 2026).
function SortChat({
  teams,
  onSort,
  note,
}: {
  teams: { id: string; name: string }[];
  onSort: (tag: string, team?: string | null) => void;
  note: string;
}) {
  const [picking, setPicking] = useState(false);
  const btn =
    "shrink-0 whitespace-nowrap rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-medium text-navy hover:border-navy";
  // One line, always (Kai, 8 Dec 2026: "Liked when this was all on the same
  // line"): no wrapping; scrolls sideways if the reader is very narrow.
  return (
    <div className="shrink-0 space-y-1.5 border-b border-stone-100 bg-amber-50/60 px-4 py-2">
      <div className="flex flex-nowrap items-center gap-1 overflow-x-auto">
        {PERSONAL && (
          <span className="mr-0.5 shrink-0 whitespace-nowrap text-xs font-medium text-stone-600">
            Is this chat personal?
          </span>
        )}
        {PERSONAL ? (
          <>
            <button
              type="button"
              onClick={() => onSort("local")}
              className={btn}
            >
              Personal
            </button>
            <button
              type="button"
              onClick={() => onSort("other")}
              className="shrink-0 whitespace-nowrap px-1.5 py-1 text-xs text-stone-500 hover:text-navy"
            >
              Not personal
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() =>
                teams.length ? setPicking(!picking) : onSort("organiser")
              }
              className={
                picking ? `${btn} border-navy bg-navy text-white` : btn
              }
            >
              Regional organiser
            </button>
            <button
              type="button"
              onClick={() => onSort("local")}
              className={btn}
            >
              Local community
            </button>
            <button
              type="button"
              onClick={() => onSort("team")}
              className={btn}
            >
              WTF team
            </button>
            <button
              type="button"
              onClick={() => onSort("misc")}
              className={btn}
            >
              Other
            </button>
            <button
              type="button"
              onClick={() => onSort("other")}
              className="shrink-0 whitespace-nowrap px-1 py-0.5 text-[11px] text-stone-500 hover:text-navy"
            >
              Not relevant
            </button>
          </>
        )}
      </div>
      {picking && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            defaultValue=""
            onChange={(e) => onSort("organiser", e.target.value || null)}
            className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
          >
            <option value="" disabled>
              Which community?
            </option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onSort("organiser", null)}
            className="text-xs text-stone-500 underline hover:text-navy"
          >
            Not sure
          </button>
        </div>
      )}
      {note && (
        <p
          className={`text-xs ${note.startsWith("Couldn't") ? "text-red-700" : "text-stone-500"}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}

// The computer's chat helper checks in every 30–60 s; quiet for 5 minutes
// means replies are stuck in beeper_outbox until it's back.
// A reply on its way out through the computer (or one that failed).
type Outgoing = {
  id: string;
  body: string;
  image_name?: string | null;
  // The photo itself, for ones sent from this window (data URL).
  url?: string;
  created_at: string;
  status: string;
  error?: string | null;
};

export function helperOff(seenAt: string | null | undefined, now: number) {
  return !seenAt || now - Date.parse(seenAt) > 5 * 60_000;
}

// A chat, opened on the desk.
export function ChatReader({
  chat,
  now,
  teams = [],
  onClose,
  onSorted,
  onSent,
  onRead,
  onNotPressing,
  tools,
  helperSeenAt,
}: {
  tools?: ReactNode;
  // When the computer's chat helper last checked in (beeper_links).
  helperSeenAt?: string | null;
  onRead?: () => void;
  onSent?: () => void;
  chat: DeskChat;
  now: number;
  teams?: { id: string; name: string }[];
  onClose: () => void;
  // Sorted right here (Kai, 7 Dec 2026); "other" = Not relevant.
  onSorted?: (tag: string) => void;
  onNotPressing?: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [summarySlot, setSummarySlot] = useState<HTMLDivElement | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const [waiting, setWaiting] = useState<Outgoing[]>([]);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<ChatPhoto[]>([]);
  const [dragging, setDragging] = useState(false);
  // Photos sent from this window, by outbox id, so the queued bubble shows
  // the picture until Beeper has it.
  const sentPhotos = useRef(new Map<string, string>());
  const tmpN = useRef(0);
  async function addPhotos(files: File[]) {
    if (!files.length) return;
    const room = MAX_CHAT_PHOTOS - photos.length;
    if (room <= 0) return setNote(`Up to ${MAX_CHAT_PHOTOS} photos at a time.`);
    const made = (
      await Promise.all(files.slice(0, room).map(shrinkChatPhoto))
    ).filter((p): p is ChatPhoto => !!p);
    if (!made.length) return setNote("Couldn't open that photo.");
    setPhotos((ps) => [...ps, ...made].slice(0, MAX_CHAT_PHOTOS));
    if (files.length > room)
      setNote(`Up to ${MAX_CHAT_PHOTOS} photos at a time.`);
  }
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // Suggested reply, shown as grey text in the empty box (Tab or Space puts
  // it in, Enter sends). Keyed by the message it answers.
  const [ghost, setGhost] = useState<{ after: string; text: string } | null>(
    null,
  );
  // Tab/Space put the suggestion in (for My Voice learning: edited vs typed).
  const [fromSuggestion, setFromSuggestion] = useState(false);
  // The suggestion service failed for this message (e.g. out of AI credit).
  const [noSuggest, setNoSuggest] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const [tag, setTag] = useState(chat.tag);
  const kept = !!tag && KEPT.has(tag);
  // Not sorted yet: read it (and reply) first (Kai, 7 Dec 2026: "read
  // messages before I categorise"). Opening it asks the computer for the
  // messages; they're kept for a day unless the chat gets sorted.
  const peeking = !tag;
  const readable = kept || peeking;
  // Opening a chat asks the computer for it first, ahead of everything else
  // (Kai, 8 Dec 2026: "Loading is soooo slow").
  useEffect(() => {
    (async () => {
      if (peeking) await supabase.rpc("beeper_peek", { p_chat: chat.id });
      await supabase.rpc("beeper_open", { p_chat: chat.id });
    })();
  }, [supabase, peeking, chat.id]);

  const load = useCallback(async () => {
    const query = (cols: string) =>
      supabase
        .from("beeper_messages")
        .select(cols)
        .eq("chat_id", chat.id)
        .order("sent_at", { ascending: true });
    const base =
      "message_id, sender_name, is_mine, body, has_attachment, sent_at";
    let res = await query(base + ", reply_to, reactions, attachments");
    // Before 0294 (photos, replies, reactions) those columns don't exist.
    if (res.error) res = await query(base);
    setMsgs((res.data ?? []) as unknown as ChatMsg[]);
    // Replies still waiting for the computer to send them (Kai, 8 Dec 2026:
    // "Doesn't seem like my chat replies are going through").
    const outbox = (cols: string) =>
      supabase
        .from("beeper_outbox")
        .select(cols)
        .eq("chat_id", chat.id)
        .in("status", ["queued", "sending", "failed"])
        .is("sent_at", null)
        .gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString())
        .order("created_at", { ascending: true });
    const cols = "id, body, created_at, status, error";
    let out = await outbox(cols + ", image_name");
    // Before 0308 (photos in replies) there's no image_name.
    if (out.error) out = await outbox(cols);
    setWaiting(
      ((out.data ?? []) as unknown as Outgoing[]).map((o) => ({
        ...o,
        url: sentPhotos.current.get(o.id),
      })),
    );
  }, [supabase, chat.id]);

  // Photos (0294): small copies the helper uploaded, loaded once each.
  const [media, setMedia] = useState<Record<string, string>>({});
  const [bigPhoto, setBigPhoto] = useState<string | null>(null);
  const tried = useRef(new Set<string>());
  useEffect(() => {
    const ids = (msgs ?? [])
      .filter((m) =>
        (m.attachments ?? []).some(
          (a, i) =>
            a.type === "img" && !tried.current.has(m.message_id + "|" + i),
        ),
      )
      .map((m) => m.message_id);
    if (!ids.length) return;
    supabase
      .from("beeper_media")
      .select("message_id, idx, mime, data")
      .eq("chat_id", chat.id)
      .in("message_id", ids)
      .then(({ data }) => {
        const found: Record<string, string> = {};
        for (const r of (data ?? []) as {
          message_id: string;
          idx: number;
          mime: string;
          data: string;
        }[]) {
          const key = r.message_id + "|" + r.idx;
          found[key] = `data:${r.mime};base64,${r.data}`;
          tried.current.add(key);
        }
        if (Object.keys(found).length)
          setMedia((old) => ({ ...old, ...found }));
      });
  }, [supabase, chat.id, msgs]);

  // Just sorted and nothing here yet: look every 3 s until the computer
  // sends the conversation through.
  const waitingForChat = readable && (msgs?.length ?? 0) === 0;
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, waitingForChat ? 3_000 : 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load, waitingForChat]);

  const [sortNote, setSortNote] = useState("");
  async function sortAs(t: string, team: string | null = null) {
    setSortNote("Sorting…");
    const { error } = await supabase.rpc("beeper_tag_chat", {
      p_chat: chat.id,
      p_tag: t,
      p_team: team,
    });
    if (error) return setSortNote("Couldn't sort that. Try again.");
    setSortNote("");
    setTag(t);
    onSorted?.(t);
    if (t === "other") onClose();
  }

  const count = msgs?.length ?? 0;
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [count]);

  const last = msgs?.[msgs.length - 1];
  const lastId = last && !last.is_mine ? last.message_id : "";
  useEffect(() => {
    if (!readable || !lastId) return;
    let live = true;
    supabase.functions
      .invoke("desk-reply", { body: { chat: chat.id } })
      .then(({ data, error }) => {
        const reply = typeof data?.reply === "string" ? data.reply : "";
        if (live && reply) setGhost({ after: lastId, text: reply });
        if (live) setNoSuggest(error ? lastId : "");
      });
    return () => {
      live = false;
    };
  }, [supabase, readable, chat.id, lastId]);
  const suggestion = ghost && ghost.after === lastId ? ghost.text : "";

  const group = new Set(msgs?.map((m) => m.sender_name)).size > 2;
  // What Kai is answering: their messages since his last one (up to 3).
  const answering = (() => {
    const list = msgs ?? [];
    let i = list.length;
    while (i > 0 && !list[i - 1].is_mine) i--;
    return list
      .slice(i)
      .slice(-3)
      .map((m) => m.body ?? "")
      .join("\n");
  })();

  // @-tagging (Kai, 7 Dec 2026: "give the trick a try"). Beeper has no
  // documented way to send a mention, but it turns Markdown into rich text and
  // incoming mentions are matrix.to links to the person's Beeper id, so a
  // tag goes out as [Name](https://matrix.to/#/<id>). Members come from the
  // helper (beeper_chats.participants) plus anyone tagged in the chat before.
  const [listed, setListed] = useState<Member[]>([]);
  useEffect(() => {
    if (!readable) return;
    let live = true;
    supabase
      .from("beeper_chats")
      .select("participants")
      .eq("chat_id", chat.id)
      .maybeSingle()
      .then(({ data }) => {
        if (live && Array.isArray(data?.participants))
          setListed(data.participants as Member[]);
      });
    return () => {
      live = false;
    };
  }, [supabase, readable, chat.id, count]);
  const members = useMemo(() => {
    const seen = new Map<string, Member>();
    for (const m of listed) if (m.id && m.name) seen.set(m.id, m);
    const pill = /matrix\.to\/#\/(@[^"'\s<>]+)["'][^>]*>([^<]+)<\/a>/g;
    for (const msg of msgs ?? []) {
      for (const [, id, name] of (msg.body ?? "").matchAll(pill)) {
        const clean = chatText(name).trim();
        if (clean && !seen.has(id)) seen.set(id, { id, name: clean });
      }
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [listed, msgs]);
  // Discord sends raw ids ("@discordgo_123:beeper.local") as sender names:
  // look them up in the member list, else just say "Someone".
  function senderName(n: string) {
    if (!/^@\S+:\S+$/.test(n)) return n;
    return members.find((m) => m.id === n)?.name ?? "Someone";
  }
  const [tagged, setTagged] = useState<Member[]>([]);
  function withTags(body: string) {
    let out = body;
    for (const m of tagged) {
      const name = m.name.replace(/[[\]()]/g, "");
      out = out
        .split(`@${m.name}`)
        .join(`[${name}](https://matrix.to/#/${m.id})`);
    }
    return out;
  }

  // Written with AI (Kai, 7 Dec 2026: chats work like email): the editable
  // draft, and the last thing the AI wrote (for My Voice).
  const [draft, setDraft] = useState<string | null>(null);
  const [written, setWritten] = useState("");

  async function write(instruction: string, current?: string) {
    if (!instruction.trim()) return false;
    setBusy(true);
    setNote("");
    const { data, error } = await supabase.functions.invoke("desk-reply", {
      body: {
        chat: chat.id,
        instruction: instruction.trim(),
        ...(current ? { draft: current } : {}),
      },
    });
    setBusy(false);
    const reply = typeof data?.reply === "string" ? data.reply : "";
    if (error || !reply) {
      setNote("Couldn't write that just now. Try again.");
      return false;
    }
    setDraft(reply);
    setWritten(reply);
    return true;
  }

  async function send() {
    const body = (draft ?? text).trim();
    if (photos.length) return sendPhotos(body);
    if (!body) return;
    setBusy(true);
    setNote("");
    // Shown straight away as sent (Kai, 8 Dec 2026: "Have reply from me come
    // up immediately even if it is still sending through computer").
    const temp: Outgoing = {
      id: `tmp-${++tmpN.current}`,
      body: withTags(body),
      created_at: new Date().toISOString(),
      status: "queued",
    };
    setWaiting((w) => [...w, temp]);
    setText("");
    const { error } = await supabase.rpc("beeper_send", {
      p_chat: chat.id,
      p_body: withTags(body),
    });
    setBusy(false);
    if (error) {
      setWaiting((w) => w.filter((x) => x.id !== temp.id));
      setText(body);
      return setNote("Couldn't send that. Try again.");
    }
    load();
    onSent?.();
    learnVoice(supabase, {
      kind: "chat",
      chat: chat.title,
      prompt: answering,
      body,
      how: howWritten(
        body,
        [suggestion, written].filter(Boolean),
        fromSuggestion || draft !== null,
      ),
    });
    setText("");
    setTagged([]);
    setDraft(null);
    setWritten("");
    setFromSuggestion(false);
    setGhost(null);
    setNote("Sending through your computer…");
    load();
  }

  // One queued reply per photo; the message goes with the first one.
  async function sendPhotos(body: string) {
    const list = photos;
    setBusy(true);
    setNote("");
    const temps: Outgoing[] = list.map((p, i) => ({
      id: `tmp-${++tmpN.current}`,
      body: i === 0 ? withTags(body) : "",
      created_at: new Date().toISOString(),
      status: "queued",
      image_name: p.name,
      url: p.url,
    }));
    setWaiting((w) => [...w, ...temps]);
    setPhotos([]);
    setText("");
    let failed = "";
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const { data, error } = await supabase.rpc("beeper_send_image", {
        p_chat: chat.id,
        p_body: i === 0 ? withTags(body) : "",
        p_image: p.data,
        p_name: p.name,
        p_w: p.w,
        p_h: p.h,
      });
      if (error) {
        failed = /beeper_send_image|function/i.test(error.message)
          ? "Photos need a quick database update first (chat_photos.sql)."
          : "Couldn't send that photo. Try again.";
        setPhotos(list.slice(i));
        if (i === 0) setText(body);
        setWaiting((w) =>
          w.filter((x) => !temps.slice(i).some((t) => t.id === x.id)),
        );
        break;
      }
      sentPhotos.current.set(String(data), p.url);
    }
    setBusy(false);
    if (failed) return setNote(failed);
    onSent?.();
    if (body)
      learnVoice(supabase, {
        kind: "chat",
        chat: chat.title,
        prompt: answering,
        body,
        how: howWritten(
          body,
          [suggestion, written].filter(Boolean),
          fromSuggestion || draft !== null,
        ),
      });
    setTagged([]);
    setDraft(null);
    setWritten("");
    setFromSuggestion(false);
    setGhost(null);
    setNote("Sending through your computer…");
    load();
  }

  return (
    <Frame onClose={onClose}>
      <div
        className="flex h-full max-h-[52rem] w-full max-w-lg flex-col"
        onDragOver={(e) => {
          if (!readable || !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setDragging(false);
        }}
        onDrop={(e) => {
          if (!readable) return;
          e.preventDefault();
          setDragging(false);
          addPhotos(imagesFrom(e.dataTransfer.files));
        }}
      >
        <div
          className={`relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ${dragging ? "ring-4 ring-pink" : "ring-black/5"}`}
        >
          {dragging && (
            <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-white/80 text-sm font-semibold text-pink">
              Drop the photo to add it to your reply
            </div>
          )}
          <header className="flex shrink-0 items-center gap-2 border-b border-stone-100 px-4 py-3">
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-bold">{chat.title}</h2>
              <p className="truncate text-[11px] text-stone-500">
                <ChatTagPicker
                  key={tag ?? ""}
                  chat={{ ...chat, tag }}
                  teams={teams}
                  onSorted={(t) => {
                    setTag(t);
                    onSorted?.(t);
                    if (t === "other") onClose();
                  }}
                />
                {chat.network && ` · ${chat.network}`}
                {chat.at && ` · ${ago(chat.at, now)}`}
              </p>
            </div>
            {readable && <ChatSummary chatId={chat.id} slot={summarySlot} />}
            {tools}
            {onRead && (
              <button
                type="button"
                onClick={onRead}
                title="No reply needed: take it off the desk"
                className="text-sm text-stone-500 hover:text-navy"
              >
                Mark as read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-sm text-stone-500 hover:text-navy"
            >
              Close
            </button>
          </header>
          {/* The chat summary opens here, inside the chat (Kai, 9 Dec 2026:
              it hung off the left edge as a pop-up). */}
          <div ref={setSummarySlot} className="shrink-0 empty:hidden" />
          {chat.reason && (
            <p className="shrink-0 bg-pink/10 px-4 py-1.5 text-xs font-medium text-pink-ink">
              {chat.reason}
            </p>
          )}
          {peeking && (
            <SortChat teams={teams} onSort={sortAs} note={sortNote} />
          )}
          {bigPhoto && (
            <button
              type="button"
              aria-label="Close the photo"
              onClick={() => setBigPhoto(null)}
              className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-6"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bigPhoto}
                alt=""
                className="max-h-full max-w-full rounded-lg shadow-2xl"
              />
            </button>
          )}
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto bg-stone-50 px-3 py-3">
            {msgs === null ? (
              <p className="text-sm text-stone-500">Opening…</p>
            ) : msgs.length === 0 ? (
              <div className="space-y-3 text-sm text-stone-600">
                {chat.preview && (
                  <p className="rounded-2xl rounded-bl-sm bg-white px-3 py-2 shadow-sm">
                    {chatText(chat.preview)}
                  </p>
                )}
                {readable ? (
                  <p className="text-xs text-stone-500">
                    Loading the conversation… It comes through your computer
                    within a minute while Beeper is linked.
                  </p>
                ) : (
                  <p className="text-xs text-stone-500">
                    Marked not relevant, so the conversation isn&apos;t kept.
                    Change the category above to read it here.
                  </p>
                )}
              </div>
            ) : (
              msgs.map((m) => (
                <div
                  key={m.message_id}
                  className={`flex ${m.is_mine ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm shadow-sm ${m.is_mine ? "rounded-br-sm bg-[var(--desk-mine,#2f7cf6)] text-white" : "rounded-bl-sm bg-white"}`}
                  >
                    {group && !m.is_mine && m.sender_name && (
                      <p className="text-[11px] font-semibold text-pink-ink">
                        {senderName(m.sender_name)}
                      </p>
                    )}
                    {m.reply_to && (
                      <ReplyQuote
                        msg={msgs.find((x) => x.message_id === m.reply_to)}
                        mine={m.is_mine}
                        name={senderName}
                      />
                    )}
                    {(m.attachments ?? []).map((a, i) => (
                      <ChatFile
                        key={i}
                        a={a}
                        src={media[m.message_id + "|" + i]}
                        mine={m.is_mine}
                        onOpen={setBigPhoto}
                      />
                    ))}
                    {(chatText(m.body) ||
                      (m.has_attachment && !m.attachments?.length)) && (
                      <p className="whitespace-pre-wrap break-words">
                        {chatText(m.body) || "📎 Attachment"}
                      </p>
                    )}
                    {!!m.reactions?.length && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {m.reactions.map((r) => (
                          <span
                            key={r.key}
                            className={`rounded-full px-1.5 text-xs ${m.is_mine ? "bg-white/20" : "bg-stone-100"}`}
                          >
                            {r.key}
                            {r.n > 1 && (
                              <span className="ml-0.5 text-[10px] opacity-70">
                                {r.n}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                    <p
                      className={`mt-0.5 text-right text-[10px] ${m.is_mine ? "text-white/70" : "text-stone-400"}`}
                    >
                      {when.format(new Date(m.sent_at))}
                    </p>
                  </div>
                </div>
              ))
            )}
            {waiting.map((w) => {
              // Failed, or stuck for 3 minutes while the computer is on.
              const failed =
                w.status === "failed" ||
                (!helperOff(helperSeenAt, now) &&
                  now - Date.parse(w.created_at) > 180_000);
              return (
                <div key={w.id} className="flex flex-col items-end">
                  <div
                    className={`max-w-[85%] rounded-2xl rounded-br-sm px-3 py-1.5 text-sm text-white shadow-sm ${failed ? "bg-red-500" : "bg-[var(--desk-mine,#2f7cf6)]"}`}
                  >
                    {w.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={w.url}
                        alt=""
                        className="-mx-1 mt-0.5 mb-1 max-h-60 rounded-xl"
                      />
                    ) : (
                      w.image_name && (
                        <p className="text-xs text-white/80">Photo</p>
                      )
                    )}
                    {w.body && (
                      <p className="whitespace-pre-wrap break-words">
                        {chatText(w.body)}
                      </p>
                    )}
                    <p className="mt-0.5 text-right text-[10px] text-white/70">
                      {failed ? "Not sent" : "Sending…"}
                    </p>
                  </div>
                  {failed && !w.id.startsWith("tmp-") && (
                    <p className="mt-0.5 text-[11px] text-red-700">
                      {w.status === "failed"
                        ? "This didn't send"
                        : "This is taking too long"}
                      {w.error ? ` (${w.error.slice(0, 80)})` : ""}.{" "}
                      <button
                        type="button"
                        onClick={async () => {
                          await supabase.rpc("beeper_outbox_retry", {
                            p_id: w.id,
                          });
                          load();
                        }}
                        className="font-semibold underline"
                      >
                        Try again
                      </button>{" "}
                      ·{" "}
                      <button
                        type="button"
                        onClick={async () => {
                          await supabase.rpc("beeper_outbox_drop", {
                            p_id: w.id,
                          });
                          load();
                        }}
                        className="underline"
                      >
                        Remove
                      </button>
                    </p>
                  )}
                </div>
              );
            })}
            <div ref={bottom} />
          </div>
          {waiting.length > 0 &&
            helperOff(helperSeenAt, now) &&
            now - Date.parse(waiting[0].created_at) > 60_000 && (
              <p className="shrink-0 border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
                {waiting.length === 1
                  ? "This reply is waiting to send: "
                  : `${waiting.length} replies are waiting to send: `}
                your computer&apos;s chat helper{" "}
                {helperSeenAt
                  ? `hasn't checked in since ${new Date(
                      helperSeenAt,
                    ).toLocaleString(
                      "en-AU",
                      now - Date.parse(helperSeenAt) > 20 * 3600_000
                        ? {
                            weekday: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          }
                        : { hour: "numeric", minute: "2-digit" },
                    )}`
                  : "isn't set up"}
                . They&apos;ll go out on their own once it&apos;s back; check
                Beeper is open on your computer, or{" "}
                {PERSONAL ? (
                  "restart your Mac"
                ) : (
                  <a href="/chats?setup=1" className="font-semibold underline">
                    set it up again
                  </a>
                )}
                .
              </p>
            )}
          {readable ? (
            <ChatComposer
              text={text}
              setText={setText}
              suggestion={suggestion}
              lastId={lastId}
              noSuggest={noSuggest}
              busy={busy}
              note={note}
              rating={{
                kind: "chat",
                chat: chat.title,
                prompt: answering,
                suggestion,
              }}
              onSuggestionUsed={() => setFromSuggestion(true)}
              onWrite={write}
              draft={draft}
              setDraft={setDraft}
              written={written}
              onSend={send}
              onStartOver={() => {
                setDraft(null);
                setWritten("");
              }}
              onNotPressing={onNotPressing}
              members={members.length > 1 ? members : []}
              photos={photos}
              onAddPhotos={addPhotos}
              onRemovePhoto={(i) =>
                setPhotos((ps) => ps.filter((_, j) => j !== i))
              }
              onTag={(m) =>
                setTagged((t) => (t.some((x) => x.id === m.id) ? t : [...t, m]))
              }
            />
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
        </div>
      </div>
    </Frame>
  );
}

// The message being replied to, quoted small above the reply.
function ReplyQuote({
  msg,
  mine,
  name,
}: {
  msg: ChatMsg | undefined;
  mine: boolean;
  name: (n: string) => string;
}) {
  const text = msg
    ? chatText(msg.body) ||
      (msg.attachments?.some((a) => a.type === "img")
        ? "📷 Photo"
        : "📎 Attachment")
    : "an earlier message";
  return (
    <div
      className={`mb-1 border-l-2 pl-2 text-xs ${mine ? "border-white/60 text-white/80" : "border-pink/60 text-stone-500"}`}
    >
      {msg?.sender_name && !msg.is_mine && (
        <span className="font-semibold">{name(msg.sender_name)} </span>
      )}
      {msg?.is_mine && <span className="font-semibold">You </span>}
      <span className="line-clamp-2">{text}</span>
    </div>
  );
}

// A photo (once the helper has sent it), or a line for other files.
function ChatFile({
  a,
  src,
  mine,
  onOpen,
}: {
  a: ChatAttachment;
  src: string | undefined;
  mine: boolean;
  onOpen: (src: string) => void;
}) {
  if (a.type === "img") {
    const ratio = a.w && a.h ? a.w / a.h : 4 / 3;
    if (src)
      return (
        <button
          type="button"
          onClick={() => onOpen(src)}
          className="mb-1 block overflow-hidden rounded-xl"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={a.name ?? "Photo"}
            className={`block max-h-72 w-auto max-w-full ${a.sticker ? "max-h-32" : ""}`}
          />
        </button>
      );
    return (
      <div
        className={`mb-1 flex max-h-72 w-56 max-w-full items-center justify-center rounded-xl text-xs ${mine ? "bg-white/15 text-white/80" : "bg-stone-100 text-stone-500"}`}
        style={{ aspectRatio: String(Math.max(0.5, Math.min(2, ratio))) }}
      >
        📷 Photo
      </div>
    );
  }
  const label =
    a.type === "video"
      ? "🎬 Video"
      : a.type === "audio"
        ? "🎤 Voice message"
        : "📎 " + (a.name || "File");
  return (
    <p className={`mb-1 text-xs ${mine ? "text-white/80" : "text-stone-500"}`}>
      {label}
    </p>
  );
}

// "Summarise" in the chat header: the past day, week or month in a few
// bullets (Kai, 8 Dec 2026). Asks the computer for older messages first, so
// a second press a minute later covers the whole stretch.
function daysAgo(days: number) {
  return new Date(Date.now() - days * 864e5);
}
const PERIODS = [
  { days: 1, label: "Past day" },
  { days: 7, label: "Past week" },
  { days: 30, label: "Past month" },
  // Everything the Hub holds for the chat (Kai, 8 Dec 2026: "Give 'from
  // start of chat' option as well"): asks for 35 days back, the furthest
  // the computer fetches; the newest 400 messages are summarised.
  { days: 0, label: "From the start" },
];
function ChatSummary({
  chatId,
  slot,
}: {
  chatId: string;
  slot: HTMLElement | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{
    days: number;
    text: string;
    count: number;
    from?: string;
    short?: boolean;
  } | null>(null);
  const [err, setErr] = useState("");
  async function run(days: number) {
    setOpen(false);
    setBusy(true);
    setErr("");
    await supabase.rpc("beeper_history", {
      p_chat: chatId,
      p_since: daysAgo(days || 35).toISOString(),
    });
    const { data, error } = await supabase.functions.invoke("desk-reply", {
      body: { summary: { chat: chatId, days } },
    });
    setBusy(false);
    if (error || data?.error) {
      setErr(data?.error ?? "Couldn't summarise just now.");
      return;
    }
    setOut({
      days,
      text: data?.summary ?? "",
      count: data?.count ?? 0,
      from: data?.from,
      short:
        days > 0 &&
        !!data?.from &&
        Date.parse(data.from) > daysAgo(days).getTime() + 6 * 3600_000,
    });
  }
  const label = PERIODS.find((p) => p.days === out?.days)?.label ?? "";
  // Messages don't reach back to the start of the stretch yet.
  const short = out?.short;
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={busy}
        className="text-sm text-stone-500 hover:text-navy disabled:opacity-60"
      >
        {busy ? "Summarising…" : "Summarise"}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[80] mt-1 w-36 rounded-lg border border-stone-200 bg-white py-1 shadow-lg">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => run(p.days)}
              className="block w-full px-3 py-1.5 text-left text-sm hover:bg-stone-50"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
      {(out || err) &&
        slot &&
        createPortal(
          <div className="border-b border-stone-100 bg-stone-50 px-4 py-3 text-sm text-navy">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                {err ? "Summary" : `${label} · ${out?.count ?? 0} messages`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setOut(null);
                  setErr("");
                }}
                aria-label="Close the summary"
                className="text-stone-400 hover:text-navy"
              >
                ×
              </button>
            </div>
            {err ? (
              <p className="text-red-700">{err}</p>
            ) : out && !out.count ? (
              <p className="text-stone-600">
                Nothing here for that stretch yet. Older messages are on their
                way from your computer: try again in a minute.
              </p>
            ) : (
              <>
                <p className="max-h-[35vh] overflow-y-auto whitespace-pre-wrap">
                  {out?.text}
                </p>
                {out?.days === 0 && out.from && (
                  <p className="mt-2 text-xs text-stone-500">
                    From{" "}
                    {new Date(out.from).toLocaleString("en-AU", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                    , the oldest message {PERSONAL ? "the desk" : "the Hub"} has
                    for this chat.
                  </p>
                )}
                {short && (
                  <p className="mt-2 text-xs text-stone-500">
                    Covers from{" "}
                    {new Date(out!.from!).toLocaleString("en-AU", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                    . Older messages are on their way from your computer:{" "}
                    <button
                      type="button"
                      onClick={() => run(out!.days)}
                      className="font-semibold underline"
                    >
                      summarise again
                    </button>{" "}
                    in a minute for the whole stretch.
                  </p>
                )}
              </>
            )}
          </div>,
          slot,
        )}
    </div>
  );
}

// Enough rows to show the whole grey suggestion (Kai, 8 Dec 2026: a long one
// looked cut off). About 60 characters a line, plus its own line breaks.
function ghostRows(text: string, min: number, max: number) {
  const lines = text
    .split("\n")
    .reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 60)), 0);
  return Math.min(max, Math.max(min, lines + 1));
}

// My Desk "My voice": read chat exports into examples of how Kai writes
// (Kai, 4 Dec 2026). Everything runs in the browser; only Kai's own messages
// (plus the message just before, as context) are saved, to desk_voice.
//
// Reads:
// - WhatsApp "Export chat" .txt (iPhone "[4/12/26, 9:15:03 am] Name: text",
//   Android "4/12/26, 9:15 am - Name: text"), or the .zip it comes in.
// - Facebook / Instagram "Download your information" JSON (message_1.json …,
//   usually inside a big zip), incl. the newer end-to-end encrypted chat
//   export shape (senderName / text / timestamp).
// - Pasted text: a WhatsApp-style paste, else one example per paragraph.

import { unzipSync } from "fflate";

export type VoiceSource = "whatsapp" | "messenger" | "instagram" | "paste";
export type ChatLine = { sender: string; text: string; at: number | null };
export type Conversation = {
  source: VoiceSource;
  chat: string;
  lines: ChatLine[];
};
export type VoiceExample = {
  source: VoiceSource;
  chat: string | null;
  prompt: string | null;
  body: string;
  sent_at: string | null;
  hash: string;
};

const SKIP =
  /^(<media omitted>|<attached: .*>|(image|video|audio|sticker|gif|document|contact card) omitted|this message was deleted\.?|you deleted this message\.?|null|missed (voice|video) call.*|.* sent an attachment\.?|.* sent a photo\.?|.* sent a (voice message|video|gif|sticker)\.?|you sent an attachment\.?|.* reacted .* to your message.*|messages and calls are end-to-end encrypted.*|.*joined using this group's invite link|.* created group .*|.* added .*|.* left)$/i;

const clean = (s: string) =>
  s
    .replace(/[‎‏‪-‮﻿]/g, "")
    .replace(/[  ]/g, " ")
    .replace(/\s*<This message was edited>\s*$/i, "")
    .replace(/\r/g, "")
    .trim();

// Facebook's JSON stores UTF-8 bytes as \u00xx characters ("Ã©" for "é").
function fixMojibake(s: string): string {
  if (!/[À-ÿ][\u0080-¿]/.test(s)) return s;
  try {
    const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return s;
  }
}

// --- WhatsApp -------------------------------------------------------------

const WA_LINE =
  /^\[?(\d{1,4})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?([^:]{1,60}?):\s?([\s\S]*)$/i;

function waTime(m: RegExpMatchArray): number | null {
  let a = +m[1];
  const b = +m[2];
  let y = +m[3];
  if (a > 31) [a, y] = [y, a]; // year first (2026-12-04)
  if (y < 100) y += 2000;
  // Australian exports are day/month; swap when that can't be right.
  let day = a;
  let month = b;
  if (month > 12 && day <= 12) [day, month] = [month, day];
  let h = +m[4];
  const ap = (m[7] ?? "").toLowerCase().replace(/[.\s]/g, "");
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  const t = new Date(y, month - 1, day, h, +m[5], +(m[6] ?? 0)).getTime();
  return Number.isFinite(t) ? t : null;
}

export function looksLikeWhatsApp(text: string): boolean {
  const lines = text.split("\n").slice(0, 40).map(clean);
  return lines.filter((l) => WA_LINE.test(l)).length >= 2;
}

export function parseWhatsApp(text: string, chat: string): Conversation {
  const lines: ChatLine[] = [];
  for (const raw of text.split("\n")) {
    const l = clean(raw);
    const m = l.match(WA_LINE);
    if (m) {
      lines.push({ sender: m[8].trim(), text: m[9], at: waTime(m) });
    } else if (lines.length && l) {
      lines[lines.length - 1].text += "\n" + l;
    }
  }
  return { source: "whatsapp", chat, lines };
}

// --- Facebook / Instagram JSON ---------------------------------------------

type MetaMsg = {
  sender_name?: string;
  senderName?: string;
  content?: string;
  text?: string;
  timestamp_ms?: number;
  timestamp?: number;
};

export function parseMetaJson(
  text: string,
  fallbackChat: string,
  source: "messenger" | "instagram",
): Conversation | null {
  let data: {
    title?: string;
    threadName?: string;
    messages?: MetaMsg[];
  };
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(data?.messages)) return null;
  const lines: ChatLine[] = data.messages
    .map((m) => ({
      sender: fixMojibake(m.sender_name ?? m.senderName ?? ""),
      text: fixMojibake(m.content ?? m.text ?? ""),
      at: m.timestamp_ms ?? m.timestamp ?? null,
    }))
    .filter((l) => l.sender);
  lines.sort((a, b) => (a.at ?? 0) - (b.at ?? 0)); // the export is newest first
  return {
    source,
    chat: fixMojibake(data.title ?? data.threadName ?? fallbackChat),
    lines,
  };
}

// --- Files ----------------------------------------------------------------

const chatFromFileName = (name: string) =>
  name
    .replace(/^.*\//, "")
    .replace(/\.(zip|txt|json)$/i, "")
    .replace(/^WhatsApp Chat( with|\s*-)\s*/i, "")
    .trim() || "Chat";

function metaChatName(path: string) {
  // …/messages/inbox/janesmith_123456/message_1.json → janesmith
  const parts = path.split("/");
  const folder = parts[parts.length - 2] ?? "";
  return folder.replace(/_\d+$/, "").replace(/_/g, " ") || "Chat";
}

const decode = (u8: Uint8Array) => new TextDecoder("utf-8").decode(u8);

export async function readExportFiles(
  files: File[],
): Promise<{ convos: Conversation[]; skipped: string[] }> {
  const convos: Conversation[] = [];
  const skipped: string[] = [];
  // Messenger splits long chats into message_1.json, message_2.json…
  const merged = new Map<string, Conversation>();
  const addMeta = (c: Conversation | null, key: string) => {
    if (!c) return;
    const k = `${c.source}:${key}`;
    const had = merged.get(k);
    if (had) {
      had.lines.push(...c.lines);
      had.lines.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    } else {
      merged.set(k, c);
      convos.push(c);
    }
  };

  for (const f of files) {
    const name = f.name;
    if (/\.zip$/i.test(name)) {
      let entries: Record<string, Uint8Array>;
      try {
        entries = unzipSync(new Uint8Array(await f.arrayBuffer()), {
          filter: (e) =>
            !/(^|\/)(__MACOSX|\.)/.test(e.name) &&
            (/\.txt$/i.test(e.name) || /message_\d+\.json$/i.test(e.name)),
        });
      } catch {
        skipped.push(name);
        continue;
      }
      const paths = Object.keys(entries);
      if (!paths.length) skipped.push(name);
      for (const p of paths) {
        const text = decode(entries[p]);
        if (/\.json$/i.test(p)) {
          const source = /instagram|your_instagram/i.test(p)
            ? "instagram"
            : "messenger";
          const folder = p.split("/").slice(0, -1).join("/");
          addMeta(parseMetaJson(text, metaChatName(p), source), folder);
        } else if (looksLikeWhatsApp(text)) {
          convos.push(
            parseWhatsApp(
              text,
              /_chat\.txt$/i.test(p) || /^WhatsApp Chat/i.test(p)
                ? chatFromFileName(name)
                : chatFromFileName(p),
            ),
          );
        }
      }
    } else if (/\.json$/i.test(name)) {
      const c = parseMetaJson(
        await f.text(),
        chatFromFileName(name),
        "messenger",
      );
      if (c) addMeta(c, c.chat);
      else skipped.push(name);
    } else {
      const text = await f.text();
      if (looksLikeWhatsApp(text)) {
        convos.push(parseWhatsApp(text, chatFromFileName(name)));
      } else skipped.push(name);
    }
  }
  return { convos: convos.filter((c) => c.lines.length), skipped };
}

// --- Examples -------------------------------------------------------------

/** Everyone who wrote, most messages first. */
export function senders(convos: Conversation[]): { name: string; n: number }[] {
  const count = new Map<string, number>();
  for (const c of convos)
    for (const l of c.lines)
      count.set(l.sender, (count.get(l.sender) ?? 0) + 1);
  return [...count.entries()]
    .map(([name, n]) => ({ name, n }))
    .sort((a, b) => b.n - a.n);
}

/** A guess at which sender is Kai: a name found in every conversation. */
export function guessMe(convos: Conversation[], saved: string[]): string[] {
  const all = senders(convos).map((s) => s.name);
  const hit = all.filter((n) => saved.includes(n));
  if (hit.length) return hit;
  const inEvery = all.filter((n) =>
    convos.every((c) => c.lines.some((l) => l.sender === n)),
  );
  if (convos.length > 1 && inEvery.length === 1) return inEvery;
  return all.filter((n) => /\bkai\b/i.test(n)).slice(0, 2);
}

// cyrb53: a small, fast string hash (no need for crypto here).
export function hash(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const usable = (t: string) => {
  const s = clean(t);
  return s.length >= 2 && !SKIP.test(s) ? s : "";
};

/**
 * Kai's messages, one example per burst (his messages sent within 5 minutes
 * of each other join up), each with the other side's messages just before.
 */
export function toExamples(
  convos: Conversation[],
  me: string[],
  max = 10000,
): VoiceExample[] {
  const mine = new Set(me);
  const out: VoiceExample[] = [];
  const seen = new Set<string>();
  for (const c of convos) {
    let theirs: string[] = [];
    let burst: {
      text: string[];
      at: number | null;
      prompt: string | null;
    } | null = null;
    const flush = () => {
      if (!burst) return;
      const body = burst.text.join("\n").slice(0, 2000);
      const prompt = burst.prompt;
      const h = hash(`${body}|${prompt ?? ""}`);
      if (!seen.has(h)) {
        seen.add(h);
        out.push({
          source: c.source,
          chat: c.chat.slice(0, 120),
          prompt,
          body,
          sent_at: burst.at ? new Date(burst.at).toISOString() : null,
          hash: h,
        });
      }
      burst = null;
    };
    for (const l of c.lines) {
      const text = usable(l.text);
      if (mine.has(l.sender)) {
        if (!text) continue;
        if (
          burst &&
          l.at != null &&
          burst.at != null &&
          l.at - burst.at < 5 * 60_000
        ) {
          burst.text.push(text);
          burst.at = l.at;
        } else {
          flush();
          burst = {
            text: [text],
            at: l.at,
            prompt: theirs.length
              ? theirs.slice(-3).join("\n").slice(0, 600)
              : null,
          };
        }
        theirs = [];
      } else {
        flush();
        if (text) theirs.push(text);
      }
    }
    flush();
  }
  // Newest first, so a cap keeps the most recent way of writing.
  out.sort((a, b) => (b.sent_at ?? "").localeCompare(a.sent_at ?? ""));
  return out.slice(0, max);
}

/** Pasted messages that aren't a chat export: one example per paragraph. */
export function pasteToExamples(text: string): VoiceExample[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => clean(p))
    .filter((p) => p.length >= 2)
    .map((body) => ({
      source: "paste" as const,
      chat: "Pasted",
      prompt: null,
      body: body.slice(0, 2000),
      sent_at: null,
      hash: hash(`${body.slice(0, 2000)}|`),
    }));
}

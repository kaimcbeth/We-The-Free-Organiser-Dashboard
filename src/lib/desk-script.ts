// My Desk (0273): the Google Apps Script Kai pastes into script.google.com
// while signed in as kai@activism.wtf. Every 5 minutes it posts his unread
// inbox (newest unread message per thread) and the next 7 days of his
// calendar to desk_sync. Every 3 minutes it sends replies written on the desk
// (desk_outbox, 0277) from his Gmail. No Google Cloud app, no Workspace admin.

export const DESK_SCRIPT_VERSION = "2026-12-09e";

// Where the loader fetches the script from (Kai, 9 Dec 2026: pasting a new
// version into a new project every time was confusing and risked two copies
// running). The pasted script is a small loader: it never changes, fetches
// BODY from /desk-script every 30 minutes and runs it, so updates reach
// Google by themselves. Running start claims the desk link (0306
// desk_claim_script): the token changes, so any other copy stops at its next
// run (desk_script_alive) and deletes its own triggers.
// The personal desk (NEXT_PUBLIC_DESK_MODE=personal) serves the same script
// from its own address (NEXT_PUBLIC_SITE_URL).
export const DESK_SITE =
  process.env.NEXT_PUBLIC_SITE_URL || "https://we-the-free-labs.vercel.app";

export function deskScript({
  url,
  apiKey,
  token,
  context = false,
}: {
  url: string;
  apiKey: string;
  token: string;
  // An extra Gmail account for Lana's searches only (0307): nothing from it
  // shows on the desk.
  context?: boolean;
}) {
  return `// ${process.env.NEXT_PUBLIC_DESK_MODE === "personal" ? "My Desk" : "We The Free Labs: My Desk"}${context ? " (extra inbox for Lana)" : ""}
// Paste this once. It keeps itself up to date, so you never paste it again.
${
  context
    ? `// It lets Lana search this Gmail account when you ask her something.
// Nothing from it shows on your desk, and it never sends anything.`
    : `// It sends your unread inbox and calendar to your desk${process.env.NEXT_PUBLIC_DESK_MODE === "personal" ? "" : " in the Hub"} and sends
// the replies you write there from your Gmail. Only you can see them.`
}
// To switch it on: on the left, click the + next to Services, click Gmail API,
// then Add. Then, in the row of buttons above this code, click the box next to
// Debug, choose start, and click Run. Google asks for permission the first
// time: Review permissions, your account, Advanced, Go to ... (unsafe), Allow.

var SITE = ${JSON.stringify(DESK_SITE)};
var HUB = ${JSON.stringify(url)};
var KEY = ${JSON.stringify(apiKey)};
var LINK = ${JSON.stringify(token)};
var TOKEN = LINK;
var VERSION = "loader";
var MODE = ${JSON.stringify(context ? "context" : "desk")};

function start() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    ScriptApp.deleteTrigger(t);
  });
  var props = PropertiesService.getScriptProperties();
  var id = ScriptApp.getScriptId();
  var token;
  try {
    token = hub_("desk_claim_script", { p_token: props.getProperty("token") || LINK, p_script: id });
  } catch (e) {
    token = hub_("desk_claim_script", { p_token: LINK, p_script: id });
  }
  props.setProperty("token", token);
  TOKEN = token;
  ScriptApp.newTrigger("tick").timeBased().everyMinutes(1).create();
  load_(true).sync();
}

function stop() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    ScriptApp.deleteTrigger(t);
  });
}

function tick() {
  if (!ready_()) return;
  load_(false).tick();
}

function sync() {
  if (!ready_()) return;
  load_(false).sync();
}

// Another copy took over (or the desk was disconnected): switch this one off.
function ready_() {
  TOKEN = PropertiesService.getScriptProperties().getProperty("token");
  if (TOKEN && hub_("desk_script_alive", { p_token: TOKEN, p_script: ScriptApp.getScriptId() })) return true;
  stop();
  return false;
}

function load_(fresh) {
  var cache = CacheService.getScriptCache();
  var code = cache.get("deskCode");
  var at = Number(cache.get("deskCodeAt") || 0);
  if (fresh || !code || Date.now() - at > 30 * 60 * 1000) {
    try {
      var res = UrlFetchApp.fetch(SITE + "/desk-script", { muteHttpExceptions: true });
      var text = res.getContentText();
      if (res.getResponseCode() === 200 && text.indexOf("// DESK_SCRIPT_OK") === 0) {
        code = text;
        try {
          cache.put("deskCode", code, 21600);
          cache.put("deskCodeAt", String(Date.now()), 21600);
        } catch (e) {}
      }
    } catch (e) {
      if (!code) throw e;
    }
  }
  if (!code) throw new Error("Couldn't load the desk script from the Hub. It tries again in a minute.");
  return (0, eval)(code);
}

function hub_(name, body) {
  var res = UrlFetchApp.fetch(HUB + "/rest/v1/rpc/" + name, {
    method: "post",
    contentType: "application/json",
    headers: { apikey: KEY },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300)
    throw new Error("Hub said " + res.getResponseCode() + ": " + res.getContentText());
  return JSON.parse(res.getContentText());
}

// Never runs: it tells Google which permissions the desk needs, since the
// rest of the script arrives from the Hub.
function permissions_() {
  GmailApp.getInboxUnreadCount();
  Gmail.Users.Messages.list("me");
  CalendarApp.getDefaultCalendar().createEvent("", new Date(), new Date());
  UrlFetchApp.fetch(SITE);
  ScriptApp.getProjectTriggers();
  Session.getActiveUser().getEmail();
  PropertiesService.getScriptProperties();
  CacheService.getScriptCache();
}
`;
}

// What /desk-script serves: BODY wrapped so it runs inside the loader (which
// supplies HUB, KEY and TOKEN) and hands back its tick and sync.
export function deskScriptBody() {
  return (
    "// DESK_SCRIPT_OK\n(function () {\nvar VERSION = " +
    JSON.stringify(DESK_SCRIPT_VERSION) +
    ";\n" +
    BODY +
    "\nreturn { tick: tick, sync: sync };\n})()\n"
  );
}

// The script itself (String.raw: written as plain JS, no escaping).
const BODY = String.raw`function start() {
  stop();
  ScriptApp.newTrigger("tick").timeBased().everyMinutes(1).create();
  sync();
}

function stop() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === "sync" || f === "tick") ScriptApp.deleteTrigger(t);
  });
}

// Every 3 minutes: send any replies waiting on the desk; refresh the inbox
// after sending, or every 5 minutes.
function tick() {
  // Check the desk every 3 minutes, not every minute (Kai, 9 Dec 2026: keep
  // Supabase on the free plan; each check is a request and a log line).
  var props = PropertiesService.getScriptProperties();
  var checked = Number(props.getProperty("lastCheck") || 0);
  if (Date.now() - checked < 2.5 * 60 * 1000) return;
  props.setProperty("lastCheck", String(Date.now()));
  if (typeof MODE !== "undefined" && MODE === "context") return contextTick();
  var sent = 0;
  try {
    sent = outbox();
  } catch (e) {
    // The outbox needs the Hub's email_replies.sql; keep syncing without it.
  }
  try {
    lookups();
  } catch (e) {
    // Needs the Hub's assistant_search.sql; nothing to do without it.
  }
  try {
    sent += calendarOut();
  } catch (e) {
    // Needs the Hub's Lana update (0305); nothing to do without it.
  }
  var last = Number(props.getProperty("lastSync") || 0);
  if (sent > 0 || Date.now() - last > 4.5 * 60 * 1000) sync();
}

function sync() {
  if (typeof MODE !== "undefined" && MODE === "context") return contextTick();
  try {
    post({ p_emails: emails(), p_events: events() });
    PropertiesService.getScriptProperties().setProperty("lastSync", String(Date.now()));
  } catch (e) {
    // Try again in 5 minutes, not every minute.
    PropertiesService.getScriptProperties().setProperty("lastSync", String(Date.now()));
    post({ p_error: String(e && e.message ? e.message : e) });
    throw e;
  }
}

// Gmail is read and sent through the Gmail API (the "Gmail API" service),
// not GmailApp: GmailApp has a small daily allowance that ran out on
// 8 Dec 2026 and stopped the desk for a day.
function api() {
  if (typeof Gmail === "undefined")
    throw new Error("Gmail API isn't added yet: on the left of the script page, click + next to Services, click Gmail API, then Add. Then click the box next to Debug, choose start, and click Run.");
  return Gmail;
}

function myEmail() {
  return String(Session.getActiveUser().getEmail() || "").toLowerCase();
}

function header(list, name) {
  name = name.toLowerCase();
  for (var i = 0; i < (list || []).length; i++)
    if (String(list[i].name).toLowerCase() === name) return list[i].value || "";
  return "";
}
function hdr(m, name) {
  return header(m.payload && m.payload.headers, name);
}

// Gmail's base64 is web-safe, often without padding; the advanced service can
// also hand back bytes already. A part that still won't decode is skipped.
function bytesOf(data) {
  if (data && typeof data !== "string" && data.length !== undefined) return data;
  var s = String(data || "").replace(/\s+/g, "");
  if (!s) return null;
  var safe = s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  while (safe.length % 4) safe += "=";
  try { return Utilities.base64DecodeWebSafe(safe); } catch (e) {}
  try { return Utilities.base64Decode(safe.replace(/-/g, "+").replace(/_/g, "/")); } catch (e) {}
  return null;
}

function decode(data, charset) {
  var bytes = bytesOf(data);
  if (!bytes) return "";
  try {
    return Utilities.newBlob(bytes).getDataAsString(charset || "UTF-8");
  } catch (e) {
    return Utilities.newBlob(bytes).getDataAsString("UTF-8");
  }
}

// The message's HTML, plain text and attachment parts.
function parts(m) {
  var out = { html: "", text: "", files: [] };
  var walk = function (p) {
    if (!p) return;
    var type = String(p.mimeType || "").toLowerCase();
    var cs = (header(p.headers, "Content-Type").match(/charset="?([^";\s]+)/i) || [])[1];
    if (p.filename && p.body && (p.body.attachmentId || p.body.data)) out.files.push(p);
    else if (type === "text/html" && p.body && p.body.data && !out.html) out.html = decode(p.body.data, cs);
    else if (type === "text/plain" && p.body && p.body.data && !out.text) out.text = decode(p.body.data, cs);
    (p.parts || []).forEach(walk);
  };
  walk(m.payload);
  return out;
}

function hasLabel(m, label) {
  return (m.labelIds || []).indexOf(label) >= 0;
}

// "A <a@x>, "Doe, J" <j@y>" → ["A <a@x>", "\"Doe, J\" <j@y>"]
function splitAddresses(s) {
  var out = [], cur = "", quoted = false, angle = false;
  String(s || "").split("").forEach(function (c) {
    if (c === '"') quoted = !quoted;
    if (c === "<") angle = true;
    if (c === ">") angle = false;
    if (c === "," && !quoted && !angle) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += c;
  });
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function emailOf(a) {
  var m = String(a).match(/<([^>]+)>/);
  return (m ? m[1] : String(a)).trim().toLowerCase();
}
// Keep addresses plain ASCII in headers: a name with other letters is left off.
function cleanAddress(a) {
  return /[^\x20-\x7e]/.test(a) ? emailOf(a) : a;
}
function uniqueAddresses(list, skip) {
  var seen = {};
  (skip || []).forEach(function (e) { seen[e] = true; });
  return list.filter(function (a) {
    var e = emailOf(a);
    if (!e || seen[e]) return false;
    seen[e] = true;
    return true;
  }).map(cleanAddress);
}

function encodeHeader(s) {
  s = String(s || "");
  return /[^\x20-\x7e]/.test(s)
    ? "=?UTF-8?B?" + Utilities.base64Encode(s, Utilities.Charset.UTF_8) + "?="
    : s;
}
function wrap76(b64) {
  return b64.replace(/(.{76})/g, "$1\r\n");
}
function textPart(type, body) {
  return "Content-Type: " + type + "; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" +
    wrap76(Utilities.base64Encode(body || "", Utilities.Charset.UTF_8));
}

// A whole email as Gmail API "raw" (base64url of the MIME text).
function mime(o) {
  var head = ["MIME-Version: 1.0", "To: " + o.to.join(", ")];
  if (o.cc && o.cc.length) head.push("Cc: " + o.cc.join(", "));
  head.push("Subject: " + encodeHeader(o.subject));
  if (o.inReplyTo) head.push("In-Reply-To: " + o.inReplyTo);
  if (o.references) head.push("References: " + o.references);
  var body;
  if (!o.html && !(o.files || []).length) {
    body = textPart("text/plain", o.text);
  } else {
    var alt = "alt" + Utilities.getUuid().replace(/-/g, "");
    var mix = "mix" + Utilities.getUuid().replace(/-/g, "");
    var inner = "Content-Type: multipart/alternative; boundary=" + alt + "\r\n\r\n" +
      "--" + alt + "\r\n" + textPart("text/plain", o.text) + "\r\n" +
      "--" + alt + "\r\n" + textPart("text/html", o.html || "") + "\r\n" +
      "--" + alt + "--";
    body = "Content-Type: multipart/mixed; boundary=" + mix + "\r\n\r\n" +
      "--" + mix + "\r\n" + inner + "\r\n";
    (o.files || []).forEach(function (f) {
      var name = encodeHeader(f.name).replace(/"/g, "");
      body += "--" + mix + "\r\nContent-Type: " + (f.type || "application/octet-stream") +
        '; name="' + name + '"\r\nContent-Disposition: attachment; filename="' + name +
        '"\r\nContent-Transfer-Encoding: base64\r\n\r\n' + wrap76(f.data) + "\r\n";
    });
    body += "--" + mix + "--";
  }
  return Utilities.base64EncodeWebSafe(head.join("\r\n") + "\r\n" + body);
}

function markThreadRead(g, threadId, archive) {
  g.Users.Threads.modify(
    { removeLabelIds: archive ? ["UNREAD", "INBOX"] : ["UNREAD"] },
    "me",
    threadId
  );
}

// Replies written on the desk: send them (or save as Gmail drafts).
function outbox() {
  var items = rpc("desk_outbox_take", {
    p_token: TOKEN,
    p_account: Session.getActiveUser().getEmail(),
  }) || [];
  if (!items.length) return 0;
  var g = api();
  var results = [];
  var sent = 0;
  items.forEach(function (it) {
    try {
      var m;
      try {
        m = g.Users.Messages.get("me", it.msg, { format: "full" });
      } catch (e) {
        throw new Error("Couldn't find that email in Gmail.");
      }
      if (it.mode === "read") {
        markThreadRead(g, m.threadId, false);
      } else if (it.mode === "archive") {
        markThreadRead(g, m.threadId, true);
      } else if (it.mode === "forward" || it.mode === "forward_draft") {
        forwardIt(g, m, it);
        if (it.mode === "forward") sent++;
      } else {
        replyIt(g, m, it);
        if (it.mode !== "draft") {
          markThreadRead(g, m.threadId, false);
          sent++;
        }
      }
      results.push({ id: it.id, ok: true });
    } catch (e) {
      results.push({ id: it.id, ok: false, error: String(e && e.message ? e.message : e) });
    }
  });
  rpc("desk_outbox_done", { p_token: TOKEN, p_results: results });
  return sent || results.length;
}

function replyIt(g, m, it) {
  var me = myEmail();
  var from = hdr(m, "Reply-To") || hdr(m, "From");
  var to = splitAddresses(from);
  var cc = [];
  if (it.all) {
    to = to.concat(splitAddresses(hdr(m, "To")));
    cc = splitAddresses(hdr(m, "Cc"));
  }
  // Replying to your own email: it goes back to whoever you wrote to.
  if (emailOf(hdr(m, "From")) === me) to = splitAddresses(hdr(m, "To")).concat(it.all ? to : []);
  to = uniqueAddresses(to, [me]);
  cc = uniqueAddresses(cc.concat(splitAddresses(it.cc)), [me].concat(to.map(emailOf)));
  if (!to.length) throw new Error("Couldn't work out who to reply to.");
  var subject = hdr(m, "Subject");
  if (!/^re:/i.test(subject)) subject = "Re: " + subject;
  var id = hdr(m, "Message-ID");
  var raw = mime({
    to: to,
    cc: cc,
    subject: subject,
    inReplyTo: id,
    references: (hdr(m, "References") + " " + id).trim(),
    text: it.body,
  });
  var msg = { raw: raw, threadId: m.threadId };
  if (it.mode === "draft") g.Users.Drafts.create({ message: msg }, "me");
  else g.Users.Messages.send(msg, "me");
}

// Forward: your note on top, then the whole email (with its attachments).
function forwardIt(g, m, it) {
  var esc = function (t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  };
  var b = parts(m);
  var head = "---------- Forwarded message ---------\n" +
    "From: " + hdr(m, "From") + "\n" +
    "Date: " + hdr(m, "Date") + "\n" +
    "Subject: " + hdr(m, "Subject") + "\n" +
    "To: " + hdr(m, "To") + "\n";
  var note = it.body ? it.body + "\n\n" : "";
  var original = b.html || "<div>" + esc(b.text).replace(/\n/g, "<br>") + "</div>";
  var html = (it.body ? "<div>" + esc(it.body).replace(/\n/g, "<br>") + "</div><br>" : "") +
    "<div>" + esc(head).replace(/\n/g, "<br>") + "</div><br>" + original;
  var subject = /^fwd?:/i.test(hdr(m, "Subject")) ? hdr(m, "Subject") : "Fwd: " + hdr(m, "Subject");
  var files = b.files.map(function (p) {
    var data = p.body.data || g.Users.Messages.Attachments.get("me", m.id, p.body.attachmentId).data;
    return {
      name: p.filename,
      type: p.mimeType,
      data: Utilities.base64Encode(bytesOf(data) || []),
    };
  });
  var to = uniqueAddresses(splitAddresses(it.to), []);
  if (!to.length) throw new Error("Who should this go to?");
  var raw = mime({
    to: to,
    cc: uniqueAddresses(splitAddresses(it.cc), to.map(emailOf)),
    subject: subject,
    text: note + head + "\n" + (b.text || bodyText(b.html, "")),
    html: html,
    files: files,
  });
  if (it.mode === "forward_draft") g.Users.Drafts.create({ message: { raw: raw } }, "me");
  else g.Users.Messages.send({ raw: raw }, "me");
}

// The email as readable text. Gmail's own plain version of an HTML-only
// email runs paragraphs together ("year.So on…"), so HTML is turned into
// text here: a new line for every paragraph, line break, row and list item.
function bodyText(html, plain) {
  html = html || "";
  var text;
  if (/<(p|div|br|table|tr|li|h[1-6])[\s>\/]/i.test(html)) {
    text = html
      .replace(/<(head|style|script|title)[\s\S]*?<\/\1>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      // Links keep their words: [Read the terms](https://…). Images go.
      .replace(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, function (_, href, inner) {
        var t = inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        if (!t) return "";
        href = href.replace(/&amp;/g, "&");
        if (!/^https?:/i.test(href)) return t;
        return "[" + t.replace(/[\[\]]/g, "") + "](" + href.replace(/[\s)]/g, encodeURIComponent) + ")";
      })
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<\/li>/gi, "\n")
      .replace(/<\/(p|div|tr|h[1-6]|table|blockquote|ul|ol|section|center)>/gi, "\n\n")
      .replace(/<(p|div|tr|h[1-6]|table|blockquote|ul|ol|section|center)[^>]*>/gi, "\n")
      .replace(/<\/t[dh]>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
      .replace(/&ldquo;|&rdquo;/gi, '"')
      .replace(/&ndash;/gi, "–")
      .replace(/&mdash;/gi, "—")
      .replace(/&hellip;/gi, "…")
      .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
      .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
      .replace(/[\u200b-\u200d\u034f\ufeff]/g, "");
  } else {
    text = plain || "";
  }
  return text
    .replace(/\r/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Unread inbox threads: one list call, then one call per thread (the Gmail
// API allows about a billion of these a day; GmailApp allowed far fewer).
function emails() {
  var g = api();
  var out = [];
  var me = myEmail();
  var list = gmailCall(function () { return g.Users.Threads.list("me", { q: "in:inbox is:unread", maxResults: 60 }); });
  var cache = CacheService.getScriptCache();
  (list.threads || []).forEach(function (ts) {
    // A thread that hasn't changed since last time comes from the cache, so
    // Google is only asked about new or changed threads (Gmail allows a
    // limited amount a minute).
    var key = "t:" + ts.id + ":" + ts.historyId;
    var kept = cache.get(key);
    if (kept) {
      if (kept !== "-") out.push(JSON.parse(kept));
      return;
    }
    var item = oneThread(g, ts.id, me);
    var json = item ? JSON.stringify(item) : "-";
    if (json.length < 95000) cache.put(key, json, 6 * 3600);
    if (item) out.push(item);
  });
  return out;
}

// Gmail says "Quota exceeded" when asked too much in one minute: wait and
// ask again (up to about a minute and a half in all).
function gmailCall(fn) {
  for (var i = 0; ; i++) {
    try {
      return fn();
    } catch (e) {
      if (i >= 3 || !/quota|rate limit|too many/i.test(String(e && e.message))) throw e;
      Utilities.sleep(15000 * (i + 1));
    }
  }
}

function oneThread(g, id, me) {
    var t = gmailCall(function () { return g.Users.Threads.get("me", id, { format: "full" }); });
    // You've already replied (from your phone, another app…): mark it read
    // and leave it off the desk.
    // Drafts don't count: only a reply that was really sent.
    var real = (t.messages || []).filter(function (m) { return !hasLabel(m, "DRAFT"); });
    var last = real[real.length - 1];
    if (me && last && String(hdr(last, "From")).toLowerCase().indexOf(me) >= 0) {
      markThreadRead(g, t.id, false);
      return null;
    }
    var unread = real.filter(function (m) { return hasLabel(m, "UNREAD"); });
    if (!unread.length) return null;
    var m = unread[unread.length - 1];
    var from = hdr(m, "From");
    var match = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
    var newest = parts(m);
    return {
      id: m.id,
      thread: t.id,
      fromName: match ? match[1].trim() : "",
      fromEmail: match ? match[2].trim() : from.trim(),
      subject: hdr(m, "Subject"),
      snippet: (newest.text || bodyText(newest.html, "")).replace(/\s+/g, " ").slice(0, 500),
      unread: unread.length,
      at: new Date(Number(m.internalDate)).toISOString(),
      url: "https://mail.google.com/mail/u/0/#inbox/" + t.id,
      // The whole of each unread message (up to 5), so you can read them on
      // your desk.
      messages: unread.slice(-5).map(function (u, i, list) {
        var b = u === m ? newest : parts(u);
        var msg = {
          from: hdr(u, "From"),
          at: new Date(Number(u.internalDate)).toISOString(),
          body: bodyText(b.html, b.text).slice(0, 20000),
        };
        // The newest one as Gmail shows it (logos, headings, layout).
        if (i === list.length - 1 && /<[a-z]/i.test(b.html) && b.html.length <= 150000)
          msg.html = b.html;
        return msg;
      }),
    };
}

function events() {
  var now = new Date();
  var from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var to = new Date(from.getTime() + 8 * 24 * 3600 * 1000);
  var out = [];
  CalendarApp.getDefaultCalendar().getEvents(from, to).forEach(function (ev) {
    var status = ev.getMyStatus();
    if (status === CalendarApp.GuestStatus.NO) return;
    var s = ev.getStartTime();
    out.push({
      id: ev.getId() + "@" + s.getTime(),
      title: ev.getTitle(),
      start: s.toISOString(),
      end: ev.getEndTime().toISOString(),
      allDay: ev.isAllDayEvent(),
      location: ev.getLocation(),
      url: "https://calendar.google.com/calendar/r/day/" +
        s.getFullYear() + "/" + (s.getMonth() + 1) + "/" + s.getDate(),
    });
  });
  return out;
}

// Searches the desk's Assistant asked for (8 Dec 2026): all of Gmail (not
// just unread) and the calendar from 6 months ago to 2 months ahead.
function lookups() {
  var asks = rpc("desk_lookup_take", { p_token: TOKEN }) || [];
  if (!asks.length) return;
  var out = asks.map(function (a) {
    try {
      return { id: a.id, emails: searchMail(a.query), events: searchCalendar(a.query) };
    } catch (e) {
      return { id: a.id, error: String(e && e.message ? e.message : e) };
    }
  });
  rpc("desk_lookup_done", { p_token: TOKEN, p_results: out });
}

// An extra inbox (0307): only answers Lana's Gmail searches.
function contextTick() {
  try {
    api();
    var asks = rpc("desk_context_take", { p_token: TOKEN, p_account: Session.getActiveUser().getEmail() }) || [];
    if (!asks.length) return;
    var out = asks.map(function (a) {
      try {
        return { id: a.id, emails: searchMail(a.query) };
      } catch (e) {
        return { id: a.id, error: String(e && e.message ? e.message : e) };
      }
    });
    rpc("desk_context_done", { p_token: TOKEN, p_results: out });
  } catch (e) {
    try {
      rpc("desk_context_error", { p_token: TOKEN, p_error: String(e && e.message ? e.message : e) });
    } catch (e2) {}
    throw e;
  }
}

// Events Lana lined up and you pressed Send on (9 Dec 2026): made in your
// own calendar, inviting the guests (Google emails them the invite).
function calendarOut() {
  var items = rpc("desk_calendar_take", { p_token: TOKEN }) || [];
  if (!items.length) return 0;
  var cal = CalendarApp.getDefaultCalendar();
  var out = items.map(function (it) {
    try {
      var opts = { description: it.details || "", location: it.location || "" };
      if (it.guests && it.guests.length) {
        opts.guests = it.guests.join(",");
        opts.sendInvites = true;
      }
      var ev, s;
      if (it.day) {
        var p = String(it.day).split("-");
        s = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
        ev = cal.createAllDayEvent(it.title, s, opts);
      } else {
        s = new Date(it.start);
        ev = cal.createEvent(it.title, s, new Date(it.end), opts);
      }
      return {
        id: it.id,
        url: "https://calendar.google.com/calendar/r/day/" +
          s.getFullYear() + "/" + (s.getMonth() + 1) + "/" + s.getDate(),
        event: ev.getId(),
      };
    } catch (e) {
      return { id: it.id, error: String(e && e.message ? e.message : e) };
    }
  });
  rpc("desk_calendar_done", { p_token: TOKEN, p_results: out });
  return out.length;
}

function searchMail(query) {
  var words = String(query).split(/\s+/).filter(String);
  var list = function (q) {
    return (api().Users.Messages.list("me", { q: q + " -in:spam", maxResults: 15 }).messages || []);
  };
  var found = list(words.join(" "));
  // Nothing with every word (a typo in a name, say): any of them.
  if (found.length < 3 && words.length > 1) {
    var seen = {};
    found.forEach(function (m) { seen[m.id] = true; });
    list("{" + words.join(" ") + "}").forEach(function (m) {
      if (!seen[m.id] && found.length < 15) found.push(m);
    });
  }
  var me = myEmail();
  return found.map(function (f) {
    var m = api().Users.Messages.get("me", f.id, {
      format: "metadata",
      metadataHeaders: ["From", "To", "Subject", "Date"],
    });
    var from = hdr(m, "From");
    return {
      from: from,
      to: hdr(m, "To"),
      subject: hdr(m, "Subject"),
      date: new Date(Number(m.internalDate)).toISOString(),
      snippet: String(m.snippet || "").slice(0, 300),
      mine: (m.labelIds || []).indexOf("SENT") >= 0 || (me && from.toLowerCase().indexOf(me) >= 0),
      url: "https://mail.google.com/mail/?authuser=" + encodeURIComponent(myEmail()) + "#all/" + m.threadId,
    };
  }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
}

function searchCalendar(query) {
  var now = new Date();
  var from = new Date(now.getTime() - 183 * 24 * 3600 * 1000);
  var to = new Date(now.getTime() + 61 * 24 * 3600 * 1000);
  var seen = {};
  var out = [];
  String(query).split(/\s+/).filter(String).forEach(function (w) {
    CalendarApp.getDefaultCalendar().getEvents(from, to, { search: w }).forEach(function (ev) {
      var s = ev.getStartTime();
      var id = ev.getId() + "@" + s.getTime();
      if (seen[id] || out.length >= 20) return;
      seen[id] = true;
      out.push({ title: ev.getTitle(), start: s.toISOString(), location: ev.getLocation() });
    });
  });
  return out.sort(function (a, b) { return a.start < b.start ? 1 : -1; });
}

function post(body) {
  body.p_token = TOKEN;
  body.p_version = VERSION;
  body.p_account = Session.getActiveUser().getEmail();
  rpc("desk_sync", body);
}

function rpc(name, body) {
  var res = UrlFetchApp.fetch(HUB + "/rest/v1/rpc/" + name, {
    method: "post",
    contentType: "application/json",
    headers: { apikey: KEY },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300)
    throw new Error("Hub said " + res.getResponseCode() + ": " + res.getContentText());
  var text = res.getContentText();
  return text ? JSON.parse(text) : null;
}
`;

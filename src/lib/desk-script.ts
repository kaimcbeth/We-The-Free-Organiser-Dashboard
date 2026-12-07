// My Desk (0273): the Google Apps Script Kai pastes into script.google.com
// while signed in as kai@activism.wtf. Every 5 minutes it posts his unread
// inbox (newest unread message per thread) and the next 7 days of his
// calendar to desk_sync. Every minute it sends replies written on the desk
// (desk_outbox, 0277) from his Gmail. No Google Cloud app, no Workspace admin.

export const DESK_SCRIPT_VERSION = "2026-12-07g";

export function deskScript({
  url,
  apiKey,
  token,
}: {
  url: string;
  apiKey: string;
  token: string;
}) {
  return `// Movement Hub: My Desk (version ${DESK_SCRIPT_VERSION})
// Sends your unread inbox and the next 7 days of your calendar to your desk
// in the Hub every 5 minutes, and every minute sends the email replies you
// wrote on your desk from your Gmail. Only you can see them there.
// First time (and after each update): choose "start" in the menu above and
// press Run, then allow it.

var HUB = ${JSON.stringify(url)};
var KEY = ${JSON.stringify(apiKey)};
var TOKEN = ${JSON.stringify(token)};
var VERSION = ${JSON.stringify(DESK_SCRIPT_VERSION)};

function start() {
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

// Every minute: send any replies waiting on the desk; refresh the inbox
// after sending, or every 5 minutes.
function tick() {
  var sent = 0;
  try {
    sent = outbox();
  } catch (e) {
    // The outbox needs the Hub's email_replies.sql; keep syncing without it.
  }
  var props = PropertiesService.getScriptProperties();
  var last = Number(props.getProperty("lastSync") || 0);
  if (sent > 0 || Date.now() - last > 4.5 * 60 * 1000) sync();
}

function sync() {
  try {
    post({ p_emails: emails(), p_events: events() });
    PropertiesService.getScriptProperties().setProperty("lastSync", String(Date.now()));
  } catch (e) {
    post({ p_error: String(e && e.message ? e.message : e) });
    throw e;
  }
}

// Replies written on the desk: send them (or save as Gmail drafts).
function outbox() {
  var items = rpc("desk_outbox_take", {
    p_token: TOKEN,
    p_account: Session.getActiveUser().getEmail(),
  }) || [];
  if (!items.length) return 0;
  var results = [];
  var sent = 0;
  items.forEach(function (it) {
    try {
      var m = GmailApp.getMessageById(it.msg);
      if (!m) throw new Error("Couldn't find that email in Gmail.");
      if (it.mode === "read") {
        m.getThread().markRead();
      } else if (it.mode === "archive") {
        m.getThread().markRead().moveToArchive();
      } else if (it.mode === "forward" || it.mode === "forward_draft") {
        forwardIt(m, it);
        if (it.mode === "forward") sent++;
      } else {
        var opts = it.cc ? { cc: it.cc } : {};
        if (it.mode === "draft") {
          if (it.all) m.createDraftReplyAll(it.body, opts);
          else m.createDraftReply(it.body, opts);
        } else {
          if (it.all) m.replyAll(it.body, opts);
          else m.reply(it.body, opts);
          m.getThread().markRead();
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

// Forward: your note on top, then the whole email (with its attachments).
function forwardIt(m, it) {
  var esc = function (t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  };
  var head = "---------- Forwarded message ---------\\n" +
    "From: " + m.getFrom() + "\\n" +
    "Date: " + m.getDate() + "\\n" +
    "Subject: " + m.getSubject() + "\\n" +
    "To: " + m.getTo() + "\\n";
  var note = it.body ? it.body + "\\n\\n" : "";
  var html = (it.body ? "<div>" + esc(it.body).replace(/\\n/g, "<br>") + "</div><br>" : "") +
    "<div>" + esc(head).replace(/\\n/g, "<br>") + "</div><br>" + m.getBody();
  var subject = /^fwd?:/i.test(m.getSubject()) ? m.getSubject() : "Fwd: " + m.getSubject();
  var opts = { htmlBody: html, attachments: m.getAttachments() };
  if (it.cc) opts.cc = it.cc;
  var text = note + head + "\\n" + m.getPlainBody();
  if (it.mode === "forward_draft") GmailApp.createDraft(it.to, subject, text, opts);
  else GmailApp.sendEmail(it.to, subject, text, opts);
}

// The email as readable text. Gmail's own plain version of an HTML-only
// email runs paragraphs together ("year.So on…"), so HTML is turned into
// text here: a new line for every paragraph, line break, row and list item.
function bodyText(u) {
  var html = u.getBody() || "";
  var text;
  if (/<(p|div|br|table|tr|li|h[1-6])[\\s>\\/]/i.test(html)) {
    text = html
      .replace(/<(head|style|script|title)[\\s\\S]*?<\\/\\1>/gi, "")
      .replace(/<!--[\\s\\S]*?-->/g, "")
      // Links keep their words: [Read the terms](https://…). Images go.
      .replace(/<a\\b[^>]*?href\\s*=\\s*["']([^"']+)["'][^>]*>([\\s\\S]*?)<\\/a>/gi, function (_, href, inner) {
        var t = inner.replace(/<[^>]+>/g, "").replace(/\\s+/g, " ").trim();
        if (!t) return "";
        href = href.replace(/&amp;/g, "&");
        if (!/^https?:/i.test(href)) return t;
        return "[" + t.replace(/[\\[\\]]/g, "") + "](" + href.replace(/[\\s)]/g, encodeURIComponent) + ")";
      })
      .replace(/<br\\s*\\/?>/gi, "\\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<\\/li>/gi, "\\n")
      .replace(/<\\/(p|div|tr|h[1-6]|table|blockquote|ul|ol|section|center)>/gi, "\\n\\n")
      .replace(/<(p|div|tr|h[1-6]|table|blockquote|ul|ol|section|center)[^>]*>/gi, "\\n")
      .replace(/<\\/t[dh]>/gi, " ")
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
      .replace(/&#(\\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
      .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
      .replace(/[\\u200b-\\u200d\\u034f\\ufeff]/g, "");
  } else {
    text = u.getPlainBody() || "";
  }
  return text
    .replace(/\\r/g, "")
    .replace(/[ \\t\\u00a0]+/g, " ")
    .replace(/ *\\n */g, "\\n")
    .replace(/\\n{3,}/g, "\\n\\n")
    .trim();
}

function emails() {
  var out = [];
  var me = String(Session.getActiveUser().getEmail() || "").toLowerCase();
  var threads = GmailApp.search("in:inbox is:unread", 0, 60);
  threads.forEach(function (t) {
    var all = t.getMessages();
    // You've already replied (from your phone, another app…): mark it read
    // and leave it off the desk.
    // Drafts don't count: only a reply that was really sent.
    var real = all.filter(function (m) { return !m.isDraft(); });
    var last = real[real.length - 1];
    if (me && last && String(last.getFrom()).toLowerCase().indexOf(me) >= 0) {
      t.markRead();
      return;
    }
    var unread = real.filter(function (m) { return m.isUnread(); });
    if (!unread.length) return;
    var m = unread[unread.length - 1];
    var from = m.getFrom();
    var match = from.match(/^\\s*"?([^"<]*?)"?\\s*<([^>]+)>/);
    out.push({
      id: m.getId(),
      thread: t.getId(),
      fromName: match ? match[1].trim() : "",
      fromEmail: match ? match[2].trim() : from.trim(),
      subject: m.getSubject(),
      snippet: m.getPlainBody().replace(/\\s+/g, " ").slice(0, 500),
      unread: unread.length,
      at: m.getDate().toISOString(),
      url: "https://mail.google.com/mail/u/0/#inbox/" + t.getId(),
      // The whole of each unread message (up to 5), so you can read them on
      // your desk.
      messages: unread.slice(-5).map(function (u, i, list) {
        var msg = {
          from: u.getFrom(),
          at: u.getDate().toISOString(),
          body: bodyText(u).slice(0, 20000),
        };
        // The newest one as Gmail shows it (logos, headings, layout).
        if (i === list.length - 1) {
          var html = u.getBody() || "";
          if (/<[a-z]/i.test(html) && html.length <= 150000) msg.html = html;
        }
        return msg;
      }),
    });
  });
  return out;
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
}

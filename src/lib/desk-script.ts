// My desk (0273): the Google Apps Script Kai pastes into script.google.com
// while signed in as kai@activism.wtf. Every 5 minutes it posts his unread
// inbox (newest unread message per thread) and the next 7 days of his
// calendar to desk_sync. Every minute it sends replies written on the desk
// (desk_outbox, 0277) from his Gmail. No Google Cloud app, no Workspace admin.

export const DESK_SCRIPT_VERSION = "2026-12-07b";

export function deskScript({
  url,
  apiKey,
  token,
}: {
  url: string;
  apiKey: string;
  token: string;
}) {
  return `// Movement Hub: My desk (version ${DESK_SCRIPT_VERSION})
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
  var items = rpc("desk_outbox_take", { p_token: TOKEN }) || [];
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
      } else if (it.mode === "draft") {
        if (it.all) m.createDraftReplyAll(it.body);
        else m.createDraftReply(it.body);
      } else {
        if (it.all) m.replyAll(it.body);
        else m.reply(it.body);
        m.getThread().markRead();
        sent++;
      }
      results.push({ id: it.id, ok: true });
    } catch (e) {
      results.push({ id: it.id, ok: false, error: String(e && e.message ? e.message : e) });
    }
  });
  rpc("desk_outbox_done", { p_token: TOKEN, p_results: results });
  return sent || results.length;
}

function emails() {
  var out = [];
  var threads = GmailApp.search("in:inbox is:unread", 0, 60);
  threads.forEach(function (t) {
    var unread = t.getMessages().filter(function (m) { return m.isUnread(); });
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
      messages: unread.slice(-5).map(function (u) {
        return {
          from: u.getFrom(),
          at: u.getDate().toISOString(),
          body: u.getPlainBody().replace(/\\r/g, "").replace(/\\n{3,}/g, "\\n\\n").slice(0, 20000),
        };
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

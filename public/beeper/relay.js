// We The Free Labs ↔ Beeper helper (Organiser chats). Runs on the Mac where
// Beeper Desktop is open, every 15 seconds via a LaunchAgent, with macOS's
// own JavaScript (osascript -l JavaScript) and curl: nothing to install.
//
// Each run: reads Beeper's chat list, sends it to the Hub, fetches recent
// messages for chats marked as organiser chats, and sends replies written
// in the Hub. The Beeper token stays in this Mac's Keychain; the Hub only
// gets chat titles (and messages for organiser chats).
//
// Installed by /beeper/install.sh. Remove with:
//   curl -fsSL https://we-the-free-labs.vercel.app/beeper/install.sh | bash -s uninstall

ObjC.import("Foundation");
var VERSION = "2026-12-21a";
var STARTED = Date.now();
function elapsed() {
  return Date.now() - STARTED;
}
var app = Application.currentApplication();
app.includeStandardAdditions = true;

var HOME = $.NSHomeDirectory().js;
var DIR = HOME + "/Library/Application Support/WTF Hub";
var BEEPER = "http://127.0.0.1:23373";
var HUB = "https://we-the-free-labs.vercel.app";

function sh(cmd) {
  return app.doShellScript(cmd, { alteringLineEndings: false });
}
function q(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}
function readFile(path) {
  var s = $.NSString.stringWithContentsOfFileEncodingError(
    path,
    $.NSUTF8StringEncoding,
    null,
  );
  return s.isNil() ? null : s.js;
}
function writeFile(path, text) {
  $.NSString.alloc
    .initWithUTF8String(text)
    .writeToFileAtomicallyEncodingError(path, true, $.NSUTF8StringEncoding, null);
  sh("chmod 600 " + q(path));
}

// One HTTP request through curl. Headers and body go through files so the
// tokens never appear in the process list.
function http(method, url, headers, body) {
  var hfile = DIR + "/.h";
  var bfile = DIR + "/.b";
  writeFile(hfile, headers.join("\n") + "\n");
  var cmd =
    "curl -sS -m 25 -X " + method + " -H @" + q(hfile) + " -w '\\n%{http_code}' ";
  if (body !== undefined) {
    writeFile(bfile, JSON.stringify(body));
    cmd += "--data-binary @" + q(bfile) + " ";
  }
  cmd += q(url);
  var out;
  try {
    out = sh(cmd + " 2>&1");
  } catch (e) {
    return { status: 0, text: String(e.message || e) };
  } finally {
    try {
      sh("rm -f " + q(hfile) + " " + q(bfile));
    } catch (e) {}
  }
  var i = out.lastIndexOf("\n");
  return { status: Number(out.slice(i + 1)) || 0, text: out.slice(0, i) };
}

// A photo as base64 JPEG, at most 1000 px, or null.
function shrink(a, auth) {
  var src = a.srcURL || "";
  var raw = DIR + "/.photo";
  var out = DIR + "/.photo.jpg";
  var hfile = DIR + "/.h";
  try {
    var path;
    if (/^file:\/\//.test(src)) {
      path = decodeURIComponent(src.replace(/^file:\/\//, ""));
    } else {
      var url = a.id || src;
      if (!url) return null;
      writeFile(hfile, auth.join("\n") + "\n");
      var target = /^(mxc|localmxc|file):/.test(url)
        ? BEEPER + "/v1/assets/serve?url=" + encodeURIComponent(url)
        : url;
      sh(
        "curl -sS -f -m 30 " +
          (/^https?:\/\/127\.0\.0\.1/.test(target) ? "-H @" + q(hfile) + " " : "") +
          "-o " + q(raw) + " " + q(target),
      );
      path = raw;
    }
    sh("sips -s format jpeg -s formatOptions 70 -Z 1000 " + q(path) + " --out " + q(out) + " >/dev/null 2>&1");
    var b64 = sh("base64 -i " + q(out)).replace(/\s+/g, "");
    return b64.length > 0 && b64.length <= 600000 ? b64 : null;
  } catch (e) {
    return null;
  } finally {
    try {
      sh("rm -f " + q(raw) + " " + q(out) + " " + q(hfile));
    } catch (e) {}
  }
}

// Community stats (0295): for the group chats picked on Chats → Stats, count
// messages. Only each message's id, time and sender id go to the Hub (never
// the text). New messages first, then history back to 90 days, a few pages a
// run so each run stays short. Does nothing until the Hub has 0295.
function countStats(hub, beeper, link) {
  var want;
  try {
    want = hub("beeper_stats_want", { p_token: link });
  } catch (e) {
    return;
  }
  if (!want || !want.length) return;
  var MAX_PAGES = 8;
  var pages = 0;
  var rows = [];
  var done = [];
  var ms = function (t) {
    return Date.parse(t) || 0;
  };
  var get = function (chat, cursor) {
    pages++;
    return (
      beeper(
        "GET",
        "/v1/chats/" +
          encodeURIComponent(chat) +
          "/messages" +
          (cursor ? "?cursor=" + encodeURIComponent(cursor) + "&direction=before" : ""),
      ) || {}
    );
  };
  want.forEach(function (w) {
    if (pages >= MAX_PAGES) return;
    var d = { chat: w.chat, newest: null };
    var since = ms(w.since);
    var until = ms(w.until);
    var add = function (items, from) {
      var oldest = Infinity;
      items.forEach(function (m) {
        var t = ms(m.timestamp);
        if (!t) return;
        if (t < oldest) oldest = t;
        if (t < from || m.isHidden || m.isDeleted) return;
        rows.push({ c: w.chat, id: m.id, t: m.timestamp, s: m.senderID || null, me: !!m.isSender });
        if (!d.newest || t > ms(d.newest)) d.newest = m.timestamp;
      });
      return oldest;
    };
    try {
      // New messages: newest pages until one reaches what's already counted.
      var cursor = null;
      var reached = false;
      for (var i = 0; i < 3 && pages < MAX_PAGES; i++) {
        var page = get(w.chat, cursor);
        var oldest = add(page.items || [], since);
        cursor = page.oldestCursor || null;
        if (oldest <= since || !page.hasMore || !cursor) {
          reached = true;
          break;
        }
      }
      if (!reached && cursor) {
        // Away too long: go back from here to the old newest on later runs.
        d.reback = true;
        d.cursor = cursor;
      } else if (w.back && pages < MAX_PAGES) {
        // History, carrying on from where the last run stopped.
        var bc = w.cursor || null;
        for (var j = 0; j < 4 && pages < MAX_PAGES; j++) {
          var p = get(w.chat, bc);
          var old = add(p.items || [], until);
          bc = p.oldestCursor || bc;
          if (old < until || !p.hasMore || !p.oldestCursor) {
            d.backDone = true;
            break;
          }
        }
        d.cursor = bc;
      }
    } catch (e) {}
    done.push(d);
  });
  for (var k = 0; k < rows.length || k === 0; k += 500) {
    hub("beeper_stats_save", {
      p_token: link,
      p_rows: rows.slice(k, k + 500),
      p_done: k + 500 >= rows.length ? done : [],
    });
  }
}

// Keeps itself up to date: once an hour it fetches the latest helper from
// the Hub and swaps it in for the next run (8 Dec 2026, so a fix never needs
// the install line again).
function selfUpdate() {
  var stamp = DIR + "/.update-check";
  var last = Number(readFile(stamp) || 0);
  if (Date.now() - last < 3600e3) return;
  writeFile(stamp, String(Date.now()));
  var tmp = DIR + "/.relay-new.js";
  try {
    sh("curl -sS -f -m 20 -o " + q(tmp) + " " + q(HUB + "/beeper/relay.js"));
    var code = readFile(tmp) || "";
    var m = code.match(/var VERSION = "([^"]+)"/);
    if (m && m[1] !== VERSION && code.indexOf("function run()") > 0) {
      sh("mv -f " + q(tmp) + " " + q(DIR + "/relay.js"));
    }
  } catch (e) {}
  try {
    sh("rm -f " + q(tmp));
  } catch (e) {}
}

// Beeper refused the token (cancelled or expired): ask for a new one in a
// pop-up, at most every 2 hours, instead of needing Terminal (Kai, 21 Dec
// 2026: "it should be much easier every time"). Gives up after 100 s so the
// 150 s watchdog never cuts it off.
function askForToken() {
  var stamp = DIR + "/token-asked.txt";
  var last = Number(readFile(stamp) || 0);
  if (Date.now() - last < 2 * 3600000) return false;
  writeFile(stamp, String(Date.now()));
  var token = "";
  try {
    app.activate();
    var r = app.displayDialog(
      "Beeper stopped accepting the token that passes your chats to We The Free Labs.\n\n" +
        "In Beeper: Settings → Integrations → Approved connections → +. " +
        'Turn on "Allow sensitive actions", copy the new token and paste it here.',
      {
        withTitle: "We The Free Labs",
        defaultAnswer: "",
        hiddenAnswer: true,
        buttons: ["Not now", "Save"],
        defaultButton: "Save",
        cancelButton: "Not now",
        givingUpAfter: 100,
      },
    );
    token = String(r.textReturned || "").trim();
  } catch (e) {
    return false; // Not now, or no screen to show it on
  }
  if (!token) return false;
  sh("security add-generic-password -U -s 'WTF Hub Beeper' -a beeper -w " + q(token));
  return true;
}

function main() {
  var config = JSON.parse(readFile(DIR + "/config.json") || "{}");
  if (!config.link) return "No config: run the installer again.";
  var hub = function (fn, args) {
    var r = http(
      "POST",
      config.supabaseUrl + "/rest/v1/rpc/" + fn,
      ["apikey: " + config.key, "Content-Type: application/json"],
      args,
    );
    if (r.status < 200 || r.status >= 300)
      throw new Error("Hub " + r.status + ": " + r.text.slice(0, 200));
    return r.text ? JSON.parse(r.text) : null;
  };

  var token = "";
  try {
    token = sh("security find-generic-password -s 'WTF Hub Beeper' -w").trim();
  } catch (e) {}
  if (!token) {
    hub("beeper_status", {
      p_token: config.link,
      p_ok: false,
      p_error: "No Beeper token saved on this Mac. Run the installer again.",
    });
    return "no token";
  }
  var auth = ["Authorization: Bearer " + token, "Content-Type: application/json"];
  var beeper = function (method, path, body) {
    var r = http(method, BEEPER + path, auth, body);
    if (r.status === 0) throw new Error("Beeper isn't open (or its API is off).");
    if (r.status === 401 || r.status === 403)
      throw new Error("Beeper said the token isn't allowed (" + r.status + ").");
    if (r.status < 200 || r.status >= 300)
      throw new Error("Beeper " + r.status + ": " + r.text.slice(0, 200));
    return r.text ? JSON.parse(r.text) : null;
  };

  // Group members for @-tagging from the Hub (ids as in matrix.to mentions).
  var people = function (c) {
    var items = (c.participants && c.participants.items) || [];
    return items
      .filter(function (u) {
        return u && u.id && !u.isSelf && (u.fullName || u.username);
      })
      .map(function (u) {
        return { id: u.id, name: u.fullName || u.username };
      });
  };
  var byId = {};

  var chats;
  try {
    var list = beeper("GET", "/v1/chats?limit=100");
    chats = (list.items || [])
      .filter(function (c) {
        return !c.merge; // merged chats hold no messages; their members are listed too
      })
      .map(function (c) {
        var p = c.preview;
        return (byId[c.id] = {
          id: c.id,
          accountID: c.accountID,
          network: c.network,
          title: c.title,
          type: c.type,
          lastActivity: c.lastActivity || null,
          unreadCount: c.unreadCount || 0,
          participants: people(c),
          preview: p
            ? {
                text: p.text || (p.attachments && p.attachments.length ? "📎 Attachment" : ""),
                isSender: !!p.isSender,
                timestamp: p.timestamp,
              }
            : null,
        });
      });
  } catch (e) {
    hub("beeper_status", { p_token: config.link, p_ok: false, p_error: String(e.message) });
    if (/token isn't allowed/.test(e.message) && askForToken())
      return "New token saved; the next run uses it.";
    return String(e.message);
  }
  hub("beeper_status", { p_token: config.link, p_ok: true, p_error: null });

  // The same person's personal desk (0309, Kai 9 Dec 2026): every chat goes
  // to it too, under its own link code, and it sorts them itself.
  var extra = [];
  try {
    extra = hub("beeper_extra_links", { p_token: config.link }) || [];
  } catch (e) {}
  extra.forEach(function (l) {
    try {
      hub("beeper_status", { p_token: l, p_ok: true, p_error: null });
    } catch (e) {}
  });
  // Which link the messages being read now belong to (for their photos).
  var curLink = config.link;

  // Reactions as [{key: "😂", n: 5}] (custom emoji pictures are left off).
  var reactionsOf = function (m) {
    var counts = {};
    var order = [];
    (m.reactions || []).forEach(function (r) {
      var key = r.reactionKey;
      if (!key || r.imgURL || /^(mxc|https?):/.test(key) || key.length > 16) return;
      if (!counts[key]) order.push(key);
      counts[key] = (counts[key] || 0) + 1;
    });
    return order.map(function (k) {
      return { key: k, n: counts[k] };
    });
  };
  var photos = [];
  var fetched = {};

  // Full member lists only every 6 hours per chat (Discord servers have
  // thousands, and asking every run made opening a chat slow).
  var partPath = DIR + "/participants-at.json";
  var partAt = {};
  try {
    partAt = JSON.parse(readFile(partPath) || "{}");
  } catch (e) {}

  var toMsg = function (chatID, m, names) {
    return {
      chatID: chatID,
      id: m.id,
      senderName:
        (m.senderName && !/^@[^ ]+:[^ ]+$/.test(m.senderName)
          ? m.senderName
          : names[m.senderID]) ||
        m.senderName ||
        null,
      isSender: !!m.isSender,
      text: m.text || null,
      hasAttachment: !!(m.attachments && m.attachments.length),
      timestamp: m.timestamp,
      replyTo: m.linkedMessageID || null,
      reactions: reactionsOf(m),
      attachments: (m.attachments || []).map(function (a, idx) {
        if (a.type === "img" && !a.isVoiceNote)
          photos.push({ chatID: chatID, id: m.id, idx: idx, a: a, link: curLink });
        return {
          type: a.type,
          name: a.fileName || null,
          w: (a.size && a.size.width) || null,
          h: (a.size && a.size.height) || null,
          gif: !!a.isGif,
          sticker: !!a.isSticker,
        };
      }),
    };
  };
  var namesFor = function (chatID, pending) {
    var listed = byId[chatID];
    var names = {};
    (listed ? listed.participants : []).forEach(function (u) {
      names[u.id] = u.name;
    });
    if (listed && listed.type !== "single" && (partAt[chatID] || 0) < Date.now() - 6 * 3600e3) {
      try {
        var full = beeper(
          "GET",
          "/v1/chats/" + encodeURIComponent(chatID) + "?maxParticipantCount=-1",
        );
        var all = people(full);
        all.forEach(function (u) {
          names[u.id] = u.name;
        });
        partAt[chatID] = Date.now();
        if (all.length) {
          listed.participants = all;
          pending.p_chats.push(listed);
        }
      } catch (e) {}
    }
    return names;
  };
  var live = function (m) {
    return !m.isHidden && !m.isDeleted;
  };

  // What the Hub asked for: replies to send, chats to fetch (just-opened
  // ones first), older messages for a summary.
  var handle = function (res, pending) {
    (res.outbox || []).forEach(function (o) {
      try {
        var msg = { text: o.body || undefined };
        // A photo from the Hub (0308): upload it to Beeper, then send it with
        // the text as its caption.
        if (o.image) {
          var up = beeper("POST", "/v1/assets/upload/base64", {
            content: o.image,
            fileName: o.imageName || "photo.jpg",
            mimeType: "image/jpeg",
          });
          if (!up || !up.uploadID)
            throw new Error((up && up.error) || "Beeper couldn't take the photo.");
          msg.attachment = { uploadID: up.uploadID, type: "image" };
          if (o.w && o.h) msg.attachment.size = { width: o.w, height: o.h };
        }
        beeper("POST", "/v1/chats/" + encodeURIComponent(o.chat) + "/messages", msg);
        pending.p_sent.push({ id: o.id, ok: true });
      } catch (e) {
        pending.p_sent.push({ id: o.id, ok: false, error: String(e.message) });
      }
    });
    (res.want || []).forEach(function (chatID) {
      var fk = curLink + "|" + chatID;
      if (fetched[fk] && Date.now() - fetched[fk] < 20000) return;
      fetched[fk] = Date.now();
      var names = namesFor(chatID, pending);
      try {
        var page = beeper("GET", "/v1/chats/" + encodeURIComponent(chatID) + "/messages");
        (page.items || [])
          .filter(live)
          .sort(function (a, b) {
            return a.timestamp < b.timestamp ? 1 : -1;
          })
          .slice(0, 30)
          .forEach(function (m) {
            pending.p_messages.push(toMsg(chatID, m, names));
          });
      } catch (e) {}
    });
    (res.history || []).forEach(function (h) {
      var since = Date.parse(h.since) || 0;
      var names = namesFor(h.chat, pending);
      var cursor = null;
      try {
        for (var p = 0; p < 10 && elapsed() < 45000; p++) {
          var page = beeper(
            "GET",
            "/v1/chats/" +
              encodeURIComponent(h.chat) +
              "/messages" +
              (cursor ? "?cursor=" + encodeURIComponent(cursor) + "&direction=before" : ""),
          ) || {};
          var oldest = Infinity;
          (page.items || []).forEach(function (m) {
            var t = Date.parse(m.timestamp) || 0;
            if (t < oldest) oldest = t;
            if (live(m) && t >= since) pending.p_messages.push(toMsg(h.chat, m, names));
          });
          cursor = page.oldestCursor || null;
          if (oldest <= since || !page.hasMore || !cursor) break;
        }
      } catch (e) {}
      try {
        hub("beeper_history_done", { p_token: curLink, p_chat: h.chat });
      } catch (e) {}
    });
  };

  var sync = function (pending, link) {
    curLink = link || config.link;
    for (var round = 0; round < 4; round++) {
      pending.p_token = curLink;
      pending.p_version = VERSION;
      var res = hub("beeper_sync", pending);
      pending = { p_chats: [], p_messages: [], p_sent: [] };
      handle(res, pending);
      if (!pending.p_sent.length && !pending.p_messages.length && !pending.p_chats.length) break;
    }
    // Anything left from a 4th round goes with the next call.
    return pending;
  };

  var leftover = sync({ p_chats: chats, p_messages: [], p_sent: [] });
  var extraLeft = {};
  extra.forEach(function (l) {
    try {
      extraLeft[l] = sync({ p_chats: chats, p_messages: [], p_sent: [] }, l);
    } catch (e) {}
  });

  // Photos: a small copy of each (shrunk here with macOS's sips) so they
  // show in the Hub. Just-opened chats come first; as many as fit in the
  // run's time; ones already sent are remembered.
  var donePath = DIR + "/photos-sent.json";
  var done = {};
  try {
    done = JSON.parse(readFile(donePath) || "{}");
  } catch (e) {}
  var sendPhotos = function () {
    var keys = Object.keys(done);
    for (var i = 0; i < photos.length && elapsed() < 40000; i++) {
      var ph = photos[i];
      var key = (ph.link === config.link ? "" : ph.link.slice(0, 8) + "|") + ph.chatID + "|" + ph.id + "|" + ph.idx;
      if (done[key]) continue;
      var data = shrink(ph.a, auth);
      done[key] = 1; // sent, or couldn't open it: don't try every run
      keys.push(key);
      if (!data) continue;
      try {
        hub("beeper_save_media", {
          p_token: ph.link,
          p_media: [{ chatID: ph.chatID, id: ph.id, idx: ph.idx, mime: "image/jpeg", data: data }],
        });
      } catch (e) {
        delete done[key];
        break; // try again next run
      }
    }
    photos = [];
    if (keys.length > 1500) {
      var keep = {};
      keys.slice(-1000).forEach(function (k) {
        keep[k] = 1;
      });
      done = keep;
    }
    try {
      writeFile(donePath, JSON.stringify(done));
    } catch (e) {}
  };
  sendPhotos();
  if (elapsed() < 30000) {
    try {
      countStats(hub, beeper, config.link);
    } catch (e) {}
  }

  // Then keep asking every 3 seconds until the run is nearly a minute old,
  // so a chat opened on the Hub or a reply sent there goes through in
  // seconds instead of waiting for the next run.
  while (elapsed() < 50000) {
    delay(3);
    try {
      leftover = sync(leftover);
      extra.forEach(function (l) {
        try {
          extraLeft[l] = sync(extraLeft[l] || { p_chats: [], p_messages: [], p_sent: [] }, l);
        } catch (e) {}
      });
      if (photos.length) sendPhotos();
    } catch (e) {
      break;
    }
  }
  try {
    writeFile(partPath, JSON.stringify(partAt));
  } catch (e) {}
  selfUpdate();
  return "ok";
}

function run() {
  var result;
  try {
    result = main();
  } catch (e) {
    result = "error: " + (e.message || e);
  }
  try {
    writeFile(DIR + "/last-run.txt", new Date().toISOString() + " " + result + "\n");
  } catch (e) {}
  return result;
}

// Service worker: shows buddy reminders as phone/desktop notifications.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "We The Free", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "We The Free", {
      body: data.body || "",
      icon: "/brand/icon-192.png",
      badge: "/brand/icon-192.png",
      data: { url: data.url || "/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/notifications", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ("focus" in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

// Fact cards for outreach (/facts, 0284) work with no signal: the page and
// the scripts it uses are kept in a cache. Nothing else in the app is touched.
const FACTS_CACHE = "wtf-facts-v1";
const isFactsPage = (url) => url.pathname === "/facts" || url.pathname.startsWith("/facts/");

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "cache-facts" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    caches.open(FACTS_CACHE).then(async (cache) => {
      for (const u of data.urls.slice(0, 80)) {
        const url = new URL(u, self.location.origin);
        if (url.origin !== self.location.origin) continue;
        if (!isFactsPage(url) && !url.pathname.startsWith("/_next/static/")) continue;
        if (url.pathname.startsWith("/_next/static/") && (await cache.match(url.href))) continue;
        try {
          const res = await fetch(url.href, { credentials: "same-origin" });
          if (res.ok) await cache.put(url.href, res);
        } catch {}
      }
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // The facts pages: fresh when online, the saved copy when not.
  if (req.mode === "navigate" && isFactsPage(url)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(FACTS_CACHE).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(FACTS_CACHE);
          return (
            (await cache.match(url.pathname)) ||
            (await cache.match("/facts")) ||
            Response.error()
          );
        }),
    );
    return;
  }

  // Scripts and styles (hashed, never change): the saved copy only when the
  // network fails, so the rest of the app behaves exactly as before.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      fetch(req).catch(async () => {
        const hit = await caches.match(req, { cacheName: FACTS_CACHE });
        return hit || Response.error();
      }),
    );
  }
});

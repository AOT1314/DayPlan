const scope = self.registration.scope;
const parent = new URL(scope);
const prefix = "neural-pwa-" + scope + "-";
const release = prefix + "shortcuts-20270101-v1";
const entries = ["neural/app.js","neural/dep-LQXAYRRD.js","neural/dep-I2CWHBBJ.js","neural/app.css","planner.html","manifest.webmanifest","neural/180.png","neural/192.png","neural/512.png","index.html"];
const url = (p) => new URL(p, scope).href;
const core = new Set(entries.map(url));
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(release);
      await cache.addAll(
        entries.map(
          (p) =>
            new Request(url(p), {
              cache: "reload",
              credentials: "omit",
              redirect: "error",
            }),
        ),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== release) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || !r.url.startsWith(scope)) return;
  const dest = new URL(r.url);
  dest.search = "";
  dest.hash = "";
  const home = dest.href === scope || dest.href === url("index.html");
  if (!home && !core.has(dest.href)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(release);
      if (home) {
        try {
          const live = await fetch(r);
          if (live.ok || live.status < 500) return live;
        } catch {}
        return (await cache.match(url("index.html"))) || Response.error();
      }
      return (await cache.match(dest.href)) || fetch(r);
    })(),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const client = windows.find(
        (w) => w.frameType === "top-level" && w.url.startsWith(scope),
      );
      if (client) {
        await client.focus();
        client.postMessage({ type: "open-review" });
      } else await self.clients.openWindow(url("?action=review"));
    })(),
  );
});

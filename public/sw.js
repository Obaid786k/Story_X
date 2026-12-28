/*
  Offline padhne ke liye.
  - App ki files (JS, CSS, font): ek baar aayi to device par.
  - Pages aur kahani: pehle internet se, net na ho to device par rakhi hui copy.
  - "data" cache me kahani hoti hai; logout par app use mita deta hai.
*/
const PAGES = "pages-v2";
const FILES = "files-v1";
const DATA = "data";
const SHELLS = ["/", "/story", "/read", "/notes", "/activity", "/me", "/login"];
const MAX_FILES = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGES);
      const files = await caches.open(FILES);
      await Promise.all(
        SHELLS.map(async (path) => {
          const res = await fetch(path, { cache: "no-store" });
          if (!res.ok || res.redirected) return;
          await pages.put(path, res.clone());
          const html = await res.text();
          const urls = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+\.(?:js|css|woff2)/g) || []);
          await Promise.all(
            [...urls].map(async (url) => {
              if (await files.match(url)) return;
              const file = await fetch(url);
              if (!file.ok) return;
              await files.put(url, file.clone());
              // CSS ke andar likhe fonts bhi.
              if (url.endsWith(".css")) {
                const css = await file.text();
                const fonts = css.match(/url\(([^)]+(?:devanagari|latin)-\d+-normal[^)]*\.woff2)\)/g) || [];
                await Promise.all(
                  fonts.map(async (f) => {
                    const font = new URL(f.slice(4, -1).replace(/["']/g, ""), new URL(url, location.origin)).pathname;
                    if (!(await files.match(font))) await files.add(font).catch(() => {});
                  }),
                );
              }
            }),
          );
        }),
      ).catch(() => {});
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, FILES, DATA];
      for (const name of await caches.keys()) if (!keep.includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

const isStory = (path) =>
  path === "/api/me" ||
  path === "/api/stories" ||
  /^\/api\/stories\/[\w-]+\/episodes$/.test(path) ||
  /^\/api\/episodes\/[\w-]+(\/notes)?$/.test(path);

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/"))
    event.respondWith(fileFirst(request, url.pathname));
  else if (request.mode === "navigate" && !url.pathname.startsWith("/api/"))
    event.respondWith(pageFirst(request, url.pathname));
  else if (isStory(url.pathname) && !url.search) event.respondWith(storyFirst(request, url.pathname));
});

async function fileFirst(request, path) {
  const cache = await caches.open(FILES);
  const hit = await cache.match(path);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    await cache.put(path, res.clone());
    const all = await cache.keys();
    if (all.length > MAX_FILES) await Promise.all(all.slice(0, 80).map((k) => cache.delete(k)));
  }
  return res;
}

const slow = (ms) => new Promise((_, no) => setTimeout(() => no(new Error("slow")), ms));

async function pageFirst(request, path) {
  const cache = await caches.open(PAGES);
  try {
    const res = await Promise.race([fetch(request), slow(7000)]);
    if (res.ok && !res.redirected) await cache.put(path, res.clone());
    return res;
  } catch {
    return (await cache.match(path)) || (await cache.match("/")) || Response.error();
  }
}

async function storyFirst(request, path) {
  const cache = await caches.open(DATA);
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(path, res.clone());
    else if (res.status === 401) await caches.delete(DATA);
    // Kahani hata di gayi ya is user ke liye band ho gayi: purani copy bhi na rahe.
    else if (res.status === 404 || res.status === 403) await cache.delete(path);
    return res;
  } catch {
    const hit = await cache.match(path);
    if (!hit)
      return Response.json(
        { error: "offline", message: "This is not saved on this device yet. Open it when you are online." },
        { status: 503, headers: { "X-From-Cache": "1" } },
      );
    const headers = new Headers(hit.headers);
    headers.set("X-From-Cache", "1");
    return new Response(hit.body, { status: 200, headers });
  }
}

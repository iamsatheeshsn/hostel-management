// Student app service worker: keeps the student app (and its sign-in page) usable offline.
// It is registered for the whole site so the sign-in page at /login/student is part of the app,
// but it only ever touches student pages: every other request goes straight to the network.
// Pages: network first, falling back to the last copy. Static assets: cache first.
const CACHE = "cat-student-v3";
// Registered as /sw.js?mode=dev on the development server: keeps the app installable there,
// but never serves cached code (development files change on every save).
const DEV = new URL(self.location.href).searchParams.get("mode") === "dev";
const SHELL = ["/login/student", "/student", "/student/qr", "/student/meals", "/student/profile"];

const isStudentPage = (path) => path === "/student" || path.startsWith("/student/") || path === "/login/student";

self.addEventListener("install", (event) => {
  if (!DEV) event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

/** Was this request made by a student page (not the admin, warden, canteen, staff or parent portals)? */
async function fromStudentPage(event) {
  if (!event.clientId) return false;
  const client = await self.clients.get(event.clientId);
  return !!client && isStudentPage(new URL(client.url).pathname);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Page loads: only student pages are handled
  if (req.mode === "navigate") {
    if (!isStudentPage(url.pathname) || DEV) return;
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match(url.pathname.startsWith("/login/") ? "/login/student" : "/student"))
        )
    );
    return;
  }

  // Built files and icons used by student pages: cache first (their names change with every release)
  if (!DEV && (url.pathname.startsWith("/_next/static/") || (url.pathname.startsWith("/pwa-icon/") || url.pathname.startsWith("/brand/")))) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then(async (res) => {
            if (res.ok && ((url.pathname.startsWith("/pwa-icon/") || url.pathname.startsWith("/brand/")) || (await fromStudentPage(event)))) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});

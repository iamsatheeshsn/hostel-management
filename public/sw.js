// Service worker for the two installable apps: the student app and the parent app. It keeps their
// pages (and their sign-in pages) usable offline. It is registered for the whole site so the
// sign-in pages at /login/student and /login/parent are part of the apps, but it only ever touches
// student and parent pages: every other request goes straight to the network.
// Pages: network first, falling back to the last copy. Static assets: cache first.
const CACHE = "cat-apps-v4";
// Registered as /sw.js?mode=dev on the development server: keeps the apps installable there,
// but never serves cached code (development files change on every save).
const DEV = new URL(self.location.href).searchParams.get("mode") === "dev";
const SHELL = [
  "/login/student",
  "/student",
  "/student/qr",
  "/student/meals",
  "/student/profile",
  "/login/parent",
  "/parent",
  "/parent/leave",
  "/parent/meals",
  "/parent/alerts",
];

/** Which app a path belongs to ("student", "parent") or null for everything else. */
function appOf(path) {
  if (path === "/student" || path.startsWith("/student/") || path === "/login/student") return "student";
  if (path === "/parent" || path.startsWith("/parent/") || path === "/login/parent") return "parent";
  return null;
}

self.addEventListener("install", (event) => {
  if (!DEV) event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

/** Was this request made by a student or parent page (not the admin, warden, canteen or staff portals)? */
async function fromAppPage(event) {
  if (!event.clientId) return false;
  const client = await self.clients.get(event.clientId);
  return !!client && !!appOf(new URL(client.url).pathname);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Page loads: only student and parent pages are handled
  if (req.mode === "navigate") {
    const app = appOf(url.pathname);
    if (!app || DEV) return;
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(url.pathname.startsWith("/login/") ? `/login/${app}` : `/${app}`)))
    );
    return;
  }

  // Built files and icons used by the apps: cache first (their names change with every release)
  const icon = url.pathname.startsWith("/pwa-icon/") || url.pathname.startsWith("/brand/");
  if (!DEV && (url.pathname.startsWith("/_next/static/") || icon)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then(async (res) => {
            if (res.ok && (icon || (await fromAppPage(event)))) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});

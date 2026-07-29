const CACHE = "duldul-v5";
const CORE = ["/", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"];
self.addEventListener("install", event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(event.request).then(response => {
    const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); return response;
  }).catch(() => caches.match(event.request).then(response => response || caches.match("/"))));
});

self.addEventListener("message", event => {
  const data = event.data || {};
  if (data.type !== "DULDUL_NOTICE") return;
  event.waitUntil(self.registration.showNotification(data.title || "둘둘", {
    body: data.body || "새 공지가 있어요.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: data.url || "/",
    vibrate: data.vibrate ? [80, 50, 80] : undefined,
  }));
});
self.addEventListener("push", event => {
  const data = event.data ? event.data.json() : { title: "둘둘", body: "새 소식이 있어요." };
  event.waitUntil(self.registration.showNotification(data.title || "둘둘", { body: data.body || "새 소식이 있어요.", icon: "/icon-192.png", badge: "/icon-192.png", data: data.url || "/" }));
});
self.addEventListener("notificationclick", event => { event.notification.close(); event.waitUntil(clients.openWindow(event.notification.data || "/")); });

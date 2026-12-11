/* BRVM PILOT : réception des notifications (bilan du soir). Aucun cache, aucune requête réseau. */
"use strict";

const FALLBACK = "/tableau-de-bord";
const SAFE_PATH = /^\/(?!\/)[A-Za-z0-9/_?=&#%.-]*$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title.slice(0, 120) : "BRVM PILOT";
  const body = typeof data.body === "string" ? data.body.slice(0, 300) : "";
  const url = typeof data.url === "string" && SAFE_PATH.test(data.url) ? data.url : FALLBACK;
  const tag = typeof data.tag === "string" ? data.tag.slice(0, 32) : "brvm-pilot";
  event.waitUntil(
    self.registration.showNotification(title, { body, tag, lang: "fr", icon: "/icon-192.png", badge: "/icon-192.png", data: { url } }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data && SAFE_PATH.test(event.notification.data.url) ? event.notification.data.url : FALLBACK;
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (client.url === target && "focus" in client) return client.focus();
      }
      return self.clients.openWindow(target);
    })(),
  );
});

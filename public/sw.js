/* BRVM PILOT : réception des notifications (bilan du soir, citation du jour). Aucun cache. */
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
  // Images : uniquement des chemins internes au site (jamais une adresse extérieure)
  const icon = typeof data.icon === "string" && SAFE_PATH.test(data.icon) ? data.icon : "/icon-192.png";
  // Badge (barre d'état Android) : silhouette du logo, seule sa transparence est utilisée
  const options = { body, tag, lang: "fr", icon, badge: "/badge-96.png", data: { url } };
  if (typeof data.image === "string" && SAFE_PATH.test(data.image)) options.image = data.image;
  event.waitUntil(self.registration.showNotification(title, options));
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

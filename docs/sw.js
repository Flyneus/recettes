"use strict";
// Incrémenter VERSION pour forcer la mise à jour du cache après modification du site.
const VERSION = "recettes-v14";
const BASE = ["./", "index.html", "recette.html", "edition.html", "flechettes.html", "icon.svg", "favicon.ico", "icon-192.png", "icon-512.png", "manifest.webmanifest", "style.css", "common.js", "recettes.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("recettes-") && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Réseau d'abord (contenu à jour), cache en secours hors-ligne.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copie = res.clone(); caches.open(VERSION).then(c => c.put(req, copie)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("index.html")))
  );
});

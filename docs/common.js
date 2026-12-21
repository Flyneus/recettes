"use strict";

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* stockage indisponible */ }
  }
};

async function chargerRecettes() {
  const r = await fetch("recettes.json");
  if (!r.ok) throw new Error("Impossible de charger recettes.json");
  return r.json();
}

function echapper(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function sansAccents(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function formaterDuree(min) {
  if (!min) return "0 min";
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return m + " min";
  return h + " h" + (m ? " " + String(m).padStart(2, "0") : "");
}

function tempsTotal(r) { return (r.temps_prep || 0) + (r.temps_cuisson || 0); }

function formaterQuantite(q) {
  if (q === null || q === undefined) return "";
  const fractions = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
  if (q >= 100) return String(Math.round(q / 5) * 5);
  const entier = Math.floor(q + 1e-9);
  const reste = q - entier;
  if (reste < 0.05) return String(entier);
  for (const [v, s] of fractions) {
    if (Math.abs(reste - v) < 0.06) return (entier ? entier + " " : "") + s;
  }
  if (reste > 0.95) return String(entier + 1);
  return String(Math.round(q * 10) / 10).replace(".", ",");
}

function favoris() { return new Set(store.get("favoris", [])); }
function basculerFavori(id) {
  const f = favoris();
  f.has(id) ? f.delete(id) : f.add(id);
  store.set("favoris", [...f]);
  return f.has(id);
}

function placeholderPhoto(titre) {
  return '<div class="photo-vide" aria-hidden="true">' + echapper(titre.charAt(0)) + "</div>";
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

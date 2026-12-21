"use strict";

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
};

/* ---- Recettes : fichier du dépôt + modifications faites sur cet appareil ---- */
async function chargerBase() {
  const r = await fetch("recettes.json");
  if (!r.ok) throw new Error("Impossible de charger recettes.json");
  return r.json();
}

function lirePerso() {
  const p = store.get("perso", null) || {};
  return { modifs: p.modifs || {}, supprimees: p.supprimees || [] };
}
function ecrirePerso(p) { return store.set("perso", p); }

async function chargerRecettes() {
  const base = await chargerBase();
  const p = lirePerso();
  const ids = new Set(base.map(r => r.id));
  const fusion = base.filter(r => !p.supprimees.includes(r.id)).map(r => p.modifs[r.id] || r);
  Object.values(p.modifs).forEach(r => { if (!ids.has(r.id)) fusion.push(r); });
  return fusion;
}

// Prépare l'export : recettes.json + photos ajoutées sur l'appareil (data URL -> fichiers).
async function construireExport() {
  const liste = await chargerRecettes();
  const photos = [];
  const sortie = liste.map(r => {
    if (r.photo && r.photo.startsWith("data:")) {
      const nom = r.id + (r.photo.startsWith("data:image/webp") ? ".webp" : ".jpg");
      photos.push({ nom, dataUrl: r.photo });
      return { ...r, photo: "assets/photos/" + nom };
    }
    return r;
  });
  return { json: JSON.stringify(sortie, null, 2) + "\n", photos, total: sortie.length };
}

async function telecharger(nom, contenu) {
  const blob = typeof contenu === "string" && contenu.startsWith("data:")
    ? await (await fetch(contenu)).blob()
    : new Blob([contenu], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function slug(s) {
  return sansAccents(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "recette";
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

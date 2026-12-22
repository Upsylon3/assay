"use strict";
const $ = id => document.getElementById(id);
const E = window.AssayEstimate, PRICES = window.ASSAY_USED_PRICES;
const catalog = E.buildCatalog(window.BUILTIN), pricer = E.createPricer(PRICES, catalog);
let extra = { vram: null, hdd: 0 }, notes = [];

const VERDICTS = {
  good: "Bonne affaire", fair: "Prix correct", high: "Un peu cher", over: "Trop cher",
  suspect: "Trop beau pour être vrai ?"
};

/* Runs inside the page, only after the person clicks the icon. It must be self-contained because Chrome
   serialises it. It reads what is already displayed: no request, no change to the page. */
function readPage() {
  const products = [];
  const walk = o => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(walk);
    if ([o["@type"]].flat().includes("Product")) products.push(o); else if (o["@graph"]) walk(o["@graph"]);
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach(s => { try { walk(JSON.parse(s.textContent)); } catch {} });
  const id = u => String(u || "").match(/\d{6,}/)?.[0];
  // Single-page navigation can leave the previous advert's data behind, so its ID must match the address.
  const here = id(location.pathname), offer = p => [p.offers].flat()[0] || {};
  const product = products.find(p => { const other = id(p.url || offer(p).url); return !here || !other ? products.length === 1 : other === here; });
  const plain = html => new DOMParser().parseFromString(String(html || "").replace(/<br\s*\/?>|<\/(p|div|li)>/gi, "\n"), "text/html").body.textContent;
  if (product?.description) return { title: product.name || document.title, text: plain(product.description), price: offer(product).price };
  const main = document.querySelector("main");
  return { title: document.querySelector("h1")?.innerText || document.title, text: (main?.innerText || "").slice(0, 20000) };
}

const number = id => $(id).value.trim() === "" ? null : Number($(id).value);

function render() {
  const spec = { cpu: $("cpu").value.trim(), gpu: $("gpu").value.trim(), price: number("price"), ram: number("ram"), ramType: $("ramType").value || null, ssd: number("ssd"), ...extra };
  const r = E.estimate(spec, pricer, PRICES), title = $("verdict");
  for (const k of ["cpu", "gpu", "price"]) $(k).classList.toggle("ask", k === "price" ? !(spec.price > 0) : !r.ok && r.missing.includes(k));
  title.className = r.verdict || "";
  $("breakdown").hidden = !r.ok;
  if (!r.ok) {
    title.textContent = "Il manque une info";
    $("range").textContent = "";
    $("detail").textContent = r.missing.map(k => (k === "cpu" ? "Processeur" : "Carte graphique") + (spec[k] ? " sans prix connu" : " à préciser")).join(". ") + ".";
    return;
  }
  title.textContent = r.verdict ? VERDICTS[r.verdict] : "Quel est le prix demandé ?";
  $("range").textContent = `Valeur estimée : ${r.low} à ${r.high} €`;
  const lines = [...notes];
  if (r.verdict === "suspect") lines.unshift("Bien en dessous de la valeur des pièces. Demandez à voir le PC allumé avant de payer quoi que ce soit.");
  if (r.assumed.length) lines.push("Non précisé, supposé : " + r.assumed.join(", ") + ".");
  $("detail").textContent = lines.join(" ");
  // textContent throughout: advert text is untrusted and must never become markup.
  $("parts").replaceChildren(...r.parts.map(p => {
    const row = document.createElement("tr"), a = document.createElement("td"), b = document.createElement("td");
    a.textContent = p.label + (p.known ? "" : " (estimé)"); b.textContent = `${Math.round(p.value)} €`; row.append(a, b); return row;
  }));
  $("source").textContent = `Estimation Assay d'après des ventes d'occasion relevées par Zeus PC (${PRICES.surveyed}). Une estimation, pas une expertise : l'état du PC compte aussi.`;
}

function show(record) {
  const p = E.read(record, catalog);
  if (p.kind === "skip") { ask("Pas un PC fixe complet", "Assay n'estime que les PC fixes complets, pas les portables ni les pièces seules."); return; }
  if (!p.cpu && !p.gpu && !p.cpuChoices.length && !p.gpuChoices.length) { ask("Aucun PC trouvé ici", "Ouvrez une annonce de PC fixe, ou collez son texte."); return; }
  $("cpu").value = p.cpu || ""; $("gpu").value = p.gpu || "";
  $("price").value = p.price ?? ""; $("ram").value = p.ram ?? ""; $("ramType").value = p.ramType || ""; $("ssd").value = p.ssd ?? "";
  extra = { vram: p.vram, hdd: p.hdd };
  notes = [];
  // Naming both candidates beats picking one: upgrades and comparisons mention parts that are not in the PC.
  if (p.cpuChoices.length > 1) notes.push("Plusieurs processeurs cités : " + p.cpuChoices.join(", ") + ".");
  if (p.gpuChoices.length > 1) notes.push("Plusieurs cartes graphiques citées : " + p.gpuChoices.join(", ") + ".");
  if (p.setup === "yes") notes.push("Écran ou périphériques inclus : leur valeur n'est pas comptée.");
  $("spec").hidden = false; $("again").hidden = false; $("paste").hidden = true;
  render();
  if (notes.length && !$("detail").textContent.includes(notes[0])) $("detail").textContent += " " + notes.join(" ");
}

function ask(title, detail) {
  $("verdict").textContent = title; $("verdict").className = ""; $("range").textContent = ""; $("detail").textContent = detail;
  $("paste").hidden = false; $("spec").hidden = $("breakdown").hidden = $("again").hidden = true;
}

for (const [list, rows] of [["cpus", catalog.cpu], ["gpus", catalog.gpu]]) $(list).append(...rows.map(([name]) => new Option("", name)));
$("spec").addEventListener("input", e => {
  // The detected VRAM belongs to the detected card, not to whatever is typed in its place.
  if (e.target.id === "gpu") extra.vram = null;
  if (["cpu", "gpu"].includes(e.target.id)) notes = [];
  render();
});
$("spec").addEventListener("submit", e => e.preventDefault());
$("analyse").addEventListener("click", () => { const text = $("text").value.trim(); if (text) show({ title: text.split("\n")[0], text }); });
$("again").addEventListener("click", () => ask("Une autre annonce", "Collez son texte ci-dessous."));

(async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
    show(result);
  } catch {
    // Browser pages and the store refuse injection. Pasting still works there.
    ask("Page illisible", "Collez le texte de l'annonce ci-dessous.");
  }
})();

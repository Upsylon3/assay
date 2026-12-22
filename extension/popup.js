"use strict";
const $ = id => document.getElementById(id);
const E = window.AssayEstimate, PRICES = window.ASSAY_USED_PRICES;
const catalog = E.buildCatalog(window.BUILTIN), pricer = E.createPricer(PRICES, catalog);
let extra = { vram: null, hdd: 0, tier: null, board: null }, notes = [];

const VERDICTS = {
  deal: "Bonne affaire", good: "Bon prix", high: "À négocier", over: "Trop cher",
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
  // Moving from advert to advert without a reload leaves the first one's data behind, so its ID must match.
  const here = id(location.pathname), offer = p => [p.offers].flat()[0] || {};
  const product = products.find(p => { const other = id(p.url || offer(p).url); return !here || !other ? products.length === 1 : other === here; });
  const plain = html => new DOMParser().parseFromString(String(html || "").replace(/<br\s*\/?>|<\/(p|div|li)>/gi, "\n"), "text/html").body.textContent;

  // The visible page is read as well: the hidden data can be missing, shortened or belong to the last advert.
  const main = document.querySelector("main") || document.body, h1 = main.querySelector("h1") || document.querySelector("h1");
  const own = [...main.querySelectorAll('[data-qa-id="adview_description_container"], [data-qa-id^="criteria"]')].map(e => e.innerText);
  let visible = main.innerText || "";
  const from = h1 ? visible.indexOf(h1.innerText.trim()) : -1;
  if (from > 0) visible = visible.slice(from);
  // Other sellers' adverts sit under the description, and their parts are not this PC's.
  const others = visible.search(/\n[^\n]{0,40}(?:annonces? (?:similaires?|qui|pourrai)|ces annonces|(?:ses|les|voir (?:ses|les)) autres annonces|d.autres annonces|vous aimerez|peuvent vous intéresser|recherches (?:similaires|associées)|sponsorisé)/i);
  if (others > 0) visible = visible.slice(0, others);
  const shown = visible.match(/(\d[\d\s\u00a0\u202f]*(?:,\d{1,2})?)\s*€/);
  // The first amount after the title is the price; later ones are fees, delivery or the old price.
  const price = offer(product || {}).price ?? (shown ? shown[1].replace(/[\s\u00a0\u202f]/g, "").replace(",", ".") : null);
  return {
    title: product?.name || h1?.innerText || document.title, price,
    text: [plain(product?.description), ...own, own.length || product?.description ? "" : visible].filter(Boolean).join("\n").slice(0, 20000)
  };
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
    $("detail").textContent = r.missing.map(k => (k === "cpu" ? "Processeur" : "Carte graphique") + (spec[k] ? " sans prix connu" : " à préciser")).join(". ") + "." + (notes.length ? " " + notes.join(" ") : "");
    return;
  }
  title.textContent = r.verdict ? VERDICTS[r.verdict] : "Quel est le prix demandé ?";
  $("range").textContent = `Vaut environ ${r.fair} € (${r.low} à ${r.high} €)`;
  const lines = [...notes];
  if (r.verdict === "suspect") lines.unshift("Bien en dessous de la valeur des pièces. Demandez à voir le PC allumé avant de payer quoi que ce soit.");
  // A figure to offer is more useful than a label, and the sold value is the honest one.
  if (r.verdict === "high" || r.verdict === "over") lines.unshift(`Demandé ${Math.round(spec.price - r.fair)} € au-dessus. Proposez plutôt ${r.fair} €.`);
  if (r.verdict === "deal") lines.unshift(`${Math.round(r.fair - spec.price)} € sous sa valeur.`);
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
  if (p.kind !== "pc") { ask("Pas un PC fixe complet", "Assay n'estime que les PC fixes complets, pas les portables ni les pièces seules."); return; }
  if (!p.cpu && !p.gpu && !p.cpuChoices.length && !p.gpuChoices.length) { ask("Aucun PC trouvé ici", "Ouvrez une annonce de PC fixe, ou collez son texte."); return; }
  $("cpu").value = p.cpu || ""; $("gpu").value = p.gpu || "";
  $("price").value = p.price ?? ""; $("ram").value = p.ram ?? ""; $("ramType").value = p.ramType || ""; $("ssd").value = p.ssd ?? "";
  extra = { vram: p.vram, hdd: p.hdd, tier: p.tier, board: p.board };
  notes = p.setup ? ["Écran ou périphériques : leur valeur n'est pas comptée."] : [];
  // When the advert really names two candidates, one click settles it. Guessing would hide the doubt.
  $("choices").replaceChildren(...[["cpu", p.cpu, p.cpuChoices], ["gpu", p.gpu, p.gpuChoices]].flatMap(([field, pick, names]) => pick ? [] : names.slice(0, 4).map(name => {
    const b = document.createElement("button"); b.type = "button"; b.className = "choice"; b.textContent = name;
    b.addEventListener("click", () => { $(field).value = name; if (field === "gpu") extra.vram = null; for (const c of [...$("choices").children]) if (names.includes(c.textContent)) c.remove(); render(); });
    return b;
  })));
  $("spec").hidden = false; $("again").hidden = false; $("paste").hidden = true;
  render();
}

function ask(title, detail) {
  $("verdict").textContent = title; $("verdict").className = ""; $("range").textContent = ""; $("detail").textContent = detail;
  $("paste").hidden = false; $("choices").replaceChildren(); $("spec").hidden = $("breakdown").hidden = $("again").hidden = true;
}

for (const [list, rows] of [["cpus", catalog.cpu], ["gpus", catalog.gpu]]) $(list).append(...(list === "gpus" ? [new Option("", "Aucune")] : []), ...rows.map(([name]) => new Option("", name)));
$("spec").addEventListener("input", e => {
  // The detected VRAM belongs to the detected card, not to whatever is typed in its place.
  if (e.target.id === "gpu") extra.vram = null;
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

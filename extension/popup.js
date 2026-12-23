"use strict";
const $ = id => document.getElementById(id);
const E = window.AssayEstimate, PRICES = window.ASSAY_USED_PRICES;
const catalog = E.buildCatalog(window.BUILTIN), pricer = E.createPricer(PRICES, catalog);
let extra = { vram: null, hdd: 0, tier: null, board: null, psu: null, psuGold: false }, notes = [], page = null, account = {}, edited = false, first = null;

const VERDICTS = {
  deal: "Bonne affaire", good: "Bon prix", high: "À négocier", over: "Trop cher",
  suspect: "Trop beau pour être vrai ?"
};

const number = id => $(id).value.trim() === "" ? null : Number($(id).value);

const current = () => ({ cpu: $("cpu").value.trim(), gpu: $("gpu").value.trim(), price: number("price"), ram: number("ram"), ramType: $("ramType").value || null, ssd: number("ssd"), ...extra });

function render() {
  const spec = current();
  offerSave();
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

/* Saving. The advert must be complete enough for the site to score it, and must have a link: pasted text has none. */
const listing = () => page && E.toListing(current(), page, window.BUILTIN);
function offerSave() {
  const ready = !!account.email && !!listing();
  $("save").hidden = !ready || $("saved").dataset.state === "saved" && !edited;
  $("save").textContent = $("saved").dataset.state === "saved" ? "Mettre à jour" : "Ajouter à mes annonces";
}
async function save(manual) {
  const item = listing();
  if (!item) return;
  $("save").disabled = true; $("saved").textContent = "Ajout…";
  const { state } = await chrome.runtime.sendMessage({ type: "save", listing: item, manual });
  $("save").disabled = false; $("saved").dataset.state = state;
  if (state === "saved") {
    edited = false;
    const link = document.createElement("a"); link.href = "https://upsylon3.github.io/assay/"; link.target = "_blank"; link.rel = "noopener"; link.textContent = "Voir";
    $("saved").replaceChildren("Dans vos annonces. ", link);
  } else $("saved").textContent = { removed: "Vous l'aviez supprimée.", "signed-out": "Reconnectez-vous dans les réglages.", failed: "Échec de l'ajout. Réessayez." }[state] || "";
  if (state === "signed-out") account = {};
  offerSave();
}

function show(record) {
  page = record.url || null; edited = false; $("saved").textContent = ""; delete $("saved").dataset.state;
  const p = E.read(record, catalog);
  $("wrong").hidden = true;
  if (p.kind !== "pc") { ask("Pas un PC fixe complet", "Assay n'estime que les PC fixes complets, pas les portables ni les pièces seules."); return; }
  if (!p.cpu && !p.gpu && !p.cpuChoices.length && !p.gpuChoices.length) { ask("Aucun PC trouvé ici", "Ouvrez une annonce de PC fixe, ou collez son texte."); return; }
  $("cpu").value = p.cpu || ""; $("gpu").value = p.gpu || "";
  $("price").value = p.price ?? ""; $("ram").value = p.ram ?? ""; $("ramType").value = p.ramType || ""; $("ssd").value = p.ssd ?? "";
  extra = { vram: p.vram, hdd: p.hdd, tier: p.tier, board: p.board, psu: p.psu, psuGold: p.psuGold };
  notes = p.setup ? ["Écran ou périphériques : leur valeur n'est pas comptée."] : [];
  // When the advert really names two candidates, one click settles it. Guessing would hide the doubt.
  $("choices").replaceChildren(...[["cpu", p.cpu, p.cpuChoices], ["gpu", p.gpu, p.gpuChoices]].flatMap(([field, pick, names]) => pick ? [] : names.slice(0, 4).map(name => {
    const b = document.createElement("button"); b.type = "button"; b.className = "choice"; b.textContent = name;
    b.addEventListener("click", () => { $(field).value = name; if (field === "gpu") extra.vram = null; edited = true; for (const c of [...$("choices").children]) if (names.includes(c.textContent)) c.remove(); render(); });
    return b;
  })));
  $("spec").hidden = false; $("again").hidden = false; $("paste").hidden = true;
  render();
  // Kept as first read: a report is about what Assay got wrong, not about the person's corrections.
  const spec = current(), r = E.estimate(spec, pricer, PRICES);
  first = { advert: String(record.title || "").trim().slice(0, 300), found: { cpu: p.cpu, gpu: p.gpu, vram: p.vram, ram: p.ram, ramType: p.ramType, ssd: p.ssd, psu: p.psu, price: p.price, fair: r.ok ? r.fair : null } };
  $("wrong").hidden = false;
  const sample = account.share && page && E.toSample({ ...p, ...spec, setup: p.setup }, r, page, PRICES);
  if (sample) chrome.runtime.sendMessage({ type: "sample", sample }).catch(() => {});
}

function ask(title, detail) {
  $("verdict").textContent = title; $("verdict").className = ""; $("range").textContent = ""; $("detail").textContent = detail;
  $("paste").hidden = false; $("choices").replaceChildren(); $("spec").hidden = $("breakdown").hidden = $("again").hidden = true;
}

for (const [list, rows] of [["cpus", catalog.cpu], ["gpus", catalog.gpu]]) $(list).append(...(list === "gpus" ? [new Option("", "Aucune")] : []), ...rows.map(([name]) => new Option("", name)));
$("spec").addEventListener("input", e => {
  // The detected VRAM belongs to the detected card, not to whatever is typed in its place.
  if (e.target.id === "gpu") extra.vram = null;
  edited = true;
  render();
});
$("spec").addEventListener("submit", e => e.preventDefault());
$("analyse").addEventListener("click", () => { const text = $("text").value.trim(); if (text) show({ title: text.split("\n")[0], text }); });
$("again").addEventListener("click", () => ask("Une autre annonce", "Collez son texte ci-dessous."));

$("save").addEventListener("click", () => save(true));
$("wrong").addEventListener("click", async () => {
  await chrome.storage.session.set({ report: first });
  await chrome.tabs.create({ url: chrome.runtime.getURL("report.html") });
  window.close();
});
$("settings").addEventListener("click", () => { chrome.runtime.openOptionsPage(); window.close(); });

(async () => {
  account = await chrome.runtime.sendMessage({ type: "account" }).catch(() => null) || {};
  // Waits a moment at most, once a day. Two figures for one PC, a second apart, would look broken.
  E.applyMarket(PRICES, (await chrome.runtime.sendMessage({ type: "market" }).catch(() => null))?.market);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
    show(result);
    // Also asked here because the person may click the icon before the background script gets to the page.
    if (account.autoSave && account.email) save(false);
  } catch {
    // Browser pages and the store refuse injection. Pasting still works there.
    ask("Page illisible", "Collez le texte de l'annonce ci-dessous.");
  }
})();

"use strict";
/* A page of its own rather than part of the popup: Firefox closes the popup when it asks for consent, and people
   should see exactly what they are about to send. */
const $ = id => document.getElementById(id), FIREFOX = !!chrome.runtime.getManifest().browser_specific_settings;
let found = {};

(async () => {
  const { report } = await chrome.storage.session.get("report");
  await chrome.storage.session.remove("report");
  if (!report) { $("send").disabled = true; $("state").textContent = "Ouvrez une annonce, puis cliquez sur « Signaler une erreur » dans Assay."; return; }
  found = report.found; $("advert").value = report.advert;
  const f = found;
  $("found").textContent = [f.cpu || "processeur inconnu", (f.gpu || "carte graphique inconnue") + (f.vram ? ` (${f.vram} Go)` : ""), f.ram != null ? `${f.ram} Go de RAM${f.ramType ? " " + f.ramType : ""}` : "RAM inconnue", f.ssd != null ? `SSD ${f.ssd} Go` : "SSD inconnu", ...(f.psu ? [`alimentation ${f.psu} W`] : []), f.price ? `${f.price} €` : "prix inconnu", f.fair ? `estimé ${f.fair} €` : "sans estimation"].join(", ");
})();

$("report").addEventListener("submit", async event => {
  event.preventDefault();
  // Asked straight from the click: browsers refuse a permission request after any other wait.
  const agreed = FIREFOX ? chrome.permissions.request({ data_collection: ["websiteContent"] }).catch(() => false) : Promise.resolve(true);
  $("send").disabled = true;
  if (!await agreed) { $("state").textContent = "Sans cet accord, rien n'est envoyé."; $("send").disabled = false; return; }
  const { state } = await chrome.runtime.sendMessage({ type: "report", advert: $("advert").value, found, note: $("note").value });
  $("state").textContent = state === "sent" ? "Merci, c'est envoyé." : "L'envoi a échoué. Réessayez plus tard.";
  $("send").disabled = state === "sent";
});

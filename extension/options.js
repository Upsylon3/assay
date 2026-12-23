"use strict";
const $ = id => document.getElementById(id), ask = message => chrome.runtime.sendMessage(message);
const SITE = { origins: ["https://www.leboncoin.fr/*"] };
// Firefox asks for consent to each kind of data that leaves the browser. Chrome rejects the unknown key.
const FIREFOX = !!chrome.runtime.getManifest().browser_specific_settings;

async function render() {
  const { email, autoOpen, autoSave, share } = await ask({ type: "account" }), allowed = await chrome.permissions.contains(SITE);
  $("autoOpen").checked = autoOpen && allowed; $("autoSave").checked = autoSave && allowed && !!email; $("autoSave").disabled = !email;
  $("share").checked = share;
  $("signIn").hidden = !!email; $("signedIn").hidden = !email; $("who").textContent = email || "";
  $("saveHelp").textContent = (email ? "" : "Connectez-vous d'abord. ") + "Assay garde la config, le prix et le lien. Rien sur le vendeur.";
}

for (const name of ["autoOpen", "autoSave"]) $(name).addEventListener("change", async () => {
  if ($(name).checked) {
    // Asked straight from the click: browsers refuse a permission request after any other wait.
    const wanted = FIREFOX && name === "autoSave" ? { ...SITE, data_collection: ["websiteContent"] } : SITE;
    const yes = await chrome.permissions.request(wanted).catch(() => false);
    await chrome.storage.local.set({ [name]: yes });
  } else {
    await chrome.storage.local.set({ [name]: false });
    // Access to Leboncoin is handed back as soon as neither option needs it.
    if (!$("autoOpen").checked && !$("autoSave").checked) await chrome.permissions.remove(SITE);
  }
  render();
});

$("share").addEventListener("change", async () => {
  const wanted = $("share").checked, agreed = wanted && FIREFOX ? chrome.permissions.request({ data_collection: ["websiteContent"] }).catch(() => false) : Promise.resolve(true);
  await chrome.storage.local.set({ share: wanted && await agreed });
  render();
});

$("signIn").addEventListener("submit", async event => {
  event.preventDefault();
  const agreed = FIREFOX ? chrome.permissions.request({ data_collection: ["authenticationInfo", "personallyIdentifyingInfo", "websiteContent"] }).catch(() => false) : Promise.resolve(true);
  $("error").textContent = "";
  if (!await agreed) { $("error").textContent = "Sans cet accord, la connexion n'est pas possible."; return; }
  const r = await ask({ type: "signIn", email: $("email").value.trim(), password: $("password").value });
  $("password").value = "";
  if (r.error) $("error").textContent = r.error; else render();
});
$("signOut").addEventListener("click", async () => { await ask({ type: "signOut" }); render(); });
render();

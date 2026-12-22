/* Two options, both off until the person switches them on: open the popup by itself on Leboncoin PC adverts, and
   save those adverts to their Assay account. With both off, this script never looks at a page. A third option, also
   off, lets the popup pass on one price figure per advert. This script is the only one that sends anything. */
"use strict";
// Chrome runs this as a worker with no window; Firefox runs it as a page and loads the files from the manifest.
if (typeof importScripts === "function") {
  self.window = self;
  importScripts("builtin-parts.js", "listing-import.js", "used-prices.js", "detect.js", "estimate.js", "config.js", "read-page.js", "account.js", "contribute.js");
}

const E = self.AssayEstimate, catalog = E.buildCatalog(self.BUILTIN);
const advert = url => String(url || "").match(/^https:\/\/www\.leboncoin\.fr\/ad\/ordinateurs\/(\d{6,})/)?.[1];
const wait = ms => new Promise(done => setTimeout(done, ms));
const options = () => chrome.storage.local.get({ autoOpen: false, autoSave: false, share: false });
const busy = new Set();

// Saves run one after the other: two at once would each see the other as "another device".
let queue = Promise.resolve();
const save = (listing, manual) => queue = queue.catch(() => {}).then(() => self.AssayAccount.save(listing, manual)).catch(e => e.message === "signed-out" ? "signed-out" : "failed");

const LABEL = { deal: ["-€", "#1d6554"], good: ["OK", "#1d6554"], high: ["+€", "#805100"], over: ["+€", "#a8302a"], suspect: ["!", "#a8302a"] };
async function badge(tabId, found) {
  E.applyMarket(self.ASSAY_USED_PRICES, await self.AssayContribute.market());
  const pricer = badge.pricer ||= E.createPricer(self.ASSAY_USED_PRICES, catalog), r = E.estimate(found, pricer, self.ASSAY_USED_PRICES);
  const [text, color] = LABEL[r.verdict] || ["", "#1d6554"];
  await chrome.action.setBadgeBackgroundColor({ tabId, color });
  await chrome.action.setBadgeText({ tabId, text });
}

async function consider(tabId) {
  const tab = await chrome.tabs.get(tabId).catch(() => null), id = advert(tab?.url);
  // An advert opened in a background tab waits until the person looks at it.
  if (!id || !tab.active || busy.has(tabId)) return;
  const { autoOpen, autoSave } = await options(), key = `tab-${tabId}`;
  if (!autoOpen && !autoSave) return;
  // Once per advert: reopening each time the person comes back to the tab would be a nuisance.
  if ((await chrome.storage.session.get(key))[key] === id) return;
  busy.add(tabId);
  let found = null, handled = !autoSave;
  try {
    // The address changes before the page does, so look again until the PC appears.
    for (const ms of [900, 900, 1500]) {
      await wait(ms);
      const now = await chrome.tabs.get(tabId);
      if (advert(now.url) !== id || !now.active) return;
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func: readPage });
      const read = E.read(result, catalog);
      // Laptops, single parts and vague adverts stay quiet. The icon still works on them.
      if (read.kind !== "pc" || !(read.gpu || read.gpuChoices.length)) continue;
      found = read;
      if (!handled) {
        handled = true;
        const listing = E.toListing(found, now.url, self.BUILTIN);
        if (listing && await self.AssayAccount.email()) save(listing, false);
      }
      // Chrome refuses while its window is not in front, for example as a previous popup closes. Try again.
      if (autoOpen && !await chrome.action.openPopup({ windowId: now.windowId }).then(() => true, () => false)) continue;
      found = null;
      await chrome.storage.session.set({ [key]: id });
      return;
    }
    // Firefox before version 149 only opens a popup after a click, so the icon carries the verdict instead.
    if (found) { await badge(tabId, found); await chrome.storage.session.set({ [key]: id }); }
  } catch {
    // The tab was closed, or shows a page that cannot be read. The next visit to it tries again.
  } finally {
    busy.delete(tabId);
    // The person may have moved to another advert while this one was being read.
    const last = await chrome.tabs.get(tabId).catch(() => null);
    if (last?.active && advert(last.url) && advert(last.url) !== id) consider(tabId);
  }
}

chrome.tabs.onUpdated.addListener((tabId, change) => { if (change.url || change.status === "complete") consider(tabId); });
chrome.tabs.onActivated.addListener(({ tabId }) => consider(tabId));
chrome.tabs.onRemoved.addListener(tabId => chrome.storage.session.remove(`tab-${tabId}`));

const ANSWERS = {
  account: async () => ({ email: await self.AssayAccount.email(), ...await options() }),
  signIn: ({ email, password }) => self.AssayAccount.signIn(email, password).catch(() => ({ error: "Connexion impossible. Vérifiez votre réseau." })),
  signOut: async () => { await self.AssayAccount.signOut(); await chrome.storage.local.set({ autoSave: false }); return {}; },
  save: async ({ listing, manual }) => ({ state: await save(listing, manual) }),
  market: async () => ({ market: await self.AssayContribute.market() }),
  report: async message => ({ state: await self.AssayContribute.report(message).catch(() => "failed") }),
  // The setting is read here and not trusted from the page, so switching it off stops everything at once.
  sample: async ({ sample }) => { if ((await options()).share) await self.AssayContribute.sample(sample); return {}; }
};
chrome.runtime.onMessage.addListener((message, sender, answer) => {
  // Only the extension's own pages may ask; a web page has no business saving or signing in.
  if (sender.id !== chrome.runtime.id || !Object.hasOwn(ANSWERS, message?.type)) return;
  ANSWERS[message.type](message).then(answer);
  return true;
});

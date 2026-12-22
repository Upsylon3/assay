/* Opens the popup by itself on Leboncoin PC adverts. It does nothing until the person switches that on in the
   popup: without the permission, Chrome does not tell it which page a tab shows. Nothing is stored except
   the last advert shown in each tab, in memory, until the browser closes. */
"use strict";
self.window = self; // The shared files were written for pages and expect a window.
importScripts("builtin-parts.js", "listing-import.js", "used-prices.js", "detect.js", "estimate.js", "read-page.js");

const catalog = self.AssayEstimate.buildCatalog(self.BUILTIN);
const advert = url => String(url || "").match(/^https:\/\/www\.leboncoin\.fr\/ad\/ordinateurs\/(\d{6,})/)?.[1];
const wait = ms => new Promise(done => setTimeout(done, ms));
const busy = new Set();

async function consider(tabId) {
  const tab = await chrome.tabs.get(tabId).catch(() => null), id = advert(tab?.url);
  // An advert opened in a background tab waits until the person looks at it.
  if (!id || !tab.active || busy.has(tabId)) return;
  const key = `tab-${tabId}`;
  // Once per advert: reopening each time the person comes back to the tab would be a nuisance.
  if ((await chrome.storage.session.get(key))[key] === id) return;
  busy.add(tabId);
  try {
    // The address changes before the page does, so look again until the PC appears.
    for (const ms of [900, 900, 1500]) {
      await wait(ms);
      const now = await chrome.tabs.get(tabId);
      if (advert(now.url) !== id || !now.active) return;
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func: readPage });
      const found = self.AssayEstimate.read(result, catalog);
      // Laptops, single parts and vague adverts stay quiet. The icon still works on them.
      if (found.kind !== "pc" || !(found.gpu || found.gpuChoices.length)) continue;
      // Chrome refuses while its window is not in front, for example as a previous popup closes. Try again.
      if (!await chrome.action.openPopup({ windowId: now.windowId }).then(() => true, () => false)) continue;
      await chrome.storage.session.set({ [key]: id });
      return;
    }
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

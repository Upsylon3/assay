// Regression tests for saving a listing from the extension. Run with `node tests/extension-account.test.js`.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
globalThis.window = globalThis;
(0, eval)(readFileSync(join(__dirname, "../builtin-parts.js"), "utf8"));
globalThis.PVL_CONFIG = { supabaseUrl: "https://example.test", supabaseKey: "k" };
require("../listing-import.js"); require("../detect.js");
const E = require("../estimate.js"), prices = require("../used-prices.js"), { place } = require("../extension/account.js");
const catalog = E.buildCatalog(globalThis.BUILTIN), pricer = E.createPricer(prices, catalog);
const url = "https://www.leboncoin.fr/ad/ordinateurs/1234567890";
const spec = (title, price = 600) => ({ ...E.read({ title, text: "Vendu par Jean Dupont, 06 12 34 56 78", price }, catalog) });

// The site must be able to score what the extension saves, and must reach the same figure.
for (const title of ["PC Ryzen 5 5600 RTX 3060 16 Go DDR4 SSD 1 To", "PC i5-12400F RTX 5060 Ti 16 Go", "PC Ryzen 7 7800X3D RX 9070 XT Z790", "PC i7-6700 GTX 1070"]) {
  const s = spec(title), saved = E.toListing(s, url, globalThis.BUILTIN);
  for (const kind of ["cpu", "gpu"]) assert.ok(globalThis.BUILTIN[kind + "s"].some(r => r[0] === saved[kind + "Name"] && r[1] === saved[kind + "Score"]), `${title}: ${kind} is a real PassMark row`);
  const site = E.ofListing(saved, saved.price, pricer, prices), popup = E.estimate(s, pricer, prices);
  assert.deepEqual([site.fair, site.low, site.high, site.verdict], [popup.fair, popup.low, popup.high, popup.verdict], title);
}

// Nothing the seller wrote may leave the browser.
const listing = E.toListing(spec("Superbe PC de Jean Ryzen 5 5600 RTX 3060"), url, globalThis.BUILTIN);
assert.doesNotMatch(JSON.stringify(listing), /jean|dupont|06 12|superbe/i);
assert.equal(E.toListing(spec("PC RTX 3060"), url, globalThis.BUILTIN), null, "no CPU, not saved");
assert.equal(E.toListing(spec("PC Ryzen 5 5600 RTX 3060"), "https://example.com/x", globalThis.BUILTIN), null, "only adverts are saved");

// Merging into the account
const other = { id: "x", sourceUrl: "https://www.leboncoin.fr/ad/ordinateurs/9999999999", price: 1 }, draft = { type: "import-draft", id: "draft:lbc:1234567890", updatedAt: 1, data: {} };
let r = place([other, draft], listing, false);
assert.deepEqual(r.entries.slice(0, 2), [other, draft], "other entries are left exactly as they were");
assert.equal(r.entries.length, 3);
assert.equal(place(r.entries, listing, false).entries, undefined, "an unchanged advert is not written again");
const edited = r.entries.map(e => e.id === listing.id ? { ...e, ram: 64, notes: "vu", favorite: true } : e);
r = place(edited, { ...listing, price: 550 }, false);
let mine = r.entries.find(e => e.id === listing.id);
assert.deepEqual([mine.price, mine.ram, mine.notes, mine.favorite], [550, 64, "vu", true], "saving by itself only refreshes the price");
assert.ok(mine.updatedAt > listing.updatedAt);
mine = place(edited, listing, true).entries.find(e => e.id === listing.id);
assert.deepEqual([mine.ram, mine.notes], [listing.ram, "vu"], "the button may correct parts but keeps notes");
const deleted = [{ id: listing.id, deleted: true, updatedAt: Date.now() + 5000 }];
assert.equal(place(deleted, listing, false).state, "removed", "a deleted listing does not come back by itself");
const back = place(deleted, listing, true).entries;
assert.ok(back.length === 1 && !back[0].deleted && back[0].updatedAt > deleted[0].updatedAt, "the button can bring it back");
console.log("extension account: all checks passed");

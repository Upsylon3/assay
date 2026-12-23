// Weekly price corrections and the samples behind them. Run with `node tests/market.test.mjs`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { nextMarket } from "../scripts/update-used-prices.mjs";
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
(0, eval)(readFileSync(new URL("../builtin-parts.js", import.meta.url), "utf8"));
require("../listing-import.js"); require("../detect.js");
const prices = require("../used-prices.js"), E = require("../estimate.js"), shipped = JSON.parse(readFileSync(new URL("../market.json", import.meta.url), "utf8"));

// The updater.
const empty = { survey: prices.survey, updated: null, generations: {} }, base = prices.askingRatio;
const row = (gen, move, adverts = 40, rev = 0) => ({ gen, model: `${prices.survey}.${rev}`, adverts, median: base * move });
const next = (rows, market = empty) => nextMarket(market, rows, prices, E.FACTOR, "2027-01-04");
assert.deepEqual(next([]).market, empty, "no samples, no change");
assert.deepEqual(next([row("2021", 0.92, 29)]).changes, [], "too few adverts");
assert.deepEqual(next([row("2021", 1.04)]).changes, [], "noise");
assert.deepEqual(next([row("2021", 0.93)]).market, { ...empty, updated: "2027-01-04", generations: { 2021: { factor: 0.93, rev: 1 } } });
assert.equal(next([row("2021", 0.5)]).market.generations[2021].factor, 0.9, "one run moves 10% at most");
const once = next([row("2021", 0.9)]).market;
assert.deepEqual(next([row("2021", 0.9)], once).changes, [], "samples made with the old prices do not count twice");
assert.equal(next([row("2021", 0.9, 40, 1)], once).market.generations[2021].factor, 0.81);
let low = once; for (let rev = 1; rev < 6; rev++) low = next([row("2021", 0.5, 40, rev)], low).market;
assert.equal(low.generations[2021].factor, E.FACTOR.min);
assert.deepEqual(next([row("2021", 0.5, 40, low.generations[2021].rev)], low).stuck, ["2021"], "the limit is reported");
assert.deepEqual(next([], { ...once, survey: "2020-01" }).market.generations, {}, "a new survey starts afresh");

// Applying it.
const catalog = E.buildCatalog(globalThis.BUILTIN), pricer = E.createPricer(prices, catalog);
const at = (title, market, price) => { E.applyMarket(prices, market); const spec = E.read({ title, text: "", price }, catalog); return { spec, ...E.estimate(spec, pricer, prices) }; };
const pc = "PC Ryzen 5 5600 RTX 3060 16 Go DDR4 SSD 1 To", plain = at(pc, empty), cut = at(pc, once);
assert.ok(Math.abs(cut.fair / plain.fair - 0.9) < 0.02);
assert.ok(Math.abs(cut.parts.reduce((s, p) => s + p.value, 0) - cut.fair) <= 5, "the breakdown still adds up");
assert.equal(at("PC Ryzen 5 7600 RTX 4070 32 Go", once).fair, at("PC Ryzen 5 7600 RTX 4070 32 Go", empty).fair, "other generations stay put");
// The file is downloaded, so a broken or hostile one must change nothing.
for (const bad of [null, {}, "x", { ...once, survey: "2020-01" }, { ...once, generations: { 2021: { factor: 9, rev: 1 } } }, { ...once, generations: { 2021: { factor: "0.9", rev: "1" } } }, { ...once, generations: null }])
  assert.equal(at(pc, bad).fair, plain.fair, JSON.stringify(bad));
assert.equal(shipped.survey, prices.survey, "market.json belongs to the current survey");
assert.deepEqual(Object.keys(E.applyMarket(prices, shipped).market), Object.keys(shipped.generations), "every shipped correction is accepted");

// What a sample holds.
const url = "https://www.leboncoin.fr/ad/ordinateurs/2800000001", sample = (title, price, link = url, market = empty) => { const r = at(title, market, price); return E.toSample(r.spec, r, link, prices); };
const s = sample(pc, 700);
assert.deepEqual(Object.keys(s).sort(), ["advert", "gen", "model", "ratio"]);
assert.deepEqual([s.gen, s.model, s.ratio], ["2021", "2026-10.0", Math.round(700 / plain.fair * 1000) / 1000]);
assert.equal(sample(pc, 700, url, once).model, "2026-10.1");
for (const [why, title, price, link] of [["fake", pc, 100], ["no price", pc, null], ["no processor", "PC gamer RTX 3060 16 Go", 600], ["monitor included", pc + " + écran 27\"", 700], ["not an advert", pc, 700, "https://example.com/1"]])
  assert.equal(sample(title, price, link), null, why);
console.log("market: all checks passed");

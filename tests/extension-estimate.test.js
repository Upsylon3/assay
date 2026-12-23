// Regression tests for the browser extension's price estimate. Run with `node tests/extension-estimate.test.js`.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const repo = join(__dirname, "..");
globalThis.window = globalThis;
(0, eval)(readFileSync(join(repo, "builtin-parts.js"), "utf8"));
require("../listing-import.js"); require("../detect.js");
const prices = require("../used-prices.js"), E = require("../estimate.js");
const catalog = E.buildCatalog(globalThis.BUILTIN), pricer = E.createPricer(prices, catalog);
const run = (title, text = "", price) => { const spec = E.read({ title, text, price }, catalog); return { spec, ...E.estimate(spec, pricer, prices) }; };

// Every quoted part must exist in the catalogue, or a typo would silently fall back to the curve.
for (const kind of ["cpu", "gpu"]) for (const name of Object.keys(prices.quoted[kind]))
  assert.ok(catalog[kind].some(r => globalThis.AssayImport.norm(r[0]) === globalThis.AssayImport.norm(name)), `${name} is missing from the catalogue`);

const typical = "PC Gamer Ryzen 5 5600 / RTX 3060 12 Go / 16 Go RAM DDR4 / SSD 1 To", fair = run(typical).fair;
for (const [share, verdict] of [[0.4, "suspect"], [0.8, "deal"], [1, "good"], [1.2, "high"], [1.5, "over"]])
  assert.equal(run(typical, "", Math.round(fair * share)).verdict, verdict);
assert.equal(run(typical).verdict, null, "no price, no verdict");

// Titles as sellers type them: [title, cpu, gpu, ram, ssd]
const is = (name, want, title) => want === null ? assert.equal(name, null, title) : assert.ok(name && globalThis.AssayImport.norm(name).includes(globalThis.AssayImport.norm(want)), `${title}: ${name}`);
for (const [title, cpu, gpu, ram, ssd] of [
  ["Pc gamer 3080+12600+32GO", "i5-12600", "RTX 3080", 32, null],
  ["Setup 3070 - 10700k - 32Go - 2To - 1440p 27\"", "i7-10700K", "RTX 3070", 32, 2000],
  ["Pc neuf(9800x3d/32g 6000c30/7800xt 16g)", "Ryzen 7 9800X3D", "RX 7800 XT", 32, null],
  ["PC gamer 7800x3d.7800xt.ddr5 32go.b650 .850w gold", "Ryzen 7 7800X3D", "RX 7800 XT", 32, null],
  ["Pc gaming 4070 / ryzen 7 7800x 3d", "Ryzen 7 7800X3D", "RTX 4070", null, null],
  ["Pc gamer RTX 4060 ryzen 5600", "Ryzen 5 5600", "RTX 4060", null, null],
  ["Tour I5 9400F/RTX 2060/16g Ram", "i5-9400F", "RTX 2060", 16, null],
  ["PC i7 3770 - GTX 1060 6Go - 24Go ram - 256go SSD - 1000go D. Dur", "i7-3770", "GTX 1060", 24, 256],
  ["PC i5 6500 / 16G Ddr4 / 1060 6G / SSD 256 +1 T", "i5-6500", "GTX 1060", 16, 256],
  ["PC Ryzen 5 RTX 4070 / 1,25 To", null, "RTX 4070", null, 1250],
  ["PC GTX 1060 – i5-2500K – 8 Go RAM – sans SSD", "i5-2500K", "GTX 1060", 8, 0],
  ["PC Ryzen 5 7600 RX 9060 XT 8 Go", "Ryzen 5 7600", "RX 9060 XT", null, null],
  ["PC Gamer Ryzen 5 5600 RTX 3060 16 Go SSD 1 To", "Ryzen 5 5600", "RTX 3060", 16, 1000],
  ["PC RTX 4060 Ti 16 Go / 32 Go RAM", null, "RTX 4060 Ti", 32, null]
]) {
  const { spec } = run(title);
  is(spec.cpu, cpu, title); is(spec.gpu, gpu, title);
  assert.equal(spec.ram, ram, `RAM: ${title}`); assert.equal(spec.ssd, ssd, `SSD: ${title}`);
}

// A long description mentions parts that are not in the PC. Each line here once blocked the result.
const long = run("PC Gamer sur mesure", `Processeur : AMD Ryzen 5 5600X
Carte graphique : MSI GeForce RTX 3060 Ti Gaming X 8 Go
RAM : Corsair Vengeance 16 Go (2x8 Go) DDR4 3200 MHz
Stockage : SSD NVMe Samsung 1 To (3500 Mo/s) + HDD Seagate 2 To
Alimentation : Corsair 550 W. Intel UHD Graphics 630.
Possibilité de mettre une RTX 4070 plus tard. Plus puissant qu'une RTX 2080 Ti.`);
is(long.spec.cpu, "Ryzen 5 5600X", "long"); is(long.spec.gpu, "RTX 3060 Ti", "long");
assert.deepEqual([long.spec.ram, long.spec.ssd, long.spec.hdd], [16, 1000, 2000]);

// A model number next to the price is not part of it: "3060 600 €" once meant 3,060,600 euros.
for (const [text, price] of [["PC Ryzen 5 5600 RTX 3060 600 €", 600], ["PC RTX 4070 1 200 €", 1200], ["PC RTX 3070\n850€", 850], ["PC RTX 4080 1.450,00 €", 1450]])
  assert.equal(E.read({ title: text.split("\n")[0], text }, catalog).price, price, text);

// The power supply: read when named, never taken from what a card draws or needs.
for (const [title, text, w, gold] of [
  ["PC Ryzen 5 5600 RTX 3060 850W Gold", "", 850, true], ["PC gamer 7800x3d.7800xt.ddr5 32go.b650 .850w gold", "", 850, true],
  ["PC RTX 3060", "Alimentation : Corsair 550 W", 550, false], ["PC RTX 3060", "Alim be quiet! 650W 80+ Bronze", 650, false],
  ["PC RTX 3060", "Alimentation Corsair RM850x", 850, true], ["PC RTX 3060", "Alimentation : MSI MAG A650BN 650 watts - 80 Plus Gold", 650, true],
  ["PC RTX 3060", "La carte consomme 170W, alimentation 550W recommandée", null, false], ["PC RTX 4090", "Carte de 450W, très puissante", null, false],
  ["PC RTX 3060", "Alimentation neuve", null, false], ["PC RTX 3060", "Enceintes 500W offertes", null, false], ["PC RTX 3060 750€", "", null, false]
]) { const { spec } = run(title, text); assert.deepEqual([spec.psu, spec.psuGold], [w, gold], `${title} | ${text}`); }
const psu = extra => run("PC Ryzen 5 5600 RTX 3060 16 Go DDR4 SSD 1 To " + extra);
assert.equal(psu("850W Gold").fair - psu("").fair, 30);
assert.ok(psu("450W").fair < psu("").fair);
assert.equal(E.ofListing(E.toListing({ ...psu("850W Gold").spec, price: 600 }, "https://www.leboncoin.fr/ad/ordinateurs/2800000001", globalThis.BUILTIN), 600, pricer, prices).fair, psu("850W Gold").fair, "a saved listing keeps its power supply");

// Real doubt stays visible, and a missing processor widens the range instead of blocking it.
const two = run("PC Ryzen 5 5600 RTX 3060 ou RTX 3070");
assert.equal(two.ok, false); assert.equal(two.spec.gpuChoices.length, 2);
const width = r => r.high - r.low;
assert.ok(width(run("PC gamer RTX 3060 16 Go RAM SSD 500 Go")) > width(run("PC Ryzen 5 5600 RTX 3060 16 Go RAM SSD 500 Go")));
assert.equal(run("PC bureautique i5-12400F 16 Go").ok, false, "an unmentioned graphics card is asked for");
assert.equal(run("PC sans carte graphique Ryzen 5 5600 16 Go").ok, true, "an explicit absence is an answer");
assert.equal(run("PC portable gamer RTX 3060 Ryzen 7 5800H").spec.kind, "laptop");
assert.equal(run("Carte graphique RTX 3060 Ti").spec.kind, "component");

assert.equal(run("PC Ryzen 5 7600 RTX 5070").parts[2].label, "RAM 16 Go DDR5", "AM5 only takes DDR5");
assert.ok(pricer("gpu", "GeForce RTX 5060 Ti", 16).value > pricer("gpu", "GeForce RTX 5060 Ti", 8).value);
assert.ok(pricer("gpu", "GeForce RTX 3060", 8).value < pricer("gpu", "GeForce RTX 3060", 12).value);
assert.ok(pricer("cpu", "AMD Ryzen 7 5800X3D").value > pricer("cpu", "AMD Ryzen 7 5800X").value * 1.4, "gaming cache carries a premium");
assert.equal(pricer("gpu", "GeForce RTX 3090"), null, "24 GB cards do not follow the curve");
for (const name of ["Quadro RTX 4000", "GeForce RTX 3060 Laptop GPU"]) assert.equal(pricer("gpu", name), null);

const fixture = JSON.parse(readFileSync(join(__dirname, "fixtures/leboncoin-product.json"), "utf8"));
const real = run(fixture.name, fixture.description.replace(/<[^>]+>/g, " "), fixture.offers.price);
assert.ok(real.ok && real.spec.ram === 32 && real.spec.ssd === 2000);
console.log("typical", run(typical).low, run(typical).high, "| fixture", fixture.offers.price, "vs", real.low, real.high, real.verdict);
console.log("extension estimate: all checks passed");

// Regression tests for the browser extension's price estimate. Run with `node tests/extension-estimate.test.js`.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const repo = join(__dirname, "..");
globalThis.window = globalThis;
(0, eval)(readFileSync(join(repo, "builtin-parts.js"), "utf8"));
require("../listing-import.js");
const prices = require("../extension/used-prices.js"), E = require("../extension/estimate.js");
const catalog = E.buildCatalog(globalThis.BUILTIN), pricer = E.createPricer(prices, catalog);
const run = (title, text = "", price) => { const spec = E.read({ title, text, price }, catalog); return { spec, ...E.estimate(spec, pricer, prices) }; };

// Every quoted part must exist in the catalogue, or a typo would silently fall back to the curve.
for (const kind of ["cpu", "gpu"]) for (const name of Object.keys(prices.quoted[kind]))
  assert.ok(catalog[kind].some(r => globalThis.AssayImport.norm(r[0]) === globalThis.AssayImport.norm(name)), `${name} is missing from the catalogue`);

const typical = "PC Gamer Ryzen 5 5600 / RTX 3060 12 Go / 16 Go RAM DDR4 / SSD 1 To";
assert.equal(run(typical, "", 600).verdict, "fair");
assert.equal(run(typical, "", 950).verdict, "over");
assert.equal(run(typical, "", 420).verdict, "good");
assert.equal(run(typical, "", 200).verdict, "suspect");
assert.equal(run(typical).verdict, null, "no price, no verdict");

// Shorthand and memory size
assert.match(run("PC gamer r5 5600x 3060ti 16go ddr4 ssd 500 go", "", 600).spec.gpu, /3060 Ti$/);
assert.match(run("PC gamer r5 5600x 3060ti 16go ddr4 ssd 500 go", "", 600).spec.cpu, /5600X$/);
assert.ok(run("PC Ryzen 5 7600 RTX 5060 Ti 16 Go", "").parts[0].value > run("PC Ryzen 5 7600 RTX 5060 Ti 8 Go", "").parts[0].value);
assert.match(run("PC Ryzen 5 7600 RX 9060 XT 8 Go", "").spec.gpu, /9060 XT$/, "a card listed only per memory size keeps its suffix");
assert.equal(run("PC R5 5600 RTX 3060 12 Go / 16 Go RAM / SSD 1 To", "").spec.ssd, 1000, "card memory is not a storage option");
assert.ok(pricer("cpu", "AMD Ryzen 7 5800X3D").value > pricer("cpu", "AMD Ryzen 7 5800X").value * 1.4, "gaming cache carries a premium");
assert.equal(pricer("gpu", "GeForce RTX 3090"), null, "24 GB cards do not follow the curve");
assert.ok(pricer("gpu", "GeForce RTX 3060", 8).value < pricer("gpu", "GeForce RTX 3060", 12).value);
const width = r => r.high - r.low;
assert.ok(width(run("PC Ryzen 5 5600 RTX 3060")) > width(run("PC Ryzen 5 5600 RTX 3060 16 Go RAM DDR4 SSD 500 Go")), "missing details widen the range");
assert.equal(run("PC Ryzen 5 7600 RTX 5070", "").parts[2].label, "RAM 16 Go DDR5", "AM5 only takes DDR5");
assert.match(run("PC i7-6700 GTX 1070 16 Go DDR4", "").spec.cpu, /i7-6700$/, "PassMark clock suffix is ignored");

// Never guess
assert.equal(run("PC bureautique i5-12400F 16 Go").ok, false, "no GPU, no estimate");
assert.equal(run("PC Ryzen 5 5600 avec RTX 3060 ou RTX 3070").ok, false, "two GPUs, no estimate");
assert.equal(run("PC portable gamer RTX 3060 Ryzen 7 5800H").spec.kind, "skip");
for (const name of ["Quadro RTX 4000", "GeForce RTX 3060 Laptop GPU"]) assert.equal(pricer("gpu", name), null);

const fixture = JSON.parse(readFileSync(join(__dirname, "fixtures/leboncoin-product.json"), "utf8"));
const real = run(fixture.name, fixture.description.replace(/<[^>]+>/g, " "), fixture.offers.price);
assert.ok(real.ok && real.spec.ram === 32 && real.spec.ssd === 2000);
console.log("typical", run(typical).low, run(typical).high, "| fixture", fixture.offers.price, "vs", real.low, real.high, real.verdict);
console.log("extension estimate: all checks passed");

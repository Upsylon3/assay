// Real advert titles with what a person reads in them: [title, cpu, gpu, ram]. Run with `node tests/real-adverts.test.js`.
// Add every misread advert that gets reported. All must pass: a fix for one title must not break another.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
globalThis.window = globalThis;
(0, eval)(readFileSync(join(__dirname, "../builtin-parts.js"), "utf8"));
require("../listing-import.js"); require("../detect.js");
const E = require("../estimate.js"), catalog = E.buildCatalog(globalThis.BUILTIN), norm = globalThis.AssayImport.norm;

// The whole model has to match, not just the start: reading a 3060 Ti as a 3060 is exactly the mistake to catch.
const bare = name => norm(name || "").replace(/^(?:intel core |amd |nvidia |geforce |radeon )+/, "").replace(/ \d+ ?gb$/, "");
const ends = (name, want) => bare(name).split(/[ -]/).join(" ").endsWith(" " + norm(want)) || bare(name) === norm(want);
const rows = JSON.parse(readFileSync(join(__dirname, "fixtures/real-adverts.json"), "utf8")), wrong = [];
for (const [title, cpu, gpu, ram] of rows) {
  const got = E.read({ title, text: "" }, catalog);
  if (!ends(got.cpu, cpu) || !ends(got.gpu, gpu) || got.ram !== ram) wrong.push(`${title}\n  wanted ${cpu} | ${gpu} | ${ram}\n  got    ${got.cpu} | ${got.gpu} | ${got.ram}`);
}
if (wrong.length) { console.error(wrong.join("\n")); console.error(`${wrong.length} of ${rows.length} adverts misread`); process.exit(1); }
console.log(`real adverts: all ${rows.length} titles read correctly`);

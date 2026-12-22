// Moves used prices between two surveys, from what adverts ask now. Usage: node scripts/update-used-prices.mjs
// Reads one median per generation from the shared database and rewrites market.json when a generation has clearly moved.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), require = createRequire(import.meta.url);

// Below 5% a move is within the noise of 30 adverts. Above 10% in one week it is more likely a fault or an attack than
// the market, because anyone can send samples, so one run never goes further than that.
export const QUIET = 0.05, STEP = 0.1;

/* The asking ratio of each generation, divided by what it was when the survey was new, is how far prices moved.
   `rev` goes up with each correction, and only samples made with the current one count: older ones were compared
   with the previous prices and would apply the same move twice. */
export function nextMarket(market, rows, prices, limits, today) {
  const generations = structuredClone(market.survey === prices.survey ? market.generations : {}), changes = [], stuck = [];
  for (const gen of Object.keys(prices.curves.gpu)) {
    const now = generations[gen] || { factor: 1, rev: 0 }, row = rows.find(r => r.gen === gen && r.model === `${prices.survey}.${now.rev}`);
    if (!row || !(row.adverts >= 30) || !(row.median > 0)) continue;
    const move = row.median / prices.askingRatio;
    if (Math.abs(move - 1) < QUIET) continue;
    const wanted = now.factor * Math.min(1 + STEP, Math.max(1 - STEP, move));
    const factor = Math.round(Math.min(limits.max, Math.max(limits.min, wanted)) * 1000) / 1000;
    // At the limit the survey itself is out of date, and a correction on top of it would only hide that.
    if (factor !== Math.round(wanted * 1000) / 1000) stuck.push(gen);
    if (factor === now.factor) continue;
    generations[gen] = { factor, rev: now.rev + 1 };
    changes.push(`${gen}: ${now.factor} -> ${factor} (${row.adverts} adverts, asking ${row.median} against ${prices.askingRatio})`);
  }
  return { market: { survey: prices.survey, updated: changes.length ? today : market.updated, generations }, changes, stuck };
}

async function main() {
  globalThis.window = globalThis;
  require("../config.js"); require("../listing-import.js"); require("../detect.js");
  const prices = require("../used-prices.js"), { FACTOR } = require("../estimate.js"), path = join(root, "market.json");
  const { supabaseUrl, supabaseKey } = globalThis.PVL_CONFIG;
  const r = await fetch(`${supabaseUrl}/rest/v1/rpc/market_ratios`, { method: "POST", headers: { apikey: supabaseKey, "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Could not read the price samples: HTTP ${r.status}`);
  const rows = await r.json();
  const { market, changes, stuck } = nextMarket(JSON.parse(readFileSync(path, "utf8")), rows, prices, FACTOR, new Date().toISOString().slice(0, 10));
  if (changes.length) writeFileSync(path, JSON.stringify(market, null, 2) + "\n");
  console.log(changes.length ? changes.join("\n") : rows.length ? "No generation has moved enough to change its price." : "Fewer than 30 adverts in every generation. Prices stay as surveyed.");
  if (stuck.length) console.log(`::warning::${stuck.join(", ")} reached the correction limit. Re-survey used prices.`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) await main();

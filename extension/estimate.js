/* Turns a parsed advert into a fair-price range. Pure functions: no DOM, network or storage. */
(function (root) {
  "use strict";
  const norm = value => root.AssayImport.norm(String(value || "").replace(/@.*$/, ""));

  // Adverts use shorthand the main importer deliberately ignores because it feeds a saved database.
  // Here every field stays visible and editable, so a slightly more generous reading is worth it.
  const expand = text => String(text || "")
    .replace(/\br\s?([3579])[\s-]+(?=\d{4})/gi, "ryzen $1 ")
    // "12 Go / 16 Go RAM" is a card then memory, not a choice of two drives, which is how the importer reads it.
    .replace(/\s*\/\s*(?=\d+\s*(?:go|gb)\s*(?:de\s+)?(?:ram|ddr|rgb))/gi, " ; ")
    .replace(/(^|[^\w])(?:rtx\s*)?((?:20|30|40|50)[5-9]0)\s*(ti|super)\b/gi, "$1rtx $2 $3");

  // PassMark suffixes some Intel names with "@ 3.40GHz", which no seller writes.
  // Laptop, workstation and server parts have a different used market, so they get no price at all.
  const NOT_DESKTOP = /laptop|mobile|max-q|quadro|radeon pro|firepro|tesla|xeon|epyc|threadripper|opteron|embedded|\bpro\s+w\d/i;
  function buildCatalog(builtin) {
    const tidy = rows => rows.filter(([name]) => !NOT_DESKTOP.test(name)).map(([name, score]) => [name.replace(/\s*@.*$/, ""), score]);
    const gpu = tidy(builtin.gpus), have = new Set(gpu.map(r => norm(r[0])));
    // PassMark lists some cards only per memory size ("RTX 5060 Ti 8GB"). Without a bare name to match,
    // the parser would fall back to the plain "RTX 5060", a cheaper card.
    for (const [name, score] of [...gpu]) {
      const bare = name.replace(/ \d+\s?GB$/i, "");
      if (!have.has(norm(bare))) { have.add(norm(bare)); gpu.push([bare, score]); }
    }
    return { cpu: tidy(builtin.cpus), gpu };
  }

  // Parts of one generation follow one price curve. Across generations they do not: a GTX 1080 and an
  // RTX 3060 score alike, yet the RTX sells for twice as much. One global curve would hide that.
  const family = {
    gpu(n) {
      if (/^gtx \d/.test(n) || /^rx [45]\d\d\b/.test(n)) return "old";
      if (/^rtx 20|^rx 5\d{3}/.test(n)) return "2019";
      if (/^rtx 30|^rx 6\d{3}/.test(n)) return "2021";
      if (/^rtx 40|^rx 7\d{3}/.test(n)) return "2023";
      if (/^rtx 50|^rx 9\d{3}/.test(n)) return "2025";
      return null;
    },
    cpu(n) {
      if (/^ryzen \d [789]\d{3}/.test(n)) return "am5";
      if (/^ryzen \d [1-5]\d{3}/.test(n)) return "am4";
      if (/^i\d 1[234]\d{3}|^ultra/.test(n)) return "intelNew";
      if (/^i\d \d{4,5}/.test(n)) return "intelOld";
      return null;
    }
  };
  // These cards were sold in two memory sizes at clearly different prices.
  const TWO_SIZES = /^(rtx 4060 ti|rtx 5060 ti|rx 9060 xt)$/;

  function createPricer(prices, catalog) {
    const quoted = kind => new Map(Object.entries(prices.quoted[kind]).map(([name, value]) => [norm(name), value]));
    const known = { cpu: quoted("cpu"), gpu: quoted("gpu") };
    const score = { cpu: new Map(catalog.cpu.map(r => [norm(r[0]), r[1]])), gpu: new Map(catalog.gpu.map(r => [norm(r[0]), r[1]])) };

    // `spread` is how far off the figure may be, as a share. Curve prices are weaker than quoted ones.
    return function price(kind, name, vramGB) {
      const n = norm(name), base = n.replace(/ \d+ ?gb$/, ""), vram = vramGB || Number(n.match(/ (\d+) ?gb$/)?.[1]) || null;
      // The quoted RTX 3060 is the 12 GB card. The 8 GB one is slower and cheaper, so it uses the curve.
      if (known[kind].has(base) && !(base === "rtx 3060" && vram === 8)) return { value: known[kind].get(base), spread: 0.12, known: true };
      // 24 GB cards sell for far more than benchmarks suggest. A fitted price would be confidently wrong.
      if (/3090|titan/.test(n)) return null;
      const s = score[kind].get(base === "rtx 3060" && vram === 8 ? "rtx 3060 8gb" : n) || score[kind].get(base), c = prices.curves[kind][family[kind](n)];
      if (!s || !c) return null;
      let value = c.at * (s / c.score0) ** c.slope, spread = c.spread;
      if (kind === "cpu" && /x3d$/.test(n)) { value *= prices.x3dFactor; spread = 0.25; }
      if (kind === "gpu" && vram === 16 && TWO_SIZES.test(base)) value *= prices.vram16Factor;
      return { value: Math.max(10, value), spread, known: false };
    };
  }

  // VRAM decides the price of cards sold in two sizes, and sits right after the model name in adverts.
  function vramNear(text, gpuName) {
    const m = (" " + norm(text) + " ").split(" " + norm(gpuName).replace(/ \d+ ?gb$/, "") + " ").slice(1);
    for (const after of m) { const hit = after.match(/^(?:[a-z]+ ){0,4}?(\d{1,2}) ?(?:go|gb|g)\b(?! (?:de )?(?:ram|ddr))/); if (hit) return Number(hit[1]); }
    return null;
  }

  // An assumed part could be half the size or double, so it must widen the range rather than hide in it.
  const UNSTATED = 0.7;
  function estimate(spec, pricer, prices) {
    const cpu = spec.cpu && pricer("cpu", spec.cpu), gpu = spec.gpu && pricer("gpu", spec.gpu, spec.vram);
    if (!cpu || !gpu) return { ok: false, missing: [!cpu && "cpu", !gpu && "gpu"].filter(Boolean) };
    const assumed = [];
    // DDR5-only sockets make the RAM type certain even when the seller omits it.
    const type = spec.ramType || (/ryzen \d (?:7|8|9)\d{3}/.test(norm(spec.cpu)) ? "DDR5" : "DDR4");
    const ram = spec.ram ?? (assumed.push("16 Go de RAM"), 16);
    const ssd = spec.ssd ?? (assumed.push("SSD de 500 Go"), 500);
    const parts = [
      { label: "Carte graphique", value: gpu.value, spread: gpu.spread, known: gpu.known },
      { label: "Processeur", value: cpu.value, spread: cpu.spread, known: cpu.known },
      { label: `RAM ${ram} Go ${type}`, value: ram * prices.ramPerGB[type], spread: spec.ram != null ? 0.2 : UNSTATED, known: spec.ram != null },
      { label: "Stockage", value: ssd * prices.ssdPerGB + (spec.hdd || 0) * prices.hddPerGB, spread: spec.ssd != null ? 0.3 : UNSTATED, known: spec.ssd != null },
      { label: "Carte mère, alim, boîtier", value: prices.platform[type], spread: 0.3, known: false }
    ];
    const fair = parts.reduce((s, p) => s + p.value, 0);
    // Errors partly cancel out, but not fully: all prices move with the same market. Halfway is the compromise.
    const sum = parts.reduce((s, p) => s + p.value * p.spread, 0), quad = Math.hypot(...parts.map(p => p.value * p.spread));
    const margin = (sum + quad) / 2, round = v => Math.round(v / 10) * 10;
    const low = round(fair - margin), high = round(fair + margin);
    return { ok: true, fair: round(fair), low, high, parts, assumed, verdict: spec.price > 0 ? verdict(spec.price, fair, low, high) : null };
  }

  // Far below the parts' resale value is a warning, not a win: that is what fake adverts look like.
  function verdict(price, fair, low, high) {
    if (price < fair * 0.55) return "suspect";
    if (price < low) return "good";
    if (price <= high) return "fair";
    return price <= high * 1.25 ? "high" : "over";
  }

  function read(record, catalog) {
    const text = expand([record.title, record.text].filter(Boolean).join("\n"));
    const parsed = root.AssayImport.parse({ ...record, title: expand(record.title), text: expand(record.text) }, catalog);
    const gpu = parsed.gpu ? parsed.gpu[0] : null;
    return { ...parsed, cpu: parsed.cpu ? parsed.cpu[0] : null, gpu, vram: gpu ? vramNear(text, gpu) : null };
  }

  root.AssayEstimate = { buildCatalog, createPricer, estimate, read, vramNear };
  if (typeof module !== "undefined") module.exports = root.AssayEstimate;
})(typeof window === "undefined" ? globalThis : window);

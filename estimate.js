/* Turns a parsed advert into a fair-price range. Pure functions: no DOM, network or storage. */
(function (root) {
  "use strict";
  const norm = value => root.AssayImport.norm(String(value || "").replace(/@.*$/, ""));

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
      if (/^i[79] \d{4,5}/.test(n)) return "i7Old";
      if (/^i\d \d{4,5}/.test(n)) return "i5Old";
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
      if (known[kind].has(base) && !(base === "rtx 3060" && vram === 8)) return { value: known[kind].get(base), spread: 0.08, known: true };
      // 24 GB cards sell for far more than benchmarks suggest. A fitted price would be confidently wrong.
      if (/3090|titan/.test(n)) return null;
      const s = score[kind].get(base === "rtx 3060" && vram === 8 ? "rtx 3060 8gb" : n) || score[kind].get(base), c = prices.curves[kind][family[kind](n)];
      if (!s || !c) return null;
      // A bent curve turns back up past its lowest point; below that, cheaper parts stay at the lowest price.
      const x = c.bend ? Math.max(Math.log(s / c.score0), -c.slope / (2 * c.bend)) : Math.log(s / c.score0);
      let value = c.at * Math.exp(c.slope * x + (c.bend || 0) * x * x), spread = c.spread;
      if (kind === "cpu" && /x3d$/.test(n)) { value *= prices.x3dFactor; spread = 0.2; }
      if (kind === "gpu" && vram === 16 && TWO_SIZES.test(base)) value *= prices.vram16Factor;
      return { value: Math.max(10, value), spread, known: false };
    };
  }

  // An assumed part could be half the size or double, so it must widen the range rather than hide in it.
  const UNSTATED = 0.5;
  // The site's own assumptions, so that a PC with missing details is worth the same in both places.
  const ASSUMED = { ram: 16, ssd: 1000 };
  // DDR5-only sockets make the RAM type certain even when the seller omits it.
  const FACTOR = { min: 0.8, max: 1.25 };
  /* market.json moves whole PCs of one generation up or down between two surveys. It is downloaded, so it is
     checked like any outside data: another survey's file, an unknown generation or a wild factor changes nothing. */
  function applyMarket(prices, market) {
    const clean = {};
    if (market?.survey === prices.survey) for (const gen of Object.keys(prices.curves.gpu)) {
      const m = market.generations?.[gen];
      if (m && Number.isInteger(m.rev) && m.rev > 0 && m.factor >= FACTOR.min && m.factor <= FACTOR.max) clean[gen] = { factor: m.factor, rev: m.rev };
    }
    prices.market = clean;
    return prices;
  }

  /* What one advert says about the market, and nothing else: the card's generation, the asking price as a share of
     our estimate, and which revision of our prices that was. Null when the comparison would mislead. */
  function toSample(spec, result, url, prices) {
    const id = root.AssayImport.key({ sourceUrl: root.AssayImport.url(url) }), gen = spec.gpu && family.gpu(norm(spec.gpu));
    // A monitor or keyboard in the price, or a guessed processor, says nothing about what the PC's parts go for.
    if (!result.ok || !gen || !spec.cpu || spec.setup || !(spec.price > 0) || !id.startsWith("lbc:")) return null;
    const ratio = Math.round(spec.price / result.fair * 1000) / 1000;
    // Fake adverts and typing mistakes are not the market.
    if (ratio < 0.55 || ratio > 2.5) return null;
    return { advert: id, gen, ratio, model: `${prices.survey}.${prices.market?.[gen]?.rev || 0}` };
  }

  const typeOf = cpu => /^ryzen \d [789]\d{3}|^ultra/.test(norm(cpu)) ? "DDR5" : /^i\d [2-4]\d{3}(?!\d)/.test(norm(cpu)) ? "DDR3" : "DDR4";
  function estimate(spec, pricer, prices) {
    // Only the graphics card is essential: it is the one part whose absence moves the price by hundreds.
    const none = /^aucune/i.test(spec.gpu || "");
    const gpu = none ? { value: 0, spread: 0, known: true } : spec.gpu && pricer("gpu", spec.gpu, spec.vram);
    const exact = spec.cpu && pricer("cpu", spec.cpu);
    if (!gpu || spec.cpu && !exact) return { ok: false, missing: [!gpu && "gpu", spec.cpu && !exact && "cpu"].filter(Boolean) };
    const assumed = [], cpu = exact || { value: prices.cpuTier[spec.tier] || prices.cpuUnknown, spread: spec.tier ? 0.4 : UNSTATED, known: false };
    if (!exact) assumed.push(spec.tier ? `processeur moyen de sa gamme` : "processeur moyen");
    const type = spec.ramType || typeOf(spec.cpu);
    const old = type === "DDR4" && /^i\d [6-9]\d{3}(?!\d)|^ryzen \d [12]\d{3}/.test(norm(spec.cpu));
    const ram = spec.ram ?? (assumed.push(`${ASSUMED.ram} Go de RAM`), ASSUMED.ram);
    const ssd = spec.ssd ?? (assumed.push("SSD de 1 To"), ASSUMED.ssd);
    const psu = spec.psu ? prices.psu.rows.find(r => spec.psu >= r[0]) : null;
    const parts = [
      ...(none ? [] : [{ label: "Carte graphique", ...gpu }]),
      { label: "Processeur", ...cpu },
      { label: `RAM ${ram} Go ${type}`, value: ram * prices.ramPerGB[type], spread: spec.ram != null ? 0.12 : UNSTATED, known: spec.ram != null },
      { label: "Stockage", value: ssd * prices.ssdPerGB + (spec.hdd || 0) * prices.hddPerGB, spread: spec.ssd != null ? 0.25 : UNSTATED, known: spec.ssd != null },
      ...(psu ? [{ label: `Alimentation ${spec.psu} W${spec.psuGold ? " Gold ou mieux" : ""}`, value: psu[spec.psuGold ? 2 : 1], spread: 0.3, known: true }] : []),
      { label: psu ? "Carte mère, boîtier" : "Carte mère, alim, boîtier", value: prices.platform[old ? "old" : type] - (psu ? prices.psu.assumed : 0) + (spec.board === "high" ? prices.highBoardExtra : 0), spread: 0.2, known: false }
    ];
    // Applied to every part, so the breakdown still adds up to the total.
    const factor = !none && prices.market?.[family.gpu(norm(spec.gpu))]?.factor || 1;
    for (const p of parts) p.value *= factor;
    const fair = parts.reduce((s, p) => s + p.value, 0);
    // The parts are priced from separate sources, so their errors are independent and add as squares.
    const margin = Math.hypot(...parts.map(p => p.value * p.spread)), round = v => Math.round(v / 10) * 10;
    return { ok: true, fair: round(fair), low: round(fair - margin), high: round(fair + margin), parts, assumed, verdict: spec.price > 0 ? verdict(spec.price / fair) : null };
  }

  /* `ratio` is the asking price over what the parts really sell for. A strict scale is fair to buyers because
     open adverts ask far more than sold ones went for: 280 EUR against 220 for an RTX 3060 (Zeus PC, October
     2026). A price at the sold value is therefore already a good one, and anything clearly above it is worth
     haggling over. Far below it is a warning, not a win: that is what fake adverts look like. */
  function verdict(ratio) {
    if (ratio < 0.55) return "suspect";
    if (ratio < 0.92) return "deal";
    if (ratio <= 1.1) return "good";
    return ratio <= 1.3 ? "high" : "over";
  }

  let cached = null;
  function read(record, catalog) {
    if (cached?.catalog !== catalog) cached = { catalog, detect: root.AssayDetect.createDetector(catalog) };
    // The importer still reads the price. Everything about parts comes from the detector.
    const { price } = root.AssayImport.parse({ title: record.title, text: record.text, price: record.price }, { cpu: [], gpu: [] });
    return { ...cached.detect(record), price };
  }

  /* The site stores PassMark's own row for each part, while adverts and the popup use tidier names
     ("RTX 5060 Ti" for "GeForce RTX 5060 Ti 8GB"). Without the exact row, the site could not score the PC. */
  function partRow(name, rows, vram) {
    const wanted = norm(name), exact = rows.find(r => r[0] === name) || rows.find(r => !NOT_DESKTOP.test(r[0]) && norm(r[0]) === wanted);
    if (exact) return [exact[0], exact[1]];
    const sizes = rows.filter(r => !NOT_DESKTOP.test(r[0]) && norm(r[0]).replace(/ \d+ ?gb$/, "") === wanted);
    const row = sizes.find(r => Number(r[0].match(/(\d+)\s?GB$/i)?.[1]) === vram) || sizes.sort((a, b) => a[1] - b[1])[0];
    return row ? [row[0], row[1]] : null;
  }

  // What a saved listing is worth. The site and the extension both come through here, so they cannot disagree.
  const ofListing = (it, price, pricer, prices) => estimate({
    cpu: it.cpuName, gpu: it.gpuName, vram: it.vram || null, board: it.board || null, psu: it.psu || null, psuGold: !!it.psuGold, hdd: it.hdd, price,
    ram: it.ramUnknown ? null : it.ram, ramType: it.ramUnknown || it.ramTypeUnknown ? null : it.ramType, ssd: it.ssdUnknown ? null : it.ssd
  }, pricer, prices);

  /* A listing for the site, or null when it could not be scored there. It holds the parts, the price and the
     link, and deliberately nothing the seller wrote: no title, no description, no name. */
  function toListing(spec, url, builtin, now = Date.now()) {
    const cpu = spec.cpu && partRow(spec.cpu, builtin.cpus, null), gpu = spec.gpu && partRow(spec.gpu, builtin.gpus, spec.vram);
    const link = root.AssayImport.url(url), id = root.AssayImport.key({ sourceUrl: link });
    if (!cpu || !gpu || !(spec.price > 0) || !id.startsWith("lbc:")) return null;
    const short = n => n.replace(/^(?:AMD|Intel|GeForce|Radeon)\s+/, "").replace(/\s*@.*$/, "");
    return {
      id: id.replace(":", "-"), name: `${short(cpu[0])} + ${short(gpu[0])}`, sourceUrl: link, source: "extension",
      cpuName: cpu[0], cpuScore: cpu[1], gpuName: gpu[0], gpuScore: gpu[1], vram: spec.vram || null, board: spec.board || null, psu: spec.psu || null, psuGold: !!spec.psuGold,
      ram: spec.ram || ASSUMED.ram, ramUnknown: !spec.ram, ramType: spec.ramType || typeOf(spec.cpu), ramTypeUnknown: !spec.ramType,
      ssd: spec.ssd ?? ASSUMED.ssd, ssdUnknown: spec.ssd == null, hdd: spec.hdd || 0, price: spec.price,
      setup: false, setupAmt: null, aesthetic: "neutral", favorite: false, available: true, notes: "", description: "", checkedAt: now, updatedAt: now
    };
  }

  root.AssayEstimate = { FACTOR, applyMarket, toSample, partRow, ofListing, toListing, buildCatalog, createPricer, estimate, read };
  if (typeof module !== "undefined") module.exports = root.AssayEstimate;
})(typeof window === "undefined" ? globalThis : window);

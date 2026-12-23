/* Finds the parts of a PC in a French advert. Pure functions: no DOM, network or storage.
   It looks for the shape of a model number ("3080 fe", "rx7800xt", "ryzen 5600") and then checks that the
   catalogue knows it. Searching for every catalogue name instead was the first design, and it failed half
   the time: "alimentation 550 W" matched a Radeon 550, while "3080+12600" matched nothing. */
(function (root) {
  "use strict";
  const flat = v => String(v || "").normalize("NFKD").replace(/[\u0300-\u036f™®©]/g, "").toLowerCase().replace(/[\u00a0\u202f]/g, " ").replace(/[‐-―]/g, "-").replace(/\*/g, " ")
    // "7800X 3D" and "7800x3d.7800xt" are one model and two parts: spacing and dots are typed at random.
    .replace(/(\d{4})\s?x\s*(?:vs\s*)?3\s?d\b/g, "$1x3d").replace(/(?<=[a-z]{2}|\dx|\dd)\.(?=[a-z\d])/g, " | ").replace(/\bd\. ?dur\b/g, "disque dur");
  const key = name => root.AssayImport.norm(String(name).replace(/@.*$/, ""));

  // Only these numbers may stand alone. The missing ones are also Ryzen, screen or speed figures.
  const NVIDIA = { rtx: /^(20[678]0|30[5-9]0|40[5-9]0|50[5-9]0)$/, gtx: /^(9[5-8]0|10[3-8]0|16[356]0)$/ };
  const RADEON = /^(4[678]0|5[5-9]0|5[3567]00|6[3-9]00|6[679]50|7[6-9]00|90[67]0)$/;
  const BARE_RADEON = /^(6[6789]00|6[79]50|7800|90[67]0)$/;
  // A number followed by one of these is a speed, price, size or resolution, not a model.
  const NOT_MODEL = /^\s*(?:€|eur|mhz|ghz|mt|mo\b|mb|go\/s|w\b|watts?|tr|rpm|x\s*\d{3,4}|[,.]\d|h\b|km|p\b|dpi|hz)/;
  // The words before a part tell whether it is in the PC or merely talked about.
  const HYPOTHETICAL = /(upgrade|evoluer?|evoluti(?:f|on)|evolutif|compatib|jusqu.?a|possib|passer (?:a|sur)|equivalen|similaire|comparable|mieux que|meilleure? que|superieure? a|proche d|niveau d|remplac|changer|echange|ancienn|cherche|recherche|au lieu|avant|contre|acheter|autre pc|ajouter|supporte|puissante? qu|options?|a rajouter|pas de|sans)[^.\n;|]{0,45}$/;

  function gpuHits(t, known) {
    const hits = [], re = /(?<![\d.,])(?:\b(rtx|gtx|rx|radeon|geforce|gt)[\s-]*(?:rtx|gtx|rx)?[\s-]*)?(?<![\d.,])(\d{3,4})\s?-?\s?(ti\s?super|tis|ti|super|xtx|xt|gre|x3d|x|g|s)?(?![\da-z]*\d*(?:€))(?![a-z\d])/g;
    for (const m of t.matchAll(re)) {
      const [all, prefix, num, rawSuffix = ""] = m, end = m.index + all.length;
      if (/^(x3d|x|g)$/.test(rawSuffix) || !rawSuffix && NOT_MODEL.test(t.slice(end)) || !prefix && /(?:ryzen|\br)\s*[3579]?[\s-]*$/.test(t.slice(Math.max(0, m.index - 12), m.index))) continue;
      const suffix = { "ti super": " Ti SUPER", tisuper: " Ti SUPER", tis: " Ti SUPER", ti: " Ti", super: " SUPER", s: " SUPER", xt: " XT", xtx: " XTX", gre: " GRE" }[rawSuffix] || "";
      const amdMark = /^( XT| XTX| GRE)$/.test(suffix), nvMark = /Ti|SUPER/.test(suffix);
      const line = NVIDIA.rtx.test(num) && !amdMark && !/^(rx|radeon|gtx)$/.test(prefix) ? "RTX" : NVIDIA.gtx.test(num) && /^(gtx|geforce|rtx)$/.test(prefix) || NVIDIA.gtx.test(num) && nvMark || /^(10[67]0|16[56]0)$/.test(num) ? "GTX"
        : RADEON.test(num) && !nvMark && (/^(rx|radeon)$/.test(prefix) || amdMark || BARE_RADEON.test(num)) ? "RX" : null;
      if (!line) continue;
      // Sellers drop suffixes on models that exist in one version only ("RX 6500").
      const base = `${line} ${num}`, tries = suffix ? [base + suffix] : line === "RX" ? [base, base + " XT"] : [base];
      const name = tries.map(n => known.get(key(n))).find(Boolean);
      if (name) hits.push({ name, at: m.index, end, sure: !!prefix || !!suffix });
    }
    return hits;
  }

  function cpuHits(t, known) {
    const hits = [], add = (names, m, sure) => { const name = names.map(n => known.get(key(n))).find(Boolean); if (name) hits.push({ name, at: m.index, end: m.index + m[0].length, sure }); };
    const bySuffix = (base, s) => s ? [base + s, base] : [base];
    for (const m of t.matchAll(/(?:\br(?:y|i)[zs]en|\br(?=\s?[3579][\s-]))\s*-?\s*([3579])?(?:[\s:,-]+(?:amd|pro|processeur|processor|cpu|am4|am5))*[\s:-]*(\d{4})\s?(x3d|xt|x|ge|gt|g|f)?(?![a-z\d])/g)) {
      const s = (m[3] || "").toUpperCase(), tiers = m[1] ? [m[1]] : ["5", "7", "9", "3"];
      add(tiers.flatMap(n => bySuffix(`Ryzen ${n} ${m[2]}`, s)), m, true);
    }
    for (const m of t.matchAll(/(?<!\d)(\d{4})\s?(x3d|x)(?![a-z\d])(?!\s*\d)/g)) add(["5", "7", "9"].map(n => `Ryzen ${n} ${m[1]}${m[2].toUpperCase()}`), m, false);
    for (const m of t.matchAll(/\bi\s?([3579])[\s-]*(?:(?:intel|core|processeur|cpu)[\s-]*)*(\d{4,5}|\d{3})\s?-?(kf|ks|k|f|t|s)?(?![a-z\d])/g)) add(bySuffix(`Core i${m[1]}-${m[2]}`, (m[3] || "").toUpperCase()), m, true);
    // "12600" or "10700k" alone: the generation makes five digits safe, four need the letter.
    for (const m of t.matchAll(/(?<![\d.,-])(1[0-4]\d00|[6-9][4-7]00(?=\s?k))\s?(kf|ks|k|f)?(?![a-z\d])/g)) if (!NOT_MODEL.test(t.slice(m.index + m[0].length))) add(["5", "7", "9", "3"].flatMap(n => bySuffix(`Core i${n}-${m[1]}`, (m[2] || "").toUpperCase())), m, false);
    for (const m of t.matchAll(/\bultra\s*([579])\s*-?\s*(2\d{2})\s?(kf|k|f)?(?![a-z\d])/g)) add(bySuffix(`Core Ultra ${m[1]} ${m[2]}`, (m[3] || "").toUpperCase()), m, true);
    return hits;
  }

  // Where a part is named matters more than how often: a title or a "Processeur :" line describes the PC.
  function choose(hits, t, titleEnd, label) {
    const best = new Map();
    for (const h of hits) {
      const before = t.slice(Math.max(0, h.at - 60), h.at), line = t.slice(t.lastIndexOf("\n", h.at - 1) + 1, h.at);
      let score = (h.at < titleEnd ? 5 : 0) + (label.test(line.slice(-70)) ? 4 : 0) + (h.sure ? 2 : 0);
      if (h.at >= titleEnd && HYPOTHETICAL.test(before)) score -= 6;
      if (!(best.get(h.name)?.score >= score)) best.set(h.name, { ...h, score });
    }
    const list = [...best.values()].sort((a, b) => b.score - a.score || a.at - b.at), real = list.filter(h => h.score > 0);
    if (!real.length) return { pick: null, options: list.map(h => h.name) };
    const top = real[0], rivals = real.filter(h => h !== top && h.score >= top.score - 1);
    // "Ryzen 5 5600" in the title and "5600X" in the details are one chip: the detailed name wins.
    const finer = real.find(h => h !== top && key(h.name).startsWith(key(top.name)) && h.score >= 4 && top.at < titleEnd && h.at >= titleEnd);
    if (finer) return { pick: finer.name, options: [finer.name], hit: finer };
    return { pick: rivals.length ? null : top.name, options: [top, ...rivals].map(h => h.name), hit: top };
  }

  const SIZE = String.raw`(\d+(?:[.,]\d+)?)\s?(to|tb|teras?|go|gb|gigas?|g)(?![a-z\d])`;
  const gb = (n, unit) => Number(n.replace(",", ".")) * (/^t/.test(unit) ? 1000 : 1);
  const RAM_SIZES = new Set([4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192]);

  // Splits text where sellers separate parts, so that each capacity stays with its own label.
  const pieces = t => t.split(/\n|[;|•·]|,(?!\d)|\s[-/+]\s|(?<=[a-z\d])\s?[+/]\s?(?=[a-z\d])|\s-(?=\w)|(?<=\w)-\s/).map(s => s.trim()).filter(Boolean);
  // Every desktop card of the generations we price that was sold with 16 GB or more.
  const BIG_CARD = /(?:rtx (?:3090|4060 ti|4070 ti super|4080|4090|5060 ti|5070 ti|5080|5090)|rx (?:68|69|76\d\d xt|78|79|90[67]))|radeon vii|arc/i;
  const DISK = /\b(ssd|nvme|m\.?2|hdd|disque|stockage)\b/, MEMORY = /\b(ram|memoire|ddr[345]|barrettes?|dimm|vengeance|trident|ripjaws|fury)\b/, CARD = /\b(rtx|gtx|rx|vram|gddr\d?x?|geforce|radeon|carte graphique|gpu|cg)\b/;

  function memory(t) {
    let named = null, bare = null;
    for (const p of pieces(t)) {
      if (/\bvram|gddr/.test(p)) continue;
      const kit = p.match(/(\d)\s?[x*]\s?(\d{1,2})\s?(?:go|gb|g)?(?![\da-z])/), sizes = [...p.matchAll(new RegExp(SIZE, "g"))].map(m => ({ v: gb(m[1], m[2]), at: m.index, end: m.index + m[0].length }));
      const total = kit && RAM_SIZES.has(kit[1] * kit[2]) && RAM_SIZES.has(+kit[2]) ? kit[1] * kit[2] : null;
      if (MEMORY.test(p)) {
        // Closest capacity to the memory word, so "SSD 1 To 16 Go RAM" is not read as 1 To of RAM.
        const word = p.search(MEMORY), near = sizes.filter(s => RAM_SIZES.has(s.v)).sort((a, b) => Math.min(Math.abs(a.at - word), Math.abs(a.end - word)) - Math.min(Math.abs(b.at - word), Math.abs(b.end - word)))[0];
        const v = Math.max(total || 0, near?.v || 0);
        if (v) named = Math.max(named || 0, v);
      } else if (!DISK.test(p) && !CARD.test(p) && !/\d{4}\s?(ti|super|xt)\b/.test(p)) {
        const v = total || (sizes.length === 1 && sizes[0].v >= 16 && RAM_SIZES.has(sizes[0].v) ? sizes[0].v : null);
        if (v) bare = Math.max(bare || 0, v);
      }
    }
    return { named, bare };
  }

  function disks(t) {
    const found = [];
    for (const p of pieces(t)) {
      const marks = [...p.matchAll(/\b(ssd|nvme|m\.?2|hdd|disque(?: dur)?)\b/g)];
      for (const m of p.matchAll(new RegExp(String.raw`(?:(\d)\s?x\s?)?` + SIZE, "g"))) {
        const v = gb(m[2], m[3]), tera = /^t/.test(m[3]);
        if (v < 120 || v > 20000 || MEMORY.test(p) && !marks.length) continue;
        if (!marks.length && !tera && !/stockage/.test(p)) continue;
        const near = marks.sort((a, b) => Math.abs(a.index - m.index) - Math.abs(b.index - m.index))[0]?.[1] || "";
        // Nobody writes "8 To" without "SSD" when it is one: that would be the best line of the advert.
        found.push({ type: !near && v >= 5000 || /hdd|disque dur/.test(near) ? "hdd" : "ssd", v: v * (m[1] || 1) });
      }
    }
    // "SSD 256" without a unit can only be gigabytes.
    if (!found.length) for (const m of t.matchAll(/\b(?:ssd|nvme)\s?:?\s?(120|128|240|250|256|480|500|512)(?![\d.,]|\s?[a-z])/g)) found.push({ type: "ssd", v: +m[1] });
    if (!found.length && /\b(?:sans|pas de|aucun) (?:disque|ssd|stockage)/.test(t)) return { ssd: 0, hdd: 0, any: true };
    const unique = found.filter((d, i) => found.findIndex(o => o.type === d.type && o.v === d.v) === i);
    const sum = type => unique.filter(d => d.type === type).reduce((n, d) => n + d.v, 0);
    return { ssd: sum("ssd"), hdd: sum("hdd"), any: unique.length > 0 };
  }

  /* The power supply, when the seller gives its wattage. In the title a bare "850W" can mean nothing else. In the text it
     needs the word nearby, because watts also describe what a graphics card draws or what a card's maker recommends. */
  const PSU = /\b(?:alim(?:entation)?s?|psu|bloc d.alim\w*)\b/, BADGE = /\b(?:gold|platin(?:e|um)|titanium)\b/;
  function psu(title, body) {
    for (const [text, bare] of [[title, true], [body, false]]) for (const line of text.split("\n")) {
      const named = PSU.test(line);
      // Without a "W", only a model name such as RM850x on a power supply line is safe.
      const hits = [...line.matchAll(/(?<!\d|\d[.,])(\d{3,4})\s?w(?:atts?)?(?![a-z\d])/g)].concat(named ? [...line.matchAll(/\b(?:rm|cx|gx|vs|tx|hx|mwe|a|p)[- ]?(\d{3,4})[a-z]{0,2}\b/g)] : []);
      for (const m of hits) {
        const w = +m[1], near = line.slice(Math.max(0, m.index - 45), m.index + m[0].length + 35);
        if (w < 300 || w > 1600 || w % 10 || /recommand|minimum|conseill|consomm|\btdp\b|chargeur|enceinte|\bson\b/.test(near)) continue;
        if (bare || PSU.test(near) || BADGE.test(near) || /bronze|80\s?(?:\+|plus)|modulaire/.test(near)) return { w, gold: BADGE.test(near) || /\b(?:rm|gx|hx)[- ]?\d{3}/.test(near) };
      }
    }
    return null;
  }

  const LAPTOP = /\b(portables?|laptop|macbook|notebook|loq|thinkpad|ideapad|zephyrus|vivobook|katana|nitro (?:5|v)|1[3-8](?:[.,]\d)? ?pouces portable)\b/;
  const COMPONENT = /^\W*(?:vends?\s+)?(carte graphique|carte mere|processeur|barrettes?|memoire|ram|ecran|moniteur|ssd|disque dur|boitier|alimentation|gpu|cpu|ventirad|kit)\b/;

  function createDetector(catalog) {
    const known = rows => { const m = new Map(); for (const [name] of rows) if (!m.has(key(name))) m.set(key(name), name); return m; };
    const cpus = known(catalog.cpu), gpus = known(catalog.gpu);
    return function detect(record) {
      const title = flat(record.title), body = flat(record.text), t = title + "\n" + body, titleEnd = title.length;
      const cpu = choose(cpuHits(t, cpus), t, titleEnd, /\b(processeur|cpu|proc|procs)\b[^\n]*$/), gpu = choose(gpuHits(t, gpus), t, titleEnd, /\b(carte graphique|gpu|cg|graphique|graphics)\b[^\n]*$/);
      const mobile = /(?:i[3579][\s-]*\d{4,5}|ryzen\s*[3579]\s*\d{4})\s?(?:hx|hs|hk|h|u)\b/.test(t);
      const kind = LAPTOP.test(title) || mobile ? "laptop" : COMPONENT.test(title) && !/\b(pc|tour|setup|config)\b/.test(title) ? "component" : "pc";
      const noGpu = !gpu.pick && !gpu.options.length && (/\b(?:sans|pas de) (?:carte graphique|cg|gpu)\b/.test(t) || /\d{4}\s?ge?\b/.test(cpu.pick ? key(cpu.pick) : ""));
      // The tier alone ("Ryzen 5", "i7") still says roughly what the chip is worth.
      const tier = t.match(/\br(?:y|i)[zs]en\s*([3579])\b/)?.[1] || t.match(/\bi([3579])\b/)?.[1] || null;
      const inTitle = memory(title), inBody = memory(body), ram = inTitle.named || inBody.named || inTitle.bare || inBody.bare || null;
      const a = disks(title), b = disks(body), drive = b.any && b.ssd + b.hdd >= a.ssd + a.hdd ? b : a;
      const ddr = [...new Set([...t.matchAll(/(?<!g)ddr\s?([345])/g)].map(m => "DDR" + m[1]))];
      const vram = !gpu.pick ? null : gpuHits(t, gpus).filter(h => h.name === gpu.pick).map(h => t.slice(h.end, h.end + 45).match(/^[^\n/|+•,;-]{0,28}?\b(\d{1,2})\s?(?:go|gb|g)\b(?!\s*(?:de\s*)?(?:ram|ddr))/)).find(Boolean);
      // "RTX 3060 16 Go": that card never had 16 GB, so the seller means the PC's own memory.
      const size = vram ? Number(vram[1]) : null, power = psu(title, body), ofPc = size >= 16 && !BIG_CARD.test(gpu.pick);
      return {
        kind, cpu: cpu.pick, gpu: gpu.pick || (noGpu ? "Aucune" : null), cpuChoices: cpu.options, gpuChoices: gpu.options, tier,
        vram: ofPc ? null : size, ram: ram ?? (ofPc ? size : null), ramType: ddr.length === 1 ? ddr[0] : /\b(?:5200|5600|6000|6400|7200)\s?(?:mhz|mt|cl?\s?\d\d)/.test(t) ? "DDR5" : null,
        ssd: drive.any ? drive.ssd : null, hdd: drive.hdd,
        board: /\b(?:z790|z890|x870e?)\b/.test(t) ? "high" : null,
        psu: power?.w || null, psuGold: !!power?.gold,
        setup: /\b(?:ecrans?|moniteur|clavier|souris|setup|peripheriques)\b/.test(title) || /(?:ecran|moniteur|clavier|souris)[^\n.]{0,20}(?:inclus|fourni|compris|offert)/.test(t)
      };
    };
  }

  root.AssayDetect = { createDetector };
  if (typeof module !== "undefined") module.exports = root.AssayDetect;
})(typeof window === "undefined" ? globalThis : window);

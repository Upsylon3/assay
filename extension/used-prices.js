/* Used-price model in euros, France. It goes stale: re-survey, then update the numbers and `surveyed`.
   `curves` are our own fits of price against PassMark score, one per generation, made from medians of sold
   private adverts surveyed in October 2026 (Zeus PC argus, https://zeus-pc.com/argus-occasion/).
   We ship the fits, not their table: the page gives no reuse licence, and a curve also prices parts it omits.
   price = at * (score / score0) ^ slope. `spread` is how far real prices sat from the curve. */
(function (root) {
  "use strict";
  const data = {
    surveyed: "octobre 2026",
    curves: {
      gpu: {
        // Old cards miss by a large share but few euros, so a wide spread costs the total little.
        old:    { score0: 10831, at: 66,  slope: 1.27, spread: 0.40 },
        "2019": { score0: 16306, at: 151, slope: 1.59, spread: 0.20 },
        "2021": { score0: 19579, at: 256, slope: 1.28, spread: 0.20 },
        "2023": { score0: 27036, at: 556, slope: 2.15, spread: 0.20 },
        "2025": { score0: 26070, at: 696, slope: 2.68, spread: 0.28 }
      },
      cpu: {
        intelOld: { score0: 12558, at: 65,  slope: 1.44, spread: 0.45 },
        intelNew: { score0: 32428, at: 165, slope: 1.11, spread: 0.20 },
        am4:      { score0: 22243, at: 91,  slope: 1.80, spread: 0.25 },
        am5:      { score0: 33387, at: 130, slope: 1.04, spread: 0.20 }
      }
    },
    // Gaming-cache CPUs sold for about twice what their score suggests; 16 GB versions for a quarter more.
    x3dFactor: 2, vram16Factor: 1.25,
    /* The few best-known parts, quoted individually with their source: SetupGaming, November 2026,
       https://www.setupgaming.fr/pc-gamer-occasion (itself citing the Zeus PC argus). */
    quoted: {
      gpu: { "RTX 3060": 220, "RTX 3070": 250, "RX 6700 XT": 260, "RTX 4060": 280, "RTX 4070": 500 },
      cpu: { "Ryzen 5 5500": 65, "Ryzen 5 5600": 90, "Ryzen 5 5600X": 120, "Ryzen 7 5700X": 135, "Ryzen 7 5800X": 150, "Ryzen 9 5900X": 200 }
    },
    /* RAM: midpoints of the October 2026 JeChange figures for DDR4 (8/16/32 GB). DDR5 is a 380 EUR asking
       price for 32 GB less 15%, because sellers rarely get what they ask. */
    ramPerGB: { DDR3: 1, DDR4: 4.9, DDR5: 10 },
    /* No used survey exists for these. They are half of the new prices seen in November 2026
       (1 TB SSD 140, B550 board 88, PSU 65, case 58), plus a cooler. DDR5 boards cost more. */
    ssdPerGB: 0.07, hddPerGB: 0.015,
    platform: { DDR3: 70, DDR4: 125, DDR5: 170 }
  };
  root.ASSAY_USED_PRICES = data;
  if (typeof module !== "undefined") module.exports = data;
})(typeof window === "undefined" ? globalThis : window);

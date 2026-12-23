/* Used-price model in euros, France. It goes stale: re-survey, then update the numbers and `surveyed`.
   `curves` are our own fits of price against PassMark score, one per generation, made from medians of sold
   private adverts surveyed in October 2026 (Zeus PC argus, https://zeus-pc.com/argus-occasion/).
   We ship the fits, not their table: the page gives no reuse licence, and a curve also prices parts it omits.
   With x = ln(score / score0): price = at * exp(slope * x + bend * x^2). */
(function (root) {
  "use strict";
  const data = {
    surveyed: "octobre 2026",
    // Names this survey for market.json, whose corrections only make sense on top of the survey they were made for.
    survey: "2026-10",
    // What adverts asked over our estimate when this survey was new: the median of 56 open adverts, December 2026.
    // Every generation sat close to it, so later moves are measured against this one figure.
    askingRatio: 1.12,
    // `bend` curves the fit where one straight line missed both ends. `spread` is the error on parts left out
    // of the fit, so it describes parts we have no survey for, not how well the curve repeats its own data.
    curves: {
      gpu: {
        old:    { score0: 10831, at: 57,  slope: 1.22, bend: 1.69, spread: 0.27 },
        "2019": { score0: 16306, at: 151, slope: 1.59, spread: 0.10 },
        "2021": { score0: 19885, at: 245, slope: 1.53, bend: 1.17, spread: 0.10 },
        "2023": { score0: 27392, at: 521, slope: 2.42, bend: 1.66, spread: 0.12 },
        "2025": { score0: 27251, at: 718, slope: 2.78, spread: 0.15 }
      },
      cpu: {
        // Old i5 and i7 chips score alike but the i7 is the best upgrade its board accepts, so it holds value.
        i5Old:    { score0: 12558, at: 48, slope: 1.03, spread: 0.20 },
        i7Old:    { score0: 12558, at: 88, slope: 1.03, spread: 0.20 },
        intelNew: { score0: 32428, at: 150, slope: 1.31, bend: 1.05, spread: 0.10 },
        am4:      { score0: 22243, at: 91,  slope: 1.80, spread: 0.20 },
        am5:      { score0: 33387, at: 129, slope: 1.05, spread: 0.10 }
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
    /* Boards are used prices from the October 2026 Zeus PC argus (B550 90, B650 115, about 200 for Z790/X870).
       The rest has no used survey, so it is half of November 2026 new prices: 1 TB SSD 140, PSU 65, case 58,
       plus 10 for a cooler. */
    ssdPerGB: 0.07, hddPerGB: 0.015,
    // Boards for early Ryzen and Intel before the 10th generation have no survey. About 60 open adverts from
    // December 2026, corrected for the gap between asking and selling, put the whole group near 90 EUR.
    platform: { DDR3: 90, old: 90, DDR4: 160, DDR5: 187 }, highBoardExtra: 90,
    /* `assumed` is the share of `platform` that stands for an unnamed power supply. When the advert names one, its own
       price replaces that share. The 650 to 850 W figures are medians of about 45 used ones on sale in December 2026,
       less 15% because sellers rarely get what they ask. The first and last rows had too few adverts, so they are half
       of new prices. Each row: from this many watts, any or no badge, 80+ Gold or better. */
    psu: { assumed: 33, rows: [[1000, 60, 75], [800, 42, 64], [700, 40, 48], [600, 38, 42], [0, 25, 35]] },
    // When only the tier is known ("Ryzen 5"), the middle of what that tier sells for.
    cpuTier: { 3: 45, 5: 85, 7: 145, 9: 210 }, cpuUnknown: 100
  };
  root.ASSAY_USED_PRICES = data;
  if (typeof module !== "undefined") module.exports = data;
})(typeof window === "undefined" ? globalThis : window);

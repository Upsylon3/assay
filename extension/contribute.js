/* The two things a person can choose to send without an account: an error report they have read and edited, and, if they
   switched it on, one figure per advert for the price updates. Used only by the background script. */
(function (root) {
  "use strict";
  const { supabaseUrl: BASE, supabaseKey: KEY } = root.PVL_CONFIG;
  // Never signed, even for people with an account: these rows must not be linked to anyone.
  const insert = (table, row) => fetch(`${BASE}/rest/v1/${table}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) });

  async function report({ advert, found, note }) {
    const r = await insert("detection_reports", { advert: advert.trim().slice(0, 300), found, note: note.trim().slice(0, 500), version: chrome.runtime.getManifest().version });
    return r.ok ? "sent" : "failed";
  }

  // The number itself is not needed: a fingerprint is enough to count an advert once.
  async function fingerprint(text) {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("assay:" + text)));
    return [...bytes.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // A refusal is normal here (409: somebody already sent this advert), and a lost sample does no harm. Never retry.
  async function sample(s) { await insert("price_samples", { ...s, advert: await fingerprint(s.advert) }).catch(() => {}); }

  const DAY = 864e5, MARKET = "https://upsylon3.github.io/assay/market.json";
  /* Price corrections, fetched at most once a day. A plain download: nothing about the person or the advert is in it.
     Without it, or offline, the figures of the last survey apply. */
  async function market() {
    const { market: saved } = await chrome.storage.local.get("market");
    if (saved && Date.now() - saved.at < DAY) return saved.data;
    const data = await fetch(MARKET, { credentials: "omit", signal: AbortSignal.timeout(2500) }).then(r => r.ok ? r.json() : null).catch(() => null) || saved?.data || null;
    // The time is stored after a failure too, or every popup opened offline would wait for the timeout.
    await chrome.storage.local.set({ market: { at: Date.now(), data } });
    return data;
  }

  root.AssayContribute = { report, sample, market, fingerprint };
  if (typeof module !== "undefined") module.exports = root.AssayContribute;
})(typeof self === "undefined" ? globalThis : self);

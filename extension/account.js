/* The optional Assay account, used only by the background script so that one place owns the session.
   It talks to the same Supabase project as the site, with the same one-row-per-account layout: `rev` makes a save
   fail when another device saved first, and the listing is then merged into the newer copy. */
(function (root) {
  "use strict";
  const { supabaseUrl: BASE, supabaseKey: KEY } = root.PVL_CONFIG;
  const call = (path, token, options = {}) => fetch(BASE + path, { ...options, headers: { apikey: KEY, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...options.headers } });
  const read = async () => (await chrome.storage.local.get("session")).session || null;

  async function keep(data, email) {
    const session = { access: data.access_token, refresh: data.refresh_token, exp: Date.now() + (data.expires_in || 3600) * 1000, email: data.user?.email || email || "" };
    await chrome.storage.local.set({ session });
    return session;
  }

  async function signIn(email, password) {
    const r = await call("/auth/v1/token?grant_type=password", null, { method: "POST", body: JSON.stringify({ email, password }) });
    if (r.ok) { const s = await keep(await r.json(), email); return { email: s.email }; }
    return { error: r.status === 400 ? "E-mail ou mot de passe incorrect." : r.status === 429 ? "Trop d'essais. Attendez un peu." : "Connexion impossible pour le moment." };
  }

  async function signOut() {
    const s = await read();
    await chrome.storage.local.remove("session");
    if (s) await call("/auth/v1/logout?scope=local", s.access, { method: "POST", body: "{}" }).catch(() => {});
  }

  async function token(force) {
    const s = await read();
    if (!s) return null;
    if (!force && s.exp - Date.now() > 60000) return s.access;
    const r = await call("/auth/v1/token?grant_type=refresh_token", null, { method: "POST", body: JSON.stringify({ refresh_token: s.refresh }) });
    if (r.ok) return (await keep(await r.json(), s.email)).access;
    // A refused session is over. A server fault is not, so only the first one signs the person out.
    if (r.status >= 400 && r.status < 500 && r.status !== 429) await chrome.storage.local.remove("session");
    return null;
  }

  async function rows(path, options) {
    let t = await token();
    if (!t) throw new Error("signed-out");
    let r = await call("/rest/v1/" + path, t, options);
    if (r.status === 401) { t = await token(true); if (!t) throw new Error("signed-out"); r = await call("/rest/v1/" + path, t, options); }
    return r;
  }

  /* Puts one listing into the account's list and leaves every other entry exactly as it was.
     `manual` is a click on the button: it may correct saved parts or bring back a deleted listing.
     A listing saved by itself may only refresh the price, so it never undoes the person's own edits. */
  function place(entries, listing, manual, now = Date.now()) {
    const same = e => !e?.deleted && !e?.type && root.AssayImport.key(e || {}) === root.AssayImport.key(listing);
    const at = entries.findIndex(same), old = entries[at];
    if (old) {
      if (!manual && old.price === listing.price) return { state: "saved" };
      const specs = manual ? Object.fromEntries(["cpuName", "cpuScore", "gpuName", "gpuScore", "vram", "board", "psu", "psuGold", "ram", "ramUnknown", "ramType", "ramTypeUnknown", "ssd", "ssdUnknown", "hdd"].map(k => [k, listing[k]])) : {};
      const next = { ...old, ...specs, price: listing.price, checkedAt: now, updatedAt: Math.max(now, (old.updatedAt || 0) + 1) };
      return { state: "saved", entries: entries.map((e, i) => i === at ? next : e) };
    }
    const removed = entries.find(e => e?.deleted && e.id === listing.id);
    if (removed && !manual) return { state: "removed" };
    return { state: "saved", entries: [...entries.filter(e => e !== removed), { ...listing, updatedAt: Math.max(now, (removed?.updatedAt || 0) + 1) }] };
  }

  async function save(listing, manual) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const got = await rows("user_listings?select=items,rev&limit=1");
      if (!got.ok) throw new Error("read " + got.status);
      const row = (await got.json())[0] || null, result = place(Array.isArray(row?.items) ? row.items : [], listing, manual);
      if (!result.entries) return result.state;
      const options = { method: row ? "PATCH" : "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ items: result.entries, rev: (row?.rev || 0) + 1, updated_at: new Date().toISOString() }) };
      const put = await rows(row ? "user_listings?rev=eq." + row.rev : "user_listings", options);
      if (put.ok && (await put.json()).length) return result.state;
      if (!put.ok && put.status !== 409) throw new Error("write " + put.status);
    }
    throw new Error("busy");
  }

  root.AssayAccount = { signIn, signOut, save, place, email: async () => (await read())?.email || null };
  if (typeof module !== "undefined") module.exports = root.AssayAccount;
})(typeof self === "undefined" ? globalThis : self);

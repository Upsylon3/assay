/* Runs inside the page, when the person clicks the icon, or by itself on Leboncoin PC adverts
   if they switched an automatic option on. It must be self-contained because Chrome
   serialises it. It reads what is already displayed: no request, no change to the page. */
function readPage() {
  const products = [];
  const walk = o => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(walk);
    if ([o["@type"]].flat().includes("Product")) products.push(o); else if (o["@graph"]) walk(o["@graph"]);
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach(s => { try { walk(JSON.parse(s.textContent)); } catch {} });
  const id = u => String(u || "").match(/\d{6,}/)?.[0];
  // Moving from advert to advert without a reload leaves the first one's data behind, so its ID must match.
  const here = id(location.pathname), offer = p => [p.offers].flat()[0] || {};
  const product = products.find(p => { const other = id(p.url || offer(p).url); return !here || !other ? products.length === 1 : other === here; });
  const plain = html => new DOMParser().parseFromString(String(html || "").replace(/<br\s*\/?>|<\/(p|div|li)>/gi, "\n"), "text/html").body.textContent;

  // The visible page is read as well: the hidden data can be missing, shortened or belong to the last advert.
  const main = document.querySelector("main") || document.body, h1 = main.querySelector("h1") || document.querySelector("h1");
  const own = [...main.querySelectorAll('[data-qa-id="adview_description_container"], [data-qa-id^="criteria"]')].map(e => e.innerText);
  let visible = main.innerText || "";
  const from = h1 ? visible.indexOf(h1.innerText.trim()) : -1;
  if (from > 0) visible = visible.slice(from);
  // Other sellers' adverts sit under the description, and their parts are not this PC's.
  const others = visible.search(/\n[^\n]{0,40}(?:annonces? (?:similaires?|qui|pourrai)|ces annonces|(?:ses|les|voir (?:ses|les)) autres annonces|d.autres annonces|vous aimerez|peuvent vous intéresser|recherches (?:similaires|associées)|sponsorisé)/i);
  if (others > 0) visible = visible.slice(0, others);
// Spaces inside a price only separate thousands. Anything looser reads "RTX 3060" then "700 €" as 3 060 700.
  const afterTitle = h1 ? visible.replace(h1.innerText.trim(), "\n") : visible;
  const shown = afterTitle.match(/(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:,\d{1,2})?[ \u00a0\u202f]*€/);
  // The first amount after the title is the price; later ones are fees, delivery or the old price.
  const price = offer(product || {}).price ?? (shown ? shown[1].replace(/[\s\u00a0\u202f]/g, "").replace(",", ".") : null);
  return {
    url: location.origin + location.pathname,
    title: product?.name || h1?.innerText || document.title, price,
    text: [plain(product?.description), ...own, own.length || product?.description ? "" : visible].filter(Boolean).join("\n").slice(0, 20000)
  };
}

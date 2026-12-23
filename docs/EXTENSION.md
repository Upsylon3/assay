# Browser extension

The extension answers one question about the advert in the current tab: is this
desktop PC worth the asking price? It estimates the resale value of the parts and
shows a range, not a single figure.

## Build and try it

Run `node scripts/build-extension.mjs`. It builds two folders:

- **Chrome:** open `chrome://extensions`, turn on Developer mode, choose **Load
  unpacked** and select `dist/extension`.
- **Firefox 140 or later:** open `about:debugging#/runtime/this-firefox`, choose **Load
  Temporary Add-on** and select `dist/extension-firefox/manifest.json`. Firefox removes
  it on restart; a permanent install needs the signed version from Firefox Add-ons.

## Automatic options

All are on the settings page and off by default. The first two read Leboncoin computer
adverts without a click, so the browser asks for access to leboncoin.fr when one is
switched on, and that access is handed back when both are off.

- **Open the estimate:** once per advert, only for desktop PCs with a graphics card.
  Firefox before version 149 cannot do this, so the icon shows a badge instead.
- **Add to my Assay account:** needs a sign-in. An advert is saved when its CPU, GPU and
  price are known. Only the parts, price, link and date are sent, never the title,
  description or seller. Seeing the advert again only updates the price, so edits made
  on the site are kept, and a deleted listing does not come back by itself.

- **Share the price gap:** for each Leboncoin advert estimated in the popup, sends the
  card's generation, the asking price as a share of the estimate, the price revision and
  a fingerprint of the advert's number. No account is attached. See
  [Weekly price updates](#weekly-price-updates).

## Error reports

**Signaler une erreur** opens a page showing the advert's title, which can be edited, and
what Assay read. It is sent only when the person clicks **Envoyer**. Read the reports in
the `detection_reports` table of the Supabase dashboard; the API cannot read them back.
To fix one, add its title to `tests/fixtures/real-adverts.json` with the right answer,
watch the test fail, then correct `detect.js`.

## Weekly price updates

Every Monday, `scripts/update-used-prices.mjs` compares what adverts ask with the
estimate, one graphics card generation at a time. In December 2026, 56 open adverts asked
12% more than the estimate, so that gap is the starting point. If a generation moves by
5% or more, whole PCs of that generation are corrected in `market.json`.

- A generation needs 30 different adverts in 90 days. Until then its prices stay as
  surveyed.
- One run moves a price by 10% at most, and never beyond 80 to 125% of the survey. At
  that limit the run warns that a new survey is due.
- The site uses the file at once. The extension downloads it once a day, so a price
  update needs no new store release.

Samples come from anyone and can be forged. The limits above, one row per advert and an
hourly ceiling keep the damage small, but look at a surprising change before trusting it.
The correction assumes that the gap between asking and selling prices stays the same.

## One estimate for the site and the extension

`detect.js`, `estimate.js` and `used-prices.js` are loaded by the site and copied into
the extension at build time. Change them once and both follow.

## How it finds the parts

`detect.js` looks for the shape of a model number, then checks that the
catalogue knows it. A part named in the title or on a "Processeur :" line outranks one
mentioned in passing, and phrases such as "possibilité de mettre une" rule a part out.
If two candidates are equally likely, the popup offers both as buttons.

It was tuned on 66 advert titles, then tried on 47 new ones: 39 were fully right (CPU,
GPU, RAM and SSD). Those eight misses are fixed, so all 47 now pass, but expect new
adverts to land nearer the first figure. `tests/real-adverts.test.js` runs the 66 titles on
every change, so a fix for one advert cannot quietly break another.

## How the estimate works

1. A few well-known CPUs and GPUs use a quoted price. Every other part uses a price
   curve fitted to its own generation, in `used-prices.js`.
2. RAM, storage and an amount for the board, power supply and case are added. If the
   advert gives the power supply's wattage, its own price replaces its share of that
   amount. The board and case are never read, apart from Z790, Z890 and X870 boards.
3. The range combines the likely error of each part.

Only the graphics card is required. A missing CPU, RAM or SSD is assumed, named and
widens the range. Against the surveyed sales, GPU prices are off by 9% on average and
CPU prices by 7%.

| Asking price against the estimate | Verdict |
|---|---|
| Below 55% | Trop beau pour être vrai ? |
| 55 to 92% | Bonne affaire |
| 92 to 110% | Bon prix |
| 110 to 130% | À négocier |
| Above 130% | Trop cher |

The scale compares adverts with what parts sell for, not with other adverts. Open
adverts ask more than sold ones went for, so few of them are real bargains.

## Limits

- The Firefox build passes Mozilla's checker but has not been run in Firefox yet.
- Prices were surveyed in October 2026. Weekly corrections follow the market only once
  enough people share price gaps. Case, SSD and
  most power supply figures are half of new prices, not a survey.
- There is no survey of complete PCs, so the total has not been checked against real
  PC sales.
- Leboncoin's terms prohibit extracting adverts with any tool. Reading one open page
  on request, without storing or sending it, reduces the exposure but is not permission.
  The automatic options read more pages, and saving keeps some of what they read, so
  they are the more exposed modes.
- The curves are our own fits of sales medians published by Zeus PC, credited in the
  extension. Their table is not included, because their page gives no reuse licence.

## Privacy

[privacy.html](../privacy.html) is the policy linked from the store listing.

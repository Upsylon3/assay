# Browser extension

The extension answers one question about the advert in the current tab: is this
desktop PC worth the asking price? It estimates the resale value of the parts and
shows a range, not a single figure.

## Build and try it

Run `node scripts/build-extension.mjs`. In Chrome, open `chrome://extensions`, turn
on Developer mode, choose **Load unpacked** and select `dist/extension`.

## Opening by itself

A switch in the popup opens it automatically on Leboncoin adverts in the computer
category. It is off by default, because it reads adverts without a click and Chrome
asks for access to leboncoin.fr. The popup opens once per advert, only for desktop PCs
with a graphics card, and only in the window in front. It needs Chrome 127 or later.

## How it finds the parts

`extension/detect.js` looks for the shape of a model number, then checks that the
catalogue knows it. A part named in the title or on a "Processeur :" line outranks one
mentioned in passing, and phrases such as "possibilité de mettre une" rule a part out.
If two candidates are equally likely, the popup offers both as buttons.

It was tuned on 66 advert titles, then tried on 47 new ones: 39 were fully right (CPU,
GPU, RAM and SSD). Those eight misses are fixed, so all 47 now pass, but expect new
adverts to land nearer the first figure.

## How the estimate works

1. A few well-known CPUs and GPUs use a quoted price. Every other part uses a price
   curve fitted to its own generation, in `extension/used-prices.js`.
2. RAM, storage and an amount for the board, power supply and case are added.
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

- Prices were surveyed in October 2026 and go stale. Power supply, case and SSD
  figures are half of new prices, not a survey.
- There is no survey of complete PCs, so the total has not been checked against real
  PC sales.
- Leboncoin's terms prohibit extracting adverts with any tool. Reading one open page
  on request, without storing or sending it, reduces the exposure but is not permission.
  Automatic opening reads more pages without a click, so it is the more exposed mode.
- The curves are our own fits of sales medians published by Zeus PC, credited in the
  extension. Their table is not included, because their page gives no reuse licence.

## Privacy

[privacy.html](../privacy.html) is the policy linked from the store listing.

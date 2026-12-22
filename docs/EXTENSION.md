# Browser extension

The extension answers one question about the advert in the current tab: is this
desktop PC worth the asking price? It estimates the resale value of the parts and
shows a range, not a single figure.

## Build and try it

Run `node scripts/build-extension.mjs`. In Chrome, open `chrome://extensions`, turn
on Developer mode, choose **Load unpacked** and select `dist/extension`.

## How the estimate works

1. The advert parser from `listing-import.js` finds the parts, price and storage.
2. A few well-known CPUs and GPUs use a quoted price. Every other part uses a price
   curve fitted to its own generation, in `extension/used-prices.js`.
3. RAM, storage and a flat amount for the board, power supply and case are added.

Missing RAM and storage are assumed, named and widen the range. A price below 55% of the estimate is
treated as suspicious rather than as a bargain. Two possible CPUs or GPUs, laptops,
workstation parts, and cards whose price ignores benchmarks get no verdict.

## Limits

- Prices were surveyed in October 2026 and go stale. The board, power supply, case
  and SSD figures are half of new prices, not a survey.
- Sellers ask more than PCs sell for, so many adverts read as slightly expensive.
- It has been tested on a saved advert, not on the live Leboncoin site.
- Leboncoin's terms prohibit extracting adverts with any tool. Reading one open page
  on request, without storing or sending it, reduces the exposure but is not permission.
- The curves are our own fits of sales medians published by Zeus PC, credited in the
  extension. Their table is not included, because their page gives no reuse licence.

## Privacy

[privacy.html](../privacy.html) is the policy linked from the store listing.

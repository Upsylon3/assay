# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/), versioning follows
[SemVer](https://semver.org/): one version number for the whole project
(see the `VERSION` file), bumped on any meaningful release.

Versions 0.1.0 to 0.8.0 describe untagged milestones. See
[VERSIONING.md](VERSIONING.md) for their Git history.

## [Unreleased]

### Added
- The extension has a "Signaler une erreur" button for adverts it misread. A page shows what will be sent, with an editable title, and nothing leaves before the person clicks Envoyer.
- Used prices can follow the market between surveys. With an option that is off by default, the extension sends the gap between asking price and estimate, with no account attached. Every Monday, a generation of graphics cards with at least 30 adverts and a move of 5% or more is corrected in `market.json`, by at most 10%. See [docs/EXTENSION.md](docs/EXTENSION.md#weekly-price-updates).
- The estimate reads the power supply when the advert gives its wattage. An 850 W Gold one adds about 30 EUR, and a small or basic one takes a few euros off.
- The 66 real advert titles used to tune detection now run as a test on every change.
- Each listing now shows what the PC is worth used and one of five verdicts, in Compare and in the table. The browser extension runs the same files, so both give the same figure. Euro only, because the prices are French.
- The browser extension can add Leboncoin adverts to an Assay account, with a button or by itself if that is switched on. It sends the parts, price, link and date, never the title, description or seller.
- A Firefox build of the extension. It passes Mozilla's checker and has not been run in Firefox yet.
- A browser extension that estimates what the desktop PC in the open advert is worth, from used sales surveyed in October 2026. Details missing from the advert are assumed, named and widen the range. It reads the page when its icon is clicked, or by itself on Leboncoin PC adverts if that is switched on. It sends nothing, and also accepts pasted text. It gives one of five verdicts and, when the price is high, an amount to offer. If an advert names two possible parts, both are offered as buttons. See [docs/EXTENSION.md](docs/EXTENSION.md).
- With a `SUPABASE_ACCESS_TOKEN` secret, every keep-alive run also checks that Supabase still accepts the token, and fails if it is refused or cannot see the project. An expired or revoked token now shows up the same day instead of when a paused project needs restoring. New tests run the keep-alive against a local fake Supabase.

### Changed
- Resale value now compares a PC's used worth with its price. The previous parts-share index remains the fallback when a compared listing has a part with no used price.
- The Supabase keep-alive and the weekly PassMark sync run on Node.js 22, like every other workflow. Node.js 20 is past its end of life.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#check-that-the-schedules-run) explains how to check that the scheduled workflows actually run, and how to restart one whose schedule GitHub has not registered.

### Fixed
- "RTX 3060 16 Go" is read as 16 GB of RAM. It was taken for the card's own memory, which that card never had, so the RAM went missing.
- The extension's short description no longer says that everything stays in the browser. That is only true without an account.
- A model number written just before the price is no longer read as part of it: "RTX 3060 700 €" was taken as 3,060,700.
- Importing an advert understands more of sellers' shorthand and ignores parts that are only mentioned, such as a possible upgrade.
- Importing an advert no longer reads an RTX 5060 Ti or RX 9060 XT as the plain, slower card. PassMark lists these only per memory size, so the draft now asks for the exact model.

## [0.9.0] — Reviewed imports and workload comparisons

Import used-PC adverts as drafts, review the detected specs, and compare saved PCs on a shared benchmark basis.

### Added
- Full curated benchmark provenance checker and separate weekly/manual source audit, with deterministic source-drift tests. The 12 November 2026 audit verified all 211 curated CPU/GPU score values and FPS baselines against the source tables; methodology and limits are recorded in `docs/BENCHMARK_AUDIT.md`.
- Local bulk intake from pasted text, JSON, saved HTML, or multiple files, with hardware matching, French RAM/storage parsing, source evidence, editable drafts, reviewed batch addition and duplicate advert detection. A user-triggered bookmarklet exports already-loaded Leboncoin cards without fetching pages or reading credentials. Missing details remain drafts; no live Leboncoin integration is claimed.
- Availability review buttons and explicit saved-evidence status proposals. Confirmed removals are archived rather than deleted; blocked checks and absent favourites never establish unavailability.
- Inspection notes, separate advert URLs, one-click reference-PC selection, and comparison explanations derived from existing scores. Backups include drafts, and notes and URLs travel with saved listings.
- Optional account sync now carries import drafts across devices, including incomplete specs and full descriptions. Refresh Assay on each device before syncing drafts. The existing database schema supports this payload.
- Saved advert evidence can archive listings when a purchase is in progress or the seller has explicitly been inactive for more than 30 days. Archived listings remain available in backups.

### Changed
- Give the import dialog a more compact header and a keyboard-accessible file picker.
- Make the comparison bench more expressive with an illustrated laboratory welcome panel and a deal-index dial. Simplify listing actions and benchmark explanations with expandable details, keep prices visible on mobile, and wrap mobile navigation.
- Streamline PC entry to CPU, GPU and price; blank memory/storage use marked assumptions. Add keyboard navigation to hardware pickers. Consolidate the stylesheet, remove obsolete UI code, and render only the active view. Reduce default table columns while retaining full details and CSV exports.
- Align the interface with Home: warm paper/green-black themes, bench-green console controls, bundled Inter/Fredoka/IBM Plex Mono fonts, sage-to-forest stripe header, clearer panel hierarchy, and responsive forms, tables and dialogs. Scoring, content and saved data are unchanged.

### Fixed
- Use one CPU/GPU benchmark basis across competing listings (`performance-v2.6`) so partial suite coverage cannot reverse faster/slower hardware rankings. Reject ambiguous benchmark aliases, correct RX 6600 ray-tracing records, and keep missing FPS unavailable.
- Fix unavailable listings hiding buyable alternatives, archived-only Versus comparisons, legacy currency overriding saved settings, stale example hardware scores, invalid numeric inputs and malformed stored references. Backups now restore custom parts and full named-reference/scoring settings (format 5, older backups still importable).
- Prevent storage detection borrowing RAM or another drive's capacity, preserve identifying advert URL parameters, and reject stale captured availability evidence. Preserve distinct same-spec adverts during account merges, make deletions win timestamp ties, and discard account/token responses after signout or account switching.
- Refresh broad PassMark single-thread coverage automatically instead of relying on 19 hand-maintained CPUs. Fix the i7-12700F / Ryzen 7 5700X daily-driver ranking regression, preserve missing single-thread results as unavailable, and expose CPU Mark-only warnings and the benchmark evidence. Performance model is now `performance-v2.5`; saved listings recalculate with the new model.
- Saved Leboncoin adverts now prefer Product structured data, retain the advert URL from the offer, and preserve the full embedded description even when Show more is closed. Ignore unrelated application messages; fix generic Pro GPU matches and storage warnings triggered by non-storage alternatives. Full-description imports can enrich drafts or explicitly update a saved description without overwriting specifications or notes.
- The conventions check no longer fails a pull request or a push to `main` for the old `Weekly PassMark sync` commit subject. The weekly sync used that subject before the convention existed, and two such commits reached the 0.8.0 pull request. Only that exact subject is tolerated, and only inside a commit range; new messages, branch names and pull-request titles are still checked.

## [0.8.0] — A name, a release process and a documentation set

### Added
- **A release process.** [VERSIONING.md](VERSIONING.md) sets one SemVer number for the whole project, held in a plain `VERSION` file because the project has no `package.json` and no build step on purpose. [docs/RELEASING.md](docs/RELEASING.md) is the checklist. A `Release` workflow runs on a `vX.Y.Z` tag: it checks that the tag is annotated and reachable from `main`, that `VERSION`, the tag and the newest changelog heading agree, and that `Validate static app` succeeded on that exact commit, then publishes the GitHub Release with this file's section as its notes.
- **Conventional Commits, enforced.** `scripts/check-commit-message.mjs` checks commit subjects and branch names. A `commit-msg` hook in `.githooks/` runs it locally (enable it once per clone, see [CONTRIBUTING.md](CONTRIBUTING.md)), and a `Repository conventions` workflow runs it on every pull request and every push to `main`. The same workflow re-validates the release metadata on every commit, so a missing changelog entry fails in the pull request that caused it.
- `tests/conventions.test.js`: 26 checks covering the commit and branch rules and the release validator, including deliberately broken copies (a changelog whose newest heading does not match, an empty section, a tag without the `v`). It runs in `Validate static app`.
- A fuller documentation set: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [docs/ROADMAP.md](docs/ROADMAP.md) (committed work kept apart from ideas, plus the known gaps) and [docs/DESIGN.md](docs/DESIGN.md) (a proposed visual direction, **not applied to the interface yet**).
- A `LICENSE` file: proprietary, all rights reserved. It is the most restrictive starting position, chosen because it is easy to relax later and hard to undo in the other direction.
- A pull-request template (summary, why, safety and compatibility, verification, documentation and release) and a Dependabot config for the GitHub Actions the workflows use.

### Changed
- **Rename: Scam or Steal is now Assay.** The page title, header, README, docs, `setup.sql` header, CSV export (`assay-listings.csv`), backup export (`assay-backup.json`), the "isn't an Assay backup" import message and the PassMark sync's User-Agent all follow. "Scam or steal" stays as the question the project answers.
- The repository and live URLs change with the repository rename (`Upsylon3/assay`, `upsylon3.github.io/assay/`). GitHub redirects the old repository address; GitHub Pages does **not** redirect the old live address.
- The internal `PVL_` namespace (`PVL_CONFIG`, `PVL_BENCHMARKS`, `PVL_SCORING`) and the `pcvaluelab_*` / `pvl_*` browser-storage keys keep their names. They come from the project's first name, and renaming storage keys would orphan listings already saved in people's browsers. This is now explained in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- `SCORING-MODEL.md` is now `docs/SCORING_MODEL.md` and `SECURITY.md` is now `docs/SECURITY.md`; every link to them is updated. GitHub still finds the security policy in `docs/`.
- The weekly PassMark sync commits as `chore(parts): weekly PassMark sync`, so the bot's pushes to `main` pass the new convention check.
- `README.md` is restructured around a status table, the repository layout, the checks and a documentation index. `CONTRIBUTING.md` now covers commits, branches, merging and the "comment the why" rule, and keeps its benchmark, scoring and Supabase sections.

### Fixed
- The README now describes the goal toggle and link review, which shipped in 0.7.0 without being documented.

### Not verified
- The `Release` and `Repository conventions` workflows have not run on GitHub yet. The scripts they call are covered by `tests/conventions.test.js` and were run locally; the workflow files themselves were only read through, not executed.
- The visual direction in `docs/DESIGN.md` is a proposal. Nothing in the interface uses it yet.

## [0.7.0] — Goal toggle and link review

### Added
- **A goal toggle on Compare: Daily driver, Resale profit or Both.** The ranking, the top-pick banner and the table's `Goal score / 100` follow it. Both rewards a listing that is good at the two rather than excellent at one.
- **Link review.** When a listing's name is an advert URL, the app records when it was last checked. A `Review links (n)` button counts the links not checked in the last two days and opens a dialog that works through them; each listing shows how long ago its link was checked.
- A full-width table layout.
- The first full documentation set: a rewritten README, a project description, an architecture overview, a deployment guide, a contributing guide, a security policy and the scoring model.

### Changed
- Trim the workload profile list and open the table with a basic set of columns; `Show all columns` reveals the rest.

### Removed
- An automated listing checker (a scheduled workflow, a script, tests and `setup.sql` additions, including autodelete for Leboncoin listings) was added and dropped on the same day. Link checking is manual, through link review.

### Fixed
- Remove leftover merge-conflict markers from `benchmark-data.js`.

## [0.6.0] — Benchmark-backed scoring

### Added
- **A versioned scoring engine** (`scoring-engine.js`, model `performance-v2.4` today) that keeps performance and value apart and only compares benchmark numbers that come from the same suite.
- **Curated, sourced benchmark data** (`benchmark-data.js`): PassMark CPU single-thread values, Tom's Hardware's resolution-specific GPU gaming suite (1080p, 1440p, 4K; rasterization and ray tracing) and its 2026 CPU gaming and application suites, each record with aliases and a source URL. Absent or zero ray-tracing entries are treated as unsupported and fall back safely.
- **Gaming controls** for resolution and rasterization or ray tracing, and an **aggregate GPU-suite FPS estimate** shown in listings and the spreadsheet only when the GPU has curated data for the selected resolution and mode.
- Evidence and confidence in the table: the method used for each row and how much matching benchmark evidence it rests on.
- `scripts/check-benchmark-data.js`, which rejects missing fields, invalid values and alias collisions, and `tests/scoring-engine.test.js`. Both run in `Validate static app` on pushes and pull requests to `main`.
- `SCORING-MODEL.md`: the formula, profile weights, sources, limits and evidence levels.

### Changed
- Bust the browser cache when the scoring model changes, so a stale `scoring-engine.js` is not served against new data.

## [0.5.0] — Workload profiles, a separate performance score, sortable table and Versus

### Added
- **Workload profiles.** Performance is now weighed by what the chosen workload needs, no longer by what a typical build spends on each part; the budget-share model stays, as the value index. The **performance score is kept separate from value**, so a faster PC is not automatically the better deal.
- **Sortable listings**, a spreadsheet-style table with a column to sort on, and a **Versus** view comparing two saved PCs; table rows link into it.
- Workload and comparison preferences are saved between visits.
- JavaScript syntax validation for the inline script in `index.html`, run in CI.

### Fixed
- Remove a duplicate `Versus` function declaration, and repair the comparison links.

## [0.4.0] — Accounts and cross-device sync

### Added
- **Optional accounts** (email and password; no email is ever sent). Each account owns one private row, protected by row-level security. Listings carry an id and a last-edited time: when two devices have been edited apart, the newest version of each listing wins, a listing only one device has is kept, and a deletion travels as a small tombstone. The first sign-in adds the listings already on that device to the account without doubling any.
- JSON export and import stay, for sharing and for use without an account. Import adds to the collection; it never replaces it.
- **A Supabase keep-alive.** A daily workflow and `scripts/supabase-keepalive.mjs` call the project so the free tier never pauses; if it is paused anyway and a `SUPABASE_ACCESS_TOKEN` secret exists, the script restores it. A failure it cannot fix fails the run on purpose, so GitHub emails the owner.
- `setup.sql` is safe to run again: it only adds what is missing and never rewrites an existing admin secret.

### Fixed
- Correct the Supabase URL format in `config.js`.

## [0.3.0] — Setup deduction, availability and "worth only", and the first rebrand

### Added
- **Setup included.** Tick it on a listing and the app deducts the setup's value (€150 by default, adjustable in Settings or per listing) from the asking price, so the PC is ranked at its real price.
- **Availability.** Mark a listing paused or sold; an `Available only` view filter combines with All, Favourites and DDR5 only.
- **Logically worth only**, a filter that hides any listing costing more than a more powerful one. Listings at the same price all stay.

### Changed
- Rework how value is computed, and rename PC Value Lab to Scam or Steal (a small rebrand, in the README at the time).

### Removed
- The one-off `apply-site-update` workflow and the `patch-index` script.

### Fixed
- Correct the RAM figure shown in the ranking.

## [0.2.0] — Shared parts and the weekly PassMark sync

### Added
- **Shared CPU and GPU parts** in a free Supabase project, with row-level security and an admin passphrase set in `setup.sql`, and a built-in part list (`builtin-parts.js`).
- **A weekly PassMark sync.** `scripts/update-parts.mjs` makes exactly one request to each PassMark list, rebuilds `builtin-parts.js` from them, and stops without touching the file if anything looks wrong. A workflow runs it every Monday.

### Removed
- User-suggested parts: the part list is PassMark-only.

## [0.1.0] — First upload

### Added
- The first page (`index.html`), its favicon and a README. The history does not record more than that about this version.

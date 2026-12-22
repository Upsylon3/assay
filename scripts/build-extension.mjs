// Assembles the browser extension for Chrome (dist/extension) and Firefox (dist/extension-firefox). The files it
// shares with the site are copied at build time rather than committed twice, so both always give the same estimate.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHARED = ["builtin-parts.js", "listing-import.js", "used-prices.js", "detect.js", "estimate.js", "config.js"];

function build(name, adapt) {
  const out = join(root, "dist", name);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(root, "extension"), out, { recursive: true });
  for (const file of SHARED) cpSync(join(root, file), join(out, file));
  const manifest = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
  writeFileSync(join(out, "manifest.json"), JSON.stringify(adapt(manifest), null, 2) + "\n");
  console.log(`extension built in ${out}`);
}

build("extension", manifest => manifest);
build("extension-firefox", ({ minimum_chrome_version, ...manifest }) => ({
  ...manifest,
  // Firefox has no service workers for extensions: the same script runs as a page after the files it needs.
  background: { scripts: [...SHARED, "read-page.js", "account.js", "contribute.js", "background.js"] },
  browser_specific_settings: {
    gecko: {
      id: "assay@upsylon3.github.io",
      // 140 is the first version with built-in consent for data that leaves the browser.
      strict_min_version: "140.0",
      data_collection_permissions: { required: ["none"], optional: ["websiteContent", "authenticationInfo", "personallyIdentifyingInfo"] }
    }
  }
}));

// Assembles the browser extension in dist/extension. The part catalogue and the advert parser are copied
// from the app at build time rather than committed twice, so the weekly PassMark sync reaches both.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist", "extension");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, "extension"), out, { recursive: true });
for (const file of ["builtin-parts.js", "listing-import.js"]) cpSync(join(root, file), join(out, file));
console.log(`extension built in ${out}`);

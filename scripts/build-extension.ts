/**
 * Bundles the in-page form filler into extension/fill.js.
 *   npm run build:extension
 * The built file is committed so the extension can be loaded straight from a fresh clone.
 */
import path from "node:path";
import { build } from "esbuild";

const root = path.join(__dirname, "..");
build({
  entryPoints: [path.join(root, "src/lib/apps/fill-entry.ts")],
  outfile: path.join(root, "extension/fill.js"),
  bundle: true,
  format: "iife",
  target: "chrome110",
  legalComments: "none",
  banner: { js: "/* JobHunter form filler. Built from src/lib/apps/fill-dom.ts by `npm run build:extension`; don't edit by hand. */" },
}).then(() => console.log("Built extension/fill.js"));

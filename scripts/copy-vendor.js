// Copy third-party runtime assets locally so the site links to NO external CDNs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const nm = path.join(root, "node_modules");
const vendor = path.join(root, "src/assets/vendor");

function copy(from, to) {
  const src = path.join(nm, from);
  const dest = path.join(vendor, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  console.log(`  vendor: ${from} -> assets/vendor/${to}`);
}

fs.mkdirSync(vendor, { recursive: true });

// Mermaid (UMD global) — client-side diagram rendering.
copy("mermaid/dist/mermaid.min.js", "mermaid/mermaid.min.js");

// KaTeX — CSS + fonts + JS + auto-render extension.
copy("katex/dist/katex.min.css", "katex/katex.min.css");
copy("katex/dist/katex.min.js", "katex/katex.min.js");
copy("katex/dist/fonts", "katex/fonts");
copy("katex/dist/contrib/auto-render.min.js", "katex/auto-render.min.js");

console.log("Vendor assets bundled locally.");

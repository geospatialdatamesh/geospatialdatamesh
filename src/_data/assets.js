// Content-hash first-party (and locally-precached vendor) CSS/JS so that
// deploys bust the service-worker / browser cache. Each key exports a
// 10-char sha1 slice of the file's content (combined with any @import
// partials for CSS). Templates append `?v={{ assets.<key> }}` to the URL.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..", "..");

function readFileSafe(p) {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return "";
  }
}

// Read a CSS file plus the content of any local `@import "..."` partials so
// that editing an imported partial changes the parent's hash too.
function readCssWithImports(absPath, seen) {
  seen = seen || new Set();
  if (seen.has(absPath)) return "";
  seen.add(absPath);
  const css = readFileSafe(absPath);
  const dir = path.dirname(absPath);
  const importRe = /@import\s+(?:url\()?["']?([^"')]+)["']?\)?\s*;/g;
  let combined = css;
  let m;
  while ((m = importRe.exec(css)) !== null) {
    const ref = m[1].trim();
    if (/^https?:\/\//i.test(ref) || ref.startsWith("//")) continue; // remote import — leave alone
    const importPath = path.resolve(dir, ref);
    combined += "\n" + readCssWithImports(importPath, seen);
  }
  return combined;
}

function hash(content) {
  return crypto.createHash("sha1").update(content).digest("hex").slice(0, 10);
}

function hashCss(relPath) {
  return hash(readCssWithImports(path.join(ROOT, relPath)));
}

function hashFile(relPath) {
  return hash(readFileSafe(path.join(ROOT, relPath)));
}

export default {
  // First-party
  style: hashCss("src/assets/css/style.css"),
  main: hashFile("src/assets/js/main.js"),
  // Locally-precached vendor (copied into the build, precached by the SW)
  katex: hashCss("node_modules/katex/dist/katex.min.css"),
};

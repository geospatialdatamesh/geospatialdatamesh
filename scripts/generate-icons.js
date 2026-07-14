// Rasterize the SVG logo into PWA icons + favicon.ico (all generated locally).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const imgDir = path.resolve(__dirname, "../src/assets/img");
const markSvg = fs.readFileSync(path.join(imgDir, "logo-mark.svg"));
const maskSvg = fs.readFileSync(path.join(imgDir, "logo-maskable.svg"));
const out = (name) => path.join(imgDir, name);

async function renderPng(svg, size, file, background) {
  let img = sharp(svg, { density: 384 }).resize(size, size, {
    fit: "contain",
    background: background || { r: 0, g: 0, b: 0, alpha: 0 }
  });
  if (background) img = img.flatten({ background });
  await img.png().toFile(file);
  console.log(`  icon: ${path.basename(file)} (${size}px)`);
}

async function main() {
  // Standard "any" purpose icons (transparent corners).
  await renderPng(markSvg, 192, out("icon-192.png"));
  await renderPng(markSvg, 512, out("icon-512.png"));

  // Maskable icon (full-bleed background, safe-zone content).
  await renderPng(maskSvg, 512, out("icon-512-maskable.png"));
  await renderPng(maskSvg, 192, out("icon-192-maskable.png"));

  // Apple touch icon — solid background (iOS ignores transparency / rounds corners).
  await renderPng(maskSvg, 180, out("apple-touch-icon.png"), { r: 19, g: 78, b: 94, alpha: 1 });

  // favicon.ico from 16/32/48 px frames.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gdm-ico-"));
  const frames = [];
  for (const s of [16, 32, 48]) {
    const f = path.join(tmp, `${s}.png`);
    await renderPng(markSvg, s, f);
    frames.push(f);
  }
  const ico = await pngToIco(frames);
  fs.writeFileSync(out("favicon.ico"), ico);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("  icon: favicon.ico (16/32/48)");
  console.log("Icons generated.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

// apply-visuals — insert generated figures into content markdown.
//
//   node scripts/apply-visuals.mjs <spec.mjs> [--dry]
//
// The spec module default-exports { "<content path>": [figure, ...] }, where each
// figure is a svgkit spec plus placement:
//
//   { kind: 'flow', id: 'tile-admit', title, desc,
//     afterHeading: '## Production Implementation',  // omit to place after the intro
//     skipBlocks: 1,                                 // blocks to clear before inserting
//     ...builder fields }
//
// Re-running is safe: a figure whose id already exists on the page is replaced in
// place rather than appended again, so specs can be edited and re-applied.
import fs from 'node:fs';
import path from 'node:path';
import { builders } from './svgkit.mjs';

const specPath = process.argv[2];
if (!specPath) {
  console.error('usage: node scripts/apply-visuals.mjs <spec.mjs> [--dry]');
  process.exit(2);
}
const dry = process.argv.includes('--dry');
const spec = (await import(path.resolve(specPath))).default;

// Walk forward from `start` over `count` markdown blocks. A block runs to the next
// blank line, except fenced code and SVG, which run to their closing marker — so a
// figure is never dropped into the middle of a code sample or another diagram.
function afterBlocks(lines, start, count) {
  let i = start;
  let done = 0;
  while (i < lines.length && done < count) {
    while (i < lines.length && lines[i].trim() === '') i++;
    if (i >= lines.length) break;
    if (lines[i].trimStart().startsWith('```')) {
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) i++;
      i++;
    } else if (lines[i].trimStart().startsWith('<svg')) {
      while (i < lines.length && !lines[i].includes('</svg>')) i++;
      i++;
    } else {
      while (i < lines.length && lines[i].trim() !== '' && !/^#{1,6}\s/.test(lines[i])) i++;
    }
    done++;
  }
  return i;
}

let files = 0;
let figures = 0;
let replaced = 0;

for (const [rel, items] of Object.entries(spec)) {
  const file = path.resolve(rel);
  if (!fs.existsSync(file)) throw new Error(`no such content file: ${rel}`);
  let text = fs.readFileSync(file, 'utf8');

  for (const item of items) {
    const builder = builders[item.kind];
    if (!builder) throw new Error(`${rel}: unknown figure kind "${item.kind}"`);
    if (!item.id) throw new Error(`${rel}: figure is missing an id`);
    if (!item.title || !item.desc) throw new Error(`${rel}: figure "${item.id}" needs a title and desc`);

    const markup = builder(item);

    // Already on the page? Swap it, keeping its position.
    const existing = new RegExp(`<svg[^>]*aria-labelledby="${item.id}-t [^"]*"[\\s\\S]*?</svg>`);
    if (existing.test(text)) {
      text = text.replace(existing, markup);
      replaced++;
      figures++;
      continue;
    }

    const lines = text.split('\n');
    let at;
    if (item.afterHeading) {
      const hi = lines.findIndex((l) => l.trim() === item.afterHeading.trim());
      if (hi === -1) throw new Error(`${rel}: heading not found: ${item.afterHeading}`);
      at = afterBlocks(lines, hi + 1, item.skipBlocks ?? 1);
    } else {
      // No heading given: sit under the opening paragraph, above the first H2.
      at = afterBlocks(lines, 1, item.skipBlocks ?? 1);
    }

    lines.splice(at, 0, '', markup, '');
    text = lines.join('\n');
    figures++;
  }

  text = text.replace(/\n{4,}/g, '\n\n\n');
  if (!dry) fs.writeFileSync(file, text);
  files++;
}

console.log(`${dry ? '[dry] ' : ''}${figures} figure(s) (${replaced} replaced) across ${files} file(s)`);

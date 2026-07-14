// QA for fenced code blocks across content/**/*.md:
//  - balanced fences
//  - consistent indentation (no mixed tabs/spaces, no tab+space leading mix)
//  - valid JSON (json) and valid YAML (yaml/yml) where the block is a full document
// Reports file:line for every issue. Exits non-zero on hard failures.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT = path.resolve(__dirname, "../content");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".md")) out.push(p);
  }
  return out;
}

function extractBlocks(text) {
  const lines = text.split("\n");
  const blocks = [];
  let inBlock = false;
  let fence = "";
  let lang = "";
  let start = 0;
  let buf = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
    if (!inBlock && m) {
      inBlock = true;
      fence = m[2];
      lang = m[3].trim().split(/\s+/)[0].toLowerCase();
      start = i + 1;
      buf = [];
    } else if (inBlock && line.trimStart().startsWith(fence) && line.trim().replace(/[^`~]/g, "").length >= fence.length) {
      blocks.push({ lang, start, end: i + 1, code: buf.join("\n") });
      inBlock = false;
    } else if (inBlock) {
      buf.push(line);
    }
  }
  if (inBlock) blocks.push({ lang, start, end: lines.length, unterminated: true, code: buf.join("\n") });
  return blocks;
}

function indentIssues(code) {
  const issues = [];
  const lines = code.split("\n");
  let hasTabIndent = false;
  let hasSpaceIndent = false;
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    const lead = line.match(/^[ \t]*/)[0];
    if (lead.includes("\t") && lead.includes(" ")) {
      issues.push(`line ${idx + 1}: leading whitespace mixes tabs and spaces`);
    }
    if (/^\t/.test(line)) hasTabIndent = true;
    if (/^ /.test(line)) hasSpaceIndent = true;
    if (/[ \t]+$/.test(line)) issues.push(`line ${idx + 1}: trailing whitespace`);
  });
  if (hasTabIndent && hasSpaceIndent) {
    issues.push("block mixes tab-indented and space-indented lines");
  }
  return issues;
}

let hardFailures = 0;
let softFlags = 0;
let blockCount = 0;
const files = walk(CONTENT).sort();

for (const file of files) {
  const rel = path.relative(path.resolve(__dirname, ".."), file);
  const text = fs.readFileSync(file, "utf8");
  const blocks = extractBlocks(text);
  for (const b of blocks) {
    blockCount++;
    const loc = `${rel}:${b.start}`;
    if (b.unterminated) {
      console.error(`✗ ${loc}  unterminated \`\`\`${b.lang} fence`);
      hardFailures++;
      continue;
    }
    for (const issue of indentIssues(b.code)) {
      console.error(`✗ ${loc}  [${b.lang || "text"}] ${issue}`);
      hardFailures++;
    }
    if (b.lang === "json") {
      try { JSON.parse(b.code); }
      catch (e) { console.error(`✗ ${loc}  [json] invalid: ${e.message}`); hardFailures++; }
    }
    if (b.lang === "yaml" || b.lang === "yml") {
      try { yaml.loadAll(b.code); }
      catch (e) {
        // Multi-doc or templated YAML fragments may not parse; flag as soft.
        console.warn(`⚠ ${loc}  [yaml] does not parse as standalone YAML: ${e.reason || e.message}`);
        softFlags++;
      }
    }
  }
}

console.log(`\nScanned ${files.length} files, ${blockCount} code blocks.`);
console.log(`Hard failures: ${hardFailures} · Soft flags: ${softFlags}`);
if (hardFailures > 0) {
  console.error("\nCode-block QA FAILED.");
  process.exit(1);
}
console.log("Code-block QA passed.");

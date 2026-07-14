import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.resolve(__dirname, "../../content");

function extractTitle(file) {
  const raw = fs.readFileSync(file, "utf8");
  const m = raw.match(/^#\s+(.+?)\s*$/m);
  return m ? m[1].trim() : path.basename(path.dirname(file));
}

// Recursively collect every content/**/index.md into flat records.
function collect(dir, records) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const subdir = path.join(dir, entry.name);
    const indexFile = path.join(subdir, "index.md");
    if (fs.existsSync(indexFile)) {
      const rel = path.relative(CONTENT_DIR, subdir).split(path.sep).join("/");
      records.push({
        url: `/${rel}/`,
        title: extractTitle(indexFile),
        depth: rel.split("/").length
      });
    }
    collect(subdir, records);
  }
}

const records = [];
if (fs.existsSync(CONTENT_DIR)) collect(CONTENT_DIR, records);
records.sort((a, b) => a.url.localeCompare(b.url));

// Build a flat map and a nested tree.
const map = {};
for (const r of records) {
  const segments = r.url.replace(/^\/|\/$/g, "").split("/");
  const parentUrl = segments.length > 1 ? `/${segments.slice(0, -1).join("/")}/` : null;
  map[r.url] = { ...r, parentUrl, childUrls: [] };
}
for (const url of Object.keys(map)) {
  const p = map[url].parentUrl;
  if (p && map[p]) map[p].childUrls.push(url);
}

// Short labels for the compact primary navigation.
const SECTION_LABELS = {
  "/geospatial-data-mesh-fundamentals/": "Fundamentals",
  "/federated-ownership-routing-architecture/": "Federated Routing",
  "/spatial-pipeline-orchestration-observability/": "Orchestration & Observability"
};

function buildNode(url) {
  const node = map[url];
  return {
    url,
    title: node.title,
    navLabel: SECTION_LABELS[url] || node.title,
    depth: node.depth,
    children: node.childUrls.map(buildNode)
  };
}

// Preferred ordering for top-level sections (lower = first); others fall back to title.
const SECTION_ORDER = {
  "/geospatial-data-mesh-fundamentals/": 0,
  "/federated-ownership-routing-architecture/": 1,
  "/spatial-pipeline-orchestration-observability/": 2
};
const tree = records
  .filter((r) => r.depth === 1)
  .sort((a, b) => (SECTION_ORDER[a.url] ?? 99) - (SECTION_ORDER[b.url] ?? 99))
  .map((r) => buildNode(r.url));

// Precompute, for each page, its breadcrumb trail, child links, and parent link
// so templates can read plain data (no function calls needed).
for (const url of Object.keys(map)) {
  const trail = [];
  let cur = map[url];
  while (cur) {
    trail.unshift({ url: cur.url, title: cur.title });
    cur = cur.parentUrl ? map[cur.parentUrl] : null;
  }
  map[url].trail = trail;
  map[url].children = map[url].childUrls.map((c) => ({ url: c, title: map[c].title }));
  map[url].parent = map[url].parentUrl
    ? { url: map[url].parentUrl, title: map[map[url].parentUrl].title }
    : null;
}

export default {
  tree,
  map,
  sections: tree, // top-level sections
  all: records
};

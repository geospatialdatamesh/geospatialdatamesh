export default {
  layout: "content.njk",
  eleventyComputed: {
    // content/<path>/index.md  ->  /<path>/
    permalink: (data) => {
      const stem = (data.page.filePathStem || "")
        .replace(/^\/content/, "")
        .replace(/\/index$/, "");
      return `${stem}/`;
    },
    // Page title = first H1 of the markdown source.
    title: (data) => {
      const raw = data.page.rawInput || "";
      const m = raw.match(/^#\s+(.+?)\s*$/m);
      return m ? m[1].trim() : "Geospatial Data Mesh";
    },
    // Meta description = first body paragraph, stripped of markdown links, ~160 chars.
    description: (data) => {
      const raw = data.page.rawInput || "";
      const body = raw.replace(/^#\s+.+$/m, "").trim();
      const para = (body.split(/\n\s*\n/).find((p) => p.trim() && !p.trim().startsWith("#")) || "").trim();
      const plain = para
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[*_`>#]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return plain.length > 158 ? `${plain.slice(0, 155).trim()}…` : plain;
    }
  }
};

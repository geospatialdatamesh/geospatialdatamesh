import { createRequire } from "node:module";
import markdownItAnchor from "markdown-it-anchor";
import markdownItAttrs from "markdown-it-attrs";
import markdownItTaskLists from "markdown-it-task-lists";
import { faqAccordion } from "./src/_lib/faq.js";

const require = createRequire(import.meta.url);
const Prism = require("prismjs");
const loadLanguages = require("prismjs/components/index.js");

// Languages used across the content (deps auto-resolved). Unknown langs fall back to plain.
loadLanguages([
  "bash", "yaml", "json", "sql", "python", "rego", "promql",
  "docker", "nginx", "ini", "toml", "markup", "css", "javascript"
]);

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function highlight(code, lang) {
  if (lang && Prism.languages[lang]) {
    try {
      return Prism.highlight(code, Prism.languages[lang], lang);
    } catch {
      /* fall through to escaped plain text */
    }
  }
  return escapeHtml(code);
}

export default function (eleventyConfig) {
  // ---- Static assets (bundled locally — no external CDNs) ----
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/assets/img/favicon.ico": "favicon.ico" });
  eleventyConfig.addPassthroughCopy({ "src/assets/img/apple-touch-icon.png": "apple-touch-icon.png" });
  eleventyConfig.addPassthroughCopy({ "src/manifest.webmanifest": "manifest.webmanifest" });
  eleventyConfig.addPassthroughCopy({ "src/sw.js": "sw.js" });
  eleventyConfig.addPassthroughCopy({ "src/077d17d4406ec9c62c3265bc90f034fa.txt": "077d17d4406ec9c62c3265bc90f034fa.txt" });
  eleventyConfig.addWatchTarget("src/assets/");
  eleventyConfig.addWatchTarget("src/sw.js");

  // ---- Markdown pipeline ----
  eleventyConfig.amendLibrary("md", (md) => {
    md.set({ html: true, linkify: false, typographer: true, breaks: false });

    md.use(markdownItAttrs);
    md.use(markdownItAnchor, {
      tabIndex: false,
      permalink: markdownItAnchor.permalink.linkInsideHeader({
        symbol: "#",
        class: "heading-anchor",
        placement: "before",
        ariaHidden: true
      }),
      slugify: (s) =>
        encodeURIComponent(
          String(s).trim().toLowerCase()
            .replace(/[^\w\s-]/g, "")
            .replace(/\s+/g, "-")
        )
    });
    md.use(markdownItTaskLists, { enabled: true, label: true, lineNumber: false });

    // Fenced code: mermaid passthrough OR Prism highlight + copy button + lang chip.
    md.renderer.rules.fence = (tokens, idx) => {
      const token = tokens[idx];
      const info = token.info ? token.info.trim() : "";
      const lang = (info.split(/\s+/)[0] || "").toLowerCase();
      const code = token.content;

      if (lang === "mermaid") {
        return `<div class="mermaid-wrap"><pre class="mermaid">${escapeHtml(code)}</pre></div>\n`;
      }

      const label = lang || "text";
      const langClass = lang ? ` language-${lang}` : "";
      const highlighted = highlight(code, lang);
      return (
        `<figure class="code-block" data-lang="${escapeHtml(label)}">` +
        `<figcaption class="code-block__bar">` +
        `<span class="code-block__lang">${escapeHtml(label)}</span>` +
        `<button type="button" class="code-block__copy" aria-label="Copy code to clipboard">` +
        `<span class="code-block__copy-label">Copy</span></button>` +
        `</figcaption>` +
        `<pre class="code-block__pre" tabindex="0" role="region" aria-label="${escapeHtml(label)} code">` +
        `<code class="code-block__code${langClass}">${highlighted}</code></pre>` +
        `</figure>\n`
      );
    };

    // Responsive tables: wrap in a horizontally-scrollable container.
    md.renderer.rules.table_open = () => '<div class="table-wrap"><table>\n';
    md.renderer.rules.table_close = () => "</table></div>\n";

    // External links open in a new tab with safe rel; internal links untouched.
    const defaultLinkOpen =
      md.renderer.rules.link_open ||
      ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
    md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
      const href = tokens[idx].attrGet("href") || "";
      const isExternal = /^https?:\/\//i.test(href) &&
        !/geospatialdatamesh\.org/i.test(href);
      if (isExternal) {
        tokens[idx].attrSet("target", "_blank");
        tokens[idx].attrSet("rel", "noopener noreferrer");
        tokens[idx].attrJoin("class", "external-link");
      }
      return defaultLinkOpen(tokens, idx, options, env, self);
    };
  });

  // ---- Transforms ----
  // Render any "FAQ" / "Frequently Asked Questions" section as <details> accordions.
  eleventyConfig.addTransform("faqAccordion", function (content) {
    if ((this.page.outputPath || "").endsWith(".html")) {
      return faqAccordion(content);
    }
    return content;
  });

  // a11y: aria-hidden heading-anchor links must not be keyboard-focusable.
  eleventyConfig.addTransform("a11yAnchorTabindex", function (content) {
    if ((this.page.outputPath || "").endsWith(".html")) {
      return content.replace(
        /<a class="heading-anchor"/g,
        '<a tabindex="-1" class="heading-anchor"'
      );
    }
    return content;
  });

  // ---- Filters ----
  eleventyConfig.addFilter("year", () => new Date().getFullYear());
  eleventyConfig.addFilter("dateIso", (date) => {
    if (!date) return new Date().toISOString().slice(0, 10);
    return new Date(date).toISOString().slice(0, 10);
  });
  eleventyConfig.addFilter("absUrl", (path, base) => {
    try {
      return new URL(path, base).toString();
    } catch {
      return path;
    }
  });

  // ---- Collections: real HTML pages for sitemap ----
  eleventyConfig.addCollection("sitemapPages", (api) =>
    api.getAll().filter((item) => {
      const url = item.url || "";
      return url && !url.endsWith(".xml") && !url.endsWith(".txt") &&
        !url.endsWith(".webmanifest") && !url.endsWith(".js");
    })
  );

  return {
    dir: {
      input: ".",
      output: "_site",
      includes: "src/_includes",
      data: "src/_data"
    },
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
    templateFormats: ["njk", "md", "11ty.js"]
  };
}

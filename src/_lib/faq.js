// Convert an "FAQ" / "Frequently Asked Questions" <h2> section into <details>
// accordions: each following <h3> becomes a <summary>, its body the panel.
// No-op unless such a heading exists, so non-FAQ pages are untouched.

const FAQ_HEADING = /(FAQ|Frequently\s+Asked\s+Questions)/i;
const stripAnchor = (s) =>
  s.replace(/<a\b[^>]*class="[^"]*heading-anchor[^"]*"[^>]*>.*?<\/a>/gi, "").trim();

export function faqAccordion(html) {
  if (!/<h2\b[^>]*>[\s\S]*?<\/h2>/i.test(html)) return html;

  const h2Re = /<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi;
  let match;
  const headings = [];
  while ((match = h2Re.exec(html)) !== null) {
    headings.push({ index: match.index, end: match.index + match[0].length, inner: match[2] });
  }
  const faqIdx = headings.findIndex((h) => FAQ_HEADING.test(stripAnchor(h.inner)));
  if (faqIdx === -1) return html;

  const faq = headings[faqIdx];
  const next = headings[faqIdx + 1];
  const regionStart = faq.end;
  const regionEnd = next ? next.index : html.length;
  const region = html.slice(regionStart, regionEnd);

  // Split the region into Q/A items on <h3> boundaries.
  const h3Re = /<h3\b[^>]*>([\s\S]*?)<\/h3>/gi;
  const parts = [];
  let last = 0;
  let m;
  while ((m = h3Re.exec(region)) !== null) {
    if (parts.length) parts[parts.length - 1].body = region.slice(last, m.index);
    parts.push({ question: stripAnchor(m[1]), body: "" });
    last = m.index + m[0].length;
  }
  if (!parts.length) return html; // FAQ heading but no questions — leave as-is.
  parts[parts.length - 1].body = region.slice(last);

  const accordions =
    '\n<div class="faq faq-accordion">\n' +
    parts
      .map(
        (p) =>
          `<details class="faq__item"><summary><span class="faq__q">${p.question.trim()}</span></summary>` +
          `<div class="faq__answer">${p.body.trim()}</div></details>`
      )
      .join("\n") +
    "\n</div>\n";

  return html.slice(0, regionStart) + accordions + html.slice(regionEnd);
}

// svgkit — the site's diagram design system, as code.
//
// Every figure on the site is a hand-authored inline SVG. Authoring ~200 of them by
// hand invites the failures the QA gates exist to catch: labels that collide with a
// box edge, a viewBox with a third of its canvas empty, an off-palette hex that stays
// light-on-dark when the theme flips. So the *geometry* is computed here from the
// figure's content, and the *content* is authored per page in a spec.
//
// Guarantees every builder upholds:
//   * viewBox is fitted to the drawn content (no dead margin for svg_check to flag)
//   * gaps between boxes are sized from the label that sits in them, so edge labels
//     never overlap the boxes they connect
//   * colour comes only from the baked palette tokens, which [data-theme="dark"]
//     redefines — so diagram interiors flip with the page
//   * role="img" + <title>/<desc> + a full-canvas background rect
//
// Builders: flow, stack, matrix, bars, states, timeline, sequence, quadrant.

/* --------------------------------------------------------------- Palette */

const TONES = {
  brand: { stroke: 'var(--c-teal)', text: 'var(--c-teal-text)', fill: 'var(--c-surface)' },
  info: { stroke: 'var(--c-azure)', text: 'var(--c-teal-text)', fill: 'var(--c-surface)' },
  ok: { stroke: 'var(--c-green)', text: 'var(--c-green-text)', fill: 'var(--c-surface)' },
  warn: { stroke: 'var(--c-amber)', text: 'var(--c-amber-text)', fill: 'var(--c-surface)' },
  bad: { stroke: 'var(--c-danger)', text: 'var(--c-danger)', fill: 'var(--c-surface)' },
  accent: { stroke: 'var(--c-violet)', text: 'var(--c-violet-soft)', fill: 'var(--c-surface)' },
  muted: { stroke: 'var(--c-text-soft)', text: 'var(--c-text-soft)', fill: 'var(--c-surface-2)' },
  fill: { stroke: 'var(--c-text-soft)', text: 'currentColor', fill: 'var(--c-surface-2)' },
};

const tone = (name) => TONES[name] || TONES.brand;

/* ------------------------------------------------------------ Text metrics */

// Advance widths for the site's system sans stack, as a fraction of font-size.
// Deliberately generous: over-estimating widens a gap, under-estimating collides.
const NARROW = new Set([...'ijltfrI.,:;|!\'"()[]{}·-']);
const WIDE = new Set([...'mMWW@%']);

export function textWidth(str, size, bold = false) {
  let units = 0;
  for (const ch of String(str)) {
    if (NARROW.has(ch)) units += 0.34;
    else if (WIDE.has(ch)) units += 0.88;
    else if (ch === ' ') units += 0.28;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else units += 0.55;
  }
  return units * size * (bold ? 1.06 : 1) + 1;
}

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/* ----------------------------------------------------------------- Canvas */

class Canvas {
  constructor() {
    this.parts = [];
    this.minX = Infinity; this.minY = Infinity;
    this.maxX = -Infinity; this.maxY = -Infinity;
  }

  // Grow the content box. Every draw call reports the ink it actually lays down,
  // which is what lets the viewBox be fitted at the end.
  extend(x1, y1, x2, y2) {
    if (x1 < this.minX) this.minX = x1;
    if (y1 < this.minY) this.minY = y1;
    if (x2 > this.maxX) this.maxX = x2;
    if (y2 > this.maxY) this.maxY = y2;
  }

  raw(markup) { this.parts.push(markup); }

  rect(x, y, w, h, opts = {}) {
    const t = tone(opts.tone);
    const attrs = [
      `x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"`,
      `rx="${opts.rx ?? 10}"`,
      `fill="${opts.fill || t.fill}"`,
      `stroke="${opts.stroke || t.stroke}"`,
      `stroke-width="${opts.sw ?? 1.7}"`,
    ];
    if (opts.dash) attrs.push(`stroke-dasharray="${opts.dash}"`);
    this.parts.push(`<rect ${attrs.join(' ')}/>`);
    const sw = opts.sw ?? 1.7;
    this.extend(x - sw, y - sw, x + w + sw, y + h + sw);
    return this;
  }

  text(x, y, str, opts = {}) {
    const size = opts.size ?? 12;
    const anchor = opts.anchor || 'middle';
    const weight = opts.weight ?? (opts.bold ? 700 : 400);
    const fill = opts.fill || 'currentColor';
    const w = textWidth(str, size, weight >= 600);
    const attrs = [
      `x="${r(x)}" y="${r(y)}"`,
      `font-size="${size}"`,
      `fill="${fill}"`,
    ];
    if (anchor !== 'start') attrs.push(`text-anchor="${anchor}"`);
    if (weight !== 400) attrs.push(`font-weight="${weight}"`);
    if (opts.mono) attrs.push('font-family="var(--font-mono)"');
    this.parts.push(`<text ${attrs.join(' ')}>${esc(str)}</text>`);
    const x1 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    this.extend(x1, y - size * 0.82, x1 + w, y + size * 0.28);
    return this;
  }

  line(x1, y1, x2, y2, opts = {}) {
    const t = tone(opts.tone);
    const attrs = [
      `x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"`,
      `stroke="${opts.stroke || t.stroke}"`,
      `stroke-width="${opts.sw ?? 1.7}"`,
      'fill="none"',
    ];
    if (opts.dash) attrs.push(`stroke-dasharray="${opts.dash}"`);
    if (opts.arrow) attrs.push(`marker-end="url(#${opts.arrow})"`);
    if (opts.cap) attrs.push(`stroke-linecap="${opts.cap}"`);
    this.parts.push(`<line ${attrs.join(' ')}/>`);
    const pad = opts.arrow ? 5 : (opts.sw ?? 1.7);
    this.extend(Math.min(x1, x2) - pad, Math.min(y1, y2) - pad,
      Math.max(x1, x2) + pad, Math.max(y1, y2) + pad);
    return this;
  }

  path(d, opts = {}, bbox = null) {
    const t = tone(opts.tone);
    const attrs = [
      `d="${d}"`,
      `fill="${opts.fill || 'none'}"`,
      `stroke="${opts.stroke || t.stroke}"`,
      `stroke-width="${opts.sw ?? 1.7}"`,
    ];
    if (opts.dash) attrs.push(`stroke-dasharray="${opts.dash}"`);
    if (opts.arrow) attrs.push(`marker-end="url(#${opts.arrow})"`);
    if (opts.join) attrs.push(`stroke-linejoin="${opts.join}"`);
    this.parts.push(`<path ${attrs.join(' ')}/>`);
    if (bbox) this.extend(bbox[0], bbox[1], bbox[2], bbox[3]);
    return this;
  }

  circle(cx, cy, rad, opts = {}) {
    const t = tone(opts.tone);
    this.parts.push(`<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad)}" fill="${opts.fill || t.fill}" stroke="${opts.stroke || t.stroke}" stroke-width="${opts.sw ?? 1.7}"/>`);
    this.extend(cx - rad - 2, cy - rad - 2, cx + rad + 2, cy + rad + 2);
    return this;
  }
}

const r = (n) => Math.round(n * 100) / 100;

/* --------------------------------------------------------------- Assembly */

const MARKERS = {
  brand: 'var(--c-teal)',
  ok: 'var(--c-green)',
  warn: 'var(--c-amber)',
  bad: 'var(--c-danger)',
  muted: 'var(--c-text-soft)',
  accent: 'var(--c-violet)',
  info: 'var(--c-azure)',
};

function assemble(canvas, { id, title, desc, usedMarkers, pad = 10 }) {
  const x = canvas.minX - pad;
  const y = canvas.minY - pad;
  const w = canvas.maxX - canvas.minX + pad * 2;
  const h = canvas.maxY - canvas.minY + pad * 2;

  const defs = [...usedMarkers].map((m) => (
    `<marker id="${id}-a-${m}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M0 0 L10 5 L0 10 z" fill="${MARKERS[m] || MARKERS.brand}"/></marker>`
  )).join('');

  return [
    `<svg viewBox="${r(x)} ${r(y)} ${r(w)} ${r(h)}" role="img" aria-labelledby="${id}-t ${id}-d"`,
    ` xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)">`,
    `<title id="${id}-t">${esc(title)}</title>`,
    `<desc id="${id}-d">${esc(desc)}</desc>`,
    defs ? `<defs>${defs}</defs>` : '',
    `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="var(--c-bg)"/>`,
    canvas.parts.join(''),
    '</svg>',
  ].join('');
}

// Every builder returns markup through here, so the arrow markers a figure
// actually uses are the only ones it defines.
function build(spec, draw) {
  const c = new Canvas();
  const used = new Set();
  const arrow = (t) => { const k = t || 'brand'; used.add(k); return `${spec.id}-a-${k}`; };
  draw(c, arrow);
  return assemble(c, { id: spec.id, title: spec.title, desc: spec.desc, usedMarkers: used, pad: spec.pad ?? 10 });
}

/* ------------------------------------------------------------------- flow */
// Left-to-right (or top-to-bottom) pipeline of boxes. Edge labels live in the
// gaps, and each gap is sized from its label, so nothing can collide.
//
// spec: { nodes:[{title, sub, tone, dash}], edges:[label|{label,tone}],
//         drops:[{from, label, tone}], terminal:{title,sub,tone}, dropLabel }

export function flow(spec) {
  return build(spec, (c, arrow) => {
    const nodes = spec.nodes;
    const BH = spec.boxHeight ?? 66;
    const TS = 12.5, SS = 9.2;
    const widths = nodes.map((n) => Math.max(
      spec.minBox ?? 116,
      textWidth(n.title, TS, true) + 26,
      n.sub ? textWidth(n.sub, SS) + 22 : 0,
    ));

    const edges = spec.edges || [];
    const gaps = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      const e = edges[i];
      const label = typeof e === 'string' ? e : (e && e.label) || '';
      gaps.push(Math.max(spec.minGap ?? 46, label ? textWidth(label, 9.4, true) + 20 : 0));
    }

    const xs = [];
    let x = 0;
    for (let i = 0; i < nodes.length; i++) { xs.push(x); x += widths[i] + (gaps[i] || 0); }

    const y = 0;
    nodes.forEach((n, i) => {
      const t = tone(n.tone);
      c.rect(xs[i], y, widths[i], BH, { tone: n.tone, dash: n.dash ? '6 4' : null, sw: n.emphasis ? 2 : 1.7 });
      const cx = xs[i] + widths[i] / 2;
      c.text(cx, y + (n.sub ? BH / 2 - 2 : BH / 2 + 4), n.title, { size: TS, weight: 700, fill: n.tone && n.tone !== 'fill' ? t.text : 'currentColor' });
      if (n.sub) c.text(cx, y + BH / 2 + 15, n.sub, { size: SS, fill: 'var(--c-text-soft)' });
    });

    for (let i = 0; i < nodes.length - 1; i++) {
      const e = edges[i];
      const label = typeof e === 'string' ? e : (e && e.label) || '';
      const et = (e && e.tone) || 'muted';
      const x1 = xs[i] + widths[i] + 4;
      const x2 = xs[i + 1] - 4;
      c.line(x1, y + BH / 2, x2, y + BH / 2, { tone: et, arrow: arrow(et), sw: 1.8 });
      if (label) c.text((x1 + x2) / 2, y + BH / 2 - 9, label, { size: 9.4, weight: 700, fill: tone(et).text });
    }

    // Failure rail: each named node drops to a shared rail ending at a terminal box.
    const drops = spec.drops || [];
    if (drops.length && spec.terminal) {
      const railY = y + BH + 56 + (spec.railDrop ?? 46);
      const dt = spec.dropTone || 'warn';
      // Two drops from one node share a vertical line, so their labels would stack
      // on top of each other. Offset each repeat down its own lane.
      const seen = new Map();
      drops.forEach((d) => {
        const cx = xs[d.from] + widths[d.from] / 2;
        const nth = seen.get(d.from) || 0;
        seen.set(d.from, nth + 1);
        if (nth === 0) c.line(cx, y + BH, cx, railY, { tone: dt, sw: 1.5 });
        c.text(cx + 6, y + BH + 34 + nth * 15, d.label,
          { size: 9.2, anchor: 'start', weight: 700, fill: tone(dt).text });
      });
      const first = xs[drops[0].from] + widths[drops[0].from] / 2;
      const termW = Math.max(spec.minBox ?? 150,
        textWidth(spec.terminal.title, TS, true) + 26,
        spec.terminal.sub ? textWidth(spec.terminal.sub, 8.6) + 22 : 0);
      const termX = xs[xs.length - 1] + widths[widths.length - 1] - termW;
      c.line(first, railY, termX - 6, railY, { tone: dt, arrow: arrow(dt), sw: 1.5 });
      c.rect(termX, railY - BH / 2, termW, BH, { tone: spec.terminal.tone || dt, sw: 1.9 });
      c.text(termX + termW / 2, railY - (spec.terminal.sub ? 4 : -4), spec.terminal.title,
        { size: TS, weight: 700, fill: tone(spec.terminal.tone || dt).text });
      if (spec.terminal.sub) {
        c.text(termX + termW / 2, railY + 13, spec.terminal.sub, { size: 8.6, fill: 'var(--c-text-soft)' });
      }
    }
  });
}

/* ------------------------------------------------------------------ stack */
// Layered architecture: full-width bands top to bottom, each with an optional
// right-hand annotation column.
//
// spec: { layers:[{title, sub, tone, note}], width }

export function stack(spec) {
  return build(spec, (c) => {
    const noteW = spec.layers.some((l) => l.note) ? 200 : 0;
    const bandW = spec.width ?? (noteW ? 520 : 620);
    const BH = spec.bandHeight ?? 58;
    const GAP = 12;

    spec.layers.forEach((l, i) => {
      const y = i * (BH + GAP);
      const t = tone(l.tone);
      c.rect(0, y, bandW, BH, { tone: l.tone, rx: 9 });
      c.text(16, y + (l.sub ? BH / 2 - 3 : BH / 2 + 4), l.title,
        { size: 12.8, anchor: 'start', weight: 700, fill: l.tone && l.tone !== 'fill' ? t.text : 'currentColor' });
      if (l.sub) c.text(16, y + BH / 2 + 14, l.sub, { size: 9.2, anchor: 'start', fill: 'var(--c-text-soft)' });
      if (l.note) {
        c.line(bandW + 8, y + BH / 2, bandW + 26, y + BH / 2, { tone: 'muted', sw: 1.3, dash: '3 3' });
        c.text(bandW + 32, y + BH / 2 + 3.5, l.note, { size: 9.6, anchor: 'start', fill: 'var(--c-text-soft)' });
      }
      // Flow arrow into the next band.
      if (i < spec.layers.length - 1 && spec.arrows !== false) {
        c.path(`M${r(bandW / 2 - 6)} ${r(y + BH + 2)} L${r(bandW / 2)} ${r(y + BH + GAP - 3)} L${r(bandW / 2 + 6)} ${r(y + BH + 2)}`,
          { tone: 'muted', sw: 1.6, join: 'round' },
          [bandW / 2 - 8, y + BH, bandW / 2 + 8, y + BH + GAP]);
      }
    });
  });
}

/* ----------------------------------------------------------------- matrix */
// Comparison table as a figure: option columns × criterion rows, each cell a
// short verdict tinted by tone.
//
// spec: { columns:[{label, tone}], rows:[{label, cells:[{text,tone}|string]}] }

export function matrix(spec) {
  return build(spec, (c) => {
    const RH = spec.rowHeight ?? 40;
    const HH = 38;
    const labelW = Math.max(120, ...spec.rows.map((row) => textWidth(row.label, 10.4, true) + 22));
    const colW = Math.max(
      132,
      ...spec.columns.map((col) => textWidth(col.label, 11.6, true) + 24),
      ...spec.rows.flatMap((row) => row.cells.map((cell) => textWidth(typeof cell === 'string' ? cell : cell.text, 9.8) + 22)),
    );

    // Header
    spec.columns.forEach((col, i) => {
      const x = labelW + i * colW;
      c.rect(x, 0, colW, HH, { tone: col.tone || 'brand', rx: 8, fill: 'var(--c-surface-2)' });
      c.text(x + colW / 2, HH / 2 + 4, col.label, { size: 11.6, weight: 700, fill: tone(col.tone || 'brand').text });
    });

    spec.rows.forEach((row, ri) => {
      const y = HH + 8 + ri * RH;
      c.text(labelW - 12, y + RH / 2 + 3.5, row.label, { size: 10.4, anchor: 'end', weight: 650, fill: 'currentColor' });
      c.line(0, y + RH - 1, labelW + spec.columns.length * colW, y + RH - 1,
        { stroke: 'var(--c-border)', sw: 1, tone: 'muted' });
      row.cells.forEach((cell, ci) => {
        const text = typeof cell === 'string' ? cell : cell.text;
        const ct = typeof cell === 'string' ? null : cell.tone;
        const x = labelW + ci * colW;
        if (ct) {
          const pillW = textWidth(text, 9.8, true) + 18;
          c.rect(x + colW / 2 - pillW / 2, y + RH / 2 - 11, pillW, 21,
            { tone: ct, rx: 10, sw: 1.4 });
        }
        c.text(x + colW / 2, y + RH / 2 + 3.5, text,
          { size: 9.8, weight: ct ? 700 : 500, fill: ct ? tone(ct).text : 'var(--c-text-soft)' });
      });
    });
  });
}

/* ------------------------------------------------------------------- bars */
// Horizontal measured bars — latency budgets, cost splits, cache hit rates.
//
// spec: { unit, max, series:[{label, value, tone, note}], caption }

export function bars(spec) {
  return build(spec, (c) => {
    const BH = spec.barHeight ?? 22;
    const GAP = spec.barGap ?? 16;
    const labelW = Math.max(...spec.series.map((s) => textWidth(s.label, 10.4, false))) + 14;
    const trackW = spec.trackWidth ?? 400;
    const max = spec.max ?? Math.max(...spec.series.map((s) => s.value)) * 1.12;
    const valueW = Math.max(...spec.series.map((s) => textWidth(`${s.value}${spec.unit || ''}`, 10, true))) + 12;

    spec.series.forEach((s, i) => {
      const y = i * (BH + GAP);
      c.text(labelW - 12, y + BH / 2 + 3.5, s.label, { size: 10.4, anchor: 'end', fill: 'currentColor' });
      c.rect(labelW, y, trackW, BH, { rx: 5, fill: 'var(--c-surface-2)', stroke: 'var(--c-border)', sw: 1 });
      const w = Math.max(3, (s.value / max) * trackW);
      const t = tone(s.tone);
      c.rect(labelW, y, w, BH, { rx: 5, fill: t.stroke, stroke: t.stroke, sw: 1 });
      c.text(labelW + trackW + 10, y + BH / 2 + 3.5, `${s.value}${spec.unit || ''}`,
        { size: 10, anchor: 'start', weight: 700, fill: t.text });
      if (s.note) {
        c.text(labelW + trackW + 10 + valueW, y + BH / 2 + 3.5, s.note,
          { size: 9, anchor: 'start', fill: 'var(--c-text-soft)' });
      }
    });

    // Threshold marker — the SLA line the bars are read against.
    if (spec.threshold != null) {
      const x = labelW + (spec.threshold / max) * trackW;
      const bottom = spec.series.length * (BH + GAP) - GAP;
      c.line(x, -10, x, bottom + 6, { tone: 'bad', sw: 1.6, dash: '5 4' });
      c.text(x, -15, spec.thresholdLabel || `budget ${spec.threshold}${spec.unit || ''}`,
        { size: 9.2, weight: 700, fill: 'var(--c-danger)' });
    }
  });
}

/* ----------------------------------------------------------------- states */
// State machine: states on a row, forward transitions above, return/failure
// transitions routed below so the two never share a label lane.
//
// spec: { states:[{label, sub, tone}], transitions:[{from,to,label,tone,below}] }

export function states(spec) {
  return build(spec, (c, arrow) => {
    const SH = spec.stateHeight ?? 56;
    const widths = spec.states.map((s) => Math.max(
      104, textWidth(s.label, 12, true) + 26, s.sub ? textWidth(s.sub, 8.8) + 20 : 0));

    // Forward-transition labels decide the gaps.
    const gaps = [];
    for (let i = 0; i < spec.states.length - 1; i++) {
      const tr = (spec.transitions || []).find((t) => t.from === i && t.to === i + 1 && !t.below);
      gaps.push(Math.max(56, tr ? textWidth(tr.label, 9.4, true) + 22 : 0));
    }
    const xs = []; let x = 0;
    for (let i = 0; i < spec.states.length; i++) { xs.push(x); x += widths[i] + (gaps[i] || 0); }
    const cxOf = (i) => xs[i] + widths[i] / 2;

    spec.states.forEach((s, i) => {
      const t = tone(s.tone);
      c.rect(xs[i], 0, widths[i], SH, { tone: s.tone, rx: 26 });
      c.text(cxOf(i), s.sub ? SH / 2 - 3 : SH / 2 + 4, s.label,
        { size: 12, weight: 700, fill: s.tone && s.tone !== 'fill' ? t.text : 'currentColor' });
      if (s.sub) c.text(cxOf(i), SH / 2 + 14, s.sub, { size: 8.8, fill: 'var(--c-text-soft)' });
    });

    let belowDepth = 0;
    (spec.transitions || []).forEach((tr) => {
      const tt = tr.tone || 'muted';
      if (!tr.below && tr.to === tr.from + 1) {
        const x1 = xs[tr.from] + widths[tr.from] + 4;
        const x2 = xs[tr.to] - 4;
        c.line(x1, SH / 2, x2, SH / 2, { tone: tt, arrow: arrow(tt), sw: 1.8 });
        c.text((x1 + x2) / 2, SH / 2 - 9, tr.label, { size: 9.4, weight: 700, fill: tone(tt).text });
      } else {
        // Routed under the row: one lane per return edge, deepest last.
        belowDepth += 1;
        const lane = SH + 24 + belowDepth * 26;
        const a = cxOf(tr.from); const b = cxOf(tr.to);
        c.path(`M${r(a)} ${r(SH)} L${r(a)} ${r(lane)} L${r(b)} ${r(lane)} L${r(b)} ${r(SH + 5)}`,
          { tone: tt, sw: 1.5, arrow: arrow(tt), join: 'round' },
          [Math.min(a, b) - 3, SH, Math.max(a, b) + 3, lane + 3]);
        c.text((a + b) / 2, lane + 13, tr.label, { size: 9.2, weight: 700, fill: tone(tt).text });
      }
    });
  });
}

/* --------------------------------------------------------------- timeline */
// Ordered phases on an axis, labels alternating above and below so long captions
// never crowd their neighbour.
//
// spec: { steps:[{label, sub, tone}], axisLabel }

export function timeline(spec) {
  return build(spec, (c, arrow) => {
    const stepW = Math.max(
      140,
      ...spec.steps.map((s) => Math.max(textWidth(s.label, 11.2, true), s.sub ? textWidth(s.sub, 9) : 0) + 18),
    );
    const total = stepW * spec.steps.length;
    const axisY = 0;

    c.line(0, axisY, total + 18, axisY, { tone: 'muted', sw: 2, arrow: arrow('muted') });

    spec.steps.forEach((s, i) => {
      const cx = stepW * i + stepW / 2;
      const above = i % 2 === 0;
      const t = tone(s.tone);
      c.circle(cx, axisY, 7, { tone: s.tone || 'brand', fill: t.stroke, sw: 0 });
      const tick = above ? -14 : 14;
      c.line(cx, axisY + (above ? -8 : 8), cx, axisY + tick - (above ? 8 : -8), { tone: 'muted', sw: 1.2 });
      const ly = above ? axisY - 30 : axisY + 40;
      c.text(cx, ly, s.label, { size: 11.2, weight: 700, fill: s.tone ? t.text : 'currentColor' });
      if (s.sub) c.text(cx, ly + (above ? -14 : 15), s.sub, { size: 9, fill: 'var(--c-text-soft)' });
    });

    if (spec.axisLabel) {
      c.text(total / 2, axisY + 74, spec.axisLabel, { size: 9.6, weight: 650, fill: 'var(--c-text-soft)' });
    }
  });
}

/* --------------------------------------------------------------- sequence */
// Lifelines with ordered messages — request/response flows where ORDER is the
// lesson. Message labels sit on their own row, clear of every lifeline box.
//
// spec: { actors:[{label, tone}], messages:[{from,to,label,tone,dash,note}] }

export function sequence(spec) {
  return build(spec, (c, arrow) => {
    const AH = 40;
    const colW = Math.max(
      130,
      ...spec.actors.map((a) => textWidth(a.label, 11.2, true) + 26),
      ...spec.messages.map((m) => (textWidth(m.label, 9.4, true) + 26) / Math.max(1, Math.abs(m.to - m.from))),
    );
    const xs = spec.actors.map((_, i) => i * colW + colW / 2);
    const rowH = 40;
    const top = AH + 22;
    const bottom = top + spec.messages.length * rowH + 8;

    spec.actors.forEach((a, i) => {
      const t = tone(a.tone);
      const w = colW - 20;
      c.rect(xs[i] - w / 2, 0, w, AH, { tone: a.tone, rx: 8 });
      c.text(xs[i], AH / 2 + 4, a.label, { size: 11.2, weight: 700, fill: a.tone && a.tone !== 'fill' ? t.text : 'currentColor' });
      c.line(xs[i], AH + 4, xs[i], bottom, { stroke: 'var(--c-border)', sw: 1.2, dash: '4 5', tone: 'muted' });
    });

    spec.messages.forEach((m, i) => {
      const y = top + i * rowH;
      const mt = m.tone || 'muted';
      const back = m.to < m.from;
      const x1 = xs[m.from] + (back ? -4 : 4);
      const x2 = xs[m.to] + (back ? 4 : -4);
      c.line(x1, y, x2, y, { tone: mt, sw: 1.7, arrow: arrow(mt), dash: m.dash ? '5 4' : null });
      c.text((x1 + x2) / 2, y - 8, m.label, { size: 9.4, weight: 700, fill: tone(mt).text });
      if (m.note) c.text((x1 + x2) / 2, y + 14, m.note, { size: 8.6, fill: 'var(--c-text-soft)' });
    });
  });
}

/* --------------------------------------------------------------- quadrant */
// Two-axis positioning map — where options land against a pair of trade-offs.
//
// spec: { xAxis:{low,high}, yAxis:{low,high}, items:[{label,x,y,tone}] }

export function quadrant(spec) {
  return build(spec, (c) => {
    const S = spec.size ?? 340;
    c.rect(0, 0, S, S, { fill: 'var(--c-surface-2)', stroke: 'var(--c-border)', sw: 1.4, rx: 10 });
    c.line(S / 2, 6, S / 2, S - 6, { stroke: 'var(--c-border)', sw: 1.2, dash: '5 5', tone: 'muted' });
    c.line(6, S / 2, S - 6, S / 2, { stroke: 'var(--c-border)', sw: 1.2, dash: '5 5', tone: 'muted' });

    c.text(S / 2, S + 22, spec.xAxis.label || '', { size: 10, weight: 650, fill: 'var(--c-text-soft)' });
    c.text(6, S + 22, spec.xAxis.low, { size: 9.2, anchor: 'start', fill: 'var(--c-text-soft)' });
    c.text(S - 6, S + 22, spec.xAxis.high, { size: 9.2, anchor: 'end', fill: 'var(--c-text-soft)' });
    c.text(-14, S - 6, spec.yAxis.low, { size: 9.2, anchor: 'end', fill: 'var(--c-text-soft)' });
    c.text(-14, 12, spec.yAxis.high, { size: 9.2, anchor: 'end', fill: 'var(--c-text-soft)' });
    if (spec.yAxis.label) {
      c.text(-14, S / 2 + 4, spec.yAxis.label, { size: 10, anchor: 'end', weight: 650, fill: 'var(--c-text-soft)' });
    }

    spec.items.forEach((it) => {
      const t = tone(it.tone);
      const w = textWidth(it.label, 10, true) + 20;
      // Keep the pill inside the panel. A pill straddling the panel edge reads as a
      // stray card rather than a plotted position, and the overlap lint agrees.
      const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
      const cx = clamp(it.x * S, w / 2 + 4, S - w / 2 - 4);
      const cy = clamp((1 - it.y) * S, 17, S - 17);
      c.rect(cx - w / 2, cy - 13, w, 26, { tone: it.tone, rx: 13, sw: 1.6 });
      c.text(cx, cy + 4, it.label, { size: 10, weight: 700, fill: t.text });
    });
  });
}

export const builders = { flow, stack, matrix, bars, states, timeline, sequence, quadrant };

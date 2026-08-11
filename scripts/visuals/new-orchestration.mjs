// Figure specs for the maturity-phase pages in Spatial Pipeline Orchestration & Observability.
const S = 'content/spatial-pipeline-orchestration-observability';
const C = `${S}/cost-observability-for-spatial-workloads`;

export default {
  [`${C}/index.md`]: [
    {
      kind: 'flow', id: 'cost-questions',
      title: 'Three cost questions, and the label each one needs on the record',
      desc: 'Cost in a spatial estate answers three separate questions and each needs its own attribution. What a product costs to produce is attributable at the DAG run, which already carries the product, version and partition. What it costs to serve is attributable per request, which carries the port. Which consumer caused the cost is attributable only if the caller identity resolved by the zero-trust layer survives to the emitter. All three flow into the derived ratios that are actually monitored. Each of the first three drops onto a rail leading to the same outcome: a record that cannot be enriched afterwards.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 2,
      nodes: [
        { title: 'Pipeline cost', sub: 'per DAG run · partition', tone: 'brand' },
        { title: 'Serving cost', sub: 'per request · port', tone: 'info' },
        { title: 'Consumer cost', sub: 'per caller identity', tone: 'accent' },
        { title: 'Derived ratios', sub: 'what is monitored', tone: 'ok', emphasis: true },
      ],
      edges: ['+', '+', '→'],
      drops: [
        { from: 0, label: 'no partition label' },
        { from: 1, label: 'no port label' },
        { from: 2, label: 'no caller label' },
      ],
      terminal: { title: 'Unattributable forever', sub: 'cost cannot be enriched later', tone: 'bad' },
    },
    {
      kind: 'bars', id: 'cost-levers',
      title: 'The four cost levers by typical saving, ordered by effort spent',
      desc: 'Four levers and the typical share of serving and pipeline cost each recovers, against a ten percent reference line. Raising a cache hit ratio from seventy to ninety-two percent removes roughly seventy-three percent of renderer load and is mostly configuration work. Narrowing precompute scope to the zooms demand actually reaches removes around forty percent of pipeline compute and storage. Storage tiering recovers about eighteen percent and carries a latency risk. Compute right-sizing recovers around eight percent, takes the most effort, and drifts back as workloads change.',
      afterHeading: '## The Four Levers, in the Order They Are Worth Pulling', skipBlocks: 6,
      unit: '%', max: 85, threshold: 10, thresholdLabel: 'worth the effort',
      series: [
        { label: 'cache hit ratio', value: 73, tone: 'ok', note: 'mostly configuration' },
        { label: 'precompute scope', value: 40, tone: 'ok', note: 'needs demand data' },
        { label: 'storage tiering', value: 18, tone: 'warn', note: 'latency risk' },
        { label: 'compute right-sizing', value: 8, tone: 'bad', note: 'drifts back' },
      ],
    },
    {
      kind: 'matrix', id: 'cost-indicators',
      title: 'Which cost indicator moves for which cause, and what a total would hide',
      desc: 'Five derived indicators against what each detects and what it stays flat for. Cost per thousand tiles catches a cache regression or a costlier version and is unmoved by traffic growth. Cache saving ratio is the leading indicator, moving before cost per tile does. Egress share catches a cross-region serving path. Idle intermediate ratio catches result-persistence residue. Consumer concentration catches an access-pattern mismatch. The final row is the argument for ratios: total spend moves for all five causes at once and diagnoses none of them.',
      afterHeading: '## Specification & Contract Reference', skipBlocks: 2,
      columns: [{ label: 'Detects', tone: 'brand' }, { label: 'Flat despite', tone: 'ok' }],
      rows: [
        { label: 'cost per 1k tiles', cells: ['cache regression, costly version', 'traffic growth'] },
        { label: 'cache saving ratio', cells: [{ text: 'leads cost/tile', tone: 'ok' }, 'traffic growth'] },
        { label: 'egress share', cells: ['cross-region path', 'volume'] },
        { label: 'idle intermediate ratio', cells: ['result-persistence residue', 'product growth'] },
        { label: 'consumer concentration', cells: ['access-pattern mismatch', 'consumer count'] },
        { label: 'total spend', cells: [{ text: 'everything at once', tone: 'bad' }, { text: 'nothing', tone: 'bad' }] },
      ],
    },
  ],

  [`${C}/attributing-tile-serving-cost-to-consumers/index.md`]: [
    {
      kind: 'sequence', id: 'attr-identity',
      title: 'The identity has to survive from the edge to the emitter, or the record is lost',
      desc: 'A caller presents a client certificate at the edge, which authenticates it and resolves a workload identity. The edge sets that identity as a header on the forwarded request. The tile service reads it from the header — never from a client-supplied value — and passes it to the cost emitter, which labels the metric with it. The final exchange records the failure this prevents: a serving path that bypasses the edge produces a record with an empty caller, and cost records cannot be enriched afterwards.',
      afterHeading: '### 1. Carry the caller identity from the edge to the emitter', skipBlocks: 1,
      actors: [
        { label: 'Caller', tone: 'fill' },
        { label: 'Edge (mTLS)', tone: 'brand' },
        { label: 'Tile service', tone: 'info' },
        { label: 'Cost emitter', tone: 'ok' },
      ],
      messages: [
        { from: 0, to: 1, label: 'request + client cert', tone: 'brand' },
        { from: 1, to: 1, label: 'authenticate → identity', tone: 'ok' },
        { from: 1, to: 2, label: 'x-authenticated-identity', tone: 'ok' },
        { from: 2, to: 3, label: 'label the metric', tone: 'accent' },
        { from: 2, to: 3, label: 'bypass path → empty caller', tone: 'bad', note: 'unrecoverable' },
      ],
    },
    {
      kind: 'bars', id: 'attr-cachecost',
      title: 'What a cache hit and a render actually cost, per tile',
      desc: 'Four cost components in millionths of a currency unit per tile, against the one-unit reference. A cache lookup costs about 0.0004 and egress about 0.09 for a typical tile. A render costs roughly 20 units of renderer CPU. A render whose PostGIS query missed its index costs around 140. The two orders of magnitude between a hit and a miss are the whole reason the cost record separates the two categories: folding them together hides the cache entire contribution and makes every capacity decision wrong.',
      afterHeading: '### 2. Emit cost at the point it is incurred', skipBlocks: 1,
      unit: 'µ', max: 170, threshold: 1, thresholdLabel: '1 unit',
      series: [
        { label: 'cache lookup', value: 0.0004, tone: 'ok' },
        { label: 'egress, typical tile', value: 0.09, tone: 'ok' },
        { label: 'render, indexed', value: 20, tone: 'warn' },
        { label: 'render, index missed', value: 140, tone: 'bad', note: 'see the plan' },
      ],
    },
    {
      kind: 'matrix', id: 'attr-cardinality',
      title: 'Which identity granularity to label with, and what each costs',
      desc: 'Four granularities compared on label cardinality, whether the resulting finding is actionable, and sensitivity. A service or team identity produces dozens of label values, names somebody who can be talked to, and is the right choice. A per-instance identity multiplies by the replica count and names a pod nobody can have a conversation with. A per-end-user identity is unbounded and sensitive. A single shared gateway identity is cheap and collapses every consumer behind it into one entry.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      columns: [{ label: 'Cardinality', tone: 'brand' }, { label: 'Actionable', tone: 'ok' }, { label: 'Verdict', tone: 'accent' }],
      rows: [
        { label: 'Service / team', cells: ['dozens', { text: 'yes', tone: 'ok' }, { text: 'use this', tone: 'ok' }] },
        { label: 'Per instance', cells: ['× replicas', { text: 'no', tone: 'bad' }, 'wasteful'] },
        { label: 'Per end user', cells: [{ text: 'unbounded', tone: 'bad' }, 'partly', { text: 'sensitive too', tone: 'bad' }] },
        { label: 'Shared gateway', cells: ['one', { text: 'no', tone: 'bad' }, 'propagate instead'] },
      ],
    },
  ],

  [`${C}/tiering-cold-raster-storage-without-breaking-slas/index.md`]: [
    {
      kind: 'bars', id: 'tier-latency',
      title: 'First-byte latency for a COG header range read, by storage class',
      desc: 'Measured first-byte latency in milliseconds for a sixteen-kilobyte header range read against four storage classes, with a three hundred millisecond product SLO drawn as a dashed line. Standard storage answers in about forty milliseconds and infrequent-access in about sixty, both comfortably inside the SLO. Instant-retrieval archival answers in around 380 milliseconds, which breaches it. Deep archive does not answer at all without a restore, which does not merely slow the range-read pattern down but breaks it entirely.',
      afterHeading: '### 2. Measure retrieval latency against the SLO — before moving anything', skipBlocks: 1,
      unit: ' ms', max: 700, threshold: 300, thresholdLabel: 'product SLO',
      series: [
        { label: 'STANDARD', value: 40, tone: 'ok' },
        { label: 'STANDARD_IA', value: 60, tone: 'ok' },
        { label: 'GLACIER_IR', value: 380, tone: 'warn', note: 'breaches this SLO' },
        { label: 'DEEP_ARCHIVE', value: 640, tone: 'bad', note: 'range reads break' },
      ],
    },
    {
      kind: 'matrix', id: 'tier-what',
      title: 'What is safe to tier, decided by who reads it rather than how often',
      desc: 'Four content classes against their reader, their tolerance for retrieval latency, and the verdict. Superseded scenes are read by auditors and reproducers who tolerate seconds, and are the clean tiering case. Current scenes for an active product are read by live consumers with a latency expectation, however rarely an individual tile is touched, and must stay hot. Pipeline intermediates are read by nothing after their retention window and should expire rather than tier. Published products of any age must never expire, because reproducibility requires they remain addressable.',
      afterHeading: '### 1. Separate never-read from rarely-read', skipBlocks: 1,
      columns: [{ label: 'Read by', tone: 'brand' }, { label: 'Tolerates', tone: 'info' }, { label: 'Verdict', tone: 'accent' }],
      rows: [
        { label: 'Superseded scenes', cells: ['auditors, reproducers', 'seconds', { text: 'tier freely', tone: 'ok' }] },
        { label: 'Current scenes', cells: ['live consumers', 'milliseconds', { text: 'keep hot', tone: 'bad' }] },
        { label: 'Pipeline intermediates', cells: ['nothing, after 30d', '—', { text: 'expire', tone: 'warn' }] },
        { label: 'Any published version', cells: ['reproducers', 'seconds', { text: 'never expire', tone: 'bad' }] },
      ],
    },
    {
      kind: 'flow', id: 'tier-decision',
      title: 'The order the tiering decision is made, and the two checks that stop it',
      desc: 'A candidate prefix passes four checks before any lifecycle rule is applied. Read history over ninety days establishes that it is genuinely cold. Object size must exceed the per-object overhead threshold, or tiering costs more than it saves. Measured first-byte latency must sit inside the product SLO. The minimum storage duration of the target class must be shorter than how long objects will actually stay. Only then is the rule applied. Two checks drop onto a rail leading to leaving the prefix hot, which is the correct outcome far more often than teams expect.',
      afterHeading: '### 3. Apply the policy by prefix, with the products\' SLOs respected', skipBlocks: 1,
      nodes: [
        { title: 'Cold in 90d', sub: 'read history', tone: 'brand' },
        { title: 'Size > 128KB', sub: 'per-object overhead', tone: 'info' },
        { title: 'Latency < SLO', sub: 'measured, not published', tone: 'accent' },
        { title: 'Rule applied', sub: 'by prefix', tone: 'ok', emphasis: true },
      ],
      edges: ['cold', 'large enough', 'within SLO'],
      drops: [
        { from: 1, label: 'many small objects' },
        { from: 2, label: 'breaches the SLO' },
      ],
      terminal: { title: 'Leave it hot', sub: 'the right answer, often', tone: 'warn' },
    },
  ],

  [`${C}/measuring-cost-per-thousand-tiles-in-prometheus/index.md`]: [
    {
      kind: 'bars', id: 'ratio-vs-total',
      title: 'Why the ratio alerts and the total does not: four months of one product',
      desc: 'Two series over four months. Total monthly spend rises steadily from 100 to 190 units as the product grows, which is indistinguishable from a regression. Cost per thousand tiles stays flat near four units through months one to three and then doubles to eight in month four, when a cache key change fragmented the cache. Only the ratio separates growth from regression, which is why the alert is written against it and the total is reported rather than alerted on.',
      afterHeading: '### 1. Record the ratio, not the totals', skipBlocks: 1,
      unit: '', max: 210,
      series: [
        { label: 'total, month 1', value: 100, tone: 'muted' },
        { label: 'total, month 4', value: 190, tone: 'muted', note: 'growth, not regression' },
        { label: 'ratio, months 1–3', value: 4, tone: 'ok', note: 'flat through growth' },
        { label: 'ratio, month 4', value: 8, tone: 'bad', note: 'cache key fragmented' },
      ],
    },
    {
      kind: 'flow', id: 'ratio-diagnose',
      title: 'The fixed diagnosis order when the ratio alerts, and why capacity is last',
      desc: 'A cost-per-tile alert is diagnosed in a fixed order. The cache hit ratio is checked first because a fall there explains most regressions and is never fixed by adding capacity. The version label is checked second, since a cost step at a version boundary is usually a resolution or zoom-range change. Consumer concentration is checked third, because one caller access pattern can move a whole product ratio. Only when all three are unchanged is this a capacity or pricing question. Each of the first three drops onto a rail naming its actual fix.',
      afterHeading: '### 3. Read the ratio when it fires', skipBlocks: 1,
      nodes: [
        { title: '1 · Cache ratio', sub: 'fell?', tone: 'brand' },
        { title: '2 · Version', sub: 'step at a boundary?', tone: 'info' },
        { title: '3 · Consumers', sub: 'one caller dominating?', tone: 'accent' },
        { title: '4 · Capacity', sub: 'only if all unchanged', tone: 'warn', emphasis: true },
      ],
      edges: ['unchanged', 'unchanged', 'unchanged'],
      drops: [
        { from: 0, label: 'fix the cache key' },
        { from: 1, label: 'expected — median absorbs it' },
        { from: 2, label: 'offer the right port' },
      ],
      terminal: { title: 'Resolved before capacity', sub: 'three of four times', tone: 'ok' },
    },
    {
      kind: 'matrix', id: 'ratio-severity',
      title: 'Why a cost regression is a ticket and never a page',
      desc: 'Four properties compared between a cost regression and an availability breach. A cost regression leaves the product serving correctly, affects no consumer, is fixed by a considered change, and can wait until morning. An availability breach stops the product serving, affects every consumer, needs an immediate rollback, and cannot. The final row records the consequence of getting the severity wrong: paging on cost trains responders to dismiss pages, which degrades the response to the breaches that matter.',
      afterHeading: '## Configuration Reference', skipBlocks: 2,
      columns: [{ label: 'Cost regression', tone: 'warn' }, { label: 'Availability breach', tone: 'bad' }],
      rows: [
        { label: 'Product still serving', cells: [{ text: 'yes', tone: 'ok' }, { text: 'no', tone: 'bad' }] },
        { label: 'Consumers affected', cells: [{ text: 'none', tone: 'ok' }, { text: 'all', tone: 'bad' }] },
        { label: 'Fix', cells: ['considered change', 'immediate rollback'] },
        { label: 'Severity', cells: [{ text: 'ticket', tone: 'ok' }, { text: 'page', tone: 'bad' }] },
        { label: 'If paged anyway', cells: [{ text: 'pages get dismissed', tone: 'bad' }, '—'] },
      ],
    },
  ],

  [`${S}/distributed-tracing-for-spatial-request-flows/correlating-tile-spans-with-postgis-query-plans/index.md`]: [
    {
      kind: 'flow', id: 'plan-join',
      title: 'How a span and a plan become one row, and where the join key can be lost',
      desc: 'The tile service sets application_name from the current trace and span before running the query. Postgres writes that value into every log line the session emits, and auto_explain captures a plan for executions above the threshold. The log pipeline parses the trace and span identifiers back out, and the log store joins them to the span record. Two failure rails leave the flow: application_name truncated at sixty-three characters loses the span identifier, and a plan captured for an execution with no trace context cannot be joined at all.',
      afterHeading: '### 2. Stamp the trace context onto every query', skipBlocks: 1,
      nodes: [
        { title: 'Span active', sub: 'trace + span id', tone: 'brand' },
        { title: 'application_name', sub: 'set at checkout', tone: 'info' },
        { title: 'auto_explain', sub: 'plan above 150ms', tone: 'accent' },
        { title: 'Joined row', sub: 'span + plan', tone: 'ok', emphasis: true },
      ],
      edges: ['stamped', 'logged', 'parsed'],
      drops: [
        { from: 1, label: 'truncated at 63 chars' },
        { from: 2, label: 'no trace context' },
      ],
      terminal: { title: 'Two unrelated facts', sub: 'a slow span and a slow plan', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'plan-shapes',
      title: 'What each plan shape means for a tile query, and what actually fixes it',
      desc: 'Four plan shapes against the cause and the fix. An index scan with a bounding-box condition is the healthy shape. A sequential scan means a predicate stopped being index-eligible, usually a function wrapping the geometry column, and the fix is to transform the envelope rather than the column. An index scan with high buffer reads means a cold cache rather than a bad plan. A bitmap heap scan with a lossy recheck means the extent is too large for the index to be selective, and the fix is a tighter bound.',
      afterHeading: '### 4. Turn the correlation into a signal, not a manual query', skipBlocks: 1,
      columns: [{ label: 'Means', tone: 'brand' }, { label: 'Fix', tone: 'ok' }],
      rows: [
        { label: 'Index Scan + Index Cond', cells: ['healthy', { text: 'nothing', tone: 'ok' }] },
        { label: 'Seq Scan', cells: [{ text: 'predicate not index-eligible', tone: 'bad' }, 'transform the envelope'] },
        { label: 'Index Scan, high buffers', cells: [{ text: 'cold cache', tone: 'warn' }, 'warm, or more memory'] },
        { label: 'Bitmap heap, lossy recheck', cells: ['extent too large', 'tighter bbox'] },
      ],
    },
    {
      kind: 'bars', id: 'plan-threshold',
      title: 'Choosing the plan-capture threshold from the span duration distribution',
      desc: 'Tile query durations at five percentiles in milliseconds, against the 150 millisecond capture threshold drawn as a dashed line. The median at 18 milliseconds, p75 at 34 and p90 at 88 all sit below the threshold and are fully explained by the span duration alone. The p95 at 210 and p99 at 640 sit above it and get a plan. Setting the threshold in the gap between p90 and p95 captures the executions a trace cannot explain while leaving the overwhelming majority uninstrumented.',
      afterHeading: '### 1. Capture plans automatically for slow executions only', skipBlocks: 1,
      unit: ' ms', max: 720, threshold: 150, thresholdLabel: 'capture above',
      series: [
        { label: 'p50', value: 18, tone: 'ok' },
        { label: 'p75', value: 34, tone: 'ok' },
        { label: 'p90', value: 88, tone: 'ok', note: 'span duration suffices' },
        { label: 'p95', value: 210, tone: 'warn', note: 'plan captured' },
        { label: 'p99', value: 640, tone: 'bad', note: 'plan captured' },
      ],
    },
  ],
};

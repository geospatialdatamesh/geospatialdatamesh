// Figure specs for the Spatial Pipeline Orchestration & Observability section.
// Applied with: node scripts/apply-visuals.mjs scripts/visuals/orchestration.mjs
const S = 'content/spatial-pipeline-orchestration-observability';

const spec = {
  [`${S}/index.md`]: [
    {
      kind: 'sequence',
      id: 'orc-idem',
      title: 'How an idempotency key turns a retried reprojection into a cache hit',
      desc: 'A scheduler asks a worker to reproject a tile batch. The worker derives a cache key from the bounding box, CRS and layer, and asks the result store whether that key already exists. On a first run the store answers no, the worker runs the GDAL warp and writes the artifact under the key. When the same task is retried after an object-store timeout, the key is identical, the store answers yes, and the worker returns the existing artifact without re-running the warp — so the retry costs a lookup rather than a recomputation, and no duplicate tile is ever written.',
      afterHeading: '## Platform Engineering Patterns',
      skipBlocks: 1,
      actors: [
        { label: 'Scheduler', tone: 'fill' },
        { label: 'Worker', tone: 'brand' },
        { label: 'Result store', tone: 'accent' },
        { label: 'PostGIS / GDAL', tone: 'muted' },
      ],
      messages: [
        { from: 0, to: 1, label: 'run reproject task', tone: 'brand' },
        { from: 1, to: 2, label: 'lookup SHA-256(bbox+crs+layer)', tone: 'accent' },
        { from: 2, to: 1, label: 'miss', tone: 'muted', dash: true },
        { from: 1, to: 3, label: 'warp to EPSG:4326', tone: 'muted' },
        { from: 1, to: 2, label: 'persist under key', tone: 'ok' },
        { from: 0, to: 1, label: 'RETRY after store timeout', tone: 'warn' },
        { from: 1, to: 2, label: 'same key, same inputs', tone: 'accent' },
        { from: 2, to: 1, label: 'hit — artifact returned, no warp', tone: 'ok' },
      ],
    },
    {
      kind: 'states',
      id: 'orc-run-states',
      title: 'The states a DAG run passes through, and the two ways it can stop short of publishing',
      desc: 'A DAG run moves from Queued to Running, then to Validating once the artifact exists, then to Published when every asset check passes and the catalog entry is written atomically. Two exits leave the run unpublished. A transient infrastructure failure sends Running back to Queued for a bounded retry under the same idempotency key. A data-quality or contract failure sends Validating to Failed Closed, which publishes nothing and leaves the previously published version live for consumers.',
      afterHeading: '## Failure Modes & Recovery Semantics',
      skipBlocks: 2,
      states: [
        { label: 'Queued', sub: 'partition claimed', tone: 'fill' },
        { label: 'Running', sub: 'warp · tile · join', tone: 'brand' },
        { label: 'Validating', sub: 'asset checks', tone: 'accent' },
        { label: 'Published', sub: 'atomic catalog write', tone: 'ok' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'worker claim', tone: 'brand' },
        { from: 1, to: 2, label: 'artifact written', tone: 'brand' },
        { from: 2, to: 3, label: 'all checks pass', tone: 'ok' },
        { from: 1, to: 0, label: 'transient failure — bounded retry, same key', tone: 'warn', below: true },
        { from: 2, to: 0, label: 'quality or contract failure — fail closed, last good version stays live', tone: 'bad', below: true },
      ],
    },
    {
      kind: 'quadrant',
      id: 'orc-choice',
      title: 'Where the three orchestrators sit against backfill maturity and asset-level correctness',
      desc: 'A two-axis map. The horizontal axis runs from ad-hoc reprocessing to mature partitioned backfill; the vertical axis from step-level validation to asset-level correctness gates. Airflow sits far right and low: the strongest backfill machinery, but data assets are implicit. Dagster sits far right and high: native partitions plus first-class asset checks. Prefect sits centre-high: caching and idempotency are runtime features, with validation expressed in task logic rather than declared on the asset.',
      afterHeading: '## Choosing an Orchestrator for Spatial Work',
      skipBlocks: 2,
      size: 320,
      xAxis: { low: 'ad-hoc reprocess', high: 'partitioned backfill', label: 'reprocessing history' },
      yAxis: { low: 'step-level checks', high: 'asset-level gates', label: 'correctness' },
      items: [
        { label: 'Airflow', x: 0.82, y: 0.24, tone: 'info' },
        { label: 'Prefect', x: 0.46, y: 0.58, tone: 'brand' },
        { label: 'Dagster', x: 0.78, y: 0.84, tone: 'accent' },
      ],
    },
  ],
};

// ---------------------------------------------------------------- topic pages
Object.assign(spec, {
  [`${S}/distributed-tracing-for-spatial-request-flows/index.md`]: [
    {
      kind: 'bars', id: 'dt-span-budget',
      title: 'Where the 210 milliseconds of a slow tile request actually went',
      desc: 'Five spans from one traced tile request, measured against a 200 millisecond budget drawn as a dashed line. The PostGIS ST_AsMVT query took 118 milliseconds, more than half the total. Reprojection from EPSG:4326 to EPSG:3857 took 34, the domain-resolution lookup 22, MVT encoding 19, and the gateway hop 17. The shape is typical: the query dominates, and shaving the gateway or the encoder cannot recover a breached budget when the database is over half the trace.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 2,
      unit: 'ms', max: 140, threshold: null,
      series: [
        { label: 'postgis · ST_AsMVT', value: 118, tone: 'bad', note: '56% of the trace' },
        { label: 'reproject 4326→3857', value: 34, tone: 'warn' },
        { label: 'domain resolution', value: 22, tone: 'brand' },
        { label: 'MVT encode', value: 19, tone: 'brand' },
        { label: 'gateway hop', value: 17, tone: 'muted' },
      ],
    },
    {
      kind: 'matrix', id: 'dt-sampling',
      title: 'Which traces are kept, by what decision, and for how long',
      desc: 'Four trace classes against three properties. Ordinary tile hits are sampled at the head at one percent and kept a week — enough for a latency distribution. Cross-domain requests are kept always by a tail decision for thirty days, because no single domain can reconstruct that linkage. Errors are kept always for thirty days. Large-bounding-box analytical queries are kept always for ninety days, since they are rare and drive capacity planning. The pattern is that cheap, frequent traces are sampled and expensive, rare ones are kept in full.',
      afterHeading: '## Sampling Strategy & Cost Control', skipBlocks: 3,
      columns: [{ label: 'Decision', tone: 'brand' }, { label: 'Kept', tone: 'accent' }, { label: 'Retention', tone: 'info' }],
      rows: [
        { label: 'Ordinary tile hit', cells: [{ text: 'head', tone: 'muted' }, '1%', '7 days'] },
        { label: 'Cache miss', cells: [{ text: 'head', tone: 'muted' }, '10%', '14 days'] },
        { label: 'Cross-domain', cells: [{ text: 'tail', tone: 'ok' }, 'always', '30 days'] },
        { label: 'Error or 5xx', cells: [{ text: 'tail', tone: 'bad' }, 'always', '30 days'] },
        { label: 'Large-bbox analytical', cells: [{ text: 'tail', tone: 'accent' }, 'always', '90 days'] },
      ],
    },
  ],

  [`${S}/orchestrating-spatial-pipelines-in-python/index.md`]: [
    {
      kind: 'stack', id: 'osp-stages',
      title: 'The five pipeline stages, and which of them a change actually invalidates',
      desc: 'Five stages stacked in execution order: ingest and CRS detection, reproject to the canonical EPSG:4326, topology validation, tiling to the declared matrix set, and atomic publication with a catalog write. Each carries the cache key its results are stored under. Because the keys are staged rather than shared, a change to the tile matrix set invalidates only the tiling and publish stages and re-reads the already-reprojected, already-validated asset, turning an hours-long recompute into minutes.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 2,
      width: 430,
      layers: [
        { title: 'Ingest & CRS detection', sub: 'fail closed on undeclared SRID', tone: 'muted', note: 'key: source digest' },
        { title: 'Reproject → EPSG:4326', sub: 'GDAL warp, deterministic path', tone: 'brand', note: 'key: + crs' },
        { title: 'Topology validation', sub: 'ST_IsValid gate, no retries', tone: 'accent', note: 'key: + rule version' },
        { title: 'Tile → matrix set', sub: 'MVT / COG pyramid', tone: 'info', note: 'key: + matrix set' },
        { title: 'Publish', sub: 'atomic, catalog write last', tone: 'ok', note: 'key: + product version' },
      ],
    },
    {
      kind: 'matrix', id: 'osp-partitions',
      title: 'Choosing a partition axis, and the symptom that shows you chose wrong',
      desc: 'Four partition axes compared. The spatial axis is typically a UTM zone or tile-pyramid subtree, chosen from how source data arrives; getting it wrong shows up as two runs racing on one artifact. The temporal axis follows the provider reissue cadence; wrong, and a single correction forces a full-history recompute. The layer axis follows ownership; wrong, and a schema change re-runs unrelated layers. The CRS axis should follow the declared storage CRS, never the request CRS, or reprojections multiply partitions without adding meaning.',
      afterHeading: '## Scheduling, Partitions & Backfill Windows', skipBlocks: 3,
      columns: [{ label: 'Typical unit', tone: 'brand' }, { label: 'Chosen from', tone: 'info' }, { label: 'Symptom when wrong', tone: 'warn' }],
      rows: [
        { label: 'Spatial', cells: ['UTM zone / tile subtree', 'how source arrives', { text: 'runs race on one artifact', tone: 'bad' }] },
        { label: 'Temporal', cells: ['provider reissue cadence', 'how source is corrected', { text: 'full-history recompute', tone: 'bad' }] },
        { label: 'Layer', cells: ['one product layer', 'ownership & schema', { text: 'unrelated layers re-run', tone: 'warn' }] },
        { label: 'CRS', cells: ['declared storage CRS', 'the product contract', { text: 'partitions multiply', tone: 'warn' }] },
      ],
    },
  ],

  [`${S}/sla-monitoring-for-spatial-data-products/index.md`]: [
    {
      kind: 'bars', id: 'slm-budget-ladder',
      title: 'Burn rate against the posture it forces, over a 30-day availability budget',
      desc: 'Five burn rates measured against the 14.4 threshold that exhausts a 30-day error budget, drawn as a dashed line. A burn rate below 1 is healthy and the domain ships normally. Between 1 and 3 is a watch posture: ship, but hold risky migrations. Between 3 and 6 is constrained, with reliability work prioritised. Between 6 and 14.4 is a feature freeze. Above 14.4 is an incident that pages on-call, and the first action is rolling back the most recent change.',
      afterHeading: '## Error Budgets & the Decision They Force', skipBlocks: 3,
      unit: '×', max: 17, threshold: 14.4, thresholdLabel: 'exhausts budget',
      series: [
        { label: 'healthy — ship', value: 0.8, tone: 'ok' },
        { label: 'watch — no risky migrations', value: 2.4, tone: 'ok' },
        { label: 'constrained — reliability first', value: 4.5, tone: 'warn' },
        { label: 'freeze — fixes only', value: 9.0, tone: 'warn' },
        { label: 'incident — page, roll back', value: 16.0, tone: 'bad' },
      ],
    },
    {
      kind: 'flow', id: 'slm-indicators',
      title: 'Four indicators a spatial product publishes, and the distinct question each answers',
      desc: 'Four indicator boxes fan out from a published spatial product: availability answers whether the port responds, latency whether it responds fast enough, freshness whether the artifact behind it is current, and validity whether its geometry is sound. Availability, latency and validity each drop onto a rail leading to a paging alert, while freshness routes there too. The point of the layout is that a product can be perfectly available and perfectly fast while serving three-day-old data, so freshness needs its own budget and its own alert path rather than being folded into availability.',
      afterHeading: '## Specification & Contract Reference', skipBlocks: 2,
      nodes: [
        { title: 'Availability', sub: 'does the port answer', tone: 'brand' },
        { title: 'Latency p95', sub: 'fast enough', tone: 'info' },
        { title: 'Freshness lag', sub: 'is it current', tone: 'accent' },
        { title: 'Validity rate', sub: 'is geometry sound', tone: 'ok' },
      ],
      edges: ['then', 'then', 'then'],
      drops: [
        { from: 0, label: '< 99.9% / 1h' },
        { from: 1, label: '> 750ms / 5m' },
        { from: 2, label: '> 2× cadence' },
      ],
      terminal: { title: 'Burn-rate alert', sub: 'scoped to the product', tone: 'bad' },
    },
  ],
});


// ------------------------------------------------------------ in-depth guides
Object.assign(spec, {
  [`${S}/distributed-tracing-for-spatial-request-flows/propagating-trace-context-through-tile-pipelines/index.md`]: [
    {
      kind: 'sequence', id: 'ptc-hop',
      title: 'Where the trace context is lost, and where it has to be re-injected by hand',
      desc: 'A tile request arrives at the ingress with a traceparent header, which the API instruments automatically. When the API publishes a job onto Kafka the SDK does not carry context across the broker, so the producer must inject traceparent and baggage into the record headers explicitly. The worker then extracts them from the record and continues the same trace, rather than starting a new root. Without the explicit inject and extract, the worker span appears as an unrelated root trace and the async half of the request becomes invisible.',
      afterHeading: '### 3. Inject context into the Kafka record headers', skipBlocks: 1,
      actors: [
        { label: 'Ingress', tone: 'fill' },
        { label: 'Tile API', tone: 'brand' },
        { label: 'Kafka', tone: 'warn' },
        { label: 'Render worker', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'traceparent (auto)', tone: 'ok' },
        { from: 1, to: 2, label: 'inject into record headers', tone: 'warn', note: 'manual — the SDK stops here' },
        { from: 2, to: 3, label: 'record delivered', tone: 'muted', dash: true },
        { from: 3, to: 3, label: 'extract → continue same trace', tone: 'ok' },
      ],
    },
    {
      kind: 'matrix', id: 'ptc-baggage',
      title: 'What belongs in baggage, what belongs on a span, and what belongs in neither',
      desc: 'Four kinds of context compared on three properties. CRS, bounding box and layer travel as baggage because every downstream hop needs them to make its own decisions, and they are small. Span duration and row counts are span attributes: recorded once where they are measured, never propagated. Credentials must be in neither, since baggage crosses trust boundaries in cleartext headers. A full product manifest belongs in neither either, because baggage costs bytes on every hop in the estate.',
      afterHeading: '### 2. Extract the inbound context and set spatial baggage', skipBlocks: 1,
      columns: [{ label: 'Baggage', tone: 'ok' }, { label: 'Span attribute', tone: 'brand' }, { label: 'Neither', tone: 'bad' }],
      rows: [
        { label: 'crs · bbox · layer', cells: [{ text: 'yes', tone: 'ok' }, 'mirrored', '—'] },
        { label: 'domain id', cells: [{ text: 'yes', tone: 'ok' }, 'mirrored', '—'] },
        { label: 'rows returned, duration', cells: ['—', { text: 'yes', tone: 'brand' }, '—'] },
        { label: 'credentials, tokens', cells: ['—', '—', { text: 'never', tone: 'bad' }] },
        { label: 'full product manifest', cells: ['—', '—', { text: 'too heavy', tone: 'bad' }] },
      ],
    },
  ],

  [`${S}/orchestrating-spatial-pipelines-in-python/automating-crs-reprojection-in-airflow/index.md`]: [
    {
      kind: 'flow', id: 'crs-detect',
      title: 'How the source CRS is established, and what happens when it cannot be',
      desc: 'CRS detection runs three ordered sources. The manifest declaration is authoritative if present. Failing that, the embedded SRID or projection sidecar is read from the file. Failing that, the run stops. Each of the first two can fail closed onto a rail leading to quarantine, and the third box is the quarantine terminal itself: the artifact is moved aside, the producing domain is alerted, and the previously published partition stays live. The one path the pipeline never takes is inferring a CRS from coordinate ranges, because a wrong guess produces perfectly valid geometry in the wrong place.',
      afterHeading: '### 1. Detect the source CRS deterministically', skipBlocks: 1,
      nodes: [
        { title: 'Manifest declaration', sub: 'authoritative', tone: 'ok' },
        { title: 'Embedded SRID / .prj', sub: 'read from the file', tone: 'brand' },
        { title: 'Reproject → EPSG:4326', sub: 'GDAL warp', tone: 'accent', emphasis: true },
      ],
      edges: ['absent', 'found'],
      drops: [{ from: 0, label: 'no manifest' }, { from: 1, label: 'no SRID' }],
      terminal: { title: 'Quarantine, alert producer', sub: 'never guess from coordinate ranges', tone: 'bad' },
    },
    {
      kind: 'bars', id: 'crs-recompute',
      title: 'What a tiling-scheme change costs when the stages share a cache key versus when they do not',
      desc: 'Two scenarios measured in minutes for one partition. With staged cache keys, a change to the tile matrix set re-runs only the tiling and publish stages: four minutes and one minute. With a single shared key across the pipeline, the same change invalidates everything and re-runs the source scan, the GDAL warp and the topology validation as well, adding 22, 41 and 14 minutes for work whose inputs did not change. The 77-minute difference per partition is why the cache key is staged rather than global.',
      afterHeading: '### 5. Confirm idempotency across a re-run', skipBlocks: 1,
      unit: ' min', max: 50,
      series: [
        { label: 'tile (re-run — needed)', value: 4, tone: 'ok' },
        { label: 'publish (re-run — needed)', value: 1, tone: 'ok' },
        { label: 'warp (shared key only)', value: 41, tone: 'bad', note: 'inputs unchanged' },
        { label: 'source scan (shared key only)', value: 22, tone: 'bad', note: 'inputs unchanged' },
        { label: 'validate (shared key only)', value: 14, tone: 'bad', note: 'inputs unchanged' },
      ],
    },
  ],

  [`${S}/orchestrating-spatial-pipelines-in-python/building-idempotent-spatial-dags-with-prefect/index.md`]: [
    {
      kind: 'flow', id: 'idem-key',
      title: 'What goes into the cache key, and what each component protects against',
      desc: 'Four components are hashed into one cache key: the layer identifier, the bounding box, the CRS, and the pipeline version. Layer and bounding box distinguish genuinely different data, so two extents never collide. CRS prevents a reprojected artifact being served for a request in the source projection. Pipeline version is what makes a bug fix invalidate exactly the artifacts the new code would compute differently. Omitting any one of them produces a specific failure, shown on the rail: extent collisions, wrong-projection cache hits, and a fix that reaches nothing already computed.',
      afterHeading: '### 1. Define the deterministic cache-key function', skipBlocks: 1,
      nodes: [
        { title: 'layer', sub: 'which product', tone: 'brand' },
        { title: 'bbox', sub: 'which extent', tone: 'info' },
        { title: 'crs', sub: 'which projection', tone: 'accent' },
        { title: 'pipeline_version', sub: 'which code', tone: 'warn' },
        { title: 'SHA-256 key', sub: 'result store lookup', tone: 'ok', emphasis: true },
      ],
      edges: ['+', '+', '+', '→'],
      drops: [
        { from: 1, label: 'omit → extents collide' },
        { from: 2, label: 'omit → wrong projection served' },
        { from: 3, label: 'omit → fixes reach nothing' },
      ],
      terminal: { title: 'Silent wrong answer', sub: 'cached, plausible, incorrect', tone: 'bad' },
    },
    {
      kind: 'states', id: 'idem-replay',
      title: 'What a replay does at each stage when the inputs have not changed',
      desc: 'A replayed flow run moves through four states. It resolves the cache key from unchanged inputs, finds a hit in the result store, skips the warp entirely, and returns the existing artifact. The topology gate is the exception: it re-runs on every replay rather than caching, because its rule version can change independently of the data, and a cached pass would let a tightened rule go unenforced. A miss at the first state, caused by changed inputs or a bumped pipeline version, sends the run down the full compute path instead.',
      afterHeading: '### 5. Deploy on a schedule and confirm replay idempotency', skipBlocks: 1,
      states: [
        { label: 'Resolve key', sub: 'from inputs', tone: 'brand' },
        { label: 'Store hit', sub: 'artifact exists', tone: 'ok' },
        { label: 'Gate re-runs', sub: 'never cached', tone: 'accent' },
        { label: 'Return artifact', sub: 'no recompute', tone: 'ok' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'same inputs', tone: 'ok' },
        { from: 1, to: 2, label: 'skip warp', tone: 'brand' },
        { from: 2, to: 3, label: 'still valid', tone: 'ok' },
        { from: 0, to: 3, label: 'miss — inputs or pipeline_version changed, full recompute path', tone: 'warn', below: true },
      ],
    },
  ],

  [`${S}/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/index.md`]: [
    {
      kind: 'flow', id: 'topo-gate',
      title: 'The blocking check sits between materialization and publication, not inside either',
      desc: 'A reprojected geometry asset is materialized, then an error-severity asset check runs ST_IsValid against it, then the publish asset runs only if the check passed. Because the check is a separate node rather than an assertion inside the asset, a failure leaves the materialized intermediate in place for diagnosis while blocking publication. Two failure rails leave the graph: invalid geometry blocks the publish outright, and the optional ST_MakeValid remediation path is entered deliberately rather than automatically, because repair can change geometry type.',
      afterHeading: '### 5. Wire the publish asset behind the blocking check', skipBlocks: 1,
      nodes: [
        { title: 'Reprojected asset', sub: 'materialized', tone: 'brand' },
        { title: 'Asset check', sub: 'ST_IsValid, ERROR severity', tone: 'accent' },
        { title: 'Publish asset', sub: 'catalog write', tone: 'ok', emphasis: true },
      ],
      edges: ['materialized', 'passed'],
      drops: [{ from: 1, label: 'invalid geometry' }],
      terminal: { title: 'Publication blocked', sub: 'intermediate kept for diagnosis', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'topo-severity',
      title: 'Which geometry problems block publication and which only raise a warning',
      desc: 'Five geometry conditions against what detects them, what severity they carry, and what happens. Self-intersection and unclosed rings are validity failures at error severity and block publication. Reversed ring orientation is a validity failure that ST_MakeValid can repair deterministically. Zero-area slivers and excessive vertex density are not validity failures at all — ST_IsValid returns true — so they carry warning severity and are tracked as a trend, because a rising count usually means an upstream producer changed its export settings.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      columns: [{ label: 'Detected by', tone: 'brand' }, { label: 'Severity', tone: 'warn' }, { label: 'Outcome', tone: 'accent' }],
      rows: [
        { label: 'Self-intersection', cells: ['ST_IsValid', { text: 'ERROR', tone: 'bad' }, 'publication blocked'] },
        { label: 'Unclosed ring', cells: ['ST_IsValid', { text: 'ERROR', tone: 'bad' }, 'publication blocked'] },
        { label: 'Reversed orientation', cells: ['ST_IsValid', { text: 'ERROR', tone: 'bad' }, 'ST_MakeValid repairs'] },
        { label: 'Zero-area sliver', cells: ['ST_Area threshold', { text: 'WARN', tone: 'warn' }, 'tracked as a trend'] },
        { label: 'Vertex density', cells: ['ST_NPoints ratio', { text: 'WARN', tone: 'warn' }, 'tracked as a trend'] },
      ],
    },
  ],

  [`${S}/sla-monitoring-for-spatial-data-products/hpa-configuration-for-spatial-tile-cache-nodes/index.md`]: [
    {
      kind: 'timeline', id: 'hpa-warm',
      title: 'Why p95 latency gets worse for two minutes after the autoscaler adds a replica',
      desc: 'Five points along a scale-up. At zero seconds a traffic burst pushes p95 latency past the ceiling. At about thirty seconds the HPA observes the custom metric and adds a replica. At forty-five seconds the new pod is ready and the mesh routes it an equal share of traffic — but its cache is empty, so every one of those requests is a miss and aggregate p95 rises further. By around two minutes the working set has warmed and p95 falls below where it started. The dip in between is what makes a latency-driven HPA oscillate unless the scale-up stabilization window covers the whole warm-up.',
      afterHeading: '### 3. Add stabilization windows to stop flapping', skipBlocks: 1,
      steps: [
        { label: 't+0s · burst', sub: 'p95 breaches ceiling', tone: 'warn' },
        { label: 't+30s · HPA acts', sub: 'replica added', tone: 'brand' },
        { label: 't+45s · pod ready', sub: 'cold cache takes traffic', tone: 'bad' },
        { label: 't+75s · p95 peaks', sub: 'misses fall through', tone: 'bad' },
        { label: 't+120s · warm', sub: 'p95 below baseline', tone: 'ok' },
      ],
      axisLabel: 'A stabilization window shorter than the warm-up makes the HPA scale up again at t+75s',
    },
    {
      kind: 'matrix', id: 'hpa-signals',
      title: 'Which signal to scale each tier on, and what goes wrong when they share one',
      desc: 'Three candidate scaling signals against the two tiers. CPU is a poor signal for the cache tier, which is memory-bound, and a reasonable one for the renderer. Cache hit ratio and request rate are the right signals for the cache tier and meaningless for the renderer. Query queue depth is the right signal for the renderer and irrelevant to the cache. The final row records the failure mode of coupling them: a burst of cache misses scales the cache, which does not help because the misses are the problem, while the renderer that is actually saturated stays at its original replica count.',
      afterHeading: '### 4. Scale on p95 latency instead of throughput (optional)', skipBlocks: 1,
      columns: [{ label: 'Cache tier', tone: 'brand' }, { label: 'Renderer tier', tone: 'accent' }],
      rows: [
        { label: 'CPU utilisation', cells: [{ text: 'wrong — memory-bound', tone: 'bad' }, { text: 'usable', tone: 'ok' }] },
        { label: 'Cache hit ratio', cells: [{ text: 'right signal', tone: 'ok' }, { text: 'meaningless', tone: 'muted' }] },
        { label: 'Query queue depth', cells: [{ text: 'meaningless', tone: 'muted' }, { text: 'right signal', tone: 'ok' }] },
        { label: 'Coupled to one signal', cells: [{ text: 'scales uselessly', tone: 'bad' }, { text: 'stays saturated', tone: 'bad' }] },
      ],
    },
  ],

  [`${S}/sla-monitoring-for-spatial-data-products/prometheus-alerting-rules-for-tile-availability/index.md`]: [
    {
      kind: 'bars', id: 'avail-burn',
      title: 'How long each burn rate takes to exhaust a 30-day 99.95 percent budget',
      desc: 'Five burn rates and the time each takes to consume the full 21 minutes and 36 seconds of a 30-day 99.95 percent availability budget. A burn rate of 1 takes the whole 30 days, which is the definition of the budget. A rate of 6 exhausts it in five days. The fast-burn factor of 14.4 exhausts it in about 50 hours, which is why it pages. A rate of 30 exhausts it in a day and a rate of 100 in around seven hours. The two-window rule pages on the high rates and opens a ticket on the low ones, because a single threshold cannot separate a sustained slow leak from an active outage.',
      afterHeading: '### 2. Add the fast-burn page rule', skipBlocks: 1,
      unit: ' h', max: 800,
      series: [
        { label: 'burn 1× (the budget)', value: 720, tone: 'ok' },
        { label: 'burn 6× (ticket)', value: 120, tone: 'warn' },
        { label: 'burn 14.4× (page)', value: 50, tone: 'bad' },
        { label: 'burn 30×', value: 24, tone: 'bad' },
        { label: 'burn 100×', value: 7, tone: 'bad' },
      ],
    },
    {
      kind: 'flow', id: 'avail-windows',
      title: 'The two-window rule: a long window decides severity, a short one decides whether it is still happening',
      desc: 'Availability is recorded at two windows in parallel. The long window, one hour, establishes that the burn rate is genuinely high rather than a scrape artefact. The short window, five minutes, establishes that the condition is still current rather than a spike that has already recovered. Only when both agree does the rule page. Either window alone produces a known failure: the long window alone keeps paging for an outage that ended, and the short window alone pages on every deploy blip.',
      afterHeading: '### 3. Add the slow-burn ticket rule', skipBlocks: 1,
      nodes: [
        { title: 'Long window', sub: '1h burn rate', tone: 'brand' },
        { title: 'Short window', sub: '5m burn rate', tone: 'info' },
        { title: 'Both above threshold', sub: 'AND', tone: 'accent' },
        { title: 'Page on-call', sub: 'severity: page', tone: 'bad', emphasis: true },
      ],
      edges: ['and', 'evaluate', 'fire'],
      drops: [
        { from: 0, label: 'long only → pages after recovery' },
        { from: 1, label: 'short only → pages on every deploy' },
      ],
      terminal: { title: 'Alert nobody trusts', sub: 'silenced within a week', tone: 'warn' },
    },
  ],
});

export default spec;

// Figures for the maturity-phase pages in Geospatial Data Mesh Fundamentals.
const F = 'content/geospatial-data-mesh-fundamentals';
const Q = `${F}/spatial-data-quality-and-validation-standards`;
const P = `${F}/self-serve-platform-capabilities-for-spatial-teams`;

export default {
  [`${Q}/index.md`]: [
    {
      kind: 'flow', id: 'q-tiers', title: 'Three tiers of quality, and what each one is allowed to do to a publish',
      desc: 'Quality splits into three tiers with different powers. Validity is intrinsic and objective — a ring either closes or it does not — and blocks publication outright. Fitness is relational, measured and published without ever stopping a publish, because no threshold makes a dataset universally good. Drift is a comparison against the layer own history and raises a producer-facing alert. Two of the three drop onto rails showing the failure of misassigning them: gating on fitness blocks data most consumers would use, and treating validity as advisory ships known defects.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 2,
      nodes: [
        { title: 'Validity', sub: 'objective, intrinsic', tone: 'bad' },
        { title: 'Fitness', sub: 'relational, measured', tone: 'brand' },
        { title: 'Drift', sub: 'against own history', tone: 'accent' },
        { title: 'Published', sub: 'indicators travel with it', tone: 'ok', emphasis: true },
      ],
      edges: ['blocks', 'informs', 'alerts'],
      drops: [
        { from: 0, label: 'advisory → defects ship' },
        { from: 1, label: 'gated → good data blocked' },
      ],
      terminal: { title: 'The two misassignments', sub: 'and both are common', tone: 'warn' },
    },
    {
      kind: 'matrix', id: 'q-indicators', title: 'The indicator set, by what enforces it and what it cannot see',
      desc: 'Six indicators against their gate and their blind spot. Geometry validity rate blocks publication and says nothing about whether the geometry is in the right place. CRS conformance blocks and cannot detect a wrong datum transformation. Coordinate precision blocks and says nothing about accuracy. Positional accuracy is advisory and cannot see invalid geometry. Attribute completeness is advisory and cannot see a wrong value. Repaired-feature ratio is a drift signal with no meaning as a single measurement.',
      afterHeading: '## Specification & Contract Reference', skipBlocks: 2,
      columns: [{ label: 'Gate', tone: 'brand' }, { label: 'Blind to', tone: 'warn' }],
      rows: [
        { label: 'geometry_validity_rate', cells: [{ text: 'blocking', tone: 'bad' }, 'whether it is in the right place'] },
        { label: 'crs_conformance', cells: [{ text: 'blocking', tone: 'bad' }, 'a wrong datum transformation'] },
        { label: 'coordinate_precision', cells: [{ text: 'blocking', tone: 'bad' }, 'accuracy'] },
        { label: 'positional_accuracy_rmse', cells: [{ text: 'advisory', tone: 'ok' }, 'invalid geometry'] },
        { label: 'attribute_completeness', cells: [{ text: 'advisory', tone: 'ok' }, 'a wrong value'] },
        { label: 'repaired_feature_ratio', cells: [{ text: 'drift', tone: 'accent' }, 'anything, as one reading'] },
      ],
    },
    {
      kind: 'bars', id: 'q-methods', title: 'Accuracy measurement methods, by what they can actually claim',
      desc: 'Four measurement methods and the tightest positional claim each supports, in metres, against a 2 metre product target. Surveyed control points support a claim as tight as the control set own accuracy, around 0.05 metres. Agreement against a known-accuracy reference layer supports a claim around 1.2 metres and measures agreement rather than truth. Internal consistency across tile seams supports about 0.4 metres and detects processing error only. Declared provenance measures nothing and must be labelled as inherited.',
      afterHeading: '## What to Measure When There Is No Control Set', skipBlocks: 5,
      unit: ' m', max: 3.2, threshold: 2.0, thresholdLabel: 'product target',
      series: [
        { label: 'surveyed control points', value: 0.05, tone: 'ok', note: 'absolute accuracy' },
        { label: 'internal consistency', value: 0.4, tone: 'ok', note: 'processing error only' },
        { label: 'reference layer agreement', value: 1.2, tone: 'warn', note: 'agreement, not truth' },
        { label: 'declared provenance', value: 3.0, tone: 'bad', note: 'measures nothing' },
      ],
    },
  ],

  [`${Q}/measuring-positional-accuracy-against-control-points/index.md`]: [
    {
      kind: 'flow', id: 'acc-match', title: 'Matching decides the measurement, and a nearest-match fallback measures something weaker',
      desc: 'Control points are matched to product features by a shared reference code where one exists, which is unambiguous and reproducible. Where no reference exists the match falls back to the nearest feature within a tight tolerance. The matched pairs yield distances, from which RMSE and CE90 are computed. Two rails record what weakens the result: a match dominated by nearest-fallback measures matching error rather than positional error, and fewer than thirty pairs makes the statistic noise rather than measurement.',
      afterHeading: '### 2. Match product features to control points', skipBlocks: 2,
      nodes: [
        { title: 'Reference match', sub: 'shared code', tone: 'ok' },
        { title: 'Nearest fallback', sub: 'within tolerance', tone: 'warn' },
        { title: 'RMSE + CE90', sub: 'from the distances', tone: 'brand', emphasis: true },
      ],
      edges: ['no code', 'matched'],
      drops: [
        { from: 1, label: 'mostly fallback' },
      ],
      terminal: { title: 'Measures matching error', sub: 'not positional error', tone: 'bad' },
    },
    {
      kind: 'bars', id: 'acc-stats', title: 'Why RMSE and CE90 are both published: one distribution, two answers',
      desc: 'Five statistics from the same set of matched control errors, in metres, against a 2 metre product target. The median is 0.41 and p75 is 0.62, so most features are well inside target. CE90 is 1.8, meaning nine in ten features are within that radius — the number a consumer plans against. RMSE is 4.2, pulled far above the median by a small number of gross errors. The maximum is 31. Reporting only one of RMSE or CE90 hides either the tail or the typical case.',
      afterHeading: '### 3. Compute RMSE and CE90 from the matched errors', skipBlocks: 1,
      unit: ' m', max: 36, threshold: 2.0, thresholdLabel: 'product target',
      series: [
        { label: 'median', value: 0.41, tone: 'ok' },
        { label: 'p75', value: 0.62, tone: 'ok' },
        { label: 'CE90', value: 1.8, tone: 'ok', note: 'what consumers plan against' },
        { label: 'RMSE', value: 4.2, tone: 'warn', note: 'dominated by the tail' },
        { label: 'max', value: 31, tone: 'bad', note: 'one bad ingest batch' },
      ],
    },
    {
      kind: 'matrix', id: 'acc-signatures', title: 'Reading the error distribution: what each shape actually indicates',
      desc: 'Four distribution shapes against their likely cause and the fix. A uniform offset with low scatter indicates a datum mismatch between the control set and the product. High scatter with a near-zero mean indicates genuine measurement noise, which is what accuracy is meant to measure. A small median with a large maximum indicates a handful of gross errors from one bad batch. Errors in the hundreds of thousands indicate distance computed in degrees rather than metres.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      columns: [{ label: 'Indicates', tone: 'brand' }, { label: 'Fix', tone: 'ok' }],
      rows: [
        { label: 'uniform offset, low scatter', cells: [{ text: 'datum mismatch', tone: 'bad' }, 'compare transformations'] },
        { label: 'high scatter, mean ≈ 0', cells: ['genuine measurement noise', 'nothing — this is accuracy'] },
        { label: 'small median, huge max', cells: ['gross errors, one batch', 'locate and repair, re-measure'] },
        { label: 'values in the 100,000s', cells: [{ text: 'degrees, not metres', tone: 'bad' }, 'cast to geography'] },
      ],
    },
  ],

  [`${Q}/detecting-attribute-drift-in-published-layers/index.md`]: [
    {
      kind: 'flow', id: 'drift-pipeline', title: 'Fingerprint, compare against the trailing median, route to the producer',
      desc: 'Each publish is fingerprinted into a compact per-field summary — type, null ratio, distinct count, cardinality ratio, maximum length — which is small enough to retain indefinitely and needs none of the data itself. The fingerprint is compared against a trailing median over recent publishes rather than against the previous one. Findings are routed to the producing domain, never to a platform dashboard. Two rails record the cases the detector deliberately does not act on: fewer than five publishes means there is no baseline, and drift never blocks a publish.',
      afterHeading: '### 1. Fingerprint the attribute shape', skipBlocks: 2,
      nodes: [
        { title: 'Fingerprint', sub: 'per field, no data', tone: 'brand' },
        { title: 'Trailing median', sub: 'last 10 publishes', tone: 'info' },
        { title: 'Findings', sub: 'to the producer', tone: 'accent', emphasis: true },
      ],
      edges: ['compared', 'routed'],
      drops: [
        { from: 1, label: '< 5 publishes: no baseline' },
      ],
      terminal: { title: 'Report nothing, build the baseline', sub: 'never a day-one alert', tone: 'warn' },
    },
    {
      kind: 'bars', id: 'drift-null', title: 'A null-ratio movement that looks small and is not',
      desc: 'A required attribute null ratio across five publishes, as a percentage, against the two-percentage-point drift threshold. The ratio sits at 0.02 percent for the first three publishes, rises to 0.4 in publish four, and reaches 9.1 in publish five. Expressed as a ratio the last figure reads as a rounding detail; expressed in features it means roughly one in eleven now fails any join that depends on the field. Reporting the finding in features rather than in ratio is what makes a producer act on it.',
      afterHeading: '### 3. Compare against the trailing baseline', skipBlocks: 2,
      unit: '%', max: 12, threshold: 2, thresholdLabel: 'drift threshold',
      series: [
        { label: 'publish 1–3', value: 0.02, tone: 'ok' },
        { label: 'publish 4', value: 0.4, tone: 'ok' },
        { label: 'publish 5', value: 9.1, tone: 'bad', note: '≈4,200 features' },
      ],
    },
    {
      kind: 'matrix', id: 'drift-fields', title: 'Which fields carry a drift signal and which are noise by construction',
      desc: 'Four field kinds against their cardinality ratio, whether they carry a usable drift signal, and how to treat them. A code list has low cardinality and a strong signal: a growing distinct count means the list changed upstream. A required reference has low cardinality and a strong null-ratio signal. A free-text description has moderate cardinality and weak signal. A timestamp or running identifier has a cardinality ratio near one and no signal at all — it should be excluded, or it will report drift on every publish.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      columns: [{ label: 'Cardinality ratio', tone: 'brand' }, { label: 'Signal', tone: 'ok' }, { label: 'Treatment', tone: 'accent' }],
      rows: [
        { label: 'code list', cells: ['low', { text: 'strong', tone: 'ok' }, 'watch distinct count'] },
        { label: 'required reference', cells: ['low', { text: 'strong', tone: 'ok' }, 'watch null ratio'] },
        { label: 'free text', cells: ['moderate', { text: 'weak', tone: 'warn' }, 'watch max length only'] },
        { label: 'timestamp / running id', cells: [{ text: '≈ 1.0', tone: 'bad' }, { text: 'none', tone: 'bad' }, { text: 'exclude', tone: 'bad' }] },
      ],
    },
  ],

  [`${Q}/setting-geometry-repair-thresholds/index.md`]: [
    {
      kind: 'flow', id: 'repair-verdicts', title: 'Three verdicts per feature, decided from the measured repair delta',
      desc: 'Each invalid feature has its candidate repair measured before anything is committed: the change in area as a ratio, the Hausdorff distance bounding how far any vertex moved, and whether the geometry type would change. A repair inside both thresholds with the type preserved is accepted and applied. One that is material but plausible is quarantined for a human. One that would change geometry type is rejected outright and reported to the producer, because a polygon becoming a collection breaks every consumer that assumed the contract.',
      afterHeading: '### 3. Apply the threshold policy', skipBlocks: 2,
      nodes: [
        { title: 'Measure delta', sub: 'area · Hausdorff · type', tone: 'brand' },
        { title: 'Accept', sub: 'precision fix', tone: 'ok' },
        { title: 'Applied', sub: 'original retained', tone: 'ok', emphasis: true },
      ],
      edges: ['within thresholds', 'committed'],
      drops: [
        { from: 0, label: 'material → quarantine' },
        { from: 0, label: 'type change → reject' },
      ],
      terminal: { title: 'Producer conversation', sub: 'not a silent repair', tone: 'warn' },
    },
    {
      kind: 'bars', id: 'repair-delta', title: 'A repair-delta distribution with a clean threshold in it',
      desc: 'Area-change ratio for candidate repairs across one partition, as a percentage, with the 0.1 percent acceptance threshold drawn as a dashed line. The bulk of repairs cluster at 0.0003 and 0.004 percent — rounding artefacts that should be fixed silently. A small group sits at 0.09, still inside the threshold. Two outliers at 4.2 and 38 percent are two and four orders of magnitude away, and the gap between the clusters is where the threshold belongs. A smooth distribution with no gap indicates genuinely damaged source geometry rather than imprecise geometry.',
      afterHeading: '### 2. Compute the repair delta without committing it', skipBlocks: 2,
      unit: '%', max: 45, threshold: 0.1, thresholdLabel: 'accept below',
      series: [
        { label: '0.0003% (n=812)', value: 0.0003, tone: 'ok' },
        { label: '0.004% (n=194)', value: 0.004, tone: 'ok' },
        { label: '0.09% (n=23)', value: 0.09, tone: 'ok', note: 'inside the threshold' },
        { label: '4.2% (n=2)', value: 4.2, tone: 'warn', note: 'quarantine' },
        { label: '38% (n=1)', value: 38, tone: 'bad', note: 'a different polygon' },
      ],
    },
    {
      kind: 'matrix', id: 'repair-methods', title: 'The two ST_MakeValid methods, and why the default is the wrong one here',
      desc: 'Four properties compared between the linework and structure repair methods. Linework preserves every input vertex and will return a geometry collection from a polygon, which breaks a contract promising a polygon type. Structure prioritises returning a valid geometry of the same class, at the cost of dropping vertices where necessary. The final row is the decision: for a contract-bound product the type guarantee matters more than vertex preservation, so structure is correct even though linework is the default.',
      afterHeading: '## Configuration Reference', skipBlocks: 2,
      columns: [{ label: 'linework (default)', tone: 'warn' }, { label: 'structure', tone: 'ok' }],
      rows: [
        { label: 'Preserves every vertex', cells: [{ text: 'yes', tone: 'ok' }, { text: 'no', tone: 'warn' }] },
        { label: 'Preserves geometry type', cells: [{ text: 'no', tone: 'bad' }, { text: 'where possible', tone: 'ok' }] },
        { label: 'Can return a collection', cells: [{ text: 'yes', tone: 'bad' }, 'rarely'] },
        { label: 'Right for a contract', cells: [{ text: 'no', tone: 'bad' }, { text: 'yes', tone: 'ok' }] },
      ],
    },
  ],

  [`${P}/index.md`]: [
    {
      kind: 'stack', id: 'ssp-capabilities', title: 'The capability stack, with the three layers that have no escape hatch',
      desc: 'Five capability layers read bottom to top. Provisioning, storage and processing capabilities can all be substituted by a domain that brings its own implementation, provided the output port and contract are unchanged. Catalog registration, access control and cost attribution sit at the top and have no escape hatch, because their consequences land on the estate rather than on the domain that declines them: an unregistered product is unroutable, an unenforced policy is a hole in the perimeter, and unattributed cost is a bill somebody else pays.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 5,
      width: 440,
      layers: [
        { title: 'Catalog · access · cost', sub: 'no escape hatch', tone: 'bad', note: 'consequences land on the estate' },
        { title: 'Observability', sub: 'own exporter, same metric names', tone: 'accent', note: 'substitutable' },
        { title: 'Processing', sub: 'reproject · validate · tile', tone: 'brand', note: 'substitutable' },
        { title: 'Storage', sub: 'PostGIS or object prefix', tone: 'info', note: 'substitutable' },
        { title: 'Provisioning', sub: 'store · credentials · namespace', tone: 'ok', note: 'substitutable' },
      ],
      arrows: false,
    },
    {
      kind: 'sequence', id: 'ssp-reconcile', title: 'Declarative reconciliation: compare fingerprints, apply only the difference',
      desc: 'A domain applies a manifest. The reconciler computes the desired state for each step and its fingerprint, asks the platform what the observed fingerprint is, and applies only the steps that differ. Steps already reconciled are skipped entirely. A second application of the same manifest therefore reports zero changes, which is what makes a half-failed provisioning recoverable by re-applying rather than by reasoning about what already happened. A non-zero count on an unchanged manifest means a step is computing its fingerprint non-deterministically.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      actors: [
        { label: 'Domain', tone: 'fill' },
        { label: 'Reconciler', tone: 'brand' },
        { label: 'Platform', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'apply manifest', tone: 'brand' },
        { from: 1, to: 2, label: 'observed fingerprint per step', tone: 'accent' },
        { from: 2, to: 1, label: 'store: match · policy: differs', tone: 'info', dash: true },
        { from: 1, to: 2, label: 'apply policy only', tone: 'ok' },
        { from: 0, to: 1, label: 'apply again → 0 changes', tone: 'ok', note: 'idempotent by construction' },
      ],
    },
    {
      kind: 'bars', id: 'ssp-ttfp', title: 'Time to first published product, and what a regression is telling you',
      desc: 'Elapsed hours from a new domain cloning the template to its first published, discoverable, monitored product, against a one-day target. A working golden path lands around six hours. A path with one manual approval step lands at about 30. One with a provisioning ticket lands at 74. One requiring a platform engineer lands at 120. The number that matters is elapsed time rather than adoption, because adoption can be high simply because the path is mandatory.',
      afterHeading: '## The Golden Path, and Why It Must Stay Narrow', skipBlocks: 4,
      unit: ' h', max: 150, threshold: 24, thresholdLabel: 'one day',
      series: [
        { label: 'working golden path', value: 6, tone: 'ok' },
        { label: '+ one approval step', value: 30, tone: 'warn' },
        { label: '+ provisioning ticket', value: 74, tone: 'bad' },
        { label: '+ platform engineer', value: 120, tone: 'bad', note: 'the path is broken' },
      ],
    },
  ],

  [`${P}/building-a-golden-path-template-for-new-domains/index.md`]: [
    {
      kind: 'flow', id: 'gp-four', title: 'Four commands covering the whole lifecycle, each safe to run repeatedly',
      desc: 'The template exposes four targets and nothing else. Plan is read-only and shows what provisioning would change. Apply reconciles infrastructure toward the manifest and is idempotent. Publish runs the pipeline and publishes a partition, gated on the quality check. Verify proves the product is discoverable, routable and within its SLO. Two rails record where a run stops: an undeclared source CRS fails at plan, and a failed quality gate stops the publish with the previous version left live.',
      afterHeading: '### 3. Make the Makefile the only interface', skipBlocks: 2,
      nodes: [
        { title: 'make plan', sub: 'read-only', tone: 'muted' },
        { title: 'make apply', sub: 'idempotent', tone: 'brand' },
        { title: 'make publish', sub: 'gated', tone: 'accent' },
        { title: 'make verify', sub: 'catalog · routing · SLO', tone: 'ok', emphasis: true },
      ],
      edges: ['provision', 'materialize', 'prove'],
      drops: [
        { from: 0, label: 'source.crs undeclared' },
        { from: 2, label: 'quality gate blocked' },
      ],
      terminal: { title: 'Stops with a named reason', sub: 'previous version stays live', tone: 'warn' },
    },
    {
      kind: 'matrix', id: 'gp-defaults', title: 'Which values a domain supplies, and which the template has already decided',
      desc: 'Seven manifest values against who supplies them and what a deviation requires. Domain, product name and owner are the only three a new domain provides. Source CRS and transformation must be declared and fail closed rather than defaulting, because guessing produces valid geometry in the wrong place. Storage CRS, tile matrix set, quality gates and SLO all carry the platform opinion, and deviating from each requires a stated reason rather than a preference.',
      afterHeading: '### 2. Make the defaults opinionated and the deviations explicit', skipBlocks: 2,
      columns: [{ label: 'Supplied by', tone: 'brand' }, { label: 'Deviation requires', tone: 'accent' }],
      rows: [
        { label: 'domain · name · owner', cells: [{ text: 'the new domain', tone: 'ok' }, '—'] },
        { label: 'source.crs', cells: [{ text: 'the new domain', tone: 'warn' }, 'fails closed if absent'] },
        { label: 'source.transformation', cells: [{ text: 'the new domain', tone: 'warn' }, 'fails closed if absent'] },
        { label: 'storage.crs', cells: ['template: EPSG:4326', 'survey-grade metric work'] },
        { label: 'matrixSet', cells: ['template: WebMercatorQuad', 'consumers on another grid'] },
        { label: 'quality.blocking', cells: ['template: the floor', { text: 'never', tone: 'bad' }] },
      ],
    },
    {
      kind: 'timeline', id: 'gp-ci', title: 'What CI runs on every platform commit, so the path cannot decay unnoticed',
      desc: 'Five stages the template runs against an ephemeral environment on every commit to the platform. It plans from a clean clone, which catches a template that cannot start. It applies, then applies again and asserts zero changes, which catches non-deterministic provisioning. It publishes a clean fixture partition and then a deliberately defective one, asserting that the quality gate blocks the second. Finally it verifies discoverability and routing. A platform change that breaks the golden path breaks this build rather than a domain.',
      afterHeading: '### 4. Have the template test itself in CI', skipBlocks: 1,
      steps: [
        { label: 'plan, clean clone', sub: 'can it start', tone: 'muted' },
        { label: 'apply', sub: 'provisions', tone: 'brand' },
        { label: 'apply again', sub: 'asserts 0 changes', tone: 'info' },
        { label: 'publish fixtures', sub: 'clean, then defective', tone: 'accent' },
        { label: 'verify', sub: 'catalog · routing', tone: 'ok' },
      ],
      axisLabel: 'A platform change that breaks the path breaks this build, not a domain',
    },
  ],

  [`${P}/provisioning-spatial-infrastructure-with-terraform/index.md`]: [
    {
      kind: 'matrix', id: 'tf-spatial', title: 'The spatial-specific settings a generic module leaves wrong',
      desc: 'Five settings against the generic default, the value spatial workloads need, and the symptom of leaving the default. Random page cost defaults to a value assuming spinning disks and suppresses GiST index use on SSD-backed storage. PostGIS extensions are not installed by default, so the first spatial query fails on an otherwise healthy instance. Work memory below 128 megabytes makes spatial joins spill to disk. An unpinned PROJ grid package makes coordinates depend on when the image was built. No residency assertion means a bucket can land outside a declared region.',
      afterHeading: '### 1. Declare the domain\'s store with its extensions asserted', skipBlocks: 2,
      columns: [{ label: 'Generic default', tone: 'bad' }, { label: 'Spatial value', tone: 'ok' }, { label: 'Symptom', tone: 'warn' }],
      rows: [
        { label: 'random_page_cost', cells: ['4.0', '1.1', 'index suppressed'] },
        { label: 'PostGIS extensions', cells: [{ text: 'absent', tone: 'bad' }, 'installed', 'first query fails'] },
        { label: 'work_mem', cells: ['4MB', '128MB', 'joins spill to disk'] },
        { label: 'PROJ grid package', cells: [{ text: 'unpinned', tone: 'bad' }, 'versioned build arg', 'coordinates vary'] },
        { label: 'residency assertion', cells: [{ text: 'none', tone: 'bad' }, 'check block', 'bucket outside region'] },
      ],
    },
    {
      kind: 'flow', id: 'tf-gridcheck', title: 'The post-build check that turns a field offset into a build failure',
      desc: 'The pipeline image is built with a pinned grid package and PROJ version. A post-build step resolves each transformation pair the estate declares and asserts the required grid is available rather than merely referenced. Only an image passing every pair is published. The rail records what the check replaces: without it, a missing grid causes PROJ to fall back to a parametric transformation at run time, producing coordinates metres out with nothing in the output indicating anything happened.',
      afterHeading: '### 2. Pin the PROJ grid package into the worker image', skipBlocks: 2,
      nodes: [
        { title: 'Pinned package', sub: 'build argument', tone: 'brand' },
        { title: 'projinfo check', sub: 'every declared pair', tone: 'accent' },
        { title: 'Image published', sub: 'grids resolved', tone: 'ok', emphasis: true },
      ],
      edges: ['baked in', 'available'],
      drops: [{ from: 1, label: 'grid not found' }],
      terminal: { title: 'Build fails, not the field', sub: 'instead of a silent offset', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'tf-state', title: 'Per-domain state versus one shared workspace',
      desc: 'Four properties compared between Terraform state held per domain and a single shared workspace for the estate. Per-domain state lets domains apply concurrently, contains a broken state to one domain, and costs some duplication in the module call. Shared state serialises every apply behind one lock, lets one domain long apply stall every other, and lets one broken state block the estate. The duplication is mechanical; the blocking is organisational, which is what makes the trade one-sided.',
      afterHeading: '### 4. Plan, apply, and prove the apply is idempotent', skipBlocks: 2,
      columns: [{ label: 'Per domain', tone: 'ok' }, { label: 'Shared', tone: 'bad' }],
      rows: [
        { label: 'Concurrent applies', cells: [{ text: 'yes', tone: 'ok' }, { text: 'serialised', tone: 'bad' }] },
        { label: 'One slow apply', cells: ['affects one domain', { text: 'stalls everyone', tone: 'bad' }] },
        { label: 'Broken state', cells: ['contained', { text: 'blocks the estate', tone: 'bad' }] },
        { label: 'Cost', cells: ['duplication in the call', 'none'] },
      ],
    },
  ],

  [`${P}/publishing-a-spatial-product-from-one-manifest/index.md`]: [
    {
      kind: 'flow', id: 'pub-path', title: 'The publish path, with the catalog write deliberately last',
      desc: 'A publish resolves the partition key from the data identity, refuses to proceed on an undeclared source CRS, reprojects with the pinned transformation, runs the blocking quality gate, builds every declared port, and writes the catalog entry atomically last. Two rails record the fail-closed points: an undeclared CRS quarantines rather than guessing, and a failed quality gate leaves the previously published version live. Writing the catalog last means it only ever advertises artifacts that exist and passed their gates.',
      afterHeading: '### 1. Resolve the partition and fail closed on an undeclared CRS', skipBlocks: 2,
      nodes: [
        { title: 'Partition key', sub: 'from data identity', tone: 'muted' },
        { title: 'Reproject', sub: 'pinned pipeline', tone: 'brand' },
        { title: 'Quality gate', sub: 'blocking', tone: 'accent' },
        { title: 'Build ports', sub: 'as declared', tone: 'info' },
        { title: 'Catalog write', sub: 'atomic, last', tone: 'ok', emphasis: true },
      ],
      edges: ['resolved', 'reprojected', 'passed', 'built'],
      drops: [
        { from: 0, label: 'crs undeclared' },
        { from: 2, label: 'gate blocked' },
      ],
      terminal: { title: 'Previous version stays live', sub: 'no partial publish exists', tone: 'warn' },
    },
    {
      kind: 'matrix', id: 'pub-consumes', title: 'Which manifest field each step consumes, and what it refuses to infer',
      desc: 'Six manifest fields against the step that consumes them and the behaviour when the field is absent. Source CRS and transformation both quarantine rather than defaulting, because inference produces valid geometry in the wrong place. Storage CRS, precision bound and matrix set all fall back to platform defaults, because a wrong default there is visible rather than silent. Port types default to nothing, so an undeclared port is simply not built rather than guessed at.',
      afterHeading: '## Configuration Reference', skipBlocks: 2,
      columns: [{ label: 'Consumed by', tone: 'brand' }, { label: 'If absent', tone: 'warn' }],
      rows: [
        { label: 'source.crs', cells: ['reprojection', { text: 'quarantine', tone: 'bad' }] },
        { label: 'source.transformation', cells: ['reprojection', { text: 'quarantine', tone: 'bad' }] },
        { label: 'storage.crs', cells: ['reprojection, gate', 'defaults to EPSG:4326'] },
        { label: 'quality.precision_bound', cells: ['gate', 'defaults to 6'] },
        { label: 'ports[].type', cells: ['port builders', 'nothing is built'] },
        { label: 'ports[].matrixSet', cells: ['tile builder', 'defaults to WebMercatorQuad'] },
      ],
    },
    {
      kind: 'sequence', id: 'pub-retry', title: 'Why the partition key makes a retried publish safe',
      desc: 'A publish is submitted and its partition key is derived from the data identity — domain, product, partition, CRS and transformation — never from when it ran. The first attempt completes the artifact and writes the catalog entry. A retry after a lost response resolves to the same key, finds the partition already materialized, and completes without producing a second entry. The final exchange records the alternative: a key containing a timestamp makes every retry a new partition, and the catalog fills with duplicates differing only in when they ran.',
      afterHeading: '### 5. Register atomically — the catalog write is last', skipBlocks: 2,
      actors: [
        { label: 'Pipeline', tone: 'fill' },
        { label: 'Publish', tone: 'brand' },
        { label: 'Catalog', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'publish partition 2026-08', tone: 'brand' },
        { from: 1, to: 2, label: 'entry written atomically', tone: 'ok' },
        { from: 0, to: 1, label: 'RETRY, response lost', tone: 'warn' },
        { from: 1, to: 2, label: 'same key → same entry', tone: 'ok' },
        { from: 1, to: 2, label: 'timestamped key → duplicate entry', tone: 'bad' },
      ],
    },
  ],
};

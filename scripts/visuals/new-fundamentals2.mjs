// Figures for the maturity-phase guides added under existing fundamentals topics.
const F = 'content/geospatial-data-mesh-fundamentals';

export default {
  [`${F}/crs-governance-and-reprojection-standards/pinning-proj-transformation-pipelines-in-ci/index.md`]: [
    {
      kind: 'flow', id: 'proj-pin', title: 'Three things must be pinned together; any one alone leaves a path open',
      desc: 'A reproducible reprojection requires the transformation pipeline stated explicitly at the call site, the grid package baked into the image as a versioned build argument, and network resolution disabled so PROJ cannot fetch a missing grid at run time. All three feed the warp that produces the canonical artifact. Each drops onto a rail describing what its omission alone still permits: PROJ choosing per machine, grids differing per host, and a grid arriving over the network at run time.',
      afterHeading: '### 2. Bake the grids into the image and forbid runtime resolution', skipBlocks: 2,
      nodes: [
        { title: 'Explicit -ct', sub: 'pipeline stated', tone: 'brand' },
        { title: 'Baked grids', sub: 'versioned build arg', tone: 'info' },
        { title: 'PROJ_NETWORK=OFF', sub: 'no runtime fetch', tone: 'accent' },
        { title: 'Reproducible warp', sub: 'same result anywhere', tone: 'ok', emphasis: true },
      ],
      edges: ['+', '+', '→'],
      drops: [
        { from: 0, label: 'PROJ chooses per machine' },
        { from: 1, label: 'grids differ per host' },
        { from: 2, label: 'grid fetched at run time' },
      ],
      terminal: { title: 'Silent metre-scale drift', sub: 'valid geometry, wrong place', tone: 'bad' },
    },
    {
      kind: 'bars', id: 'proj-methods', title: 'What PROJ falls back to, and what each fallback costs in metres',
      desc: 'Four transformation outcomes for the same source-to-target pair, in metres of positional error, against a 0.2 metre survey tolerance. The pinned grid-based pipeline lands at 0.05 metres. A 7-parameter Helmert fallback, chosen when the grid is unavailable, lands at about 2. A 3-parameter fallback lands at about 6. An assumed null transformation, applied when no candidate is found and the datums are treated as equivalent, can be over 100 metres out — and every one of these outcomes produces perfectly valid geometry.',
      afterHeading: '### 1. Enumerate the candidate transformations and their accuracy', skipBlocks: 2,
      unit: ' m', max: 130, threshold: 0.2, thresholdLabel: 'survey tolerance',
      series: [
        { label: 'pinned grid pipeline', value: 0.05, tone: 'ok' },
        { label: '7-param fallback', value: 2, tone: 'warn' },
        { label: '3-param fallback', value: 6, tone: 'warn' },
        { label: 'assumed null', value: 118, tone: 'bad', note: 'no check detects it' },
      ],
    },
    {
      kind: 'matrix', id: 'proj-record', title: 'What has to be recorded for a positional claim to be defensible later',
      desc: 'Six provenance fields against whether they can be reconstructed after the fact. The source CRS as declared and the target CRS are usually recoverable from the manifest. The transformation pipeline actually applied, the grid package version and the PROJ version are all resolved at run time and cannot be reconstructed once the run is gone. Whether network resolution was enabled is likewise unrecoverable. Every one is available at pipeline runtime and costs nothing to persist.',
      afterHeading: '### 4. Record the provenance on every artifact', skipBlocks: 1,
      columns: [{ label: 'Recoverable later', tone: 'warn' }, { label: 'Cost to record', tone: 'ok' }],
      rows: [
        { label: 'declared source CRS', cells: ['from the manifest', 'none'] },
        { label: 'target CRS', cells: ['from the manifest', 'none'] },
        { label: 'transformation pipeline', cells: [{ text: 'no', tone: 'bad' }, 'one string'] },
        { label: 'grid package version', cells: [{ text: 'no', tone: 'bad' }, 'one string'] },
        { label: 'PROJ version', cells: [{ text: 'no', tone: 'bad' }, 'one string'] },
        { label: 'network resolution', cells: [{ text: 'no', tone: 'bad' }, 'one flag'] },
      ],
    },
  ],

  [`${F}/crs-governance-and-reprojection-standards/epsg-3857-vs-epsg-4326-for-tile-delivery/index.md`]: [
    {
      kind: 'matrix', id: 'crs-roles', title: 'Three CRS, three roles, and what each is wrong for',
      desc: 'Three coordinate reference systems against their coverage, their suitability for direct measurement, and the role each should hold. EPSG:4326 covers the globe, is wrong for direct distance and area because its units are degrees, and is the canonical storage CRS. EPSG:3857 covers to about 85 degrees, distorts area badly away from the equator, and is a tile delivery CRS only. A UTM zone gives true metres and covers one zone, which makes it right inside a survey domain and unusable estate-wide.',
      afterHeading: '### 1. Decide from the consumer, not from the data', skipBlocks: 2,
      columns: [{ label: 'Coverage', tone: 'brand' }, { label: 'Direct measurement', tone: 'warn' }, { label: 'Role', tone: 'ok' }],
      rows: [
        { label: 'EPSG:4326', cells: [{ text: 'global', tone: 'ok' }, { text: 'wrong — degrees', tone: 'bad' }, { text: 'canonical store', tone: 'ok' }] },
        { label: 'EPSG:3857', cells: [{ text: 'to ±85°', tone: 'warn' }, { text: 'distorted', tone: 'bad' }, 'tile delivery'] },
        { label: 'EPSG:32633', cells: [{ text: 'one zone', tone: 'bad' }, { text: 'true metres', tone: 'ok' }, 'survey domain'] },
      ],
    },
    {
      kind: 'sequence', id: 'crs-mvt', title: 'Serving Web Mercator tiles from geographic storage, without a second copy',
      desc: 'A tile request arrives for a WebMercatorQuad coordinate. The service computes the tile envelope in EPSG:3857 and transforms that envelope — not the geometry column — into EPSG:4326, so the indexed lookup remains reachable. PostGIS returns only the features intersecting it, which are then projected into 3857 and encoded as MVT. The final exchange records the mistake that defeats this: transforming the column instead of the envelope makes the GiST index unusable and turns a millisecond lookup into a table scan.',
      afterHeading: '### 2. Serve Web Mercator tiles from geographic storage', skipBlocks: 2,
      actors: [
        { label: 'Client', tone: 'fill' },
        { label: 'Tile service', tone: 'brand' },
        { label: 'PostGIS (4326)', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'GET z/x/y, WebMercatorQuad', tone: 'brand' },
        { from: 1, to: 1, label: 'envelope → EPSG:4326', tone: 'ok' },
        { from: 1, to: 2, label: 'geom && envelope — index used', tone: 'ok' },
        { from: 2, to: 1, label: 'intersecting features only', tone: 'ok' },
        { from: 1, to: 2, label: 'ST_Transform(geom,…) instead → seq scan', tone: 'bad' },
      ],
    },
    {
      kind: 'flow', id: 'crs-ports', title: 'Two matrix sets from one materialization, kept apart by the cache key',
      desc: 'A single EPSG:4326 store serves two tile ports. The WebMercatorQuad pyramid serves web clients and is undefined beyond about 85 degrees latitude. The WorldCRS84Quad pyramid serves desktop GIS and remains usable at all latitudes. Both derive from the same materialization, so the two consumers never disagree about a version. The rail records the failure that follows if the matrix set is left out of the cache key: the two pyramids share z, x and y coordinates and overwrite each other.',
      afterHeading: '### 3. Publish both matrix sets where consumers need both', skipBlocks: 2,
      nodes: [
        { title: 'EPSG:4326 store', sub: 'one materialization', tone: 'brand' },
        { title: 'WebMercatorQuad', sub: 'web clients', tone: 'info' },
        { title: 'WorldCRS84Quad', sub: 'polar-safe', tone: 'ok', emphasis: true },
      ],
      edges: ['projected', 'and'],
      drops: [{ from: 1, label: 'matrix set not in key' }],
      terminal: { title: 'Pyramids overwrite each other', sub: 'same z/x/y, different tiles', tone: 'bad' },
    },
  ],

  [`${F}/data-contracts-for-spatial-products/detecting-breaking-changes-in-spatial-contracts/index.md`]: [
    {
      kind: 'flow', id: 'bc-gate', title: 'Diff, classify, compare against the declared bump, block if understated',
      desc: 'A candidate contract is diffed structurally against the current version, the diff is classified by a fixed rule, and the required classification is compared against the bump the author declared. A declared bump equal to or above the requirement proceeds; one below it blocks the release with every contributing change named. The rail records what the gate replaces: a human reviewer, who catches what they think to look for and reliably misses the changes that look small.',
      afterHeading: '### 3. Fail the release when the declared bump disagrees', skipBlocks: 1,
      nodes: [
        { title: 'Structural diff', sub: 'clause by clause', tone: 'muted' },
        { title: 'Classify', sub: 'fixed rule', tone: 'brand' },
        { title: 'Compare declared', sub: 'against required', tone: 'accent' },
        { title: 'Release proceeds', sub: 'bump is honest', tone: 'ok', emphasis: true },
      ],
      edges: ['changes', 'required', 'consistent'],
      drops: [{ from: 2, label: 'declared below required' }],
      terminal: { title: 'Blocked, reasons listed', sub: 'not left to a reviewer', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'bc-lookalikes', title: 'Four changes that look small in a diff and break a consumer',
      desc: 'Four changes against how they appear in a pull request and what they actually do. A field renamed and re-added reads as two lines and removes a field every reader depends on. An equivalent-looking CRS swap reads as a one-word change and alters every coordinate declared axis order. A precision reduction reads as a number and changes what equality means. An extent narrowed at the edges reads as four numbers and turns working queries into empty results. All four classify as major from the diff alone.',
      afterHeading: '### 2. Classify from the diff, not from intent', skipBlocks: 1,
      columns: [{ label: 'Looks like', tone: 'warn' }, { label: 'Actually', tone: 'bad' }],
      rows: [
        { label: 'rename a field', cells: ['two lines', 'readers lose a field'] },
        { label: 'CRS 4326 → CRS84', cells: ['one word', 'axis order changes'] },
        { label: 'precision 8 → 6', cells: ['a number', 'equality changes meaning'] },
        { label: 'narrow the extent', cells: ['four numbers', 'queries return empty'] },
      ],
    },
    {
      kind: 'bars', id: 'bc-when', title: 'When a breaking change is caught, and what it costs at each point',
      desc: 'Four points at which a breaking change can be discovered, and the relative cost of each, against a one-unit baseline. Caught by the diff in CI it costs one unit — the author edits the change. Caught by a consumer contract test before promotion it costs about four. Caught in a consumer staging environment it costs around 30. Caught by a consumer in production it costs roughly 240 and is discovered by someone acting on wrong data. The gate exists to move the discovery leftward.',
      afterHeading: '### 4. Publish the diff alongside the version', skipBlocks: 1,
      unit: '×', max: 280, threshold: 1, thresholdLabel: 'baseline',
      series: [
        { label: 'diff in CI', value: 1, tone: 'ok' },
        { label: 'consumer contract test', value: 4, tone: 'ok' },
        { label: "consumer's staging", value: 30, tone: 'warn' },
        { label: 'consumer production', value: 240, tone: 'bad', note: 'found by wrong data' },
      ],
    },
  ],

  [`${F}/spatial-domain-boundary-design/splitting-an-overloaded-spatial-domain/index.md`]: [
    {
      kind: 'states', id: 'split-states', title: 'A split adds products before it removes one',
      desc: 'The original product runs alone, then in parallel with two successors published alongside it, then with consumers migrating by name from telemetry, and finally the original is retired once its caller set is empty. The return path records the shortcut that fails: repointing the original identifier at one successor breaks every consumer whose queries fell in the other half, and does so silently because their requests keep succeeding and simply return fewer features.',
      afterHeading: '### 2. Publish both successors without touching the original', skipBlocks: 2,
      states: [
        { label: 'Original alone', sub: 'all consumers', tone: 'muted' },
        { label: 'Parallel', sub: 'three products live', tone: 'brand' },
        { label: 'Migrating', sub: 'by named caller', tone: 'accent' },
        { label: 'Original retired', sub: 'caller set empty', tone: 'ok' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'successors published', tone: 'brand' },
        { from: 1, to: 2, label: 'parity proven', tone: 'accent' },
        { from: 2, to: 3, label: 'last caller moved', tone: 'ok' },
        { from: 0, to: 3, label: 'shortcut: repoint the identifier — half the queries silently return less', tone: 'bad', below: true },
      ],
    },
    {
      kind: 'matrix', id: 'split-signals', title: 'Overloaded or merely busy: the signals that distinguish them',
      desc: 'Four signals against what a busy domain looks like and what an overloaded one looks like. A busy domain has many consumers wanting the same thing faster and can state one freshness target. An overloaded domain has two consumer groups wanting incompatible things and cannot state a target without qualifying it by consumer. A busy domain SLO conversation converges; an overloaded one produces a compromise that serves neither group. The contradiction shows up in that conversation before it appears in any metric.',
      afterHeading: '### 1. Establish who the consumers actually are', skipBlocks: 1,
      columns: [{ label: 'Busy', tone: 'ok' }, { label: 'Overloaded', tone: 'bad' }],
      rows: [
        { label: 'Consumers want', cells: ['the same thing faster', 'incompatible things'] },
        { label: 'Freshness target', cells: [{ text: 'one number', tone: 'ok' }, { text: 'qualified by consumer', tone: 'bad' }] },
        { label: 'SLO conversation', cells: ['converges', 'produces a compromise'] },
        { label: 'Precision requirement', cells: ['single', 'two, an order apart'] },
      ],
    },
    {
      kind: 'flow', id: 'split-parity', title: 'The parity check that stops a feature falling between the successors',
      desc: 'Every feature in the original partition is checked against both successors. A feature appearing in exactly one is correctly assigned. A feature appearing in neither is orphaned, which is a consumer missing row waiting to happen. A feature appearing in both is duplicated, which produces two claimants and non-deterministic routing. Both failure classes drop onto a rail that blocks the migration, because the parity check is run per partition rather than on a sample precisely so neither can slip through.',
      afterHeading: '### 3. Run all three in parallel and prove equivalence', skipBlocks: 2,
      nodes: [
        { title: 'Original feature', sub: 'per partition', tone: 'muted' },
        { title: 'In exactly one', sub: 'correctly assigned', tone: 'ok', emphasis: true },
      ],
      edges: ['checked'],
      drops: [{ from: 0, label: 'in neither, or in both' }],
      terminal: { title: 'Migration blocked', sub: 'orphans and duplicates', tone: 'bad' },
      minGap: 90,
    },
  ],

  [`${F}/scoping-rules-for-spatial-products/checking-registry-wide-extent-overlap/index.md`]: [
    {
      kind: 'flow', id: 'ovl-gate', title: 'The gate that needs the whole registry, and where it sits',
      desc: 'A candidate manifest passes three per-manifest checks — structural schema, containment against the domain perimeter, and jurisdictional policy — each of which needs only the manifest and some policy data. The overlap check sits above them and needs every other registered product in the same layer, which is why it cannot be evaluated earlier and why it is the layer most often missing. Its rail leads to a rejection naming the conflicting product and its owning domain, so the submitter knows who to talk to.',
      afterHeading: '### 2. Test the candidate against every registered product in its layer', skipBlocks: 2,
      nodes: [
        { title: 'Schema', sub: 'manifest alone', tone: 'muted' },
        { title: 'Containment', sub: '+ the domain', tone: 'brand' },
        { title: 'Jurisdiction', sub: '+ policy data', tone: 'info' },
        { title: 'Registry overlap', sub: '+ every product', tone: 'accent' },
        { title: 'Registered', sub: 'routing deterministic', tone: 'ok', emphasis: true },
      ],
      edges: ['valid', 'contained', 'lawful', 'unique'],
      drops: [{ from: 3, label: 'conflicting product named' }],
      terminal: { title: 'Rejected, not warned', sub: 'an advisory check is not a gate', tone: 'bad' },
    },
    {
      kind: 'bars', id: 'ovl-tolerance', title: 'Distinguishing a shared boundary from a real double claim',
      desc: 'Four intersection cases expressed as a fraction of the candidate area, on a scale where the touch tolerance sits at ten to the minus nine. Two adjacent extents sharing an edge produce an intersection around ten to the minus fifteen, purely floating-point noise. A one-metre coordinate rounding overlap sits near ten to the minus eleven. A genuine city-block overlap is around 0.004 of the candidate, and a whole-region double claim is 0.62. The gap between the noise cases and the real ones spans several orders of magnitude, which is what makes the tolerance easy to set.',
      afterHeading: '### 3. Reject with the conflict named, and a tolerance for touching edges', skipBlocks: 2,
      unit: '', max: 0.8, threshold: 0.000000001, thresholdLabel: 'touch tolerance',
      series: [
        { label: 'shared edge', value: 0.000000000000001, tone: 'ok', note: 'floating-point noise' },
        { label: '1 m rounding', value: 0.00000000001, tone: 'ok' },
        { label: 'city block overlap', value: 0.004, tone: 'bad', note: 'a real double claim' },
        { label: 'region double claim', value: 0.62, tone: 'bad' },
      ],
    },
    {
      kind: 'matrix', id: 'ovl-scope', title: 'What counts as a conflict, and what legitimately co-locates',
      desc: 'Four pairings against whether they conflict and why. Two parcels products covering one city conflict, because both claim to be the authoritative source for the same thing in the same place. A parcels product and a flood-extents product covering the same city do not, because they answer different questions and the routing plane resolves by layer as well as extent. Two versions of one product do not conflict, because version resolution precedes ownership resolution. Two adjacent parcels products sharing a boundary do not.',
      afterHeading: '### 1. Index the registry\'s declared extents', skipBlocks: 2,
      columns: [{ label: 'Conflicts', tone: 'bad' }, { label: 'Because', tone: 'brand' }],
      rows: [
        { label: 'two parcels products, one city', cells: [{ text: 'yes', tone: 'bad' }, 'both claim authority'] },
        { label: 'parcels + flood extents', cells: [{ text: 'no', tone: 'ok' }, 'different layers'] },
        { label: 'two versions of one product', cells: [{ text: 'no', tone: 'ok' }, 'version resolves first'] },
        { label: 'adjacent parcels products', cells: [{ text: 'no', tone: 'ok' }, 'zero-area intersection'] },
      ],
    },
  ],

  [`${F}/spatial-product-lifecycle-management/deprecating-a-spatial-data-product-safely/index.md`]: [
    {
      kind: 'timeline', id: 'dep-stages', title: 'Graduated enforcement spreads the risk across the window',
      desc: 'Five stages across a derived deprecation window. From day zero every response carries a deprecation header, a sunset date and a link to the named successor, so a consumer reading its own logs finds out unprompted. At about thirty percent of the window, per-caller volume is reviewed against the deadline and the window extended if the slowest consumer cannot make it. From about sixty percent the old version is deliberately and visibly throttled, which is impossible to ignore and breaks nothing. Only after the window does it return an error, and only with an empty caller set.',
      afterHeading: '### 3. Enforce in graduated stages', skipBlocks: 2,
      steps: [
        { label: 'day 0 · headers', sub: 'Deprecation · Sunset · Link', tone: 'brand' },
        { label: '30% · review', sub: 'callers vs deadline', tone: 'info' },
        { label: '60% · throttle', sub: '2s delay, no failures', tone: 'warn' },
        { label: 'window ends', sub: 'errors begin', tone: 'bad' },
        { label: 'retire', sub: 'guard: callers = 0', tone: 'ok' },
      ],
      axisLabel: 'The window is two release cycles of the slowest affected consumer, and it is published',
    },
    {
      kind: 'bars', id: 'dep-window', title: 'Deriving the window from consumer cadence rather than from a template',
      desc: 'Four candidate sunset windows in days, against the 180 days that two release cycles of the slowest affected consumer actually requires. A 30-day window is unmeetable for a consumer shipping quarterly under change control. The 90-day template default is still short. The derived 180-day window is meetable and therefore holdable. A 365-day window is achievable and leaves the producer maintaining two versions far longer than necessary. The derived figure is usually longer than the template and, unlike it, is met.',
      afterHeading: '### 2. Derive the window from the slowest affected consumer', skipBlocks: 1,
      unit: ' d', max: 420, threshold: 180, thresholdLabel: '2 cycles of the slowest',
      series: [
        { label: '30 (arbitrary)', value: 30, tone: 'bad', note: 'unmeetable' },
        { label: '90 (template default)', value: 90, tone: 'warn', note: 'still short' },
        { label: '180 (derived)', value: 180, tone: 'ok', note: 'meetable, holdable' },
        { label: '365', value: 365, tone: 'warn', note: 'two versions maintained' },
      ],
    },
    {
      kind: 'matrix', id: 'dep-weak', title: 'The weak form of each deprecation element, and the form that works',
      desc: 'Six elements of a deprecation compared between the form that overruns and the form that lands. Consumers identified by announcement become consumers identified by a query over caller identity. A fixed window becomes one derived from the slowest consumer cadence. A migration target of use the new version becomes a named successor with a published diff. No progress signal becomes per-consumer volume against the deadline. A hard cutover becomes escalating enforcement. A date-based retirement becomes a guard on an empty caller set.',
      afterHeading: '## Configuration Reference', skipBlocks: 2,
      columns: [{ label: 'Overruns', tone: 'bad' }, { label: 'Lands', tone: 'ok' }],
      rows: [
        { label: 'Consumers', cells: ['an announcement', 'a telemetry query'] },
        { label: 'Window', cells: ['fixed 90 days', 'derived from cadence'] },
        { label: 'Target', cells: [{ text: '"use v2"', tone: 'bad' }, 'named successor + diff'] },
        { label: 'Progress', cells: [{ text: 'nothing', tone: 'bad' }, 'volume vs deadline'] },
        { label: 'Enforcement', cells: ['hard cutover', 'header → throttle → error'] },
        { label: 'Retirement', cells: ['a date', { text: 'an empty caller set', tone: 'ok' }] },
      ],
    },
  ],

  [`${F}/product-thinking-for-gis-datasets/writing-a-spatial-data-product-charter/index.md`]: [
    {
      kind: 'stack', id: 'charter-clauses', title: 'Seven clauses, and what each one settles',
      desc: 'Seven charter clauses read bottom to top with the argument each one settles. Status governs how tightly the SLO is enforced. Review cadence keeps the charter true. Boundaries settle which product is authoritative for a question. Promises become enforced SLOs and published measurements. Exclusions prevent the misuse that generates most support load. Consumers make the product a product rather than a dataset. Purpose answers, in one sentence, whether a consumer should be using it at all.',
      afterHeading: '### 1. Write the charter itself', skipBlocks: 2,
      width: 420,
      layers: [
        { title: 'status', sub: 'lifecycle state', tone: 'muted', note: 'how tightly the SLO binds' },
        { title: 'review', sub: 'every 180 days', tone: 'info', note: 'keeps it true' },
        { title: 'boundaries', sub: 'authoritative for · defers to', tone: 'accent', note: 'who owns the question' },
        { title: 'promises', sub: 'CRS · accuracy · cadence · SLO', tone: 'brand', note: 'become enforced targets' },
        { title: 'not_for', sub: 'named exclusions', tone: 'warn', note: 'prevents most misuse' },
        { title: 'consumers', sub: 'named, with needs', tone: 'ok', note: 'a dataset without them' },
        { title: 'purpose', sub: 'one sentence', tone: 'ok', note: 'should I use this at all' },
      ],
      arrows: false,
    },
    {
      kind: 'matrix', id: 'charter-enforcement', title: 'Which promises are enforced, and which rely on a conversation',
      desc: 'Six promise clauses against what enforces each and where. CRS is enforced by the blocking quality gate on the publish path. Resolution is measured against a control set and published rather than gated. Cadence, availability and latency all become Prometheus alerts. Retention becomes an object-store lifecycle rule. Exclusions have no automated enforcement at all and rely on the review conversation, which is precisely why they belong in a document a human reads.',
      afterHeading: '### 2. Turn each promise into something enforced', skipBlocks: 2,
      columns: [{ label: 'Enforced by', tone: 'brand' }, { label: 'Where', tone: 'info' }],
      rows: [
        { label: 'crs', cells: ['blocking quality gate', 'publish path'] },
        { label: 'resolution', cells: ['control-set measurement', 'publish, advisory'] },
        { label: 'cadence', cells: ['freshness alert', 'Prometheus'] },
        { label: 'availability · latency', cells: ['burn-rate rules', 'Prometheus'] },
        { label: 'retention', cells: ['lifecycle policy', 'object store'] },
        { label: 'not_for', cells: [{ text: 'nothing automated', tone: 'warn' }, 'the review'] },
      ],
    },
    {
      kind: 'bars', id: 'charter-slo', title: 'Reading the review: an SLO that constrains nothing was set too loosely',
      desc: 'Error budget consumed over 180 days for four products, as a percentage, against the 40 percent that indicates a target set at roughly the right level. A product consuming 2 percent has an SLO that has never constrained anything and was set below what it already delivered. One at 38 percent is well calibrated. One at 71 is tight but workable. One at 104 has been breaching, which means the target is beyond what the architecture can deliver. Both extremes are findings; only the middle needs no action.',
      afterHeading: '### 3. Review it against reality on a schedule', skipBlocks: 2,
      unit: '%', max: 120, threshold: 40, thresholdLabel: 'well calibrated',
      series: [
        { label: 'product A', value: 2, tone: 'warn', note: 'constrains nothing' },
        { label: 'product B', value: 38, tone: 'ok' },
        { label: 'product C', value: 71, tone: 'ok', note: 'tight but workable' },
        { label: 'product D', value: 104, tone: 'bad', note: 'beyond the architecture' },
      ],
    },
  ],

  [`${F}/metadata-cataloging-for-rastervector/stac-vs-iso-19115-for-mesh-catalogs/index.md`]: [
    {
      kind: 'matrix', id: 'std-split', title: 'What each standard models as first-class, and what it has no place for',
      desc: 'Six concerns against how each standard handles them. STAC models asset links with roles and media types as first-class and has no model for custodianship or legal constraints. ISO 19115 models lineage, responsible party and constraints as first-class and handles asset links weakly. Spatial and temporal extent are first-class in both. The pattern is that STAC answers where the data is and how to fetch it, while ISO answers who is responsible for it and what may be done with it.',
      afterHeading: '### 1. Understand what each standard is actually for', skipBlocks: 2,
      columns: [{ label: 'STAC', tone: 'brand' }, { label: 'ISO 19115', tone: 'accent' }],
      rows: [
        { label: 'Asset links', cells: [{ text: 'first-class', tone: 'ok' }, { text: 'weak', tone: 'warn' }] },
        { label: 'Spatial extent', cells: [{ text: 'first-class', tone: 'ok' }, { text: 'first-class', tone: 'ok' }] },
        { label: 'Lineage detail', cells: [{ text: 'via extension', tone: 'warn' }, { text: 'first-class', tone: 'ok' }] },
        { label: 'Responsible party', cells: [{ text: 'not modelled', tone: 'bad' }, { text: 'required', tone: 'ok' }] },
        { label: 'Legal constraints', cells: [{ text: 'not modelled', tone: 'bad' }, { text: 'first-class', tone: 'ok' }] },
        { label: 'Programmatic search', cells: [{ text: 'STAC API', tone: 'ok' }, 'CSW'] },
      ],
    },
    {
      kind: 'flow', id: 'std-generate', title: 'One manifest, two representations, and the divergence that generation prevents',
      desc: 'The product manifest is the single source of truth. A generator emits the STAC item, which is the served record because services query it, and generates the ISO record on demand for institutional reporting. Both derive from the same fields, so they cannot disagree about extent, CRS or resolution. The rail records the alternative: two independently authored records, which diverge within two releases and leave nobody able to say which is correct.',
      afterHeading: '### 3. Publish one and derive the other', skipBlocks: 2,
      nodes: [
        { title: 'Product manifest', sub: 'source of truth', tone: 'brand' },
        { title: 'STAC item', sub: 'served, machine-facing', tone: 'ok' },
        { title: 'ISO record', sub: 'on demand', tone: 'accent', emphasis: true },
      ],
      edges: ['generated', 'generated'],
      drops: [{ from: 0, label: 'authored independently' }],
      terminal: { title: 'Two records that disagree', sub: 'within two releases', tone: 'bad' },
    },
    {
      kind: 'sequence', id: 'std-discovery', title: 'Fitness-aware discovery in one query, because quality is mirrored into the record',
      desc: 'A consumer issues one STAC API search combining a bounding box, a time interval and a maximum positional accuracy. The catalog matches the spatial and temporal filters and applies the accuracy property, returning only products fit for the consumer purpose. The final exchange records the alternative when quality lives in a separate endpoint: the consumer retrieves candidates, fetches quality for each, and filters client-side — several round trips for what should be one query.',
      afterHeading: '### 4. Wire discovery to the standard consumers actually use', skipBlocks: 1,
      actors: [
        { label: 'Consumer', tone: 'fill' },
        { label: 'STAC API', tone: 'brand' },
        { label: 'Quality endpoint', tone: 'muted' },
      ],
      messages: [
        { from: 0, to: 1, label: 'bbox + datetime + rmse < 2.0', tone: 'brand' },
        { from: 1, to: 0, label: 'fit products only', tone: 'ok' },
        { from: 0, to: 1, label: 'without mirroring: candidates', tone: 'warn' },
        { from: 0, to: 2, label: 'fetch quality per candidate', tone: 'bad', note: 'N round trips' },
      ],
    },
  ],

  [`${F}/data-mesh-vs-traditional-gis-architecture/hybrid-topologies-for-authoritative-registers/index.md`]: [
    {
      kind: 'stack', id: 'hyb-split', title: 'Where the register ends and the mesh product begins',
      desc: 'Four layers read bottom to top. The register internal store and its statutory write path are untouched by the mesh. A published view projects only the contract columns, which is what lets the register evolve internally without breaking consumers. The mesh read port exposes that view as an ordinary product with a contract and an SLO. Routing and policy treat it exactly like any other product. The annotations record what each layer must not do, with the write path the one that carries the statutory obligation.',
      afterHeading: '### 1. Draw the line between the register and the product', skipBlocks: 2,
      width: 430,
      layers: [
        { title: 'Routing & policy', sub: 'ordinary path, no special case', tone: 'ok', note: 'an exception here spreads' },
        { title: 'Mesh read port', sub: 'contract + SLO', tone: 'brand', note: 'read-only, always' },
        { title: 'Published view', sub: 'contract columns only', tone: 'accent', note: 'no internal columns' },
        { title: 'Register store', sub: 'custodian write path', tone: 'bad', note: 'the mesh never writes' },
      ],
      arrows: false,
    },
    {
      kind: 'matrix', id: 'hyb-obligations', title: 'Which obligations stay with the custodian and which the mesh can carry',
      desc: 'Five obligations against who holds each in a hybrid. Write authority and single-copy custody stay entirely with the register custodian. The audit trail can be carried by the mesh access telemetry, which records caller, extent and version in one place rather than two systems that will disagree. Access control moves to the mesh policy layer. Availability becomes a published SLO the custodian commits to. The pattern is that custody stays and the interface moves.',
      afterHeading: '### 4. Preserve the register\'s audit obligation through the mesh', skipBlocks: 2,
      columns: [{ label: 'Held by', tone: 'brand' }, { label: 'Note', tone: 'info' }],
      rows: [
        { label: 'Write authority', cells: [{ text: 'custodian', tone: 'bad' }, 'statutory, unchanged'] },
        { label: 'Single-copy custody', cells: [{ text: 'custodian', tone: 'bad' }, 'no domain may copy it'] },
        { label: 'Audit trail', cells: [{ text: 'mesh telemetry', tone: 'ok' }, 'one record, not two'] },
        { label: 'Access control', cells: [{ text: 'mesh policy', tone: 'ok' }, 'per identity and extent'] },
        { label: 'Availability SLO', cells: ['custodian, published', 'consumers can design around it'] },
      ],
    },
    {
      kind: 'flow', id: 'hyb-request', title: 'A request to the register takes the ordinary routing path',
      desc: 'A consumer request for register data passes the same gates as any other product: identity, contract, residency, domain resolution, and quota. It reaches the published read-only view rather than the register internal store. Nothing in the path special-cases the register, which is the point — an exception in routing survives every refactor and is forgotten by whoever inherits it. The rail records what a bespoke integration bypasses: every one of those gates, and the audit record they produce.',
      afterHeading: '### 3. Route to it exactly like any other domain product', skipBlocks: 2,
      nodes: [
        { title: 'Ordinary gates', sub: 'identity · contract · quota', tone: 'brand' },
        { title: 'Published view', sub: 'contract columns', tone: 'accent' },
        { title: 'Register store', sub: 'read-only, custodian-owned', tone: 'ok', emphasis: true },
      ],
      edges: ['admitted', 'projected'],
      drops: [{ from: 0, label: 'bespoke integration' }],
      terminal: { title: 'Bypasses every gate', sub: 'and the audit record too', tone: 'bad' },
    },
  ],
};

// Figure specs for the Geospatial Data Mesh Fundamentals section.
// Applied with: node scripts/apply-visuals.mjs scripts/visuals/fundamentals.mjs
const S = 'content/geospatial-data-mesh-fundamentals';

const spec = {
  [`${S}/index.md`]: [
    {
      kind: 'stack',
      id: 'fun-principles',
      title: 'The four mesh principles as a build order, each layer resting on the one below it',
      desc: 'Four stacked layers read bottom to top as the order an architecture team implements them. Domain-oriented ownership sits at the base: capability-aligned bounded contexts, each owning its own store. Data as a product sits on top of it, adding declared CRS, extent, resolution and SLA to every dataset. Self-serve spatial platform follows, supplying the shared reprojection, tiling and publishing machinery that domains would otherwise each rebuild. Federated computational governance sits at the top, enforcing contracts as code across every domain. The annotations on the right name what fails when a layer is skipped: shared-store contention, unverifiable migrations, per-domain rebuilds, and drift nobody detects.',
      afterHeading: null,
      skipBlocks: 3,
      width: 460,
      layers: [
        { title: 'Federated computational governance', sub: 'policy as code, enforced at request time', tone: 'accent', note: 'skip it → silent drift' },
        { title: 'Self-serve spatial platform', sub: 'reprojection, tiling, publishing, catalog', tone: 'info', note: 'skip it → every domain rebuilds' },
        { title: 'Data as a product', sub: 'declared CRS, extent, resolution, SLA', tone: 'brand', note: 'skip it → migrations unverifiable' },
        { title: 'Domain-oriented ownership', sub: 'capability-aligned contexts, own store', tone: 'ok', note: 'skip it → shared-store contention' },
      ],
      arrows: false,
    },
    {
      kind: 'timeline',
      id: 'fun-migration',
      title: 'The migration order that keeps a transition moving, and where teams usually stall',
      desc: 'Five ordered stages along an axis. First, name capability-aligned boundaries on paper without implementing them. Second, take one domain end to end — contract, own store, output port, catalog entry — with a real consumer. Third, extract the self-serve platform from what that first domain had to build by hand, so shared capability is derived rather than guessed. Fourth, add federated governance once there are concrete contracts to write policy against. Fifth, decommission the legacy estate, gated on the last consumer migrating rather than on a date. The axis note records that teams which begin at stage three, building the platform first, are the ones that stall.',
      afterHeading: '## A Migration Sequence That Does Not Stall',
      skipBlocks: 2,
      steps: [
        { label: '1 · Name boundaries', sub: 'on paper, capability-aligned', tone: 'muted' },
        { label: '2 · One domain end to end', sub: 'contract → store → port', tone: 'brand' },
        { label: '3 · Extract the platform', sub: 'from what domain 1 hand-built', tone: 'info' },
        { label: '4 · Federated governance', sub: 'policy against real contracts', tone: 'accent' },
        { label: '5 · Decommission legacy', sub: 'gated on the last consumer', tone: 'ok' },
      ],
      axisLabel: 'Transitions that start at stage 3 — platform first — are the ones that stall',
    },
  ],
};

// ---------------------------------------------------------------- topic pages
Object.assign(spec, {
  [`${S}/crs-governance-and-reprojection-standards/index.md`]: [
    {
      kind: 'bars', id: 'crsg-datum-error',
      title: 'Positional error introduced by each datum transformation method',
      desc: 'Five transformation methods and the typical positional error each introduces, measured against a 0.2 metre survey-grade tolerance drawn as a dashed line. Assuming a null transformation when the datums actually differ can be over 100 metres wrong. A 3-parameter Helmert lands around 6 metres, a 7-parameter Helmert around 2. Only grid-based methods — NTv2 shift files — come inside the survey tolerance at about 0.05 metres. The bars make the governance point directly: the transformation, not the target CRS, decides whether a coordinate is defensible.',
      afterHeading: '## Datum Shifts and the Metre Nobody Sees', skipBlocks: 3,
      unit: ' m', max: 130, threshold: 0.2, thresholdLabel: 'survey tolerance',
      series: [
        { label: 'assumed null (wrong)', value: 118, tone: 'bad', note: 'invisible to every check' },
        { label: '3-parameter Helmert', value: 6, tone: 'warn' },
        { label: '7-parameter Helmert', value: 2, tone: 'warn' },
        { label: 'grid-based (NTv2)', value: 0.05, tone: 'ok', note: 'the only survey-grade option' },
        { label: 'projection only, same datum', value: 0.001, tone: 'ok', note: 'closed-form, lossless' },
      ],
    },
    {
      kind: 'flow', id: 'crsg-pipeline',
      title: 'What has to be pinned for a reprojection to be reproducible on another machine',
      desc: 'A reprojection is reproducible only when four things are fixed: the source CRS as declared by the producer, the transformation pipeline chosen explicitly rather than by the library, the grid package shipped as a versioned image dependency, and the PROJ version itself. All four flow into the warp, which produces the EPSG:4326 artifact. Each of the first three drops onto a rail leading to the same outcome — coordinates that differ silently between workers — because PROJ selects a best-available transformation from whatever grids happen to be installed on the host.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      nodes: [
        { title: 'Declared source CRS', sub: 'from the producer', tone: 'brand' },
        { title: 'Pinned pipeline', sub: 'explicit, not chosen', tone: 'accent' },
        { title: 'Grid package', sub: 'versioned in the image', tone: 'info' },
        { title: 'EPSG:4326 artifact', sub: 'reproducible', tone: 'ok', emphasis: true },
      ],
      edges: ['+', '+', 'warp'],
      drops: [
        { from: 0, label: 'assumed → systematic offset' },
        { from: 1, label: 'auto-selected → host-dependent' },
        { from: 2, label: 'host-installed → not reproducible' },
      ],
      terminal: { title: 'Silent metre-scale drift', sub: 'valid geometry, wrong place', tone: 'bad' },
    },
  ],

  [`${S}/data-contracts-for-spatial-products/index.md`]: [
    {
      kind: 'matrix', id: 'dc-clauses',
      title: 'Which clauses belong in a contract, and which couple a consumer to an implementation',
      desc: 'Six candidate clauses judged on whether a consumer can verify them from the output port alone and whether committing to them constrains the producer unnecessarily. Native CRS, geometry type, attribute schema and declared extent are all observable from the port and belong in the contract. Storage format and index strategy are not observable and must not be committed to, because promising them turns an internal improvement into a breaking change. The final row names the category that causes most trouble: undeclared behaviour like feature ordering, which consumers depend on and no one wrote down.',
      afterHeading: '## What Belongs in the Contract, and What Must Not', skipBlocks: 3,
      columns: [{ label: 'Consumer can verify', tone: 'brand' }, { label: 'Verdict', tone: 'accent' }],
      rows: [
        { label: 'Native CRS', cells: [{ text: 'yes', tone: 'ok' }, { text: 'in the contract', tone: 'ok' }] },
        { label: 'Attribute schema', cells: [{ text: 'yes', tone: 'ok' }, { text: 'in the contract', tone: 'ok' }] },
        { label: 'Declared extent', cells: [{ text: 'yes', tone: 'ok' }, { text: 'in the contract', tone: 'ok' }] },
        { label: 'Storage format', cells: [{ text: 'no', tone: 'bad' }, { text: 'keep it internal', tone: 'bad' }] },
        { label: 'Index strategy', cells: [{ text: 'no', tone: 'bad' }, { text: 'keep it internal', tone: 'bad' }] },
        { label: 'Feature ordering', cells: [{ text: 'observed', tone: 'warn' }, { text: 'declare unspecified', tone: 'warn' }] },
      ],
    },
    {
      kind: 'states', id: 'dc-negotiation',
      title: 'How a contract change reaches consumers without a coordinated release',
      desc: 'A proposed contract change moves through four states. It is drafted from a structural diff against the current version, classified as major, minor or patch by a consumer-driven compatibility rule, published immutably alongside the current version, and finally becomes current once consumer-driven contract tests pass. Two return paths exist: a classification the diff cannot justify sends the proposal back to draft, and a failing consumer test sends a published candidate back rather than promoting it — so a breaking change is caught by a consumer test rather than by a consumer.',
      afterHeading: '## Specification & Contract Reference', skipBlocks: 2,
      states: [
        { label: 'Drafted', sub: 'structural diff', tone: 'fill' },
        { label: 'Classified', sub: 'MAJOR / MINOR / PATCH', tone: 'brand' },
        { label: 'Published', sub: 'immutable, parallel', tone: 'accent' },
        { label: 'Current', sub: 'consumers migrated', tone: 'ok' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'diff computed', tone: 'brand' },
        { from: 1, to: 2, label: 'stamped', tone: 'accent' },
        { from: 2, to: 3, label: 'consumer tests pass', tone: 'ok' },
        { from: 1, to: 0, label: 'classification unsupported by the diff', tone: 'warn', below: true },
        { from: 2, to: 0, label: 'consumer contract test fails — caught by a test, not a consumer', tone: 'bad', below: true },
      ],
    },
  ],

  [`${S}/data-mesh-vs-traditional-gis-architecture/index.md`]: [
    {
      kind: 'quadrant', id: 'dmv-fit',
      title: 'Which estates the two architectures actually fit, by team count and query shape',
      desc: 'A two-axis map. The horizontal axis runs from one team changing the model to many teams on different cadences; the vertical axis from queries that join across everything to queries contained within a capability. A single-team estate with estate-wide joins sits bottom left and belongs on a central geodatabase. A many-team estate with contained queries sits top right and is the case a mesh was designed for. The two off-diagonal quadrants are the hard ones: a hybrid, where an authoritative register stays central and is exposed to the mesh as one domain product, and a consolidated analytical store fed by the mesh rather than distributed across it.',
      afterHeading: '## Where Centralization Is Still the Right Answer', skipBlocks: 4,
      size: 320,
      xAxis: { low: 'one team', high: 'many teams', label: 'teams changing the model' },
      yAxis: { low: 'joins everything', high: 'contained in a capability', label: 'dominant query' },
      items: [
        { label: 'Central geodatabase', x: 0.22, y: 0.18, tone: 'info' },
        { label: 'Analytical store fed by mesh', x: 0.78, y: 0.16, tone: 'warn' },
        { label: 'Hybrid: central register', x: 0.2, y: 0.8, tone: 'accent' },
        { label: 'Federated mesh', x: 0.78, y: 0.84, tone: 'ok' },
      ],
    },
  ],

  [`${S}/metadata-cataloging-for-rastervector/index.md`]: [
    {
      kind: 'bars', id: 'mc-extent-error',
      title: 'How far each way of computing an extent over-claims, and what that costs',
      desc: 'Five methods of deriving a catalog extent and the over-claim each produces in kilometres. Computing from the declared coverage polygon over-claims nothing and is the intended source. A convex hull of the features over-claims about 8 kilometres on a concave region. Rounding an envelope to whole degrees over-claims up to 111 kilometres, enough to route a neighbouring domain traffic. Repeatedly reprojecting the previous entry box adds about 2 kilometres per republish, which compounds monotonically. The consequence of every over-claim is the same: a request routes to a domain that answers with an empty result, which a consumer reads as an absence of data.',
      afterHeading: '## Extent Precision and the Cost of an Approximate Bounding Box', skipBlocks: 3,
      unit: ' km', max: 130,
      series: [
        { label: 'declared coverage polygon', value: 0, tone: 'ok', note: 'the contract itself' },
        { label: 'convex hull of features', value: 8, tone: 'warn', note: 'over-claims concavities' },
        { label: 'reprojected box, per republish', value: 2, tone: 'warn', note: 'compounds every cycle' },
        { label: 'envelope rounded to 1°', value: 111, tone: 'bad', note: 'claims a neighbour' },
        { label: 'current data only', value: 0, tone: 'warn', note: 'under-claims instead' },
      ],
    },
    {
      kind: 'flow', id: 'mc-gate',
      title: 'The catalog gate: an entry is a byproduct of a validated run, never an independent write',
      desc: 'A publish request enters the catalog gate and passes four checks in order: the manifest validates against the schema, the extent is recomputed from source coverage geometry rather than accepted as submitted, the extent is tested for overlap against every other registered product, and the artifact is confirmed to exist at the advertised location. Only then is the entry written. Three of the checks drop onto a rail ending in rejection, which is what prevents the failure the gate exists for — a catalog advertising a product no run ever materialized.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      nodes: [
        { title: 'Schema valid', sub: 'manifest structure', tone: 'brand' },
        { title: 'Extent recomputed', sub: 'from source geometry', tone: 'info' },
        { title: 'No overlap', sub: 'checked registry-wide', tone: 'accent' },
        { title: 'Artifact exists', sub: 'at advertised URL', tone: 'warn' },
        { title: 'Catalog entry', sub: 'written', tone: 'ok', emphasis: true },
      ],
      edges: ['valid', 'recomputed', 'unique', 'confirmed'],
      drops: [
        { from: 0, label: 'malformed' },
        { from: 2, label: 'claims a neighbour' },
        { from: 3, label: 'advertises nothing' },
      ],
      terminal: { title: 'Publish rejected', sub: 'no entry written', tone: 'bad' },
    },
  ],

  [`${S}/product-thinking-for-gis-datasets/index.md`]: [
    {
      kind: 'matrix', id: 'pt-ports',
      title: 'Which output port each consumer class needs, and what the wrong one costs them',
      desc: 'Five consumer classes against their access shape, the right output port, and the cost of the wrong one. An interactive map client makes many small viewport-bounded reads and needs cached tiles; handed a GeoParquet snapshot it cannot page through, it fails. An analytical notebook makes few large column-selective reads and needs GeoParquet; handed a tile endpoint it scrapes tile by tile. An operational service needs filtered feature queries. A downstream pipeline needs partition reads plus a change feed. A regulator needs an immutable versioned artifact, which is the port most often omitted and the one whose absence costs most after something goes wrong.',
      afterHeading: '## Knowing the Consumer, and Shaping the Output Port Around Them', skipBlocks: 3,
      columns: [{ label: 'Access shape', tone: 'brand' }, { label: 'Right port', tone: 'ok' }, { label: 'Wrong port costs', tone: 'bad' }],
      rows: [
        { label: 'Map client', cells: ['many small, viewport', 'cached tiles', 'cannot page a snapshot'] },
        { label: 'Analytical notebook', cells: ['few large, columnar', 'GeoParquet', 'scrapes tile by tile'] },
        { label: 'Operational service', cells: ['point queries', 'OGC API – Features', 'nightly bulk export'] },
        { label: 'Downstream pipeline', cells: ['full partitions', 'snapshot + change feed', 'walks a paginated API'] },
        { label: 'Regulator', cells: ['point-in-time', 'immutable version', { text: 'no answer at all', tone: 'bad' }] },
      ],
    },
  ],

  [`${S}/scoping-rules-for-spatial-products/index.md`]: [
    {
      kind: 'states', id: 'sr-scope-change',
      title: 'The four scope changes, and which of them can be made without a consumer migration',
      desc: 'A published product can undergo four scope changes. Widening its extent and increasing its resolution are additive and reach consumers without migration, provided a registry-wide overlap check passes first. Splitting the product and narrowing or retiring its extent both require named consumer migration and a deprecation window. The return path shows the failure that follows a skipped overlap check: two domains claiming one region, which makes routing depend on evaluation order rather than on ownership.',
      afterHeading: '## When Scope Must Change: Widening, Splitting and Retiring', skipBlocks: 4,
      states: [
        { label: 'Published scope', sub: 'current manifest', tone: 'brand' },
        { label: 'Widened', sub: 'MINOR, overlap-checked', tone: 'ok' },
        { label: 'Split', sub: 'MAJOR, parallel run', tone: 'warn' },
        { label: 'Retired', sub: 'MAJOR, window + migration', tone: 'bad' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'additive', tone: 'ok' },
        { from: 1, to: 2, label: 'consumer classes diverge', tone: 'warn' },
        { from: 2, to: 3, label: 'last caller moved', tone: 'bad' },
        { from: 1, to: 0, label: 'overlap check fails — two claimants, routing depends on evaluation order', tone: 'bad', below: true },
      ],
    },
    {
      kind: 'stack', id: 'sr-gates',
      title: 'The four gates a manifest passes, and the one that needs the whole registry',
      desc: 'Four validation layers stacked in evaluation order from the bottom up. Structural schema validation checks the manifest is well formed. Containment policy, expressed in Rego, checks the declared extent sits inside the domain perimeter. Jurisdictional policy checks residency and resolution limits. Registry overlap, at the top, is the only gate that cannot be evaluated from the manifest alone — it needs every other registered product — and it is the one most often missing, which is why non-deterministic routing between two claimants is a recurring failure.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 2,
      width: 400,
      layers: [
        { title: 'Registry overlap', sub: 'against every other product', tone: 'bad', note: 'needs the whole registry' },
        { title: 'Jurisdictional policy', sub: 'residency, resolution limits', tone: 'accent', note: 'manifest + policy data' },
        { title: 'Containment policy', sub: 'extent inside the perimeter', tone: 'brand', note: 'manifest + domain' },
        { title: 'Structural schema', sub: 'JSON Schema, strict', tone: 'muted', note: 'manifest alone' },
      ],
      arrows: false,
    },
  ],

  [`${S}/spatial-domain-boundary-design/index.md`]: [
    {
      kind: 'matrix', id: 'sdb-straddle',
      title: 'Four ways to own a geometry that crosses a domain boundary, and how three of them fail',
      desc: 'Four ownership patterns for cross-boundary features compared on when each fits, what it costs, and how it fails. Single custodian fits where one domain has clear authority but ties consumers to another domain cadence. Clipped ownership fits where attributes genuinely differ by side, at the cost of a join on reassembly and edges that must match exactly. A shared reference domain fits where many domains need the same geometry, at the cost of a domain producing no capability of its own. Duplication fits nowhere: it appears free and diverges within an update cycle with nothing to detect it.',
      afterHeading: '## Boundaries That Cut Through a Geometry', skipBlocks: 3,
      columns: [{ label: 'Fits when', tone: 'brand' }, { label: 'Costs', tone: 'warn' }, { label: 'Fails by', tone: 'bad' }],
      rows: [
        { label: 'Single custodian', cells: ['one domain has authority', "another domain's cadence", 'priorities diverge'] },
        { label: 'Clipped ownership', cells: ['attributes differ by side', 'join on reassembly', 'slivers at the seam'] },
        { label: 'Shared reference domain', cells: ['many domains need it', 'a domain with no capability', 'becomes a dumping ground'] },
        { label: 'Duplication', cells: [{ text: 'never', tone: 'bad' }, 'appears free', { text: 'silent divergence', tone: 'bad' }] },
      ],
    },
    {
      kind: 'flow', id: 'sdb-admission',
      title: 'The three assertions the ingress makes before a geometry reaches domain storage',
      desc: 'An incoming geometry payload is checked against three assertions in order: its SRID equals the domain declared CRS, its extent is contained within the domain perimeter under ST_Within, and its ownership tag matches the owning team. A payload passing all three is written to the GiST-indexed domain store. Each assertion drops onto a shared rejection rail labelled crs mismatch, extent overflow and tag denied, terminating in a diagnostic rejection before the geometry reaches storage — so a boundary violation is a request-time error rather than a data-quality problem discovered later.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      nodes: [
        { title: 'SRID assertion', sub: 'equals declared CRS', tone: 'brand' },
        { title: 'Containment', sub: 'ST_Within(perimeter)', tone: 'info' },
        { title: 'Ownership tag', sub: 'team match', tone: 'accent' },
        { title: 'Domain store', sub: 'GiST-indexed write', tone: 'ok', emphasis: true },
      ],
      edges: ['matches', 'contained', 'owned'],
      drops: [
        { from: 0, label: 'crs_mismatch' },
        { from: 1, label: 'extent_overflow' },
        { from: 2, label: 'tag_denied' },
      ],
      terminal: { title: 'Rejected at ingress', sub: 'never reaches storage', tone: 'warn' },
    },
  ],

  [`${S}/spatial-product-lifecycle-management/index.md`]: [
    {
      kind: 'timeline', id: 'splm-sunset',
      title: 'Graduated deprecation, so risk is spread across the window instead of landing on one date',
      desc: 'Five stages across a deprecation window. At day zero the successor publishes and both versions run in parallel. From day seven every response to the old version carries a deprecation header, so a consumer reading its own logs finds out without being told. At day thirty the per-consumer call volume is reviewed against the deadline and the window is extended if the slowest consumer cannot make it. From day sixty the old version is deliberately and visibly throttled, which is impossible to ignore and breaks nothing. Only at the sunset date does it return an error, and only once the caller set is empty.',
      afterHeading: '## Deprecation That Consumers Can Actually Act On', skipBlocks: 4,
      steps: [
        { label: 'Day 0 · successor live', sub: 'both versions parallel', tone: 'ok' },
        { label: 'Day 7 · header', sub: 'deprecation on every response', tone: 'brand' },
        { label: 'Day 30 · review', sub: 'callers vs deadline', tone: 'info' },
        { label: 'Day 60 · throttle', sub: 'visible, breaks nothing', tone: 'warn' },
        { label: 'Sunset · error', sub: 'only when callers = 0', tone: 'bad' },
      ],
      axisLabel: 'The window is two cycles of the slowest affected consumer, not a fixed 90 days',
    },
  ],
});


// ------------------------------------------------------------ in-depth guides
Object.assign(spec, {
  [`${S}/crs-governance-and-reprojection-standards/standardizing-on-epsg-4326-across-domains/index.md`]: [
    {
      kind: 'sequence', id: 'e4326-axis',
      title: 'Where lat/lon axis order flips, and the one place to assert it',
      desc: 'A shapefile in EPSG:32633 is read by GDAL, which reports coordinates in easting and northing order. GDAL warps to EPSG:4326, whose authority definition is latitude then longitude — the opposite of the longitude-latitude order that GeoJSON and most web tooling assume. The pipeline therefore asserts traditional GIS axis order explicitly before loading, and PostGIS stores longitude first. The assertion is the single place the ambiguity is resolved; without it the swap is silent, because swapped coordinates are still valid geometry and simply land in the wrong hemisphere.',
      afterHeading: '### 4. Handle axis order and load into canonical storage', skipBlocks: 1,
      actors: [
        { label: 'Source (32633)', tone: 'muted' },
        { label: 'GDAL warp', tone: 'brand' },
        { label: 'Axis assertion', tone: 'accent' },
        { label: 'PostGIS (4326)', tone: 'ok' },
      ],
      messages: [
        { from: 0, to: 1, label: 'easting, northing', tone: 'muted' },
        { from: 1, to: 2, label: 'authority order: lat, lon', tone: 'warn', note: 'the ambiguity' },
        { from: 2, to: 3, label: 'traditional GIS order: lon, lat', tone: 'ok' },
        { from: 3, to: 2, label: 'ST_X in −180..180 confirms', tone: 'ok', dash: true },
      ],
    },
    {
      kind: 'matrix', id: 'e4326-choice',
      title: 'What each candidate storage CRS is good at, and why EPSG:4326 wins as the canonical one',
      desc: 'Three candidate storage CRS compared on four properties. EPSG:4326 interchanges everywhere and covers the globe, but distance and area computed directly in it are wrong because its units are degrees. EPSG:3857 is convenient for tiling and badly distorts area away from the equator, so it is a delivery CRS rather than a storage one. A UTM zone such as EPSG:32633 gives true metres and survey-grade precision but covers only its own zone, which makes it correct inside a survey domain and unusable as an estate-wide canonical store.',
      afterHeading: '### 1. Declare EPSG:4326 as the canonical storage CRS', skipBlocks: 1,
      columns: [{ label: 'EPSG:4326', tone: 'ok' }, { label: 'EPSG:3857', tone: 'warn' }, { label: 'EPSG:32633', tone: 'info' }],
      rows: [
        { label: 'Global coverage', cells: [{ text: 'yes', tone: 'ok' }, { text: 'to ±85°', tone: 'warn' }, { text: 'one zone', tone: 'bad' }] },
        { label: 'Interchange', cells: [{ text: 'universal', tone: 'ok' }, 'web tooling', 'specialist'] },
        { label: 'Distance / area direct', cells: [{ text: 'wrong', tone: 'bad' }, { text: 'distorted', tone: 'bad' }, { text: 'true metres', tone: 'ok' }] },
        { label: 'Right role', cells: [{ text: 'canonical store', tone: 'ok' }, 'tile delivery', 'survey domain'] },
      ],
    },
  ],

  [`${S}/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/index.md`]: [
    {
      kind: 'matrix', id: 'semver-class',
      title: 'How each kind of change classifies, judged from the consumer that breaks',
      desc: 'Six contract changes and their version classification. Adding an optional attribute is minor because no existing consumer reads it. Adding a required field is major, since a consumer writing to the product now fails validation. Widening a declared extent is minor. Changing the CRS is always major even when every attribute is identical, because every coordinate in the product now means something different. Narrowing an extent and removing an attribute are major. The classification rule is uniform: if any conforming consumer can break, it is major, regardless of how small the diff looks.',
      afterHeading: '### 2. Classify the bump with a consumer-driven compatibility rule', skipBlocks: 1,
      columns: [{ label: 'Bump', tone: 'brand' }, { label: 'Because', tone: 'accent' }],
      rows: [
        { label: 'Add optional attribute', cells: [{ text: 'MINOR', tone: 'ok' }, 'no consumer reads it yet'] },
        { label: 'Add required field', cells: [{ text: 'MAJOR', tone: 'bad' }, 'writers now fail validation'] },
        { label: 'Widen extent', cells: [{ text: 'MINOR', tone: 'ok' }, 'additive coverage'] },
        { label: 'Change CRS', cells: [{ text: 'MAJOR', tone: 'bad' }, 'every coordinate changes meaning'] },
        { label: 'Narrow extent', cells: [{ text: 'MAJOR', tone: 'bad' }, 'working queries return empty'] },
        { label: 'Remove attribute', cells: [{ text: 'MAJOR', tone: 'bad' }, 'readers lose a field'] },
      ],
    },
    {
      kind: 'flow', id: 'semver-promote',
      title: 'The promotion path: a candidate becomes current only after consumer tests, never before',
      desc: 'A candidate contract is diffed structurally against the current version, classified by the compatibility rule, stamped with an immutable compound identifier carrying the CRS and resolution, and run against every registered consumer contract test. Only a candidate passing all four becomes current. Three of the stages drop onto a rejection rail: a diff that does not support the proposed classification, an identifier that collides with an existing immutable version, and a consumer test failure — the last of which is the entire point, since it means a breaking change was caught by a test rather than by a consumer.',
      afterHeading: '### 4. Run consumer-driven contract tests before promotion', skipBlocks: 1,
      nodes: [
        { title: 'Structural diff', sub: 'old vs candidate', tone: 'muted' },
        { title: 'Classify', sub: 'MAJOR / MINOR / PATCH', tone: 'brand' },
        { title: 'Stamp identifier', sub: 'v·crs·res, immutable', tone: 'accent' },
        { title: 'Consumer tests', sub: 'every registered consumer', tone: 'info' },
        { title: 'Current version', sub: 'promoted', tone: 'ok', emphasis: true },
      ],
      edges: ['diffed', 'classified', 'stamped', 'passed'],
      drops: [
        { from: 1, label: 'diff contradicts bump' },
        { from: 2, label: 'identifier collides' },
        { from: 3, label: 'consumer test fails' },
      ],
      terminal: { title: 'Promotion blocked', sub: 'current version unchanged', tone: 'bad' },
    },
  ],

  [`${S}/data-mesh-vs-traditional-gis-architecture/migrating-from-monolithic-gis-to-data-mesh/index.md`]: [
    {
      kind: 'states', id: 'mig-cutover',
      title: 'One domain cutting over, with the rollback available at every state',
      desc: 'A domain moves through four routing states. It begins with all traffic on the monolith. Shadow mode sends a copy of each request to the new domain and compares results without serving them. Canary serves a small percentage from the new domain while the monolith remains authoritative. Cut over serves everything from the domain with the monolith read-only behind it. Every state can return directly to monolith-only with a single idempotent router change, which is what makes each step independently safe rather than part of a coordinated leap.',
      afterHeading: '### 5. Cut over per domain and keep rollback one command away', skipBlocks: 1,
      states: [
        { label: 'Monolith only', sub: '100% legacy', tone: 'muted' },
        { label: 'Shadow', sub: 'compare, do not serve', tone: 'brand' },
        { label: 'Canary', sub: '5% served by domain', tone: 'info' },
        { label: 'Cut over', sub: 'monolith read-only', tone: 'ok' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'router mirrors', tone: 'brand' },
        { from: 1, to: 2, label: 'results agree', tone: 'info' },
        { from: 2, to: 3, label: 'error budget intact', tone: 'ok' },
        { from: 3, to: 0, label: 'rollback — one idempotent router change, available from every state', tone: 'warn', below: true },
      ],
    },
    {
      kind: 'timeline', id: 'mig-order',
      title: 'Why the dependency chain is mapped before anything is repointed',
      desc: 'Five stages of a migration in order. The dependency chain is mapped first, from access telemetry rather than from documentation, because a consumer nobody knew about is the usual cause of a failed cutover. The router is deployed idempotently next, still sending everything to the monolith. Diagnostics run against staging replicas. Circuit breakers gate admission so a failing new domain cannot take traffic. Only then does the first domain cut over. The axis note records the ordering that fails: repointing connection strings before the dependency chain is known.',
      afterHeading: '### 1. Map the dependency chain before any routing change', skipBlocks: 1,
      steps: [
        { label: '1 · Map dependencies', sub: 'from telemetry, not docs', tone: 'brand' },
        { label: '2 · Deploy router', sub: 'idempotent, no-op at first', tone: 'info' },
        { label: '3 · Staging diagnostics', sub: 'against replicas', tone: 'accent' },
        { label: '4 · Circuit breakers', sub: 'gate admission', tone: 'warn' },
        { label: '5 · Cut over one domain', sub: 'rollback one command away', tone: 'ok' },
      ],
      axisLabel: 'The failing order is repointing connection strings before the dependency chain is known',
    },
  ],

  [`${S}/metadata-cataloging-for-rastervector/best-practices-for-spatial-metadata-catalogs/index.md`]: [
    {
      kind: 'flow', id: 'cat-normalize',
      title: 'What normalization does to a submitted asset before it becomes a catalog entry',
      desc: 'A submitted asset passes through four normalization stages: its declared CRS is resolved to an authority code, its extent is recomputed from source coverage geometry in the native CRS and densified before transformation, the transformed extent is expressed in EPSG:4326 for indexing, and its quality metrics are attached. The normalized record is then written. Two stages drop onto a rejection rail — an unresolvable CRS and an extent that cannot be recomputed because no coverage geometry was supplied — because a catalog entry derived from an unverifiable extent is worse than no entry.',
      afterHeading: '### 2. Run the idempotent extraction & normalization pipeline', skipBlocks: 1,
      nodes: [
        { title: 'Resolve CRS', sub: 'to an authority code', tone: 'brand' },
        { title: 'Recompute extent', sub: 'from coverage geometry', tone: 'info' },
        { title: 'Densify & transform', sub: 'to EPSG:4326 index', tone: 'accent' },
        { title: 'Attach quality', sub: 'validated · repaired · rejected', tone: 'ok', emphasis: true },
      ],
      edges: ['resolved', 'recomputed', 'indexed'],
      drops: [
        { from: 0, label: 'CRS unresolvable' },
        { from: 1, label: 'no coverage geometry' },
      ],
      terminal: { title: 'Submission rejected', sub: 'unverifiable extent', tone: 'bad' },
    },
    {
      kind: 'timeline', id: 'cat-rollback',
      title: 'A zero-downtime catalog rollback, where the swap is the only moment anything changes',
      desc: 'Five stages of a rollback. The previous index generation is retained rather than deleted, so it is already present when needed. The rollback target generation is verified against a checksum before anything is switched. The read alias is then repointed atomically, which is the only step visible to a query. The failed generation is retained for diagnosis rather than dropped. Finally the alias is confirmed by a live query. Because every step before the swap is read-only, a rollback that has to be abandoned partway leaves the live catalog untouched.',
      afterHeading: '### 4. Configure zero-downtime rollback & state recovery', skipBlocks: 1,
      steps: [
        { label: '1 · Prior generation kept', sub: 'never deleted on publish', tone: 'muted' },
        { label: '2 · Verify checksum', sub: 'target is intact', tone: 'brand' },
        { label: '3 · Repoint alias', sub: 'atomic — the only change', tone: 'ok' },
        { label: '4 · Retain failed generation', sub: 'for diagnosis', tone: 'info' },
        { label: '5 · Confirm by query', sub: 'live read', tone: 'accent' },
      ],
      axisLabel: 'Every step before the swap is read-only, so an abandoned rollback changes nothing',
    },
  ],

  [`${S}/metadata-cataloging-for-rastervector/geoparquet-vs-cloud-optimized-geotiff-for-mesh-distribution/index.md`]: [
    {
      kind: 'quadrant', id: 'gpq-cog-fit',
      title: 'Where each format lands against read size and data model',
      desc: 'A two-axis map. The horizontal axis runs from many small reads to few large reads; the vertical axis from raster to vector data models. Cloud Optimized GeoTIFF sits low and left: raster, served by many small HTTP range reads against an internal tile grid. GeoParquet sits high and right: vector, read in few large column-selective scans. Vector tiles sit low and high — vector data delivered as many small reads — and a plain GeoTIFF sits low and far right as the anti-pattern, a raster that must be fetched whole because it has no internal tiling to range-read.',
      afterHeading: '### 4. Apply the decision and record the format in the catalog', skipBlocks: 1,
      size: 320,
      xAxis: { low: 'many small reads', high: 'few large reads', label: 'access shape' },
      yAxis: { low: 'raster', high: 'vector', label: 'data model' },
      items: [
        { label: 'COG', x: 0.2, y: 0.2, tone: 'brand' },
        { label: 'GeoParquet', x: 0.8, y: 0.82, tone: 'ok' },
        { label: 'Vector tiles', x: 0.18, y: 0.8, tone: 'info' },
        { label: 'Plain GeoTIFF', x: 0.82, y: 0.18, tone: 'bad' },
      ],
    },
    {
      kind: 'sequence', id: 'gpq-range',
      title: 'How a COG range read fetches one viewport without downloading the file',
      desc: 'A client asks for a viewport. It first requests the header byte range, which returns the internal tile grid and overview layout. From that it computes exactly which tile offsets intersect the viewport at the required overview level, and issues a second range request for just those bytes. The store returns a few hundred kilobytes rather than the whole scene. The final exchange notes what breaks the pattern: a GeoTIFF written without internal tiling has no offsets to compute, so the same viewport request degrades to fetching the entire file.',
      afterHeading: '### 3. Prove the range-read access pattern for COG', skipBlocks: 1,
      actors: [
        { label: 'Client', tone: 'fill' },
        { label: 'Object store', tone: 'brand' },
        { label: 'COG', tone: 'ok' },
      ],
      messages: [
        { from: 0, to: 1, label: 'GET bytes=0-16384', tone: 'brand' },
        { from: 1, to: 0, label: 'tile grid + overviews', tone: 'ok', dash: true },
        { from: 0, to: 2, label: 'compute intersecting offsets', tone: 'accent' },
        { from: 0, to: 1, label: 'GET the intersecting ranges', tone: 'brand' },
        { from: 1, to: 0, label: '~400 KB, not the scene', tone: 'ok' },
        { from: 0, to: 1, label: 'untiled GeoTIFF → whole file', tone: 'bad', note: 'no offsets to compute' },
      ],
    },
  ],

  [`${S}/product-thinking-for-gis-datasets/defining-slas-for-spatial-data-products/index.md`]: [
    {
      kind: 'bars', id: 'sla-budget',
      title: 'What each availability target actually buys you in downtime per 30 days',
      desc: 'Five availability targets and the downtime each permits over a 30-day window, in minutes, against a 60-minute reference line. 99.0 percent allows 432 minutes — over seven hours, which few interactive consumers accept. 99.5 percent allows 216. 99.9 percent allows 43 minutes. 99.95 percent allows 21.6. 99.99 percent allows 4.3 minutes, which is less than most deploy windows and therefore commits the domain to zero-downtime deployment. The point of the comparison is that the target is a choice about operational practice, not a number picked for how it reads.',
      afterHeading: '### 2. Derive the error budget and wire a burn-rate check', skipBlocks: 1,
      unit: ' min', max: 480, threshold: 60, thresholdLabel: '1 hour',
      series: [
        { label: '99.0%', value: 432, tone: 'bad', note: 'over 7 hours' },
        { label: '99.5%', value: 216, tone: 'warn' },
        { label: '99.9%', value: 43, tone: 'ok' },
        { label: '99.95%', value: 21.6, tone: 'ok' },
        { label: '99.99%', value: 4.3, tone: 'accent', note: 'shorter than a deploy' },
      ],
    },
    {
      kind: 'matrix', id: 'sla-indicators',
      title: 'The four indicators a spatial product commits to, and what each one alone would miss',
      desc: 'Four indicators against what each measures, how it is gated at publish time, and what a product passing only that indicator can still be doing wrong. Availability measures whether the port answers and misses stale data entirely. Latency measures speed and misses wrong data returned quickly. Freshness measures currency and misses invalid geometry. Positional accuracy measures correctness of position and misses an outage. The table is the argument for publishing all four: any one of them alone reports a healthy month during a failure the others would catch.',
      afterHeading: '### 3. Add a freshness and accuracy gate at publish', skipBlocks: 1,
      columns: [{ label: 'Measures', tone: 'brand' }, { label: 'Gated at', tone: 'info' }, { label: 'Alone, misses', tone: 'bad' }],
      rows: [
        { label: 'Availability', cells: ['the port answers', 'runtime probe', 'three-day-old data'] },
        { label: 'Latency p95', cells: ['fast enough', 'runtime probe', 'wrong data, quickly'] },
        { label: 'Freshness lag', cells: ['artifact is current', 'publish gate', 'invalid geometry'] },
        { label: 'Positional accuracy', cells: ['coordinates are right', 'publish gate', { text: 'a total outage', tone: 'bad' }] },
      ],
    },
  ],

  [`${S}/product-thinking-for-gis-datasets/implementing-product-thinking-for-satellite-imagery-datasets/index.md`]: [
    {
      kind: 'flow', id: 'sat-promote',
      title: 'The gates a scene passes before it is advertised as a production product',
      desc: 'An ingested scene is clipped and reprojected, then checked against the declared cloud-cover ceiling, then validated as a STAC item in a dry run, then promoted through the lifecycle states. Only a scene passing all four is advertised. Three gates drop onto a rail leading to quarantine rather than to a hard rejection, because a scene above the cloud threshold or with a malformed STAC item is usually recoverable — it is the producing domain that decides, and the previously published scene for that tile stays live in the meantime.',
      afterHeading: '### 4. Promote through lifecycle states', skipBlocks: 1,
      nodes: [
        { title: 'Clip & reproject', sub: 'explicit creation options', tone: 'muted' },
        { title: 'Cloud ceiling', sub: 'declared max fraction', tone: 'warn' },
        { title: 'STAC dry run', sub: 'item validates', tone: 'accent' },
        { title: 'Advertised', sub: 'production state', tone: 'ok', emphasis: true },
      ],
      edges: ['reprojected', 'under ceiling', 'valid'],
      drops: [
        { from: 1, label: 'too cloudy' },
        { from: 2, label: 'item malformed' },
      ],
      terminal: { title: 'Quarantine', sub: 'prior scene stays live', tone: 'warn' },
    },
    {
      kind: 'matrix', id: 'sat-version',
      title: 'What each part of the compound version identifier pins, and what changes without it',
      desc: 'Four components of a version identifier such as v2.1.0 dash crs colon EPSG 4326 dash res colon 10m. The semantic version pins the contract shape. The CRS component pins what the coordinates mean. The resolution component pins fitness for a consumer use. The materialization timestamp, held on the artifact rather than the identifier, pins which inputs produced it. The final column names what a consumer loses when a component is omitted: a silent schema change, a silent reprojection, a silent resample, and an unreproducible artifact.',
      afterHeading: '### 1. Declare the product configuration', skipBlocks: 1,
      columns: [{ label: 'Pins', tone: 'brand' }, { label: 'Omitted, allows', tone: 'bad' }],
      rows: [
        { label: 'v2.1.0', cells: ['the contract shape', 'a silent schema change'] },
        { label: '-crs:EPSG:4326', cells: ['what coordinates mean', 'a silent reprojection'] },
        { label: '-res:10m', cells: ['fitness for use', 'a silent resample'] },
        { label: 'materialization stamp', cells: ['which inputs produced it', { text: 'an unreproducible artifact', tone: 'bad' }] },
      ],
    },
  ],

  [`${S}/scoping-rules-for-spatial-products/defining-scoping-rules-for-enterprise-spatial-products/index.md`]: [
    {
      kind: 'stack', id: 'scope-layers',
      title: 'Where each scoping rule is enforced, and why the order cannot be rearranged',
      desc: 'Four enforcement layers stacked from the bottom up in evaluation order. JSON Schema validates the manifest structure and needs nothing else. The Rego containment policy checks the declared extent against the domain perimeter and needs the domain definition. Jurisdictional policy checks residency and resolution limits and needs policy data. Registry overlap sits at the top and needs every other registered product, which is why it cannot be evaluated earlier and why it is the layer most often missing from an implementation.',
      afterHeading: '### 3. Enforce containment with an OPA/Rego policy', skipBlocks: 1,
      width: 400,
      layers: [
        { title: 'Registry overlap', sub: 'no two products claim one region', tone: 'bad', note: 'needs the registry' },
        { title: 'Jurisdictional policy', sub: 'residency, resolution ceiling', tone: 'accent', note: 'needs policy data' },
        { title: 'Containment (Rego)', sub: 'extent inside the perimeter', tone: 'brand', note: 'needs the domain' },
        { title: 'JSON Schema', sub: 'manifest structure, strict', tone: 'muted', note: 'needs nothing' },
      ],
      arrows: false,
    },
    {
      kind: 'sequence', id: 'scope-idem',
      title: 'What makes a repeated manifest submission safe to retry',
      desc: 'A domain submits a manifest carrying an idempotency key derived from its content. The registry looks the key up, finds no prior submission, evaluates the policy gates, and records the admission against the key. When the same submission is retried after a network timeout, the key is identical, the registry finds the recorded admission, and returns the original result without re-evaluating policy or writing a second registry entry. The retry is therefore free and cannot produce a duplicate product, which is what allows the submitting pipeline to retry blindly.',
      afterHeading: '### 4. Gate publication at the registry ingestion edge', skipBlocks: 1,
      actors: [
        { label: 'Domain', tone: 'fill' },
        { label: 'Registry edge', tone: 'brand' },
        { label: 'Policy engine', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'submit + idempotency key', tone: 'brand' },
        { from: 1, to: 2, label: 'evaluate gates', tone: 'accent' },
        { from: 2, to: 1, label: 'admitted', tone: 'ok' },
        { from: 0, to: 1, label: 'RETRY after timeout', tone: 'warn' },
        { from: 1, to: 0, label: 'same key → original result, no re-evaluation', tone: 'ok' },
      ],
    },
  ],

  [`${S}/spatial-domain-boundary-design/how-to-define-domain-boundaries-for-geospatial-data/index.md`]: [
    {
      kind: 'sequence', id: 'bd-webhook',
      title: 'What the admission webhook does between kubectl apply and the manifest taking effect',
      desc: 'An operator applies a boundary manifest. The API server calls the admission webhook, which reads the current boundary ConfigMap, checks the proposed extents for validity and for overlap with every other domain, and either admits or denies the manifest. An admitted manifest is persisted and the ingress reloads it. A denied one never reaches storage, so an overlapping perimeter is rejected at apply time rather than becoming a routing ambiguity discovered in production.',
      afterHeading: '### Step 3 — Confirm the admission webhook enforces the perimeter', skipBlocks: 1,
      actors: [
        { label: 'kubectl apply', tone: 'fill' },
        { label: 'API server', tone: 'brand' },
        { label: 'Admission webhook', tone: 'accent' },
        { label: 'Ingress', tone: 'ok' },
      ],
      messages: [
        { from: 0, to: 1, label: 'boundary manifest', tone: 'brand' },
        { from: 1, to: 2, label: 'AdmissionReview', tone: 'accent' },
        { from: 2, to: 2, label: 'valid WKT + no overlap?', tone: 'warn' },
        { from: 2, to: 1, label: 'allowed', tone: 'ok' },
        { from: 1, to: 3, label: 'ConfigMap reloaded', tone: 'ok' },
        { from: 2, to: 0, label: 'denied — overlap named in the message', tone: 'bad', dash: true },
      ],
    },
    {
      kind: 'matrix', id: 'bd-modes',
      title: 'What strict and audit enforcement each do to a non-conforming payload',
      desc: 'Four behaviours compared between the two enforcement modes. In strict mode a non-conforming payload is rejected, nothing is written, the violation is logged and the caller receives a diagnostic error. In audit mode the payload is admitted and written, the violation is still logged, and the caller receives success. Audit is the mode for discovering how much existing traffic would fail before turning enforcement on; running it permanently means every violation is recorded and none is prevented, which is the worst of both.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      columns: [{ label: 'strict', tone: 'ok' }, { label: 'audit', tone: 'warn' }],
      rows: [
        { label: 'Payload written', cells: [{ text: 'no', tone: 'ok' }, { text: 'yes', tone: 'bad' }] },
        { label: 'Violation logged', cells: [{ text: 'yes', tone: 'ok' }, { text: 'yes', tone: 'ok' }] },
        { label: 'Caller sees', cells: ['diagnostic error', 'success'] },
        { label: 'Right use', cells: ['production', 'measuring before rollout'] },
      ],
    },
  ],

  [`${S}/spatial-product-lifecycle-management/automating-lifecycle-state-transitions-for-spatial-products/index.md`]: [
    {
      kind: 'flow', id: 'lc-guard',
      title: 'The preconditions a transition guard evaluates, and which one blocks retirement',
      desc: 'A proposed transition is checked against four preconditions: the transition is legal for the current state, the CI gates for the target state have passed, a named successor version exists where the target requires one, and the set of active callers of this version is empty. Only when all four hold does the catalog record the new state. Each precondition drops onto a rail ending in an unchanged state, because a transition is atomic — a failure leaves the product exactly where it was rather than in an intermediate state no rule describes.',
      afterHeading: '### 2. Evaluate the guard for a proposed transition', skipBlocks: 1,
      nodes: [
        { title: 'Legal transition', sub: 'for current state', tone: 'brand' },
        { title: 'CI gates', sub: 'target-state checks', tone: 'info' },
        { title: 'Successor named', sub: 'where required', tone: 'accent' },
        { title: 'Callers = 0', sub: 'from access telemetry', tone: 'warn' },
        { title: 'State recorded', sub: 'atomic catalog write', tone: 'ok', emphasis: true },
      ],
      edges: ['legal', 'passed', 'named', 'quiet'],
      drops: [
        { from: 0, label: 'illegal hop' },
        { from: 2, label: 'no successor' },
        { from: 3, label: 'still in use' },
      ],
      terminal: { title: 'State unchanged', sub: 'no intermediate state exists', tone: 'bad' },
    },
    {
      kind: 'bars', id: 'lc-callers',
      title: 'Reading a deprecation from caller volume rather than from an announcement',
      desc: 'Weekly call volume against a deprecated version across a sunset window, in thousands of requests. Week one carries 412 thousand calls, week four 288, week eight 96, week twelve 31, and week sixteen 4. The dashed line marks the threshold below which retirement is considered, but the decision is made on the caller count reaching zero rather than on volume alone — a single remaining integration issuing four thousand calls a week is still an integration that breaks on sunset day. The curve is the progress signal a mailing list cannot provide.',
      afterHeading: '### 4. Wire the transition into CI', skipBlocks: 1,
      unit: 'k', max: 450, threshold: 20, thresholdLabel: 'review threshold',
      series: [
        { label: 'week 1 · deprecated', value: 412, tone: 'bad' },
        { label: 'week 4 · header live', value: 288, tone: 'bad' },
        { label: 'week 8 · review', value: 96, tone: 'warn' },
        { label: 'week 12 · throttled', value: 31, tone: 'warn' },
        { label: 'week 16 · sunset', value: 4, tone: 'ok', note: '1 caller left' },
      ],
    },
  ],
});

export default spec;

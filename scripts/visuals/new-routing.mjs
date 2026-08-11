// Figure specs for the maturity-phase pages in Federated Ownership & Routing Architecture.
const R = 'content/federated-ownership-routing-architecture';
const E = `${R}/edge-caching-and-tile-delivery-topology`;
const F = `${R}/federated-query-and-cross-domain-spatial-joins`;

export default {
  [`${E}/index.md`]: [
    {
      kind: 'matrix', id: 'ec-addressing',
      title: 'Immutable versus mutable tile addresses, and what each decides',
      desc: 'Six properties compared between a tile address carrying the product version and one meaning current. An immutable address permits unbounded cache lifetime, needs no invalidation on republish, and carries zero staleness risk, at the cost of a version lookup the client must perform. A mutable address needs no client lookup and requires a purge across every cache layer on every republish, with staleness proportional to how completely that purge lands. Rollback under immutable addressing is repointing clients at the prior version; under mutable addressing it is another purge.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 4,
      columns: [{ label: 'Immutable', tone: 'ok' }, { label: 'Mutable', tone: 'warn' }],
      rows: [
        { label: 'Cache lifetime', cells: [{ text: 'unbounded', tone: 'ok' }, 'bounded by staleness'] },
        { label: 'Invalidation', cells: [{ text: 'none needed', tone: 'ok' }, { text: 'purge, at scale', tone: 'bad' }] },
        { label: 'Staleness risk', cells: [{ text: 'zero', tone: 'ok' }, { text: 'purge completeness', tone: 'bad' }] },
        { label: 'Client work', cells: ['resolve the version', { text: 'none', tone: 'ok' }] },
        { label: 'Rollback', cells: [{ text: 'repoint clients', tone: 'ok' }, 'purge again'] },
        { label: 'Right for', cells: ['versioned products', 'continuous feeds'] },
      ],
    },
    {
      kind: 'stack', id: 'ec-layers',
      title: 'The four cache layers a tile request may be answered from, and what a purge must reach',
      desc: 'Four layers from the client outward. The browser cache is bounded by max-age and cannot be purged at all. The edge point of presence is bounded by s-maxage and is purged per region. The shared origin cache is purged centrally. The renderer is the only layer that computes rather than stores. A purge that reaches the edge and misses the shared cache leaves the edge to re-fetch the stale object it just discarded, which is why the purge runs origin-outward and every layer is enumerated rather than assumed.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      width: 430,
      layers: [
        { title: 'Browser cache', sub: 'bounded by max-age', tone: 'muted', note: 'cannot be purged' },
        { title: 'Edge PoP', sub: 'bounded by s-maxage', tone: 'brand', note: 'purge per region' },
        { title: 'Shared origin cache', sub: 'central', tone: 'accent', note: 'purge first' },
        { title: 'Renderer', sub: 'computes, does not store', tone: 'ok', note: 'the cost being avoided' },
      ],
      arrows: false,
    },
    {
      kind: 'bars', id: 'ec-warmset',
      title: 'Warm working set against full pyramid size, for one national vector layer',
      desc: 'Four measures of the same layer in gigabytes, with the cache tier capacity drawn as a dashed line at 64 gigabytes. The full tile pyramid to zoom 18 is about 14,000 gigabytes. The tiles requested at least once in thirty days are around 210. The distinct tiles requested in twenty-four hours — the genuine warm working set — are about 47, which fits comfortably in a modest cache tier. Sizing cache capacity against pyramid size rather than against measured working set is the classic over-provisioning error.',
      afterHeading: '## Warm Sets, Cold Starts, and Where Capacity Actually Goes', skipBlocks: 4,
      unit: ' GB', max: 320, threshold: 64, thresholdLabel: 'cache tier',
      series: [
        { label: 'full pyramid to z18', value: 300, tone: 'bad', note: '≈14,000 GB, off scale' },
        { label: 'requested in 30 days', value: 210, tone: 'warn' },
        { label: 'warm set, 24h', value: 47, tone: 'ok', note: 'fits the tier' },
        { label: 'top 100 tiles', value: 2, tone: 'ok', note: 'most of the traffic' },
      ],
    },
  ],

  [`${E}/choosing-cache-keys-for-vector-tile-endpoints/index.md`]: [
    {
      kind: 'flow', id: 'key-compose', title: 'The key composed most-significant first, so a version prefix is purgeable in one call',
      desc: 'The cache key is composed in order: product, then version, then matrix set, then the tile coordinates, then format, then content encoding. Ordering it this way means a whole version can be purged by prefix in a single operation, and a whole product in one more. Three components drop onto a rail showing what their omission produces: stale tiles after a republish, misaligned geometry from the wrong grid, and corrupt responses on clients that negotiated a different encoding.',
      afterHeading: '### 2. Compose the key, narrowest first', skipBlocks: 2,
      nodes: [
        { title: 'product', sub: 'cadastral/parcels', tone: 'brand' },
        { title: 'version', sub: 'immutable address', tone: 'accent' },
        { title: 'matrix set', sub: 'WebMercatorQuad', tone: 'info' },
        { title: 'z/x/y · format', sub: 'the tile itself', tone: 'ok' },
        { title: 'encoding', sub: 'br | gzip | identity', tone: 'muted' },
      ],
      edges: ['/', '/', '/', '|'],
      drops: [
        { from: 1, label: 'omit → stale after republish' },
        { from: 2, label: 'omit → wrong grid served' },
        { from: 4, label: 'omit → corrupt responses' },
      ],
      terminal: { title: 'Cross-contamination', sub: 'invisible in monitoring', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'key-both-ways', title: 'A key can be wrong in two directions, and only one of them is visible',
      desc: 'Two failure directions compared on four properties. A key that is too narrow omits an input that changes the response, so one consumer receives another content — a data exposure in the entitlement case — and monitoring shows a healthy hit ratio throughout. A key that is too wide includes an inert input such as the user agent, so the cache never hits, the origin saturates, and the hit ratio makes the problem obvious. The asymmetry is the reason both directions are tested explicitly rather than relying on the ratio alone.',
      afterHeading: '### 1. Enumerate every input that changes the response body', skipBlocks: 2,
      columns: [{ label: 'Too narrow', tone: 'bad' }, { label: 'Too wide', tone: 'warn' }],
      rows: [
        { label: 'Symptom', cells: ['wrong content served', 'cache never hits'] },
        { label: 'Hit ratio', cells: [{ text: 'looks healthy', tone: 'bad' }, { text: 'obviously low', tone: 'ok' }] },
        { label: 'Worst case', cells: [{ text: 'data exposure', tone: 'bad' }, 'origin saturation'] },
        { label: 'Found by', cells: ['explicit difference test', 'the hit ratio'] },
      ],
    },
    {
      kind: 'timeline', id: 'key-roll', title: 'Rolling a key change without discarding the warm set',
      desc: 'Five stages of a key rollout. The new key composition is deployed to five percent of traffic and left to warm for fifteen minutes. Its hit ratio and the origin request rate are checked before proceeding. Traffic moves to fifty percent and is checked again, then to one hundred percent. The old key composition is retired only once the new one warmed. Switching all traffic at once instead invalidates every stored object simultaneously, which converts a configuration edit into a renderer traffic spike.',
      afterHeading: '### 4. Change the key without discarding the warm set', skipBlocks: 1,
      steps: [
        { label: '5% · new key', sub: 'warms in parallel', tone: 'brand' },
        { label: 'check', sub: 'hit ratio, origin rps', tone: 'info' },
        { label: '50% · shifted', sub: 're-checked', tone: 'accent' },
        { label: '100% · complete', sub: 'old key idle', tone: 'ok' },
        { label: 'retire old key', sub: 'nothing references it', tone: 'muted' },
      ],
      axisLabel: 'Switching at once invalidates every object and sends the miss storm to the renderer',
    },
  ],

  [`${E}/configuring-stale-while-revalidate-for-tile-cdns/index.md`]: [
    {
      kind: 'sequence', id: 'swr-flow', title: 'What stale-while-revalidate does to the request that arrives just after expiry',
      desc: 'A client requests a tile whose shared-cache freshness has just elapsed. Without the directive the edge fetches from the origin synchronously and the client waits for the whole round trip. With it the edge answers immediately from its stored copy, marks the response stale, and fetches the fresh object in the background so the next request is fresh. The consumer never waits on the origin, and the staleness is bounded by the window and labelled in the response.',
      afterHeading: '### 3. Confirm revalidation happens in the background, not in the request', skipBlocks: 1,
      actors: [
        { label: 'Client', tone: 'fill' },
        { label: 'Edge', tone: 'brand' },
        { label: 'Origin', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'GET tile, just past s-maxage', tone: 'brand' },
        { from: 1, to: 0, label: 'stored copy, marked stale', tone: 'ok', note: 'no wait' },
        { from: 1, to: 2, label: 'revalidate in background', tone: 'muted', dash: true },
        { from: 2, to: 1, label: 'fresh object stored', tone: 'ok' },
        { from: 0, to: 1, label: 'without SWR: client waits for the origin', tone: 'bad' },
      ],
    },
    {
      kind: 'bars', id: 'swr-age', title: 'Worst-case served age by layer cadence, against the declared update interval',
      desc: 'Worst-case tile age in minutes for five layer profiles, computed as shared-cache freshness plus the revalidation window, each against its own declared cadence. A monthly basemap tolerates about eight days. Quarterly cadastral parcels tolerate thirty hours. A daily road network tolerates seventy-five minutes. An hourly operational flood extent tolerates seven minutes. Live sensor observations tolerate thirty seconds. The number that belongs in a conversation with consumers is this total, not the individual directives.',
      afterHeading: '### 1. Derive the staleness bound from the product\'s cadence', skipBlocks: 2,
      unit: ' min', max: 200,
      series: [
        { label: 'basemap · monthly', value: 180, tone: 'muted', note: '≈8 days, off scale' },
        { label: 'parcels · quarterly', value: 120, tone: 'ok', note: '30 h' },
        { label: 'roads · daily', value: 75, tone: 'ok' },
        { label: 'flood · hourly', value: 7, tone: 'warn' },
        { label: 'sensors · seconds', value: 0.5, tone: 'bad' },
      ],
    },
    {
      kind: 'flow', id: 'swr-hidden', title: 'Why stale-if-error needs its own metric: the outage nothing else reports',
      desc: 'When the origin fails, stale-if-error has the edge keep answering from its stored copies. Consumers see no errors, availability monitoring reports a healthy service, and latency monitoring reports excellent numbers because every response is a cache hit. The only signal that anything is wrong is the ratio of responses marked stale, which is why it is recorded and alerted on. Without it, an origin can be down for hours while every dashboard reports success.',
      afterHeading: '### 4. Add the metric that stops the directives hiding an outage', skipBlocks: 1,
      nodes: [
        { title: 'Origin failing', sub: 'revalidation errors', tone: 'bad' },
        { title: 'Edge serves stale', sub: 'stale-if-error', tone: 'warn' },
        { title: 'Consumers fine', sub: 'no errors seen', tone: 'ok' },
        { title: 'stale_served_ratio', sub: 'the only signal', tone: 'accent', emphasis: true },
      ],
      edges: ['absorbed', 'invisible', 'recorded'],
      drops: [
        { from: 1, label: 'availability: healthy' },
        { from: 2, label: 'latency: excellent' },
      ],
      terminal: { title: 'Dashboards report success', sub: 'through a multi-hour outage', tone: 'bad' },
    },
  ],

  [`${E}/purging-tile-caches-after-a-partition-republish/index.md`]: [
    {
      kind: 'bars', id: 'purge-scope', title: 'Objects evicted by purge scope, for a city-scale partition republish',
      desc: 'Four purge scopes and the number of cached objects each evicts, on a logarithmic-feeling scale, with the roughly four thousand objects the partition actually covers marked. Purging the enumerated tile range evicts about four thousand. Purging by zoom prefix evicts around 900,000. Purging the whole layer evicts about 14 million and takes the warm working set with it. Doing nothing evicts none and leaves consumers stale until expiry. The scoped purge is two to three orders of magnitude smaller than the alternatives.',
      afterHeading: '### 1. Enumerate the tiles the partition actually covers', skipBlocks: 2,
      unit: 'k', max: 1100, threshold: 4, thresholdLabel: 'actually changed',
      series: [
        { label: 'enumerated tile range', value: 4, tone: 'ok', note: 'exactly what changed' },
        { label: 'zoom prefix', value: 900, tone: 'warn' },
        { label: 'whole layer', value: 1000, tone: 'bad', note: '≈14,000k, off scale' },
        { label: 'nothing', value: 0, tone: 'bad', note: 'stale until expiry' },
      ],
    },
    {
      kind: 'sequence', id: 'purge-order', title: 'Why the purge runs origin-outward rather than edge-first',
      desc: 'Purging origin-outward means the origin cache is cleared first, then the shared cache, then the edge. An edge that re-fetches during the purge therefore fetches the new object. Purging edge-first inverts this: the edge is cleared, immediately re-fetches from a shared cache that still holds the old object, and re-caches the stale copy — so the purge appears to succeed and the old data returns minutes later.',
      afterHeading: '### 2. Purge every layer, not merely the edge', skipBlocks: 2,
      actors: [
        { label: 'Purge job', tone: 'fill' },
        { label: 'Origin cache', tone: 'brand' },
        { label: 'Shared cache', tone: 'info' },
        { label: 'Edge', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'purge first', tone: 'ok' },
        { from: 0, to: 2, label: 'then shared', tone: 'ok' },
        { from: 0, to: 3, label: 'then edge', tone: 'ok' },
        { from: 3, to: 2, label: 'edge re-fetch gets the NEW object', tone: 'ok' },
        { from: 3, to: 2, label: 'edge-first order: re-caches the OLD object', tone: 'bad' },
      ],
    },
    {
      kind: 'timeline', id: 'purge-recovery', title: 'Hit-ratio recovery after a scoped purge versus a layer-wide one',
      desc: 'Five points after a republish. Immediately before the purge the hit ratio sits at ninety-four percent. A scoped purge dips it to about ninety-one and it recovers within four minutes. A layer-wide purge collapses it to roughly eleven percent and takes over forty minutes to recover, during which the renderer absorbs a miss storm. The recovery curve is the check that tells you whether the purge scope was right, and it is worth watching on the first few republishes after any change to the purge job.',
      afterHeading: '### 3. Watch the hit ratio recover', skipBlocks: 1,
      steps: [
        { label: 't−1m · 94%', sub: 'steady state', tone: 'ok' },
        { label: 'scoped purge', sub: 'dips to 91%', tone: 'brand' },
        { label: 't+4m · 94%', sub: 'recovered', tone: 'ok' },
        { label: 'layer-wide purge', sub: 'collapses to 11%', tone: 'bad' },
        { label: 't+40m · 88%', sub: 'still recovering', tone: 'warn' },
      ],
      axisLabel: 'The recovery curve is what tells you whether the purge scope was right',
    },
  ],

  [`${F}/index.md`]: [
    {
      kind: 'flow', id: 'fq-phases', title: 'The two-phase join: push envelopes, then evaluate the exact predicate',
      desc: 'A cross-domain join runs in two phases. Each domain applies the shared extent filter locally against its own spatial index, returning only survivors, so the data crossing the boundary is a small fraction of either dataset. The federation layer then pairs the survivors by bounding box and evaluates the exact predicate on what remains. Two failure rails leave the flow: a predicate that cannot be pushed down transfers whole tables, and a candidate count that did not narrow means the extent was far larger than intended.',
      afterHeading: '## Architectural Boundaries & Design Rationale', skipBlocks: 5,
      nodes: [
        { title: 'Push extent', sub: 'to each domain', tone: 'brand' },
        { title: 'Survivors cross', sub: 'candidates only', tone: 'info' },
        { title: 'Envelope pairing', sub: 'cheap, indexed', tone: 'accent' },
        { title: 'Exact predicate', sub: 'on what remains', tone: 'ok', emphasis: true },
      ],
      edges: ['filtered', 'paired', 'evaluated'],
      drops: [
        { from: 0, label: 'no pushdown → whole tables' },
        { from: 1, label: 'no narrowing → extent too wide' },
      ],
      terminal: { title: 'Centralized model, with a hop', sub: 'the failure this avoids', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'fq-shapes', title: 'Which query shapes push down, and which belong on the async path',
      desc: 'Six query shapes against how much pushes down, what crosses the domain boundary, and which path they belong on. A bounding-box and attribute filter pushes down fully and crosses only its result. A bounded intersects join pushes envelopes and crosses candidates. A distance-bounded join behaves the same with the envelopes expanded. An unbounded nearest-neighbour search pushes nothing and may cross everything, as does a global topology reconciliation. The last two are the shapes that must never be admitted synchronously.',
      afterHeading: '## Specification & Contract Reference', skipBlocks: 2,
      columns: [{ label: 'Pushdown', tone: 'brand' }, { label: 'Crosses', tone: 'info' }, { label: 'Path', tone: 'accent' }],
      rows: [
        { label: 'bbox + attribute filter', cells: [{ text: 'full', tone: 'ok' }, 'result only', 'synchronous'] },
        { label: 'point-in-polygon', cells: [{ text: 'full', tone: 'ok' }, 'one feature', 'synchronous'] },
        { label: 'ST_Intersects, bounded', cells: ['envelopes', 'candidates', 'sync + budget'] },
        { label: 'ST_DWithin, bounded', cells: ['expanded envelopes', 'candidates', 'sync + budget'] },
        { label: 'nearest neighbour, unbounded', cells: [{ text: 'none', tone: 'bad' }, { text: 'everything', tone: 'bad' }, 'async'] },
        { label: 'global reconciliation', cells: [{ text: 'none', tone: 'bad' }, { text: 'everything', tone: 'bad' }, 'async, scheduled'] },
      ],
    },
    {
      kind: 'timeline', id: 'fq-skew', title: 'Freshness skew: a federated result describes a state that never existed at one instant',
      desc: 'Five points across two domains publishing on their own cadences. The cadastral domain published on a quarterly survey update eleven weeks ago. The hydrology domain published four hours ago after an observation cycle. A join executed now reads one side eleven weeks old and the other four hours old, so its result describes no single moment. The skew is reported alongside the result, bounded by a consumer-declared maximum where it matters, and pinned to explicit versions where the result has to be reproducible later.',
      afterHeading: '## Freshness Skew, and Why a Federated Result Is Never a Snapshot', skipBlocks: 3,
      steps: [
        { label: 'cadastral published', sub: '11 weeks ago', tone: 'muted' },
        { label: 'hydrology published', sub: '4 hours ago', tone: 'brand' },
        { label: 'join executes', sub: 'skew: 11 weeks', tone: 'accent' },
        { label: 'skew reported', sub: 'with provenance', tone: 'ok' },
        { label: 'or refused', sub: 'if max_skew exceeded', tone: 'warn' },
      ],
      axisLabel: 'A stalled input keeps the join succeeding while quietly contributing older geometry',
    },
  ],

  [`${F}/pushing-spatial-predicates-down-with-postgis-fdw/index.md`]: [
    {
      kind: 'bars', id: 'fdw-extensions', title: 'What the extensions option is worth: rows crossing the boundary, with and without it',
      desc: 'Four measurements in thousands of rows crossing the domain boundary for one bounded join, against the 250 thousand candidate ceiling. With the extensions option declared, the remote filter runs in the hydrology domain and 12 thousand rows cross. Without it every PostGIS operator is treated as unshippable, the filter moves above the foreign scan, and the whole 4.1 million-row table crosses to be discarded locally. The middle bars show the same query with a stale row estimate and with a small fetch size, both of which degrade it without defeating pushdown.',
      afterHeading: '### 4. Compare the two plans to quantify what pushdown buys', skipBlocks: 1,
      unit: 'k rows', max: 4500, threshold: 250, thresholdLabel: 'candidate ceiling',
      series: [
        { label: "extensions='postgis'", value: 12, tone: 'ok', note: 'filtered remotely' },
        { label: 'stale ANALYZE', value: 12, tone: 'warn', note: 'nested loop, slow' },
        { label: 'fetch_size=100', value: 12, tone: 'warn', note: 'thousands of round trips' },
        { label: 'no extensions option', value: 4100, tone: 'bad', note: 'whole table crosses' },
      ],
    },
    {
      kind: 'matrix', id: 'fdw-shippable', title: 'Which expressions ship to the remote domain and which do not',
      desc: 'Five expression forms judged on whether postgres_fdw will ship them to the remote side. The bounding-box operator ships and is index-backed, which is the combination that matters. An exact intersects predicate ships when the extensions option is declared but is not index-backed, so it is better evaluated locally on survivors. A literal geometry constant ships as a constant. A function wrapping the remote geometry column does not ship, which silently defeats the whole arrangement. A local function call does not ship either and forces a fetch.',
      afterHeading: '### 3. Write the join so the predicate is shippable', skipBlocks: 1,
      columns: [{ label: 'Ships', tone: 'brand' }, { label: 'Index-backed', tone: 'ok' }, { label: 'Use it', tone: 'accent' }],
      rows: [
        { label: 'geom && constant', cells: [{ text: 'yes', tone: 'ok' }, { text: 'yes', tone: 'ok' }, { text: 'always', tone: 'ok' }] },
        { label: 'ST_Intersects(geom, const)', cells: [{ text: 'yes', tone: 'ok' }, { text: 'no', tone: 'warn' }, 'locally, on survivors'] },
        { label: 'geometry literal', cells: [{ text: 'yes', tone: 'ok' }, 'n/a', 'as a constant'] },
        { label: 'ST_Transform(geom, …)', cells: [{ text: 'no', tone: 'bad' }, { text: 'no', tone: 'bad' }, { text: 'never on the column', tone: 'bad' }] },
        { label: 'local_fn(geom)', cells: [{ text: 'no', tone: 'bad' }, { text: 'no', tone: 'bad' }, { text: 'forces a fetch', tone: 'bad' }] },
      ],
    },
    {
      kind: 'flow', id: 'fdw-setup', title: 'The four settings that decide whether an FDW join is usable',
      desc: 'Four configuration decisions in the order they take effect. The extensions option makes PostGIS operators shippable at all. A GiST index on both sides gives the shipped predicate something to use. A current ANALYZE gives the planner a realistic row estimate rather than the default placeholder. A fetch size well above the default of one hundred stops a large result crossing in thousands of round trips. Each of the first three drops onto a rail naming the specific pathology its omission produces.',
      afterHeading: '### 1. Create the server and make PostGIS operators shippable', skipBlocks: 2,
      nodes: [
        { title: "extensions='postgis'", sub: 'operators shippable', tone: 'brand' },
        { title: 'GiST both sides', sub: 'something to use', tone: 'info' },
        { title: 'ANALYZE current', sub: 'realistic estimate', tone: 'accent' },
        { title: 'fetch_size 50000', sub: 'fewer round trips', tone: 'ok', emphasis: true },
      ],
      edges: ['then', 'then', 'then'],
      drops: [
        { from: 0, label: 'omit → whole table crosses' },
        { from: 1, label: 'omit → remote seq scan' },
        { from: 2, label: 'omit → nested loop' },
      ],
      terminal: { title: 'Correct, and unusable', sub: 'right answer, hours late', tone: 'bad' },
    },
  ],

  [`${F}/querying-geoparquet-across-domains-with-trino/index.md`]: [
    {
      kind: 'stack', id: 'trino-pruning', title: 'Three stages of narrowing, and what each one needs to have been designed in',
      desc: 'Three stages read bottom to top. Directory partitioning by version, spatial grid and observation window skips whole files and needs the layout decided at write time. Row-group skipping on flattened bounding-box columns needs those scalar columns to exist and the rows to be sorted within each file. The exact geometry predicate then runs on what survived. The annotations record what each stage cannot be given retrospectively: partitioning and sort order are writer decisions, and retrofitting either means rewriting the snapshot.',
      afterHeading: '### 3. Write the join so both pruning stages engage', skipBlocks: 1,
      width: 430,
      layers: [
        { title: 'Exact geometry predicate', sub: 'ST_Intersects on survivors', tone: 'ok', note: 'query-time' },
        { title: 'Row-group skipping', sub: 'flattened bbox statistics', tone: 'accent', note: 'needs sort order' },
        { title: 'Partition pruning', sub: 'version · grid · window', tone: 'brand', note: 'needs layout' },
      ],
      arrows: false,
    },
    {
      kind: 'bars', id: 'trino-bytes', title: 'Bytes scanned for one bounded join, by which narrowing stages engaged',
      desc: 'Four configurations measured in gigabytes scanned, against a 256 gigabyte session ceiling. With both partition pruning and row-group skipping engaged, the join scans about 3 gigabytes. With partitions only, it scans 41. With flattened bbox columns present but rows unsorted, statistics are too loose to skip anything and it scans 180. With the predicate expressed only against the opaque geometry column, no statistics exist to compare against and the whole snapshot is read.',
      afterHeading: '### 2. Register the tables and confirm the geometry column is typed', skipBlocks: 2,
      unit: ' GB', max: 340, threshold: 256, thresholdLabel: 'session ceiling',
      series: [
        { label: 'partitions + row groups', value: 3, tone: 'ok' },
        { label: 'partitions only', value: 41, tone: 'ok' },
        { label: 'bbox cols, unsorted rows', value: 180, tone: 'warn', note: 'statistics too loose' },
        { label: 'geometry predicate only', value: 320, tone: 'bad', note: 'no usable statistics' },
      ],
    },
    {
      kind: 'matrix', id: 'trino-vs-fdw', title: 'Where an engine fits and where a foreign wrapper does',
      desc: 'Five properties compared between a Trino-style federation engine reading published snapshots and a PostGIS foreign data wrapper joining live stores. The engine spans many domains and heterogeneous storage, parallelises across a cluster, and reads as of the last snapshot. The wrapper spans two PostGIS stores, reads live data with low latency, and needs no extra infrastructure. Most estates run both, with anything a consumer expects to be current on the wrapper and anything analytical on the engine.',
      afterHeading: '## Configuration Reference', skipBlocks: 2,
      columns: [{ label: 'Federation engine', tone: 'brand' }, { label: 'PostGIS FDW', tone: 'accent' }],
      rows: [
        { label: 'Domains spanned', cells: [{ text: 'many', tone: 'ok' }, 'two'] },
        { label: 'Storage kinds', cells: [{ text: 'heterogeneous', tone: 'ok' }, 'PostGIS only'] },
        { label: 'Data freshness', cells: [{ text: 'last snapshot', tone: 'warn' }, { text: 'live', tone: 'ok' }] },
        { label: 'Extra infrastructure', cells: [{ text: 'a cluster', tone: 'warn' }, { text: 'none', tone: 'ok' }] },
        { label: 'Right for', cells: ['analytical breadth', 'tight, frequent joins'] },
      ],
    },
  ],

  [`${F}/bounding-cross-domain-join-cost-with-query-budgets/index.md`]: [
    {
      kind: 'flow', id: 'budget-order', title: 'Admission, estimation, enforcement — and the refusals that name an alternative',
      desc: 'A federated query passes three gates before it runs. Admission refuses shapes with no bounded form: a missing extent, an undeclared join CRS, an unbounded clustering function, an unbounded nearest-neighbour search. Estimation computes conservative candidate counts from published feature density over the requested area. Enforcement compares them against the ceilings. Only then does the query execute, with runtime enforcement catching whatever the estimate missed. Each refusal drops onto a rail leading to the async path rather than to a dead end.',
      afterHeading: '### 1. Refuse the queries that have no bounded form at admission', skipBlocks: 2,
      nodes: [
        { title: 'Admission', sub: 'extent · crs · shape', tone: 'brand' },
        { title: 'Estimation', sub: 'density × area', tone: 'info' },
        { title: 'Enforcement', sub: 'against ceilings', tone: 'accent' },
        { title: 'Executes', sub: 'runtime budget too', tone: 'ok', emphasis: true },
      ],
      edges: ['admissible', 'estimated', 'within ceiling'],
      drops: [
        { from: 0, label: 'no bounded form' },
        { from: 1, label: 'candidates too high' },
        { from: 2, label: 'transfer too large' },
      ],
      terminal: { title: 'Async path, with a job budget', sub: 'refused, not abandoned', tone: 'warn' },
    },
    {
      kind: 'bars', id: 'budget-extent', title: 'How candidate count scales with the requested extent, against the per-side ceiling',
      desc: 'Five extents and the estimated candidates one side contributes, against the 250 thousand per-side ceiling. A city block yields about 90 candidates and a city about 12 thousand, both comfortably inside. A county yields around 180 thousand, close to the ceiling. A region yields 940 thousand and a national extent about 4.1 million, both refused at admission with the narrowing factor reported so the consumer can tighten their bound themselves.',
      afterHeading: '### 2. Estimate the scan from catalog statistics before planning', skipBlocks: 2,
      unit: 'k', max: 1200, threshold: 250, thresholdLabel: 'per-side ceiling',
      series: [
        { label: 'city block', value: 0.09, tone: 'ok' },
        { label: 'city', value: 12, tone: 'ok' },
        { label: 'county', value: 180, tone: 'warn', note: 'near the ceiling' },
        { label: 'region', value: 940, tone: 'bad', note: 'refused: narrow 3.8×' },
        { label: 'national', value: 1150, tone: 'bad', note: '≈4,100k, refused' },
      ],
    },
    {
      kind: 'matrix', id: 'budget-refusals', title: 'What each refusal actually tells the consumer to do',
      desc: 'Five refusal conditions against the diagnostic returned and the action it implies. A missing extent asks for one. Candidates above the per-side ceiling report the observed count and the narrowing factor needed. An estimated transfer above the byte ceiling usually means pushdown is not engaging, so the diagnostic points at the plan rather than at the extent. A runtime row abort means the density statistics were stale. A duration abort means the shape does not fit a request at all.',
      afterHeading: '### 3. Enforce the ceiling and refuse with the observed value', skipBlocks: 1,
      columns: [{ label: 'Diagnostic reports', tone: 'brand' }, { label: 'Consumer action', tone: 'ok' }],
      rows: [
        { label: 'No extent', cells: ['extent is required', 'supply one'] },
        { label: 'Candidates too high', cells: ['count + narrowing factor', 'tighten the bbox'] },
        { label: 'Transfer too large', cells: [{ text: 'pushdown may be failing', tone: 'warn' }, 'check the plan'] },
        { label: 'Rows aborted at runtime', cells: ['estimate was low', 'republish density'] },
        { label: 'Duration aborted', cells: ['elapsed at abort', { text: 'use the async path', tone: 'accent' }] },
      ],
    },
  ],
};

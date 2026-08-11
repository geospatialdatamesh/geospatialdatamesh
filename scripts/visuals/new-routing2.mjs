// Figures for the maturity-phase guides added under existing routing topics.
const R = 'content/federated-ownership-routing-architecture';

export default {
  [`${R}/api-gateway-mapping-for-gis-services/generating-gateway-routes-from-domain-manifests/index.md`]: [
    {
      kind: 'flow', id: 'gen-pipeline', title: 'Manifests in, table out — and the two checks that fail the build',
      desc: 'Registry manifests are collected, compiled into routes with precedence derived from match specificity, checked for ambiguity and for unreachable backends, and emitted as a table deployed as a full replacement. Two checks drop onto a rail ending in a build failure that names both owning teams. Because the compile is deterministic and the deploy is a full replacement, applying the same registry state twice changes nothing and rolling back is a rebuild from a previous state rather than a hand-crafted undo.',
      afterHeading: '### 1. Compile manifests into routes with explicit precedence', skipBlocks: 1,
      nodes: [
        { title: 'Manifests', sub: 'from the registry', tone: 'muted' },
        { title: 'Compile', sub: 'priority = specificity', tone: 'brand' },
        { title: 'Checks', sub: 'ambiguity · reachability', tone: 'accent' },
        { title: 'Table deployed', sub: 'full replacement', tone: 'ok', emphasis: true },
      ],
      edges: ['collected', 'routes', 'clean'],
      drops: [
        { from: 2, label: 'two owners named' },
      ],
      terminal: { title: 'Build fails', sub: 'never a runtime coin flip', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'gen-review', title: 'What a reviewer sees, depending on which artifact they are shown',
      desc: 'Three review artifacts compared on what each reveals. A manifest patch shows the text that changed and hides which requests move. The generated table shows every route and buries the change among hundreds of unchanged ones. The route diff shows exactly which routes were added, removed or re-prioritised, which is the only form in which a rule that accidentally captures a neighbour extent is visible. The last row records the failure the diff prevents: a change approved because its effect was not in the artifact reviewed.',
      afterHeading: '### 3. Review the generated diff, not the manifest patch', skipBlocks: 1,
      columns: [{ label: 'Manifest patch', tone: 'bad' }, { label: 'Whole table', tone: 'warn' }, { label: 'Route diff', tone: 'ok' }],
      rows: [
        { label: 'Shows text changed', cells: [{ text: 'yes', tone: 'ok' }, 'buried', 'n/a'] },
        { label: 'Shows requests moved', cells: [{ text: 'no', tone: 'bad' }, { text: 'no', tone: 'bad' }, { text: 'yes', tone: 'ok' }] },
        { label: 'Reveals a captured extent', cells: [{ text: 'no', tone: 'bad' }, 'hard', { text: 'obvious', tone: 'ok' }] },
        { label: 'Size to review', cells: ['small', { text: 'hundreds of routes', tone: 'bad' }, 'a few lines'] },
      ],
    },
    {
      kind: 'timeline', id: 'gen-rollback', title: 'Rollback under generation: rebuild from a prior registry state',
      desc: 'Five stages of a rollback. A bad route reaches production and is noticed. The registry is reverted to its previous state rather than the table being edited. The table is recompiled from that state, producing the same digest it had before. It is deployed as a full replacement, and the live digest is compared against the compiled one to confirm. Nothing in this sequence requires anyone to remember what changed, which is the property a hand-edited table cannot offer.',
      afterHeading: '### 4. Deploy as a full replacement, never a patch', skipBlocks: 1,
      steps: [
        { label: 'bad route live', sub: 'noticed', tone: 'bad' },
        { label: 'revert registry', sub: 'not the table', tone: 'brand' },
        { label: 'recompile', sub: 'same digest as before', tone: 'info' },
        { label: 'deploy --replace', sub: 'atomic', tone: 'ok' },
        { label: 'digests match', sub: 'confirmed', tone: 'ok' },
      ],
      axisLabel: 'No step requires remembering what changed — the registry state is the record',
    },
  ],

  [`${R}/cross-domain-routing-strategies/routing-spatial-queries-by-bounding-box-locality/index.md`]: [
    {
      kind: 'flow', id: 'loc-order', title: 'Residency, then health, then locality — an ordering that cannot be rearranged',
      desc: 'Backend selection evaluates three filters in a fixed order. Residency eliminates replicas outside the product permitted regions, which is a constraint rather than a preference. Health removes replicas that cannot serve. Locality then orders what remains by how much of the requested extent each replica holds. Two of the filters drop onto rails: no lawful replica returns 451 and no healthy lawful replica returns 503. Applying locality first would produce a fast, unlawful route, which is why the ordering is load-bearing rather than stylistic.',
      afterHeading: '### 2. Apply locality after residency, never before', skipBlocks: 2,
      nodes: [
        { title: '1 · Residency', sub: 'lawful regions only', tone: 'bad' },
        { title: '2 · Health', sub: 'can it serve', tone: 'warn' },
        { title: '3 · Locality', sub: 'holds the partition', tone: 'brand' },
        { title: 'Backend chosen', sub: 'deterministic', tone: 'ok', emphasis: true },
      ],
      edges: ['lawful', 'healthy', 'preferred'],
      drops: [
        { from: 0, label: '451 no lawful replica' },
        { from: 1, label: '503 none healthy' },
      ],
      terminal: { title: 'Refused, not mis-routed', sub: 'locality never overrides residency', tone: 'warn' },
    },
    {
      kind: 'bars', id: 'loc-effect', title: 'Cross-region read share before and after locality routing',
      desc: 'Four measurements of the share of backend reads crossing a region boundary, against a ten percent target. Before locality routing, 47 percent of reads cross a region. With locality and partition-aligned replicas, that falls to about 6 percent. With locality enabled but replicas holding everything rather than partitions, it stays at 47 — locality has nothing to prefer and the lookup is pure overhead. With a stale partition map it sits at 31, degrading gracefully rather than breaking.',
      afterHeading: '### 4. Measure whether locality is actually paying', skipBlocks: 1,
      unit: '%', max: 60, threshold: 10, thresholdLabel: 'target',
      series: [
        { label: 'before locality', value: 47, tone: 'bad' },
        { label: 'locality, partitioned', value: 6, tone: 'ok', note: 'working as intended' },
        { label: 'locality, stale map', value: 31, tone: 'warn', note: 'degrades gracefully' },
        { label: 'locality, unpartitioned', value: 47, tone: 'bad', note: 'nothing to prefer' },
      ],
    },
    {
      kind: 'matrix', id: 'loc-determinism', title: 'Why the tiebreak must be deterministic rather than load-based',
      desc: 'Four properties compared between a deterministic tiebreak — coverage, then replica name — and a random or load-based one. The deterministic form sends identical requests to the same replica every time, can be reproduced offline from the map and the request alone, and makes a routing question answerable with one command. The load-based form varies per request, cannot be reproduced without live cluster state, and turns every routing question into log archaeology.',
      afterHeading: '### 3. Make the decision explainable offline', skipBlocks: 1,
      columns: [{ label: 'Deterministic', tone: 'ok' }, { label: 'Load-based', tone: 'bad' }],
      rows: [
        { label: 'Identical requests', cells: [{ text: 'same replica', tone: 'ok' }, { text: 'varies', tone: 'bad' }] },
        { label: 'Reproducible offline', cells: [{ text: 'yes', tone: 'ok' }, { text: 'no', tone: 'bad' }] },
        { label: 'Debugging a route', cells: ['one command', 'log archaeology'] },
        { label: 'Cache locality', cells: [{ text: 'improves', tone: 'ok' }, 'unchanged'] },
      ],
    },
  ],

  [`${R}/domain-sync-protocols-for-spatial-data/reconciling-divergent-spatial-domain-replicas/index.md`]: [
    {
      kind: 'flow', id: 'rec-detect', title: 'Detect cheaply, localise narrowly, repair through the feed',
      desc: 'Reconciliation runs in three stages of widening cost. A per-partition digest compares two replicas with one scan each and one value returned, cheap enough to run hourly across hundreds of partitions. Only partitions whose digests differ are localised to the specific features involved. Those features are resolved by event time and emitted back onto the feed, so every replica converges. The rail records the failure the feed path prevents: a replica repaired by direct write diverges again on its next rebuild, because the feed still holds whatever caused it.',
      afterHeading: '### 1. Detect divergence with a partition digest', skipBlocks: 2,
      nodes: [
        { title: 'Digest per partition', sub: 'one value each side', tone: 'brand' },
        { title: 'Localise', sub: 'only where they differ', tone: 'info' },
        { title: 'Resolve', sub: 'by event time', tone: 'accent' },
        { title: 'Emit to the feed', sub: 'every replica converges', tone: 'ok', emphasis: true },
      ],
      edges: ['differs', 'features', 'resolved'],
      drops: [{ from: 2, label: 'direct write instead' }],
      terminal: { title: 'Diverges again on rebuild', sub: 'the feed still holds the cause', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'rec-classes', title: 'The four divergence classes, and what each one implies about the feed',
      desc: 'Four classes of divergence against the likely cause and whether the reconciliation rule resolves them automatically. A feature missing on one replica usually means a dropped or expired record and resolves by event time. A tombstone mismatch usually means retention shorter than the rebuild lag and resolves, with the tombstone winning at equal event time. Differing geometry usually means an out-of-order arrival applied by wall clock and resolves. Differing attributes with identical event time indicates genuine merge semantics, which no generic rule can resolve.',
      afterHeading: '### 2. Compare and localise only where digests differ', skipBlocks: 2,
      columns: [{ label: 'Likely cause', tone: 'brand' }, { label: 'Auto-resolves', tone: 'ok' }],
      rows: [
        { label: 'missing on one side', cells: ['dropped or expired record', { text: 'yes', tone: 'ok' }] },
        { label: 'tombstone mismatch', cells: ['retention < rebuild lag', { text: 'yes', tone: 'ok' }] },
        { label: 'geometry differs', cells: ['out-of-order by wall clock', { text: 'yes', tone: 'ok' }] },
        { label: 'attributes differ, same event time', cells: ['genuine merge semantics', { text: 'no', tone: 'bad' }] },
      ],
    },
    {
      kind: 'sequence', id: 'rec-tombstone', title: 'How a short tombstone retention resurrects a deleted feature',
      desc: 'A producer emits a tombstone for a deleted feature. A live replica receives it and correctly omits the feature. Compaction later removes the tombstone once its retention has elapsed. A replica rebuilding after that point reads the compacted feed, finds no record at all for the feature, and cannot distinguish that from not-yet-delivered — so it materialises the feature as though it had never been deleted. Tombstone retention therefore has to exceed the longest permitted consumer lag, which belongs in the feed published contract.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      actors: [
        { label: 'Producer', tone: 'brand' },
        { label: 'Feed', tone: 'accent' },
        { label: 'Live replica', tone: 'ok' },
        { label: 'Rebuilt replica', tone: 'bad' },
      ],
      messages: [
        { from: 0, to: 1, label: 'tombstone emitted', tone: 'brand' },
        { from: 1, to: 2, label: 'feature omitted, correctly', tone: 'ok' },
        { from: 1, to: 1, label: 'retention elapses, compacted away', tone: 'warn' },
        { from: 1, to: 3, label: 'no record at all', tone: 'bad' },
        { from: 3, to: 3, label: 'feature resurrected', tone: 'bad', note: 'absence ≠ deletion' },
      ],
    },
  ],

  [`${R}/rate-limiting-spatial-api-traffic/per-tenant-quota-enforcement-for-tile-requests/index.md`]: [
    {
      kind: 'matrix', id: 'quota-vs-rate', title: 'A rate limit and a quota protect different things over different horizons',
      desc: 'Five properties compared between a per-second rate limit and a monthly quota. The rate limit protects instantaneous capacity over seconds, is held in a token bucket, and refuses with a retry-after measured in seconds. The quota protects a budget over a calendar month, is held in a shared counter, and refuses with a retry-after measured to the period reset. The final row is the reason both exist: a tenant steadily inside their rate limit can still be the largest line on a domain bill, and no per-second mechanism can see it.',
      afterHeading: '## Prerequisites', skipBlocks: 2,
      columns: [{ label: 'Rate limit', tone: 'brand' }, { label: 'Quota', tone: 'accent' }],
      rows: [
        { label: 'Protects', cells: ['instantaneous capacity', 'a period budget'] },
        { label: 'Horizon', cells: ['seconds', 'a calendar month'] },
        { label: 'State', cells: ['token bucket', 'shared counter'] },
        { label: 'Retry-After', cells: ['seconds', 'to the period reset'] },
        { label: 'Blind to', cells: [{ text: 'steady over-consumption', tone: 'bad' }, { text: 'a burst', tone: 'bad' }] },
      ],
    },
    {
      kind: 'sequence', id: 'quota-atomic', title: 'Why the charge has to be atomic under concurrency',
      desc: 'Two concurrent requests arrive with 99 of a 100-unit quota already consumed. With a non-atomic read-then-write, both read 99, both find one unit of headroom, and both charge — leaving the counter at 101 and the quota overdrawn. With the check and increment executed as one server-side script, the first request charges to 100 and the second finds no headroom and is refused. The difference only appears under concurrency, which is why it is tested with parallel load rather than by inspection.',
      afterHeading: '### 2. Charge atomically, so concurrent requests cannot overdraw', skipBlocks: 2,
      actors: [
        { label: 'Request A', tone: 'fill' },
        { label: 'Request B', tone: 'fill' },
        { label: 'Counter store', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 2, label: 'atomic check+incr', tone: 'ok' },
        { from: 2, to: 0, label: 'allowed, now 100', tone: 'ok' },
        { from: 1, to: 2, label: 'atomic check+incr', tone: 'brand' },
        { from: 2, to: 1, label: 'refused, no headroom', tone: 'warn' },
        { from: 1, to: 2, label: 'non-atomic: both read 99, both charge → 101', tone: 'bad' },
      ],
    },
    {
      kind: 'bars', id: 'quota-pace', title: 'Reading the burn-rate alert: consumption against elapsed period',
      desc: 'Four tenants at day eighteen of a thirty-day period, showing the percentage of quota consumed against the sixty percent of the period that has elapsed, drawn as a dashed line. A tenant at 54 percent is pacing correctly. One at 62 is marginally ahead and not worth a conversation. One at 81 percent is well ahead and triggers the burn alert at 1.3 times elapsed. One at 97 will exhaust before the reset and should be contacted now rather than refused later.',
      afterHeading: '### 4. Alert before the wall, not at it', skipBlocks: 1,
      unit: '%', max: 110, threshold: 60, thresholdLabel: 'period elapsed',
      series: [
        { label: 'tenant A', value: 54, tone: 'ok', note: 'pacing correctly' },
        { label: 'tenant B', value: 62, tone: 'ok' },
        { label: 'tenant C', value: 81, tone: 'warn', note: 'burn alert fires' },
        { label: 'tenant D', value: 97, tone: 'bad', note: 'contact now' },
      ],
    },
  ],

  [`${R}/zero-trust-security-for-spatial-endpoints/spiffe-workload-identity-for-spatial-services/index.md`]: [
    {
      kind: 'stack', id: 'spiffe-ns', title: 'The identity namespace, and the grants each level makes expressible',
      desc: 'Four levels of the SPIFFE path read bottom to top. The trust domain names the estate. The estate role separates domain workloads from platform components, so a grant to domain workloads cannot reach the gateway. The domain segment lets a policy grant every workload in one domain by prefix without enumerating them. The workload segment identifies the specific service. The annotations record what each level buys, which is why the namespace shape is worth settling before any registration exists.',
      afterHeading: '### 1. Design the identity namespace before issuing anything', skipBlocks: 2,
      width: 420,
      layers: [
        { title: 'workload', sub: 'tile-renderer', tone: 'ok', note: 'the specific service' },
        { title: 'domain', sub: 'cadastre', tone: 'brand', note: 'prefix grants' },
        { title: 'estate role', sub: 'domain | platform', tone: 'accent', note: 'keeps grants apart' },
        { title: 'trust domain', sub: 'mesh.internal', tone: 'muted', note: 'the estate' },
      ],
      arrows: false,
    },
    {
      kind: 'flow', id: 'spiffe-layers', title: 'Three checks a request passes, and the one that generic zero trust omits',
      desc: 'A request is checked for a verified SPIFFE identity, then against a default-deny grant for the requested product and action, then for whether its extent sits inside the granted scope. Only a request passing all three is served. Each check drops onto a rail with its own denial reason, so a caller learns which layer refused them. The third check is the one generic zero-trust guidance omits, and its absence is what turns a region-scoped grant into estate-wide access.',
      afterHeading: '### 3. Attach spatial scope to the identity', skipBlocks: 2,
      nodes: [
        { title: 'Verified identity', sub: 'SVID, not a header', tone: 'brand' },
        { title: 'Grant exists', sub: 'default deny', tone: 'info' },
        { title: 'Extent in scope', sub: 'the omitted layer', tone: 'accent' },
        { title: 'Served', sub: 'and audited', tone: 'ok', emphasis: true },
      ],
      edges: ['verified', 'granted', 'in scope'],
      drops: [
        { from: 0, label: 'unauthenticated' },
        { from: 1, label: 'no grant for product' },
        { from: 2, label: 'extent outside scope' },
      ],
      terminal: { title: 'Denied, with the reason', sub: 'caller learns which layer', tone: 'warn' },
    },
    {
      kind: 'matrix', id: 'spiffe-selectors', title: 'How specific the attestation selectors need to be',
      desc: 'Four selector combinations judged on whether a different workload in the same namespace could obtain the identity. Namespace alone lets any pod in that namespace attest successfully. Namespace plus service account is much tighter and still allows any pod using that account. Adding a pod label narrows it further. All three together are the recommended combination. The final row records the check that matters: a pod carrying the namespace and nothing else must fail attestation, and testing that is the only way to know.',
      afterHeading: '### 2. Register workloads with selectors, not with secrets', skipBlocks: 2,
      columns: [{ label: 'Another pod could attest', tone: 'warn' }, { label: 'Verdict', tone: 'accent' }],
      rows: [
        { label: 'namespace only', cells: [{ text: 'any pod in it', tone: 'bad' }, { text: 'too broad', tone: 'bad' }] },
        { label: '+ service account', cells: ['any pod using it', 'better'] },
        { label: '+ pod label', cells: ['matching pods only', 'better still'] },
        { label: 'all three', cells: [{ text: 'effectively none', tone: 'ok' }, { text: 'use this', tone: 'ok' }] },
      ],
    },
  ],
};

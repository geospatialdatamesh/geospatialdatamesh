// Figure specs for the Federated Ownership & Routing Architecture section.
// Applied with: node scripts/apply-visuals.mjs scripts/visuals/routing.mjs
const S = 'content/federated-ownership-routing-architecture';

const spec = {
  [`${S}/index.md`]: [
    {
      kind: 'flow',
      id: 'fed-decision-order',
      title: 'The six routing checks in evaluation order, with the status each one rejects on',
      desc: 'A request passes through six gates left to right. Identity and credential first, then contract assertion, then residency constraint, then domain resolution, then SLA tier and replica health, then rate and quota, before dispatch to the owning domain node. Four of the gates drop onto a shared rejection rail labelled 403 unauthenticated, 422 malformed contract, 451 residency denied and 429 quota exhausted, which terminates in a single diagnostic response. The ordering means an unauthenticated caller is rejected before any gate reveals which domain owns the requested extent, and quota is charged against the resolved domain rather than the estate as a whole.',
      afterHeading: '## The Routing Decision Order',
      skipBlocks: 2,
      nodes: [
        { title: 'Identity', sub: 'mTLS · token', tone: 'bad' },
        { title: 'Contract', sub: 'CRS · geometry', tone: 'warn' },
        { title: 'Residency', sub: 'jurisdiction', tone: 'accent' },
        { title: 'Domain resolve', sub: 'spatial predicate', tone: 'brand' },
        { title: 'SLA & health', sub: 'replica choice', tone: 'info' },
        { title: 'Rate & quota', sub: 'per domain', tone: 'muted' },
        { title: 'Domain node', sub: 'dispatch', tone: 'ok', emphasis: true },
      ],
      edges: ['verified', 'valid', 'lawful', 'owned', 'healthy', 'within budget'],
      drops: [
        { from: 0, label: '403' },
        { from: 1, label: '422' },
        { from: 2, label: '451' },
        { from: 5, label: '429' },
      ],
      terminal: { title: 'Diagnostic rejection', sub: 'no topology leaked', tone: 'warn' },
    },
    {
      kind: 'matrix',
      id: 'fed-resilience',
      title: 'What each resilience mechanism actually contains, and what it cannot',
      desc: 'Three mechanisms compared across four properties. Bulkheads contain resource exhaustion by partitioning connection pools per domain, act before a failure spreads, cost a fixed share of capacity, and do nothing for a backend that is merely wrong. Circuit breakers contain cascading timeouts, act during a failure, convert slow failures into fast ones, and cannot supply an answer. Fallback chains contain consumer-visible unavailability, act after the primary source fails, cost freshness or resolution, and must label the degradation or they convert an availability problem into a correctness one.',
      afterHeading: '## Resilience Topologies for Cross-Domain Traffic',
      skipBlocks: 3,
      columns: [
        { label: 'Bulkheads', tone: 'brand' },
        { label: 'Circuit breakers', tone: 'warn' },
        { label: 'Fallback chains', tone: 'accent' },
      ],
      rows: [
        { label: 'Contains', cells: ['resource exhaustion', 'cascading timeouts', 'consumer-visible outage'] },
        { label: 'Acts', cells: [{ text: 'before', tone: 'ok' }, { text: 'during', tone: 'warn' }, { text: 'after', tone: 'bad' }] },
        { label: 'Costs', cells: ['a fixed capacity share', 'requests during recovery', 'freshness or resolution'] },
        { label: 'Cannot help when', cells: ['the backend is wrong', 'you need an answer', 'staleness is unacceptable'] },
        { label: 'Failure if misused', cells: [{ text: 'starves peaks', tone: 'warn' }, { text: 'flaps', tone: 'warn' }, { text: 'silent staleness', tone: 'bad' }] },
      ],
    },
  ],
};

// ---------------------------------------------------------------- topic pages
Object.assign(spec, {
  [`${S}/api-gateway-mapping-for-gis-services/index.md`]: [
    {
      kind: 'flow', id: 'agw-compile',
      title: 'The route table is compiled from domain manifests, never edited in place',
      desc: 'Each domain publishes a manifest declaring its endpoints, supported CRS and tile matrix sets, and SLA tier. A compile step collects every manifest, checks that no two domains match the same request, confirms each declared endpoint has a backing service, and emits the gateway configuration, which is deployed as a full replacement. Two checks drop onto a rail ending in a build failure that names both offending manifests — so an overlapping match or an endpoint with no backend is a compile error rather than a production ambiguity.',
      afterHeading: '## Route Table Generation, Not Route Table Editing', skipBlocks: 3,
      nodes: [
        { title: 'Domain manifests', sub: 'endpoints · CRS · tier', tone: 'muted' },
        { title: 'Overlap check', sub: 'no two match one request', tone: 'accent' },
        { title: 'Backend check', sub: 'service exists', tone: 'info' },
        { title: 'Generated table', sub: 'deployed whole', tone: 'ok', emphasis: true },
      ],
      edges: ['collected', 'unique', 'reachable'],
      drops: [
        { from: 1, label: 'two domains match' },
        { from: 2, label: 'endpoint has no backend' },
      ],
      terminal: { title: 'Build fails, manifests named', sub: 'never a runtime surprise', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'agw-generated',
      title: 'What generating the route table guarantees that hand editing cannot',
      desc: 'Five properties compared between a generated route table and a hand-edited one. Generation is deterministic, because the same manifests always compile to the same table, whereas hand editing makes precedence depend on file order and edit history. Generation guarantees completeness and non-overlap, and makes rollback a rebuild from a prior registry state rather than an act of memory. The final row is the operational one: every generated route traces to a manifest and its owner, while hand-edited tables accumulate routes with no discoverable rationale.',
      afterHeading: '## Specification & Contract Reference', skipBlocks: 2,
      columns: [{ label: 'Generated', tone: 'ok' }, { label: 'Hand-edited', tone: 'bad' }],
      rows: [
        { label: 'Determinism', cells: [{ text: 'guaranteed', tone: 'ok' }, 'depends on file order'] },
        { label: 'Completeness', cells: [{ text: 'every endpoint routable', tone: 'ok' }, 'registered but unwired'] },
        { label: 'Non-overlap', cells: [{ text: 'compile failure', tone: 'ok' }, { text: 'silent shadowing', tone: 'bad' }] },
        { label: 'Rollback', cells: ['rebuild prior state', 'remember what changed'] },
        { label: 'Audit', cells: ['route → manifest → owner', { text: 'no rationale', tone: 'bad' }] },
      ],
    },
  ],

  [`${S}/async-execution-for-heavy-spatial-queries/index.md`]: [
    {
      kind: 'matrix', id: 'async-boundary',
      title: 'What decides whether a request runs synchronously — predictability, not duration',
      desc: 'Five signals distinguish work that belongs on the synchronous path from work that belongs on the async one. Synchronous work has a cost knowable from indexes and extent before execution, a worst case bounded by the request timeout, a result that fits a response, retry semantics where the client simply repeats the request, and a blast radius of one request. Asynchronous work has a cost that depends on data not yet read, an unbounded worst case, a result that may be an artifact in object storage, an idempotency key that resolves a retry to a single job, and a blast radius bounded by the queue rather than by the request.',
      afterHeading: '## Sizing the Async Boundary', skipBlocks: 3,
      columns: [{ label: 'Synchronous', tone: 'ok' }, { label: 'Asynchronous', tone: 'accent' }],
      rows: [
        { label: 'Cost known up front', cells: [{ text: 'yes — from indexes', tone: 'ok' }, { text: 'no — depends on unread data', tone: 'warn' }] },
        { label: 'Worst case', cells: ['bounded by timeout', { text: 'unbounded without a budget', tone: 'bad' }] },
        { label: 'Result', cells: ['fits a response', 'artifact in object storage'] },
        { label: 'Retry', cells: ['client repeats request', 'idempotency key → one job'] },
        { label: 'Blast radius', cells: ['one request', 'one worker, capped by queue'] },
      ],
    },
  ],

  [`${S}/cross-domain-routing-strategies/index.md`]: [
    {
      kind: 'matrix', id: 'cdr-edge-cases',
      title: 'The five routing situations that decide whether a table is predictable',
      desc: 'Five situations, each with the tempting handling and the handling that holds. Two rules matching should be resolved by explicit priorities with a compile failure on ambiguity, not by whichever appears first in the file. No rule matching should return a diagnostic naming the nearest covering extents, not fall through to a default backend. A matched rule with a failing backend should select among healthy replicas before returning a 503. An absent routing header is a client error, not a request for the default domain — treating it as the latter is what creates integrations that work until the default stops being right for them.',
      afterHeading: '## Precedence, Defaults, and the Request That Matches Nothing', skipBlocks: 4,
      columns: [{ label: 'Tempting', tone: 'bad' }, { label: 'Holds', tone: 'ok' }],
      rows: [
        { label: 'Two rules match', cells: [{ text: 'first in file wins', tone: 'bad' }, 'explicit priority; compile fails'] },
        { label: 'No rule matches', cells: [{ text: 'default backend', tone: 'bad' }, 'diagnostic + nearest extents'] },
        { label: 'Backend down', cells: ['503 immediately', 'health-aware replica, then 503'] },
        { label: 'Header absent', cells: [{ text: 'use the default', tone: 'bad' }, 'client error'] },
        { label: 'Header unknown', cells: [{ text: 'ignore it', tone: 'bad' }, '404 naming the value'] },
      ],
    },
    {
      kind: 'flow', id: 'cdr-resolve',
      title: 'How a request resolves to exactly one domain, and where ambiguity is caught',
      desc: 'A request is matched against the compiled routing table in four steps: the routing header is required and must be present, its value must name a registered domain, the requested CRS and tile matrix set must be ones that domain publishes, and a healthy replica must be available. Only then is the request dispatched. Each step drops onto a rail leading to a diagnostic response, so the four ways a request can fail to route are distinguishable by the consumer rather than collapsing into one generic error.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      nodes: [
        { title: 'Header present', sub: 'x-spatial-domain', tone: 'brand' },
        { title: 'Domain known', sub: 'in the registry', tone: 'info' },
        { title: 'CRS supported', sub: 'and matrix set', tone: 'accent' },
        { title: 'Replica healthy', sub: 'SLA tier', tone: 'warn' },
        { title: 'Dispatched', sub: 'one domain, deterministic', tone: 'ok', emphasis: true },
      ],
      edges: ['present', 'registered', 'published', 'healthy'],
      drops: [
        { from: 0, label: '400 absent' },
        { from: 1, label: '404 unknown' },
        { from: 2, label: '406 unsupported CRS' },
        { from: 3, label: '503 no replica' },
      ],
      terminal: { title: 'Distinguishable failure', sub: 'four causes, four responses', tone: 'warn' },
    },
  ],

  [`${S}/domain-sync-protocols-for-spatial-data/index.md`]: [
    {
      kind: 'matrix', id: 'sync-replay',
      title: 'What a replay actually restores, by feed shape',
      desc: 'Four feed shapes and what replaying each one reconstructs. A feed compacted by feature id restores current state only, with storage bounded by feature count, which suits cache and index rebuilds. A time-bounded retained feed restores any point inside its window. An unbounded retained feed restores any point in history at the cost of unbounded growth, which is what regulatory reproduction requires. Compaction plus periodic snapshots restores current state and the snapshot points, bounded, and is the usual compromise. A consumer needing point-in-time reproduction cannot get it from a compacted feed however far back it seeks.',
      afterHeading: '## Ordering, Compaction, and What Replay Actually Restores', skipBlocks: 4,
      columns: [{ label: 'Replay restores', tone: 'brand' }, { label: 'Storage', tone: 'info' }, { label: 'Right for', tone: 'accent' }],
      rows: [
        { label: 'Compacted by id', cells: [{ text: 'current only', tone: 'warn' }, 'bounded by features', 'cache & index rebuild'] },
        { label: 'Retained, windowed', cells: ['any point in window', 'window × rate', 'recent audit'] },
        { label: 'Retained, unbounded', cells: [{ text: 'any point ever', tone: 'ok' }, { text: 'grows forever', tone: 'bad' }, 'regulatory reproduction'] },
        { label: 'Compacted + snapshots', cells: ['current + checkpoints', 'bounded', 'the usual compromise'] },
      ],
    },
    {
      kind: 'sequence', id: 'sync-tombstone',
      title: 'Why a deletion has to be a record, and what happens when it expires too early',
      desc: 'A producer deletes a feature and emits an explicit tombstone record keyed on the feature id. A consumer rebuilding from the compacted feed reads the tombstone and correctly omits the feature. A second consumer, offline for longer than the tombstone retention, rebuilds after the tombstone has been compacted away — it sees no record for that feature at all, which is indistinguishable from not yet delivered, and resurrects a feature that was deleted. Tombstone retention therefore has to exceed the longest permitted consumer lag, and that lag has to be a published property of the feed.',
      afterHeading: '## Specification & Contract Reference', skipBlocks: 2,
      actors: [
        { label: 'Producer', tone: 'brand' },
        { label: 'Compacted feed', tone: 'accent' },
        { label: 'Live consumer', tone: 'ok' },
        { label: 'Lagging consumer', tone: 'bad' },
      ],
      messages: [
        { from: 0, to: 1, label: 'tombstone: id, null', tone: 'brand' },
        { from: 1, to: 2, label: 'delivered — feature omitted', tone: 'ok' },
        { from: 1, to: 1, label: 'retention elapses, tombstone compacted', tone: 'warn' },
        { from: 1, to: 3, label: 'rebuild sees no record at all', tone: 'bad' },
        { from: 3, to: 3, label: 'deleted feature resurrected', tone: 'bad', note: 'absence ≠ deletion' },
      ],
    },
  ],

  [`${S}/fallback-chains-for-geocoding-services/index.md`]: [
    {
      kind: 'matrix', id: 'fbc-provenance',
      title: 'The five fields that turn a degraded answer into one a consumer can act on',
      desc: 'Five provenance fields, what each answers, and the consumer decision it enables. Provider identity answers who responded and lets a consumer decide whether to trust it for this use. Chain position answers whether this was the primary and whether it is worth retrying later. Match quality is the provider own confidence and drives accept, flag or reject. Reference dataset version tells a consumer whether a coordinate that moved since last time reflects a data correction or merely a provider switch. The degraded flag tells them whether to store the result as authoritative or provisional.',
      afterHeading: '## Labelling Degradation So Consumers Can Act on It', skipBlocks: 4,
      columns: [{ label: 'Answers', tone: 'brand' }, { label: 'Enables', tone: 'ok' }],
      rows: [
        { label: 'Provider identity', cells: ['who answered', 'trust for this use?'] },
        { label: 'Chain position', cells: ['was this the primary', 'retry later for better?'] },
        { label: 'Match quality', cells: ["provider's confidence", 'accept, flag or reject'] },
        { label: 'Reference version', cells: ['against what data', 'correction or switch?'] },
        { label: 'Degraded flag', cells: ['was this a fallback', { text: 'authoritative or provisional', tone: 'ok' }] },
      ],
    },
  ],

  [`${S}/rate-limiting-spatial-api-traffic/index.md`]: [
    {
      kind: 'bars', id: 'rl-cost',
      title: 'Why counting requests is not a limit: server cost across seven identical request counts',
      desc: 'Seven requests, each counting as exactly one under a requests-per-second limit, charged instead by estimated server cost in tokens. A zoom-18 tile and a point lookup cost one token each. A zoom-10 tile costs eight and a zoom-3 tile sixty-four. A city-block bounding-box query costs two; a national-extent one costs 240, against a 100-token burst ceiling drawn as a dashed line. A cross-domain join is not priced at all because its cost cannot be estimated before execution, which is what sends it to the async path regardless of how many tokens the caller holds.',
      afterHeading: '## Cost-Weighted Limits, Because Spatial Requests Are Not Interchangeable', skipBlocks: 3,
      unit: ' tok', max: 280, threshold: 100, thresholdLabel: 'burst ceiling',
      series: [
        { label: 'zoom-18 tile', value: 1, tone: 'ok' },
        { label: 'point lookup', value: 1, tone: 'ok' },
        { label: 'bbox — city block', value: 2, tone: 'ok' },
        { label: 'zoom-10 tile', value: 8, tone: 'brand' },
        { label: 'zoom-3 tile', value: 64, tone: 'warn' },
        { label: 'bbox — national', value: 240, tone: 'bad', note: 'still "one request"' },
      ],
    },
    {
      kind: 'flow', id: 'rl-charge',
      title: 'Where the cost is estimated, charged and reported back to the caller',
      desc: 'A resolved request has its cost estimated from properties available before execution — the area of the requested extent, the requested zoom or resolution, and the number of layers joined. The estimate is charged against the caller per-domain bucket, the remaining balance is written into the response headers, and the request is served. Two failure rails leave the flow: a cost that cannot be estimated without touching data is refused and redirected to the async path, and an exhausted bucket returns a 429 whose Retry-After comes from the actual refill schedule rather than a constant.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      nodes: [
        { title: 'Estimate cost', sub: 'extent · zoom · layers', tone: 'brand' },
        { title: 'Charge bucket', sub: 'per caller, per domain', tone: 'accent' },
        { title: 'Report balance', sub: 'in response headers', tone: 'info' },
        { title: 'Served', sub: 'caller can pace itself', tone: 'ok', emphasis: true },
      ],
      edges: ['estimated', 'within budget', 'charged'],
      drops: [
        { from: 0, label: 'unestimable → async path' },
        { from: 1, label: '429 + real Retry-After' },
      ],
      terminal: { title: 'Refused, with a reason', sub: 'quota vs burst distinguished', tone: 'warn' },
    },
  ],

  [`${S}/schema-contracts-for-vectortile-data/index.md`]: [
    {
      kind: 'stack', id: 'sc-positions',
      title: 'Three enforcement positions, each seeing something the others cannot',
      desc: 'Three layers, each annotated with what it is blind to. CI before publish sees the whole artifact and can afford exhaustive per-feature geometry checks, but knows nothing about requests. Ingress per request sees one request and a few milliseconds, catching malformed input and wrong CRS, but cannot see whether the stored artifact is internally consistent. Batch over storage sees everything already stored and detects drift since publication, but nothing in flight. Assigning each rule to exactly one position is what avoids the two failures: a rule enforced nowhere because each layer assumed another owned it, and a rule enforced everywhere at triple cost.',
      afterHeading: '## Where the Contract Is Checked, and What Each Position Can See', skipBlocks: 5,
      width: 400,
      layers: [
        { title: 'Batch, over storage', sub: 'drift since publication', tone: 'accent', note: 'blind to in-flight' },
        { title: 'Ingress, per request', sub: 'CRS, geometry type, precision', tone: 'brand', note: 'blind to stored state' },
        { title: 'CI, pre-publish', sub: 'exhaustive per-feature checks', tone: 'ok', note: 'blind to requests' },
      ],
      arrows: false,
    },
    {
      kind: 'flow', id: 'sc-gate',
      title: 'The ingress contract gate, and the four ways a payload is turned away',
      desc: 'A payload reaching the ingress is checked for a declared CRS matching the product contract, a geometry type the product publishes, the required attributes present and correctly typed, and coordinate precision within the declared bound. A payload passing all four is admitted to the domain. Each check drops onto a rail terminating in a 422 that names the violated clause — so a producer whose export tool has changed learns which clause broke rather than receiving a generic rejection.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      nodes: [
        { title: 'CRS declared', sub: 'matches contract', tone: 'brand' },
        { title: 'Geometry type', sub: 'published by product', tone: 'info' },
        { title: 'Attributes', sub: 'present and typed', tone: 'accent' },
        { title: 'Precision', sub: 'within declared bound', tone: 'warn' },
        { title: 'Admitted', sub: 'to the domain', tone: 'ok', emphasis: true },
      ],
      edges: ['matches', 'allowed', 'conform', 'in range'],
      drops: [
        { from: 0, label: 'crs mismatch' },
        { from: 1, label: 'unexpected type' },
        { from: 2, label: 'missing field' },
        { from: 3, label: 'over-precise' },
      ],
      terminal: { title: '422, clause named', sub: 'producer learns what broke', tone: 'bad' },
    },
  ],

  [`${S}/zero-trust-security-for-spatial-endpoints/index.md`]: [
    {
      kind: 'stack', id: 'zt-layers',
      title: 'Three layers that must fail independently, and what each one alone leaves open',
      desc: 'Four layers stacked from the bottom up. Authentication through mutual TLS establishes a workload identity; alone it produces an encrypted flat network. Authorization with a default-deny policy decides what that identity may do; alone it grants estate-wide access to whatever it permits. Spatial scope evaluates the request extent against a scope attached to the identity, which is the layer generic zero-trust guidance omits and the one that turns region-scoped access into estate-wide access when missing. Audit records identity, extent and version together, which is what makes the question asked after an incident answerable at all.',
      afterHeading: '## Authentication Is Not Authorization, and Spatial Scope Is Neither', skipBlocks: 5,
      width: 420,
      layers: [
        { title: 'Audit', sub: 'identity + extent + version, logged', tone: 'accent', note: 'omit → no answer after an incident' },
        { title: 'Spatial scope', sub: 'policy over the request extent', tone: 'bad', note: 'omit → region becomes estate-wide' },
        { title: 'Authorization', sub: 'default-deny on identity', tone: 'warn', note: 'omit → encrypted flat network' },
        { title: 'Authentication', sub: 'mTLS workload identity', tone: 'ok', note: 'omit → callers unattributable' },
      ],
      arrows: false,
    },
    {
      kind: 'sequence', id: 'zt-scope',
      title: 'A call that authenticates and authorizes correctly and is still refused on extent',
      desc: 'A logistics workload calls the cadastral domain. Mutual TLS establishes its identity, which the authorization policy recognises as permitted to read parcels. The policy then evaluates the request extent against the scope attached to that identity, finds the requested bounding box reaches outside the workload operating region, and refuses. The audit record captures identity, requested extent and product version together. The exchange is the point of the whole section: two of the three layers passed, and only the spatial-scope check stood between a correctly authenticated caller and the national cadastre.',
      afterHeading: '## Production Implementation', skipBlocks: 2,
      actors: [
        { label: 'Logistics workload', tone: 'fill' },
        { label: 'Sidecar (mTLS)', tone: 'ok' },
        { label: 'Policy engine', tone: 'accent' },
        { label: 'Cadastral domain', tone: 'brand' },
      ],
      messages: [
        { from: 0, to: 1, label: 'request + client cert', tone: 'brand' },
        { from: 1, to: 2, label: 'identity verified', tone: 'ok' },
        { from: 2, to: 2, label: 'may read parcels — yes', tone: 'ok' },
        { from: 2, to: 2, label: 'extent within scope — no', tone: 'bad' },
        { from: 2, to: 0, label: '403, extent out of scope', tone: 'bad', note: 'authenticated and authorized, still refused' },
      ],
    },
  ],
});


// ------------------------------------------------------------ in-depth guides
Object.assign(spec, {
  [`${S}/api-gateway-mapping-for-gis-services/mapping-api-gateways-to-distributed-gis-endpoints/index.md`]: [
    {
      kind: 'matrix', id: 'agwm-route-keys',
      title: 'What each match key can and cannot express for a GIS endpoint',
      desc: 'Four candidate route match keys compared. A URL path can express the endpoint but not the CRS or tile matrix set, and changing it breaks every bookmarked client. A hostname per domain works but multiplies certificates and DNS records. A query parameter is expressive but is frequently stripped by caches and proxies, which makes routing depend on intermediaries. A request header carries domain, CRS and matrix set together, survives caching, and is the only key that lets one path serve many domains without ambiguity.',
      afterHeading: '### 1. Define the deterministic route table', skipBlocks: 1,
      columns: [{ label: 'Expresses CRS', tone: 'brand' }, { label: 'Survives caches', tone: 'info' }, { label: 'Verdict', tone: 'accent' }],
      rows: [
        { label: 'URL path', cells: [{ text: 'no', tone: 'bad' }, { text: 'yes', tone: 'ok' }, 'endpoint only'] },
        { label: 'Hostname', cells: [{ text: 'no', tone: 'bad' }, { text: 'yes', tone: 'ok' }, 'certificate sprawl'] },
        { label: 'Query parameter', cells: [{ text: 'yes', tone: 'ok' }, { text: 'often stripped', tone: 'bad' }, 'depends on proxies'] },
        { label: 'Request header', cells: [{ text: 'yes', tone: 'ok' }, { text: 'yes', tone: 'ok' }, { text: 'the routing key', tone: 'ok' }] },
      ],
    },
    {
      kind: 'sequence', id: 'agwm-idem',
      title: 'How the gateway makes a retried write reach the backend exactly once',
      desc: 'A client sends a write carrying an idempotency key. The gateway records the key as in-flight, forwards the request, and the backend commits. The response is stored against the key before it is returned. When the client retries after a network failure that lost the first response, the gateway finds the recorded result and replays it without forwarding anything, so the backend commits once regardless of how many times the client asks. The final exchange notes the failure this prevents: without the recorded key, the retry reaches the backend as a second, indistinguishable write.',
      afterHeading: '### 3. Enforce idempotent execution', skipBlocks: 1,
      actors: [
        { label: 'Client', tone: 'fill' },
        { label: 'Gateway', tone: 'brand' },
        { label: 'Domain backend', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'write + Idempotency-Key', tone: 'brand' },
        { from: 1, to: 2, label: 'forwarded once', tone: 'accent' },
        { from: 2, to: 1, label: 'committed', tone: 'ok' },
        { from: 0, to: 1, label: 'RETRY, same key', tone: 'warn', note: 'response was lost' },
        { from: 1, to: 0, label: 'recorded result replayed', tone: 'ok' },
      ],
    },
  ],

  [`${S}/async-execution-for-heavy-spatial-queries/configuring-celery-queues-for-spatial-workloads/index.md`]: [
    {
      kind: 'stack', id: 'celery-pools',
      title: 'Queues sized against the resource each one actually contends for',
      desc: 'Four queues stacked with the scarce resource that sizes each. The tile-publish queue is bounded by object-store write throughput. The reproject queue is bounded by worker memory, because a GDAL warp holds its working set in RAM. The spatial-join queue is bounded by the PostGIS connection budget, not by host cores. The light-query queue is bounded by cores and can safely run at high concurrency. Sizing any of them by worker count instead produces the familiar symptom: adding workers to clear a backlog makes the backlog worse, because the new workers queue on the same exhausted resource.',
      afterHeading: '### 4. Tune prefetch and pool per queue class', skipBlocks: 1,
      width: 420,
      layers: [
        { title: 'tiles.publish', sub: 'prefetch 1, low concurrency', tone: 'accent', note: 'store write quota' },
        { title: 'spatial.reproject', sub: 'prefetch 1, memory-capped', tone: 'warn', note: 'worker memory' },
        { title: 'spatial.join', sub: 'concurrency = connection budget', tone: 'bad', note: 'PostGIS connections' },
        { title: 'query.light', sub: 'prefetch 4, high concurrency', tone: 'ok', note: 'CPU cores' },
      ],
      arrows: false,
    },
    {
      kind: 'bars', id: 'celery-prefetch',
      title: 'What prefetch does to the slowest task in a mixed queue',
      desc: 'Wait time in seconds for a light query queued behind heavy work, at four prefetch settings, against a 5-second acceptable-wait line. With prefetch 1 a light task waits about 4 seconds. At prefetch 4 it waits 31, at prefetch 16 about 118, and on a single shared queue with default prefetch it waits over 240 seconds. The mechanism is that a worker reserves prefetched messages before it can process them, so a light task reserved behind three heavy reprojections waits for all of them regardless of how many idle workers exist elsewhere.',
      afterHeading: '### 5. Confirm isolation under load', skipBlocks: 1,
      unit: ' s', max: 280, threshold: 5, thresholdLabel: 'acceptable wait',
      series: [
        { label: 'separate queue, prefetch 1', value: 4, tone: 'ok' },
        { label: 'shared queue, prefetch 4', value: 31, tone: 'warn' },
        { label: 'shared queue, prefetch 16', value: 118, tone: 'bad' },
        { label: 'one queue, default prefetch', value: 243, tone: 'bad', note: 'head-of-line blocking' },
      ],
    },
  ],

  [`${S}/async-execution-for-heavy-spatial-queries/optimizing-async-execution-for-spatial-joins/index.md`]: [
    {
      kind: 'flow', id: 'join-filter',
      title: 'The order the join evaluates predicates, and why the cheap one has to come first',
      desc: 'A candidate feature pair is tested first by the index-backed bounding-box overlap, which compares four numbers and eliminates the overwhelming majority of pairs. Survivors are tested against the exact geometry predicate, whose cost scales with vertex counts. Only pairs passing both are materialized. The rail shows what defeats the ordering: a function wrapping the geometry column or a mismatched SRID forcing an on-the-fly transform makes the index unreachable, and the planner falls back to evaluating the exact predicate on every pair — at which point runtime scales with the product of both table sizes.',
      afterHeading: '### 3. Enforce bounding-box pre-filtering in the join', skipBlocks: 1,
      nodes: [
        { title: 'Bbox overlap', sub: 'index-backed, 4 numbers', tone: 'ok' },
        { title: 'Exact predicate', sub: 'ST_Intersects, vertex-bound', tone: 'warn' },
        { title: 'Materialized', sub: 'exactly-once', tone: 'brand', emphasis: true },
      ],
      edges: ['survivors only', 'true'],
      drops: [{ from: 0, label: 'index unreachable' }],
      terminal: { title: 'Full pairwise scan', sub: 'runtime = |A| × |B|', tone: 'bad' },
    },
    {
      kind: 'matrix', id: 'join-straddle',
      title: 'Two ways to handle a feature that crosses a partition edge, and why only one is exactly-once',
      desc: 'Deterministic ownership assigns each straddling feature to exactly one partition, chosen by a rule such as the partition containing its centroid, and gives neighbouring workers read-only access to a halo region. Processing in both partitions and deduplicating afterwards emits a result from each worker and relies on a deduplication step keyed differently from the join, which is where exactly-once quietly becomes at-least-once. The rows compare replay stability, result count and what happens when the deduplication key and the join key disagree.',
      afterHeading: '### 4. Guarantee exactly-once materialization', skipBlocks: 1,
      columns: [{ label: 'Deterministic owner', tone: 'ok' }, { label: 'Both + dedup', tone: 'bad' }],
      rows: [
        { label: 'Results emitted', cells: [{ text: 'one', tone: 'ok' }, { text: 'two, then filtered', tone: 'bad' }] },
        { label: 'Stable across replay', cells: [{ text: 'yes', tone: 'ok' }, { text: 'depends on timing', tone: 'bad' }] },
        { label: 'Needs a halo read', cells: ['yes', 'no'] },
        { label: 'Dedup key mismatch', cells: [{ text: 'not possible', tone: 'ok' }, { text: 'duplicate survives', tone: 'bad' }] },
      ],
    },
  ],

  [`${S}/async-execution-for-heavy-spatial-queries/tuning-redis-idempotency-cache-ttl-for-spatial-jobs/index.md`]: [
    {
      kind: 'bars', id: 'ttl-window',
      title: 'Choosing the TTL from measured job duration rather than from a round number',
      desc: 'Five candidate TTLs measured against the p99 job duration of 22 minutes, drawn as a dashed line. A 5-minute TTL expires before the p99 job finishes, so a retry starts a duplicate. 30 minutes clears the p99 with little margin. 60 minutes gives roughly 2.7 times the p99 and is the usual choice. 24 hours and 7 days both work for correctness but hold dead keys for orders of magnitude longer than any retry window, which is what pushes an idempotency store into eviction under memory pressure.',
      afterHeading: '### 2. Derive the TTL from measured job duration', skipBlocks: 1,
      unit: ' min', max: 200, threshold: 22, thresholdLabel: 'p99 job duration',
      series: [
        { label: 'TTL 5 min', value: 5, tone: 'bad', note: 'expires mid-job' },
        { label: 'TTL 30 min', value: 30, tone: 'warn', note: 'thin margin' },
        { label: 'TTL 60 min', value: 60, tone: 'ok', note: '≈2.7× p99' },
        { label: 'TTL 24 h', value: 180, tone: 'warn', note: 'dead keys accumulate' },
      ],
    },
    {
      kind: 'states', id: 'ttl-claim',
      title: 'The atomic claim, and the two states a duplicate submission can land in',
      desc: 'A submitted job derives a fingerprint from its normalized inputs and attempts an atomic SET NX EX against it. Winning the claim moves it to Running and then to Complete, with the result recorded against the key. Losing the claim means an identical job is already in flight, and the submitter attaches to it rather than starting a second. The return path shows the failure a sliding TTL introduces: a key refreshed on every retry never expires while retries continue, so a genuinely stuck job blocks its own resubmission indefinitely.',
      afterHeading: '### 3. Claim the job atomically with SET NX EX', skipBlocks: 1,
      states: [
        { label: 'Fingerprinted', sub: 'bbox · crs · params', tone: 'fill' },
        { label: 'Claim won', sub: 'SET NX EX', tone: 'ok' },
        { label: 'Running', sub: 'single execution', tone: 'brand' },
        { label: 'Complete', sub: 'result under key', tone: 'accent' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'key absent', tone: 'ok' },
        { from: 1, to: 2, label: 'executing', tone: 'brand' },
        { from: 2, to: 3, label: 'result stored', tone: 'accent' },
        { from: 1, to: 0, label: 'claim lost — attach to the in-flight job, never start a second', tone: 'warn', below: true },
        { from: 2, to: 0, label: 'sliding TTL: key never expires while retries continue, blocking resubmission', tone: 'bad', below: true },
      ],
    },
  ],

  [`${S}/cross-domain-routing-strategies/header-based-routing-for-spatial-domains/index.md`]: [
    {
      kind: 'flow', id: 'hbr-match',
      title: 'The four match conditions, evaluated as one exact rule rather than four fallbacks',
      desc: 'A request is matched on the owning-domain header, then on the CRS it requests, then on the tile matrix set, then against the frozen versioned routing table. All four are conditions of a single exact match, so a request satisfying three of them does not partially route. Each condition drops onto a rail giving a distinct status: 400 for an absent header, 404 for an unknown domain, 406 for an unsupported CRS. The distinct statuses are what let a client tell a typo from a coverage gap.',
      afterHeading: '### 2. Add CRS and tile-matrix-set constraints to the match', skipBlocks: 1,
      nodes: [
        { title: 'x-spatial-domain', sub: 'exact match', tone: 'brand' },
        { title: 'x-spatial-crs', sub: 'published by domain', tone: 'info' },
        { title: 'tile matrix set', sub: 'supported id', tone: 'accent' },
        { title: 'Domain backend', sub: 'deterministic', tone: 'ok', emphasis: true },
      ],
      edges: ['matched', 'supported', 'known'],
      drops: [
        { from: 0, label: '400 / 404' },
        { from: 1, label: '406 unsupported' },
        { from: 2, label: '404 unknown set' },
      ],
      terminal: { title: 'Distinct diagnostics', sub: 'typo vs coverage gap', tone: 'warn' },
    },
    {
      kind: 'sequence', id: 'hbr-spoof',
      title: 'Why the routing header must be rewritten at the edge, not trusted from the client',
      desc: 'A client sends a request carrying its own domain header. The edge does not trust it: it authenticates the caller, looks up the domains that identity is authorized for, and overwrites the header with the authorized value before any routing rule is evaluated. A client attempting to reach the cadastral domain by setting the header itself has that value discarded. Trusting the client-supplied header instead would make routing a client-controlled choice, which turns a routing key into an access-control bypass.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      actors: [
        { label: 'Client', tone: 'fill' },
        { label: 'Edge', tone: 'brand' },
        { label: 'Router', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'x-spatial-domain: cadastral', tone: 'bad', note: 'client-asserted' },
        { from: 1, to: 1, label: 'authenticate, look up authorization', tone: 'ok' },
        { from: 1, to: 2, label: 'header overwritten: logistics', tone: 'ok' },
        { from: 2, to: 0, label: 'served from the authorized domain', tone: 'ok' },
      ],
    },
  ],

  [`${S}/cross-domain-routing-strategies/weighted-traffic-shifting-for-spatial-domain-migration/index.md`]: [
    {
      kind: 'timeline', id: 'wts-ramp',
      title: 'The ramp, with a parity gate before every increase rather than only at the start',
      desc: 'Five stages of a weighted shift. The baseline is 100 percent old and 0 percent new. Geometry and CRS parity are validated before any traffic moves. A 5 percent canary runs until extent coverage, not merely elapsed time, crosses its threshold. Parity is re-validated, then the shift goes to 50 percent, re-validated again, and finally to 100 percent. Re-validating at each step is what catches a defect confined to an extent the previous step never served — which a percentage-based canary can easily miss, because tile traffic is heavily concentrated in a few metropolitan areas.',
      afterHeading: '### 3. Shift the canary slice to 5%', skipBlocks: 1,
      steps: [
        { label: '0% · baseline', sub: 'all traffic on old', tone: 'muted' },
        { label: 'parity gate', sub: 'geometry + CRS', tone: 'accent' },
        { label: '5% · canary', sub: 'until extent coverage', tone: 'brand' },
        { label: '50% · re-validated', sub: 'parity again', tone: 'info' },
        { label: '100% · cut over', sub: 'old kept warm', tone: 'ok' },
      ],
      axisLabel: 'Coverage of distinct extents gates each step, not elapsed time or percentage alone',
    },
    {
      kind: 'matrix', id: 'wts-parity',
      title: 'What the parity gate compares, and what a difference in each column means',
      desc: 'Four comparisons run between the old and new domains on the same request. Identical feature counts confirm the query reached the same data. Identical geometry within tolerance confirms the reprojection path matches. The same CRS in the response confirms the contract is honoured. Matching attribute sets confirm the schema survived migration. The final column distinguishes an intended difference — a declared, accepted correction such as a repaired topology — from an unintended one, which is the distinction a gate needs in order to keep enforcing parity everywhere else rather than being switched off.',
      afterHeading: '### 2. Validate geometry and CRS parity before the canary', skipBlocks: 1,
      columns: [{ label: 'Difference means', tone: 'warn' }, { label: 'If declared', tone: 'ok' }],
      rows: [
        { label: 'Feature count', cells: ['query reached different data', 'accepted within named extents'] },
        { label: 'Geometry (tolerance)', cells: ['reprojection path differs', 'accepted for a datum fix'] },
        { label: 'Response CRS', cells: [{ text: 'contract broken', tone: 'bad' }, { text: 'never acceptable', tone: 'bad' }] },
        { label: 'Attribute set', cells: ['schema drifted', 'accepted for a MAJOR bump'] },
      ],
    },
  ],

  [`${S}/domain-sync-protocols-for-spatial-data/configuring-domain-sync-for-real-time-spatial-feeds/index.md`]: [
    {
      kind: 'sequence', id: 'dsy-eos',
      title: 'Why the offset commit has to join the producer transaction',
      desc: 'A connector reads a source change, produces the record, and commits its consumer offset. When the offset commit is bound into the same transaction as the produce, either both happen or neither does, so a crash between them replays the source change rather than skipping it. The final exchange shows the alternative: committing the offset outside the transaction after a produce that has not yet been acknowledged loses the record entirely on a crash — a gap in the feed that no consumer can detect, because a missing record and a not-yet-delivered one look identical.',
      afterHeading: '### 2. Bind offset commits to the producer transaction', skipBlocks: 1,
      actors: [
        { label: 'Source', tone: 'muted' },
        { label: 'Connector', tone: 'brand' },
        { label: 'Broker', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'change captured', tone: 'muted' },
        { from: 1, to: 2, label: 'begin txn · produce record', tone: 'brand' },
        { from: 1, to: 2, label: 'offset commit inside the txn', tone: 'ok' },
        { from: 2, to: 1, label: 'both, or neither', tone: 'ok' },
        { from: 1, to: 2, label: 'offset committed outside → silent gap', tone: 'bad', note: 'undetectable by consumers' },
      ],
    },
    {
      kind: 'matrix', id: 'dsy-compat',
      title: 'What each schema-registry compatibility mode permits, and what it lets through',
      desc: 'Four compatibility modes compared on whether they permit adding an optional field, removing a field, and whether they check only against the previous version or against every earlier one. BACKWARD checks only the immediately previous schema, so a field removed in version two and re-added with a different type in version three passes every pairwise check while breaking a consumer reading version one. BACKWARD_TRANSITIVE checks against all earlier versions and closes that gap, which is why it is the mode a long-lived spatial feed needs.',
      afterHeading: '### 3. Validate the schema registry contract', skipBlocks: 1,
      columns: [{ label: 'Add optional', tone: 'brand' }, { label: 'Remove field', tone: 'warn' }, { label: 'Checks against', tone: 'accent' }],
      rows: [
        { label: 'NONE', cells: [{ text: 'yes', tone: 'ok' }, { text: 'yes', tone: 'bad' }, 'nothing'] },
        { label: 'BACKWARD', cells: [{ text: 'yes', tone: 'ok' }, { text: 'yes', tone: 'warn' }, 'previous only'] },
        { label: 'BACKWARD_TRANSITIVE', cells: [{ text: 'yes', tone: 'ok' }, { text: 'yes', tone: 'warn' }, { text: 'every earlier version', tone: 'ok' }] },
        { label: 'FULL_TRANSITIVE', cells: [{ text: 'yes', tone: 'ok' }, { text: 'no', tone: 'bad' }, 'every version, both ways'] },
      ],
    },
  ],

  [`${S}/fallback-chains-for-geocoding-services/building-fallback-chains-for-routing-apis/index.md`]: [
    {
      kind: 'bars', id: 'fbr-timeouts',
      title: 'How the per-try timeout has to divide into the global budget across a three-tier chain',
      desc: 'Four timing values against a 3000 millisecond global budget drawn as a dashed line. A per-try timeout of 800 milliseconds across three tiers consumes 2400, leaving 600 for connection setup and the response. Raising the per-try timeout to 1200 consumes 3600 and overruns the global budget, so the third tier is never actually attempted — the chain reports exhaustion without ever having tried its last option. The relationship is arithmetic: per-try times the number of tiers must leave headroom inside the global timeout, or the deepest tier is decorative.',
      afterHeading: '### 1. Define the tiered route table with timeout guardrails', skipBlocks: 1,
      unit: ' ms', max: 4200, threshold: 3000, thresholdLabel: 'global budget',
      series: [
        { label: 'per-try 800 × 3 tiers', value: 2400, tone: 'ok', note: '600 ms headroom' },
        { label: 'per-try 1000 × 3 tiers', value: 3000, tone: 'warn', note: 'no headroom' },
        { label: 'per-try 1200 × 3 tiers', value: 3600, tone: 'bad', note: 'tier 3 never tried' },
        { label: 'per-try 1500 × 3 tiers', value: 4500, tone: 'bad', note: 'tier 2 barely tried' },
      ],
    },
    {
      kind: 'flow', id: 'fbr-tiers',
      title: 'The chain, and the fact that every tier answers with its own provenance',
      desc: 'A routing request tries the primary provider, then a secondary on failure, then a cached or lower-resolution result as the last resort. Each tier that answers attaches its own provenance — which provider, which chain position, what match quality, and whether the answer is degraded. The rail shows the failure the provenance prevents: a chain that returns a secondary result indistinguishable from a primary one converts an availability incident into a correctness incident, discovered late by whoever acted on the coordinate.',
      afterHeading: '### 4. Wire telemetry to fallback-activation thresholds', skipBlocks: 1,
      nodes: [
        { title: 'Primary', sub: 'full precision', tone: 'ok' },
        { title: 'Secondary', sub: 'different reference data', tone: 'warn' },
        { title: 'Cached / coarse', sub: 'last resort', tone: 'accent' },
      ],
      edges: ['on failure', 'on failure'],
      drops: [
        { from: 1, label: 'unlabelled' },
        { from: 2, label: 'unlabelled' },
      ],
      terminal: { title: 'Correctness incident', sub: 'found late, by a consumer', tone: 'bad' },
    },
  ],

  [`${S}/fallback-chains-for-geocoding-services/circuit-breaker-tuning-for-geocoding-providers/index.md`]: [
    {
      kind: 'states', id: 'cb-states',
      title: 'The three breaker states, and the single probe that decides recovery',
      desc: 'A breaker begins Closed, passing all traffic. Consecutive server errors above the configured threshold trip it to Open, where every request fails fast without consuming a connection or a timeout. After the ejection interval it moves to Half-Open and admits exactly one probe request. A successful probe returns it to Closed; a failed probe returns it to Open for another interval. Admitting one probe rather than a percentage of traffic is what stops a still-failing provider from being handed a burst the moment its interval elapses.',
      afterHeading: '### 1. Set outlier detection on the primary geocoder', skipBlocks: 1,
      states: [
        { label: 'Closed', sub: 'all traffic passes', tone: 'ok' },
        { label: 'Open', sub: 'fail fast, no connection', tone: 'bad' },
        { label: 'Half-Open', sub: 'exactly one probe', tone: 'warn' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'consecutive 5xx ≥ threshold', tone: 'bad' },
        { from: 1, to: 2, label: 'ejection interval elapsed', tone: 'warn' },
        { from: 2, to: 0, label: 'probe succeeded — closed, full traffic resumes', tone: 'ok', below: true },
        { from: 2, to: 1, label: 'probe failed — reopened for another interval', tone: 'bad', below: true },
      ],
    },
    {
      kind: 'bars', id: 'cb-cost',
      title: 'What an open breaker saves per failed request',
      desc: 'Cost per request against a failing provider, in milliseconds, across four postures, with the 100 millisecond fail-fast reference drawn as a dashed line. With no breaker, each request consumes the full 2000 millisecond timeout and holds a connection for its duration. A breaker with too high a threshold still admits many such requests. A correctly tuned breaker fails fast in about 2 milliseconds. The saving is not merely latency: each avoided timeout is a connection slot returned to the pool, which is what stops one failing provider from exhausting the capacity every other provider shares.',
      afterHeading: '### 2. Cap the connection pool to bound the blast radius', skipBlocks: 1,
      unit: ' ms', max: 2400, threshold: 100, thresholdLabel: 'fail-fast target',
      series: [
        { label: 'no breaker', value: 2000, tone: 'bad', note: 'holds a connection' },
        { label: 'threshold too high', value: 1400, tone: 'bad' },
        { label: 'tuned, closed', value: 180, tone: 'warn', note: 'healthy path' },
        { label: 'tuned, open', value: 2, tone: 'ok', note: 'connection returned' },
      ],
    },
  ],

  [`${S}/fallback-chains-for-geocoding-services/configuring-exponential-backoff-for-nominatim-fallback/index.md`]: [
    {
      kind: 'bars', id: 'bo-jitter',
      title: 'Why full jitter and deterministic backoff behave differently under a synchronized failure',
      desc: 'Peak requests per second arriving at a recovering provider from 500 clients that all failed at the same moment, under four retry strategies, against a 200 requests-per-second capacity line. Immediate retry delivers 500. Fixed delay delivers the same 500, merely one second later, because every client waits the same interval. Deterministic exponential backoff still delivers 500 in a spike at each doubling. Full jitter spreads the same 500 retries uniformly across the window and peaks at about 62, which is the only one of the four the recovering provider can absorb.',
      afterHeading: '### 1. Implement full-jitter backoff in the client', skipBlocks: 1,
      unit: '/s', max: 600, threshold: 200, thresholdLabel: 'provider capacity',
      series: [
        { label: 'immediate retry', value: 500, tone: 'bad' },
        { label: 'fixed 1s delay', value: 500, tone: 'bad', note: 'same spike, later' },
        { label: 'exponential, no jitter', value: 500, tone: 'bad', note: 'spike per doubling' },
        { label: 'full jitter', value: 62, tone: 'ok', note: 'spread across the window' },
      ],
    },
    {
      kind: 'flow', id: 'bo-budget',
      title: 'Where the retry budget is owned, and what happens when two layers both retry',
      desc: 'A single retry owner is the workable arrangement: the client attempts once, the gateway owns the retry policy because it holds the outlier-detection state that says whether retrying is even sensible, and the total attempt budget stays inside the provider rate limit. The rail shows the multiplication that follows from two layers each retrying three times: nine requests reach the upstream from one client action, and a second such layer makes it twenty-seven — turning a partial outage into a self-inflicted load spike on a provider that is already struggling.',
      afterHeading: '### 3. Cap the retry budget at the Envoy gateway', skipBlocks: 1,
      nodes: [
        { title: 'Client', sub: 'attempts once', tone: 'muted' },
        { title: 'Gateway', sub: 'owns the retry policy', tone: 'brand' },
        { title: 'Provider', sub: 'within its rate limit', tone: 'ok', emphasis: true },
      ],
      edges: ['one attempt', 'budgeted retries'],
      drops: [{ from: 0, label: 'client also retries ×3' }],
      terminal: { title: '9 upstream requests', sub: 'from one client action', tone: 'bad' },
    },
  ],

  [`${S}/rate-limiting-spatial-api-traffic/token-bucket-limits-for-ogc-api-endpoints/index.md`]: [
    {
      kind: 'flow', id: 'tb-flow',
      title: 'How a request is priced, charged and answered by the bucket',
      desc: 'An OGC API request is priced by tile-pyramid depth, charged against the per-API-key bucket, and served if tokens remain. The bucket refills at a fixed interval independent of traffic. A request arriving with an empty bucket receives a 429 whose Retry-After is computed from the actual refill schedule rather than a constant, and the response reports tokens charged and remaining so the caller can pace itself rather than discovering the limit by being throttled.',
      afterHeading: '### 1. Attach a per-API-key token bucket to the OGC API route', skipBlocks: 1,
      nodes: [
        { title: 'Price by depth', sub: 'zoom → tokens', tone: 'brand' },
        { title: 'Charge bucket', sub: 'per API key', tone: 'accent' },
        { title: 'Served', sub: 'balance in headers', tone: 'ok', emphasis: true },
      ],
      edges: ['priced', 'tokens available'],
      drops: [{ from: 1, label: 'bucket empty' }],
      terminal: { title: '429 + real Retry-After', sub: 'from the refill schedule', tone: 'warn' },
    },
    {
      kind: 'bars', id: 'tb-weights',
      title: 'Token weight by zoom level, and the coverage that justifies it',
      desc: 'Token cost by tile zoom level, against the single-token baseline. A zoom-18 tile covers roughly one street corner and costs one token. Zoom-14 costs four, zoom-10 sixteen, zoom-6 forty and zoom-3 sixty-four. The weights track the area each tile covers and therefore the features the renderer must consider, which is why counting requests equally lets one client consume a continent of rendering work while another consumes a street corner, both perfectly within a requests-per-second limit.',
      afterHeading: '### 2. Weight requests by tile-pyramid depth', skipBlocks: 1,
      unit: ' tok', max: 80, threshold: 1, thresholdLabel: 'baseline',
      series: [
        { label: 'z18 · street corner', value: 1, tone: 'ok' },
        { label: 'z14 · neighbourhood', value: 4, tone: 'ok' },
        { label: 'z10 · city', value: 16, tone: 'brand' },
        { label: 'z6 · region', value: 40, tone: 'warn' },
        { label: 'z3 · continent', value: 64, tone: 'bad' },
      ],
    },
    {
      kind: 'matrix', id: 'tb-scope',
      title: 'Local versus global buckets, and what each gets wrong',
      desc: 'Two bucket scopes compared on four properties. A local bucket per gateway replica needs no coordination and adds no latency, but a client whose requests are spread across eight replicas gets roughly eight times its intended limit. A global bucket enforces the limit exactly at the cost of a lookup on every request and a dependency whose failure has to be handled — usually by failing open, which means a coordination outage silently removes the limit entirely.',
      afterHeading: '## Common Failure Modes & Fixes', skipBlocks: 1,
      columns: [{ label: 'Local per replica', tone: 'warn' }, { label: 'Global', tone: 'brand' }],
      rows: [
        { label: 'Enforces the limit', cells: [{ text: '≈ N× too high', tone: 'bad' }, { text: 'exactly', tone: 'ok' }] },
        { label: 'Added latency', cells: [{ text: 'none', tone: 'ok' }, 'one lookup'] },
        { label: 'Coordination outage', cells: [{ text: 'unaffected', tone: 'ok' }, { text: 'fails open, no limit', tone: 'bad' }] },
        { label: 'Right for', cells: ['coarse abuse control', 'contractual quotas'] },
      ],
    },
  ],

  [`${S}/schema-contracts-for-vectortile-data/enforcing-schema-contracts-for-geojson-and-shapefiles/index.md`]: [
    {
      kind: 'matrix', id: 'esc-formats',
      title: 'What each format lets a producer get wrong, and which check catches it',
      desc: 'Four defect classes across GeoJSON and Shapefile inputs, with the tool that detects each. A CRS mismatch is invisible in GeoJSON, whose specification fixes the coordinate reference system, and appears in a Shapefile as a projection sidecar disagreeing with the coordinates. Attribute drift shows up as unexpected JSON keys or as changed dbf column names and widths. Geometry type violations and invalid geometry are caught by JSON Schema and by OGR respectively. The final row is the one that needs both: a Shapefile field name silently truncated to ten characters, which no GeoJSON check would ever encounter.',
      afterHeading: '### 2. Verify Shapefile schema and geometry type with OGR', skipBlocks: 1,
      columns: [{ label: 'GeoJSON', tone: 'brand' }, { label: 'Shapefile', tone: 'accent' }, { label: 'Caught by', tone: 'ok' }],
      rows: [
        { label: 'CRS mismatch', cells: [{ text: 'fixed by spec', tone: 'ok' }, { text: '.prj vs coords', tone: 'bad' }, 'ogrinfo'] },
        { label: 'Attribute drift', cells: ['unexpected keys', '.dbf columns', 'pinned field map'] },
        { label: 'Wrong geometry type', cells: ['type field', 'layer geometry', 'JSON Schema / OGR'] },
        { label: 'Invalid geometry', cells: ['not detected', 'not detected', 'ST_IsValid'] },
        { label: 'Name truncation', cells: [{ text: 'n/a', tone: 'ok' }, { text: '10 chars', tone: 'bad' }, 'field-map compare'] },
      ],
    },
    {
      kind: 'flow', id: 'esc-exit',
      title: 'The gate\u2019s three exit codes, and why they are not interchangeable',
      desc: 'The validation gate runs schema, geometry and CRS checks and exits with one of three codes. Zero means the artifact conforms and publication proceeds. One means the artifact was read successfully and violates the contract, which is a producer problem and should block the pipeline. Two means the gate itself could not run — a missing file, an unreadable projection, a tool failure — which is a platform problem and must not be reported as a contract violation, or a broken validator silently becomes an approval.',
      afterHeading: '### 5. Wrap the gate in a deterministic CI/CD script', skipBlocks: 1,
      nodes: [
        { title: 'exit 0', sub: 'conforms', tone: 'ok' },
        { title: 'exit 1', sub: 'contract violated', tone: 'warn' },
        { title: 'exit 2', sub: 'gate could not run', tone: 'bad' },
      ],
      edges: ['producer fixes', 'platform fixes'],
      minGap: 90,
    },
  ],

  [`${S}/schema-contracts-for-vectortile-data/opa-vs-envoy-wasm-for-spatial-contract-validation/index.md`]: [
    {
      kind: 'quadrant', id: 'oew-fit',
      title: 'Where each option sits against change frequency and per-request cost sensitivity',
      desc: 'A two-axis map. The horizontal axis runs from rules that change rarely to rules tuned weekly; the vertical axis from cost-insensitive to hot-path cost-sensitive. A compiled WASM filter sits high and left: lowest per-request cost, but every change is a proxy configuration rollout. An OPA sidecar policy sits low and right: a bundle reload takes effect in seconds, at a slightly higher per-request cost. Running both sits high and right, paying two evaluation costs, and is justified only where a stable hot-path rule and a frequently-tuned rule genuinely coexist.',
      afterHeading: '## Decision Reference', skipBlocks: 2,
      size: 320,
      xAxis: { low: 'rules change rarely', high: 'rules tuned weekly', label: 'change frequency' },
      yAxis: { low: 'cost-insensitive', high: 'hot-path sensitive', label: 'per-request cost' },
      items: [
        { label: 'Envoy WASM', x: 0.2, y: 0.82, tone: 'brand' },
        { label: 'OPA sidecar', x: 0.8, y: 0.24, tone: 'ok' },
        { label: 'Both', x: 0.78, y: 0.8, tone: 'warn' },
      ],
    },
    {
      kind: 'bars', id: 'oew-latency',
      title: 'Added per-request latency, against the change cost each option carries',
      desc: 'Added p99 latency per request in milliseconds for four validation placements, against a 5 millisecond budget line. An in-process WASM filter adds about 0.4 milliseconds. An OPA sidecar over a local socket adds about 1.8. A remote OPA service adds about 12 and breaches the budget. No validation at all adds nothing and is included as the baseline the other three are paying for. The numbers matter less than their ordering: the difference between WASM and a local sidecar is small enough that policy reload speed usually decides, while a remote policy service is a different category.',
      afterHeading: '## Configuration Reference — Envoy WASM Filter', skipBlocks: 1,
      unit: ' ms', max: 15, threshold: 5, thresholdLabel: 'latency budget',
      series: [
        { label: 'no validation', value: 0, tone: 'bad', note: 'the baseline being paid for' },
        { label: 'WASM, in-process', value: 0.4, tone: 'ok', note: 'rollout to change' },
        { label: 'OPA, local socket', value: 1.8, tone: 'ok', note: 'bundle reload' },
        { label: 'OPA, remote service', value: 12, tone: 'bad', note: 'a network hop per request' },
      ],
    },
  ],

  [`${S}/zero-trust-security-for-spatial-endpoints/enforcing-mtls-between-spatial-domains/index.md`]: [
    {
      kind: 'states', id: 'mtls-migration',
      title: 'Migrating a namespace to STRICT without dropping in-flight traffic',
      desc: 'A namespace moves through three postures. It begins PERMISSIVE, accepting both plaintext and mutual TLS, which is where an un-migrated mesh sits. Sidecar injection is confirmed across every workload, and the telemetry is checked to show that all observed traffic is already mutually authenticated. Only then is STRICT applied, rejecting plaintext. The return path is the reason for the ordering: applying STRICT while any workload still lacks a sidecar breaks that workload immediately, and reverting to PERMISSIVE is the rollback.',
      afterHeading: '### 2. Apply STRICT PeerAuthentication to the domain namespace', skipBlocks: 1,
      states: [
        { label: 'PERMISSIVE', sub: 'plaintext + mTLS', tone: 'warn' },
        { label: 'Injection verified', sub: 'every workload', tone: 'brand' },
        { label: 'STRICT', sub: 'plaintext rejected', tone: 'ok' },
      ],
      transitions: [
        { from: 0, to: 1, label: 'sidecars confirmed', tone: 'brand' },
        { from: 1, to: 2, label: 'telemetry shows 100% mTLS', tone: 'ok' },
        { from: 2, to: 0, label: 'a workload without a sidecar breaks — revert to PERMISSIVE', tone: 'bad', below: true },
      ],
    },
    {
      kind: 'matrix', id: 'mtls-covers',
      title: 'What STRICT mTLS covers, and the three things it does not',
      desc: 'Six threats against whether mutual TLS alone addresses them. It prevents an unauthenticated workload connecting, a plaintext downgrade, and traffic interception inside the mesh. It does not prevent an authenticated workload reading a domain it should not, a stolen but valid token being used from inside the mesh, or a correctly authorized caller requesting an extent outside its scope. The three it misses are precisely the ones authorization policy and spatial scope exist to cover, which is why encryption alone produces a well-encrypted flat network.',
      afterHeading: '### 3. Require the mTLS identity in the AuthorizationPolicy', skipBlocks: 1,
      columns: [{ label: 'mTLS alone', tone: 'brand' }, { label: 'Needs', tone: 'accent' }],
      rows: [
        { label: 'Unauthenticated workload', cells: [{ text: 'prevented', tone: 'ok' }, '—'] },
        { label: 'Plaintext downgrade', cells: [{ text: 'prevented', tone: 'ok' }, '—'] },
        { label: 'In-mesh interception', cells: [{ text: 'prevented', tone: 'ok' }, '—'] },
        { label: 'Wrong domain read', cells: [{ text: 'not prevented', tone: 'bad' }, 'default-deny policy'] },
        { label: 'Stolen valid token', cells: [{ text: 'not prevented', tone: 'bad' }, 'workload identity binding'] },
        { label: 'Out-of-scope extent', cells: [{ text: 'not prevented', tone: 'bad' }, 'spatial scope policy'] },
      ],
    },
    {
      kind: 'sequence', id: 'mtls-verify',
      title: 'Proving a call was mutually authenticated rather than assumed to be',
      desc: 'An operator queries the sidecar telemetry for a specific connection and reads back the peer principal, the mutual TLS mode actually negotiated, and the certificate serial. A connection reporting a peer principal and mode MUTUAL is confirmed. A connection reporting no peer principal was served over plaintext under a PERMISSIVE policy, which is the case that looks identical from the application side and is why the posture is verified from telemetry rather than inferred from configuration.',
      afterHeading: '### 4. Confirm an authorized cross-domain call still succeeds', skipBlocks: 1,
      actors: [
        { label: 'Operator', tone: 'fill' },
        { label: 'Sidecar telemetry', tone: 'brand' },
        { label: 'Connection', tone: 'accent' },
      ],
      messages: [
        { from: 0, to: 1, label: 'query connection metadata', tone: 'brand' },
        { from: 1, to: 2, label: 'read peer principal', tone: 'accent' },
        { from: 2, to: 1, label: 'principal + mode MUTUAL', tone: 'ok' },
        { from: 1, to: 0, label: 'confirmed, with certificate serial', tone: 'ok' },
        { from: 1, to: 0, label: 'no principal → plaintext under PERMISSIVE', tone: 'bad', note: 'identical from the app side' },
      ],
    },
  ],
});

export default spec;

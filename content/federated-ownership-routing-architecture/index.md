# Federated Ownership & Routing Architecture

Enterprise geospatial infrastructure has historically relied on centralized GIS monoliths that create single points of failure, bottleneck spatial compute, and obscure data lineage. **Federated Ownership & Routing Architecture** dismantles this paradigm by aligning spatial data products with domain-driven boundaries while establishing a decentralized routing plane that governs discovery, access, and policy enforcement. This architecture builds directly on the [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) that define domain-aligned ownership; here the focus narrows to the connective tissue — how requests are resolved, validated, and steered across autonomous domains without reintroducing a central choke point. For data architects, platform engineers, GIS data stewards, and enterprise tech teams, it represents a structural shift from centralized control to federated accountability, spanning domain-aligned product ownership, standardized spatial contracts, policy-driven routing, and resilient topologies that scale across multi-cloud and hybrid estates.

*Figure — The routing control plane resolves each request to an isolated domain only after policy and contract checks pass.*

<svg viewBox="0 0 1200 380" role="img" aria-labelledby="route-title route-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:100%;height:auto;font-family:var(--font-sans,system-ui,sans-serif)">
  <title id="route-title">Federated request routing: gateway and control plane before domain dispatch</title>
  <desc id="route-desc">An untrusted consumer request enters an API gateway that performs protocol translation and rate limiting, then reaches a routing control plane that evaluates policy and topology. Requests whose contract is satisfied are dispatched to one of three isolated domains — cadastral in EPSG:32633, environmental in EPSG:4326, or logistics in EPSG:3857. A request that violates its declared contract is rejected at the boundary with a 400 or 403 diagnostic response and never reaches a domain node.</desc>
  <defs>
    <marker id="route-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="currentColor"></path>
    </marker>
    <marker id="route-arrow-rej" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="#e0644d"></path>
    </marker>
  </defs>
  <!-- dispatch arrows -->
  <g fill="none" stroke="currentColor" stroke-width="2" marker-end="url(#route-arrow)" opacity="0.7">
    <line x1="194" y1="190" x2="250" y2="190"></line>
    <line x1="440" y1="190" x2="500" y2="190"></line>
    <path d="M710,165 C750,120 760,70 790,53"></path>
    <path d="M710,182 C745,165 760,150 790,143"></path>
    <path d="M710,212 C745,222 760,228 790,233"></path>
  </g>
  <!-- reject arrow -->
  <g fill="none" stroke="#e0644d" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#route-arrow-rej)" opacity="0.85">
    <path d="M710,235 C745,280 760,310 790,329"></path>
  </g>
  <!-- Consumer -->
  <g>
    <rect x="24" y="150" width="170" height="80" rx="10" fill="#6a4a9c" fill-opacity="0.07" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="32" y="160" width="4" height="60" rx="2" fill="#6a4a9c"></rect>
    <text x="46" y="184" font-size="13" font-weight="600" fill="currentColor">Consumer request</text>
    <text x="46" y="206" font-size="10.5" fill="currentColor" opacity="0.78">untrusted by default</text>
  </g>
  <!-- API gateway -->
  <g>
    <rect x="250" y="150" width="190" height="80" rx="10" fill="#d99b27" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="258" y="160" width="4" height="60" rx="2" fill="#d99b27"></rect>
    <text x="272" y="178" font-size="13" font-weight="600" fill="currentColor">API gateway</text>
    <text x="272" y="198" font-size="10.5" fill="currentColor" opacity="0.78">protocol translation</text>
    <text x="272" y="214" font-size="10.5" fill="currentColor" opacity="0.78">rate limiting</text>
  </g>
  <!-- Routing control plane -->
  <g>
    <rect x="500" y="120" width="210" height="140" rx="12" fill="#156a73" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.30"></rect>
    <rect x="508" y="132" width="4" height="116" rx="2" fill="#156a73"></rect>
    <text x="522" y="160" font-size="13.5" font-weight="600" fill="currentColor">Routing control plane</text>
    <text x="522" y="186" font-size="10.5" fill="currentColor" opacity="0.80">policy + topology eval</text>
    <text x="522" y="204" font-size="10.5" fill="currentColor" opacity="0.80">deterministic dispatch</text>
    <text x="522" y="228" font-size="10.5" fill="currentColor" opacity="0.65">no direct domain access</text>
  </g>
  <!-- Cadastral domain -->
  <g>
    <rect x="790" y="20" width="200" height="66" rx="10" fill="#4b8b6a" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="798" y="30" width="4" height="46" rx="2" fill="#4b8b6a"></rect>
    <text x="812" y="46" font-size="12.5" font-weight="600" fill="currentColor">Cadastral domain</text>
    <text x="812" y="68" font-size="10.5" fill="currentColor" opacity="0.78">EPSG:32633</text>
  </g>
  <!-- Environmental domain -->
  <g>
    <rect x="790" y="110" width="200" height="66" rx="10" fill="#156a73" fill-opacity="0.10" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="798" y="120" width="4" height="46" rx="2" fill="#156a73"></rect>
    <text x="812" y="136" font-size="12.5" font-weight="600" fill="currentColor">Environmental domain</text>
    <text x="812" y="158" font-size="10.5" fill="currentColor" opacity="0.78">EPSG:4326</text>
  </g>
  <!-- Logistics domain -->
  <g>
    <rect x="790" y="200" width="200" height="66" rx="10" fill="#6a4a9c" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="798" y="210" width="4" height="46" rx="2" fill="#6a4a9c"></rect>
    <text x="812" y="226" font-size="12.5" font-weight="600" fill="currentColor">Logistics domain</text>
    <text x="812" y="248" font-size="10.5" fill="currentColor" opacity="0.78">EPSG:3857</text>
  </g>
  <!-- Reject -->
  <g>
    <rect x="790" y="296" width="200" height="66" rx="10" fill="#e0644d" fill-opacity="0.08" stroke="#e0644d" stroke-opacity="0.45" stroke-dasharray="5 4"></rect>
    <rect x="798" y="306" width="4" height="46" rx="2" fill="#e0644d"></rect>
    <text x="812" y="322" font-size="12.5" font-weight="600" fill="currentColor">Reject at boundary</text>
    <text x="812" y="344" font-size="10.5" fill="currentColor" opacity="0.80">400 / 403 + diagnostic</text>
  </g>
  <!-- Legend -->
  <g font-size="10.5" fill="currentColor">
    <line x1="500" y1="320" x2="528" y2="320" stroke="currentColor" stroke-width="2" opacity="0.7"></line>
    <text x="534" y="324" opacity="0.85">contract satisfied &#8594; domain dispatch</text>
    <line x1="500" y1="344" x2="528" y2="344" stroke="#e0644d" stroke-width="2" stroke-dasharray="5 4"></line>
    <text x="534" y="348" opacity="0.85">contract violation &#8594; reject</text>
  </g>
</svg>

The diagram captures the cardinal rule of this architecture: no consumer ever reaches a domain node directly. Every request passes through an ingress gateway that normalizes protocols, then through a routing control plane that consults domain topology and policy before dispatch. A request that violates its declared contract is rejected at the boundary with a diagnostic response rather than propagated into a domain where it would corrupt state or leak data across jurisdictional lines.

## Domain-Driven Design & Boundary Definition

Domain-Driven Design (DDD) provides the conceptual framework for decomposing monolithic spatial platforms into explicit bounded contexts. In a geospatial data mesh, each domain owns its spatial data products end-to-end: ingestion, transformation, indexing, publication, and lifecycle management. Federated ownership mandates that domain teams define service-level objectives (SLOs), enforce quality gates, and expose standardized interfaces without relying on a central GIS administration layer. The boundary-mapping discipline itself is detailed in [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/); this section concentrates on how those boundaries are *enforced at routing time* rather than how they are drawn.

Defining bounded contexts in geospatial systems requires explicit delineation of data semantics, coordinate reference systems (CRS), topology rules, and rendering requirements. Domains should be partitioned by business capability and spatial granularity: cadastral management, environmental monitoring, logistics routing, urban planning, and asset tracking each represent distinct contexts with divergent update frequencies, precision tolerances, and consumer profiles. A cadastral domain may publish parcel geometries at survey-grade precision in a projected CRS such as `EPSG:32633`, refreshed on a quarterly cadence, while an environmental domain streams sensor observations in `EPSG:4326` at sub-minute intervals. Forcing both through a single schema or a shared geodatabase guarantees contention; isolating them behind contracts allows each to evolve independently.

Interoperability across these boundaries is enforced through strict schema validation, policy-as-code, and namespace isolation. When a request crosses a domain boundary it must satisfy explicit contract assertions before execution is permitted — a discipline formalized by [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/). This prevents projection mismatches, topology violations, and the implicit coupling that historically plagues federated GIS deployments. The routing plane treats a domain boundary as a trust boundary: traffic that originates outside a domain is untrusted by default and must present verifiable credentials and a satisfiable contract before it is admitted.

The unit of ownership is the spatial data product, not the table or the file. A product encapsulates its geometry, its attribute dictionary, its CRS lineage, its quality metrics, and its published access contract. Domain teams version products independently and advertise capabilities through a federated catalog rather than a centrally curated registry, so the addition of a new domain never requires a coordinated change to a shared schema. This is what allows ownership to genuinely federate: each team can deploy, scale, and deprecate its products on its own cadence, and the routing plane absorbs the resulting topological churn.

## Core Concepts & Specifications

A federated routing architecture is only as reliable as the precision of the vocabulary it enforces. The following terms recur throughout every domain contract and routing policy on this site.

| Concept | Definition | Spatial implication |
| --- | --- | --- |
| Domain boundary | A bounded context that owns a set of spatial products end-to-end | Encapsulates CRS, topology rules, update cadence; crossed only via published contracts |
| Routing control plane | The decision layer that resolves a request to an authoritative domain node | Evaluates spatial predicates, residency flags, and SLA tier before dispatch |
| Spatial contract | A versioned producer–consumer agreement on geometry, attributes, and CRS | Validated at the boundary; rejects malformed or ambiguous payloads |
| Idempotency key | A deterministic identifier for a spatial mutation | Guarantees retries converge to the same geometry state |
| Residency flag | A jurisdictional constraint attached to a domain or product | Forces routing to compliant compute and storage regions |
| Topology assertion | A runtime check of OGC Simple Features validity | Blocks self-intersecting or non-closed geometries at ingress |

CRS conventions are non-negotiable and site-wide. Geographic interchange uses `EPSG:4326`; web-mercator tiling uses `EPSG:3857`; survey-grade projected work for the cadastral and engineering domains uses UTM zones such as `EPSG:32633`. Every product advertises its native CRS in its manifest, and the routing plane refuses to silently reproject across domains — a consumer requesting a CRS the product does not publish receives an explicit `406` rather than a degraded approximation. Versioned product identifiers encode the CRS and resolution inline, following the convention `v1.2.0-crs:EPSG:4326-res:10m`, so that a cache key, an audit record, and a contract assertion all reference the same immutable artifact.

Data-format contracts pin the wire representation as tightly as the geometry. Raster products are distributed as Cloud Optimized GeoTIFF to support HTTP range reads and partial-window access; columnar feature products use GeoParquet for predicate-pushdown queries; 3D scene products use 3D Tiles; and request/response semantics align with the [OGC API - Features specification](https://ogcapi.ogc.org/features/), which standardizes RESTful spatial data exchange while preserving domain autonomy. By treating these formats as contract terms rather than implementation details, the routing plane can negotiate content type at the boundary and reject any producer that drifts from its published surface. Ingress dispatch is keyed on domain-scoped routing headers such as `X-Spatial-Domain-Id` and `X-Data-Mesh-Context`, which the gateway injects and the control plane evaluates against the live topology — the mechanics of which are covered in [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/).

<svg viewBox="0 0 1120 470" role="img" aria-labelledby="stack-title stack-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:100%;height:auto;font-family:var(--font-sans,system-ui,sans-serif)">
  <title id="stack-title">Federated routing reference stack with the contract boundary terms</title>
  <desc id="stack-desc">A request descends five layers: the consumer issues a spatial query as untrusted traffic; the ingress gateway performs protocol translation, rate limiting and header injection; the routing control plane resolves topology and selects a deterministic path; the policy engine running OPA and Rego evaluates entitlements, residency and contract assertions; and below the trust and contract boundary sit the domain spatial products owned end to end. The contract boundary pins the wire terms every product must honour: geographic interchange in EPSG:4326, web-mercator tiling in EPSG:3857 and survey-grade EPSG:32633, Cloud Optimized GeoTIFF for raster, GeoParquet for vector, 3D Tiles for scenes, and OGC API - Features for request and response semantics.</desc>
  <defs>
    <marker id="stack-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="currentColor"></path>
    </marker>
  </defs>
  <!-- descend arrows -->
  <g fill="none" stroke="currentColor" stroke-width="2" marker-end="url(#stack-arrow)" opacity="0.65">
    <line x1="370" y1="84" x2="370" y2="98"></line>
    <line x1="370" y1="158" x2="370" y2="172"></line>
    <line x1="370" y1="232" x2="370" y2="246"></line>
    <line x1="370" y1="306" x2="370" y2="336"></line>
  </g>
  <!-- Consumer -->
  <g>
    <rect x="40" y="24" width="660" height="60" rx="10" fill="#6a4a9c" fill-opacity="0.07" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="34" width="4" height="40" rx="2" fill="#6a4a9c"></rect>
    <text x="66" y="50" font-size="13.5" font-weight="600" fill="currentColor">Consumer</text>
    <text x="66" y="70" font-size="10.5" fill="currentColor" opacity="0.78">spatial query &#183; untrusted by default</text>
  </g>
  <!-- Ingress gateway -->
  <g>
    <rect x="40" y="98" width="660" height="60" rx="10" fill="#d99b27" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="108" width="4" height="40" rx="2" fill="#d99b27"></rect>
    <text x="66" y="124" font-size="13.5" font-weight="600" fill="currentColor">Ingress gateway</text>
    <text x="66" y="144" font-size="10.5" fill="currentColor" opacity="0.78">protocol translation &#183; rate limiting &#183; header injection</text>
  </g>
  <!-- Routing control plane -->
  <g>
    <rect x="40" y="172" width="660" height="60" rx="10" fill="#156a73" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="182" width="4" height="40" rx="2" fill="#156a73"></rect>
    <text x="66" y="198" font-size="13.5" font-weight="600" fill="currentColor">Routing control plane</text>
    <text x="66" y="218" font-size="10.5" fill="currentColor" opacity="0.78">topology resolution &#183; deterministic path selection</text>
  </g>
  <!-- Policy engine -->
  <g>
    <rect x="40" y="246" width="660" height="60" rx="10" fill="#e0644d" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="256" width="4" height="40" rx="2" fill="#e0644d"></rect>
    <text x="66" y="272" font-size="13.5" font-weight="600" fill="currentColor">Policy engine (OPA / Rego)</text>
    <text x="66" y="292" font-size="10.5" fill="currentColor" opacity="0.78">entitlements &#183; residency &#183; contract assertions</text>
  </g>
  <!-- contract boundary line -->
  <g>
    <line x1="40" y1="322" x2="700" y2="322" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.55"></line>
    <text x="48" y="316" font-size="10.5" font-style="italic" fill="currentColor" opacity="0.75">trust &amp; contract boundary</text>
    <path d="M700,322 C720,322 724,326 740,330" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.55"></path>
  </g>
  <!-- Domain products -->
  <g>
    <rect x="40" y="336" width="660" height="60" rx="10" fill="#4b8b6a" fill-opacity="0.10" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="346" width="4" height="40" rx="2" fill="#4b8b6a"></rect>
    <text x="66" y="362" font-size="13.5" font-weight="600" fill="currentColor">Domain spatial products</text>
    <text x="66" y="382" font-size="10.5" fill="currentColor" opacity="0.78">cadastral &#183; environmental &#183; logistics &#8212; owned end-to-end</text>
  </g>
  <!-- Contract terms callout -->
  <g>
    <rect x="740" y="300" width="340" height="152" rx="10" fill="currentColor" fill-opacity="0.04" stroke="currentColor" stroke-opacity="0.30"></rect>
    <text x="758" y="324" font-size="12.5" font-weight="600" fill="currentColor">Contract boundary &#8212; pinned terms</text>
    <text x="758" y="350" font-size="10.5" fill="currentColor" opacity="0.82">CRS &#160;&#160;EPSG:4326 &#183; EPSG:3857 &#183; EPSG:32633</text>
    <text x="758" y="372" font-size="10.5" fill="currentColor" opacity="0.82">Raster &#160;&#160;Cloud Optimized GeoTIFF</text>
    <text x="758" y="394" font-size="10.5" fill="currentColor" opacity="0.82">Vector &#160;&#160;GeoParquet</text>
    <text x="758" y="416" font-size="10.5" fill="currentColor" opacity="0.82">Scene &#160;&#160;3D Tiles</text>
    <text x="758" y="438" font-size="10.5" fill="currentColor" opacity="0.82">API &#160;&#160;OGC API - Features</text>
  </g>
</svg>

## Platform Engineering Patterns

The routing plane operates as the connective tissue between isolated spatial domains. Rather than hardcoding service endpoints or embedding spatial logic into monolithic APIs, it dynamically resolves requests based on domain topology, policy constraints, and workload characteristics. [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) detail how request brokers evaluate spatial predicates, consumer entitlements, and data-residency requirements before dispatching traffic to the appropriate domain node. Deterministic path selection — consistent hashing over domain identifiers, geographic affinity, and SLA-tier alignment — keeps traffic distribution predictable and prevents cache thrash under load.

At the ingress layer, [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) handles protocol translation, request normalization, and rate limiting across heterogeneous backends — PostGIS, cloud-native object stores, vector tile servers, and OGC-compliant feature services. The gateway enforces routing policies declaratively, enabling independent deployment cycles and compute elasticity tailored to each domain's spatial workload rather than to a one-size-fits-all compute tier.

Spatial workloads are inherently compute-intensive and prone to transient network failures, so platform engineers must design ingestion pipelines and query paths around idempotent implementation patterns. Every spatial mutation — a topology update, an attribute enrichment, a tile regeneration — must be keyed to a deterministic request identifier and support safe retries without side effects. State reconciliation relies on append-only event sourcing combined with versioned spatial snapshots, so that duplicate requests converge to the same final geometry state regardless of how many times a worker replays them. Infrastructure is provisioned declaratively: routing policies, schema contracts, and idempotency keys are versioned as code alongside the application, never hand-configured in a console.

For heavy analytical operations — spatial joins, raster mosaicking, network analysis — synchronous execution introduces unacceptable tail latency. [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) decouples request submission from result retrieval using distributed job queues, checkpointed compute stages, and idempotent worker nodes; the routing plane returns `202 Accepted` with a job handle and the consumer polls for completion. When real-time geocoding or address-normalization services degrade, [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) provide deterministic degradation paths, routing requests to secondary providers while preserving coordinate-accuracy guarantees and audit trails. The discipline is the same throughout: stateless processing, exactly-once semantics, and immutable artifacts mean the routing plane can retry, reroute, or shed load without ever corrupting a domain's authoritative geometry.

## Metadata, Cataloging & Federated Discovery

Routing decisions are only as good as the metadata the control plane can query. Federated discovery requires that every domain register a schema-validated manifest describing its products — spatial extent, native CRS, lineage, quality metrics, supported formats, and the access contract — into a federated catalog rather than a centrally maintained inventory. The cataloging discipline is specified in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/); the routing plane consumes that same metadata at request time to resolve a consumer's query to the authoritative node without a human in the loop.

Manifests are OGC-aligned and machine-readable. Each entry advertises bounding-box coverage, temporal validity, the product's versioned identifier (`v1.2.0-crs:EPSG:4326-res:10m`), and the residency flags that constrain where the product may be served. Because the catalog is federated, a new domain becomes discoverable the moment it publishes its manifest — no central curation step gates its availability. The control plane caches the resolved topology and invalidates it on an event-driven basis, triggered by ownership-registry updates or schema-contract version bumps, so that discovery stays consistent with the live state of the mesh rather than drifting behind a batch refresh.

Discovery and routing reinforce one another. A consumer issues a spatial query — a bounding-box intersection, a nearest-neighbour lookup, a temporal slice — and the catalog returns the set of products whose extent, CRS, and contract satisfy it. The routing plane then steers the request to the owning domain over mutually authenticated transport, attaching the resolved contract version so the producer can reject any mismatch. This closes the loop: metadata governs which domains *can* answer a request, policy governs whether the consumer *may*, and the routing plane executes the resulting decision deterministically.

## Governance, Lifecycle & SLA Baselines

Governance in a federated mesh cannot rely on centralized approval gates without recreating the bottleneck the architecture exists to remove. Instead, policy-as-code embedded in the routing and ingress layers enforces entitlements, residency, accuracy thresholds, and PII-redaction rules before a request is admitted or a product is published. An OPA/Rego policy evaluates the request's headers, the consumer's entitlements, and the target product's contract, returning an allow/deny decision the gateway enforces; the decision and its inputs are written to an append-only audit log with cryptographic lineage, so every cross-domain access is reconstructable for compliance review. Federated governance councils set baseline standards, while domain teams retain autonomy over implementation — compliance scales with policy code, not with headcount.

Every spatial product advertises an explicit lifecycle state, and the routing plane treats that state as a first-class routing input. Experimental products are reachable only by entitled internal consumers; deprecated products continue to resolve but emit a sunset header; archived products are removed from the live topology and served, if at all, from cold storage. The detailed state-transition rules are owned by [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/); the routing-relevant summary is below.

| Lifecycle state | Routing behaviour | Retention & SLA posture |
| --- | --- | --- |
| Experimental | Resolves only for entitled internal consumers; excluded from public catalog | No availability guarantee; may change schema without notice |
| Production | Fully routable; backed by published SLA tier | Versioned, backward-compatible changes only; full SLA enforcement |
| Deprecated | Resolves with a sunset header and migration pointer | Frozen schema; SLA maintained through the deprecation window |
| Archived | Removed from live topology; cold-storage retrieval only | Lineage retained for audit; no latency guarantee |

Resilience is the other half of governance. A federated mesh must tolerate partial failures without cascading degradation, so each domain owns the availability of its products while the routing plane orchestrates graceful degradation and recovery. Cross-domain synchronization relies on deterministic, event-driven propagation rather than batch ETL: [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/) govern how topology updates, attribute changes, and index rebuilds propagate, enforcing exactly-once delivery, conflict resolution via vector clocks, and automatic backpressure when downstream consumers fall behind. Combined with immutable storage and cryptographic lineage, this ensures federated ownership never compromises auditability or regulatory compliance.

SLA baselines make the architecture measurable. The routing plane and its dependencies are held to deterministic targets, with alert thresholds wired to the observability pipeline and explicit remediation actions owned by the platform team.

| Metric | Target | Alert threshold | Remediation action |
| --- | --- | --- | --- |
| Routing decision latency (p99) | `< 10ms` | `> 25ms` for 5 min | Scale control-plane replicas; warm topology cache |
| Contract validation overhead (p99) | `< 5ms` | `> 15ms` for 5 min | Profile policy bundle; precompile Rego |
| Async job submission (p99) | `< 50ms` | `> 120ms` for 5 min | Expand queue workers; check broker backpressure |
| Registry / topology sync drift | `< 2s` | `> 10s` | Force catalog reconciliation; inspect event lag |
| Topology validation failure rate | `< 0.1%` | `> 1%` over 15 min | Quarantine producer; alert owning domain team |
| Cross-domain availability | `99.95%` | `< 99.9%` rolling 1h | Engage domain failover; shed non-critical load |

Observability pipelines must emit spatial-specific telemetry — query bounding-box coverage, CRS-transformation latency, tile-cache hit ratios, and topology-validation failure rates — so that an SLA breach maps to a concrete domain and product rather than an opaque platform-wide alert.

## Conclusion

Federated Ownership & Routing Architecture is the operational expression of the data-mesh principle applied to spatial infrastructure: dismantle the GIS monolith, push ownership to the domains that understand the data, and let a thin, policy-driven routing plane resolve the resulting complexity at request time. By enforcing domain isolation as a trust boundary, pinning CRS and format contracts as first-class terms, designing every pipeline around idempotent execution, and wiring governance and SLA enforcement directly into the routing path, enterprises gain a spatial platform that scales elastically, preserves strict data lineage, and degrades gracefully under partial failure. The destination is not a smaller monolith but a genuinely federated estate where adding a domain is a local act, and where interoperability is guaranteed by contract rather than by central coordination.

## Related

- [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) — the parent paradigm and domain-ownership model this architecture builds on
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — request brokering, headers, and deterministic path selection
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — ingress protocol translation and rate limiting
- [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — versioned producer–consumer contract enforcement
- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) and [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) — resilient execution patterns
- [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/) — event-driven cross-domain propagation
- [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) and [Rate Limiting Spatial API Traffic](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/) — mTLS identity and quota enforcement at the ingress
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — SLA monitoring, autoscaling, and distributed tracing for the services this control plane fronts

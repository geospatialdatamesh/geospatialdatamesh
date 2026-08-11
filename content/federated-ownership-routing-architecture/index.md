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
      <path d="M0,0 L10,5 L0,10 z" fill="var(--c-coral)"></path>
    </marker>
  </defs>
  <rect x="0" y="0" width="1200" height="380" fill="var(--c-bg)"/>
  <!-- dispatch arrows -->
  <g fill="none" stroke="currentColor" stroke-width="2" marker-end="url(#route-arrow)" opacity="0.7">
    <line x1="194" y1="190" x2="250" y2="190"></line>
    <line x1="440" y1="190" x2="500" y2="190"></line>
    <path d="M710,165 C750,120 760,70 790,53"></path>
    <path d="M710,182 C745,165 760,150 790,143"></path>
    <path d="M710,212 C745,222 760,228 790,233"></path>
  </g>
  <!-- reject arrow -->
  <g fill="none" stroke="var(--c-coral)" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#route-arrow-rej)" opacity="0.85">
    <path d="M710,235 C745,280 760,310 790,329"></path>
  </g>
  <!-- Consumer -->
  <g>
    <rect x="24" y="150" width="170" height="80" rx="10" fill="var(--c-violet-soft)" fill-opacity="0.07" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="32" y="160" width="4" height="60" rx="2" fill="var(--c-violet-soft)"></rect>
    <text x="46" y="184" font-size="13" font-weight="600" fill="currentColor">Consumer request</text>
    <text x="46" y="206" font-size="10.5" fill="currentColor" opacity="0.78">untrusted by default</text>
  </g>
  <!-- API gateway -->
  <g>
    <rect x="250" y="150" width="190" height="80" rx="10" fill="var(--c-gold)" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="258" y="160" width="4" height="60" rx="2" fill="var(--c-gold)"></rect>
    <text x="272" y="178" font-size="13" font-weight="600" fill="currentColor">API gateway</text>
    <text x="272" y="198" font-size="10.5" fill="currentColor" opacity="0.78">protocol translation</text>
    <text x="272" y="214" font-size="10.5" fill="currentColor" opacity="0.78">rate limiting</text>
  </g>
  <!-- Routing control plane -->
  <g>
    <rect x="500" y="120" width="210" height="140" rx="12" fill="var(--c-teal-text)" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.30"></rect>
    <rect x="508" y="132" width="4" height="116" rx="2" fill="var(--c-teal-text)"></rect>
    <text x="522" y="160" font-size="13.5" font-weight="600" fill="currentColor">Routing control plane</text>
    <text x="522" y="186" font-size="10.5" fill="currentColor" opacity="0.80">policy + topology eval</text>
    <text x="522" y="204" font-size="10.5" fill="currentColor" opacity="0.80">deterministic dispatch</text>
    <text x="522" y="228" font-size="10.5" fill="currentColor" opacity="0.65">no direct domain access</text>
  </g>
  <!-- Cadastral domain -->
  <g>
    <rect x="790" y="20" width="200" height="66" rx="10" fill="var(--c-sage)" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="798" y="30" width="4" height="46" rx="2" fill="var(--c-sage)"></rect>
    <text x="812" y="46" font-size="12.5" font-weight="600" fill="currentColor">Cadastral domain</text>
    <text x="812" y="68" font-size="10.5" fill="currentColor" opacity="0.78">EPSG:32633</text>
  </g>
  <!-- Environmental domain -->
  <g>
    <rect x="790" y="110" width="200" height="66" rx="10" fill="var(--c-teal-text)" fill-opacity="0.10" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="798" y="120" width="4" height="46" rx="2" fill="var(--c-teal-text)"></rect>
    <text x="812" y="136" font-size="12.5" font-weight="600" fill="currentColor">Environmental domain</text>
    <text x="812" y="158" font-size="10.5" fill="currentColor" opacity="0.78">EPSG:4326</text>
  </g>
  <!-- Logistics domain -->
  <g>
    <rect x="790" y="200" width="200" height="66" rx="10" fill="var(--c-violet-soft)" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="798" y="210" width="4" height="46" rx="2" fill="var(--c-violet-soft)"></rect>
    <text x="812" y="226" font-size="12.5" font-weight="600" fill="currentColor">Logistics domain</text>
    <text x="812" y="248" font-size="10.5" fill="currentColor" opacity="0.78">EPSG:3857</text>
  </g>
  <!-- Reject -->
  <g>
    <rect x="790" y="296" width="200" height="66" rx="10" fill="var(--c-coral)" fill-opacity="0.08" stroke="var(--c-coral)" stroke-opacity="0.45" stroke-dasharray="5 4"></rect>
    <rect x="798" y="306" width="4" height="46" rx="2" fill="var(--c-coral)"></rect>
    <text x="812" y="322" font-size="12.5" font-weight="600" fill="currentColor">Reject at boundary</text>
    <text x="812" y="344" font-size="10.5" fill="currentColor" opacity="0.80">400 / 403 + diagnostic</text>
  </g>
  <!-- Legend -->
  <g font-size="10.5" fill="currentColor">
    <line x1="500" y1="320" x2="528" y2="320" stroke="currentColor" stroke-width="2" opacity="0.7"></line>
    <text x="534" y="324" opacity="0.85">contract satisfied &#8594; domain dispatch</text>
    <line x1="500" y1="344" x2="528" y2="344" stroke="var(--c-coral)" stroke-width="2" stroke-dasharray="5 4"></line>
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
  <rect x="0" y="0" width="1120" height="470" fill="var(--c-bg)"/>
  <!-- descend arrows -->
  <g fill="none" stroke="currentColor" stroke-width="2" marker-end="url(#stack-arrow)" opacity="0.65">
    <line x1="370" y1="84" x2="370" y2="98"></line>
    <line x1="370" y1="158" x2="370" y2="172"></line>
    <line x1="370" y1="232" x2="370" y2="246"></line>
    <line x1="370" y1="306" x2="370" y2="336"></line>
  </g>
  <!-- Consumer -->
  <g>
    <rect x="40" y="24" width="660" height="60" rx="10" fill="var(--c-violet-soft)" fill-opacity="0.07" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="34" width="4" height="40" rx="2" fill="var(--c-violet-soft)"></rect>
    <text x="66" y="50" font-size="13.5" font-weight="600" fill="currentColor">Consumer</text>
    <text x="66" y="70" font-size="10.5" fill="currentColor" opacity="0.78">spatial query &#183; untrusted by default</text>
  </g>
  <!-- Ingress gateway -->
  <g>
    <rect x="40" y="98" width="660" height="60" rx="10" fill="var(--c-gold)" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="108" width="4" height="40" rx="2" fill="var(--c-gold)"></rect>
    <text x="66" y="124" font-size="13.5" font-weight="600" fill="currentColor">Ingress gateway</text>
    <text x="66" y="144" font-size="10.5" fill="currentColor" opacity="0.78">protocol translation &#183; rate limiting &#183; header injection</text>
  </g>
  <!-- Routing control plane -->
  <g>
    <rect x="40" y="172" width="660" height="60" rx="10" fill="var(--c-teal-text)" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="182" width="4" height="40" rx="2" fill="var(--c-teal-text)"></rect>
    <text x="66" y="198" font-size="13.5" font-weight="600" fill="currentColor">Routing control plane</text>
    <text x="66" y="218" font-size="10.5" fill="currentColor" opacity="0.78">topology resolution &#183; deterministic path selection</text>
  </g>
  <!-- Policy engine -->
  <g>
    <rect x="40" y="246" width="660" height="60" rx="10" fill="var(--c-coral)" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="256" width="4" height="40" rx="2" fill="var(--c-coral)"></rect>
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
    <rect x="40" y="336" width="660" height="60" rx="10" fill="var(--c-sage)" fill-opacity="0.10" stroke="currentColor" stroke-opacity="0.22"></rect>
    <rect x="50" y="346" width="4" height="40" rx="2" fill="var(--c-sage)"></rect>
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

## The Routing Decision Order

The routing plane does not evaluate its checks in an arbitrary sequence. The order is a design decision with security, cost, and diagnosability consequences, and getting it wrong is one of the more expensive mistakes available in a federated estate.

The rule is **cheapest rejection first, and never leak information a caller has not earned**. Identity is verified before anything else, because every subsequent check either consumes the caller's identity or would leak topology to an unauthenticated party. Contract validation comes next and is deliberately placed before domain resolution: a request whose declared CRS, geometry type, or attribute set is malformed is rejected without the routing plane ever revealing which domain would have served it. Residency is evaluated third, because a jurisdictional constraint can eliminate candidate nodes entirely and there is no point ranking nodes that are not lawful choices. Only then does the plane resolve the spatial predicate to an authoritative domain node, apply the SLA tier to pick among healthy replicas, and dispatch.

<svg viewBox="-11.7 -12 1177.73 224.9" role="img" aria-labelledby="fed-decision-order-t fed-decision-order-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fed-decision-order-t">The six routing checks in evaluation order, with the status each one rejects on</title><desc id="fed-decision-order-d">A request passes through six gates left to right. Identity and credential first, then contract assertion, then residency constraint, then domain resolution, then SLA tier and replica health, then rate and quota, before dispatch to the owning domain node. Four of the gates drop onto a shared rejection rail labelled 403 unauthenticated, 422 malformed contract, 451 residency denied and 429 quota exhausted, which terminates in a single diagnostic response. The ordering means an unauthenticated caller is rejected before any gate reveals which domain owns the requested extent, and quota is charged against the resolved domain rather than the estate as a whole.</desc><defs><marker id="fed-decision-order-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="fed-decision-order-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="1177.73" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Identity</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">mTLS · token</text><rect x="172.47" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="230.47" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Contract</text><text x="230.47" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">CRS · geometry</text><rect x="334.47" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="392.47" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Residency</text><text x="392.47" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">jurisdiction</text><rect x="498.08" y="0" width="123.2" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="559.67" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Domain resolve</text><text x="559.67" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">spatial predicate</text><rect x="669.67" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="727.67" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">SLA &amp; health</text><text x="727.67" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">replica choice</text><rect x="840.85" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="898.85" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Rate &amp; quota</text><text x="898.85" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">per domain</text><rect x="1038.03" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="1096.03" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Domain node</text><text x="1096.03" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">dispatch</text><line x1="120" y1="33" x2="168.47" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fed-decision-order-a-muted)"/><text x="144.24" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">verified</text><line x1="292.47" y1="33" x2="330.47" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fed-decision-order-a-muted)"/><text x="311.47" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">valid</text><line x1="454.47" y1="33" x2="494.08" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fed-decision-order-a-muted)"/><text x="474.27" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">lawful</text><line x1="625.27" y1="33" x2="665.67" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fed-decision-order-a-muted)"/><text x="645.47" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">owned</text><line x1="789.67" y1="33" x2="836.85" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fed-decision-order-a-muted)"/><text x="813.26" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">healthy</text><line x1="960.85" y1="33" x2="1034.03" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fed-decision-order-a-muted)"/><text x="997.44" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">within budget</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">403</text><line x1="230.47" y1="66" x2="230.47" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="236.47" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">422</text><line x1="392.47" y1="66" x2="392.47" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="398.47" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">451</text><line x1="898.85" y1="66" x2="898.85" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="904.85" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">429</text><line x1="58" y1="168" x2="996.61" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#fed-decision-order-a-warn)"/><rect x="1002.61" y="135" width="151.42" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="1078.32" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Diagnostic rejection</text><text x="1078.32" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">no topology leaked</text></svg>


| Order | Check | Rejects with | Why it sits here |
| --- | --- | --- | --- |
| 1 | Identity & credential | `401` / `403` | Everything downstream consumes identity; unauthenticated callers learn nothing |
| 2 | Contract assertion | `422` | Malformed CRS, geometry or attributes cost nothing to reject and reveal no topology |
| 3 | Residency constraint | `451` | Eliminates unlawful nodes before any ranking work is done |
| 4 | Domain resolution | `404` | The first check that reveals which domain owns the extent |
| 5 | SLA tier & health | `503` | Chooses among healthy replicas; the only check that depends on live state |
| 6 | Rate & quota | `429` | Applied per resolved domain, so one tenant cannot exhaust another's budget |

Two consequences follow that are worth stating plainly. First, a `404` from this plane means *no domain owns this extent* — it never means *you may not see it*, because that case was already answered as a `403` at step one. Keeping those distinct is what makes the estate diagnosable; conflating them produces the familiar situation where an operator cannot tell a permissions bug from a coverage gap. Second, because rate limiting sits after domain resolution rather than before it, quota is enforced per owning domain, so a burst against the cadastral domain cannot consume the logistics domain's budget. The mechanics of that enforcement are worked through in [Rate Limiting Spatial API Traffic](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/), and the credential half of step one in [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/).

## Resilience Topologies for Cross-Domain Traffic

Federation changes the shape of failure rather than removing it. A monolith fails completely and obviously; a mesh fails partially and quietly, and the routing plane is what decides whether one domain's bad afternoon becomes everybody's outage. Three mechanisms carry that load, and they are complementary rather than alternatives.

**Bulkheads** partition the shared resources that requests contend for — connection pools, worker threads, queue depth — per domain, so a domain whose backend has become slow can consume only its own share. Without them, a single unresponsive tile renderer absorbs every available connection on the gateway and every other domain's traffic queues behind it. **Circuit breakers** stop a caller from continuing to send work into a backend that is demonstrably failing, converting a slow, resource-consuming timeout into a fast, cheap rejection and giving the failing domain room to recover; the tuning of the thresholds is covered in [Circuit Breaker Tuning for Geocoding Providers](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/circuit-breaker-tuning-for-geocoding-providers/). **Fallback chains** supply a degraded but truthful answer when the authoritative source is unavailable — a lower-resolution cached tile, a secondary geocoding provider, a stale-but-labelled feature set — as set out in [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/).

The discipline that ties them together is that **degradation must be visible in the response, not hidden by it**. A fallback that silently returns a cached tile from six hours ago, indistinguishable from a live one, converts an availability incident into a correctness incident — and correctness incidents in spatial data are discovered late, by someone acting on a stale road network or an outdated flood extent. Every degraded response therefore carries explicit provenance: which source answered, how old the artifact is, and at what resolution. Consumers that require freshness can then fail deliberately rather than proceed on data they would have rejected had they known its age.

<svg viewBox="-11 -11.7 569.2 267.7" role="img" aria-labelledby="fed-resilience-t fed-resilience-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fed-resilience-t">What each resilience mechanism actually contains, and what it cannot</title><desc id="fed-resilience-d">Three mechanisms compared across four properties. Bulkheads contain resource exhaustion by partitioning connection pools per domain, act before a failure spreads, cost a fixed share of capacity, and do nothing for a backend that is merely wrong. Circuit breakers contain cascading timeouts, act during a failure, convert slow failures into fast ones, and cannot supply an answer. Fallback chains contain consumer-visible unavailability, act after the primary source fails, cost freshness or resolution, and must label the degradation or they convert an availability problem into a correctness one.</desc><rect x="-11" y="-11.7" width="569.2" height="267.7" fill="var(--c-bg)"/><rect x="120" y="0" width="142.17" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="191.08" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Bulkheads</text><rect x="262.17" y="0" width="142.17" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="333.25" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Circuit breakers</text><rect x="404.34" y="0" width="142.17" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="475.42" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Fallback chains</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Contains</text><line x1="0" y1="85" x2="546.5" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.08" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">resource exhaustion</text><text x="333.25" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">cascading timeouts</text><text x="475.42" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">consumer-visible outage</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Acts</text><line x1="0" y1="125" x2="546.5" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="166.63" y="95" width="48.92" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="191.08" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">before</text><rect x="308.79" y="95" width="48.92" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="333.25" y="109.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">during</text><rect x="454.91" y="95" width="41.02" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="475.42" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">after</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Costs</text><line x1="0" y1="165" x2="546.5" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.08" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a fixed capacity share</text><text x="333.25" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">requests during recovery</text><text x="475.42" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">freshness or resolution</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Cannot help when</text><line x1="0" y1="205" x2="546.5" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.08" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">the backend is wrong</text><text x="333.25" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">you need an answer</text><text x="475.42" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">staleness is unacceptable</text><text x="108" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Failure if misused</text><line x1="0" y1="245" x2="546.5" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="148.03" y="215" width="86.11" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="191.08" y="229.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">starves peaks</text><rect x="311.65" y="215" width="43.2" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="333.25" y="229.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">flaps</text><rect x="427.07" y="215" width="96.7" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="475.42" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">silent staleness</text></svg>


Heavy analytical work is kept off the synchronous path entirely. A cross-domain spatial join or a continent-scale buffer cannot be made reliable by retrying it inside a request; it is admitted, acknowledged, and executed asynchronously against an idempotency key, which is the subject of [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/). This keeps the synchronous latency distribution governed by cheap, bounded work, so the circuit breakers and bulkheads above are protecting a path whose normal behaviour is predictable.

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

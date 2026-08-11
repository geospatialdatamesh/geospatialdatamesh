# Cross-Domain Routing Strategies

How a federated mesh resolves, validates, and steers spatial traffic across autonomous domains without reintroducing a central choke point.

Cross-domain routing is the moment a request leaves one team's ownership and enters another's. Inside a geospatial data mesh that crossing is not a network hop — it is a domain boundary enforcement event that must preserve data sovereignty, compute locality, and query semantics in a single deterministic decision. This page sits under [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), which establishes that routing decisions derive from decentralized ownership registries rather than centralized DNS or static load balancers. Here the focus narrows to the steering logic itself: how a resolved domain identifier becomes a policy-checked, contract-validated route to either a synchronous domain node or an asynchronous job queue. The contract the edge enforces on each hop is defined upstream by the [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) layer; this page owns what happens once that gateway has decided a request belongs to another domain. The audience is data architects, platform engineers, GIS data stewards, and enterprise tech teams who need production-ready patterns, not topology slides.

*Figure — Every cross-domain request is resolved, policy-checked, then steered to synchronous routing or an async job queue.*

<svg viewBox="0 0 700 540" role="img" aria-labelledby="route-title route-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:700px;margin:1.5rem auto;font-family:var(--font-sans)">
  <title id="route-title">Cross-domain routing decision flow</title>
  <desc id="route-desc">An ingress request carrying domain headers is resolved against the routing registry, then checked against the policy and schema contract. An invalid request is rejected with a 400 or 403 and diagnostics. A valid request is tested for whether it is a heavy spatial operation: heavy operations return 202 Accepted into an async job queue, while light operations are routed synchronously to the owning domain node over mTLS.</desc>
  <defs>
    <marker id="route-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="700" height="540" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="240" y1="68" x2="240" y2="98" marker-end="url(#route-arrow)"/>
    <line x1="240" y1="146" x2="240" y2="158" marker-end="url(#route-arrow)"/>
    <path d="M350 210 H473" marker-end="url(#route-arrow)"/>
    <line x1="240" y1="260" x2="240" y2="293" marker-end="url(#route-arrow)"/>
    <line x1="130" y1="345" x2="130" y2="454" marker-end="url(#route-arrow)"/>
    <path d="M350 345 H470 V454" marker-end="url(#route-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- Ingress request -->
    <rect x="130" y="20" width="220" height="48" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="240" y="40" font-size="13.5" font-weight="600" text-anchor="middle">Ingress request</text>
    <text x="240" y="58" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">with domain headers</text>
    <!-- Resolve via registry -->
    <rect x="130" y="98" width="220" height="48" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="240" y="118" font-size="13.5" font-weight="600" text-anchor="middle">Resolve domain</text>
    <text x="240" y="136" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">via routing registry</text>
    <!-- Policy decision -->
    <polygon points="240,160 350,210 240,260 130,210" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="240" y="206" font-size="12.5" font-weight="600" text-anchor="middle">Policy &amp; schema</text>
    <text x="240" y="223" font-size="12.5" font-weight="600" text-anchor="middle">contract valid?</text>
    <!-- Reject -->
    <rect x="475" y="186" width="200" height="48" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="2"/>
    <text x="575" y="206" font-size="13" font-weight="700" fill="var(--c-danger)" text-anchor="middle">Reject: 400 / 403</text>
    <text x="575" y="224" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">with diagnostics</text>
    <!-- Heavy decision -->
    <polygon points="240,295 350,345 240,395 130,345" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="240" y="341" font-size="12.5" font-weight="600" text-anchor="middle">Heavy spatial</text>
    <text x="240" y="358" font-size="12.5" font-weight="600" text-anchor="middle">operation?</text>
    <!-- Async -->
    <rect x="30" y="454" width="200" height="62" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="130" y="479" font-size="13" font-weight="700" fill="var(--c-green-text)" text-anchor="middle">202 Accepted</text>
    <text x="130" y="498" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">async job queue</text>
    <!-- Sync -->
    <rect x="370" y="454" width="200" height="62" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="470" y="479" font-size="13" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Route to domain node</text>
    <text x="470" y="498" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">over mTLS</text>
    <!-- Branch labels -->
    <text x="410" y="201" font-size="11.5" font-weight="600" fill="var(--c-text-soft)" text-anchor="middle">no</text>
    <text x="254" y="282" font-size="11.5" font-weight="600" text-anchor="start" fill="var(--c-text-soft)">yes</text>
    <text x="116" y="430" font-size="11.5" font-weight="600" text-anchor="end" fill="var(--c-text-soft)">yes</text>
    <text x="384" y="430" font-size="11.5" font-weight="600" text-anchor="start" fill="var(--c-text-soft)">no</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

Routing in a geospatial mesh operates on strict domain isolation. Each spatial domain maintains independent compute topology, storage tiers, and access policies, and cross-domain traffic must never bypass a domain's policy engine or rely on implicit network trust. The pattern exists to prevent three specific failure modes that centralized routing makes invisible: a consumer reaching authoritative data through a stale or guessed endpoint, a heavy spatial operation executing inline and exhausting a shared connection pool, and a payload crossing a boundary in a coordinate reference system the receiving domain cannot interpret. Each of those is a silent correctness failure, not a network error, so the boundary enforces them explicitly rather than hoping the network does.

Implementation requires a routing control plane that resolves domain identifiers to authoritative endpoints. Every ingress request carries domain-scoped routing headers (`X-Spatial-Domain-Id`, `X-Data-Mesh-Context`) evaluated against a real-time routing registry that tracks health states, capacity thresholds, and jurisdictional compliance flags. Deterministic path selection prioritizes geographic locality, schema compatibility, and SLA tier alignment, and is computed at the edge proxy using consistent hashing over domain identifiers so that cache locality holds and traffic distribution stays predictable under churn. The registry that feeds these decisions is kept current by [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/); a routing decision is only as fresh as the sync drift behind it, which is why drift appears as a first-class SLA below. When a primary domain endpoint degrades, the steering logic does not fail the client — it hands off to the [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) pattern as the last tier of its precedence chain.

## Specification & Contract Reference

Cross-domain routing degrades silently when spatial payloads lack structural guarantees, so the boundary defines an explicit contract surface. The headers, policy fields, and CRS requirements below are evaluated on every inter-domain hop; a request missing any required field is rejected at the edge rather than forwarded to a domain that cannot satisfy it.

| Field | Layer | Required | Purpose / Constraint |
| --- | --- | --- | --- |
| `X-Spatial-Domain-Id` | Routing header | Yes | Resolves to an authoritative endpoint in the routing registry |
| `X-Data-Mesh-Context` | Routing header | Yes | Carries tenant and jurisdiction scope for precedence and residency checks |
| `X-Spatial-CRS` | Contract header | Yes | Must be `EPSG:4326` for vector exchange; `EPSG:3857` permitted for tiled raster |
| `X-Geometry-Precision` | Contract header | Yes | Coordinate tolerance, one of `1e-6` or `1e-7`; caps vertex-amplification risk |
| `Idempotency-Key` | Execution header | Async only | Deterministic key for safe retry of heavy operations |
| `Authorization` | Security header | Yes | Signed JWT with spatial scope claims (`spatial:read`, `spatial:compute:join`) |
| `traceparent` | Observability | Yes | W3C Trace-Context for cross-boundary correlation |
| Schema version | Policy field | Yes | Pinned contract version; must match producer manifest, e.g. `v1.2.0-crs:EPSG:4326-res:10m` |
| Tile matrix set | Policy field | Tiled routes | Must match a registered set; mismatch triggers `400` before backend contact |

These definitions are the routing-time projection of the versioned [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/); the edge pins the contract version so a producer schema bump cannot quietly drift a live route. Validation itself is declarative policy-as-code (OPA/Rego or Envoy WASM), and invalid payloads return a structured `400 Bad Request` carrying the contract violation, not a generic gateway error.

## Production Implementation

The routing boundary is implemented in two coordinated layers: a policy module that validates the contract synchronously at the edge, and a Gateway API route that attaches that policy, injects the idempotency key, and bounds the request with strict timeouts. Both are committed to source control so the live boundary is reproducible.

**Contract validation — `spatial/ingress/validation.rego`:**

<svg viewBox="-11.7 -12 878.68 224.9" role="img" aria-labelledby="cdr-resolve-t cdr-resolve-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="cdr-resolve-t">How a request resolves to exactly one domain, and where ambiguity is caught</title><desc id="cdr-resolve-d">A request is matched against the compiled routing table in four steps: the routing header is required and must be present, its value must name a registered domain, the requested CRS and tile matrix set must be ones that domain publishes, and a healthy replica must be available. Only then is the request dispatched. Each step drops onto a rail leading to a diagnostic response, so the four ways a request can fail to route are distinguishable by the consumer rather than collapsing into one generic error.</desc><defs><marker id="cdr-resolve-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="cdr-resolve-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="878.68" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="118.82" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="59.41" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Header present</text><text x="59.41" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">x-spatial-domain</text><rect x="174" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="232" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Domain known</text><text x="232" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">in the registry</text><rect x="357.43" y="0" width="117.76" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="416.31" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">CRS supported</text><text x="416.31" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">and matrix set</text><rect x="541.33" y="0" width="123.33" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="602.99" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Replica healthy</text><text x="602.99" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">SLA tier</text><rect x="719.83" y="0" width="135.15" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="787.41" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Dispatched</text><text x="787.41" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">one domain, deterministic</text><line x1="122.82" y1="33" x2="170" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cdr-resolve-a-muted)"/><text x="146.41" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">present</text><line x1="294" y1="33" x2="353.43" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cdr-resolve-a-muted)"/><text x="323.72" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">registered</text><line x1="479.19" y1="33" x2="537.33" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cdr-resolve-a-muted)"/><text x="508.26" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">published</text><line x1="668.66" y1="33" x2="715.83" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cdr-resolve-a-muted)"/><text x="692.25" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">healthy</text><line x1="59.41" y1="66" x2="59.41" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="65.41" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">400 absent</text><line x1="232" y1="66" x2="232" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="238" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">404 unknown</text><line x1="416.31" y1="66" x2="416.31" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="422.31" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">406 unsupported CRS</text><line x1="602.99" y1="66" x2="602.99" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="608.99" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">503 no replica</text><line x1="59.41" y1="168" x2="681.27" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#cdr-resolve-a-warn)"/><rect x="687.27" y="135" width="167.72" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="771.13" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Distinguishable failure</text><text x="771.13" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">four causes, four responses</text></svg>


```rego
package spatial.ingress.validation

import rego.v1

# Zero-trust default: deny unless the contract is fully satisfied.
default allow := false

# Enforce CRS compliance and geometry precision for vector exchange.
allow if {
    input.request.method == "POST"
    crs := input.request.headers["X-Spatial-CRS"]
    crs == "EPSG:4326"
    precision := input.request.headers["X-Geometry-Precision"]
    precision in ["1e-6", "1e-7"]
}

# Emit a structured diagnostic the proxy returns verbatim on rejection.
deny contains msg if {
    not allow
    msg := sprintf("Contract violation: CRS=%s, Precision=%s. Expected EPSG:4326 with precision 1e-6 or 1e-7.", [
        input.request.headers["X-Spatial-CRS"],
        input.request.headers["X-Geometry-Precision"],
    ])
}
```

Policy evaluation is synchronous at the proxy layer, and rejected requests return a standardized envelope with `trace_id`, `policy_version`, and `violation_code` for downstream observability. Heavy spatial operations — spatial joins, raster resampling, topology validation — must never execute synchronously across a boundary; the route below injects an idempotency key, delegates validation to the OPA extension, and steers to an async dispatcher that hands off to the [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) backends. Idempotency is the zero-trust safety net here: a duplicate `Idempotency-Key` returns the cached `202` rather than re-dispatching compute, so retries under a thundering-herd retry storm stay safe.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: spatial-cross-domain-route
spec:
  parentRefs:
    - name: mesh-ingress-gateway
  hostnames:
    - "spatial.mesh.enterprise.internal"
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: "/v1/spatial/join"
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            add:
              - name: X-Idempotency-Key       # promote client key into the routing fabric
                value: "from-header:Idempotency-Key"
        - type: ExtensionRef
          extensionRef:
            group: opa.io
            kind: PolicyBinding
            name: spatial-contract-validator   # the Rego module above
      backendRefs:
        - name: spatial-join-async-dispatcher   # 202 + Location, never inline compute
          port: 8080
          weight: 100
      timeouts:
        request: "10s"        # bound the boundary; never hold a cross-domain connection open
        backendRequest: "5s"
```

The strict timeout boundary is deliberate: a cross-domain connection held open waiting on a heavy operation is how one domain's slowness becomes another domain's connection-pool exhaustion. The dispatcher returns `202 Accepted` with a `Location` header pointing at a job status endpoint, and the idempotency cache (Redis Cluster or DynamoDB) carries a TTL aligned to the job completion window.

## Diagnostic Runbook

When a cross-domain route misbehaves, the fault is almost always in header propagation, policy evaluation, registry sync, idempotency state, or the mTLS handshake — not the underlying network. Work the steps in order; each isolates one boundary the router enforces.

1. **Recover the trace.** Read `traceparent` from the client response and query the tracing backend for the routing-decision span and downstream latency breakdown. A missing trace means the request never cleared ingress validation — jump to step 3.
2. **Confirm header propagation.** Verify `X-Spatial-Domain-Id`, `X-Data-Mesh-Context`, and `Authorization` survived the proxy hop intact, using OpenTelemetry baggage for continuity. A dropped domain header collapses resolution to a default route and surfaces as a spurious `404` or a cross-domain data leak.
3. **Audit policy evaluation.** Query the OPA/Envoy decision logs for `403` (policy denial) or `400` (contract violation), and correlate `policy_version` with the deployed Rego/WASM module hash. A version skew here is a contract drift, not a bug.
4. **Check registry sync latency.** Validate routing-registry propagation; a decision latency above 50ms points to stale endpoint resolution or a control-plane partition. Confirm against the sync-drift budget owned by the domain sync controller.
5. **Inspect the idempotency cache.** Monitor hit/miss ratios for `Idempotency-Key`. High miss rates during retry storms indicate TTL misalignment or cache partitioning — both re-dispatch compute that should have been deduplicated.
6. **Verify the mTLS handshake.** Confirm SPIFFE ID rotation and certificate-chain validation; failed handshakes manifest as `502 Bad Gateway` with `SSL handshake failure` in proxy error logs.
7. **Force topology refresh on suspected desync.** If endpoint resolution is suspect, trigger a forced refresh via the domain sync controller and re-run step 1 to confirm the corrected route resolves within budget.

## SLA Targets & Performance Baselines

Cross-domain routing carries thin, predictable overhead by design; the heavy work belongs to the domains behind it. The budget below is what the steering layer must hold so that downstream domain SLAs remain meaningful.

| Metric | Target | Alert Threshold | Remediation Action |
| --- | --- | --- | --- |
| Routing decision latency | `< 10ms` p99 | `> 25ms` p99 for 5m | Pre-warm route cache; check control-plane CPU saturation |
| Contract validation overhead | `< 5ms` p99 | `> 15ms` p99 for 5m | Pin schema in memory; profile OPA/WASM extension |
| Async job submission | `< 50ms` p99 | `> 120ms` p99 | Inspect broker queue depth and connection pool |
| Idempotency cache hit ratio | `> 0.98` on retries | `< 0.90` | Verify Redis TTL and `Idempotency-Key` propagation |
| mTLS handshake success | `> 99.99%` | `< 99.9%` | Rotate certificates; check JWKS/OIDC availability |
| Registry sync drift | `< 2s` | `> 30s` | Force topology refresh via domain sync controller |

Holding these baselines relies on geographic affinity routing, HTTP/2 connection multiplexing, and edge caching for tile-matrix metadata, with proxies pre-warming domain endpoints from historical query patterns. Cache invalidation must stay event-driven — triggered by domain-ownership registry updates or schema-contract version bumps rather than fixed expiry — so a stale route is corrected within the sync-drift budget above. For interoperability, routing payloads align with the [OGC API - Features specification](https://ogcapi.ogc.org/features/), and custom spatial validation runs as [Envoy Proxy WASM filters](https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/wasm_filter).

## Precedence, Defaults, and the Request That Matches Nothing

Routing rules are written one at a time and evaluated as a set, which is where most routing incidents originate. Two questions decide whether a routing layer is predictable: what happens when several rules match, and what happens when none does.

**Precedence must be explicit and total.** A routing table whose behaviour depends on the order rules happen to appear in a file is a table whose behaviour changes when someone reformats it. The workable arrangement is that every rule carries an explicit priority, that two rules may not share a priority at the same match specificity, and that the compile step rejects a table where any two rules can match the same request without a defined ordering between them. This converts a class of production ambiguity into a build failure.

**Defaults must be deliberate.** A request that matches no domain is not an error condition to be handled incidentally — it is a specific, common situation with three plausible answers, and the routing layer must pick one on purpose. Returning `404` says no domain owns this; routing to a designated catch-all says one domain will attempt anything; and rejecting with a diagnostic listing the nearest candidate extents says no domain owns this *and here is what does*. The third is almost always the right choice for a spatial estate, because "no coverage here" and "you asked slightly wrong" are the two cases a consumer needs to tell apart, and only a diagnostic response distinguishes them.

| Situation | Poor handling | Handling that holds |
| --- | --- | --- |
| Two rules match | First in file wins | Explicit priorities; compile fails on ambiguity |
| No rule matches | Fall through to a default backend | Diagnostic naming the nearest covering extents |
| Rule matches, backend down | `503` from the gateway | Health-aware selection among replicas, then `503` |
| Header absent | Treated as a default domain | Rejected — an absent routing header is a client error |
| Header present but unknown | Silently ignored | `404` naming the unknown value |

<svg viewBox="-11 -11.7 462.51 267.7" role="img" aria-labelledby="cdr-edge-cases-t cdr-edge-cases-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="cdr-edge-cases-t">The five routing situations that decide whether a table is predictable</title><desc id="cdr-edge-cases-d">Five situations, each with the tempting handling and the handling that holds. Two rules matching should be resolved by explicit priorities with a compile failure on ambiguity, not by whichever appears first in the file. No rule matching should return a diagnostic naming the nearest covering extents, not fall through to a default backend. A matched rule with a failing backend should select among healthy replicas before returning a 503. An absent routing header is a client error, not a request for the default domain — treating it as the latter is what creates integrations that work until the default stops being right for them.</desc><rect x="-11" y="-11.7" width="462.51" height="267.7" fill="var(--c-bg)"/><rect x="120" y="0" width="159.91" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="199.95" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Tempting</text><rect x="279.91" y="0" width="159.91" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="359.86" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Holds</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Two rules match</text><line x1="0" y1="85" x2="439.81" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="153.06" y="55" width="93.79" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="199.95" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">first in file wins</text><text x="359.86" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">explicit priority; compile fails</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">No rule matches</text><line x1="0" y1="125" x2="439.81" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="152.28" y="95" width="95.35" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="199.95" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">default backend</text><text x="359.86" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">diagnostic + nearest extents</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Backend down</text><line x1="0" y1="165" x2="439.81" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="199.95" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">503 immediately</text><text x="359.86" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">health-aware replica, then 503</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Header absent</text><line x1="0" y1="205" x2="439.81" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="154.77" y="175" width="90.37" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="199.95" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">use the default</text><text x="359.86" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">client error</text><text x="108" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Header unknown</text><line x1="0" y1="245" x2="439.81" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="170.51" y="215" width="58.89" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="199.95" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">ignore it</text><text x="359.86" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">404 naming the value</text></svg>


The header-absent row deserves emphasis because the tempting behaviour is the harmful one. Treating a missing routing header as "use the default domain" makes every client that forgets the header appear to work, right up until the default domain stops being the right answer for them — at which point a working integration breaks with no change on either side. Rejecting an absent header costs a clear error during integration and removes an entire class of latent coupling.

Finally, the routing table's evaluation must be **cheap and side-effect free**, because it runs on every request including the ones it rejects. Rules that require a database lookup, a policy evaluation with external data, or a geometry operation over unindexed extents move routing cost onto the hot path and make the rejection of a malformed request as expensive as serving a valid one — which is precisely the shape a denial-of-service attempt exploits.

One further consequence of keeping evaluation cheap: the routing decision should be reproducible offline. Given a request's headers and extent, an operator should be able to run the compiled table locally and get the same answer the gateway would, without any live state. That property turns "why did this request go there" from an exercise in log archaeology into a one-line command, and it is what makes the precedence rules above verifiable rather than merely declared.

Reproducibility also changes how routing changes are reviewed. Because the compiled table is a deterministic function of the registered manifests, a proposed change can be evaluated against a corpus of recorded production requests before it is deployed, and the review artifact becomes a list of requests whose destination changes rather than a configuration diff whose effect a reviewer has to infer. Most routing regressions are invisible in the diff and obvious in that list — a rule intended to add a new domain that quietly captures a neighbouring extent shows up as a hundred requests moving, which no amount of reading the patch would have surfaced.

## Governance & Compliance Notes

Every routing decision is a governance decision, so the boundary treats route manifests as auditable artifacts. The Rego policy, the `HTTPRoute`, the WASM filter, and the tenant scope claims are all policy-as-code: committed to source control, reviewed, and promoted only after a CI pipeline validates schema compliance, replays idempotency behavior, and simulates policy-denial thresholds. This keeps a consumer-visible route bound to a governed data product whose catalog record lives in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/).

Audit requirements are concrete. The router captures every routing decision, contract-validation failure, and idempotency cache hit in append-only, tenant-partitioned streams, and injects W3C Trace-Context plus OpenTelemetry baggage at ingress so each decision correlates with downstream spatial-engine logs. Structured error envelopes return a consistent `violation_code`, `trace_id`, `retry_after`, and `policy_version` for every `4xx`/`5xx`, giving compliance reviewers a deterministic record. Where jurisdictional constraints apply — data-residency rules that bind a tenant's vector features to a permitted extent — the router enforces them at the highest precedence tier, refusing to steer a request whose `X-Data-Mesh-Context` or `bbox` falls outside the allowed region, before any backend is contacted. The domain isolation this depends on is itself defined upstream by the boundary rules in the parent architecture; routing only enforces what ownership has already declared.

## Related

- Up to the parent: [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/)
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — the ingress contract a cross-domain request clears before it is steered
- [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/) — keeps the routing registry fresh within the sync-drift budget
- [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — the versioned definitions pinned at the routing edge
- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — the backends behind every `202` async route
- [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) — the degradation tier when a primary domain endpoint fails

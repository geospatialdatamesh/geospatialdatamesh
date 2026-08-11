# API Gateway Mapping for GIS Services

The ingress control plane that translates external consumer requests into domain-routed spatial workloads inside the federated mesh.

In an enterprise geospatial platform, the API gateway is the single point where untrusted external traffic meets the internal estate of vector engines, raster tile servers, and geocoding resolvers — each owned by a different team and bound by a different contract. Mapping those services correctly is the difference between a predictable, observable routing fabric and a brittle proxy that leaks failures across domain boundaries. This page sits within the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and it frames the gateway not as a monolithic reverse proxy but as a declarative routing surface that enforces ownership, validates spatial contracts at the edge, and degrades gracefully under load. It is closely coupled to the [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) that govern how requests fan out once a domain has been resolved.

*Figure — The gateway authenticates and validates once, then fans requests out to the owning vector, raster, or geocoding backend.*

<svg viewBox="0 0 760 470" role="img" aria-labelledby="gw-title gw-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;margin:1.5rem auto;font-family:var(--font-sans)">
  <title id="gw-title">GIS API gateway request fan-out</title>
  <desc id="gw-desc">A consumer request enters the API gateway, which terminates mTLS, validates the JWT, and applies rate limits, then validates the spatial contract and bounding box before a path-prefix router dispatches to one of three owning backends: the vector WFS feature engine, the raster tile and mosaic engine, or the geocoding resolver with its fallback chain.</desc>
  <defs>
    <marker id="gw-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="760" height="470" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="380" y1="62" x2="380" y2="86" marker-end="url(#gw-arrow)"/>
    <line x1="380" y1="148" x2="380" y2="172" marker-end="url(#gw-arrow)"/>
    <line x1="380" y1="230" x2="380" y2="254" marker-end="url(#gw-arrow)"/>
    <path d="M380 314 V338 H140 V354" marker-end="url(#gw-arrow)"/>
    <path d="M380 314 V354" marker-end="url(#gw-arrow)"/>
    <path d="M380 314 V338 H620 V354" marker-end="url(#gw-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- Consumer request -->
    <rect x="290" y="16" width="180" height="46" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="380" y="44" font-size="14" font-weight="600" text-anchor="middle">Consumer request</text>
    <!-- Gateway -->
    <rect x="238" y="88" width="284" height="60" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="380" y="112" font-size="14.5" font-weight="700" text-anchor="middle">API gateway</text>
    <text x="380" y="132" font-size="12" fill="var(--c-text-soft)" text-anchor="middle">mTLS · JWT · rate limit</text>
    <!-- Validate -->
    <rect x="252" y="174" width="256" height="56" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="380" y="200" font-size="13.5" font-weight="600" text-anchor="middle">Validate contract</text>
    <text x="380" y="218" font-size="12" fill="var(--c-text-soft)" text-anchor="middle">schema · CRS · bbox extent</text>
    <!-- Router -->
    <rect x="288" y="256" width="184" height="58" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="380" y="281" font-size="13.5" font-weight="700" text-anchor="middle">Path-prefix router</text>
    <text x="380" y="300" font-size="12" fill="var(--c-text-soft)" text-anchor="middle">precedence-ordered</text>
    <!-- Vector backend -->
    <rect x="40" y="354" width="200" height="96" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="140" y="380" font-size="12" font-weight="700" fill="var(--c-teal)" font-family="ui-monospace,monospace" text-anchor="middle">/api/v1/vector</text>
    <text x="140" y="406" font-size="13.5" font-weight="600" text-anchor="middle">Vector domain</text>
    <text x="140" y="426" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">WFS feature engine</text>
    <!-- Raster backend -->
    <rect x="280" y="354" width="200" height="96" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="380" y="380" font-size="12" font-weight="700" fill="var(--c-amber-text)" font-family="ui-monospace,monospace" text-anchor="middle">/api/v1/raster</text>
    <text x="380" y="406" font-size="13.5" font-weight="600" text-anchor="middle">Raster domain</text>
    <text x="380" y="426" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">tile &amp; mosaic engine</text>
    <!-- Geocode backend -->
    <rect x="520" y="354" width="200" height="96" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="620" y="380" font-size="12" font-weight="700" fill="var(--c-green-text)" font-family="ui-monospace,monospace" text-anchor="middle">/api/v1/geocode</text>
    <text x="620" y="406" font-size="13.5" font-weight="600" text-anchor="middle">Geocode domain</text>
    <text x="620" y="426" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">resolver + fallback chain</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

The gateway exists to enforce a hard boundary between the request's *intent* and the domain's *execution*. Vector rendering pipelines, raster processing queues, and geocoding resolution engines must operate inside dedicated failure domains so that a saturated mosaicking queue cannot exhaust the connection pool serving feature queries. By decoupling ingress routing from compute execution, the gateway preserves the integrity of the broader mesh and keeps each domain's performance envelope independent. Ownership boundaries are codified through namespace-scoped route tables, tenant-aware rate limits, and explicit service-mesh egress policies, mapping the same domain ownership model that drives [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) down onto the routing layer.

Treating the gateway as a federated routing fabric prevents three recurring failure modes. First, *lateral traversal*: without explicit allow-listing of inter-service paths, a compromised consumer token can pivot from a geocoding endpoint into a cadastral feature store. Second, *cross-domain contamination*: shared route tables let a misconfigured raster route shadow a vector prefix, silently misdirecting traffic. Third, *unbounded fan-out*: a request that resolves to multiple regional tile caches without a circuit breaker turns a single slow shard into a platform-wide latency spike. The gateway closes all three by evaluating tenant isolation, path ownership, and health-aware precedence before any payload reaches a backend.

Routing precedence follows a strict evaluation order so that resolution is deterministic and auditable:

1. Tenant isolation headers (`X-Tenant-ID`, `X-Spatial-Context`)
2. Path prefix matching (`/api/v1/vector`, `/api/v1/raster`, `/api/v1/geocode`)
3. Query parameter routing (`?crs=EPSG:4326`, `&format=geojson`)
4. Default fallback with explicit `404` or `503` based on service health

The gateway should evaluate spatial bounding-box metadata early in this lifecycle. Pre-flight validation of `bbox` parameters enables intelligent dispatch to regional tile caches, distributed spatial databases, or edge-optimized rendering nodes — and rejects out-of-bounds requests before they consume backend capacity. When routing across federated domains, topology changes must propagate through event-driven signals rather than polling, which is why this layer integrates the [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/) so that route tables, cache-invalidation signals, and tenant entitlements move atomically across the mesh.

## Specification & Contract Reference

Every route the gateway exposes is governed by an explicit contract: the headers it requires, the spatial parameters it validates, and the failure semantics it guarantees. The following surface is the minimum the GIS ingress layer enforces before a request crosses a domain boundary.

| Field / Parameter | Scope | Required | Constraint / Default |
| --- | --- | --- | --- |
| `X-Tenant-ID` | Header | Yes | Opaque tenant UUID; missing value rejected `401` |
| `X-Spatial-Context` | Header | Yes | Domain hint (`vector` / `raster` / `geocode`); drives precedence tier 1 |
| `Idempotency-Key` | Header | Async only | Client-supplied UUID; replays return original `202`/`200` within TTL |
| `crs` | Query | Yes | One of `EPSG:4326`, `EPSG:3857`, `EPSG:32633`; unsupported → `422 crs_unsupported` |
| `bbox` | Query | Conditional | `minx,miny,maxx,maxy` in declared CRS; must intersect tenant extent |
| `format` | Query | No | `geojson` (default), `mvt`, `cog`; mismatched `Accept` → `406` |
| Path prefix | Route | Yes | `/api/v1/{vector,raster,geocode,jobs}`; unmatched → `404` |
| Geometry precision | Body | Yes | Coordinate decimals capped at 7 (≈1 cm) per [RFC 7946](https://www.rfc-editor.org/rfc/rfc7946) |
| `X-Spatial-Partition-Key` | Injected | Auto | Tenant-scoped spatial index key added at the edge |

<svg viewBox="-11 -11.7 408.02 267.7" role="img" aria-labelledby="agw-generated-t agw-generated-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="agw-generated-t">What generating the route table guarantees that hand editing cannot</title><desc id="agw-generated-d">Five properties compared between a generated route table and a hand-edited one. Generation is deterministic, because the same manifests always compile to the same table, whereas hand editing makes precedence depend on file order and edit history. Generation guarantees completeness and non-overlap, and makes rollback a rebuild from a prior registry state rather than an act of memory. The final row is the operational one: every generated route traces to a manifest and its owner, while hand-edited tables accumulate routes with no discoverable rationale.</desc><rect x="-11" y="-11.7" width="408.02" height="267.7" fill="var(--c-bg)"/><rect x="120" y="0" width="132.66" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="186.33" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Generated</text><rect x="252.66" y="0" width="132.66" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="318.99" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Hand-edited</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Determinism</text><line x1="0" y1="85" x2="385.32" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="150.45" y="55" width="71.77" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="186.33" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">guaranteed</text><text x="318.99" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">depends on file order</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Completeness</text><line x1="0" y1="125" x2="385.32" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="120.48" y="95" width="131.71" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="186.33" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">every endpoint routable</text><text x="318.99" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">registered but unwired</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Non-overlap</text><line x1="0" y1="165" x2="385.32" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="140.21" y="135" width="92.24" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="186.33" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">compile failure</text><rect x="269.55" y="135" width="98.88" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318.99" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">silent shadowing</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Rollback</text><line x1="0" y1="205" x2="385.32" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186.33" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">rebuild prior state</text><text x="318.99" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">remember what changed</text><text x="108" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Audit</text><line x1="0" y1="245" x2="385.32" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186.33" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">route → manifest → owner</text><rect x="280.98" y="215" width="76.03" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318.99" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no rationale</text></svg>


Contract validation happens at the edge, before payloads traverse internal service boundaries. Middleware enforces strict JSON Schema validation for OGC API Features responses, GeoJSON geometry compliance, and protobuf-encoded tile payloads, intercepting malformed coordinates, invalid EPSG codes, and out-of-bounds tile requests with standardized `422` responses carrying machine-readable diagnostics. These checks are not duplicated guesswork — they reference the same versioned definitions enforced by [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/), so a geometry that passes producer-side CI also passes at the gateway. Transformation rules are compiled into declarative policies that strip sensitive metadata (PII, internal tracking IDs), normalize timestamps to ISO 8601 UTC, inject the tenant-scoped `X-Spatial-Partition-Key`, and enforce geometry validity before the request is routed.

## Production Implementation

The gateway is configured declaratively and managed through GitOps so that routing manifests are versioned alongside the spatial data contracts they enforce. The example below is a runnable Kubernetes Gateway API definition that binds a vector ingress route to schema validation, then a second manifest that routes a heavy asynchronous spatial-join workload with idempotency and strict timeout boundaries. Both call out the zero-trust and idempotency requirements explicitly.

```yaml
# Vector ingress: validate the GeoJSON contract at the edge before backend dispatch.
# Zero-trust: this route only resolves after the gateway has terminated mTLS and
# verified the tenant JWT — see the security listener on the parent Gateway.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: vector-ingress-validation
spec:
  parentRefs:
    - name: geospatial-gateway
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /api/v1/vector
      filters:
        - type: ExtensionRef          # delegate contract checks to the schema validator
          extensionRef:
            group: validation.mesh.io
            kind: SchemaValidator
            name: geojson-contract-v2  # versioned, mirrors the producer-side CI schema
      backendRefs:
        - name: wfs-feature-engine
          port: 8080
```

Heavy spatial queries — spatial joins, network-routing calculations, and large-scale raster mosaicking — must never block the request thread. The gateway acts as a request broker: it validates, stamps a deterministic idempotency key, and returns `202 Accepted` with a job URI while async workers consume from domain-scoped queues. Idempotency is mandatory here, because a retried submission must not enqueue a second multi-minute mosaicking job.

```yaml
# Async spatial-join route. Idempotency-Key promoted to an internal header so the
# broker can deduplicate replays within the 300s TTL window; strict timeouts stop a
# slow backend from exhausting the gateway connection pool.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: async-spatial-workflow
  annotations:
    mesh.io/idempotency-ttl: "300s"   # replays inside this window return the original job
    mesh.io/async-mode: "true"
spec:
  parentRefs:
    - name: geospatial-gateway
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /api/v1/jobs/spatial-join
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            set:
              - name: X-Idempotency-Key
                value: "from-header:Idempotency-Key"
              - name: X-Security-Policy
                value: "strict-spatial"   # WAF profile blocking spatial-function injection
        - type: URLRewrite
          urlRewrite:
            path:
              type: ReplaceFullPath
              value: /internal/async/submit
      backendRefs:
        - name: spatial-job-broker
          port: 8443
      timeouts:
        request: "5s"
        backendRequest: "2s"
```

The submission, execution, and completion phases stay strictly separated. On submission the gateway validates the payload, generates an `X-Request-Trace-ID`, and returns `202 Accepted` with a job URI. During execution, async workers consume from Kafka or RabbitMQ topics with exponential backoff retry policies. On completion, results are persisted to object storage or spatial databases and the gateway proxies status checks via `/jobs/{id}`. This broker pattern is the ingress contract for the [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) backends, which own the queue topology and worker scaling behind it. Validating that these manifests resolve to the correct distributed endpoints is covered in detail in [Mapping API gateways to distributed GIS endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/mapping-api-gateways-to-distributed-gis-endpoints/).

Security enforcement at this layer is zero-trust by default. All ingress traffic requires mutual TLS termination, JWT validation against domain-scoped OIDC providers, and spatial rate limiting based on tenant quotas. WAF rules explicitly block SQL/NoSQL injection patterns targeting spatial functions such as `ST_Intersects` and `ST_DWithin`, and restrict coordinate precision to prevent payload-amplification attacks where an attacker inflates geometry vertex counts to exhaust parser memory.

## Diagnostic Runbook

When a spatial route misbehaves, the failure is almost always in header propagation, contract validation, registry sync, or a tripped circuit breaker — not the network. Work the steps in order; each one isolates one boundary the gateway enforces.

1. **Recover the trace.** Read `X-Request-Trace-ID` from the client response headers and query the distributed tracing backend for the gateway span duration and the downstream latency breakdown. A missing trace ID means the request never passed ingress validation — jump to step 3.
2. **Confirm header propagation.** Verify that `X-Tenant-ID` and `X-Spatial-Context` survived the proxy hop. A dropped tenant header collapses precedence to the default route and surfaces as a spurious `404` or a cross-tenant data leak.
3. **Inspect validation middleware.** Search the validator logs for `schema_mismatch` or `crs_unsupported` tags. These pinpoint a contract drift between the producer schema and the edge schema version pinned in the route.
4. **Check policy evaluation.** Review the WAF/policy decision log for `strict-spatial` denials. Injection-pattern blocks and precision-cap rejections both appear here before the backend is ever contacted.
5. **Validate rate-limit and breaker state.** Read the tenant rate-limit counters and circuit-breaker states in the gateway control plane. A breaker stuck open routes every request to the fallback path.
6. **Verify artifact and route integrity.** Confirm the deployed `HTTPRoute` revision matches the Git SHA in source control; a partial GitOps apply leaves stale `backendRefs` pointing at a retired service port.
7. **Refresh topology on suspected desync.** If routing-table desync is suspected, trigger a forced topology refresh via the domain sync controller and re-run step 1 to confirm the corrected route resolves.

When primary geocoding resolvers exceed latency SLOs or return `5xx`, traffic must shift to secondary providers or cached approximate matches rather than failing the client. That health-aware degradation is governed by the [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) pattern, which the gateway invokes as the last tier of its precedence chain.

## SLA Targets & Performance Baselines

The gateway carries thin, predictable overhead; the heavy work belongs to the domains behind it. The targets below are the budget the ingress layer must hold so that domain SLAs remain meaningful.

| Metric | Target | Alert Threshold | Remediation Action |
| --- | --- | --- | --- |
| Routing decision latency | `< 10ms` p99 | `> 25ms` p99 for 5m | Pre-warm route cache; check control-plane CPU saturation |
| Contract validation overhead | `< 5ms` p99 | `> 15ms` p99 for 5m | Pin schema in memory; profile validator extension |
| Async job submission | `< 50ms` p99 | `> 120ms` p99 | Inspect broker queue depth and connection pool |
| Idempotency cache hit ratio | `> 0.98` on retries | `< 0.90` | Verify Redis TTL and `Idempotency-Key` propagation |
| mTLS handshake success | `> 99.99%` | `< 99.9%` | Rotate certificates; check OIDC provider availability |
| Routing-table sync drift | `< 2s` | `> 30s` | Force topology refresh via domain sync controller |
| 5xx rate (gateway-origin) | `< 0.1%` | `> 1%` for 5m | Trip breaker to fallback tier; page on-call |

Holding these baselines relies on geographic affinity routing, HTTP/2 connection multiplexing, and edge caching for tile-matrix metadata. Cache invalidation must stay event-driven, triggered by domain-ownership registry updates or schema-contract version bumps rather than fixed expiry, so that a stale route is corrected within the sync-drift budget above.

## Route Table Generation, Not Route Table Editing

The failure mode that defines a mature gateway layer is not a wrong route; it is a route table that nobody dares change. Hand-maintained gateway configuration accumulates entries whose purpose is forgotten, overlapping matches whose precedence is accidental, and a growing reluctance to touch any of it — at which point adding a domain becomes a change-management exercise rather than a deployment.

The remedy is that **the route table is generated from the registry, never edited**. Each domain publishes a manifest declaring the endpoints it serves, the CRS and tile matrix sets it supports, and its SLA tier. A build step compiles those manifests into gateway configuration, and that configuration is the only thing deployed. A new domain becomes routable by registering, not by a pull request against a shared file — which removes both the coordination cost and the class of error where a hand edit routes one domain's traffic to another's backend.

Generation buys three properties that hand editing cannot.

<svg viewBox="-11.7 -12 718.05 224.9" role="img" aria-labelledby="agw-compile-t agw-compile-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="agw-compile-t">The route table is compiled from domain manifests, never edited in place</title><desc id="agw-compile-d">Each domain publishes a manifest declaring its endpoints, supported CRS and tile matrix sets, and SLA tier. A compile step collects every manifest, checks that no two domains match the same request, confirms each declared endpoint has a backing service, and emits the gateway configuration, which is deployed as a full replacement. Two checks drop onto a rail ending in a build failure that names both offending manifests — so an overlapping match or an endpoint with no backend is a compile error rather than a production ambiguity.</desc><defs><marker id="agw-compile-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="agw-compile-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="718.05" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="139.36" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="69.68" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Domain manifests</text><text x="69.68" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">endpoints · CRS · tier</text><rect x="203.4" y="0" width="129.81" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="268.31" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Overlap check</text><text x="268.31" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">no two match one request</text><rect x="385.01" y="0" width="119.88" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="444.95" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Backend check</text><text x="444.95" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">service exists</text><rect x="571.02" y="0" width="123.33" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="632.69" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Generated table</text><text x="632.69" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">deployed whole</text><line x1="143.36" y1="33" x2="199.4" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#agw-compile-a-muted)"/><text x="171.38" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">collected</text><line x1="337.22" y1="33" x2="381.01" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#agw-compile-a-muted)"/><text x="359.11" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">unique</text><line x1="508.89" y1="33" x2="567.02" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#agw-compile-a-muted)"/><text x="537.96" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">reachable</text><line x1="268.31" y1="66" x2="268.31" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="274.31" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">two domains match</text><line x1="444.95" y1="66" x2="444.95" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="450.95" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">endpoint has no backend</text><line x1="268.31" y1="168" x2="482.61" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#agw-compile-a-warn)"/><rect x="488.61" y="135" width="205.74" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="591.48" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Build fails, manifests named</text><text x="591.48" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">never a runtime surprise</text></svg>


| Property | What generation guarantees | What hand editing produces |
| --- | --- | --- |
| Determinism | Same manifests always compile to the same table | Precedence depends on file order and edit history |
| Completeness | Every registered endpoint is routable | Endpoints registered but never wired |
| Non-overlap | Compile fails on two domains matching one request | Silent shadowing; the first match wins |
| Reversibility | Roll back by rebuilding from a prior registry state | Roll back by remembering what was changed |
| Auditability | Every route traces to a manifest and its owner | Routes with no discoverable rationale |

The compile step is where enforcement belongs, because it is the only place with a global view. Two domains declaring overlapping match conditions is a build failure with both manifests named, not a runtime ambiguity resolved by ordering. A domain declaring an endpoint whose backing service does not exist is a build failure rather than a `503` in production. And because compilation is deterministic, the generated table can be diffed in review: a reviewer sees "these four routes change, these two are removed" rather than a YAML patch whose effect must be reasoned about.

Rollout follows from the same discipline. Because the table is generated, a deployment is a full replacement rather than an incremental edit, which makes it idempotent — reapplying the same registry state is a no-op, and reverting is a rebuild from a previous state rather than a hand-crafted undo. This is what makes gateway changes safe to make routinely instead of quarterly, and routine gateway changes are the precondition for domains being able to evolve independently at all.

A generated table also makes capacity planning tractable, because the compile step knows every route and its declared SLA tier before a single request arrives. Aggregating the tiers gives the gateway's expected concurrency budget as a derived number rather than an estimate, and a domain registering an endpoint whose tier the gateway cannot currently serve is a build-time conversation instead of a production incident.

## Governance & Compliance Notes

Routing decisions are governance decisions, so the gateway treats them as auditable artifacts. Every route manifest is policy-as-code: schema validators, WAF profiles, and tenant rate limits are committed to source control, reviewed, and promoted only after a CI pipeline validates schema compliance, tests idempotency replay behavior, and simulates circuit-breaker thresholds. This keeps the ingress contract aligned with the catalog records described in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/), so a consumer-visible route maps to a governed, documented data product.

Audit requirements are concrete. The gateway captures routing decisions, schema-validation failures, and idempotency cache hits in append-only, tenant-partitioned streams, and injects W3C Trace-Context plus OpenTelemetry baggage at ingress so every decision can be correlated with downstream spatial-engine logs. Structured error envelopes return a consistent `error_code`, `trace_id`, `retry_after`, and `diagnostic_hint` for every `4xx`/`5xx`, giving compliance reviewers a deterministic record. Where jurisdictional constraints apply — data-residency rules that bind a tenant's vector features to a specific region — the gateway enforces them at precedence tier 1, refusing to route a request whose `bbox` or tenant context falls outside the permitted extent. Health probes (`/ready` for dependency checks, `/live` for process liveness) carry spatial-specific validations such as tile-cache connectivity and CRS-registry availability, so a degraded compliance dependency surfaces before it serves a non-compliant response.

## Related

- Up to the parent: [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/)
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — how requests fan out once a domain is resolved
- [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — the versioned definitions enforced at the edge
- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — the broker backends behind the async routes
- [Mapping API gateways to distributed GIS endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/mapping-api-gateways-to-distributed-gis-endpoints/) — validating route-to-endpoint resolution

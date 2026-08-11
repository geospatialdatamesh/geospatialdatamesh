# Building fallback chains for routing APIs

When a primary routing API inside a federated mesh degrades — latency creep, payload rejection, or an upstream circuit-breaker trip — the failure does not stay local: route resolution propagates asymmetrically across spatial tile boundaries and vector schema contracts, and every consumer holding a sub-200ms SLA pays for it. This page is a focused operational procedure for wiring a deterministic, multi-tier fallback chain (`Primary → Secondary → Static Cache`) at the Envoy/Istio ingress so that partial mesh degradation never becomes a cascading outage. It sits under the [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) reference within the broader [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and it assumes the ingress route table it extends was already wired according to [Mapping API gateways to distributed GIS endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/mapping-api-gateways-to-distributed-gis-endpoints/). Get the timeout budgets and idempotency semantics right and a failed primary fails over silently, without duplicate spatial computation or malformed geometry reaching a consumer.

<svg viewBox="0 0 680 500" role="img" aria-labelledby="fc-title fc-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:680px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="fc-title">Three-tier routing fallback cascade at the Istio ingress</title>
  <desc id="fc-desc">An ingress request carrying an x-idempotency-key and an EPSG:4326 bounding box reaches a single Istio VirtualService that enforces a 1.5 second global timeout and a 0.5 second per-try timeout. In steady state it routes to the routing-primary cluster at weight 100. On a 5xx response, timeout, or open circuit breaker it cascades to the routing-secondary cluster, and on a secondary schema violation or 503 it falls to the static-cache cluster as a last resort. A Redis dedup gate keyed on x-idempotency-key sits on each fallback hop so a tier never re-runs a spatial computation an earlier tier already started. Every tier normalizes its result to EPSG:4326 before returning to the consumer.</desc>
  <defs>
    <marker id="fc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="680" height="500" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M168 252 H206" marker-end="url(#fc-arrow)"/>
    <path d="M362 236 L410 102" marker-end="url(#fc-arrow)"/>
    <path d="M515 132 V206" marker-end="url(#fc-arrow)"/>
    <path d="M515 294 V368" marker-end="url(#fc-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- Ingress request -->
    <rect x="20" y="209" width="148" height="86" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="94" y="236" font-size="13" font-weight="700" text-anchor="middle">Ingress request</text>
    <text x="94" y="258" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">x-idempotency-key</text>
    <text x="94" y="276" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">EPSG:4326 bbox</text>
    <!-- VirtualService gateway -->
    <rect x="206" y="190" width="156" height="124" rx="12" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.8"/>
    <text x="284" y="216" font-size="13" font-weight="700" text-anchor="middle">Istio VirtualService</text>
    <line x1="222" y1="228" x2="346" y2="228" stroke="currentColor" stroke-width="1" opacity="0.45"/>
    <text x="284" y="248" font-size="10.5" font-family="var(--font-mono, monospace)" text-anchor="middle">timeout 1.5s</text>
    <text x="284" y="266" font-size="10.5" font-family="var(--font-mono, monospace)" text-anchor="middle">perTry 0.5s</text>
    <text x="284" y="288" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">evaluates fallback</text>
    <text x="284" y="304" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">eligibility per hop</text>
    <!-- weight label on gateway -> primary edge -->
    <text x="368" y="156" font-size="10" font-weight="600" fill="var(--c-text-soft)" text-anchor="middle">weight 100</text>
    <!-- Tier 1: primary -->
    <rect x="410" y="44" width="210" height="88" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.9"/>
    <text x="515" y="70" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Tier 1 · routing-primary</text>
    <text x="515" y="90" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">steady-state · weight 100</text>
    <text x="515" y="108" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">resolves route corridor</text>
    <text x="515" y="125" font-size="10" font-weight="600" text-anchor="middle">normalizes &#8594; EPSG:4326</text>
    <!-- Tier 2: secondary -->
    <rect x="410" y="206" width="210" height="88" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/>
    <text x="515" y="232" font-size="12.5" font-weight="700" fill="currentColor" text-anchor="middle">Tier 2 · routing-secondary</text>
    <text x="515" y="252" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">weight 0 &#8594; shifted on incident</text>
    <text x="515" y="270" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">schema-validated reply</text>
    <text x="515" y="287" font-size="10" font-weight="600" text-anchor="middle">normalizes &#8594; EPSG:4326</text>
    <!-- Tier 3: static cache -->
    <rect x="410" y="368" width="210" height="88" rx="10" fill="var(--c-surface)" stroke="var(--c-pink)" stroke-width="1.9"/>
    <text x="515" y="394" font-size="12.5" font-weight="700" fill="var(--c-pink)" text-anchor="middle">Tier 3 · static-cache</text>
    <text x="515" y="414" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">last resort · pre-aggregated</text>
    <text x="515" y="432" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">corridor served from cache</text>
    <text x="515" y="449" font-size="10" font-weight="600" text-anchor="middle">normalizes &#8594; EPSG:4326</text>
    <!-- Fallback trigger 1 + Redis gate -->
    <text x="515" y="148" font-size="10" font-weight="600" fill="currentColor" text-anchor="middle">on 5xx · timeout · circuit-open</text>
    <rect x="552" y="150" width="120" height="38" rx="8" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.3"/>
    <text x="612" y="167" font-size="9.5" font-weight="600" text-anchor="middle">Redis dedup gate</text>
    <text x="612" y="181" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">x-idempotency-key</text>
    <!-- Fallback trigger 2 + Redis gate -->
    <text x="515" y="312" font-size="10" font-weight="600" fill="currentColor" text-anchor="middle">on schema-violation · 503</text>
    <rect x="552" y="314" width="120" height="38" rx="8" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.3"/>
    <text x="612" y="331" font-size="9.5" font-weight="600" text-anchor="middle">Redis dedup gate</text>
    <text x="612" y="345" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">x-idempotency-key</text>
  </g>
  <!-- Circuit-breaker glyph on the primary tier edge -->
  <g>
    <rect x="373" y="158" width="26" height="24" rx="5" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.5"/>
    <circle cx="380" cy="173" r="1.8" fill="currentColor"/>
    <circle cx="392" cy="173" r="1.8" fill="currentColor"/>
    <line x1="380" y1="173" x2="391" y2="165" stroke="currentColor" stroke-width="1.6"/>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Service mesh | Istio `>= 1.20`, Envoy v3 xDS API | `VirtualService` + `DestinationRule` support |
| Orchestration | `kubectl` + `istioctl` against the `geospatial-mesh` namespace | Config dump + proxy-status access |
| Inspection tools | `jq`, `curl` | Reads Envoy route config and `/stats/prometheus` |
| CRS contract | `EPSG:4326` ingress normalization; `EPSG:3857` for tile-aligned corridors | All tiers return the same canonical CRS |
| Routing headers | `x-idempotency-key`, `x-fallback-triggered`, `x-fallback-reason`, `x-domain-boundary` | Authoritative fallback-state vector |
| Dedup store | Redis cluster reachable as `redis-idem.internal:6379` | TTL-bounded idempotency cache |
| Access role | `mesh-routing-admin` (RBAC) | Required to mutate route tables and outlier detection |
| Telemetry | Prometheus scraping `istio_requests_total` and `envoy_cluster_*` | Drives fallback-activation alerting |

## Step-by-Step Implementation

Fallback chains are enforced at the gateway, never inside application code, so a degraded upstream is shed before it consumes the request budget. Each step below is verifiable with a diagnostic command before you proceed.

### 1. Define the tiered route table with timeout guardrails

The `VirtualService` establishes a three-tier hierarchy with a strict global `timeout` and a `perTryTimeout` that is deliberately smaller, so the gateway can evaluate fallback eligibility before the budget is exhausted. The primary carries `weight: 100` in steady state; weight is shifted at runtime when an incident is declared. This aligns with the routing precedence defined across the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) and prevents timeout propagation across domain boundaries.

<svg viewBox="-8 -32.54 671.21 186.14" role="img" aria-labelledby="fbr-timeouts-t fbr-timeouts-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fbr-timeouts-t">How the per-try timeout has to divide into the global budget across a three-tier chain</title><desc id="fbr-timeouts-d">Four timing values against a 3000 millisecond global budget drawn as a dashed line. A per-try timeout of 800 milliseconds across three tiers consumes 2400, leaving 600 for connection setup and the response. Raising the per-try timeout to 1200 consumes 3600 and overruns the global budget, so the third tier is never actually attempted — the chain reports exhaustion without ever having tried its last option. The relationship is arithmetic: per-try times the number of tiers must leave headroom inside the global timeout, or the deepest tier is decorative.</desc><rect x="-8" y="-32.54" width="671.21" height="186.14" fill="var(--c-bg)"/><text x="102.32" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">per-try 800 × 3 tiers</text><rect x="114.32" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.32" y="0" width="228.57" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="524.32" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">2400 ms</text><text x="578.77" y="14.5" font-size="9" fill="var(--c-text-soft)">600 ms headroom</text><text x="102.32" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">per-try 1000 × 3 tiers</text><rect x="114.32" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.32" y="38" width="285.71" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="524.32" y="52.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">3000 ms</text><text x="578.77" y="52.5" font-size="9" fill="var(--c-text-soft)">no headroom</text><text x="102.32" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">per-try 1200 × 3 tiers</text><rect x="114.32" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.32" y="76" width="342.86" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="524.32" y="90.5" font-size="10" fill="var(--c-danger)" font-weight="700">3600 ms</text><text x="578.77" y="90.5" font-size="9" fill="var(--c-text-soft)">tier 3 never tried</text><text x="102.32" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">per-try 1500 × 3 tiers</text><rect x="114.32" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.32" y="114" width="428.57" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="524.32" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">4500 ms</text><text x="578.77" y="128.5" font-size="9" fill="var(--c-text-soft)">tier 2 barely tried</text><line x1="400.03" y1="-10" x2="400.03" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="400.03" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">global budget</text></svg>


```yaml
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: routing-api-fallback-chain
  namespace: geospatial-mesh
spec:
  hosts: ["routing-api.mesh.internal"]
  http:
  - match:
    - uri:
        prefix: /v2/route
    route:
    - destination:
        host: routing-primary
        subset: v1
      weight: 100
    - destination:
        host: routing-secondary
        subset: v1
      weight: 0
    timeout: 1.5s
    retries:
      attempts: 1
      perTryTimeout: 0.5s          # MUST stay < global timeout
      retryOn: 5xx,reset,connect-failure,envoy-ratelimited
    headers:
      request:
        add:
          x-fallback-triggered: "false"
          x-fallback-reason: "none"
      response:
        add:
          x-mesh-routing-tier: "primary"
```

If `perTryTimeout >= timeout`, the single retry attempt consumes the whole budget and the gateway has no time to cascade to the secondary before the request expires — the most common silent misconfiguration in this pattern.

**Verify:** confirm the weighted clusters loaded exactly as committed.

```bash
istioctl proxy-config route <gateway-pod> \
  -n geospatial-mesh \
  --name routing-api-fallback-chain \
  -o json | \
  jq '.virtualHosts[].routes[].route.weightedClusters.clusters[] | {name, weight}'
```

### 2. Bound the primary with outlier detection

The `DestinationRule` ejects an unhealthy primary endpoint with circuit-breaker thresholds, so consecutive `5xx` responses pull the endpoint out of rotation rather than letting the gateway keep paying the per-try timeout. Connection-pool ceilings cap the blast radius of a saturated upstream.

```yaml
apiVersion: networking.istio.io/v1beta1
kind: DestinationRule
metadata:
  name: routing-primary-circuit-breaker
  namespace: geospatial-mesh
spec:
  host: routing-primary
  trafficPolicy:
    outlierDetection:
      consecutive5xxErrors: 3
      interval: 10s
      baseEjectionTime: 30s
      maxEjectionPercent: 25
    connectionPool:
      tcp:
        maxConnections: 1000
      http:
        h2UpgradePolicy: DEFAULT
        http1MaxPendingRequests: 500
        http2MaxRequests: 1000
```

**Verify:** confirm the breaker gauges are exported per cluster.

```bash
istioctl proxy-config endpoint <gateway-pod> -n geospatial-mesh \
  --cluster "outbound|443||routing-primary.geospatial-mesh.svc.cluster.local" \
  -o json | jq '.[].healthStatus'
```

### 3. Enforce idempotent fallback execution

A fallback hop must not re-run a spatial computation that the primary already started. Inject `x-idempotency-key: <sha256(payload+timestamp_window)>` at ingress; the secondary cluster validates the key against the Redis dedup store before resolving a route, returning the cached corridor on a hit. Payloads crossing into an adjacent spatial domain carry `x-domain-boundary: true`, which triggers the [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) bypass so the fallback returns a pre-aggregated corridor instead of re-running a heavy spatial join. Any secondary response that violates the producer contract is rejected — not propagated — and routed to the static cache tier, keeping fallback aligned with [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/).

**Verify:** replay an identical payload during a forced fallback and confirm the second request hits cache, not the upstream.

```bash
KEY=$(printf '%s' "from=-1.20,52.60|to=-0.98,52.81|crs=EPSG:4326|tw=2026-06-26T10" | sha256sum | cut -d' ' -f1)
for i in 1 2; do
  curl -s -D - -o /dev/null \
    -H "x-idempotency-key: $KEY" \
    -H "x-domain-boundary: true" \
    "http://routing-api.mesh.internal/v2/route" | grep -i 'x-cache'
done   # request 2 should report x-cache: HIT
```

### 4. Wire telemetry to fallback-activation thresholds

Fallback that exceeds 12% of total routing requests over a 5-minute window is an incident signal, not noise. Export the retry/timeout counters and the per-tier request rate to Prometheus, then alert on the activation ratio and the retry-to-timeout ratio that precedes upstream saturation.

<svg viewBox="-11.7 -11.7 519.27 224.6" role="img" aria-labelledby="fbr-tiers-t fbr-tiers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fbr-tiers-t">The chain, and the fact that every tier answers with its own provenance</title><desc id="fbr-tiers-d">A routing request tries the primary provider, then a secondary on failure, then a cached or lower-resolution result as the last resort. Each tier that answers attaches its own provenance — which provider, which chain position, what match quality, and whether the answer is degraded. The rail shows the failure the provenance prevents: a chain that returns a secondary result indistinguishable from a primary one converts an availability incident into a correctness incident, discovered late by whoever acted on the coordinate.</desc><defs><marker id="fbr-tiers-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="fbr-tiers-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-11.7" width="519.27" height="224.6" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Primary</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">full precision</text><rect x="180.74" y="0" width="122.08" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="241.78" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Secondary</text><text x="241.78" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">different reference data</text><rect x="367.57" y="0" width="128.1" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="431.62" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Cached / coarse</text><text x="431.62" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">last resort</text><line x1="120" y1="33" x2="176.74" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fbr-tiers-a-muted)"/><text x="148.37" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">on failure</text><line x1="306.83" y1="33" x2="363.57" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fbr-tiers-a-muted)"/><text x="335.2" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">on failure</text><line x1="241.78" y1="66" x2="241.78" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="247.78" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">unlabelled</text><line x1="431.62" y1="66" x2="431.62" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="437.62" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">unlabelled</text><line x1="241.78" y1="168" x2="335.47" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#fbr-tiers-a-warn)"/><rect x="341.47" y="135" width="154.2" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="418.57" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Correctness incident</text><text x="418.57" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">found late, by a consumer</text></svg>


```promql
# Retry-to-timeout ratio (> 0.35 indicates upstream saturation)
rate(envoy_cluster_upstream_rq_retry_total[5m])
  / rate(envoy_cluster_upstream_rq_timeout_total[5m])

# Fallback activation rate (> 0.12 triggers P2)
sum(rate(istio_requests_total{response_code="200",
  request_protocol="http",
  destination_service_name="routing-secondary"}[5m]))
/ sum(rate(istio_requests_total{destination_service_name=~"routing-.*"}[5m]))
```

**Verify:** pull the raw retry/timeout counters straight from the gateway sidecar.

```bash
kubectl exec <gateway-pod> -n geospatial-mesh -c istio-proxy -- \
  curl -s localhost:15000/stats/prometheus | \
  grep -E 'envoy_cluster_upstream_rq_(retry|timeout)_total'
```

### 5. Validate the chain before promotion

A fallback chain that has never been exercised is a fallback chain that does not work. Gate promotion on chaos injection: use Envoy fault injection to return `5xx` and `connect-failure` at 15% volume, then inject artificial latency (`500ms`, `800ms`, `1.2s`) at the primary and confirm the gateway aborts at the `1.5s` global timeout and resolves through the secondary within `0.8s`. Topology changes that move a fallback target must arrive through the [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/) rather than manual edits, so the route table and tenant entitlements move atomically.

```bash
# Force 25% of primary traffic to the static cache during a drill
kubectl patch virtualservice routing-api-fallback-chain -n geospatial-mesh --type merge -p \
  '{"spec":{"http":[{"route":[{"destination":{"host":"routing-primary","subset":"v1"},"weight":75},
   {"destination":{"host":"static-cache-cluster","subset":"v1"},"weight":25}]}]}}'
istioctl proxy-status   # confirm config propagated to every gateway pod
```

## Configuration Reference

| Field / Header | Scope | Required value | Effect |
|----------------|-------|----------------|--------|
| `timeout` | `VirtualService` route | `1.5s` | Global per-request budget across all tiers |
| `retries.perTryTimeout` | `VirtualService` retry | `0.5s` | Must stay strictly below `timeout` to allow cascade |
| `retries.retryOn` | `VirtualService` retry | `5xx,reset,connect-failure,envoy-ratelimited` | Conditions that arm the next tier |
| `x-idempotency-key` | Request header | `SHA-256(payload+timestamp_window)` | Redis-cached dedup across fallback hops |
| `x-domain-boundary` | Request header | `true` \| `false` | Diverts cross-domain payloads to pre-aggregated corridors |
| `x-fallback-reason` | Request header | `none` \| `timeout` \| `5xx` \| `schema` | Pins which tier and cause triggered fallback |
| `outlierDetection.consecutive5xxErrors` | `DestinationRule` | `3` | Errors before an endpoint is ejected |
| `outlierDetection.baseEjectionTime` | `DestinationRule` | `30s` | Minimum ejection duration; scales per re-ejection |
| `outlierDetection.maxEjectionPercent` | `DestinationRule` | `25` | Ceiling on simultaneously ejected endpoints |
| `connectionPool.http.http2MaxRequests` | `DestinationRule` | `1000` | Concurrent request ceiling before backpressure |

## Common Failure Modes & Fixes

Read the `x-fallback-reason` header and the per-tier metrics together — the pair localizes the failure to a specific hop.

**Fallback never fires — the request just times out at the client.**
Root cause: `perTryTimeout >= timeout`, so the lone retry consumes the whole budget and the gateway never reaches the secondary. Fix: set `perTryTimeout: 0.5s` against the `1.5s` global budget and re-dump the route — `istioctl proxy-config route <gateway-pod> -n geospatial-mesh -o json | jq '..|.perTryTimeout? // empty'`.

**Fallback activation rate climbs above 12% (5m).**
Root cause: the primary is shedding `5xx` faster than `consecutive5xxErrors` ejects it, usually from connection-pool exhaustion. Fix: confirm `http2MaxRequests` / `http1MaxPendingRequests` headroom, scale the primary horizontally, and verify outlier detection is actually ejecting — escalate to platform-engineering on-call as a P2.

**Secondary returns malformed geometry and consumers degrade silently.**
Root cause: schema drift between primary and secondary (coordinate order flip, nullable attribute, mismatched tile matrix set such as `ogc-tiles/v1.2.0-crs:EPSG:4326-res:10m`). Fix: enforce strict content-type negotiation at the fallback boundary so a contract violation is rejected to the static cache, then roll back the secondary deployment per [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/).

**Duplicate route corridors / double compute during fallover.**
Root cause: the `x-idempotency-key` is absent or its `timestamp_window` is too coarse, so the secondary re-runs a job the primary already materialized. Fix: inject the key at ingress, narrow the window to 1–5 minute buckets, and confirm `from`, `to`, and `crs` are all inside the digest before the TTL is set.

**Cross-domain timeout exceeds 2s under fallback.**
Root cause: the fallback path is running a synchronous spatial join across a domain boundary instead of bypassing it. Fix: set `x-domain-boundary: true` to engage the pre-aggregated corridor path, and offload genuinely heavy joins to the async worker described in [Optimizing async execution for spatial joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/optimizing-async-execution-for-spatial-joins/).

When degradation passes 25% activation (5m), declare a P1: shift `weight: 0` on `routing-primary` and `weight: 100` on `static-cache-cluster`, disable the heavy spatial query endpoints, and close the incident with a blameless review of timeout calibration and breaker thresholds.

## FAQ

### Why must perTryTimeout be smaller than the global timeout?

The global `timeout` is the budget for the *entire* request, including any fallback hop. If a single attempt is allowed to consume the whole budget, the gateway has no remaining time to evaluate fallback eligibility and dispatch to the secondary cluster, so the request just expires at the client. Keeping `perTryTimeout` (e.g. `0.5s`) well under the global `timeout` (e.g. `1.5s`) reserves headroom for at least one cascade before the budget is exhausted.

### How do I stop a fallback hop from re-running a spatial computation the primary already started?

Inject an `x-idempotency-key` derived from `SHA-256(payload + timestamp_window)` at ingress and have the secondary cluster check it against the Redis dedup store before resolving a route. A key already present returns the cached corridor with `x-cache: HIT`, so the fallback returns the same geometry the primary was computing instead of duplicating the join. Always include the origin, destination, and CRS in the digest so distinct queries cannot collide on one key.

### What activation rate should trigger an incident versus a warning?

Treat sustained fallback above 12% of total routing requests over a 5-minute window as a P2 — the primary is degrading faster than outlier detection can mask it. Above 25% over the same window, declare a P1 and shift full weight to the static cache. A single transient spike that clears inside one scrape interval is expected during deploys and does not warrant paging.

### How do I keep a secondary cluster from emitting incompatible geometry?

Enforce strict schema validation at the fallback boundary, not just at the primary. The secondary must satisfy the same producer–consumer contract — coordinate order, attribute nullability, tile matrix set, and CRS normalization to `EPSG:4326`. Reject any response that violates the contract straight to the static cache tier rather than letting malformed geometry reach a consumer, and version the contract so a secondary rollback is a single declarative change.

### Can I test the chain without a real upstream outage?

Yes — that is the only safe way to trust it. Use Envoy fault injection to return `5xx` and `connect-failure` at a controlled volume, inject graduated latency (`500ms`/`800ms`/`1.2s`) at the primary, and assert that the gateway aborts at the global timeout and resolves through the secondary within budget. Gate production promotion on these chaos checks plus an idempotency replay that confirms no duplicate-compute log lines.

## Related

- [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) — the parent reference for tiered, circuit-breaker-driven resolution.
- [Mapping API gateways to distributed GIS endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/mapping-api-gateways-to-distributed-gis-endpoints/) — the ingress route table this fallback chain extends.
- [Optimizing async execution for spatial joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/optimizing-async-execution-for-spatial-joins/) — where heavy joins go when a synchronous fallback would breach budget.
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — up one level to the routing architecture overview.

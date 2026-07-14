# Circuit Breaker Tuning for Geocoding Providers

Exponential backoff buys a degrading geocoder time to recover, but if the provider is genuinely failing, every retry still spends part of a fixed timeout budget the mesh cannot get back — so a hard breaker must eject the endpoint before it drains that budget across the whole fleet. This operation, part of [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) within the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), tunes Envoy outlier detection and connection-pool ceilings on geocoding upstreams — consecutive-`5xx` thresholds, ejection percentage, scan interval, and pending-request caps — so a failing provider is pulled from rotation fast and the request cascades to the fallback tier. It is the enforcement half of the pair whose retry logic lives in [Configuring Exponential Backoff for Nominatim Fallback](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/configuring-exponential-backoff-for-nominatim-fallback/).

*Figure — the breaker moves Closed → Open on consecutive failures, waits out the base ejection time, then probes Half-Open before it trusts the provider again.*

<svg viewBox="0 0 760 300" role="img" aria-labelledby="cb-title cb-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="cb-title">Circuit-breaker state machine for a geocoding upstream</title>
  <desc id="cb-desc">Three states. Closed passes traffic to the provider. On five consecutive 5xx errors inside the ten second interval the breaker ejects the endpoint and moves to Open, where all traffic goes to the fallback tier. After the base ejection time of thirty seconds it moves to Half-Open and admits a single probe request. A successful probe returns to Closed; a failed probe returns to Open with a longer ejection time.</desc>
  <defs>
    <marker id="cb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M182 96 H318" marker-end="url(#cb-arrow)"/>
    <path d="M470 120 Q540 160 470 200" marker-end="url(#cb-arrow)"/>
    <path d="M330 208 Q250 160 315 116" marker-end="url(#cb-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- Closed -->
    <rect x="34" y="62" width="148" height="72" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.9"/>
    <text x="108" y="90" font-size="13" font-weight="700" fill="#166534">Closed</text>
    <text x="108" y="110" font-size="9.5" fill="var(--c-text-soft)">traffic to provider</text>
    <text x="108" y="125" font-size="9.5" fill="var(--c-text-soft)">counting 5xx</text>
    <!-- Open -->
    <rect x="318" y="62" width="152" height="72" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/>
    <text x="394" y="90" font-size="13" font-weight="700">Open (ejected)</text>
    <text x="394" y="110" font-size="9.5" fill="var(--c-text-soft)">all traffic to fallback</text>
    <text x="394" y="125" font-size="9.5" fill="var(--c-text-soft)">wait baseEjectionTime</text>
    <!-- Half-Open -->
    <rect x="318" y="200" width="152" height="72" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.9"/>
    <text x="394" y="228" font-size="13" font-weight="700" fill="var(--c-teal)">Half-Open</text>
    <text x="394" y="248" font-size="9.5" fill="var(--c-text-soft)">admit one probe</text>
    <text x="394" y="263" font-size="9.5" fill="var(--c-text-soft)">success or re-eject</text>
    <!-- edge labels -->
    <text x="250" y="82" font-size="9.5" font-weight="600" fill="var(--c-text-soft)">5 consecutive 5xx</text>
    <text x="556" y="164" font-size="9.5" font-weight="600" fill="var(--c-text-soft)">after 30s</text>
    <text x="214" y="164" font-size="9.5" font-weight="600" fill="var(--c-text-soft)">probe ok</text>
    <!-- self loop note on half-open -->
    <rect x="520" y="214" width="196" height="44" rx="8" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="618" y="233" font-size="9.5" font-weight="600">probe fails</text>
    <text x="618" y="248" font-size="9" fill="var(--c-text-soft)">back to Open, longer eject</text>
    <path d="M470 236 H520" fill="none" stroke="currentColor" stroke-width="1.4" marker-end="url(#cb-arrow)"/>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Service mesh | Istio `>= 1.20`, Envoy v3 xDS API | `DestinationRule` outlier detection |
| Upstreams | `geocode-primary`, `geocode-secondary` in `geospatial-mesh` | Fallback to `nominatim.mesh.internal` |
| CLI tools | `istioctl`, `kubectl`, `curl`, `jq` | Config dump + Envoy `/stats` access |
| CRS contract | All providers normalize to `EPSG:4326` on return | Breaker is CRS-agnostic; contract enforced downstream |
| Timeout budget | Global request `timeout: 4s` (from the backoff page) | Breaker must eject well inside this |
| Telemetry | Prometheus scraping `envoy_cluster_outlier_detection_*` | Drives ejection alerting |
| Access role | `mesh-routing-admin` (RBAC) | Zero-trust: only admins mutate breaker thresholds |
| Env vars | `PRIMARY_HOST`, `NAMESPACE=geospatial-mesh` | Referenced by the verification commands |

## Step-by-Step Implementation

The breaker has two independent controls that must both be set: outlier detection ejects a *failing* endpoint, and connection-pool limits stop a *saturated* one from queuing work it can never serve. Tune both, then prove ejection actually fires under fault injection.

### 1. Set outlier detection on the primary geocoder

`consecutive5xxErrors` is the trip threshold; `interval` is how often Envoy scans; `baseEjectionTime` is the minimum time out of rotation, multiplied on each re-ejection; `maxEjectionPercent` caps how much of the pool can be ejected at once so you never eject your way into zero capacity.

```yaml
apiVersion: networking.istio.io/v1beta1
kind: DestinationRule
metadata:
  name: geocode-primary-circuit-breaker
  namespace: geospatial-mesh
spec:
  host: geocode-primary
  trafficPolicy:
    outlierDetection:
      consecutive5xxErrors: 5        # trip after 5 straight 5xx
      interval: 10s                  # scan window
      baseEjectionTime: 30s          # min time ejected; scales per re-eject
      maxEjectionPercent: 50         # never eject more than half the pool
      minHealthPercent: 40           # stop ejecting below 40% healthy
```

Verify the rule is applied and parsed:

```bash
istioctl proxy-config cluster <gateway-pod> -n geospatial-mesh \
  --fqdn "geocode-primary.geospatial-mesh.svc.cluster.local" -o json | \
  jq '.[].outlierDetection'
```

### 2. Cap the connection pool to bound the blast radius

Outlier detection handles endpoints returning errors; connection-pool ceilings handle an endpoint that is merely slow. `http2MaxRequests` and `http1MaxPendingRequests` cap in-flight and queued work so a stalled provider sheds load with `503` instead of absorbing the whole timeout budget.

```yaml
    connectionPool:
      tcp:
        maxConnections: 400
        connectTimeout: 250ms
      http:
        http1MaxPendingRequests: 200   # queue ceiling before backpressure
        http2MaxRequests: 400          # concurrent request ceiling
        maxRequestsPerConnection: 100  # recycle connections periodically
```

Verify the ceilings loaded:

```bash
istioctl proxy-config cluster <gateway-pod> -n geospatial-mesh \
  --fqdn "geocode-primary.geospatial-mesh.svc.cluster.local" -o json | \
  jq '.[].circuitBreakers.thresholds'
```

### 3. Confirm ejection fires under injected faults

A breaker never exercised is a breaker you cannot trust. Inject `5xx` above the trip threshold and confirm the endpoint leaves rotation and traffic moves to the fallback within one scan interval.

```bash
# Force the primary to return 5xx, then watch the ejection counter climb.
kubectl exec <gateway-pod> -n geospatial-mesh -c istio-proxy -- \
  curl -s localhost:15000/stats | \
  grep -E 'geocode-primary.*(outlier_detection.ejections_active|ejections_enforced_consecutive_5xx)'
```

`ejections_active` should reach `1` within `interval` of the fifth consecutive `5xx`, and the fallback tier's request rate should rise correspondingly.

### 4. Tune the ejection window against the timeout budget

The breaker must trip well before the fleet's `4s` timeout budget is exhausted. With `interval: 10s` the worst-case detection latency is one scan; keep `consecutive5xxErrors` low enough that a fast-failing provider is ejected inside two or three scans, not minutes.

```bash
# Measure detection-to-ejection latency during a drill.
istioctl proxy-config endpoint <gateway-pod> -n geospatial-mesh \
  --cluster "outbound|443||geocode-primary.geospatial-mesh.svc.cluster.local" \
  -o json | jq '.[] | {address, health: .healthStatus}'
```

If a provider stays `HEALTHY` after clearly returning errors, `consecutive5xxErrors` is too high or the failures are not classified as `5xx` — check for `429`/`connect-failure` that outlier detection ignores by default.

### 5. Alert on ejection so a breaker trip pages, not hides

An ejected primary is an incident even though the fallback is masking it. Export the outlier gauges and alert when any geocoding cluster holds an active ejection for longer than one base ejection time.

```promql
# Any geocoding upstream ejected for > baseEjectionTime
max_over_time(
  envoy_cluster_outlier_detection_ejections_active{
    envoy_cluster_name=~"outbound.*geocode-.*"}[1m]
) > 0
```

Verify the gauge is scraped:

```bash
kubectl exec <gateway-pod> -n geospatial-mesh -c istio-proxy -- \
  curl -s localhost:15000/stats/prometheus | \
  grep 'envoy_cluster_outlier_detection_ejections_active'
```

## Configuration Reference

| Field | Scope | Value | Effect |
|-------|-------|-------|--------|
| `consecutive5xxErrors` | `outlierDetection` | `5` | Straight `5xx` before ejection |
| `interval` | `outlierDetection` | `10s` | How often Envoy scans for outliers |
| `baseEjectionTime` | `outlierDetection` | `30s` | Minimum ejection; multiplied per re-eject |
| `maxEjectionPercent` | `outlierDetection` | `50` | Ceiling on simultaneously ejected endpoints |
| `minHealthPercent` | `outlierDetection` | `40` | Halts ejection below this healthy fraction |
| `maxConnections` | `connectionPool.tcp` | `400` | Upstream TCP connection ceiling |
| `connectTimeout` | `connectionPool.tcp` | `250ms` | Fast-fail on connect so budget isn't drained |
| `http1MaxPendingRequests` | `connectionPool.http` | `200` | Queue depth before backpressure `503` |
| `http2MaxRequests` | `connectionPool.http` | `400` | Concurrent request ceiling |
| `maxRequestsPerConnection` | `connectionPool.http` | `100` | Recycles connections to rebalance endpoints |

## Common Failure Modes & Fixes

- **Symptom:** the primary keeps draining the timeout budget and never ejects. **Root cause:** failures are `429` or `connect-failure`, which `consecutive5xxErrors` does not count. **Fix:** add `consecutiveGatewayErrors` and `consecutiveLocalOriginFailures` so connect and gateway faults also trip the breaker.
- **Symptom:** ejecting the primary takes the whole pool down. **Root cause:** `maxEjectionPercent` is too high or `minHealthPercent` too low, so Envoy ejects every endpoint at once. **Fix:** cap `maxEjectionPercent: 50` and set `minHealthPercent: 40` so a common upstream fault cannot zero out capacity.
- **Symptom:** the breaker flaps — eject, admit, eject — every interval. **Root cause:** `baseEjectionTime` is shorter than the provider's recovery time, so the Half-Open probe keeps failing. **Fix:** raise `baseEjectionTime`; each re-ejection already multiplies it, but the base must exceed a typical recovery.
- **Symptom:** a slow-but-not-erroring provider stalls requests. **Root cause:** connection-pool ceilings are unset, so pending requests pile up inside the timeout. **Fix:** set `http1MaxPendingRequests` and `http2MaxRequests` so saturation sheds as `503` and cascades to the fallback.
- **Symptom:** the breaker trips silently and no one notices until the fallback also degrades. **Root cause:** no alert on `ejections_active`. **Fix:** wire the Step 5 PromQL alert so any geocoding ejection pages, and pair it with the [Configuring Exponential Backoff for Nominatim Fallback](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/configuring-exponential-backoff-for-nominatim-fallback/) retry metrics to localize the cause.

## FAQ

### How does the circuit breaker relate to exponential backoff?

They are complementary layers. Backoff decides *how* a single client retries a wobbly provider; the breaker decides *whether* the fleet should keep talking to it at all. Backoff smooths transient blips, but if a provider is genuinely down, retries only spend timeout budget. The breaker ejects the endpoint after `consecutive5xxErrors`, so retries stop mesh-wide and traffic cascades to the fallback instead of each client rediscovering the outage.

### What should consecutive5xxErrors be set to?

Low enough that a fast-failing provider leaves rotation within two or three scan intervals, but not so low that a single burst of unrelated `5xx` trips it. Five straight errors inside a `10s` interval is a reasonable default for a geocoder: it tolerates isolated blips while ejecting a persistently failing endpoint in well under the `4s` timeout budget once the pattern is sustained.

### Why cap maxEjectionPercent and set minHealthPercent?

A correlated fault — a bad deploy, a shared dependency outage — can make every endpoint in a pool return `5xx` at once. Without a ceiling, Envoy would eject all of them and you would have zero capacity and nothing left to probe back to health. `maxEjectionPercent: 50` and `minHealthPercent: 40` guarantee a floor of live endpoints so the breaker degrades gracefully instead of amputating the whole upstream.

### Do connection-pool limits and outlier detection overlap?

No — they catch different failure shapes. Outlier detection reacts to endpoints returning *errors*. Connection-pool limits react to endpoints that are *slow*: an upstream that accepts requests but answers late will pass the `5xx` check while quietly consuming the timeout budget. Capping `http2MaxRequests` and `http1MaxPendingRequests` makes that saturation shed as `503`, which then also feeds the outlier counters. You need both for a provider that fails in either mode.

## Related

- [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) — parent reference for tiered geocoder resolution.
- [Configuring Exponential Backoff for Nominatim Fallback](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/configuring-exponential-backoff-for-nominatim-fallback/) — the retry logic the breaker backstops when it stops paying off.
- [Building Fallback Chains for Routing APIs](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/building-fallback-chains-for-routing-apis/) — the multi-tier cascade an ejection triggers.
- [Mapping API Gateways to Distributed GIS Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/mapping-api-gateways-to-distributed-gis-endpoints/) — the ingress route table these breakers protect.
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — up one level to the routing architecture overview.

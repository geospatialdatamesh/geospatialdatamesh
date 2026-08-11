# Configuring Exponential Backoff for Nominatim Fallback

When a primary geocoder starts to degrade — rising latency, intermittent `503`s, sporadic rate-limit rejections — retrying it immediately and in lockstep only synchronizes every caller into a thundering herd that finishes the provider off. This operation, part of [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) within the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), configures exponential backoff with full jitter on the primary before failing over to a self-hosted Nominatim tier, sizing the base, cap, and retry count so retries spread out, respect the provider's rate limit, and stay idempotent so a slow-but-eventual success is never geocoded twice. It works hand in glove with [Circuit Breaker Tuning for Geocoding Providers](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/circuit-breaker-tuning-for-geocoding-providers/), which ejects a provider the moment backoff stops paying off.

*Figure — each retry waits a random interval inside an exponentially growing window, capped, until the retry budget is spent and the request fails over to Nominatim.*

<svg viewBox="24 12 782 254" role="img" aria-labelledby="bo-title bo-desc" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="bo-title">Exponential backoff with full jitter before Nominatim failover</title>
  <desc id="bo-desc">A timeline of geocoding attempts against the primary. Attempt zero fails. Retry one waits a random delay within a 200 millisecond window, retry two within a 400 millisecond window, retry three within an 800 millisecond window, each capped at two seconds. The actual jittered delay is shown as a shorter bar inside each window. After the third retry the budget is exhausted and the request fails over to the Nominatim fallback tier, which returns a normalized EPSG:4326 result.</desc>
  <defs>
    <marker id="bo-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="24" y="12" width="782" height="254" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M40 250 H790" marker-end="url(#bo-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- attempt 0 -->
    <rect x="52" y="196" width="96" height="44" rx="8" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="100" y="216" font-size="10.5" font-weight="700" text-anchor="middle">attempt 0</text>
    <text x="100" y="231" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">fail</text>
    <!-- window 1 -->
    <rect x="168" y="150" width="120" height="90" rx="8" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.2" opacity="0.85"/>
    <text x="228" y="140" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">window 200ms</text>
    <rect x="180" y="196" width="52" height="44" rx="6" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.5"/>
    <text x="206" y="216" font-size="10" font-weight="700" fill="var(--c-teal)" text-anchor="middle">retry 1</text>
    <text x="206" y="231" font-size="8.5" fill="var(--c-text-soft)" text-anchor="middle">jitter</text>
    <!-- window 2 -->
    <rect x="300" y="122" width="140" height="118" rx="8" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.2" opacity="0.85"/>
    <text x="370" y="112" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">window 400ms</text>
    <rect x="312" y="196" width="72" height="44" rx="6" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.5"/>
    <text x="348" y="216" font-size="10" font-weight="700" fill="var(--c-teal)" text-anchor="middle">retry 2</text>
    <text x="348" y="231" font-size="8.5" fill="var(--c-text-soft)" text-anchor="middle">jitter</text>
    <!-- window 3 -->
    <rect x="452" y="94" width="180" height="146" rx="8" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.2" opacity="0.85"/>
    <text x="542" y="84" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">window 800ms · cap 2s</text>
    <rect x="464" y="196" width="96" height="44" rx="6" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.5"/>
    <text x="512" y="216" font-size="10" font-weight="700" fill="var(--c-teal)" text-anchor="middle">retry 3</text>
    <text x="512" y="231" font-size="8.5" fill="var(--c-text-soft)" text-anchor="middle">jitter</text>
    <!-- failover -->
    <rect x="648" y="182" width="132" height="58" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.8"/>
    <text x="714" y="206" font-size="11" font-weight="700" fill="var(--c-green-text)" text-anchor="middle">Nominatim tier</text>
    <text x="714" y="224" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">EPSG:4326 result</text>
    <!-- budget note -->
    <rect x="300" y="28" width="240" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal-dark)" stroke-width="1.5"/>
    <text x="420" y="46" font-size="10.5" font-weight="700" fill="var(--c-teal-dark)" text-anchor="middle">delay = random(0, min(cap, base·2^n))</text>
    <text x="420" y="61" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">full jitter · idempotent retries</text>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Fallback tier | Self-hosted Nominatim reachable as `nominatim.mesh.internal` | Last-resort geocoder; rate-limited |
| Service mesh | Istio `>= 1.20`, Envoy v3 xDS | For gateway-level retry policy |
| Client library | `python3` with `requests >= 2.31` | Reference client-side backoff implementation |
| CLI tools | `curl`, `jq`, `istioctl` | Verifies retry headers and route config |
| CRS contract | All tiers normalize to `EPSG:4326` lon/lat | Coordinate order asserted before return |
| Idempotency | `x-idempotency-key: SHA-256(query+crs)` | Prevents a slow success being geocoded twice |
| Rate limits | Primary `50 rps`; Nominatim `1 rps` per client | Backoff must never exceed either |
| Access role | `mesh-routing-admin` for gateway policy | Zero-trust: clients cannot widen retry budget |

## Step-by-Step Implementation

Backoff is enforced in two places that must agree: the client library spreads its own retries with full jitter, and the Envoy gateway caps the total retry budget so no client can exceed the provider's rate limit. Each step verifies before moving on.

### 1. Implement full-jitter backoff in the client

Full jitter — `random(0, min(cap, base * 2**n))` — decorrelates retries across callers far better than equal or "equal jitter" schemes, which is what stops a thundering herd. Cap the window so a late attempt never blocks longer than the request budget.

<svg viewBox="-8 -32.54 690.67 186.14" role="img" aria-labelledby="bo-jitter-t bo-jitter-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="bo-jitter-t">Why full jitter and deterministic backoff behave differently under a synchronized failure</title><desc id="bo-jitter-d">Peak requests per second arriving at a recovering provider from 500 clients that all failed at the same moment, under four retry strategies, against a 200 requests-per-second capacity line. Immediate retry delivers 500. Fixed delay delivers the same 500, merely one second later, because every client waits the same interval. Deterministic exponential backoff still delivers 500 in a spike at each doubling. Full jitter spreads the same 500 retries uniformly across the window and peaks at about 62, which is the only one of the four the recovering provider can absorb.</desc><rect x="-8" y="-32.54" width="690.67" height="186.14" fill="var(--c-bg)"/><text x="103.57" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">immediate retry</text><rect x="115.57" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.57" y="0" width="333.33" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="525.57" y="14.5" font-size="10" fill="var(--c-danger)" font-weight="700">500/s</text><text x="103.57" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">fixed 1s delay</text><rect x="115.57" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.57" y="38" width="333.33" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="525.57" y="52.5" font-size="10" fill="var(--c-danger)" font-weight="700">500/s</text><text x="567.72" y="52.5" font-size="9" fill="var(--c-text-soft)">same spike, later</text><text x="103.57" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">exponential, no jitter</text><rect x="115.57" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.57" y="76" width="333.33" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="525.57" y="90.5" font-size="10" fill="var(--c-danger)" font-weight="700">500/s</text><text x="567.72" y="90.5" font-size="9" fill="var(--c-text-soft)">spike per doubling</text><text x="103.57" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">full jitter</text><rect x="115.57" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.57" y="114" width="41.33" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="525.57" y="128.5" font-size="10" fill="var(--c-green-text)" font-weight="700">62/s</text><text x="567.72" y="128.5" font-size="9" fill="var(--c-text-soft)">spread across the window</text><line x1="248.9" y1="-10" x2="248.9" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="248.9" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">provider capacity</text></svg>


```python
import random, time, hashlib, requests

BASE, CAP, MAX_RETRIES = 0.2, 2.0, 3   # seconds, seconds, count

def geocode(query, crs="EPSG:4326"):
    key = hashlib.sha256(f"{query}|{crs}".encode()).hexdigest()
    headers = {"x-idempotency-key": key}
    for n in range(MAX_RETRIES + 1):
        r = requests.get("http://geocode-primary.mesh.internal/v1/search",
                         params={"q": query, "crs": crs}, headers=headers, timeout=1.0)
        if r.status_code < 500 and r.status_code != 429:
            return r.json()                      # success or a real 4xx
        delay = random.uniform(0, min(CAP, BASE * (2 ** n)))   # full jitter
        time.sleep(delay)
    return nominatim_fallback(query, crs, headers)  # budget exhausted
```

Verify the delays actually grow and vary run to run:

```bash
python3 -c "import random; BASE,CAP=0.2,2.0; \
print([round(random.uniform(0,min(CAP,BASE*2**n)),3) for n in range(4)])"
# windows grow 0.2 -> 0.4 -> 0.8 -> 1.6, jittered, none above 2.0
```

### 2. Route the fallback to Nominatim idempotently

The fallback carries the same `x-idempotency-key`, so if the primary eventually succeeded on a request the client had already abandoned, the dedup gate returns that result instead of geocoding again. This is the same key discipline the routing fallback chain uses.

```python
def nominatim_fallback(query, crs, headers):
    r = requests.get("http://nominatim.mesh.internal/search",
                     params={"q": query, "format": "jsonv2"},
                     headers=headers, timeout=3.0)
    r.raise_for_status()
    hit = r.json()[0]
    # Normalize to the mesh CRS contract before returning.
    return {"lon": float(hit["lon"]), "lat": float(hit["lat"]), "crs": crs}
```

Verify a replayed query does not double-geocode:

```bash
KEY=$(printf '%s' "1600 Pennsylvania Ave|EPSG:4326" | sha256sum | cut -d' ' -f1)
for i in 1 2; do
  curl -s -D - -o /dev/null -H "x-idempotency-key: $KEY" \
    "http://geocode-primary.mesh.internal/v1/search?q=1600+Pennsylvania+Ave" | grep -i 'x-cache'
done   # request 2 should report x-cache: HIT
```

### 3. Cap the retry budget at the Envoy gateway

Gateway retries are the backstop for clients that misbehave. `retryOn` arms on the same conditions; `perTryTimeout` times each attempt; and the total attempts times the per-try timeout must stay inside the global `timeout`.

<svg viewBox="-11.7 -12 542.83 224.9" role="img" aria-labelledby="bo-budget-t bo-budget-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="bo-budget-t">Where the retry budget is owned, and what happens when two layers both retry</title><desc id="bo-budget-d">A single retry owner is the workable arrangement: the client attempts once, the gateway owns the retry policy because it holds the outlier-detection state that says whether retrying is even sensible, and the total attempt budget stays inside the provider rate limit. The rail shows the multiplication that follows from two layers each retrying three times: nine requests reach the upstream from one client action, and a second such layer makes it twenty-seven — turning a partial outage into a self-inflicted load spike on a provider that is already struggling.</desc><defs><marker id="bo-budget-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="bo-budget-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="542.83" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Client</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">attempts once</text><rect x="191.6" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="249.6" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Gateway</text><text x="249.6" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">owns the retry policy</text><rect x="403.13" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="461.13" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Provider</text><text x="461.13" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">within its rate limit</text><line x1="120" y1="33" x2="187.6" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#bo-budget-a-muted)"/><text x="153.8" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">one attempt</text><line x1="311.6" y1="33" x2="399.13" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#bo-budget-a-muted)"/><text x="355.37" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">budgeted retries</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">client also retries ×3</text><line x1="58" y1="168" x2="361.58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#bo-budget-a-warn)"/><rect x="367.58" y="135" width="151.55" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="443.36" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">9 upstream requests</text><text x="443.36" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">from one client action</text></svg>


```yaml
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: geocode-primary-backoff
  namespace: geospatial-mesh
spec:
  hosts: ["geocode-primary.mesh.internal"]
  http:
  - route:
    - destination: { host: geocode-primary, subset: v1 }
    timeout: 4s
    retries:
      attempts: 3
      perTryTimeout: 1s                       # 3 x 1s < 4s global budget
      retryOn: 5xx,reset,connect-failure,retriable-status-codes
      retriableStatusCodes: [429]             # honor rate-limit as retriable
      backoff:
        baseInterval: 0.2s                     # matches client BASE
        maxInterval: 2s                        # matches client CAP
```

Verify the policy loaded exactly as committed:

```bash
istioctl proxy-config route <gateway-pod> -n geospatial-mesh \
  --name geocode-primary-backoff -o json | \
  jq '.virtualHosts[].routes[].route.retryPolicy | {numRetries, retryOn, perTryTimeout}'
```

### 4. Keep backoff inside the Nominatim rate limit

Nominatim tolerates roughly `1 rps` per client. The failover path must not itself become a herd, so serialize fallbacks behind a token bucket and confirm the effective rate under a burst.

```bash
# Fire 10 fallbacks and confirm they land no faster than ~1 rps.
for i in $(seq 1 10); do
  curl -s -o /dev/null -w '%{time_starttransfer}\n' \
    "http://nominatim.mesh.internal/search?q=test$i&format=jsonv2"
done | awk '{print NR": "$1"s"}'
```

If the inter-arrival gap drops below one second, tighten the client-side bucket before Nominatim starts returning `429`.

## Configuration Reference

| Parameter | Scope | Value | Rationale |
|-----------|-------|-------|-----------|
| `BASE` / `baseInterval` | client + gateway | `0.2s` | First backoff window; doubles per retry |
| `CAP` / `maxInterval` | client + gateway | `2s` | Ceiling so a late retry never blocks the budget |
| `MAX_RETRIES` / `attempts` | client + gateway | `3` | Retry ladder before failover |
| jitter | client | full | `random(0, min(cap, base·2ⁿ))` decorrelates callers |
| `retryOn` | gateway | `5xx,reset,connect-failure,retriable-status-codes` | Conditions that arm a retry |
| `retriableStatusCodes` | gateway | `[429]` | Treats rate-limit as backoff-worthy, not fatal |
| `perTryTimeout` | gateway | `1s` | Bounds each attempt; `attempts × perTry < timeout` |
| `timeout` | gateway | `4s` | Global budget across all retries + failover |
| `x-idempotency-key` | header | `SHA-256(query+crs)` | Stops a slow success being geocoded twice |

## Common Failure Modes & Fixes

- **Symptom:** the primary recovers, then immediately collapses again. **Root cause:** fixed-interval retries synchronized every client into a thundering herd. **Fix:** switch to full jitter (`random(0, min(cap, base*2**n))`); confirm delays vary run to run with the Step 1 check.
- **Symptom:** clients keep hammering a rate-limited primary. **Root cause:** `429` was treated as a hard failure and never retried with backoff. **Fix:** add `429` to `retriableStatusCodes` and honor `Retry-After` when present.
- **Symptom:** the request times out before failover fires. **Root cause:** `attempts × perTryTimeout ≥ timeout`, so the budget is spent inside retries. **Fix:** keep `3 × 1s` under the `4s` global `timeout`, leaving headroom for the Nominatim hop.
- **Symptom:** an address is geocoded twice — once by a late primary success and once by the fallback. **Root cause:** missing or query-only idempotency key. **Fix:** derive the key from `SHA-256(query+crs)` and check it on both tiers, as in Step 2.
- **Symptom:** Nominatim starts returning `429` during an incident. **Root cause:** every abandoned primary request failed over at once, exceeding `1 rps`. **Fix:** serialize fallbacks behind a token bucket and let the [Circuit Breaker Tuning for Geocoding Providers](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/circuit-breaker-tuning-for-geocoding-providers/) eject the primary so retries stop sooner.

## FAQ

### Why full jitter instead of a fixed or exponential-but-deterministic delay?

Deterministic backoff makes every client wait the same interval, so they all retry at the same instant and re-synchronize into a herd that keeps a recovering provider down. Full jitter draws each delay uniformly from `0` to the current window, which spreads retries across the whole interval and decorrelates callers. It is the scheme that empirically minimizes both completion time and load on a struggling upstream.

### How do base, cap, and max-retries relate to the request timeout?

The worst-case total wait is roughly the sum of the capped windows plus the per-try timeouts. With `base=0.2s`, `cap=2s`, and three retries the backoff waits stay small, and the gateway enforces `attempts × perTryTimeout < timeout` so the budget always leaves room for the Nominatim failover hop. If you widen any of them, re-check that inequality or the request will expire before it ever fails over.

### Why must retries carry an idempotency key?

A retry can race a slow original request. If the primary eventually completes work the client already abandoned, and the fallback also geocodes the same address, you get duplicate results and double the provider load. Keying retries on `SHA-256(query+crs)` and checking that key on every tier means the second execution returns the cached result instead of geocoding again.

### Should a 429 from the primary count as a retryable failure?

Yes, but with backoff and preferably honoring `Retry-After`. A `429` means the provider is rate-limiting you, not that the request is malformed, so an immediate retry only makes it worse. Add `429` to `retriableStatusCodes` so it arms the exponential-backoff ladder; if the limit persists across the whole budget, fail over to Nominatim rather than retrying indefinitely.

### Does the backoff budget need to account for the retries the gateway is already performing?

Yes, and forgetting to is the usual cause of a retry storm. Client-side backoff and gateway-level retry policy multiply rather than add: three client attempts against a gateway configured for three retries each produces nine requests to the upstream, and a chain of two such layers produces twenty-seven. Under a partial outage that turns a manageable failure rate into a self-inflicted load spike on a provider that is already struggling. Pick one layer to own retries — the gateway is usually the right one, since it has the outlier-detection state to know whether retrying is even sensible — and configure the other to attempt once. Where both must retry, the total attempt budget across layers, not the per-layer count, is the number that has to stay within the provider's rate limit.

## Related

- [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) — parent reference for tiered geocoder resolution.
- [Circuit Breaker Tuning for Geocoding Providers](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/circuit-breaker-tuning-for-geocoding-providers/) — ejects a provider once backoff stops helping.
- [Building Fallback Chains for Routing APIs](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/building-fallback-chains-for-routing-apis/) — the multi-tier cascade this backoff feeds into.
- [Tuning Redis Idempotency Cache TTL for Spatial Jobs](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/tuning-redis-idempotency-cache-ttl-for-spatial-jobs/) — sizing the dedup TTL that spans the retry window.
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — up one level to the routing architecture overview.

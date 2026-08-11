# Token Bucket Limits for OGC API Endpoints

Configuring a concrete, per-API-key token bucket for OGC API Tiles and Features so that a bounded burst is admitted, a sustained rate is capped, and a deep tile-pyramid crawl costs proportionally more tokens than a shallow overview read. This is the hands-on configuration behind the [Rate Limiting Spatial API Traffic](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/) pattern inside the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/): you attach an Envoy token-bucket filter keyed on the consumer's API key, weight each request by its OGC API Tiles zoom level, and prove with `curl` that a client sees `200`s while it has tokens and a clean `429` with `Retry-After` the moment its bucket empties. It reuses the tenant identity resolved by the [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) edge.

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Gateway | Envoy `>= 1.27` (v3 xDS API) | Local or global rate-limit filter support |
| Global store | Redis reachable as `redis-ratelimit.internal:6379` | Only needed for exact cross-replica fairness |
| Orchestration | `kubectl` against the `gateway` namespace | Config dump + rolling restart access |
| Inspection tools | `curl`, `jq` | Reads admin `:15000/stats` and response headers |
| Consumer key | `X-API-Key` header on every request | Descriptor key; missing → shared anonymous bucket |
| OGC API surface | Tiles `/tiles/{tileMatrixSet}/{z}/{y}/{x}`, Features `/collections/*/items` | `z` drives token weight |
| CRS contract | `EPSG:3857` for tiles, `EPSG:4326` for feature bbox | Unchanged by rate limiting |
| Access role | `mesh-routing-admin` (RBAC) | Required to mutate rate-limit config |

## Step-by-Step Implementation

Configure the bucket first, then layer zoom-weighting, then verify the `429` boundary with real requests. Each step ends with a verification command so you never advance on an unverified change.

### 1. Attach a per-API-key token bucket to the OGC API route

Define an Envoy local rate-limit filter whose descriptor is keyed on `X-API-Key`, so each consumer draws from its own bucket. The bucket admits a `600`-token burst and refills `100` tokens every `6s` for a sustained ceiling near `1000/min` — matched to interactive tile reads, where isolating a bulk crawler is the goal, the same principle as [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/).

<svg viewBox="-11.7 -12 519.02 224.9" role="img" aria-labelledby="tb-flow-t tb-flow-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tb-flow-t">How a request is priced, charged and answered by the bucket</title><desc id="tb-flow-d">An OGC API request is priced by tile-pyramid depth, charged against the per-API-key bucket, and served if tokens remain. The bucket refills at a fixed interval independent of traffic. A request arriving with an empty bucket receives a 429 whose Retry-After is computed from the actual refill schedule rather than a constant, and the response reports tokens charged and remaining so the caller can pace itself rather than discovering the limit by being throttled.</desc><defs><marker id="tb-flow-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="tb-flow-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="519.02" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Price by depth</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">zoom → tokens</text><rect x="165.7" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="223.7" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Charge bucket</text><text x="223.7" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">per API key</text><rect x="379.32" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="437.32" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Served</text><text x="437.32" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">balance in headers</text><line x1="120" y1="33" x2="161.7" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#tb-flow-a-muted)"/><text x="140.85" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">priced</text><line x1="285.7" y1="33" x2="375.32" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#tb-flow-a-muted)"/><text x="330.51" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">tokens available</text><line x1="223.7" y1="66" x2="223.7" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="229.7" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">bucket empty</text><line x1="223.7" y1="168" x2="331.54" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#tb-flow-a-warn)"/><rect x="337.54" y="135" width="157.78" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="416.43" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">429 + real Retry-After</text><text x="416.43" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">from the refill schedule</text></svg>


```yaml
# ogc-tiles route with a per-consumer token bucket. Rejections emit 429, and
# the descriptor keys on X-API-Key so one crawler cannot drain another's bucket.
name: envoy.filters.http.local_ratelimit
typed_config:
  "@type": type.googleapis.com/envoy.extensions.filters.http.local_ratelimit.v3.LocalRateLimit
  stat_prefix: ogc_tiles_rl
  token_bucket:
    max_tokens: 600
    tokens_per_fill: 100
    fill_interval: 6s
  filter_enabled:  { default_value: { numerator: 100, denominator: HUNDRED } }
  filter_enforced: { default_value: { numerator: 100, denominator: HUNDRED } }
  descriptors:
    - entries:
        - key: consumer
          value: per-api-key
      token_bucket:            # per-consumer override of the default bucket
        max_tokens: 600
        tokens_per_fill: 100
        fill_interval: 6s
  status: { code: TooManyRequests }
```

**Verify:** confirm the filter loaded and the bucket is defined as committed.

```bash
curl -s localhost:15000/config_dump | \
  jq '.. | select(.stat_prefix? == "ogc_tiles_rl") | .token_bucket'
# expect max_tokens 600, tokens_per_fill 100, fill_interval 6s
```

### 2. Weight requests by tile-pyramid depth

A flat cost lets a deep-zoom crawl drain the same as an overview, which does not reflect backend cost. Assign a higher token cost to deeper OGC API Tiles zoom levels by matching the `{z}` path segment and applying a `hits_addend`, so a level-18 tile consumes more of the bucket than a level-6 tile.

<svg viewBox="-8 -32.54 570.4 224.14" role="img" aria-labelledby="tb-weights-t tb-weights-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tb-weights-t">Token weight by zoom level, and the coverage that justifies it</title><desc id="tb-weights-d">Token cost by tile zoom level, against the single-token baseline. A zoom-18 tile covers roughly one street corner and costs one token. Zoom-14 costs four, zoom-10 sixteen, zoom-6 forty and zoom-3 sixty-four. The weights track the area each tile covers and therefore the features the renderer must consider, which is why counting requests equally lets one client consume a continent of rendering work while another consumes a street corner, both perfectly within a requests-per-second limit.</desc><rect x="-8" y="-32.54" width="570.4" height="224.14" fill="var(--c-bg)"/><text x="99.51" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">z18 · street corner</text><rect x="111.51" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="111.51" y="0" width="5" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="521.51" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">1 tok</text><text x="99.51" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">z14 · neighbourhood</text><rect x="111.51" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="111.51" y="38" width="20" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="521.51" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">4 tok</text><text x="99.51" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">z10 · city</text><rect x="111.51" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="111.51" y="76" width="80" height="22" rx="5" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="1"/><text x="521.51" y="90.5" font-size="10" fill="var(--c-teal-text)" font-weight="700">16 tok</text><text x="99.51" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">z6 · region</text><rect x="111.51" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="111.51" y="114" width="200" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="521.51" y="128.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">40 tok</text><text x="99.51" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">z3 · continent</text><rect x="111.51" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="111.51" y="152" width="320" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="521.51" y="166.5" font-size="10" fill="var(--c-danger)" font-weight="700">64 tok</text><line x1="116.51" y1="-10" x2="116.51" y2="180" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="116.51" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">baseline</text></svg>


```yaml
# EnvoyFilter: charge deeper zoom levels more tokens. z >= 15 costs 4 tokens,
# z 10-14 costs 2, shallower costs the default 1 — encoding real tile cost.
rate_limits:
  - actions:
      - request_headers: { header_name: "x-api-key", descriptor_key: "consumer" }
    hits_addend:
      format: "%DYNAMIC_METADATA(envoy.lua:tile_cost)%"   # 1, 2, or 4 by zoom
```

```lua
-- envoy.lua: derive a token cost from the {z} segment of the OGC Tiles path.
function envoy_on_request(handle)
  local path = handle:headers():get(":path")
  local z = tonumber(path:match("/tiles/[^/]+/(%d+)/")) or 0
  local cost = 1
  if z >= 15 then cost = 4 elseif z >= 10 then cost = 2 end
  handle:streamInfo():dynamicMetadata():set("envoy.lua", "tile_cost", cost)
end
```

**Verify:** a deep-zoom request must decrement the bucket faster than a shallow one.

```bash
curl -s localhost:15000/stats | grep 'ogc_tiles_rl.*remaining_tokens'
# note the value, request one z=18 tile, then re-read: it should drop by ~4
```

### 3. Return a correct 429 with Retry-After on exhaustion

When the bucket empties, the client must receive `429` and a `Retry-After` telling it exactly how long until a token refills, so it backs off deterministically instead of hot-looping. Add the header to the rate-limited response.

```yaml
# On a rate-limited response, add Retry-After = refill interval (6s) so the
# consumer waits the right amount before retrying, per the parent pattern.
response_headers_to_add:
  - append_action: OVERWRITE_IF_EXISTS_OR_ADD
    header: { key: "retry-after", value: "6" }
  - append_action: OVERWRITE_IF_EXISTS_OR_ADD
    header: { key: "x-ratelimit-policy", value: "ogc-tiles-per-key" }
```

**Verify:** drain the bucket and confirm the reject carries `429` and `Retry-After`.

```bash
for i in $(seq 1 700); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -H "X-API-Key: consumer-a" \
    "http://localhost:8080/tiles/WebMercatorQuad/6/20/33" ; \
done | sort | uniq -c
# expect a block of 200 then 429 once ~600 tokens are spent
curl -s -D - -o /dev/null -H "X-API-Key: consumer-a" \
  "http://localhost:8080/tiles/WebMercatorQuad/6/20/33" | grep -i 'retry-after'
# expect: retry-after: 6
```

### 4. Roll out and confirm per-key isolation

Apply the config and prove that draining one consumer's bucket does not throttle another — the core fairness guarantee. A second API key must still receive `200`s while the first is being rejected.

```bash
kubectl rollout restart deploy/gis-ingress-gateway -n gateway
kubectl rollout status  deploy/gis-ingress-gateway -n gateway --timeout=120s
```

**Verify:** consumer B is unaffected while consumer A is throttled.

```bash
# after consumer-a is exhausted from step 3:
curl -s -o /dev/null -w "A=%{http_code}\n" -H "X-API-Key: consumer-a" \
  "http://localhost:8080/tiles/WebMercatorQuad/6/20/33"   # expect 429
curl -s -o /dev/null -w "B=%{http_code}\n" -H "X-API-Key: consumer-b" \
  "http://localhost:8080/tiles/WebMercatorQuad/6/20/33"   # expect 200
```

## Configuration Reference

| Field | Scope | Required value | Effect |
|-------|-------|----------------|--------|
| `token_bucket.max_tokens` | Bucket | `600` | Burst ceiling per consumer |
| `token_bucket.tokens_per_fill` | Bucket | `100` | Tokens restored each interval |
| `token_bucket.fill_interval` | Bucket | `6s` | Refill period; sets sustained rate ~1000/min |
| `descriptors[].entries.key` | Descriptor | `consumer` | Keys the bucket to `X-API-Key` |
| `hits_addend` | Route rate limit | `1` \| `2` \| `4` by zoom | Deep-zoom tiles cost more tokens |
| `status.code` | Filter | `TooManyRequests` | Emit `429`, not `503`, on exhaustion |
| `retry-after` header | Response | `6` (= `fill_interval`) | Tells the client when to retry |
| `X-API-Key` | Request header | Consumer identity | Missing → shared anonymous bucket |

## Common Failure Modes & Fixes

**Every consumer shares one bucket — one crawler throttles all clients.**
Root cause: requests arrive without `X-API-Key`, so the descriptor collapses to a single anonymous key. Fix: require the header at the gateway and reject unauthenticated calls before the limiter — confirm with `curl -s localhost:15000/config_dump | jq '..|.descriptors? // empty'`.

<svg viewBox="-11 -11.7 411.78 227.7" role="img" aria-labelledby="tb-scope-t tb-scope-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tb-scope-t">Local versus global buckets, and what each gets wrong</title><desc id="tb-scope-d">Two bucket scopes compared on four properties. A local bucket per gateway replica needs no coordination and adds no latency, but a client whose requests are spread across eight replicas gets roughly eight times its intended limit. A global bucket enforces the limit exactly at the cost of a lookup on every request and a dependency whose failure has to be handled — usually by failing open, which means a coordination outage silently removes the limit entirely.</desc><rect x="-11" y="-11.7" width="411.78" height="227.7" fill="var(--c-bg)"/><rect x="125.08" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="191.08" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Local per replica</text><rect x="257.08" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="323.08" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Global</text><text x="113.08" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Enforces the limit</text><line x1="0" y1="85" x2="389.08" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="150.16" y="55" width="81.85" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="191.08" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">≈ N× too high</text><rect x="295.77" y="55" width="54.63" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="323.08" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">exactly</text><text x="113.08" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Added latency</text><line x1="0" y1="125" x2="389.08" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="170.16" y="95" width="41.85" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="191.08" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">none</text><text x="323.08" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one lookup</text><text x="113.08" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Coordination outage</text><line x1="0" y1="165" x2="389.08" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="156.29" y="135" width="69.59" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="191.08" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">unaffected</text><rect x="267.67" y="135" width="110.83" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="323.08" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">fails open, no limit</text><text x="113.08" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Right for</text><line x1="0" y1="205" x2="389.08" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.08" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">coarse abuse control</text><text x="323.08" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">contractual quotas</text></svg>


**Deep-zoom crawl still saturates the tile backend despite a limit.**
Root cause: `hits_addend` is not wired, so every request costs `1` regardless of zoom and a level-18 crawl drains like an overview. Fix: confirm the Lua metadata is set and referenced — `curl -s localhost:15000/stats | grep ogc_tiles_rl.*over_limit` should climb faster under deep-zoom load.

**Rejections return `503` instead of `429`.**
Root cause: `status.code` is unset (defaults vary) or the limiter is failing closed on a global-store outage. Fix: set `status: { code: TooManyRequests }` explicitly and confirm the read route's fail mode is fail-open for the global limiter.

**`429` returned but no `Retry-After`, so clients retry immediately.**
Root cause: `response_headers_to_add` was omitted, so consumers cannot compute a backoff and hot-loop the edge. Fix: add the `retry-after` header equal to `fill_interval` and verify with `curl -s -D -`.

**Local limit lets far more traffic through than configured.**
Root cause: the limit is per-proxy and multiplies by replica count. Fix: divide `max_tokens` by replica count for a rough local cap, or move to the global Redis-backed rate-limit service for exact fairness.

## FAQ

### How do I pick max_tokens and fill_interval for an OGC API Tiles endpoint?

Set `fill_interval` and `tokens_per_fill` from the sustained rate a single consumer should hold — here `100` tokens per `6s` is roughly `1000/min` — then set `max_tokens` to the largest legitimate burst, such as a full viewport of tiles on a fast pan. Too small a `max_tokens` rejects normal interactive panning; too large a value stops protecting the backend. Tune `max_tokens` against a synthetic viewport-load test, not a guess.

### Why weight tokens by zoom level instead of counting requests equally?

A single deep-zoom tile can be far more expensive to generate and serve than an overview tile, and a crawl into level 18 fans out into vastly more tiles per map area. Charging `4` tokens for `z >= 15` and `2` for `z 10-14` makes the bucket drain in proportion to real backend cost, so a deep crawl is throttled long before it saturates the tile engine while shallow interactive reads stay cheap.

### Should the Retry-After value always equal the fill interval?

It should reflect the actual time until at least one token — including the request's token cost — is available. For a flat `1`-token cost that is one `fill_interval`; for a `4`-token deep-zoom request that was rejected, a correct `Retry-After` may be longer. Returning at least the `fill_interval` is a safe floor that prevents immediate hot-loop retries.

### Local or global token buckets for OGC API endpoints?

Use local buckets when approximate per-proxy fairness is acceptable and you want zero external dependency on the hot path — remembering the effective limit multiplies by replica count. Use the global Redis-backed service when a consumer's quota must be enforced exactly across every ingress replica, accepting one Redis round-trip per request. A common setup is a cheap local limit to shed obvious abuse, backed by a global limit for precise per-key quotas.

### Does token-bucket rate limiting change the CRS or bbox handling of the request?

No. The token bucket operates on the request's API key and path (for zoom weighting) only; it never inspects or rewrites the geometry payload. `EPSG:3857` tile delivery and `EPSG:4326` feature bbox validation happen in the endpoint's own contract enforcement, exactly as they would without any limiter attached.

## Related

- [Rate Limiting Spatial API Traffic](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/) — the parent pattern this configuration implements
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — the ingress that resolves the API key the bucket is keyed on
- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — isolating heavy workloads that a token bucket alone cannot absorb
- [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) — the identity control that pairs with per-key quotas
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — up one level to the routing architecture overview

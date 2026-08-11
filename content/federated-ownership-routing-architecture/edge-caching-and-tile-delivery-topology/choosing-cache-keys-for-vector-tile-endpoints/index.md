# Choosing Cache Keys for Vector Tile Endpoints

A cache key that omits an input which changes the response body causes cross-contamination; one that includes an input which does not causes a cache that never hits. Both failures are common, both are invisible in ordinary monitoring, and one of them is a data-exposure incident. This guide derives the key from first principles for a vector tile endpoint, tests it for both failure directions, and shows how to change it without discarding a warm cache. It implements the keying specification in [Edge Caching and Tile Delivery Topology](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/edge-caching-and-tile-delivery-topology/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and it depends on the header discipline established in [Header-Based Routing for Spatial Domains](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/header-based-routing-for-spatial-domains/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | `curl`, `jq`, an edge config CLI, `hey` or equivalent for load | Key testing is request-level |
| Routing | The routing header is set at the edge, not by the client | A client-controlled key input is a bypass |
| CRS convention | Tiles served in `EPSG:3857` via `WebMercatorQuad` unless declared otherwise | Multiple CRS means CRS is in the key |
| Access model | Tile content does not vary by caller | If it does, entitlement enters the key |
| Environment | `TILE_HOST`, `PRODUCT`, `VERSION` | Exported before running |

The access-model row is the one to settle before writing any configuration. If tile *content* varies by caller, the key must carry the entitlement and cache efficiency collapses; if entitlement decides only *whether* a tile is served, the key stays small and every authorised caller shares one cached object. Design for the second wherever the data model allows it.

## Step-by-Step Implementation

### 1. Enumerate every input that changes the response body

The key is derived, not chosen. Start by listing what the origin actually reads when producing the response.

```bash
# Instrument the origin to log every request attribute it consumed for one tile.
# Anything that appears here and is absent from the key is a contamination risk.
curl -sS -D - -o /dev/null \
  -H "x-spatial-domain: cadastral" \
  -H "x-spatial-crs: EPSG:3857" \
  -H "accept-encoding: br" \
  "https://${TILE_HOST}/${PRODUCT}/${VERSION}/12/2048/1361.mvt" \
  | grep -i '^x-origin-consumed:'
# e.g. x-origin-consumed: path,version,matrixset,format,encoding
```

<svg viewBox="-11 -11.7 406.7 227.7" role="img" aria-labelledby="key-both-ways-t key-both-ways-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="key-both-ways-t">A key can be wrong in two directions, and only one of them is visible</title><desc id="key-both-ways-d">Two failure directions compared on four properties. A key that is too narrow omits an input that changes the response, so one consumer receives another content — a data exposure in the entitlement case — and monitoring shows a healthy hit ratio throughout. A key that is too wide includes an inert input such as the user agent, so the cache never hits, the origin saturates, and the hit ratio makes the problem obvious. The asymmetry is the reason both directions are tested explicitly rather than relying on the ratio alone.</desc><rect x="-11" y="-11.7" width="406.7" height="227.7" fill="var(--c-bg)"/><rect x="120" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="186" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Too narrow</text><rect x="252" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="318" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Too wide</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Symptom</text><line x1="0" y1="85" x2="384" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">wrong content served</text><text x="318" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">cache never hits</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Hit ratio</text><line x1="0" y1="125" x2="384" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="144.04" y="95" width="83.93" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="186" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">looks healthy</text><rect x="276.04" y="95" width="83.93" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="318" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">obviously low</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Worst case</text><line x1="0" y1="165" x2="384" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="142.95" y="135" width="86.11" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="186" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">data exposure</text><text x="318" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">origin saturation</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Found by</text><line x1="0" y1="205" x2="384" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">explicit difference test</text><text x="318" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">the hit ratio</text></svg>


**Verify** the list against the response by mutating one input at a time and confirming the body changes:

```bash
for enc in gzip br identity; do
  printf '%-9s ' "$enc"
  curl -sS -H "accept-encoding: $enc" \
    "https://${TILE_HOST}/${PRODUCT}/${VERSION}/12/2048/1361.mvt" \
    | sha256sum | cut -c1-16
done
# Three distinct digests means encoding changes the body and belongs in the key.
```

### 2. Compose the key, narrowest first

Order matters for readability and for prefix-based purging: putting the product and version first makes a version prefix purgeable in one operation.

```
# Edge cache key composition, most-significant first.
cache_key =
    product          # cadastral/parcels
  + "/" + version    # v1.2.0-crs:EPSG:3857-res:10m  — immutable address
  + "/" + matrixset  # WebMercatorQuad
  + "/" + z + "/" + x + "/" + y
  + "." + format     # mvt | pbf | json
  + "|enc=" + encoding
```

<svg viewBox="-11.7 -11.7 846.46 224.6" role="img" aria-labelledby="key-compose-t key-compose-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="key-compose-t">The key composed most-significant first, so a version prefix is purgeable in one call</title><desc id="key-compose-d">The cache key is composed in order: product, then version, then matrix set, then the tile coordinates, then format, then content encoding. Ordering it this way means a whole version can be purged by prefix in a single operation, and a whole product in one more. Three components drop onto a rail showing what their omission produces: stale tiles after a republish, misaligned geometry from the wrong grid, and corrupt responses on clients that negotiated a different encoding.</desc><defs><marker id="key-compose-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="key-compose-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-11.7" width="846.46" height="224.6" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">product</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">cadastral/parcels</text><rect x="162" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="220" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">version</text><text x="220" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">immutable address</text><rect x="324" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="382" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">matrix set</text><text x="382" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">WebMercatorQuad</text><rect x="486" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="544" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">z/x/y · format</text><text x="544" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">the tile itself</text><rect x="648" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="706" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">encoding</text><text x="706" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">br | gzip | identity</text><line x1="120" y1="33" x2="158" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#key-compose-a-muted)"/><text x="139" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">/</text><line x1="282" y1="33" x2="320" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#key-compose-a-muted)"/><text x="301" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">/</text><line x1="444" y1="33" x2="482" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#key-compose-a-muted)"/><text x="463" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">/</text><line x1="606" y1="33" x2="644" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#key-compose-a-muted)"/><text x="625" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">|</text><line x1="220" y1="66" x2="220" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="226" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → stale after republish</text><line x1="382" y1="66" x2="382" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="388" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → wrong grid served</text><line x1="706" y1="66" x2="706" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="712" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → corrupt responses</text><line x1="220" y1="168" x2="603.14" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#key-compose-a-warn)"/><rect x="609.14" y="135" width="154.86" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="686.57" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Cross-contamination</text><text x="686.57" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">invisible in monitoring</text></svg>


Notably absent: the caller identity, the request time, any query parameter the origin does not read, and the `Referer` or `User-Agent` headers that a naive `Vary` configuration drags in. Each of those would multiply the cache without changing the body.

```nginx
# Edge configuration — an explicit key rather than an implicit one derived from Vary.
proxy_cache_key "$spatial_product/$spatial_version/$matrix_set/$uri|enc=$http_accept_encoding";

# Vary is kept minimal: every value in it multiplies the stored object count.
proxy_hide_header Vary;
add_header Vary "Accept-Encoding" always;
```

**Verify** the key is neither too narrow nor too wide by checking both directions in one pass:

```bash
# Too narrow: two requests that SHOULD differ must not return identical bytes.
a=$(curl -sS -H "x-spatial-crs: EPSG:3857" "https://${TILE_HOST}/${PRODUCT}/${VERSION}/12/2048/1361.mvt" | sha256sum)
b=$(curl -sS -H "x-spatial-crs: EPSG:4326" "https://${TILE_HOST}/${PRODUCT}/${VERSION}/12/2048/1361.mvt" | sha256sum)
[ "$a" != "$b" ] && echo "CRS is distinguished" || echo "CONTAMINATION: CRS missing from key"

# Too wide: two requests that should be identical must hit the same object.
curl -sS -o /dev/null -D - -H "user-agent: A" "https://${TILE_HOST}/${PRODUCT}/${VERSION}/12/2048/1361.mvt" | grep -i x-cache
curl -sS -o /dev/null -D - -H "user-agent: B" "https://${TILE_HOST}/${PRODUCT}/${VERSION}/12/2048/1361.mvt" | grep -i x-cache
# The second must report HIT. A MISS means User-Agent is fragmenting the cache.
```

### 3. Measure key cardinality against the working set

A correct key can still be a bad key if it produces more distinct objects than the cache can hold.

```bash
# Distinct keys observed in 24h, against distinct tiles actually requested.
# A ratio meaningfully above 1.0 means the key is fragmenting on something inert.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=count(count by (cache_key) (tile_requests_total)) / count(count by (z,x,y) (tile_requests_total))' \
  | jq -r '.data.result[0].value[1]'
# 1.0–1.2 is healthy (encoding variants). Above 2.0, something inert is in the key.
```

### 4. Change the key without discarding the warm set

A key change invalidates every stored object at once, which converts a configuration edit into a renderer traffic spike.

<svg viewBox="-15 -61.38 748 148.07" role="img" aria-labelledby="key-roll-t key-roll-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="key-roll-t">Rolling a key change without discarding the warm set</title><desc id="key-roll-d">Five stages of a key rollout. The new key composition is deployed to five percent of traffic and left to warm for fifteen minutes. Its hit ratio and the origin request rate are checked before proceeding. Traffic moves to fifty percent and is checked again, then to one hundred percent. The old key composition is retired only once the new one warmed. Switching all traffic at once instead invalidates every stored object simultaneously, which converts a configuration edit into a renderer traffic spike.</desc><defs><marker id="key-roll-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker></defs><rect x="-15" y="-61.38" width="748" height="148.07" fill="var(--c-bg)"/><line x1="0" y1="0" x2="718" y2="0" stroke="var(--c-text-soft)" stroke-width="2" fill="none" marker-end="url(#key-roll-a-muted)"/><circle cx="70" cy="0" r="7" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="0"/><line x1="70" y1="-8" x2="70" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="70" y="-30" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">5% · new key</text><text x="70" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">warms in parallel</text><circle cx="210" cy="0" r="7" fill="var(--c-azure)" stroke="var(--c-azure)" stroke-width="0"/><line x1="210" y1="8" x2="210" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="210" y="40" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">check</text><text x="210" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">hit ratio, origin rps</text><circle cx="350" cy="0" r="7" fill="var(--c-violet)" stroke="var(--c-violet)" stroke-width="0"/><line x1="350" y1="-8" x2="350" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="350" y="-30" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">50% · shifted</text><text x="350" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">re-checked</text><circle cx="490" cy="0" r="7" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="0"/><line x1="490" y1="8" x2="490" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="490" y="40" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">100% · complete</text><text x="490" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">old key idle</text><circle cx="630" cy="0" r="7" fill="var(--c-text-soft)" stroke="var(--c-text-soft)" stroke-width="0"/><line x1="630" y1="-8" x2="630" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="630" y="-30" font-size="11.2" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">retire old key</text><text x="630" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">nothing references it</text><text x="350" y="74" font-size="9.6" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">Switching at once invalidates every object and sends the miss storm to the renderer</text></svg>


```bash
# Roll the key with a version salt, shifting traffic gradually rather than at once.
# Stage 1: 5% of traffic uses the new key composition.
edgectl config set cache.key.version 2 --traffic-share 5
sleep 900 && edgectl stats --key-version 2 | jq '{hit_ratio, origin_rps}'

# Stage 2 and 3 only after the new key's hit ratio has warmed.
edgectl config set cache.key.version 2 --traffic-share 50
edgectl config set cache.key.version 2 --traffic-share 100
```

**Verify** the origin absorbed the shift without breaching its own SLO:

```bash
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=sum(rate(tile_origin_requests_total[5m])) / sum(rate(tile_edge_requests_total[5m]))' \
  | jq -r '.data.result[0].value[1]'   # should stay below 0.20 throughout the roll
```

## Configuration Reference

| Key component | Include when | Cardinality cost | Omission symptom |
| --- | --- | --- | --- |
| Product | Always | 1× per product | Cross-product contamination |
| Version | Immutable addressing | 1× per live version | Stale tiles after republish |
| Matrix set | More than one is published | 1× per set | Misaligned tiles at some zooms |
| `z/x/y` | Always | The tile count itself | Catastrophic |
| Format | More than one is served | 1× per format | Wrong content type from cache |
| Encoding | Always | 2–3× | Corrupt responses on some clients |
| Requested CRS | More than one is published | 1× per CRS | Wrong projection served |
| Entitlement | Content varies by caller | 1× per entitlement class | **Data exposure** |
| `User-Agent` | Never | Unbounded | Cache never hits |
| Query string | Only params the origin reads | Unbounded if unfiltered | Cache never hits |

## Common Failure Modes & Fixes

**Hit ratio collapses after an unrelated configuration change.**
Root cause: a `Vary` header added upstream — often `Accept-Language` or `Origin` from a CORS change — silently entering the key. Fix: hide the upstream `Vary` and set it explicitly at the edge, as above.

**One consumer occasionally receives another's tile.**
Root cause: tile content varies by caller and entitlement is not in the key. Fix: treat as a potential exposure incident; either add entitlement to the key or, preferably, stop varying content by caller.

**Tiles render in the wrong place at some zoom levels only.**
Root cause: two matrix sets sharing `z/x/y` coordinates with the matrix set absent from the key. The overlap is partial because the grids agree at some levels. Fix: add the matrix set; purge affected prefixes.

**Cache never hits despite a stable key.**
Root cause: an unfiltered query string, so a client appending a cache-buster or a session parameter makes every request unique. Fix: filter the query string to the parameters the origin actually reads and drop the rest before keying.

**Hit ratio is high and the origin is still saturated.**
Root cause: the misses are concentrated on a few extremely expensive tiles — usually low zoom levels covering large extents. Fix: precompute those specifically rather than raising cache capacity; the ratio is fine and the cost distribution is not.

## FAQ

### Should the product version be in the key or in the path?

In the path, which puts it in the key automatically and buys immutability at the same time. A version in the path makes each release a distinct, permanently-valid address, so a republish invalidates nothing and needs no purge — the old version's tiles simply stop being requested as clients re-resolve. Keeping the version only in a header and out of the path means every republish requires a purge across every cache layer, and any gap in that purge is silent staleness. The cost is that clients resolve the current version before requesting tiles, which is one small, highly cacheable metadata request.

### How much does encoding really cost in cardinality?

Two to three times the object count, which sounds worse than it is. In practice most clients negotiate `br` or `gzip` and the `identity` variant is rare, so the effective multiplier is closer to two and the extra objects are the same tiles in different compressions. The alternative — normalising to one encoding at the edge and recompressing per response — trades storage for CPU on every request, which is the wrong trade for a tile workload. Keep both variants and keep `Vary` restricted to `Accept-Encoding` so nothing else joins them.

### Is it ever right to put the caller in the key?

Only when tile content genuinely varies by caller, and that design should be avoided rather than accommodated. Varying content by entitlement means the cache holds one copy per entitlement class per tile, which multiplies storage and destroys the sharing that makes tile caching worthwhile. The better model is that entitlement decides whether a caller may fetch a tile, never what the tile contains — a redacted region becomes a separate product with its own extent, cached independently, rather than a filtered view of a shared one.

### What is a healthy key-cardinality ratio?

Distinct cache keys over distinct tiles requested should sit between 1.0 and roughly 1.2 for a single-CRS, single-format layer serving two encodings. A ratio near 2.0 usually means a second format or CRS is genuinely in play; above that, something inert is fragmenting the cache and it is worth enumerating the key components against the origin's consumed-input log. The ratio is cheap to compute and moves immediately when a configuration change goes wrong, which makes it a better early signal than hit ratio alone.

## Related

- [Edge Caching and Tile Delivery Topology](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/edge-caching-and-tile-delivery-topology/) — the parent topic and the full cache specification
- [Configuring Stale-While-Revalidate for Tile CDNs](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/edge-caching-and-tile-delivery-topology/configuring-stale-while-revalidate-for-tile-cdns/) — bounding staleness once the key is right
- [Purging Tile Caches After a Partition Republish](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/edge-caching-and-tile-delivery-topology/purging-tile-caches-after-a-partition-republish/) — scoped invalidation for mutable addresses

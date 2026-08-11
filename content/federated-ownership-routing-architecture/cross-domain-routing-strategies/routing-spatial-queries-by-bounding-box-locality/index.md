# Routing Spatial Queries by Bounding-Box Locality

Header-based routing answers "which domain", and for many spatial requests that is not enough: a query bounded to a region should reach the replica nearest that region's data, not whichever replica the load balancer picked. Bounding-box locality routing adds that second decision — resolve the extent to a spatial partition, then prefer the replica holding it — turning cross-region reads into local ones. This guide implements it without introducing the non-determinism that makes routing undebuggable. It extends the routing model in [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and it composes with [Header-Based Routing for Spatial Domains](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/header-based-routing-for-spatial-domains/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | The gateway with a request-time extension point, `python3` ≥ 3.11 | The mapping must be cheap and side-effect free |
| Partitioning | Domain data partitioned by a spatial key, replicas aligned to it | Locality is meaningless without it |
| CRS convention | Request bbox declared in `EPSG:4326` | A bbox in another CRS resolves to the wrong partition |
| Residency | Residency evaluated before locality | Locality must never override a lawful-region constraint |
| Environment | `PARTITION_MAP`, `GATEWAY_ENV` | Exported before running |

## Step-by-Step Implementation

### 1. Build a static, cheap extent-to-partition map

The mapping runs on every request, so it must be a lookup rather than a query. A precomputed grid is enough and is trivially deterministic.

```python
# locality.py — extent to partition, with no I/O on the request path.
import math

GRID_DEG = 5.0     # coarse cells; the map stays small enough to hold in memory


def cells_for_bbox(bbox: tuple[float, float, float, float]) -> set[str]:
    """Every grid cell a bbox touches. Coarse deliberately: the goal is to pick a
    replica, not to plan a query, and a fine grid makes the map large for no gain."""
    minx, miny, maxx, maxy = bbox
    cells = set()
    x = math.floor(minx / GRID_DEG) * GRID_DEG
    while x <= maxx:
        y = math.floor(miny / GRID_DEG) * GRID_DEG
        while y <= maxy:
            cells.add(f"{int(x)}:{int(y)}")
            y += GRID_DEG
        x += GRID_DEG
    return cells


def preferred_replicas(bbox, partition_map: dict, replicas: dict) -> list[str]:
    """Replicas holding the partitions this bbox touches, most-covering first.
    Deterministic: same bbox and same map always give the same ordering."""
    partitions = {p for c in cells_for_bbox(bbox) for p in partition_map.get(c, ())}
    scored = [
        (len(partitions & set(held)), name)
        for name, held in replicas.items()
    ]
    # Sort by coverage descending, then by name — never by a random tiebreak, or
    # two identical requests take different paths and nothing is reproducible.
    scored.sort(key=lambda s: (-s[0], s[1]))
    return [name for score, name in scored if score > 0]
```

**Verify** the mapping is deterministic and fast enough for the hot path:

```bash
python3 - <<'PY'
import locality, timeit
m = {"−5:50": ("eu-west",), "0:50": ("eu-west", "eu-central")}
r = {"eu-west": ("eu-west",), "eu-central": ("eu-central",)}
bbox = (-1, 50, 1, 52)
a = locality.preferred_replicas(bbox, m, r)
b = locality.preferred_replicas(bbox, m, r)
assert a == b, "non-deterministic ordering"
print(a, f"{timeit.timeit(lambda: locality.preferred_replicas(bbox, m, r), number=10000)/10000*1e6:.1f} µs")
PY
```

### 2. Apply locality after residency, never before

Locality is an optimisation; residency is a constraint. Evaluating them in the wrong order produces a fast, unlawful route.

```python
# route.py — the ordering that keeps locality safe.
def select_backend(request, product, replicas) -> str:
    # 1. Residency eliminates unlawful replicas outright. Non-negotiable.
    lawful = [r for r in replicas if r.region in product.allowed_regions]
    if not lawful:
        raise Unroutable("451: no replica in a permitted region")

    # 2. Health removes replicas that cannot serve, whatever their locality.
    healthy = [r for r in lawful if r.healthy]
    if not healthy:
        raise Unroutable("503: no healthy replica in a permitted region")

    # 3. Locality orders what remains. An optimisation, applied last.
    if request.bbox:
        preferred = preferred_replicas(request.bbox, PARTITION_MAP,
                                       {r.name: r.partitions for r in healthy})
        for name in preferred:
            return name

    # 4. No bbox, or no replica holds the partition: ordinary load balancing.
    return least_loaded(healthy).name
```

<svg viewBox="-11.7 -12 663.6 224.9" role="img" aria-labelledby="loc-order-t loc-order-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="loc-order-t">Residency, then health, then locality — an ordering that cannot be rearranged</title><desc id="loc-order-d">Backend selection evaluates three filters in a fixed order. Residency eliminates replicas outside the product permitted regions, which is a constraint rather than a preference. Health removes replicas that cannot serve. Locality then orders what remains by how much of the requested extent each replica holds. Two of the filters drop onto rails: no lawful replica returns 451 and no healthy lawful replica returns 503. Applying locality first would produce a fast, unlawful route, which is why the ordering is load-bearing rather than stylistic.</desc><defs><marker id="loc-order-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="loc-order-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="663.6" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">1 · Residency</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">lawful regions only</text><rect x="163.6" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="221.6" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">2 · Health</text><text x="221.6" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">can it serve</text><rect x="334.78" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="392.78" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">3 · Locality</text><text x="392.78" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">holds the partition</text><rect x="512.73" y="0" width="127.17" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="576.32" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Backend chosen</text><text x="576.32" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">deterministic</text><line x1="120" y1="33" x2="159.6" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#loc-order-a-muted)"/><text x="139.8" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">lawful</text><line x1="283.6" y1="33" x2="330.78" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#loc-order-a-muted)"/><text x="307.19" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">healthy</text><line x1="454.78" y1="33" x2="508.73" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#loc-order-a-muted)"/><text x="481.76" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">preferred</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">451 no lawful replica</text><line x1="221.6" y1="66" x2="221.6" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="227.6" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">503 none healthy</text><line x1="58" y1="168" x2="459.83" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#loc-order-a-warn)"/><rect x="465.83" y="135" width="174.08" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="552.86" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Refused, not mis-routed</text><text x="552.86" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">locality never overrides residency</text></svg>


**Verify** residency wins when the two disagree — the test that matters:

```bash
curl -sS -o /dev/null -D - \
  -H "x-spatial-domain: cadastre" \
  -H "x-spatial-bbox: -1,50,1,52" \
  "https://api.internal/collections/parcels/items" \
  | grep -iE '^(x-served-by|x-served-region):'
# Must be a region in the product's allowed set, even where a nearer one exists.
```

### 3. Make the decision explainable offline

A routing decision that cannot be reproduced without live state is a routing decision nobody can debug.

<svg viewBox="-11 -11.7 413.22 227.7" role="img" aria-labelledby="loc-determinism-t loc-determinism-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="loc-determinism-t">Why the tiebreak must be deterministic rather than load-based</title><desc id="loc-determinism-d">Four properties compared between a deterministic tiebreak — coverage, then replica name — and a random or load-based one. The deterministic form sends identical requests to the same replica every time, can be reproduced offline from the map and the request alone, and makes a routing question answerable with one command. The load-based form varies per request, cannot be reproduced without live cluster state, and turns every routing question into log archaeology.</desc><rect x="-11" y="-11.7" width="413.22" height="227.7" fill="var(--c-bg)"/><rect x="126.52" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="192.52" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Deterministic</text><rect x="258.52" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="324.52" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Load-based</text><text x="114.52" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Identical requests</text><line x1="0" y1="85" x2="390.52" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="151.7" y="55" width="81.64" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="192.52" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">same replica</text><rect x="300.06" y="55" width="48.92" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="324.52" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">varies</text><text x="114.52" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Reproducible offline</text><line x1="0" y1="125" x2="390.52" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="174.45" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="192.52" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="309.3" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="324.52" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="114.52" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Debugging a route</text><line x1="0" y1="165" x2="390.52" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="192.52" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one command</text><text x="324.52" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">log archaeology</text><text x="114.52" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Cache locality</text><line x1="0" y1="205" x2="390.52" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="160.63" y="175" width="63.77" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="192.52" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">improves</text><text x="324.52" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">unchanged</text></svg>


```bash
# Same inputs, same answer, no cluster required.
gateway-cli explain-route \
  --domain cadastre --product parcels \
  --bbox " -1,50,1,52" --crs EPSG:4326 \
  --partition-map "$PARTITION_MAP" --replicas /tmp/replicas.json
# residency: eu-west, eu-central permitted; us-east excluded
# health:    eu-west healthy, eu-central healthy
# locality:  eu-west covers 2/2 partitions -> selected
```

### 4. Measure whether locality is actually paying

```bash
# Cross-region read share should fall after enabling locality. If it does not, the
# partition map does not match how data is actually replicated.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=sum(rate(backend_requests_total{cross_region="true"}[30m]))
         / sum(rate(backend_requests_total[30m]))' | jq -r '.data.result[0].value[1]'
```

<svg viewBox="-8 -32.54 667.07 186.14" role="img" aria-labelledby="loc-effect-t loc-effect-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="loc-effect-t">Cross-region read share before and after locality routing</title><desc id="loc-effect-d">Four measurements of the share of backend reads crossing a region boundary, against a ten percent target. Before locality routing, 47 percent of reads cross a region. With locality and partition-aligned replicas, that falls to about 6 percent. With locality enabled but replicas holding everything rather than partitions, it stays at 47 — locality has nothing to prefer and the lookup is pure overhead. With a stale partition map it sits at 31, degrading gracefully rather than breaking.</desc><rect x="-8" y="-32.54" width="667.07" height="186.14" fill="var(--c-bg)"/><text x="109.91" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">before locality</text><rect x="121.91" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="121.91" y="0" width="313.33" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="531.91" y="14.5" font-size="10" fill="var(--c-danger)" font-weight="700">47%</text><text x="109.91" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">locality, partitioned</text><rect x="121.91" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="121.91" y="38" width="40" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="531.91" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">6%</text><text x="565.9" y="52.5" font-size="9" fill="var(--c-text-soft)">working as intended</text><text x="109.91" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">locality, stale map</text><rect x="121.91" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="121.91" y="76" width="206.67" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="531.91" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">31%</text><text x="565.9" y="90.5" font-size="9" fill="var(--c-text-soft)">degrades gracefully</text><text x="109.91" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">locality, unpartitioned</text><rect x="121.91" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="121.91" y="114" width="313.33" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="531.91" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">47%</text><text x="565.9" y="128.5" font-size="9" fill="var(--c-text-soft)">nothing to prefer</text><line x1="188.58" y1="-10" x2="188.58" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="188.58" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">target</text></svg>


## Configuration Reference

| Parameter | Value | Effect |
| --- | --- | --- |
| `GRID_DEG` | `5.0` | Coarse cells keep the map memory-resident |
| Evaluation order | Residency → health → locality | Locality must never override a constraint |
| Tiebreak | Coverage, then name | Never random; identical requests must route identically |
| Fallback | Ordinary load balancing | A bbox with no matching partition is not an error |
| Request bbox CRS | `EPSG:4326`, declared | Another CRS resolves to the wrong cells |
| Map source | Precomputed, deployed with the table | No I/O on the request path |

## Common Failure Modes & Fixes

**Two identical requests reach different replicas.**
Root cause: a random or load-based tiebreak inside the locality step. Fix: sort deterministically; locality decides preference, and load balancing only applies when locality expresses none.

**Cross-region reads do not fall after enabling it.**
Root cause: the partition map does not reflect actual replication — usually because replicas hold everything rather than partitions. Fix: locality is only meaningful with partition-aligned replicas; without them, disable it rather than paying the lookup for nothing.

**A request is routed to a lawful-but-distant replica.**
Root cause: correct behaviour when the near replica is outside the permitted region. Fix: none; this is residency winning, which is the required ordering.

**Latency improves for most requests and worsens for some.**
Root cause: locality is concentrating load on the replica holding a popular partition. Fix: cap the share locality may direct to one replica, falling back to load balancing above it.

**A bbox in the wrong CRS routes oddly.**
Root cause: `EPSG:3857` coordinates interpreted as degrees resolve to a cell far from the intended region. Fix: require the CRS header and reject a bbox whose values fall outside the declared CRS's domain.

## FAQ

### Is this not just data locality by another name?

It is, applied at the routing layer rather than inside the storage engine — and that placement is what makes it useful in a federated estate. A database can only optimise locality within itself; the routing plane sits above several domains, each with its own replication topology, and is the only component positioned to choose between them. The trade is that the routing plane needs a map of where partitions live, which is why the map is precomputed and deployed alongside the route table rather than queried live.

### How coarse should the grid be?

Coarse enough that the map fits comfortably in memory and never needs a lookup off-box. Five-degree cells over a global estate produce a few thousand entries, which is trivial; half-degree cells produce hundreds of thousands and buy almost nothing, because the decision being made is "which replica" and replicas hold large regions. The grid only needs to be fine enough to distinguish replicas, not to describe the data.

### What happens for a query with no bounding box?

It falls through to ordinary load balancing, which is correct. A request without a spatial bound has no locality to exploit, and inventing one — from the caller's region, say — would route by who is asking rather than by what is being asked for. That is a different optimisation with different trade-offs, and conflating the two makes both harder to reason about.

### Does locality routing interact with caching?

Yes, and usually favourably: directing requests for a region to a consistent replica improves that replica's cache hit ratio for the same reason it improves data locality. The caution is the concentration failure above — locality plus caching can make one replica very hot for a popular region, at which point the cap on locality's share becomes load-bearing rather than theoretical.

### How often should the partition map be regenerated?

Whenever replication topology changes, and on a slow schedule otherwise. The map is a description of where partitions live, so it goes stale when a replica is added, removed, or rebalanced — and a stale map does not break routing, it merely stops helping, because a preferred replica that no longer holds the partition falls through to ordinary load balancing. That graceful degradation is deliberate: it means a forgotten regeneration costs some locality rather than causing an outage. Deploying the map alongside the route table, which is already regenerated on every registry change, keeps the two in step without a separate process to remember.

## Related

- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — the parent topic and the precedence rules
- [Header-Based Routing for Spatial Domains](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/header-based-routing-for-spatial-domains/) — the domain decision this refines
- [Generating Gateway Routes from Domain Manifests](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/generating-gateway-routes-from-domain-manifests/) — where the partition map is deployed alongside the table

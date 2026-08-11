# Bounding Cross-Domain Join Cost with Query Budgets

A federated join whose cost is discovered by running it will eventually be the query that takes down the estate. Budgets move that discovery to admission time: the query declares an extent, the planner estimates what it will scan, and anything above the ceiling is refused with a diagnostic instead of attempted with hope. This guide implements admission, enforcement during execution, and the refusal semantics that send a consumer to the right path rather than merely away. It operationalises the budget specification in [Federated Query and Cross-Domain Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and refused queries land on the path described in [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | `python3` ≥ 3.11, the federation engine's explain API | Estimation needs a plan, not a run |
| Statistics | Current row counts and extents per published product | A stale estimate under-counts and admits the query |
| CRS convention | All budgets computed in `EPSG:4326`; areas via `geography` | Degree-based area comparisons are meaningless |
| Access roles | Budgets set per consuming role, not per query | A per-query budget is a suggestion |
| Environment | `CATALOG_API`, `ENGINE_URL` | Exported before running |

## Step-by-Step Implementation

### 1. Refuse the queries that have no bounded form at admission

Some queries cannot be budgeted because their cost is not a function of anything supplied. Those are refused before estimation, and the refusal names the async path.

```python
# admission.py — the checks that precede any estimation.
UNBOUNDED_PREDICATES = {"ST_Union", "ST_ClusterDBSCAN", "ST_ClusterKMeans"}


class Refused(Exception):
    """Carries the reason and the alternative, so a consumer knows what to do next."""

    def __init__(self, reason: str, alternative: str):
        super().__init__(f"{reason} — {alternative}")
        self.reason, self.alternative = reason, alternative


def admit(query: dict) -> None:
    if not query.get("extent"):
        raise Refused(
            "no extent supplied; an unbounded join has no bounded cost",
            "supply an extent, or submit to the async path",
        )
    if not query.get("crs"):
        raise Refused(
            "no join CRS declared; mismatched SRIDs return an empty result silently",
            "declare crs explicitly on the request",
        )
    used = set(query.get("functions", []))
    if used & UNBOUNDED_PREDICATES:
        raise Refused(
            f"{sorted(used & UNBOUNDED_PREDICATES)} has no bounded form over two domains",
            "submit to the async path with a job budget",
        )
    if query.get("nearest_neighbour") and not query.get("max_distance_m"):
        raise Refused(
            "unbounded nearest-neighbour scans both sides entirely",
            "supply max_distance_m, or submit to the async path",
        )
```

<svg viewBox="-11.7 -12 710.32 224.9" role="img" aria-labelledby="budget-order-t budget-order-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="budget-order-t">Admission, estimation, enforcement — and the refusals that name an alternative</title><desc id="budget-order-d">A federated query passes three gates before it runs. Admission refuses shapes with no bounded form: a missing extent, an undeclared join CRS, an unbounded clustering function, an unbounded nearest-neighbour search. Estimation computes conservative candidate counts from published feature density over the requested area. Enforcement compares them against the ceilings. Only then does the query execute, with runtime enforcement catching whatever the estimate missed. Each refusal drops onto a rail leading to the async path rather than to a dead end.</desc><defs><marker id="budget-order-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="budget-order-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="710.32" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Admission</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">extent · crs · shape</text><rect x="188.81" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="246.81" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Estimation</text><text x="246.81" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">density × area</text><rect x="372.15" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="430.15" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Enforcement</text><text x="430.15" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">against ceilings</text><rect x="570.62" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="628.62" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Executes</text><text x="628.62" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">runtime budget too</text><line x1="120" y1="33" x2="184.81" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#budget-order-a-muted)"/><text x="152.41" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">admissible</text><line x1="308.81" y1="33" x2="368.15" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#budget-order-a-muted)"/><text x="338.48" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">estimated</text><line x1="492.15" y1="33" x2="566.62" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#budget-order-a-muted)"/><text x="529.38" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">within ceiling</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no bounded form</text><line x1="246.81" y1="66" x2="246.81" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="252.81" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">candidates too high</text><line x1="430.15" y1="66" x2="430.15" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="436.15" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">transfer too large</text><line x1="58" y1="168" x2="475.15" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#budget-order-a-warn)"/><rect x="481.15" y="135" width="205.48" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="583.88" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Async path, with a job budget</text><text x="583.88" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">refused, not abandoned</text></svg>


**Verify** each refusal names an alternative — a refusal without one converts into a support conversation:

```bash
python3 - <<'PY'
import admission
for q in [{}, {"extent": "POLYGON(...)"},
          {"extent": "P", "crs": "EPSG:4326", "functions": ["ST_Union"]}]:
    try:
        admission.admit(q)
    except admission.Refused as e:
        print(f"{e.reason[:44]:46} -> {e.alternative}")
PY
```

### 2. Estimate the scan from catalog statistics before planning

The estimate does not need to be accurate; it needs to be conservative and cheap. Feature density over the requested extent gets there.

```python
# estimate.py — conservative pre-flight cost, from catalog statistics only.
import math


def area_km2(extent_bbox: tuple[float, float, float, float]) -> float:
    """Approximate area of a lat/lon bbox. Conservative: overestimates near poles,
    which is the safe direction for an admission check."""
    minx, miny, maxx, maxy = extent_bbox
    mid_lat = math.radians((miny + maxy) / 2)
    km_per_deg_lat = 110.574
    km_per_deg_lon = 111.320 * math.cos(mid_lat)
    return abs(maxx - minx) * km_per_deg_lon * abs(maxy - miny) * km_per_deg_lat


def estimate_candidates(product_stats: dict, extent_bbox) -> int:
    """Rows a side is expected to contribute. Density is published by each product
    as features per square kilometre, refreshed on every publish."""
    return int(product_stats["feature_density_per_km2"] * area_km2(extent_bbox))


def estimate_pairs(left: dict, right: dict, extent_bbox) -> dict:
    l = estimate_candidates(left, extent_bbox)
    r = estimate_candidates(right, extent_bbox)
    return {
        "left_candidates": l,
        "right_candidates": r,
        # Envelope pairing is the dominant cost before the exact predicate runs.
        "envelope_pairs": l * r,
        "estimated_bytes": (l * left["avg_bytes"]) + (r * right["avg_bytes"]),
    }
```

<svg viewBox="-8 -32.54 616.79 224.14" role="img" aria-labelledby="budget-extent-t budget-extent-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="budget-extent-t">How candidate count scales with the requested extent, against the per-side ceiling</title><desc id="budget-extent-d">Five extents and the estimated candidates one side contributes, against the 250 thousand per-side ceiling. A city block yields about 90 candidates and a city about 12 thousand, both comfortably inside. A county yields around 180 thousand, close to the ceiling. A region yields 940 thousand and a national extent about 4.1 million, both refused at admission with the narrowing factor reported so the consumer can tighten their bound themselves.</desc><rect x="-8" y="-32.54" width="616.79" height="224.14" fill="var(--c-bg)"/><text x="50.84" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">city block</text><rect x="62.84" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="62.84" y="0" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="472.84" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.09k</text><text x="50.84" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">city</text><rect x="62.84" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="62.84" y="38" width="4" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="472.84" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">12k</text><text x="50.84" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">county</text><rect x="62.84" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="62.84" y="76" width="60" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="472.84" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">180k</text><text x="514.99" y="90.5" font-size="9" fill="var(--c-text-soft)">near the ceiling</text><text x="50.84" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">region</text><rect x="62.84" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="62.84" y="114" width="313.33" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="472.84" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">940k</text><text x="514.99" y="128.5" font-size="9" fill="var(--c-text-soft)">refused: narrow 3.8×</text><text x="50.84" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">national</text><rect x="62.84" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="62.84" y="152" width="383.33" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="472.84" y="166.5" font-size="10" fill="var(--c-danger)" font-weight="700">1150k</text><text x="514.99" y="166.5" font-size="9" fill="var(--c-text-soft)">≈4,100k, refused</text><line x1="146.17" y1="-10" x2="146.17" y2="180" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="146.17" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">per-side ceiling</text></svg>


**Verify** the estimate against a handful of real queries — it should over-predict, never under-predict:

```bash
python3 - <<'PY'
import estimate, json
left  = {"feature_density_per_km2": 41.2, "avg_bytes": 780}
right = {"feature_density_per_km2": 3.1,  "avg_bytes": 2100}
print(json.dumps(estimate.estimate_pairs(left, right, (-1, 50, 1, 52)), indent=2))
PY
```

### 3. Enforce the ceiling and refuse with the observed value

A refusal that says "too expensive" teaches nothing. One that says what was estimated, against which limit, lets a consumer narrow their extent themselves.

<svg viewBox="-11 -11.7 435.47 267.7" role="img" aria-labelledby="budget-refusals-t budget-refusals-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="budget-refusals-t">What each refusal actually tells the consumer to do</title><desc id="budget-refusals-d">Five refusal conditions against the diagnostic returned and the action it implies. A missing extent asks for one. Candidates above the per-side ceiling report the observed count and the narrowing factor needed. An estimated transfer above the byte ceiling usually means pushdown is not engaging, so the diagnostic points at the plan rather than at the extent. A runtime row abort means the density statistics were stale. A duration abort means the shape does not fit a request at all.</desc><rect x="-11" y="-11.7" width="435.47" height="267.7" fill="var(--c-bg)"/><rect x="144.7" y="0" width="134.03" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="211.72" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Diagnostic reports</text><rect x="278.74" y="0" width="134.03" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="345.76" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Consumer action</text><text x="132.7" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">No extent</text><line x1="0" y1="85" x2="412.77" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="211.72" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">extent is required</text><text x="345.76" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">supply one</text><text x="132.7" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Candidates too high</text><line x1="0" y1="125" x2="412.77" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="211.72" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">count + narrowing factor</text><text x="345.76" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">tighten the bbox</text><text x="132.7" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Transfer too large</text><line x1="0" y1="165" x2="412.77" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="143.37" y="135" width="136.7" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="211.72" y="149.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">pushdown may be failing</text><text x="345.76" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">check the plan</text><text x="132.7" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Rows aborted at runtime</text><line x1="0" y1="205" x2="412.77" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="211.72" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">estimate was low</text><text x="345.76" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">republish density</text><text x="132.7" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Duration aborted</text><line x1="0" y1="245" x2="412.77" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="211.72" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">elapsed at abort</text><rect x="291.22" y="215" width="109.06" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.4"/><text x="345.76" y="229.5" font-size="9.8" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">use the async path</text></svg>


```python
# enforce.py — the ceiling, and a refusal a consumer can act on.
CEILINGS = {
    "max_candidates_per_side": 250_000,
    "max_envelope_pairs": 20_000_000_000,
    "max_bytes_transferred": 256 * 1024 * 1024,
}


def enforce(est: dict) -> None:
    for side in ("left_candidates", "right_candidates"):
        if est[side] > CEILINGS["max_candidates_per_side"]:
            raise Refused(
                f"{side}={est[side]:,} exceeds {CEILINGS['max_candidates_per_side']:,}",
                f"narrow the extent by about {est[side] / CEILINGS['max_candidates_per_side']:.1f}×",
            )
    if est["envelope_pairs"] > CEILINGS["max_envelope_pairs"]:
        raise Refused(
            f"envelope_pairs={est['envelope_pairs']:,.0f}",
            "narrow the extent, or submit to the async path",
        )
    if est["estimated_bytes"] > CEILINGS["max_bytes_transferred"]:
        raise Refused(
            f"estimated transfer {est['estimated_bytes'] / 1e6:.0f}MB",
            "predicate pushdown may not be engaging — check the plan",
        )
```

### 4. Enforce again during execution, because estimates are estimates

Pre-flight estimation prevents the obviously impossible; runtime enforcement catches the case where statistics were stale.

```python
# runtime.py — a progress callback that aborts with an actionable diagnostic.
import time


def run_with_budget(execute, query: dict, ceilings: dict) -> dict:
    started = time.monotonic()
    seen = {"rows": 0, "bytes": 0}

    def progress(rows: int, byts: int) -> None:
        seen["rows"] += rows
        seen["bytes"] += byts
        elapsed = time.monotonic() - started
        if seen["rows"] > ceilings["max_rows_scanned"]:
            raise Refused(
                f"aborted after {seen['rows']:,} rows — the estimate was low",
                "statistics may be stale; re-publish density, then retry",
            )
        if elapsed * 1000 > ceilings["max_duration_ms"]:
            raise Refused(
                f"aborted after {elapsed:.0f}s",
                "submit to the async path — this shape does not fit a request",
            )

    rows, provenance = execute(query, progress)
    return {"rows": rows, "provenance": provenance,
            "budget": {**seen, "duration_s": round(time.monotonic() - started, 1)}}
```

**Verify** an over-budget query aborts quickly rather than running to a timeout:

```bash
curl -sS -X POST "$ENGINE_URL/federated-query" -H 'content-type: application/json' \
  -d '{"extent":"POLYGON((-10 45,10 45,10 60,-10 60,-10 45))","crs":"EPSG:4326",
       "left":"cadastral/parcels","right":"hydrology/flood_extents"}' \
  | jq '{refused: .error, alternative: .alternative}'
```

## Configuration Reference

| Ceiling | Default | Set by | Breach behaviour |
| --- | --- | --- | --- |
| `max_candidates_per_side` | `250000` | Platform, per role | Refuse at admission with the required narrowing factor |
| `max_envelope_pairs` | `2e10` | Platform | Refuse at admission |
| `max_bytes_transferred` | `256MB` | Platform | Refuse; usually indicates pushdown failure |
| `max_rows_scanned` | `5000000` | Platform | Abort at runtime; statistics were stale |
| `max_duration_ms` | `30000` | Platform | Abort; suggest the async path |
| `max_skew` | Per consumer | Consumer | Refuse a result whose sides disagree in age |
| Density statistics | Per publish | Producing domain | Stale density under-estimates and admits too much |

## Common Failure Modes & Fixes

**Everything is refused after a bulk import.**
Root cause: feature density was republished and is now much higher, so estimates scale accordingly. Fix: this is the system working — consumers narrow extents. If it is genuinely wrong, the density statistic is being computed over the wrong extent.

**Queries are admitted and then abort at runtime.**
Root cause: stale density statistics under-estimating. Fix: refresh density on every publish rather than on a schedule; the estimate is only as good as its input.

**Consumers work around budgets by issuing many small queries.**
Root cause: entirely rational, and usually fine — many small bounded queries are cheaper than one large one. Fix: watch for pathological cases where the tiling overhead exceeds the saving, and offer those consumers the async path explicitly.

**A refusal gives no usable guidance.**
Root cause: the message reports a limit without the observed value or a narrowing factor. Fix: the messages above; "narrow by about 3.4×" is actionable in a way "too large" is not.

**A budget breach is really a pushdown failure.**
Root cause: bytes transferred is the tell — a query whose predicate is not pushing down transfers everything regardless of extent. Fix: check the plan before adjusting any ceiling.

## FAQ

### Should budgets be per query or per consumer?

Per consuming role, applied to every query that role submits. A per-query budget that the consumer supplies is a suggestion — the consumer who most needs the limit is the one who will raise it — and a per-query budget the platform supplies is the same number written repeatedly. Attaching ceilings to the role means they are enforced uniformly, they can be tuned for a consumer with a demonstrated need, and a consumer cannot opt out by omitting a field.

### What should happen when a legitimate consumer needs more?

Move them to the async path rather than raising the synchronous ceiling. A synchronous budget protects shared capacity from any single request, so raising it for one consumer degrades the latency every other consumer sees. The async path exists precisely for work whose cost is real and unbounded: the query is admitted, acknowledged, executed against a job budget, and the result is fetched when ready. Raising a synchronous ceiling moves the failure from the consumer who asked to everyone who did not.

### How accurate does the pre-flight estimate need to be?

Conservative rather than accurate. Its job is to refuse the obviously impossible cheaply, and over-estimating costs a consumer a narrower extent while under-estimating costs the cluster an incident. Feature density over bbox area is crude, systematically over-predicts near the poles, and is entirely adequate — it is within an order of magnitude, which is all that matters for a decision whose alternative is running the query to find out. Runtime enforcement catches whatever the estimate misses.

### Does the extent requirement break legitimate whole-estate queries?

It makes them explicit rather than accidental, which is the point. A genuine estate-wide analysis is a real requirement and a poor fit for a synchronous request: it belongs on the async path, where it can be partitioned, scheduled off-peak, and given a job budget proportional to its value. What the extent requirement prevents is the far more common case of a consumer who meant to query one city, omitted a bound by mistake, and would otherwise have scanned a continent before noticing.

## Related

- [Federated Query and Cross-Domain Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/) — the parent topic and the budget specification
- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — where refused queries belong
- [Pushing Spatial Predicates Down with PostGIS FDW](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/pushing-spatial-predicates-down-with-postgis-fdw/) — why a bytes breach usually means pushdown failed

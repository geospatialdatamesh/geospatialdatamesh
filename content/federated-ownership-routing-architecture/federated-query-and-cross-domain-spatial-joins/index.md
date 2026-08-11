# Federated Query and Cross-Domain Spatial Joins

A query that spans domains is the one operation a mesh makes harder than a monolith, and the whole discipline is about paying that cost deliberately rather than accidentally.

Domain boundaries are drawn so that most queries stay inside one of them, and most do. The remainder are the ones that matter: a flood-risk assessment joining hydrology extents against parcel ownership, a logistics plan intersecting the road network with restricted zones, a regulatory report aggregating three domains' coverage. In a monolith these were ordinary joins against one database. In a mesh they cross ownership, storage, and often physical boundaries — and executed naively, they pull entire datasets across the network to be joined in the middle. This topic, within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), specifies how such queries are planned, bounded, and executed so they remain tractable, and how to recognise the ones that should not be executed synchronously at all — a decision that connects directly to [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/).

## Architectural Boundaries & Design Rationale

The governing principle is **push the predicate to the data, never pull the data to the predicate**. A federated query engine that fetches two domains' full feature sets and joins them locally has reproduced the centralized model with an added network hop; one that pushes the spatial predicate into each domain and joins only the survivors is doing something the monolith could not — running two filters concurrently, in the domains that own the indexes.

Whether pushdown is possible is a property of the query, and it partitions cleanly.

**Fully pushable** queries have a predicate each domain can evaluate alone. A bounding-box restriction, an attribute filter, a resolution constraint — each domain applies it locally, returns a small result, and the federation layer performs a cheap final join. These are the queries a mesh handles well, often better than a monolith, because the work parallelises across independently-scaled domains.

**Partially pushable** queries have a spatial relationship between the domains that neither can evaluate alone, but whose candidates can be narrowed. A join on `ST_Intersects` between hydrology polygons and parcels cannot be evaluated in either domain, but the *bounding boxes* of one side can be pushed as a filter to the other, reducing both result sets by orders of magnitude before the exact predicate runs. This two-phase shape — push envelopes, join exactly — is the workhorse of cross-domain spatial work.

**Non-pushable** queries have a predicate that depends on the full contents of both sides: a nearest-neighbour search with no distance bound, a global topology reconciliation, a clustering operation. These have no bounded form, and admitting them to a synchronous path is how a federation layer becomes an outage.

<svg viewBox="-11.7 -12 687.18 224.9" role="img" aria-labelledby="fq-phases-t fq-phases-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fq-phases-t">The two-phase join: push envelopes, then evaluate the exact predicate</title><desc id="fq-phases-d">A cross-domain join runs in two phases. Each domain applies the shared extent filter locally against its own spatial index, returning only survivors, so the data crossing the boundary is a small fraction of either dataset. The federation layer then pairs the survivors by bounding box and evaluates the exact predicate on what remains. Two failure rails leave the flow: a predicate that cannot be pushed down transfers whole tables, and a candidate count that did not narrow means the extent was far larger than intended.</desc><defs><marker id="fq-phases-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="fq-phases-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="687.18" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Push extent</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">to each domain</text><rect x="170.38" y="0" width="123.33" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="232.04" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Survivors cross</text><text x="232.04" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">candidates only</text><rect x="343.4" y="0" width="130.62" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="408.71" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Envelope pairing</text><text x="408.71" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">cheap, indexed</text><rect x="540.16" y="0" width="123.33" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="601.82" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Exact predicate</text><text x="601.82" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">on what remains</text><line x1="120" y1="33" x2="166.38" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fq-phases-a-muted)"/><text x="143.19" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">filtered</text><line x1="297.71" y1="33" x2="339.4" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fq-phases-a-muted)"/><text x="318.56" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">paired</text><line x1="478.02" y1="33" x2="536.16" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fq-phases-a-muted)"/><text x="507.09" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">evaluated</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no pushdown → whole tables</text><line x1="232.04" y1="66" x2="232.04" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="238.04" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no narrowing → extent too wide</text><line x1="58" y1="168" x2="449.62" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#fq-phases-a-warn)"/><rect x="455.62" y="135" width="207.86" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="559.55" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Centralized model, with a hop</text><text x="559.55" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">the failure this avoids</text></svg>


| Query shape | Pushdown | Data crossing the boundary | Path |
| --- | --- | --- | --- |
| Bbox + attribute filter | Full | Result only | Synchronous |
| Point-in-polygon lookup | Full | One feature | Synchronous |
| `ST_Intersects` join, bounded extent | Envelopes, then exact | Candidates only | Synchronous with a budget |
| `ST_DWithin` with a distance bound | Envelopes expanded by the bound | Candidates only | Synchronous with a budget |
| Nearest neighbour, unbounded | None | Potentially everything | Asynchronous |
| Global topology reconciliation | None | Everything | Asynchronous, scheduled |

The second boundary is **who is accountable for the result**. A cross-domain join produces an answer that no single domain owns, which means no single domain can be responsible for its accuracy, its freshness, or its SLA. The federation layer must therefore report the provenance of every side — which product, which version, materialized when — so that a consumer can evaluate the join's overall trustworthiness themselves. A federated result presented without per-side provenance implies a guarantee nobody made.

## Specification & Contract Reference

A cross-domain query is declared with an explicit budget. Unbudgeted federated queries are the single largest source of unplanned load in a mesh, because their cost is invisible until they run.

| Parameter | Purpose | Typical bound | On breach |
| --- | --- | --- | --- |
| `extent` | The bounding region the join is restricted to | Required, no default | Reject — an unbounded join is not admissible |
| `max_candidates_per_side` | Cap after envelope pushdown, before exact join | `250000` | Reject with the observed count |
| `max_rows_scanned` | Total rows either side may scan | `5000000` | Abort with a partial-result diagnostic |
| `max_duration_ms` | Wall-clock budget | `30000` synchronous | Abort; suggest the async path |
| `max_bytes_transferred` | Data crossing the domain boundary | `256MB` | Abort — pushdown is not working |
| `crs` | The CRS the join is evaluated in | Required | Reject — never join across mismatched SRIDs |
| `precision` | Coordinate precision for the exact predicate | Declared per product | Warn on mismatch |

<svg viewBox="-11 -11.7 593.94 307.7" role="img" aria-labelledby="fq-shapes-t fq-shapes-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fq-shapes-t">Which query shapes push down, and which belong on the async path</title><desc id="fq-shapes-d">Six query shapes against how much pushes down, what crosses the domain boundary, and which path they belong on. A bounding-box and attribute filter pushes down fully and crosses only its result. A bounded intersects join pushes envelopes and crosses candidates. A distance-bounded join behaves the same with the envelopes expanded. An unbounded nearest-neighbour search pushes nothing and may cross everything, as does a global topology reconciliation. The last two are the shapes that must never be admitted synchronously.</desc><rect x="-11" y="-11.7" width="593.94" height="307.7" fill="var(--c-bg)"/><rect x="175.24" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="241.24" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Pushdown</text><rect x="307.24" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="373.24" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Crosses</text><rect x="439.24" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="505.24" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Path</text><text x="163.24" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">bbox + attribute filter</text><line x1="0" y1="85" x2="571.24" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="223.59" y="55" width="35.31" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="241.24" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">full</text><text x="373.24" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">result only</text><text x="505.24" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">synchronous</text><text x="163.24" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">point-in-polygon</text><line x1="0" y1="125" x2="571.24" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="223.59" y="95" width="35.31" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="241.24" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">full</text><text x="373.24" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one feature</text><text x="505.24" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">synchronous</text><text x="163.24" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">ST_Intersects, bounded</text><line x1="0" y1="165" x2="571.24" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="241.24" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">envelopes</text><text x="373.24" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">candidates</text><text x="505.24" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">sync + budget</text><text x="163.24" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">ST_DWithin, bounded</text><line x1="0" y1="205" x2="571.24" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="241.24" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">expanded envelopes</text><text x="373.24" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">candidates</text><text x="505.24" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">sync + budget</text><text x="163.24" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">nearest neighbour, unbounded</text><line x1="0" y1="245" x2="571.24" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="220.31" y="215" width="41.85" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="241.24" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">none</text><rect x="338.45" y="215" width="69.59" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="373.24" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">everything</text><text x="505.24" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">async</text><text x="163.24" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">global reconciliation</text><line x1="0" y1="285" x2="571.24" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="220.31" y="255" width="41.85" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="241.24" y="269.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">none</text><rect x="338.45" y="255" width="69.59" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="373.24" y="269.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">everything</text><text x="505.24" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">async, scheduled</text></svg>


The `crs` parameter is required rather than defaulted for a specific reason: a spatial join evaluated across two different SRIDs either fails outright or, worse, silently returns nothing because the coordinate ranges do not overlap. PostGIS will refuse mismatched SRIDs; a federation engine joining `GeoParquet` from two domains may not, and will simply produce an empty result that reads as "no features intersect". Declaring the join CRS forces both sides to be reprojected explicitly, and makes the reprojection cost visible in the plan.

Provenance is returned alongside every federated result:

```json
{
  "result": { "rows": 1842 },
  "provenance": [
    { "domain": "hydrology", "product": "flood_extents",
      "version": "v3.1.0-crs:EPSG:4326-res:10m",
      "materialized_at": "2026-08-09T02:14:00Z", "rows_scanned": 88421 },
    { "domain": "cadastral", "product": "parcels",
      "version": "v1.2.0-crs:EPSG:4326-res:10m",
      "materialized_at": "2026-08-10T02:07:00Z", "rows_scanned": 412903 }
  ],
  "budget": { "duration_ms": 8412, "bytes_transferred": 41287431, "aborted": false }
}
```

## Production Implementation

The two-phase join: push envelopes to both domains, then evaluate the exact predicate on the survivors. Expressing it so the planner can reach both spatial indexes is what makes the difference between a query that finishes and one that scans both tables in full.

```sql
-- federated_join.sql — envelope pushdown, then exact predicate.
-- Both sides are foreign tables; the WHERE clauses below are pushed to each domain.
-- Parameters: :extent (WKT, EPSG:4326), :join_srid (int), :max_candidates (int)
WITH bounds AS (
    SELECT ST_GeomFromText(:'extent', 4326) AS g
),
-- Phase 1: each domain filters locally against the shared extent. These predicates
-- are index-backed and push down, so only survivors cross the boundary.
hydro AS (
    SELECT h.feature_id, h.geom, h.severity
    FROM hydrology_flood_extents h, bounds b
    WHERE h.geom && b.g                       -- && is the index-backed bbox operator
      AND ST_Intersects(h.geom, b.g)
),
parcels AS (
    SELECT p.parcel_id, p.geom, p.owner_ref
    FROM cadastral_parcels p, bounds b
    WHERE p.geom && b.g
      AND ST_Intersects(p.geom, b.g)
),
-- Guard: refuse to run the exact join if pushdown did not narrow enough.
guard AS (
    SELECT (SELECT count(*) FROM hydro)   AS h_n,
           (SELECT count(*) FROM parcels) AS p_n
)
SELECT p.parcel_id, p.owner_ref, h.severity,
       ST_Area(ST_Intersection(p.geom, h.geom)::geography) AS affected_m2
FROM parcels p
JOIN hydro h
  -- Phase 2: bbox overlap first (cheap, indexed), exact predicate only on survivors.
  ON p.geom && h.geom
 AND ST_Intersects(p.geom, h.geom)
WHERE (SELECT h_n FROM guard) <= :max_candidates
  AND (SELECT p_n FROM guard) <= :max_candidates;
```

The budget is enforced by the federation layer rather than left to the database, so a breach produces a diagnostic a consumer can act on instead of a timeout.

```python
# federated_query.py — admission, budget enforcement, and provenance.
import time

LIMITS = {
    "max_candidates_per_side": 250_000,
    "max_rows_scanned": 5_000_000,
    "max_duration_ms": 30_000,
    "max_bytes_transferred": 256 * 1024 * 1024,
}


class BudgetExceeded(Exception):
    """Raised with the observed value, so the consumer learns which bound they hit."""


def admit(request: dict) -> None:
    """An unbounded federated join is not admissible on the synchronous path."""
    if not request.get("extent"):
        raise BudgetExceeded("extent is required; an unbounded join has no bounded cost")
    if not request.get("crs"):
        raise BudgetExceeded("crs is required; joining across mismatched SRIDs returns nothing")


def run(request: dict, execute) -> dict:
    admit(request)
    started = time.monotonic()
    observed = {"rows_scanned": 0, "bytes_transferred": 0}

    def on_progress(rows: int, byts: int) -> None:
        observed["rows_scanned"] += rows
        observed["bytes_transferred"] += byts
        elapsed_ms = (time.monotonic() - started) * 1000
        if observed["rows_scanned"] > LIMITS["max_rows_scanned"]:
            raise BudgetExceeded(f"rows_scanned={observed['rows_scanned']}; move to the async path")
        if observed["bytes_transferred"] > LIMITS["max_bytes_transferred"]:
            raise BudgetExceeded("bytes_transferred exceeded — predicate pushdown is not happening")
        if elapsed_ms > LIMITS["max_duration_ms"]:
            raise BudgetExceeded(f"duration_ms={elapsed_ms:.0f}; move to the async path")

    rows, provenance = execute(request, on_progress)
    return {
        "result": {"rows": len(rows)},
        "provenance": provenance,          # per-side version and materialization time
        "budget": {**observed, "duration_ms": int((time.monotonic() - started) * 1000)},
    }
```

Confirm pushdown is actually occurring — the single most valuable check in this whole topic:

```bash
# The plan must show the filter executing remotely. "Foreign Scan" with the WHERE
# clause in "Remote SQL" is pushdown working; a bare fetch followed by a local
# filter means the whole table is crossing the boundary.
psql -c "EXPLAIN (ANALYZE, VERBOSE) $(cat federated_join.sql)" | grep -A2 "Foreign Scan"
```

## Diagnostic Runbook

1. **Read the plan before touching the query.** `EXPLAIN VERBOSE` shows whether the predicate appears in the remote SQL. If it does not, nothing else you change will matter — the whole table is crossing the boundary.
2. **A federated query returning zero rows is almost always a CRS mismatch, not an absence of data.** Confirm both sides are in the declared join CRS. Coordinates in `EPSG:3857` and `EPSG:4326` never overlap numerically, so the join is empty and no error is raised.
3. **When pushdown stops working after a change, look for a function wrapping the geometry column.** `ST_Transform(geom, 4326) && bounds` is not pushable and not index-backed; reprojecting the *bounds* into the column's CRS instead is both.
4. **A `max_bytes_transferred` breach names the failure precisely.** It means the envelope phase did not narrow the candidates, which usually means one side has no spatial index on the joined column, or the extent supplied was far larger than the caller intended.
5. **Check per-side provenance before investigating a wrong result.** Two sides materialized eighteen hours apart will disagree about anything that changed in between, and that is a freshness question rather than a join defect.
6. **For a query that is correct but too slow, compare candidate counts to result rows.** A join producing 1,800 rows from 500,000 candidates per side is doing 250 billion exact-predicate evaluations' worth of candidate pairing; the fix is a tighter extent or a finer partitioning, not more workers.
7. **If a consumer repeatedly hits the budget, move them to the async path rather than raising the limit.** Raising a synchronous budget moves the failure from one consumer to everybody sharing the capacity.

## SLA Targets & Performance Baselines

| Metric | Target | Alert threshold | Remediation |
| --- | --- | --- | --- |
| Pushdown rate | `> 98%` of federated queries | `< 90%` | A query shape has stopped pushing down |
| Federated p95 duration | `< 8s` | `> 20s` | Extent bounds; candidate counts |
| Budget-abort rate | `< 2%` | `> 10%` | Consumers need the async path, not a bigger budget |
| Bytes crossing per query (p95) | `< 32MB` | `> 128MB` | Pushdown regression |
| Zero-row results | Tracked per consumer | Sharp rise | Likely a CRS or extent mistake, not real absence |
| Per-side provenance present | `100%` | Any absence | The result implies a guarantee nobody made |

## Freshness Skew, and Why a Federated Result Is Never a Snapshot

A join across domains reads data that was materialized at different moments, and there is no mechanism in a federated mesh that makes them agree. This is not a defect to be engineered away; it is the direct consequence of domains publishing on their own cadences, which is the property the mesh exists to provide. What it does require is that the skew be visible and bounded rather than silently absorbed.

Consider the flood-risk join. The hydrology domain republishes after each observation cycle; the cadastral domain republishes on a quarterly survey update. A join executed at any moment reads one side that may be hours old and another that may be weeks old, and the result describes a state of the world that never existed at any single instant. For most purposes that is entirely acceptable — parcels move slowly — and for some it is not.

The discipline has three parts. **Report the skew**, as the interval between the earliest and latest materialization across the inputs, alongside the result. **Bound it where it matters**, by letting a consumer declare a maximum acceptable skew and having the query fail rather than return a result that exceeds it. And **allow pinning**, so a consumer who needs reproducibility can name explicit versions on each side instead of taking whatever is current — which is the only way a federated result can be regenerated identically later.

<svg viewBox="-15 -61.38 748 148.07" role="img" aria-labelledby="fq-skew-t fq-skew-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fq-skew-t">Freshness skew: a federated result describes a state that never existed at one instant</title><desc id="fq-skew-d">Five points across two domains publishing on their own cadences. The cadastral domain published on a quarterly survey update eleven weeks ago. The hydrology domain published four hours ago after an observation cycle. A join executed now reads one side eleven weeks old and the other four hours old, so its result describes no single moment. The skew is reported alongside the result, bounded by a consumer-declared maximum where it matters, and pinned to explicit versions where the result has to be reproducible later.</desc><defs><marker id="fq-skew-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker></defs><rect x="-15" y="-61.38" width="748" height="148.07" fill="var(--c-bg)"/><line x1="0" y1="0" x2="718" y2="0" stroke="var(--c-text-soft)" stroke-width="2" fill="none" marker-end="url(#fq-skew-a-muted)"/><circle cx="70" cy="0" r="7" fill="var(--c-text-soft)" stroke="var(--c-text-soft)" stroke-width="0"/><line x1="70" y1="-8" x2="70" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="70" y="-30" font-size="11.2" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">cadastral published</text><text x="70" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">11 weeks ago</text><circle cx="210" cy="0" r="7" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="0"/><line x1="210" y1="8" x2="210" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="210" y="40" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">hydrology published</text><text x="210" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">4 hours ago</text><circle cx="350" cy="0" r="7" fill="var(--c-violet)" stroke="var(--c-violet)" stroke-width="0"/><line x1="350" y1="-8" x2="350" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="350" y="-30" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">join executes</text><text x="350" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">skew: 11 weeks</text><circle cx="490" cy="0" r="7" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="0"/><line x1="490" y1="8" x2="490" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="490" y="40" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">skew reported</text><text x="490" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">with provenance</text><circle cx="630" cy="0" r="7" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="0"/><line x1="630" y1="-8" x2="630" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="630" y="-30" font-size="11.2" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">or refused</text><text x="630" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">if max_skew exceeded</text><text x="350" y="74" font-size="9.6" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">A stalled input keeps the join succeeding while quietly contributing older geometry</text></svg>


| Consumer need | Mechanism | Failure without it |
| --- | --- | --- |
| Know how stale the result is | Skew reported with provenance | Result implies a snapshot it is not |
| Refuse an over-skewed result | `max_skew` in the query budget | Decisions made on mismatched inputs |
| Reproduce the result later | Pinned versions per side | Regenerating gives a different answer |
| Detect a stalled input | Per-side freshness against its cadence | One stale domain silently dominates |

The last row names a failure that is easy to miss. If one input domain's pipeline has been failing for three days, the join keeps succeeding, its result keeps looking plausible, and nothing in the join layer notices — the stale side simply contributes older geometry. Comparing each side's materialization timestamp against that product's *declared cadence*, rather than against the other side, is what turns that into a detectable condition. A hydrology layer with a daily cadence whose newest artifact is three days old is a stale input regardless of what the cadastral side is doing, and the join should say so.

Skew also interacts with caching in a way worth anticipating. A federated result cached for even a short period inherits the skew of the moment it was computed, and a consumer reading it later sees a result whose reported freshness is older still. Where federated results are cached at all, the cache entry must carry the provenance block rather than only the rows, so the staleness a consumer reasons about is the true one rather than the cache's own age. Caching the rows and recomputing the provenance on read is the specific mistake here: it produces a result that claims to be fresher than the data it contains.

## Governance & Compliance Notes

A cross-domain join creates a derived dataset, and derived datasets inherit the strictest constraint of their inputs. Joining an unrestricted road network against a residency-constrained parcel layer produces a result that is residency-constrained — which means the federation layer must evaluate residency over the *union* of inputs before executing, and must refuse a join whose inputs cannot lawfully be combined in the region where execution would occur. This check belongs before planning, not after, because a plan that has already fetched data has already moved it.

Access control composes the same way. A caller entitled to both inputs separately is not automatically entitled to their join, because the join can reveal what neither input does alone — the classic case being a low-resolution public layer joined against a precise restricted one, where the intersection discloses restricted positions. Where that risk exists, the entitlement to a specific join is its own grant, and the federation layer enforces it as a distinct check rather than deriving it from the input permissions.

Finally, the provenance block is audit evidence and should be retained with the same discipline as any other. A decision made on a federated result eighteen months ago is reproducible only if the versions of both inputs were recorded at the time — and only if both of those versions are still addressable, which is a retention obligation the joining consumer has to negotiate with each producing domain rather than assume.

## Related

- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — where non-pushable joins belong
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — how each side of a join is resolved to its domain
- [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) — the entitlement checks a join composes
- [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) — why a join must declare its CRS
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — up to the section overview

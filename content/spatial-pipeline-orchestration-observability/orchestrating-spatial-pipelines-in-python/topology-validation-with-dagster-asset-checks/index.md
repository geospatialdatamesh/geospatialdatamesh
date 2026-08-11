# Topology Validation with Dagster Asset Checks

Invalid geometry is insidious because it passes silently: a self-intersecting parcel or an unclosed ring loads without error, tiles without complaint, and only breaks when a downstream spatial join returns garbage or a renderer throws. Topology validation with Dagster asset checks stops that at the source by attaching an `@asset_check` to each spatial asset that runs PostGIS `ST_IsValid` — and, where policy allows, `ST_MakeValid` — so a materialization carrying invalid polygons is blocked from publication rather than propagated. It is the Dagster implementation of the gating pattern in [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/), under [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/); the Prefect gate is covered in [Building Idempotent Spatial DAGs with Prefect](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/building-idempotent-spatial-dags-with-prefect/).

## Prerequisites

| Requirement | Version / Assumption | Notes |
| --- | --- | --- |
| Dagster | `>= 1.6` | Software-defined assets and `@asset_check` |
| PostGIS | `>= 3.3` on PostgreSQL `>= 14` | `ST_IsValid`, `ST_IsValidReason`, `ST_MakeValid` |
| Python | `>= 3.10` | `dagster` and a Postgres client |
| CRS assumption | Assets already in `EPSG:4326` | Validation runs post-reprojection |
| Env vars | `DAGSTER_PG_DSN`, `DAGSTER_HOME` | Domain-scoped DSN; no cross-domain access |
| Role | `topology-validator` (scoped) | Read/validate on the domain schema only (zero-trust) |
| Blocking policy | `AssetCheckSeverity.ERROR` | An error-severity failure blocks the publish asset |

*Figure — A materialized geometry asset is gated by an asset check: valid geometry publishes, invalid geometry blocks or routes to a make-valid remediation.*

<svg viewBox="0 0 740 300" role="img" aria-labelledby="dg-title dg-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:740px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="dg-title">Dagster asset check topology gate</title>
  <desc id="dg-desc">A reprojected geometry asset is materialized, then an asset check runs ST_IsValid across its features. If every geometry is valid the publish asset materializes and the product becomes available. If any geometry is invalid the check fails with error severity, which blocks the publish asset; an optional remediation path applies ST_MakeValid and re-runs the check before publication is allowed.</desc>
  <defs>
    <marker id="dg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="740" height="300" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.7" marker-end="url(#dg-arrow)" opacity="0.8">
    <line x1="176" y1="80" x2="222" y2="80"/>
    <line x1="392" y1="80" x2="470" y2="80"/>
  </g>
  <g fill="none" stroke="var(--c-amber)" stroke-width="1.6" stroke-dasharray="5 4" marker-end="url(#dg-arrow)">
    <path d="M300 112 L300 190"/>
    <path d="M230 220 C160 200, 150 130, 200 96" />
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="24" y="50" width="152" height="60" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="100" y="76" font-size="12" font-weight="700" text-anchor="middle">Geometry asset</text>
    <text x="100" y="95" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">EPSG:4326</text>
    <rect x="222" y="50" width="170" height="60" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="307" y="76" font-size="12" font-weight="700" text-anchor="middle">asset_check</text>
    <text x="307" y="95" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">ST_IsValid</text>
    <rect x="470" y="50" width="152" height="60" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.9"/>
    <text x="546" y="76" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Publish asset</text>
    <text x="546" y="95" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">on valid</text>
    <rect x="200" y="190" width="212" height="60" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="306" y="216" font-size="12" font-weight="700" text-anchor="middle">ST_MakeValid remediation</text>
    <text x="306" y="235" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">re-run check before publish</text>
  </g>
  <g text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--c-text-soft)">
    <text x="431" y="70" fill="var(--c-teal)" text-anchor="middle">valid</text>
    <text x="345" y="155" fill="var(--c-amber-text)" text-anchor="middle">invalid: block</text>
  </g>
</svg>

## Step-by-Step Implementation

Each step is verifiable before you proceed. The invariant is that the check is bound to the asset, so publication cannot materialize while an error-severity topology failure stands.

### 1. Define the reprojected geometry asset

The asset loads reprojected features into a domain-scoped PostGIS table. It is the subject the asset check will validate.

```python
# assets.py
import os
from dagster import asset, AssetExecutionContext

@asset
def parcels_geom(context: AssetExecutionContext) -> None:
    # Load the EPSG:4326 reprojected features into the domain schema.
    run_psql(os.environ["DAGSTER_PG_DSN"], """
        CREATE TABLE IF NOT EXISTS domain.parcels_geom
          (id bigint primary key, geom geometry(Geometry, 4326));
        INSERT INTO domain.parcels_geom SELECT id, geom FROM staging.parcels
          ON CONFLICT (id) DO UPDATE SET geom = EXCLUDED.geom;  -- idempotent upsert
    """)
    context.log.info("materialized domain.parcels_geom")
```

**Verify:** confirm the table populated in `EPSG:4326`.

```bash
psql "$DAGSTER_PG_DSN" -tAc \
  "SELECT count(*), ST_SRID(geom) FROM domain.parcels_geom GROUP BY 2;"
```

### 2. Attach an error-severity asset check running ST_IsValid

The `@asset_check` counts invalid geometries and returns a passing or failing result. Error severity is what makes a failure block the downstream publish asset rather than merely warn.

```python
from dagster import asset_check, AssetCheckResult, AssetCheckSeverity

@asset_check(asset=parcels_geom, blocking=True)
def parcels_topology_valid() -> AssetCheckResult:
    invalid = int(run_psql_scalar(os.environ["DAGSTER_PG_DSN"],
        "SELECT count(*) FROM domain.parcels_geom WHERE NOT ST_IsValid(geom);"))
    return AssetCheckResult(
        passed=(invalid == 0),
        severity=AssetCheckSeverity.ERROR,
        metadata={"invalid_geometries": invalid},
    )
```

**Verify:** count invalid geometries the check will see.

```bash
psql "$DAGSTER_PG_DSN" -tAc \
  "SELECT count(*) FROM domain.parcels_geom WHERE NOT ST_IsValid(geom);"
```

### 3. Surface the failure reason for diagnosis

A count is not actionable alone; capture `ST_IsValidReason` so an operator can locate the offending feature without a separate query.

```python
@asset_check(asset=parcels_geom)
def parcels_topology_reasons() -> AssetCheckResult:
    rows = run_psql_rows(os.environ["DAGSTER_PG_DSN"], """
        SELECT id, ST_IsValidReason(geom) AS reason
        FROM domain.parcels_geom WHERE NOT ST_IsValid(geom) LIMIT 20;""")
    return AssetCheckResult(
        passed=(len(rows) == 0),
        metadata={"sample_invalid": str(rows)},
    )
```

**Verify:** read the reasons directly.

```bash
psql "$DAGSTER_PG_DSN" -tAc \
  "SELECT id, ST_IsValidReason(geom) FROM domain.parcels_geom
   WHERE NOT ST_IsValid(geom) LIMIT 5;"
```

### 4. Add an optional ST_MakeValid remediation asset

Where policy permits automatic repair, a downstream asset applies `ST_MakeValid` and the blocking check re-runs against the repaired geometry before publication.

```python
@asset(deps=[parcels_geom])
def parcels_geom_repaired(context: AssetExecutionContext) -> None:
    # Repair in place only where policy allows automatic remediation.
    run_psql(os.environ["DAGSTER_PG_DSN"], """
        UPDATE domain.parcels_geom SET geom = ST_MakeValid(geom)
        WHERE NOT ST_IsValid(geom);""")
    context.log.info("applied ST_MakeValid to invalid geometries")
```

**Verify:** confirm no invalid geometry remains after repair.

```bash
psql "$DAGSTER_PG_DSN" -tAc \
  "SELECT count(*) FROM domain.parcels_geom WHERE NOT ST_IsValid(geom);"
```

### 5. Wire the publish asset behind the blocking check

The publish asset depends on `parcels_geom`, and because the blocking check gates that asset, an error-severity failure prevents publication automatically.

<svg viewBox="-11.7 -12 556.71 224.9" role="img" aria-labelledby="topo-gate-t topo-gate-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="topo-gate-t">The blocking check sits between materialization and publication, not inside either</title><desc id="topo-gate-d">A reprojected geometry asset is materialized, then an error-severity asset check runs ST_IsValid against it, then the publish asset runs only if the check passed. Because the check is a separate node rather than an assertion inside the asset, a failure leaves the materialized intermediate in place for diagnosis while blocking publication. Two failure rails leave the graph: invalid geometry blocks the publish outright, and the optional ST_MakeValid remediation path is entered deliberately rather than automatically, because repair can change geometry type.</desc><defs><marker id="topo-gate-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="topo-gate-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="556.71" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="137.9" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="68.95" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Reprojected asset</text><text x="68.95" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">materialized</text><rect x="217.49" y="0" width="145.64" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="290.31" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Asset check</text><text x="290.31" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">ST_IsValid, ERROR severity</text><rect x="417.01" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="475.01" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Publish asset</text><text x="475.01" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">catalog write</text><line x1="141.9" y1="33" x2="213.49" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#topo-gate-a-muted)"/><text x="177.7" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">materialized</text><line x1="367.13" y1="33" x2="413.01" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#topo-gate-a-muted)"/><text x="390.07" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">passed</text><line x1="290.31" y1="66" x2="290.31" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="296.31" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">invalid geometry</text><line x1="290.31" y1="168" x2="377.01" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#topo-gate-a-warn)"/><rect x="383.01" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="458.01" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Publication blocked</text><text x="458.01" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">intermediate kept for diagnosis</text></svg>


```python
from dagster import asset, Definitions

@asset(deps=[parcels_geom])
def parcels_published(context: AssetExecutionContext) -> None:
    write_catalog_entry("parcels", version="v1.2.0-crs:EPSG:4326-res:10m")

defs = Definitions(
    assets=[parcels_geom, parcels_geom_repaired, parcels_published],
    asset_checks=[parcels_topology_valid, parcels_topology_reasons],
)
```

**Verify:** materialize and confirm the check gated publication.

```bash
dagster asset materialize --select parcels_geom+ -f assets.py
dagster asset list-checks -f assets.py | grep parcels_topology_valid
```

## Configuration Reference

| Parameter | Required | Value | Effect |
| --- | --- | --- | --- |
| `@asset_check(blocking=True)` | Yes | set on the gate | Failing check blocks downstream assets |
| `AssetCheckSeverity` | Yes | `ERROR` on the gate | Error severity enforces the block |
| Validity predicate | Yes | `NOT ST_IsValid(geom)` | Counts topology violations |
| Reason capture | Yes | `ST_IsValidReason(geom)` | Localizes the offending feature |
| Repair (optional) | Policy | `ST_MakeValid(geom)` | Auto-remediation where allowed |
| `ST_SRID(geom)` | Yes | `4326` | Assets validated post-reprojection |
| `DAGSTER_PG_DSN` | Yes | scoped DSN | Domain schema only; zero-trust |

## Common Failure Modes & Fixes

**The check passes but invalid geometry still publishes.**
Root cause: the check was not `blocking=True` or not `ERROR` severity, so Dagster recorded a warning without gating the publish asset. Fix: set both, then re-materialize and confirm `parcels_published` did not run while the check failed.

<svg viewBox="-11 -11.7 547.53 267.7" role="img" aria-labelledby="topo-severity-t topo-severity-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="topo-severity-t">Which geometry problems block publication and which only raise a warning</title><desc id="topo-severity-d">Five geometry conditions against what detects them, what severity they carry, and what happens. Self-intersection and unclosed rings are validity failures at error severity and block publication. Reversed ring orientation is a validity failure that ST_MakeValid can repair deterministically. Zero-area slivers and excessive vertex density are not validity failures at all — ST_IsValid returns true — so they carry warning severity and are tracked as a trend, because a rising count usually means an upstream producer changed its export settings.</desc><rect x="-11" y="-11.7" width="547.53" height="267.7" fill="var(--c-bg)"/><rect x="128.83" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="194.83" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Detected by</text><rect x="260.83" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="326.83" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Severity</text><rect x="392.83" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="458.83" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Outcome</text><text x="116.83" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Self-intersection</text><line x1="0" y1="85" x2="524.83" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.83" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">ST_IsValid</text><rect x="299.67" y="55" width="54.32" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="326.83" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">ERROR</text><text x="458.83" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">publication blocked</text><text x="116.83" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Unclosed ring</text><line x1="0" y1="125" x2="524.83" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.83" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">ST_IsValid</text><rect x="299.67" y="95" width="54.32" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="326.83" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">ERROR</text><text x="458.83" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">publication blocked</text><text x="116.83" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Reversed orientation</text><line x1="0" y1="165" x2="524.83" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.83" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">ST_IsValid</text><rect x="299.67" y="135" width="54.32" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="326.83" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">ERROR</text><text x="458.83" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">ST_MakeValid repairs</text><text x="116.83" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Zero-area sliver</text><line x1="0" y1="205" x2="524.83" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.83" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">ST_Area threshold</text><rect x="302.16" y="175" width="49.33" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="326.83" y="189.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">WARN</text><text x="458.83" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">tracked as a trend</text><text x="116.83" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Vertex density</text><line x1="0" y1="245" x2="524.83" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.83" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">ST_NPoints ratio</text><rect x="302.16" y="215" width="49.33" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="326.83" y="229.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">WARN</text><text x="458.83" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">tracked as a trend</text></svg>


**`ST_IsValid` reports invalid on geometry that renders fine.**
Root cause: a self-intersection or ring-orientation issue that renderers tolerate but the OGC validity model rejects. Fix: inspect `ST_IsValidReason`, and if the geometry is genuinely acceptable, apply `ST_MakeValid` in the remediation asset rather than relaxing the gate.

**`ST_MakeValid` changes geometry type (polygon to collection).**
Root cause: repairing a bowtie can split a polygon into a multipolygon or collection. Fix: follow `ST_MakeValid` with `ST_CollectionExtract(geom, 3)` to keep only polygonal parts, then re-run the validity check.

**The check runs on pre-reprojection data.**
Root cause: it was bound to a staging asset still in the source CRS, so `ST_SRID` is not `4326`. Fix: bind the check to the reprojected asset and assert `ST_SRID(geom) = 4326` before validating topology.

**Validation is slow on large tables.**
Root cause: `ST_IsValid` runs per row without a spatial index or batching. Fix: validate in bounded batches, ensure a GiST index on `geom`, and parallelize by tile so the check stays within its SLA window.

## FAQ

### What is the difference between ST_IsValid and ST_MakeValid here?

`ST_IsValid` is the detector: it returns false for self-intersections, unclosed rings, and other OGC Simple Features violations, and it drives the blocking asset check. `ST_MakeValid` is the repairer: it rewrites an invalid geometry into a valid one, used only in an optional remediation asset where policy permits automatic repair. The gate always runs `ST_IsValid`; `ST_MakeValid` runs only when you have decided auto-repair is acceptable for that product.

### Why use a blocking asset check instead of raising inside the asset?

A blocking asset check keeps validation declarative and visible in the Dagster asset graph, so an operator sees exactly which asset failed its topology contract and why, with the `ST_IsValidReason` metadata attached. Raising inside the asset conflates the compute with its quality gate and hides the failure reason in a stack trace. The check also lets you attach several independent validations to one asset without entangling them in the materialization code.

### Should I always auto-repair with ST_MakeValid?

No. Auto-repair silently alters geometry, which can shift boundaries a survey-grade domain treats as authoritative. Make repair a policy decision per product: for a cadastral parcel where precision is legally significant, block and route to a human; for a coarse environmental overlay, `ST_MakeValid` in the remediation asset is usually acceptable. The blocking check stays in place either way, so nothing publishes until the geometry is valid.

### How does the block actually stop publication?

The publish asset declares a dependency on the validated geometry asset, and a `blocking=True` check with `ERROR` severity prevents downstream assets of that asset from materializing while the check fails. Dagster will not run `parcels_published` until the check passes, so an invalid materialization cannot reach the catalog. This is the asset-graph equivalent of Prefect's zero-retry validation task and Airflow's fail-closed quality gate.

### Can one check cover multiple spatial assets?

Bind a separate `@asset_check` to each asset so a failure localizes to the exact product, but factor the shared SQL into a helper both call. This keeps the asset graph readable — each product shows its own topology status — while avoiding duplicated validation logic across the domain's assets.

### Should the check run on a sample or the full table for very large layers?

Run it in full, but partition it. Sampling a topology check is a false economy: invalid geometry is not uniformly distributed — it clusters around the seams where a source was merged, the edges where a tile was clipped, or the single ingest batch where a producer's export tool misbehaved — so a random sample is precisely the method most likely to miss it. The workable approach is to attach the check to the same spatial partitions the asset itself uses, so each run validates one partition in full and the cost is bounded per run rather than per table. A layer with three hundred partitions gets three hundred cheap complete checks instead of one expensive incomplete one, and a failure names the partition that needs attention.

### What should the check do about geometries that are valid but degenerate?

Fail them separately, with a different severity. `ST_IsValid` answers a narrow question — self-intersection, ring closure, orientation — and returns true for plenty of geometry no consumer wants: zero-area slivers left by a clip, duplicate vertices at the same coordinate, polygons with a single interior ring covering the whole exterior. These are not validity failures and should not block publication as if they were, but they degrade rendering and inflate storage. A second check at warning severity, counting features below an area threshold or above a vertex-density threshold, surfaces the trend without stopping the pipeline — and a rising warning count is usually the earliest visible sign that an upstream producer has changed its export settings.

## Related

- Up to the parent: [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/)
- [Building Idempotent Spatial DAGs with Prefect](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/building-idempotent-spatial-dags-with-prefect/) — the zero-retry validation gate in Prefect
- [Automating CRS Reprojection in Airflow](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/automating-crs-reprojection-in-airflow/) — the fail-closed quality check in Airflow
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — the section overview and SLA baselines
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) — why topology rules are owned per domain

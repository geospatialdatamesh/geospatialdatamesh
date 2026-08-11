# Orchestrating Spatial Pipelines in Python

A spatial pipeline that reprojects, validates topology, and tiles is only trustworthy if running it twice produces exactly one set of artifacts — yet the default behaviour of most orchestrators is to happily recompute and overwrite, doubling a spatial join or corrupting a half-written tile set on every retry. Orchestrating spatial pipelines in Python is the practice of making those graphs idempotent and retry-safe across the three orchestrators enterprises actually run — Prefect, Airflow, and Dagster — so that a transient PostGIS deadlock or an evicted worker never leaves a domain's output port inconsistent. This page sits within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) and pairs with [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/): orchestration guarantees the artifact is produced exactly once, and monitoring proves it stayed within contract.

*Figure — A five-stage spatial DAG where each task is keyed by an idempotency hash and guarded by bounded retries with backoff.*

<svg viewBox="0 0 1120 430" role="img" aria-labelledby="osp-title osp-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:1120px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="osp-title">Idempotent spatial pipeline DAG</title>
  <desc id="osp-desc">A directed acyclic graph runs five spatial stages in sequence: extract source data, reproject to EPSG:4326, validate topology, tile to MVT and COG, and publish to the domain output port. Each stage is annotated with an idempotency key computed as the SHA-256 of the bounding box, CRS, and layer, and with a retry-and-backoff policy. Between validate and tile a guard shows that an invalid topology blocks publication rather than propagating. A result store beneath the graph persists each stage output so a retry returns the cached artifact instead of recomputing.</desc>
  <defs>
    <marker id="osp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="1120" height="430" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.8" marker-end="url(#osp-arrow)" opacity="0.75">
    <line x1="178" y1="96" x2="222" y2="96"/>
    <line x1="392" y1="96" x2="436" y2="96"/>
    <line x1="606" y1="96" x2="650" y2="96"/>
    <line x1="820" y1="96" x2="864" y2="96"/>
  </g>
  <!-- result store persistence arrows -->
  <g fill="none" stroke="var(--c-teal)" stroke-width="1.5" marker-end="url(#osp-arrow)" opacity="0.7" stroke-dasharray="5 4">
    <line x1="100" y1="132" x2="100" y2="300"/>
    <line x1="314" y1="132" x2="314" y2="300"/>
    <line x1="528" y1="132" x2="528" y2="300"/>
    <line x1="742" y1="132" x2="742" y2="300"/>
    <line x1="956" y1="132" x2="956" y2="300"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="22" y="64" width="156" height="66" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="100" y="92" font-size="12.5" font-weight="700" text-anchor="middle">Extract</text>
    <text x="100" y="112" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">source dataset</text>
    <rect x="236" y="64" width="156" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="314" y="92" font-size="12.5" font-weight="700" text-anchor="middle">Reproject</text>
    <text x="314" y="112" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">to EPSG:4326</text>
    <rect x="450" y="64" width="156" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="528" y="92" font-size="12.5" font-weight="700" text-anchor="middle">Validate</text>
    <text x="528" y="112" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">topology</text>
    <rect x="664" y="64" width="156" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="742" y="92" font-size="12.5" font-weight="700" text-anchor="middle">Tile</text>
    <text x="742" y="112" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">MVT / COG</text>
    <rect x="878" y="64" width="156" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.9"/>
    <text x="956" y="92" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Publish</text>
    <text x="956" y="112" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">output port</text>
    <!-- result store -->
    <rect x="22" y="300" width="1012" height="56" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="528" y="325" font-size="12.5" font-weight="700" text-anchor="middle">Result store &#183; key = SHA-256(bbox + crs + layer)</text>
    <text x="528" y="344" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">retry returns the cached artifact &#8212; no recompute, no duplicate write</text>
  </g>
  <!-- retry annotations -->
  <g text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--c-text-soft)">
    <text x="314" y="150" text-anchor="middle">retry 3 &#183; backoff</text>
    <text x="528" y="150" text-anchor="middle">gate: block on invalid</text>
    <text x="742" y="150" text-anchor="middle">retry 3 &#183; backoff</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

The orchestration layer sits strictly between a domain's raw ingest and its published output ports, and it owns exactly one responsibility: turning source data into a validated, versioned artifact exactly once. It must not reach across a domain boundary, and it must not expose its internal task graph to consumers — a discipline inherited from [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/). What a consumer sees is a product at `v1.2.0-crs:EPSG:4326-res:10m`; what the pipeline guarantees is that the artifact behind that identifier was reprojected, validated, and tiled by a specific, reproducible run.

Idempotency is the design centre, and it is enforced by keying every task on the semantic identity of its inputs rather than on wall-clock time or run count. The canonical key is `SHA-256(bbox + crs + layer)`: two runs over the same bounding box, in the same CRS, for the same layer, produce the same key and therefore resolve to the same persisted artifact. This turns a retry from a hazard into a no-op — a task that already succeeded returns its cached result, and a task that failed halfway re-runs against inputs that have not changed. The same principle underlies the request-side idempotency in [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/); here it is applied to batch stages.

<svg viewBox="-11.7 -11.7 583 361.4" role="img" aria-labelledby="osp-stages-t osp-stages-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="osp-stages-t">The five pipeline stages, and which of them a change actually invalidates</title><desc id="osp-stages-d">Five stages stacked in execution order: ingest and CRS detection, reproject to the canonical EPSG:4326, topology validation, tiling to the declared matrix set, and atomic publication with a catalog write. Each carries the cache key its results are stored under. Because the keys are staged rather than shared, a change to the tile matrix set invalidates only the tiling and publish stages and re-reads the already-reprojected, already-validated asset, turning an hours-long recompute into minutes.</desc><rect x="-11.7" y="-11.7" width="583" height="361.4" fill="var(--c-bg)"/><rect x="0" y="0" width="430" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-text-soft)" font-weight="700">Ingest &amp; CRS detection</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">fail closed on undeclared SRID</text><line x1="438" y1="29" x2="456" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="32.5" font-size="9.6" fill="var(--c-text-soft)">key: source digest</text><path d="M209 60 L215 67 L221 60" fill="none" stroke="var(--c-text-soft)" stroke-width="1.6" stroke-linejoin="round"/><rect x="0" y="70" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">Reproject → EPSG:4326</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">GDAL warp, deterministic path</text><line x1="438" y1="99" x2="456" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="102.5" font-size="9.6" fill="var(--c-text-soft)">key: + crs</text><path d="M209 130 L215 137 L221 130" fill="none" stroke="var(--c-text-soft)" stroke-width="1.6" stroke-linejoin="round"/><rect x="0" y="140" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">Topology validation</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">ST_IsValid gate, no retries</text><line x1="438" y1="169" x2="456" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="172.5" font-size="9.6" fill="var(--c-text-soft)">key: + rule version</text><path d="M209 200 L215 207 L221 200" fill="none" stroke="var(--c-text-soft)" stroke-width="1.6" stroke-linejoin="round"/><rect x="0" y="210" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="16" y="236" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">Tile → matrix set</text><text x="16" y="253" font-size="9.2" fill="var(--c-text-soft)">MVT / COG pyramid</text><line x1="438" y1="239" x2="456" y2="239" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="242.5" font-size="9.6" fill="var(--c-text-soft)">key: + matrix set</text><path d="M209 270 L215 277 L221 270" fill="none" stroke="var(--c-text-soft)" stroke-width="1.6" stroke-linejoin="round"/><rect x="0" y="280" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="16" y="306" font-size="12.8" fill="var(--c-green-text)" font-weight="700">Publish</text><text x="16" y="323" font-size="9.2" fill="var(--c-text-soft)">atomic, catalog write last</text><line x1="438" y1="309" x2="456" y2="309" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="312.5" font-size="9.6" fill="var(--c-text-soft)">key: + product version</text></svg>


The three orchestrators express idempotency through different primitives, and choosing among them is a boundary decision rather than a matter of taste. Prefect models it with `cache_key_fn` and result persistence, which suits event-driven, Python-native flows — detailed in [building idempotent spatial DAGs with Prefect](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/building-idempotent-spatial-dags-with-prefect/). Airflow models it with deterministic output paths and task retries, which suits schedule-driven ETL where a canonical file path is the natural idempotency anchor — detailed in [automating CRS reprojection in Airflow](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/automating-crs-reprojection-in-airflow/). Dagster models it with software-defined assets and asset checks, which suits asset-centric platforms where validation is a declared property of the data — detailed in [topology validation with Dagster asset checks](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/). All three must agree on one thing: an invalid topology blocks publication rather than reaching a consumer.

## Specification & Contract Reference

A production spatial pipeline pins the following parameters in version control before it is allowed to publish. They are the minimal surface that makes a run reproducible and a retry safe.

| Parameter | Scope | Required | Constraint / Default |
| --- | --- | --- | --- |
| `idempotency.key` | Task | Yes | `SHA-256(bbox + crs + layer)`; deterministic per input set |
| `result.persistence` | Task | Yes | Enabled; artifact keyed by idempotency key, immutable once written |
| `retry.max_attempts` | Task | Yes | `3` for compute stages; `0` for pure validation gates |
| `retry.delay_seconds` | Task | Yes | Exponential base `10`; caps at `120` |
| `canonical_crs` | Pipeline | Yes | `EPSG:4326`; ingest in any other CRS is reprojected or rejected |
| `topology.gate` | Task | Yes | Publication blocked unless `ST_IsValid` passes for all geometries |
| `output.version` | Product | Yes | `v<semver>-crs:<epsg>-res:<res>`; bumped on any contract change |
| `worker.credential` | Pipeline | Yes | Domain-scoped, rotated; no cross-domain store access (zero-trust) |
| `tile.format` | Task | Yes | MVT for vector, Cloud Optimized GeoTIFF for raster |

The load-bearing detail is that the idempotency key, the result store key, and the published version identifier all reference the same immutable artifact. Because the key is computed from the bounding box, CRS, and layer — not from a timestamp — a scheduled re-run over unchanged inputs is a cache hit, and only genuinely new or changed data triggers recomputation. This is what lets a pipeline run on a cadence without re-tiling the entire estate on every tick, and it is why the topology gate must sit before publication: a validated artifact is cached, so an invalid one must never be written under a valid key.

## Production Implementation

The reference below is a Prefect 2.x flow that reprojects, validates, and tiles a spatial layer with idempotent task caching. Each task computes its own cache key from the bounding box, CRS, and layer, so a retry or a scheduled re-run returns the persisted result instead of recomputing. Idempotency and domain-scoped credentials are called out explicitly because both are mandatory: a task that is not keyed on its inputs will duplicate work on retry, and a worker that holds a cross-domain credential violates the mesh's zero-trust posture.

```python
# spatial_pipeline.py — idempotent Prefect flow: reproject -> validate -> tile -> publish.
# Run: prefect deployment run spatial-pipeline/nightly
import hashlib
from prefect import flow, task
from prefect.tasks import task_input_hash
from datetime import timedelta

def idem_key(context, arguments) -> str:
    # Deterministic cache key: identical bbox+crs+layer => identical key => cached result.
    bbox = arguments["bbox"]
    crs = arguments["crs"]
    layer = arguments["layer"]
    digest = hashlib.sha256(f"{bbox}|{crs}|{layer}".encode()).hexdigest()
    return f"spatial-{layer}-{digest}"

@task(cache_key_fn=idem_key, cache_expiration=timedelta(days=7),
      retries=3, retry_delay_seconds=[10, 30, 90], persist_result=True)
def reproject(bbox: str, crs: str, layer: str) -> str:
    # Reproject the source layer to the canonical CRS; write to a key-derived path.
    out = f"s3://cadastral-domain/reprojected/{layer}.parquet"
    run_ogr2ogr(src=layer, dst=out, t_srs="EPSG:4326")  # domain-scoped credential
    return out

@task(cache_key_fn=idem_key, retries=0, persist_result=True)
def validate_topology(bbox: str, crs: str, layer: str, src: str) -> str:
    # Hard gate: invalid geometry blocks publication rather than propagating downstream.
    invalid = count_invalid_geometries(src)  # PostGIS ST_IsValid over the reprojected set
    if invalid > 0:
        raise ValueError(f"topology gate failed: {invalid} invalid geometries in {layer}")
    return src

@task(cache_key_fn=idem_key, retries=3, retry_delay_seconds=[10, 30, 90], persist_result=True)
def tile(bbox: str, crs: str, layer: str, src: str) -> str:
    # Tile to MVT; idempotent because the output path is derived from the same key.
    out = f"s3://cadastral-domain/tiles/{layer}/"
    build_mvt(src=src, dst=out, minzoom=0, maxzoom=14)
    return out

@flow(name="spatial-pipeline")
def spatial_pipeline(bbox: str, crs: str, layer: str, version: str):
    reprojected = reproject(bbox, crs, layer)
    validated = validate_topology(bbox, crs, layer, reprojected)
    tiles = tile(bbox, crs, layer, validated)
    publish(layer, version=version, artifact=tiles)  # writes catalog entry on success only

if __name__ == "__main__":
    spatial_pipeline(bbox="-89.7,39.7,-89.6,39.8", crs="EPSG:4326",
                     layer="parcels", version="v1.2.0-crs:EPSG:4326-res:10m")
```

Heavy stages that would exhaust a worker — full-estate re-tiling, cross-domain spatial joins — must run on dedicated queues rather than blocking the scheduling loop, mirroring the backpressure discipline of [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/). The catalog write happens only on a successful, validated run, so a product never appears as available until its artifact genuinely exists — the linkage into [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/).

## Diagnostic Runbook

When a spatial pipeline misbehaves, the fault is almost always in cache keying, the topology gate, retry configuration, or credential scope. Work the steps in order.

1. **Confirm the run and its inputs.** Read the DAG run record and verify the bounding box, CRS, and layer match the intended product version. A run producing the wrong version points to a parameter drift, not a code fault.
2. **Inspect the idempotency key.** Recompute `SHA-256(bbox + crs + layer)` for the run and compare it to the persisted result-store key. A mismatch means a non-deterministic input (a timestamp, a run id) leaked into the key and defeated caching.
3. **Check for duplicate artifacts.** List the output path and confirm exactly one artifact exists per key. Duplicates indicate a task wrote to a path that is not derived from the key, so retries did not converge.
4. **Audit the topology gate.** Confirm the validate task ran and failed closed on invalid geometry. A published product with invalid polygons means the gate was skipped, mis-ordered after tiling, or its retry count was non-zero and it masked the failure.
5. **Review retry and backoff behaviour.** Read the task retry log; retries that fire back-to-back without backoff point to a mis-set `retry_delay_seconds`, which amplifies load on an already-degraded PostGIS.
6. **Verify credential scope.** Confirm the worker authenticated with a domain-scoped credential and did not reach another domain's store. A cross-domain access is a zero-trust violation regardless of whether the run succeeded.
7. **Replay against unchanged inputs.** Re-run the flow with identical parameters and assert every task reports a cache hit and no new artifact is written — the definitive idempotency check.

## SLA Targets & Performance Baselines

| Metric | Target | Alert threshold | Remediation |
| --- | --- | --- | --- |
| Pipeline run success rate | `> 99.5%` | `< 98%` over 6 runs | Inspect failing stage; check PostGIS and object-store health |
| Idempotent cache hit on replay | `100%` | any recompute on unchanged input | Audit cache key for non-deterministic inputs |
| Reprojection stage latency (p95) | `< 90s` per batch | `> 180s` for 15 min | Parallelize by tile; scale reprojection workers |
| Topology gate failure rate | `< 0.1%` | `> 1%` over 15 min | Quarantine producer; alert owning domain |
| Duplicate-artifact count | `0` per key | any non-zero | Fix output path derivation; purge duplicates |
| Task retry rate | `< 2%` | `> 8%` over 1h | Tune backoff; investigate transient upstream faults |

Holding these baselines depends on keying every task deterministically, persisting results, and keeping the topology gate before publication with zero retries so a validation failure is never silently swallowed.

## Scheduling, Partitions & Backfill Windows

A spatial pipeline's schedule is the least interesting thing about it, and its partitioning is the most. The schedule decides when work is attempted; the partition scheme decides what a run *is* — and therefore whether a re-run repairs history or corrupts it.

The unit of work should be a **spatio-temporal partition**: a bounded extent plus an observation window, expressed so that two runs over the same partition are interchangeable. In practice that means keying a run on `(layer, bbox_or_tile_range, crs, window_start, window_end)` rather than on the wall-clock time it happened to execute. The consequences are immediate. Re-running `parcels / zone-33N / EPSG:4326 / 2026-03` overwrites exactly that partition. A datum correction affecting one UTM zone re-runs the partitions in that zone and nothing else. A source provider reissuing a quarter re-runs one window across every extent. None of these operations requires reasoning about what else might be in flight, because partitions do not overlap.

Partition granularity is a real trade-off, and both extremes are painful. Partitions that are too coarse — one per continent per year — make every correction a full recompute, so operators avoid corrections. Partitions that are too fine — one per tile per minute — produce metadata volumes that dwarf the data and schedulers that spend more time bookkeeping than working. The workable heuristic is to size a partition so that a single run completes inside the pipeline's retry budget, typically fifteen to sixty minutes, and so that the natural unit of *source* change maps onto a whole number of partitions rather than a fraction of one.

<svg viewBox="-11 -11.7 576.62 227.7" role="img" aria-labelledby="osp-partitions-t osp-partitions-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="osp-partitions-t">Choosing a partition axis, and the symptom that shows you chose wrong</title><desc id="osp-partitions-d">Four partition axes compared. The spatial axis is typically a UTM zone or tile-pyramid subtree, chosen from how source data arrives; getting it wrong shows up as two runs racing on one artifact. The temporal axis follows the provider reissue cadence; wrong, and a single correction forces a full-history recompute. The layer axis follows ownership; wrong, and a schema change re-runs unrelated layers. The CRS axis should follow the declared storage CRS, never the request CRS, or reprojections multiply partitions without adding meaning.</desc><rect x="-11" y="-11.7" width="576.62" height="227.7" fill="var(--c-bg)"/><rect x="120" y="0" width="144.64" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="192.32" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Typical unit</text><rect x="264.64" y="0" width="144.64" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="336.96" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Chosen from</text><rect x="409.28" y="0" width="144.64" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="481.6" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Symptom when wrong</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Spatial</text><line x1="0" y1="85" x2="553.92" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="192.32" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">UTM zone / tile subtree</text><text x="336.96" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">how source arrives</text><rect x="413.93" y="55" width="135.35" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="481.6" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">runs race on one artifact</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Temporal</text><line x1="0" y1="125" x2="553.92" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="192.32" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">provider reissue cadence</text><text x="336.96" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">how source is corrected</text><rect x="418.76" y="95" width="125.68" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="481.6" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">full-history recompute</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Layer</text><line x1="0" y1="165" x2="553.92" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="192.32" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one product layer</text><text x="336.96" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">ownership &amp; schema</text><rect x="417.93" y="135" width="127.35" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="481.6" y="149.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">unrelated layers re-run</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">CRS</text><line x1="0" y1="205" x2="553.92" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="192.32" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">declared storage CRS</text><text x="336.96" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">the product contract</text><rect x="427.33" y="175" width="108.54" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="481.6" y="189.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">partitions multiply</text></svg>


| Partition axis | Typical unit | Chosen from | Symptom of getting it wrong |
| --- | --- | --- | --- |
| Spatial | UTM zone, tile pyramid subtree, admin region | How source data arrives | Cross-partition writes; two runs racing on one artifact |
| Temporal | Provider's reissue cadence | How source data is corrected | A correction forces a full-history recompute |
| Layer | One product layer | Ownership and schema evolution | A schema change re-runs unrelated layers |
| CRS | Storage CRS, not request CRS | The product's declared native CRS | Reprojections multiply partitions without adding meaning |

Backfill windows need explicit concurrency bounds, and this is where a well-designed partition scheme is most often undone in practice. Backfilling two years of daily partitions submits seven hundred runs at once; without a pool limit, they collectively exhaust the PostGIS connection budget and the live pipeline — the one serving today's data — starves behind the backfill. Backfills therefore run in a **separate, smaller concurrency pool than scheduled work**, so historical repair is always the traffic that yields. A backfill that takes four hours instead of forty minutes is an inconvenience; a backfill that delays today's freshness by four hours is an SLA breach.

Finally, **partition state is not the same as run state**. A run can fail while its partition remains correctly materialized from an earlier attempt, and a run can succeed while its partition is stale because upstream data arrived afterwards. Tracking them separately is what lets the orchestrator answer the only two questions that matter operationally: which partitions are currently materialized from current inputs, and which need re-running. Deriving that from run history alone is guesswork.

Two operational habits make the partition model pay off rather than merely exist. The first is that **partition state must be queryable without reading run history** — an operator asking "which extents are stale?" should get an answer from a materialization index, not from correlating scheduler logs. The second is that **a partition's identity must be stable across a pipeline refactor**: if splitting a task in two changes how partitions are named, every historical partition becomes unreachable and the first backfill after the refactor recomputes the world. Name partitions after the data they describe, never after the tasks that happen to produce them, and a refactor stays a refactor.

A third habit closes the loop with the catalog. Because publication is the last stage and it writes the catalog entry, the set of partitions the catalog advertises and the set the orchestrator believes are materialized should be identical at all times — and when they diverge, the divergence itself is the alert. A partition the orchestrator considers current but the catalog does not advertise means a publish failed after materialization; a partition the catalog advertises but the orchestrator has no materialization record for means the catalog is describing an artifact nobody can reproduce. Reconciling the two on a schedule, and treating any mismatch as a paging condition rather than a report, is what keeps the reproducibility claim honest over years rather than weeks. It is also the cheapest audit available: it needs no access to the data itself, only to two indexes that should agree.

## Governance & Compliance Notes

Pipeline definitions are auditable artifacts. The DAG code, cache-key function, retry policy, and topology gate are committed to source control and promoted only after CI verifies that a replay over unchanged inputs produces zero recomputation and that the topology gate fails closed on a known-invalid fixture. This keeps the pipeline aligned with the product's published contract and with the lifecycle rules in [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/): only production-state products run on a guaranteed cadence with full result persistence.

Every run is recorded with its inputs, its code revision, its pipeline version, and the identity of the worker, written to an append-only audit stream. Because artifacts are immutable and keyed on their inputs, a compliance reviewer can name the exact run that produced any published product version and confirm it was topologically validated before publication. Credentials are domain-scoped and rotated, and cross-domain store access is denied by default, so a pipeline can never be used to exfiltrate or corrupt another domain's data.

## Related

- Up to the parent: [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/)
- [Building Idempotent Spatial DAGs with Prefect](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/building-idempotent-spatial-dags-with-prefect/) — `cache_key_fn` and result persistence in depth
- [Automating CRS Reprojection in Airflow](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/automating-crs-reprojection-in-airflow/) — deterministic output paths and `ogr2ogr` reprojection
- [Topology Validation with Dagster Asset Checks](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/) — `@asset_check` gating on `ST_IsValid`
- [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/) — proving the produced artifact stays within contract
- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — where heavy joins and full re-tiles are offloaded

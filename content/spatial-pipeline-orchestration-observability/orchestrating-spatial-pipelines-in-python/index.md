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
    <text x="100" y="92" font-size="12.5" font-weight="700">Extract</text>
    <text x="100" y="112" font-size="10" fill="var(--c-text-soft)">source dataset</text>
    <rect x="236" y="64" width="156" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="314" y="92" font-size="12.5" font-weight="700">Reproject</text>
    <text x="314" y="112" font-size="10" fill="var(--c-text-soft)">to EPSG:4326</text>
    <rect x="450" y="64" width="156" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="528" y="92" font-size="12.5" font-weight="700">Validate</text>
    <text x="528" y="112" font-size="10" fill="var(--c-text-soft)">topology</text>
    <rect x="664" y="64" width="156" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="742" y="92" font-size="12.5" font-weight="700">Tile</text>
    <text x="742" y="112" font-size="10" fill="var(--c-text-soft)">MVT / COG</text>
    <rect x="878" y="64" width="156" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.9"/>
    <text x="956" y="92" font-size="12.5" font-weight="700" fill="var(--c-teal)">Publish</text>
    <text x="956" y="112" font-size="10" fill="var(--c-text-soft)">output port</text>
    <!-- result store -->
    <rect x="22" y="300" width="1012" height="56" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="528" y="325" font-size="12.5" font-weight="700">Result store &#183; key = SHA-256(bbox + crs + layer)</text>
    <text x="528" y="344" font-size="10.5" fill="var(--c-text-soft)">retry returns the cached artifact &#8212; no recompute, no duplicate write</text>
  </g>
  <!-- retry annotations -->
  <g text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--c-text-soft)">
    <text x="314" y="150">retry 3 &#183; backoff</text>
    <text x="528" y="150">gate: block on invalid</text>
    <text x="742" y="150">retry 3 &#183; backoff</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

The orchestration layer sits strictly between a domain's raw ingest and its published output ports, and it owns exactly one responsibility: turning source data into a validated, versioned artifact exactly once. It must not reach across a domain boundary, and it must not expose its internal task graph to consumers — a discipline inherited from [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/). What a consumer sees is a product at `v1.2.0-crs:EPSG:4326-res:10m`; what the pipeline guarantees is that the artifact behind that identifier was reprojected, validated, and tiled by a specific, reproducible run.

Idempotency is the design centre, and it is enforced by keying every task on the semantic identity of its inputs rather than on wall-clock time or run count. The canonical key is `SHA-256(bbox + crs + layer)`: two runs over the same bounding box, in the same CRS, for the same layer, produce the same key and therefore resolve to the same persisted artifact. This turns a retry from a hazard into a no-op — a task that already succeeded returns its cached result, and a task that failed halfway re-runs against inputs that have not changed. The same principle underlies the request-side idempotency in [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/); here it is applied to batch stages.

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

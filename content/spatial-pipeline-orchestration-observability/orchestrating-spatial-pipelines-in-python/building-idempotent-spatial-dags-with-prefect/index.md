# Building Idempotent Spatial DAGs with Prefect

The failure this page prevents is concrete: a Prefect flow that reprojects and tiles a parcel layer is retried after an object-store timeout, and because its tasks are keyed on nothing more stable than run time, the retry re-runs the spatial join and writes a second, divergent tile set under the same product version. Building idempotent spatial DAGs with Prefect fixes this with `cache_key_fn` and result persistence keyed on `SHA-256(bbox + crs + layer)`, plus bounded retries with `retry_delay_seconds`, so a re-run is a cache hit rather than a duplicate write. It is the Prefect-specific implementation of the patterns in [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/), under [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/); the Airflow equivalent is [Automating CRS Reprojection in Airflow](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/automating-crs-reprojection-in-airflow/).

## Prerequisites

| Requirement | Version / Assumption | Notes |
| --- | --- | --- |
| Prefect | `>= 2.14` | `cache_key_fn`, `persist_result`, task retries |
| Python | `>= 3.10` | Type hints and `hashlib` used throughout |
| PostGIS | `>= 3.3` on PostgreSQL `>= 14` | Source geometries and spatial-join input |
| Result store | S3-compatible bucket or local block | `PREFECT_LOCAL_STORAGE_PATH` or an S3 block |
| CRS assumption | Source in any CRS; canonical output `EPSG:4326` | Web-mercator `EPSG:3857` only for tiling |
| Env vars | `DOMAIN_PGDSN`, `RESULT_BUCKET`, `PREFECT_API_URL` | Domain-scoped DSN; no cross-domain credential |
| Role | `cadastral-pipeline` (scoped) | Rotated credential; zero-trust to other stores |

*Figure — A decision path: compute the cache key, and on a hit return the persisted artifact, otherwise compute, persist, and return.*

<svg viewBox="0 0 720 380" role="img" aria-labelledby="pf-title pf-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:720px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="pf-title">Prefect idempotent task cache decision path</title>
  <desc id="pf-desc">A task run computes an idempotency key as the SHA-256 of the bounding box, CRS, and layer. The cache store is checked for that key. On a hit, the persisted artifact is returned with no recomputation. On a miss, the task computes the reprojection or tiling, persists the result under the key, and returns it. A failure during compute triggers a bounded retry with exponential backoff, which re-enters the same key check so a partially completed run converges rather than duplicating work.</desc>
  <defs>
    <marker id="pf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="720" height="380" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M150 60 L150 92" marker-end="url(#pf-arrow)"/>
    <path d="M250 130 L410 130" marker-end="url(#pf-arrow)"/>
    <path d="M150 168 L150 232" marker-end="url(#pf-arrow)"/>
    <path d="M250 264 L410 264" marker-end="url(#pf-arrow)"/>
  </g>
  <g fill="none" stroke="var(--c-amber)" stroke-width="1.6" stroke-dasharray="5 4">
    <path d="M330 296 C230 330, 150 320, 150 300" marker-end="url(#pf-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="40" y="20" width="220" height="40" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="150" y="45" font-size="12.5" font-weight="700" text-anchor="middle">key = SHA-256(bbox+crs+layer)</text>
    <polygon points="150,92 250,130 150,168 50,130" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.9"/>
    <text x="150" y="126" font-size="12" font-weight="700" text-anchor="middle">cache?</text>
    <text x="150" y="144" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">key present</text>
    <rect x="410" y="108" width="270" height="44" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.9"/>
    <text x="545" y="128" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">return persisted artifact</text>
    <text x="545" y="145" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">no recompute</text>
    <rect x="34" y="232" width="232" height="64" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="150" y="258" font-size="12" font-weight="700" text-anchor="middle">compute + persist</text>
    <text x="150" y="277" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">reproject / tile, write by key</text>
    <rect x="410" y="242" width="270" height="44" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.9"/>
    <text x="545" y="262" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">return new artifact</text>
    <text x="545" y="279" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">cached for next run</text>
  </g>
  <g text-anchor="middle" font-size="10" font-weight="600" fill="var(--c-text-soft)">
    <text x="330" y="120" text-anchor="middle">hit</text>
    <text x="115" y="205" text-anchor="middle">miss</text>
    <text x="245" y="332" fill="var(--c-amber-text)" text-anchor="middle">retry w/ backoff</text>
  </g>
</svg>

## Step-by-Step Implementation

Each step is verifiable before you proceed. The controlling idea is that the cache key is computed from the task's spatial inputs only, so retries and scheduled re-runs converge on one artifact.

### 1. Define the deterministic cache-key function

The key function reads the task arguments and hashes the bounding box, CRS, and layer. It must exclude anything non-deterministic — run id, timestamp, worker name — or caching silently breaks.

<svg viewBox="-11.7 -12 801.39 224.9" role="img" aria-labelledby="idem-key-t idem-key-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="idem-key-t">What goes into the cache key, and what each component protects against</title><desc id="idem-key-d">Four components are hashed into one cache key: the layer identifier, the bounding box, the CRS, and the pipeline version. Layer and bounding box distinguish genuinely different data, so two extents never collide. CRS prevents a reprojected artifact being served for a request in the source projection. Pipeline version is what makes a bug fix invalidate exactly the artifacts the new code would compute differently. Omitting any one of them produces a specific failure, shown on the rail: extent collisions, wrong-projection cache hits, and a fix that reaches nothing already computed.</desc><defs><marker id="idem-key-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="idem-key-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="801.39" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">layer</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">which product</text><rect x="162" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="220" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">bbox</text><text x="220" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">which extent</text><rect x="324" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="382" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">crs</text><text x="382" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">which projection</text><rect x="486" y="0" width="129.69" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="550.84" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">pipeline_version</text><text x="550.84" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">which code</text><rect x="661.69" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="719.69" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">SHA-256 key</text><text x="719.69" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">result store lookup</text><line x1="120" y1="33" x2="158" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#idem-key-a-muted)"/><text x="139" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">+</text><line x1="282" y1="33" x2="320" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#idem-key-a-muted)"/><text x="301" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">+</text><line x1="444" y1="33" x2="482" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#idem-key-a-muted)"/><text x="463" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">+</text><line x1="619.69" y1="33" x2="657.69" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#idem-key-a-muted)"/><text x="638.69" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">→</text><line x1="220" y1="66" x2="220" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="226" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → extents collide</text><line x1="382" y1="66" x2="382" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="388" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → wrong projection served</text><line x1="550.84" y1="66" x2="550.84" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="556.84" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → fixes reach nothing</text><line x1="220" y1="168" x2="621.69" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#idem-key-a-warn)"/><rect x="627.69" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="702.69" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Silent wrong answer</text><text x="702.69" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">cached, plausible, incorrect</text></svg>


```python
# cache.py
import hashlib
from prefect.context import TaskRunContext

def spatial_cache_key(context: TaskRunContext, arguments: dict) -> str:
    parts = f"{arguments['bbox']}|{arguments['crs']}|{arguments['layer']}"
    digest = hashlib.sha256(parts.encode()).hexdigest()
    return f"{arguments['layer']}-{digest}"
```

**Verify:** identical inputs must yield an identical key.

```bash
python -c "from cache import spatial_cache_key; \
c=None; a={'bbox':'-89.7,39.7,-89.6,39.8','crs':'EPSG:4326','layer':'parcels'}; \
print(spatial_cache_key(c,a)); print(spatial_cache_key(c,a))"
```

### 2. Bind the key and result persistence to the reproject task

`cache_key_fn` reuses a prior result for a matching key; `persist_result=True` writes the artifact to the result store so a fresh process can still hit the cache. `cache_expiration` bounds staleness.

```python
# tasks.py
from datetime import timedelta
from prefect import task
from cache import spatial_cache_key

@task(cache_key_fn=spatial_cache_key, cache_expiration=timedelta(days=7),
      retries=3, retry_delay_seconds=[10, 30, 90], persist_result=True)
def reproject(bbox: str, crs: str, layer: str) -> str:
    dst = f"s3://{__import__('os').environ['RESULT_BUCKET']}/reprojected/{layer}.parquet"
    run_ogr2ogr(src_layer=layer, dst=dst, t_srs="EPSG:4326")  # canonical CRS
    return dst
```

**Verify:** run the task twice; the second run reports a cached state.

```bash
prefect flow-run logs <run-id> | grep -i "Finished in state Cached"
```

### 3. Add the topology gate with zero retries

Validation must fail closed, so it takes `retries=0`: a retried validation could mask a genuine topology failure and publish invalid geometry.

```python
@task(cache_key_fn=spatial_cache_key, retries=0, persist_result=True)
def validate_topology(bbox: str, crs: str, layer: str, src: str) -> str:
    invalid = count_invalid(src)  # PostGIS ST_IsValid over the reprojected features
    if invalid:
        raise ValueError(f"{invalid} invalid geometries — blocking publication")
    return src
```

**Verify:** feed a known-invalid fixture and confirm the flow fails rather than publishing.

```bash
prefect flow-run logs <run-id> | grep -i "invalid geometries"
```

### 4. Compose the flow and persist tiles under the same key

The tile task inherits the same key strategy, so the tile write is idempotent: a retry after a partial write re-resolves to the cached tile set instead of appending a divergent one.

```python
from prefect import flow

@flow(name="prefect-spatial-idempotent")
def pipeline(bbox: str, crs: str, layer: str, version: str):
    r = reproject(bbox, crs, layer)
    v = validate_topology(bbox, crs, layer, r)
    t = tile(bbox, crs, layer, v)          # @task with the same cache_key_fn
    publish(layer, version=version, artifact=t)
```

**Verify:** re-run the deployment with identical parameters and confirm no new artifact object appears.

```bash
aws s3 ls s3://$RESULT_BUCKET/tiles/parcels/ --recursive | wc -l   # unchanged across runs
```

### 5. Deploy on a schedule and confirm replay idempotency

A scheduled deployment re-runs on cadence; with deterministic keys, unchanged inputs are cache hits and only new data recomputes.

<svg viewBox="-11.7 -11.7 660.04 143.28" role="img" aria-labelledby="idem-replay-t idem-replay-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="idem-replay-t">What a replay does at each stage when the inputs have not changed</title><desc id="idem-replay-d">A replayed flow run moves through four states. It resolves the cache key from unchanged inputs, finds a hit in the result store, skips the warp entirely, and returns the existing artifact. The topology gate is the exception: it re-runs on every replay rather than caching, because its rule version can change independently of the data, and a cached pass would let a tightened rule go unenforced. A miss at the first state, caused by changed inputs or a bumped pipeline version, sends the run down the full compute path instead.</desc><defs><marker id="idem-replay-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="idem-replay-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="idem-replay-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-11.7" width="660.04" height="143.28" fill="var(--c-bg)"/><rect x="0" y="0" width="104" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="52" y="25" font-size="12" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Resolve key</text><text x="52" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">from inputs</text><rect x="183.7" y="0" width="104" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="235.7" y="25" font-size="12" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Store hit</text><text x="235.7" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">artifact exists</text><rect x="353.14" y="0" width="104" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="405.14" y="25" font-size="12" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Gate re-runs</text><text x="405.14" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">never cached</text><rect x="525.18" y="0" width="111.46" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="580.91" y="25" font-size="12" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Return artifact</text><text x="580.91" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">no recompute</text><line x1="108" y1="28" x2="179.7" y2="28" stroke="var(--c-green)" stroke-width="1.8" fill="none" marker-end="url(#idem-replay-a-ok)"/><text x="143.85" y="19" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">same inputs</text><line x1="291.7" y1="28" x2="349.14" y2="28" stroke="var(--c-teal)" stroke-width="1.8" fill="none" marker-end="url(#idem-replay-a-brand)"/><text x="320.42" y="19" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">skip warp</text><line x1="461.14" y1="28" x2="521.18" y2="28" stroke="var(--c-green)" stroke-width="1.8" fill="none" marker-end="url(#idem-replay-a-ok)"/><text x="491.16" y="19" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">still valid</text><path d="M52 56 L52 106 L580.91 106 L580.91 61" fill="none" stroke="var(--c-amber)" stroke-width="1.5" marker-end="url(#idem-replay-a-warn)" stroke-linejoin="round"/><text x="316.45" y="119" font-size="9.2" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">miss — inputs or pipeline_version changed, full recompute path</text></svg>


```bash
prefect deploy pipeline.py:pipeline -n nightly --cron "0 2 * * *"
prefect deployment run prefect-spatial-idempotent/nightly
```

**Verify:** two consecutive scheduled runs over unchanged data must both resolve every task to `Cached`.

```bash
prefect flow-run logs <run-id> | grep -c "state Cached"   # equals the task count
```

## Configuration Reference

| Parameter | Required | Value | Effect |
| --- | --- | --- | --- |
| `cache_key_fn` | Yes | `spatial_cache_key` | Reuses results for matching `SHA-256(bbox+crs+layer)` |
| `persist_result` | Yes | `True` | Writes artifact to the result store for cross-process cache hits |
| `cache_expiration` | Yes | `timedelta(days=7)` | Upper bound on how long a cached result is reused |
| `retries` | Yes | `3` compute / `0` validation | Bounded retries; validation fails closed |
| `retry_delay_seconds` | Yes | `[10, 30, 90]` | Exponential backoff between attempts |
| `RESULT_BUCKET` | Yes | S3 bucket | Domain-scoped artifact store; rotated credential |
| `t_srs` | Yes | `EPSG:4326` | Canonical output CRS for every reprojected layer |

## Common Failure Modes & Fixes

**Every run recomputes; nothing is ever cached.**
Root cause: a non-deterministic value (run id, `datetime.now()`) leaked into `cache_key_fn`, so no two keys match. Fix: hash only `bbox`, `crs`, and `layer`, and assert key stability — `python -c "from cache import spatial_cache_key; ..."` must print the same digest twice.

**Cache hits across genuinely different data.**
Root cause: the key omits an input that actually changes the output, such as the source snapshot date, so distinct inputs collide. Fix: include the source version or content hash in the digest, then invalidate the stale key with `prefect` result-store cleanup.

**Retry duplicates a tile set.**
Root cause: the tile task wrote to a path not derived from the key, so the retry appended rather than overwrote. Fix: derive the output path from the layer and key, make the write atomic (`aws s3 sync` to a key-scoped prefix), and confirm object count is stable across runs.

**Validation passes but invalid geometry reaches consumers.**
Root cause: `validate_topology` was given `retries>0`, so a transient failure was retried and eventually masked. Fix: set `retries=0` on the gate and re-test against a known-invalid fixture.

**Cross-process runs miss the cache.**
Root cause: `persist_result` is `False`, so the result lived only in the first worker's memory. Fix: set `persist_result=True` and configure a shared result store block reachable by every worker.

## FAQ

### Why key the cache on bbox, CRS, and layer specifically?

Those three values uniquely identify the spatial work a task performs: which area, in which coordinate reference system, for which dataset. Time and run count do not change the output geometry, so including them only defeats caching. Hashing exactly `bbox + crs + layer` means a scheduled re-run over the same tile is a guaranteed cache hit, and only a changed bounding box, a new CRS target, or a different layer forces recomputation — which is precisely the idempotency contract the pipeline advertises.

### Does `persist_result=True` slow the flow down?

It adds one write to the result store per task, which is negligible against a reprojection or tiling stage that already reads and writes large geometries. The payoff is that a retry in a fresh process, or a scheduled re-run on a different worker, still finds the cached artifact instead of recomputing — so the persistence cost is recovered many times over across the pipeline's lifetime.

### How does this interact with the topology gate?

The gate is a task like any other and shares the cache key, but it carries `retries=0` so it fails closed. Because a cached result is only written on success, an invalid-geometry run raises before its result is persisted, and the invalid artifact never gets a valid cache key. The next run re-enters validation rather than serving a stale pass.

### What happens when the source data actually changes?

Include a source snapshot identifier or content hash in the arguments that feed `cache_key_fn`. When the source changes, the digest changes, the cache misses, and the task recomputes and persists a new artifact under the new key. The previous artifact stays addressable under its own key, which preserves the immutability that a pinned product version depends on.

### Can I share one result store across domains?

No. Each domain uses a scoped, rotated credential to its own store, per the zero-trust posture of the mesh. Sharing a result store would let one domain's pipeline read or overwrite another's artifacts, breaking both isolation and auditability. Configure a per-domain block and keep `RESULT_BUCKET` domain-specific.

### How do I invalidate the cache deliberately after fixing a bug in the transform?

Include the transform's version in the cache key. A key computed purely from data inputs — `bbox`, CRS, layer — is correct for detecting input changes and blind to code changes, so a bug fix in the reprojection logic leaves every previously cached artifact in place and the fix reaches nothing already computed. Adding a `pipeline_version` component to the key means bumping the version invalidates exactly the artifacts the new code would produce differently, and re-computation happens naturally on the next run. This is preferable to clearing the result store by hand, which is unauditable and takes out partitions the fix never touched.

## Related

- Up to the parent: [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/)
- [Automating CRS Reprojection in Airflow](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/automating-crs-reprojection-in-airflow/) — the same idempotency goal with deterministic output paths
- [Topology Validation with Dagster Asset Checks](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/) — declaring the topology gate as an asset check
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — the section overview and SLA baselines
- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — offloading heavy joins off the flow's critical path

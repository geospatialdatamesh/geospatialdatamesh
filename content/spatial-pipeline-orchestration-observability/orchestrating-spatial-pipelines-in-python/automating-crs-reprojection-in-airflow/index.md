# Automating CRS Reprojection in Airflow

When domains ingest data in whatever CRS their source vendor emits — a cadastral extract in `EPSG:32633`, a survey feed in a local grid, a partner drop in web mercator — the mesh cannot federate until every product lands in one canonical reference system. Automating CRS reprojection in Airflow builds a scheduled DAG that reprojects each incoming dataset to `EPSG:4326` with `ogr2ogr` and PostGIS `ST_Transform`, writes to a deterministic idempotent output path, and gates publication behind a data-quality check so a retried run never produces a second, divergent artifact. It is the Airflow implementation of the patterns in [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/), within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/); the Prefect counterpart is [Building Idempotent Spatial DAGs with Prefect](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/building-idempotent-spatial-dags-with-prefect/).

## Prerequisites

| Requirement | Version / Assumption | Notes |
| --- | --- | --- |
| Airflow | `>= 2.7` | TaskFlow `@task` and `BashOperator` |
| GDAL / `ogr2ogr` | `>= 3.6` | Reprojection and `ogrinfo` verification |
| PostGIS | `>= 3.3` on PostgreSQL `>= 14` | `ST_Transform` and `ST_IsValid` checks |
| CRS assumption | Source in any declared CRS; output `EPSG:4326` | `EPSG:3857` reserved for downstream tiling |
| Env vars | `AIRFLOW_CONN_DOMAIN_PG`, `REPROJECT_OUT`, `SRC_URI` | Domain-scoped Postgres conn; no cross-domain access |
| Role | `reprojection-writer` (scoped) | Rotated credential; zero-trust to other stores |
| Output convention | `{layer}/{src_crs}__4326/part.gpkg` | Deterministic path keyed on layer and source CRS |

*Figure — An Airflow DAG: detect source CRS, reproject to EPSG:4326 on a deterministic path, run a data-quality check, then publish only on pass.*

<svg viewBox="4 62 752 121" role="img" aria-labelledby="af-title af-desc" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="af-title">Airflow CRS reprojection DAG</title>
  <desc id="af-desc">Four tasks run in sequence. Detect CRS reads the source spatial reference. Reproject transforms the dataset to EPSG:4326 and writes to a deterministic output path derived from the layer and source CRS. A data-quality check validates feature count and geometry validity. On pass, publish writes the catalog entry; on failure, the DAG stops before publication so no invalid artifact is exposed.</desc>
  <defs>
    <marker id="af-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="4" y="62" width="752" height="121" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.8" marker-end="url(#af-arrow)" opacity="0.8">
    <line x1="168" y1="110" x2="212" y2="110"/>
    <line x1="380" y1="110" x2="424" y2="110"/>
    <line x1="592" y1="110" x2="636" y2="110"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="20" y="78" width="148" height="64" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="94" y="106" font-size="12" font-weight="700" text-anchor="middle">Detect CRS</text>
    <text x="94" y="125" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">ogrinfo -so</text>
    <rect x="212" y="78" width="168" height="64" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="296" y="106" font-size="12" font-weight="700" text-anchor="middle">Reproject</text>
    <text x="296" y="125" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">ogr2ogr &#8594; EPSG:4326</text>
    <rect x="424" y="78" width="168" height="64" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="508" y="106" font-size="12" font-weight="700" text-anchor="middle">Quality check</text>
    <text x="508" y="125" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">count + ST_IsValid</text>
    <rect x="636" y="78" width="104" height="64" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.9"/>
    <text x="688" y="106" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Publish</text>
    <text x="688" y="125" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">on pass</text>
  </g>
  <g text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--c-text-soft)">
    <text x="296" y="165" text-anchor="middle">deterministic output path</text>
    <text x="508" y="165" text-anchor="middle">fail &#8594; stop before publish</text>
  </g>
</svg>

## Step-by-Step Implementation

Each step is verifiable before you proceed. The invariant is that the output path is a pure function of the layer and source CRS, so a retried task overwrites the same object rather than creating a new one.

### 1. Detect the source CRS deterministically

Read the source reference with `ogrinfo` and pin it into an XCom, so downstream tasks derive the output path from a known value rather than guessing.

<svg viewBox="-11.7 -12 608.38 224.9" role="img" aria-labelledby="crs-detect-t crs-detect-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="crs-detect-t">How the source CRS is established, and what happens when it cannot be</title><desc id="crs-detect-d">CRS detection runs three ordered sources. The manifest declaration is authoritative if present. Failing that, the embedded SRID or projection sidecar is read from the file. Failing that, the run stops. Each of the first two can fail closed onto a rail leading to quarantine, and the third box is the quarantine terminal itself: the artifact is moved aside, the producing domain is alerted, and the previously published partition stays live. The one path the pipeline never takes is inferring a CRS from coordinate ranges, because a wrong guess produces perfectly valid geometry in the wrong place.</desc><defs><marker id="crs-detect-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="crs-detect-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="608.38" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="154.07" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="77.03" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Manifest declaration</text><text x="77.03" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">authoritative</text><rect x="205.86" y="0" width="162.15" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="286.93" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Embedded SRID / .prj</text><text x="286.93" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">read from the file</text><rect x="414.31" y="0" width="170.37" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="2"/><text x="499.5" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Reproject → EPSG:4326</text><text x="499.5" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">GDAL warp</text><line x1="158.07" y1="33" x2="201.86" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#crs-detect-a-muted)"/><text x="179.96" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">absent</text><line x1="372.01" y1="33" x2="410.31" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#crs-detect-a-muted)"/><text x="391.16" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">found</text><line x1="77.03" y1="66" x2="77.03" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="83.03" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no manifest</text><line x1="286.93" y1="66" x2="286.93" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="292.93" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no SRID</text><line x1="77.03" y1="168" x2="392.68" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#crs-detect-a-warn)"/><rect x="398.68" y="135" width="186" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="491.68" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Quarantine, alert producer</text><text x="491.68" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">never guess from coordinate ranges</text></svg>


```python
# dag.py
from airflow.decorators import dag, task
from datetime import datetime
import subprocess, re, os

@dag(schedule="0 3 * * *", start_date=datetime(2026, 1, 1), catchup=False)
def crs_reprojection():

    @task
    def detect_crs(src: str) -> str:
        out = subprocess.check_output(["ogrinfo", "-so", "-al", src], text=True)
        m = re.search(r"ID\[\"EPSG\",(\d+)\]", out)
        return f"EPSG:{m.group(1)}"  # e.g. EPSG:32633
```

**Verify:** confirm the detected CRS matches the source.

```bash
ogrinfo -so -al "$SRC_URI" | grep -Eo 'EPSG",[0-9]+' | head -1
```

### 2. Reproject to EPSG:4326 on a deterministic path

A `BashOperator`-style task calls `ogr2ogr` with `-t_srs EPSG:4326`. The output path is derived from the layer and source CRS, so re-running overwrites rather than appends. The `-overwrite` flag makes the write idempotent.

```python
    @task
    def reproject(src: str, src_crs: str, layer: str) -> str:
        out = f"{os.environ['REPROJECT_OUT']}/{layer}/{src_crs.replace(':','_')}__4326/part.gpkg"
        os.makedirs(os.path.dirname(out), exist_ok=True)
        subprocess.run([
            "ogr2ogr", "-overwrite",
            "-s_srs", src_crs, "-t_srs", "EPSG:4326",
            "-nln", layer, out, src,
        ], check=True)  # domain-scoped credential via GDAL config
        return out
```

**Verify:** confirm the output is genuinely in `EPSG:4326`.

```bash
ogrinfo -so -al "$REPROJECT_OUT/parcels/EPSG_32633__4326/part.gpkg" | grep -i '4326'
```

### 3. Run the data-quality check in PostGIS

Load the reprojected features and assert feature count and geometry validity with `ST_IsValid`. This is the gate: it must raise on any invalid geometry so the DAG stops before publication.

```python
    @task
    def quality_check(path: str, layer: str) -> str:
        subprocess.run([
            "ogr2ogr", "-f", "PostgreSQL",
            os.environ["AIRFLOW_CONN_DOMAIN_PG"], path, "-nln", f"stg_{layer}",
        ], check=True)
        sql = f"SELECT count(*) FILTER (WHERE NOT ST_IsValid(geom)) FROM stg_{layer};"
        invalid = int(run_psql_scalar(sql))
        if invalid:
            raise ValueError(f"quality gate: {invalid} invalid geometries in {layer}")
        return path
```

**Verify:** count invalid geometries directly.

```bash
psql "$AIRFLOW_CONN_DOMAIN_PG" -tAc \
  "SELECT count(*) FILTER (WHERE NOT ST_IsValid(geom)) FROM stg_parcels;"
```

### 4. Publish only on a passing check and wire the dependency

Publication runs strictly after the quality gate, so a failed check leaves the previous product version untouched.

```python
    @task
    def publish(path: str, layer: str, version: str):
        write_catalog_entry(layer, version=version, artifact=path, crs="EPSG:4326")

    src = os.environ["SRC_URI"]
    crs = detect_crs(src)
    reproj = reproject(src, crs, "parcels")
    checked = quality_check(reproj, "parcels")
    publish(checked, "parcels", "v1.2.0-crs:EPSG:4326-res:10m")

crs_reprojection()
```

**Verify:** trigger the DAG and confirm task ordering and success.

```bash
airflow dags test crs_reprojection 2026-07-14
```

### 5. Confirm idempotency across a re-run

Re-running over unchanged input must produce a byte-stable output path and no duplicate objects.

<svg viewBox="-8 -11 707.11 196" role="img" aria-labelledby="crs-recompute-t crs-recompute-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="crs-recompute-t">What a tiling-scheme change costs when the stages share a cache key versus when they do not</title><desc id="crs-recompute-d">Two scenarios measured in minutes for one partition. With staged cache keys, a change to the tile matrix set re-runs only the tiling and publish stages: four minutes and one minute. With a single shared key across the pipeline, the same change invalidates everything and re-runs the source scan, the GDAL warp and the topology validation as well, adding 22, 41 and 14 minutes for work whose inputs did not change. The 77-minute difference per partition is why the cache key is staged rather than global.</desc><rect x="-8" y="-11" width="707.11" height="196" fill="var(--c-bg)"/><text x="146.73" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">tile (re-run — needed)</text><rect x="158.73" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="158.73" y="0" width="32" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="568.73" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">4 min</text><text x="146.73" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">publish (re-run — needed)</text><rect x="158.73" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="158.73" y="38" width="8" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="568.73" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">1 min</text><text x="146.73" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">warp (shared key only)</text><rect x="158.73" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="158.73" y="76" width="328" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="568.73" y="90.5" font-size="10" fill="var(--c-danger)" font-weight="700">41 min</text><text x="615.12" y="90.5" font-size="9" fill="var(--c-text-soft)">inputs unchanged</text><text x="146.73" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">source scan (shared key only)</text><rect x="158.73" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="158.73" y="114" width="176" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="568.73" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">22 min</text><text x="615.12" y="128.5" font-size="9" fill="var(--c-text-soft)">inputs unchanged</text><text x="146.73" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">validate (shared key only)</text><rect x="158.73" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="158.73" y="152" width="112" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="568.73" y="166.5" font-size="10" fill="var(--c-danger)" font-weight="700">14 min</text><text x="615.12" y="166.5" font-size="9" fill="var(--c-text-soft)">inputs unchanged</text></svg>


```bash
airflow tasks test crs_reprojection reproject 2026-07-14
ls "$REPROJECT_OUT/parcels/EPSG_32633__4326/" | wc -l   # stays 1 across runs
```

## Configuration Reference

| Parameter | Required | Value | Effect |
| --- | --- | --- | --- |
| `-t_srs` | Yes | `EPSG:4326` | Canonical target CRS for every dataset |
| `-s_srs` | Yes | detected source CRS | Explicit source avoids GDAL misdetection |
| `-overwrite` | Yes | set | Makes the reproject write idempotent |
| Output path | Yes | `{layer}/{src_crs}__4326/part.gpkg` | Deterministic, keyed on layer and source CRS |
| `schedule` | Yes | `0 3 * * *` | Nightly cadence; `catchup=False` |
| Quality gate | Yes | `ST_IsValid` count `= 0` | Blocks publish on invalid geometry |
| `AIRFLOW_CONN_DOMAIN_PG` | Yes | scoped DSN | Domain-only Postgres; zero-trust |

## Common Failure Modes & Fixes

**`ogr2ogr` reprojects but coordinates look wrong.**
Root cause: the source CRS was misdetected or omitted, so GDAL assumed the wrong `-s_srs`. Fix: pass the detected `-s_srs` explicitly from step 1 and re-verify with `ogrinfo -so -al ... | grep 4326` plus a spot-check of a known coordinate.

**A retry creates a second output file.**
Root cause: the output path included a timestamp or run id, so each attempt wrote a new object. Fix: derive the path only from `layer` and `src_crs`, add `-overwrite`, and confirm the directory holds exactly one file across runs.

**Quality check passes but downstream sees invalid polygons.**
Root cause: the gate queried the wrong staging table or ran before the load completed. Fix: make `quality_check` depend on the load, target `stg_{layer}`, and assert the invalid count is zero with `psql`.

**Axis order flips (lat/lon swapped).**
Root cause: a datum or authority-compliant axis-order difference between source and `EPSG:4326`. Fix: add `-t_srs EPSG:4326` with GDAL `OGR_CT_FORCE_TRADITIONAL_GIS_ORDER=YES` when the source uses authority order, then re-verify a sample coordinate.

**DAG reprojects the whole history every night.**
Root cause: no change detection, so unchanged sources are reprocessed. Fix: gate the reproject on a source content hash or modification time, skipping the task when the input is unchanged.

## FAQ

### Why standardize on EPSG:4326 rather than keeping native CRS?

A federated mesh joins products across domains, and a spatial join across mixed CRS silently corrupts results. Reprojecting every ingest to `EPSG:4326` gives one canonical interchange CRS so any two products are directly comparable, while web-mercator `EPSG:3857` stays reserved for the tiling stage. Native survey CRS such as `EPSG:32633` remain valid inside a single survey-grade domain, but the published, cross-domain artifact is always `EPSG:4326`.

### How does the deterministic output path guarantee idempotency?

Because the path is a pure function of the layer and source CRS — `{layer}/{src_crs}__4326/part.gpkg` — every run for the same input writes to the same object, and `-overwrite` replaces it in place. A retried task therefore cannot create a divergent second artifact; it reproduces the same file. This is the Airflow analogue of Prefect's `cache_key_fn`, anchoring idempotency on the path rather than a cache store.

### Should reprojection run in `ogr2ogr` or PostGIS `ST_Transform`?

Use `ogr2ogr` for file-to-file batch reprojection at ingest — it is fast, streams large datasets, and needs no database round-trip. Use PostGIS `ST_Transform` when the data already lives in Postgres and you are reprojecting inside a query, or when the quality check must run in SQL anyway. This DAG uses `ogr2ogr` for the bulk transform and PostGIS only for the `ST_IsValid` gate.

### What makes the quality check a hard gate rather than a warning?

The `quality_check` task raises on any invalid geometry, and Airflow marks it failed, which stops the DAG before `publish` runs. Because publication is the only task that writes the catalog entry, a failed gate leaves the prior product version in place and never exposes the invalid artifact. Keeping publish strictly downstream of the gate is what turns validation into an enforced boundary.

### Can I reproject to a projected CRS for a specific domain?

Yes — a survey-grade domain can keep an internal artifact in `EPSG:32633` for precision-sensitive work. But the cross-domain published product must still be offered in `EPSG:4326`, so add a second reproject branch that emits the canonical version alongside the projected one, each on its own deterministic path.

### How should the DAG handle a source whose CRS is genuinely unknown?

Fail the run and quarantine the file; do not guess. A dataset with no `.prj` sidecar, no embedded SRID, and no declaration in its manifest cannot be reprojected correctly, and the failure mode of guessing is silent metre-to-degree scale error that survives every downstream check because the resulting geometry is perfectly valid — just in the wrong place. The task should move the artifact to a quarantine prefix, emit a producer-facing alert naming the file, and leave the previously published partition untouched. A human with knowledge of the source resolves it by declaring the CRS explicitly, after which the ordinary pipeline re-runs the partition. Treating an undeclared CRS as an ingestion defect rather than a processing problem keeps the responsibility with the party that can actually answer it.

### Does the reprojection need to run again when only the tiling scheme changes?

No, and this is exactly what partitioning the pipeline by product stage buys. The reprojected `EPSG:4326` artifact is an intermediate asset with its own identity, keyed on source and CRS; a change to the tile matrix set or zoom range invalidates only the tiling stage downstream of it. With result persistence in place, re-running the DAG after a tiling change reads the existing reprojected asset from the result store and re-tiles from there, which typically turns an hours-long recompute into minutes. If your DAG re-warps on a tiling change, the two stages are sharing a cache key that should have been split.

## Related

- Up to the parent: [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/)
- [Building Idempotent Spatial DAGs with Prefect](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/building-idempotent-spatial-dags-with-prefect/) — the same idempotency goal via `cache_key_fn`
- [Topology Validation with Dagster Asset Checks](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/) — declaring the validity gate as an asset check
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — the section overview and SLA baselines
- [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) — why EPSG:4326 is the canonical interchange CRS

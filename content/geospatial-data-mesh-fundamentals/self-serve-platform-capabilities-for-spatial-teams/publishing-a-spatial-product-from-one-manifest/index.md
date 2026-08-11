# Publishing a Spatial Product from One Manifest

The measure of a self-serve platform is how much a domain has to know to publish. This guide walks the whole path from a single declaration to a discoverable, routable, monitored product — reprojection, quality gate, tiling, catalog registration and port publication — showing what each step consumes from the manifest and what it refuses to infer. It is the runtime path through [Self-Serve Platform Capabilities for Spatial Teams](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), running on the infrastructure from [Provisioning Spatial Infrastructure with Terraform](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/provisioning-spatial-infrastructure-with-terraform/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | Platform CLI, `python3` ≥ 3.11, `psql` ≥ 14, `ogr2ogr` (GDAL ≥ 3.6) | All invoked by the platform, not by hand |
| Provisioning | `terraform apply` already reconciled | Publishing does not provision |
| Manifest | `product.yaml` with `source.crs` and `source.transformation` declared | Both fail closed if absent |
| CRS convention | Storage `EPSG:4326`; tiles `EPSG:3857` via `WebMercatorQuad` | Declared, never inferred |
| Access roles | `domain-owner` | No platform-team involvement in a publish |
| Environment | `PARTITION`, `SOURCE_URI` | The partition is the unit of work |

## Step-by-Step Implementation

### 1. Resolve the partition and fail closed on an undeclared CRS

The partition — an extent plus an observation window — is what makes a publish re-runnable. The CRS is what makes it correct.

```python
# publish.py (step 1) — resolve the unit of work and refuse to guess a CRS.
import hashlib
import sys
import yaml


def partition_key(manifest: dict, partition: str) -> str:
    """Deterministic identity for this unit of work. Re-publishing the same
    partition overwrites exactly it and nothing else."""
    spec = manifest["spec"]
    parts = [
        manifest["metadata"]["domain"], manifest["metadata"]["name"],
        partition, spec["storage"]["crs"], spec["source"]["transformation"],
    ]
    return hashlib.sha256("|".join(parts).encode()).hexdigest()[:20]


def resolve_source_crs(manifest: dict) -> str:
    """The declared CRS is authoritative. There is no inference path: a source
    with no declared CRS is quarantined, because guessing produces perfectly
    valid geometry in the wrong place and nothing downstream will notice."""
    crs = manifest["spec"]["source"].get("crs")
    if not crs or crs == "REPLACE_ME":
        raise SystemExit("source.crs is not declared — quarantining, not guessing")
    return crs
```

<svg viewBox="-11.7 -12 837.15 224.9" role="img" aria-labelledby="pub-path-t pub-path-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="pub-path-t">The publish path, with the catalog write deliberately last</title><desc id="pub-path-d">A publish resolves the partition key from the data identity, refuses to proceed on an undeclared source CRS, reprojects with the pinned transformation, runs the blocking quality gate, builds every declared port, and writes the catalog entry atomically last. Two rails record the fail-closed points: an undeclared CRS quarantines rather than guessing, and a failed quality gate leaves the previously published version live. Writing the catalog last means it only ever advertises artifacts that exist and passed their gates.</desc><defs><marker id="pub-path-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="pub-path-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="837.15" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Partition key</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">from data identity</text><rect x="176.66" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="234.66" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Reproject</text><text x="234.66" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">pinned pipeline</text><rect x="365.57" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="423.57" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Quality gate</text><text x="423.57" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">blocking</text><rect x="535.45" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="593.45" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Build ports</text><text x="593.45" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">as declared</text><rect x="697.45" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="755.45" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Catalog write</text><text x="755.45" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">atomic, last</text><line x1="120" y1="33" x2="172.66" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#pub-path-a-muted)"/><text x="146.33" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">resolved</text><line x1="296.66" y1="33" x2="361.57" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#pub-path-a-muted)"/><text x="329.11" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">reprojected</text><line x1="485.57" y1="33" x2="531.45" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#pub-path-a-muted)"/><text x="508.51" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">passed</text><line x1="655.45" y1="33" x2="693.45" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#pub-path-a-muted)"/><text x="674.45" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">built</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">crs undeclared</text><line x1="423.57" y1="66" x2="423.57" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="429.57" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">gate blocked</text><line x1="58" y1="168" x2="612.18" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#pub-path-a-warn)"/><rect x="618.18" y="135" width="195.28" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="715.81" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Previous version stays live</text><text x="715.81" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">no partial publish exists</text></svg>


**Verify** the key is stable and the CRS gate bites:

```bash
python3 -c "
import yaml, publish
m = yaml.safe_load(open('product.yaml'))
print(publish.partition_key(m, '2026-08'), publish.resolve_source_crs(m))"
```

### 2. Reproject with the pinned transformation

The transformation comes from the manifest, not from PROJ's best-available selection, so the same partition reprojects identically on every worker.

```bash
# Reproject to the canonical storage CRS using the declared pipeline.
# -s_srs and -t_srs alone let PROJ choose; --ct pins the transformation explicitly.
ogr2ogr \
  -f PostgreSQL "PG:${PG_DSN}" "${SOURCE_URI}" \
  -nln "${PRODUCT}_staging" \
  -s_srs "EPSG:32633" -t_srs "EPSG:4326" \
  -ct "+proj=pipeline +step +inv +proj=utm +zone=33 +ellps=GRS80 \
       +step +proj=hgridshift +grids=national-grid-2024.gsb \
       +step +proj=unitconvert +xy_in=rad +xy_out=deg" \
  -lco GEOMETRY_NAME=geom -lco SPATIAL_INDEX=GIST \
  -nlt PROMOTE_TO_MULTI --config OGR_ENABLE_PARTIAL_REPROJECTION NO
```

**Verify** a known control point lands where the declared transformation says it should — the only check that catches a wrong-but-valid reprojection:

```bash
psql -c "SELECT ST_AsText(ST_SnapToGrid(geom, 0.000001))
         FROM ${PRODUCT}_staging WHERE ref_code = 'CTRL-0001';"
# Compare against the control set's published EPSG:4326 position, not against intuition.
```

### 3. Run the blocking quality gate

The gate is the platform's, unmodified. A domain that needs a different gate declares different thresholds, never a different gate.

```bash
psql --csv -f pipeline/quality.sql \
     -v layer="${PRODUCT}" -v partition="${PARTITION}" \
     -v declared_srid=4326 -v max_precision=6 > /tmp/quality.csv

python3 - /tmp/quality.csv <<'PY'
import csv, sys
row = next(csv.DictReader(open(sys.argv[1], newline="")))
if row["publishable"] != "t":
    # Fail closed: the previously published version of this partition stays live.
    print(f"BLOCKED: validity={row['geometry_validity_rate']} crs={row['crs_conformance']}",
          file=sys.stderr)
    raise SystemExit(1)
print("quality gate passed")
PY
```

**Verify** the gate blocks a deliberately defective partition, so you know it is live rather than merely present:

```bash
PARTITION=fixture-invalid make publish 2>&1 | grep -q BLOCKED \
  && echo "the gate is enforcing, not decorative"
```

### 4. Build the ports declared in the manifest

Each declared port becomes a build step. A port not declared is not built, and a port declared but not buildable fails the publish rather than silently producing nothing.

```python
# publish.py (step 4) — one builder per declared port type.
BUILDERS = {}


def port(kind):
    def register(fn):
        BUILDERS[kind] = fn
        return fn
    return register


@port("tiles")
def build_tiles(spec, ctx):
    """MVT pyramid over the declared matrix set and zoom range."""
    z = spec["zoom"]
    ctx.run([
        "tippecanoe", "-o", f"{ctx.artifact_dir}/tiles.mbtiles",
        "-Z", str(z["min"]), "-z", str(z["max"]),
        "--projection", "EPSG:3857",           # WebMercatorQuad
        "--no-tile-compression", ctx.geojson_path,
    ])


@port("snapshot")
def build_snapshot(spec, ctx):
    """Columnar snapshot for analytical consumers, in the storage CRS."""
    ctx.run([
        "ogr2ogr", "-f", "Parquet", f"{ctx.artifact_dir}/snapshot.parquet",
        f"PG:{ctx.pg_dsn}", "-sql",
        f"SELECT * FROM {ctx.product} WHERE partition_key = '{ctx.partition}'",
    ])


def build_ports(manifest, ctx):
    for spec in manifest["spec"]["ports"]:
        builder = BUILDERS.get(spec["type"])
        if builder is None:
            raise SystemExit(f"declared port '{spec['type']}' has no builder")
        builder(spec, ctx)
```

**Verify** every declared port produced an artifact:

```bash
python3 - <<'PY'
import os, yaml
m = yaml.safe_load(open("product.yaml"))
expected = {"tiles": "tiles.mbtiles", "snapshot": "snapshot.parquet"}
missing = [p["type"] for p in m["spec"]["ports"]
           if not os.path.exists(f"artifacts/{expected[p['type']]}")]
print("missing ports:", missing or "none")
PY
```

### 5. Register atomically — the catalog write is last

Publication is the last step and it is atomic, so a consumer never sees a partially published product.

```bash
# The catalog entry is a byproduct of a validated run. Registering before the
# artifacts exist is what produces a catalog advertising data nobody can fetch.
mesh-platform publish \
  --manifest product.yaml \
  --partition "${PARTITION}" \
  --artifacts artifacts/ \
  --quality /tmp/quality.csv \
  --atomic

# Confirm discoverability, routing and SLO registration in one call.
mesh-platform verify --manifest product.yaml --check catalog,routing,slo
```

<svg viewBox="-1.7 -11.7 564.17 292.9" role="img" aria-labelledby="pub-retry-t pub-retry-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="pub-retry-t">Why the partition key makes a retried publish safe</title><desc id="pub-retry-d">A publish is submitted and its partition key is derived from the data identity — domain, product, partition, CRS and transformation — never from when it ran. The first attempt completes the artifact and writes the catalog entry. A retry after a lost response resolves to the same key, finds the partition already materialized, and completes without producing a second entry. The final exchange records the alternative: a key containing a timestamp makes every retry a new partition, and the catalog fills with duplicates differing only in when they ran.</desc><defs><marker id="pub-retry-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="pub-retry-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="pub-retry-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker><marker id="pub-retry-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="564.17" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="166.92" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="93.46" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Pipeline</text><line x1="93.46" y1="44" x2="93.46" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="196.92" y="0" width="166.92" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="280.38" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Publish</text><line x1="280.38" y1="44" x2="280.38" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="383.84" y="0" width="166.92" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="467.31" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Catalog</text><line x1="467.31" y1="44" x2="467.31" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="97.46" y1="62" x2="276.38" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#pub-retry-a-brand)"/><text x="186.92" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">publish partition 2026-08</text><line x1="284.38" y1="102" x2="463.31" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#pub-retry-a-ok)"/><text x="373.84" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">entry written atomically</text><line x1="97.46" y1="142" x2="276.38" y2="142" stroke="var(--c-amber)" stroke-width="1.7" fill="none" marker-end="url(#pub-retry-a-warn)"/><text x="186.92" y="134" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">RETRY, response lost</text><line x1="284.38" y1="182" x2="463.31" y2="182" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#pub-retry-a-ok)"/><text x="373.84" y="174" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">same key → same entry</text><line x1="284.38" y1="222" x2="463.31" y2="222" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#pub-retry-a-bad)"/><text x="373.84" y="214" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">timestamped key → duplicate entry</text></svg>


## Configuration Reference

| Manifest field | Consumed by | Effect | If absent |
| --- | --- | --- | --- |
| `source.crs` | Reprojection | The authoritative source CRS | Quarantine; never inferred |
| `source.transformation` | Reprojection | Pins the datum pipeline | Quarantine; PROJ would choose |
| `storage.crs` | Reprojection, gate | The canonical artifact CRS | Defaults to `EPSG:4326` |
| `quality.blocking` | Gate | Which indicators stop a publish | Platform default applies |
| `quality.precision_bound` | Gate | Max coordinate decimals | Defaults to `6` |
| `ports[].type` | Port builders | Which artifacts are built | No port is built |
| `ports[].matrixSet` | Tile builder | The pyramid grid | Defaults to `WebMercatorQuad` |
| `slo.*` | Registration | Alert thresholds wired at publish | No SLO is enforced |
| `access.principals` | Policy | Who may call the ports | Default deny |


<svg viewBox="-11 -11.7 482.1 307.7" role="img" aria-labelledby="pub-consumes-t pub-consumes-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="pub-consumes-t">Which manifest field each step consumes, and what it refuses to infer</title><desc id="pub-consumes-d">Six manifest fields against the step that consumes them and the behaviour when the field is absent. Source CRS and transformation both quarantine rather than defaulting, because inference produces valid geometry in the wrong place. Storage CRS, precision bound and matrix set all fall back to platform defaults, because a wrong default there is visible rather than silent. Port types default to nothing, so an undeclared port is simply not built rather than guessed at.</desc><rect x="-11" y="-11.7" width="482.1" height="307.7" fill="var(--c-bg)"/><rect x="146.25" y="0" width="156.57" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="224.54" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Consumed by</text><rect x="302.82" y="0" width="156.57" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="381.11" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">If absent</text><text x="134.25" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">source.crs</text><line x1="0" y1="85" x2="459.4" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="224.54" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">reprojection</text><rect x="346.31" y="55" width="69.59" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="381.11" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">quarantine</text><text x="134.25" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">source.transformation</text><line x1="0" y1="125" x2="459.4" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="224.54" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">reprojection</text><rect x="346.31" y="95" width="69.59" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="381.11" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">quarantine</text><text x="134.25" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">storage.crs</text><line x1="0" y1="165" x2="459.4" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="224.54" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">reprojection, gate</text><text x="381.11" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">defaults to EPSG:4326</text><text x="134.25" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">quality.precision_bound</text><line x1="0" y1="205" x2="459.4" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="224.54" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">gate</text><text x="381.11" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">defaults to 6</text><text x="134.25" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">ports[].type</text><line x1="0" y1="245" x2="459.4" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="224.54" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">port builders</text><text x="381.11" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">nothing is built</text><text x="134.25" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">ports[].matrixSet</text><line x1="0" y1="285" x2="459.4" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="224.54" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">tile builder</text><text x="381.11" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">defaults to WebMercatorQuad</text></svg>

## Common Failure Modes & Fixes

**The publish succeeds and the product is not discoverable.**
Root cause: the catalog write happened but routing registration did not, so the product exists and has no route. Fix: `mesh-platform verify --check routing` after every publish; a port with no route is healthy and unreachable.

**Coordinates are subtly wrong and every check passes.**
Root cause: `-s_srs`/`-t_srs` without `-ct`, so PROJ selected a transformation from whatever grids the worker holds. Fix: pin the pipeline as above and verify against a control point rather than by inspection.

**Re-publishing a partition creates a second entry.**
Root cause: the partition key includes a timestamp or a run identifier, so every run is a new partition. Fix: derive the key from the data's identity — domain, product, partition, CRS, transformation — and nothing about when it ran.

**Tiles build but render empty above a zoom level.**
Root cause: the declared zoom range exceeds what the source resolution supports, so upper zooms contain no additional detail and tippecanoe drops features. Fix: set `zoom.max` from the product's declared resolution rather than from optimism.

**The gate passes on a partition that is missing most of its data.**
Root cause: validity indicators are ratios, and a partition with three valid features is 100% valid. Fix: add an absolute feature-count floor per partition, compared against the trailing median, as a blocking check alongside the ratios.

## FAQ

### Why is the catalog write last rather than first?

Because a catalog entry is a claim that a consumer can fetch something, and a claim made before the artifact exists is false for as long as the publish takes — which is fine when the publish succeeds and is a live incident when it fails. Writing last means the catalog only ever advertises artifacts that exist and passed their gates, and a failed publish leaves the previous version advertised and serving. The cost is that the catalog lags the artifact by seconds; the benefit is that it is never wrong.

### What makes the publish safe to retry?

The partition key. Because it is derived from the data's identity rather than the run's, a retried publish resolves to the same key, overwrites the same partition, and produces the same catalog entry — so retrying after a network failure is a no-op if the first attempt completed and a completion if it did not. This is why the key must not contain a timestamp: a key that changes per run turns every retry into a new partition and the catalog fills with duplicates that differ only in when they ran.

### Can a domain skip the platform's quality gate?

They can substitute their own, and they cannot skip having one. The distinction matters: a domain with an unusual product — a point cloud, a raster time series — may genuinely need checks the standard gate does not express, and forcing the standard gate on them produces a check that passes vacuously. What is not negotiable is publishing the same indicator names, so a consumer comparing two products from different domains is comparing the same measurements. The platform enforces the interface, not the implementation.

### How does this interact with a product's version?

The manifest carries the contract version; the publish produces a materialization of it. A publish does not bump the version — a contract change does, through the versioning path, with its own diff and consumer tests. What a publish does bump is the materialization stamp recorded on the artifact, which is what lets a consumer tell two publishes of the same version apart and what freshness monitoring measures against the declared cadence.

## Related

- [Self-Serve Platform Capabilities for Spatial Teams](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/) — the parent topic and the capability set
- [Building a Golden Path Template for New Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/building-a-golden-path-template-for-new-domains/) — the template whose `make publish` runs this
- [Spatial Data Quality and Validation Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-data-quality-and-validation-standards/) — the gate this path enforces

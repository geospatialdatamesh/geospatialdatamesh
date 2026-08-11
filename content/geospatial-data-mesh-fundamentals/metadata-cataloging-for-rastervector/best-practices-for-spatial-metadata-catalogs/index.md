# Best practices for spatial metadata catalogs

In a domain-driven geospatial data mesh, catalog ingestion failures rarely originate from storage capacity or network latency — they stem from unvalidated spatial metadata propagation. A single misaligned coordinate reference system (CRS) or inverted bounding box in a raster or vector asset cascades into cross-domain spatial join failures, directly violating product discoverability SLAs. This page is a focused operational procedure for making catalog registration deterministic: contract enforcement at the ingestion gate, idempotent normalization to `EPSG:4326`, structured diagnostic logging, and zero-downtime rollback. It sits under the [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) reference within the broader [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) reference set, and it assumes the ownership and SLO model established in [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/). Get the validation gate and idempotency semantics right and a non-conforming asset is rejected before it can pollute the discovery layer.

<svg viewBox="0 0 940 440" role="img" aria-labelledby="ing-title ing-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:940px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="ing-title">The catalog ingestion gate sequence with reject branches and rollback path</title>
  <desc id="ing-desc">A raw raster or vector asset enters a left-to-right pipeline of four ordered gates: CRS normalization to EPSG:4326, WKT envelope computation with min/max coordinate ordering, JSON-Schema field validation, and an idempotent atomic commit into the federated catalog. Each of the first three gates has a reject branch — labelled crs_drift, degenerate_extent, and schema_miss — that drops the non-conforming asset into a quarantine queue, which notifies the domain steward. A separate 7-day immutable snapshot store feeds a dashed rollback path that restores the catalog inside a single PostgreSQL transaction.</desc>
  <defs>
    <marker id="ing-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
    <marker id="ing-arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/>
    </marker>
    <marker id="ing-arrow-teal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="940" height="440" fill="var(--c-bg)"/>
  <!-- pipeline spine arrows -->
  <g fill="none" stroke="currentColor" stroke-width="1.7">
    <line x1="126" y1="95" x2="154" y2="95" marker-end="url(#ing-arrow)"/>
    <line x1="284" y1="95" x2="312" y2="95" marker-end="url(#ing-arrow)"/>
    <line x1="442" y1="95" x2="470" y2="95" marker-end="url(#ing-arrow)"/>
    <line x1="600" y1="95" x2="628" y2="95" marker-end="url(#ing-arrow)"/>
    <line x1="758" y1="95" x2="786" y2="95" marker-end="url(#ing-arrow)"/>
  </g>
  <!-- raw asset entry -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="16" y="62" width="110" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.6" stroke-dasharray="6 4"/>
    <text x="71" y="90" font-size="12.5" font-weight="700" text-anchor="middle">Raw asset</text>
    <text x="71" y="108" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">raster · vector</text>
  </g>
  <!-- Gate 1 -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="156" y="58" width="128" height="74" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="220" y="84" font-size="12" font-weight="700" text-anchor="middle">1 · CRS normalize</text>
    <text x="220" y="101" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">→ EPSG:4326</text>
    <text x="220" y="116" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">allowlist check</text>
  </g>
  <!-- Gate 2 -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="314" y="58" width="128" height="74" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="378" y="84" font-size="12" font-weight="700" text-anchor="middle">2 · WKT envelope</text>
    <text x="378" y="101" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">min/max ordering</text>
    <text x="378" y="116" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">non-degenerate</text>
  </g>
  <!-- Gate 3 -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="472" y="58" width="128" height="74" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="536" y="84" font-size="12" font-weight="700" text-anchor="middle">3 · JSON-Schema</text>
    <text x="536" y="101" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">required fields</text>
    <text x="536" y="116" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">v2 contract</text>
  </g>
  <!-- Gate 4 -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="628" y="58" width="130" height="74" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2.2"/>
    <text x="693" y="84" font-size="12" font-weight="700" text-anchor="middle">4 · Atomic commit</text>
    <text x="693" y="101" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">idempotent mv</text>
    <text x="693" y="116" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">no partial state</text>
  </g>
  <!-- Federated catalog (cylinder) -->
  <g text-anchor="middle" fill="currentColor">
    <path d="M788 64 V126 A68 11 0 0 0 924 126 V64" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="2"/>
    <ellipse cx="856" cy="64" rx="68" ry="11" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="856" y="96" font-size="11.5" font-weight="700" text-anchor="middle">Federated catalog</text>
    <text x="856" y="112" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">discovery layer</text>
  </g>
  <!-- reject branches -->
  <g fill="none" stroke="var(--c-amber)" stroke-width="1.6" stroke-dasharray="5 4">
    <path d="M220 132 V366" marker-end="url(#ing-arrow-amber)"/>
    <path d="M378 132 V366" marker-end="url(#ing-arrow-amber)"/>
    <path d="M536 132 V366" marker-end="url(#ing-arrow-amber)"/>
  </g>
  <g text-anchor="start" fill="var(--c-amber-text)" font-size="9.5" font-weight="600">
    <text x="226" y="232" text-anchor="start">crs_drift</text>
    <text x="384" y="232" text-anchor="start">degenerate_extent</text>
    <text x="542" y="232" text-anchor="start">schema_miss</text>
  </g>
  <!-- quarantine queue -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="140" y="370" width="476" height="54" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="378" y="393" font-size="12" font-weight="700" text-anchor="middle">Quarantine queue</text>
    <text x="378" y="411" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">P3 reject event → domain steward webhook (producer run still succeeds)</text>
  </g>
  <!-- 7-day snapshot store (cylinder) -->
  <g text-anchor="middle" fill="currentColor">
    <path d="M796 322 V388 A60 11 0 0 0 916 388 V322" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <ellipse cx="856" cy="322" rx="60" ry="11" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="856" y="352" font-size="11" font-weight="700" text-anchor="middle">7-day snapshot</text>
    <text x="856" y="368" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">immutable s3://</text>
  </g>
  <!-- rollback path -->
  <path d="M856 311 V134" fill="none" stroke="var(--c-teal)" stroke-width="1.7" stroke-dasharray="6 4" marker-end="url(#ing-arrow-teal)"/>
  <g text-anchor="end" fill="var(--c-teal)" font-size="9.5" font-weight="600">
    <text x="846" y="210" text-anchor="end">rollback</text>
    <text x="846" y="224" text-anchor="end">single PG txn</text>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Geospatial toolchain | GDAL/OGR `>= 3.6` (`ogrinfo`, `gdalwarp`, `gdalinfo`, `gdalsrsinfo`) | Vector- and raster-agnostic extent extraction |
| Runtime | Python `>= 3.10` with `shapely` and `jsonschema` | WKT envelope + schema validation |
| Catalog store | PostgreSQL/PostGIS with a `spatial_catalog` table | Atomic, transactional registration |
| Orchestration | Airflow DAG, Tekton Task, or Kubernetes CronJob | Hosts the `spatial-extent-validator` worker |
| CRS contract | Source EPSG in the allowlist; all entries normalized to `EPSG:4326` | `EPSG:3857` retained for tile-aligned products |
| Snapshot store | Immutable object store (`s3://`) with rolling 7-day retention | Source of truth for rollback |
| Schema | `spatial-catalog-v2.schema.json` mounted at `/schemas/` | Versioned producer–consumer contract |
| Access role | `catalog-ingest-admin` (RBAC) | Required to mutate the catalog and rotate snapshots |
| Environment | `CATALOG_DB`, `SNAPSHOT_URI`, `WORK_DIR` | Injected by the orchestrator, never hard-coded |

## Step-by-Step Implementation

Validation is enforced at the ingestion boundary, never post-hoc inside the discovery layer, so a malformed asset is shed before any consumer can resolve it. Each step below is verifiable with a diagnostic command before you proceed to the next.

### 1. Enforce the ingestion contract at the catalog gate

Traditional monolithic GIS architectures rely on centralized metadata silos where validation happens after registration. A federated mesh shifts ownership to domain teams, so catalog registration must reject non-conforming assets at the boundary. The `spatial-extent-validator` config below codifies the explicit domain boundaries required by [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/): only assets with verifiable extents, authoritative CRS declarations, and explicit ownership tags pass the gate.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: spatial-catalog-validator-config
  namespace: data-mesh-ingest
data:
  validation_policy.yaml: |
    crs_normalization:
      target_epsg: 4326
      fallback_strategy: reject
      allowed_source_epsgs: [3857, 32610, 32611, 4269, 4326]
    extent_validation:
      enforce_wkt_polygon: true
      max_degenerate_area_sqm: 0.0
      invert_bbox_on_negative: true
      min_coverage_threshold: 0.01
    schema_enforcement:
      required_fields: ["product_id", "domain_owner", "spatial_extent", "crs_authority"]
      json_schema_path: "/schemas/spatial-catalog-v2.schema.json"
```

**Verify** the config is mounted and parseable before the worker starts:

```bash
kubectl -n data-mesh-ingest get configmap spatial-catalog-validator-config \
  -o jsonpath='{.data.validation_policy\.yaml}' | \
  python3 -c 'import sys,yaml; yaml.safe_load(sys.stdin); print("policy OK")'
```

### 2. Run the idempotent extraction & normalization pipeline

The ingestion worker computes a unified `EPSG:4326` WKT envelope, validates it against the catalog schema, and commits atomically. The `trap`-based workspace teardown prevents resource leaks, and the min/max coordinate ordering guards against inverted bounding boxes — the single most common cause of empty cross-domain join results.

<svg viewBox="-11.7 -12 766.68 224.9" role="img" aria-labelledby="cat-normalize-t cat-normalize-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="cat-normalize-t">What normalization does to a submitted asset before it becomes a catalog entry</title><desc id="cat-normalize-d">A submitted asset passes through four normalization stages: its declared CRS is resolved to an authority code, its extent is recomputed from source coverage geometry in the native CRS and densified before transformation, the transformed extent is expressed in EPSG:4326 for indexing, and its quality metrics are attached. The normalized record is then written. Two stages drop onto a rejection rail — an unresolvable CRS and an extent that cannot be recomputed because no coverage geometry was supplied — because a catalog entry derived from an unverifiable extent is worse than no entry.</desc><defs><marker id="cat-normalize-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="cat-normalize-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="766.68" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Resolve CRS</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">to an authority code</text><rect x="176.66" y="0" width="137.77" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="245.54" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Recompute extent</text><text x="245.54" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">from coverage geometry</text><rect x="389.33" y="0" width="147.71" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="463.19" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Densify &amp; transform</text><text x="463.19" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">to EPSG:4326 index</text><rect x="594.31" y="0" width="148.67" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="668.64" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Attach quality</text><text x="668.64" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">validated · repaired · rejected</text><line x1="120" y1="33" x2="172.66" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cat-normalize-a-muted)"/><text x="146.33" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">resolved</text><line x1="318.43" y1="33" x2="385.33" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cat-normalize-a-muted)"/><text x="351.88" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">recomputed</text><line x1="541.04" y1="33" x2="590.31" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cat-normalize-a-muted)"/><text x="565.67" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">indexed</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">CRS unresolvable</text><line x1="245.54" y1="66" x2="245.54" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="251.54" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no coverage geometry</text><line x1="58" y1="168" x2="582.91" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#cat-normalize-a-warn)"/><rect x="588.91" y="135" width="154.07" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="665.95" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Submission rejected</text><text x="665.95" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">unverifiable extent</text></svg>


```bash
#!/usr/bin/env bash
set -euo pipefail

# Idempotent workspace setup
WORK_DIR=$(mktemp -d /tmp/spatial-validate-XXXXXX)
trap 'rm -rf "$WORK_DIR"' EXIT

SOURCE_ASSET_PATH="${1:?Missing source asset path}"
OUTPUT_CATALOG_ENTRY="${2:?Missing output catalog entry path}"
SCHEMA_PATH="/schemas/spatial-catalog-v2.schema.json"

# 1. Extract raw spatial extent (vector/raster agnostic)
ogrinfo -json -al "${SOURCE_ASSET_PATH}" 2>/dev/null | \
  jq -r '.layers[0].geometryFields[0].extent' > "${WORK_DIR}/raw_extent.json" || \
  { echo "FATAL: Failed to parse OGR extent"; exit 1; }

# 2. Normalize CRS to EPSG:4326 and compute WKT envelope
#    For raster assets: reproject a copy in memory, then read back extent
gdalwarp -t_srs EPSG:4326 -of GTiff \
  "${SOURCE_ASSET_PATH}" /vsimem/normalized.tif 2>/dev/null

EXTENT_RAW=$(gdalinfo -json /vsimem/normalized.tif | \
  jq -r '.cornerCoordinates | "\(.upperLeft[0]),\(.lowerRight[1]),\(.lowerRight[0]),\(.upperLeft[1])"')

# Clean up virtual memory filesystem
rm -f /vsimem/normalized.tif 2>/dev/null || true

# 3. Compute WKT polygon with explicit coordinate ordering using shapely
python3 - "${EXTENT_RAW}" > "${WORK_DIR}/normalized_extent.wkt" <<'PYEOF'
import sys
from shapely.geometry import box

coords = [float(x) for x in sys.argv[1].split(',')]
# Enforce min/max ordering to prevent inverted bboxes
xmin, ymin = min(coords[0], coords[2]), min(coords[1], coords[3])
xmax, ymax = max(coords[0], coords[2]), max(coords[1], coords[3])
poly = box(xmin, ymin, xmax, ymax)
if poly.is_empty or poly.area == 0:
    sys.exit('ERROR: Degenerate spatial extent detected')
print(poly.wkt)
PYEOF

# 4. Schema validation using jsonschema
python3 -m jsonschema \
  --instance "${WORK_DIR}/normalized_extent.wkt" \
  "${SCHEMA_PATH}" > "${WORK_DIR}/validated_entry.json" 2>&1 || {
  echo "FATAL: Schema validation failed"
  cat "${WORK_DIR}/validated_entry.json"
  exit 1
}

# Atomic swap prevents partial catalog states
mv "${WORK_DIR}/validated_entry.json" "${OUTPUT_CATALOG_ENTRY}"
echo "SUCCESS: Catalog entry committed idempotently"
```

This sequence guarantees repeatable execution regardless of retry count. For the band-level raster metadata that must accompany the extent contract, align with the parent [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) reference.

**Verify** idempotency by running the worker twice and confirming the committed entry is byte-identical:

```bash
./validate.sh asset.tif out_a.json && ./validate.sh asset.tif out_b.json && \
  diff -q out_a.json out_b.json && echo "idempotent: identical entry"
```

### 3. Wire structured diagnostic logging

When ingestion fails or downstream spatial queries return empty result sets, the failure vector must be isolatable from logs alone. Emit every pipeline log as structured JSON carrying `trace_id`, `asset_hash`, and `validation_stage` fields. Detect CRS drift by comparing the detected projection against the allowlist:

```bash
gdalsrsinfo -o proj "${SOURCE_ASSET_PATH}"   # compare against allowed_source_epsgs
```

**Verify** that rejected assets are queryable by stage — this query surfaces every CRS reject in one pass:

```bash
grep -E '"validation_stage":"crs_normalization","status":"reject"' /var/log/ingest/*.json | \
  jq -r '.asset_path + " -> " + .detected_crs + " (expected: EPSG:4326)"'
```

### 4. Configure zero-downtime rollback & state recovery

Catalog corruption from bad metadata must be reversible without service interruption. Maintain a rolling 7-day snapshot of the catalog index in an immutable object store and recover with a single database transaction. Versioning of catalog entries follows the discipline in [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/): semantic versions where minor bumps reflect extent corrections and major bumps indicate CRS migrations.

<svg viewBox="-15 -61.38 888.56 148.07" role="img" aria-labelledby="cat-rollback-t cat-rollback-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="cat-rollback-t">A zero-downtime catalog rollback, where the swap is the only moment anything changes</title><desc id="cat-rollback-d">Five stages of a rollback. The previous index generation is retained rather than deleted, so it is already present when needed. The rollback target generation is verified against a checksum before anything is switched. The read alias is then repointed atomically, which is the only step visible to a query. The failed generation is retained for diagnosis rather than dropped. Finally the alias is confirmed by a live query. Because every step before the swap is read-only, a rollback that has to be abandoned partway leaves the live catalog untouched.</desc><defs><marker id="cat-rollback-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker></defs><rect x="-15" y="-61.38" width="888.56" height="148.07" fill="var(--c-bg)"/><line x1="0" y1="0" x2="858.56" y2="0" stroke="var(--c-text-soft)" stroke-width="2" fill="none" marker-end="url(#cat-rollback-a-muted)"/><circle cx="84.06" cy="0" r="7" fill="var(--c-text-soft)" stroke="var(--c-text-soft)" stroke-width="0"/><line x1="84.06" y1="-8" x2="84.06" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="84.06" y="-30" font-size="11.2" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">1 · Prior generation kept</text><text x="84.06" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">never deleted on publish</text><circle cx="252.17" cy="0" r="7" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="0"/><line x1="252.17" y1="8" x2="252.17" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="252.17" y="40" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">2 · Verify checksum</text><text x="252.17" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">target is intact</text><circle cx="420.28" cy="0" r="7" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="0"/><line x1="420.28" y1="-8" x2="420.28" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="420.28" y="-30" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">3 · Repoint alias</text><text x="420.28" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">atomic — the only change</text><circle cx="588.39" cy="0" r="7" fill="var(--c-azure)" stroke="var(--c-azure)" stroke-width="0"/><line x1="588.39" y1="8" x2="588.39" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="588.39" y="40" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">4 · Retain failed generation</text><text x="588.39" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">for diagnosis</text><circle cx="756.51" cy="0" r="7" fill="var(--c-violet)" stroke="var(--c-violet)" stroke-width="0"/><line x1="756.51" y1="-8" x2="756.51" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="756.51" y="-30" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">5 · Confirm by query</text><text x="756.51" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">live read</text><text x="420.28" y="74" font-size="9.6" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">Every step before the swap is read-only, so an abandoned rollback changes nothing</text></svg>


```bash
#!/usr/bin/env bash
set -euo pipefail
SNAPSHOT_URI="${1:?Missing snapshot URI}"
CATALOG_DB="${2:?Missing catalog database URI}"

# 1. Verify snapshot integrity
aws s3 cp "${SNAPSHOT_URI}/catalog-checksum.sha256" /tmp/checksum
sha256sum -c /tmp/checksum || { echo "FATAL: Snapshot checksum mismatch"; exit 1; }

# 2. Download snapshot to local temp file
aws s3 cp "${SNAPSHOT_URI}/catalog_snapshot.csv" /tmp/catalog_snapshot.csv

# 3. Atomic swap via database transaction
psql "${CATALOG_DB}" <<'SQL'
BEGIN;
  CREATE TEMP TABLE catalog_backup AS TABLE spatial_catalog;
  TRUNCATE TABLE spatial_catalog;
  \copy spatial_catalog FROM '/tmp/catalog_snapshot.csv' CSV HEADER
  UPDATE spatial_catalog SET last_rollback_ts = NOW();
COMMIT;
SQL

# 4. Invalidate downstream cache
curl -sf -X POST http://mesh-cache.internal/v1/invalidate \
  -H "Content-Type: application/json" \
  -d '{"scope":"spatial_catalog"}'
echo "ROLLBACK_COMPLETE: Catalog restored to snapshot state"
```

The transaction guarantees consumers never observe a partial catalog state. **Verify** the restore by confirming row counts match the snapshot header:

```bash
psql "${CATALOG_DB}" -tAc 'SELECT count(*) FROM spatial_catalog' && \
  tail -n +2 /tmp/catalog_snapshot.csv | wc -l
```

Post-rollback, trigger a full re-validation sweep through Step 2 to quarantine any asset that failed the original ingestion but was cached by consumers.

## Configuration Reference

| Parameter | Scope | Default / Example | Effect |
|-----------|-------|-------------------|--------|
| `crs_normalization.target_epsg` | CRS | `4326` | Canonical projection for every registered extent |
| `crs_normalization.fallback_strategy` | CRS | `reject` | Action when source CRS is outside the allowlist |
| `crs_normalization.allowed_source_epsgs` | CRS | `[3857, 32610, 32611, 4269, 4326]` | Enterprise-approved source projections |
| `extent_validation.enforce_wkt_polygon` | Geometry | `true` | Requires a closed polygon envelope, not a raw bbox |
| `extent_validation.max_degenerate_area_sqm` | Geometry | `0.0` | Rejects zero-area lines/points that break indexing |
| `extent_validation.invert_bbox_on_negative` | Geometry | `true` | Auto-corrects `xmax < xmin` ordering |
| `extent_validation.min_coverage_threshold` | Geometry | `0.01` | Minimum fractional coverage to register |
| `schema_enforcement.required_fields` | Schema | `product_id, domain_owner, spatial_extent, crs_authority` | Fields rejected if absent |
| `schema_enforcement.json_schema_path` | Schema | `/schemas/spatial-catalog-v2.schema.json` | Versioned contract path |
| `boundary_priority` | Governance | integer | Resolves overlapping cross-domain extents during joins |
| `is_legacy` | Lifecycle | `false` | Flags a deprecated extent within its 90-day queryable window |

## Common Failure Modes & Fixes

**Empty cross-domain join despite valid-looking assets.** *Symptom:* a spatial join returns zero rows even though both products registered successfully. *Root cause:* an inverted bounding box (`xmax < xmin`) slipped through because `invert_bbox_on_negative` was disabled. *Fix:* set `invert_bbox_on_negative: true` and re-run Step 2; the shapely min/max ordering normalizes the envelope on commit.

**`CRS_DRIFT_DETECTED` on a previously-passing producer.** *Symptom:* assets from one domain begin rejecting at the `crs_normalization` stage. *Root cause:* the producer changed its source projection to an EPSG absent from `allowed_source_epsgs`. *Fix:* either reproject upstream to an allowlisted CRS, or — if the new projection is enterprise-approved — add it to the allowlist and bump `schema_version`; never silently widen the allowlist without a contract review.

**Degenerate extent halts the pipeline.** *Symptom:* `ERROR: Degenerate spatial extent detected` aborts ingestion. *Root cause:* the source geometry is a zero-area point or collapsed line, which breaks R-tree indexing. *Fix:* inspect with `ogrinfo -al -so asset.gpkg`; buffer the geometry upstream or exclude it from the product extent — do not lower `max_degenerate_area_sqm` to force it through.

**Forked `product_id` after a retry storm.** *Symptom:* two catalog rows share one logical product. *Root cause:* a non-idempotent commit path created duplicates under retry. *Fix:* enforce the atomic `mv` swap from Step 2, dedupe on `product_id`, and bump `schema_version` so the dedup is auditable.

**Consumers serve stale geometry after a rollback.** *Symptom:* clients return pre-rollback extents. *Root cause:* the downstream cache was not invalidated. *Fix:* confirm the `POST /v1/invalidate` call in Step 4 returned `2xx`; re-issue with `scope: spatial_catalog` and verify the cache cleared before re-opening the discovery layer.

## FAQ

### Why normalize every extent to EPSG:4326 instead of storing the native CRS?

A federated catalog is the single point where products from many domains are joined, and a join is only valid when every operand shares one coordinate space. Normalizing to `EPSG:4326` at ingestion makes the catalog's geometry comparable by construction, so cross-domain spatial joins never silently mismatch on projection. Tile-aligned products still retain `EPSG:3857` in their native band metadata, but the catalog envelope used for discovery is always the canonical `EPSG:4326` WKT polygon computed in Step 2.

### How do I reject a malformed asset without breaking the producing domain's pipeline?

Keep `fallback_strategy: reject` at the gate but emit a structured `P3` reject event to the domain steward's webhook rather than failing silently. The producer's run still completes; only the single non-conforming asset is quarantined. This preserves domain autonomy — the boundary owner fixes the extent or CRS and re-submits — while guaranteeing the discovery layer never sees an unvalidated record.

### What makes the rollback genuinely zero-downtime?

The restore runs inside a single PostgreSQL transaction: `TRUNCATE` and `\copy` are wrapped in `BEGIN`/`COMMIT`, so concurrent readers either see the complete pre-rollback table or the complete restored table — never a partial state. Cache invalidation is the final step, after the transaction commits, so consumers cut over atomically. No discovery query is ever served from an in-flight catalog.

### How long should deprecated extents stay queryable?

Retain them for 90 days after deprecation with `is_legacy: true` in the metadata payload. This window is a compliance requirement, not a convenience: it lets audit and rollback resolve historical lineage and gives consumers time to migrate off a corrected or migrated extent. Major version bumps (CRS migrations, topology restructuring) reset the clock; minor extent corrections do not.

### How do I resolve two domains claiming overlapping extents?

Attach a `boundary_priority` field to each registered extent and let the higher priority win during cross-domain join resolution. The priority is assigned per the ownership map in [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/), so overlap is resolved by governance decision rather than by ingestion order or by whichever query ran last.

### Why must the extent be recomputed from source geometry rather than reprojected from the previous entry?

Because reprojecting a bounding box grows it. Transforming the four corners of a rectangle from one CRS to another and taking the envelope of the results gives a box slightly larger than the true reprojected extent, since the edges between those corners curve under the transformation. Do it once and the error is negligible; do it on every republish, each time using the previous catalog entry's box as input, and the advertised extent creeps outward monotonically until the domain claims territory it has never held — at which point the routing plane sends it requests it can only answer with an empty result. Always recompute from the source coverage geometry in its native CRS, densify the boundary before transforming, and treat any extent derived from another extent as a defect.

## Related

- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — parent reference for raster/vector catalog registration
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) — the boundary contracts and `boundary_priority` the catalog enforces
- [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) — versioning, deprecation, and the 90-day retention window
- [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) — what an asset must declare to pass the ingestion gate

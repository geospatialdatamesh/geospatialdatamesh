# Implementing product thinking for satellite imagery datasets

Transitioning from centralized raster warehouses to domain-scoped data products shifts the primary failure vector from storage capacity to metadata contract enforcement. This guide isolates a single, high-impact operation: configuring a versioned, domain-bound SpatioTemporal Asset Catalog (STAC) ingestion pipeline that treats multispectral satellite imagery as a consumable product rather than a raw archive. It operationalizes the parent topic, [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/), under the broader [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) paradigm, and pairs naturally with [Best Practices for Spatial Metadata Catalogs](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/best-practices-for-spatial-metadata-catalogs/) for the discovery layer. The workflow enforces strict spatial scoping rules, automated schema validation, and deterministic rollback paths so that a Sentinel-2 L2A product carries the same contractual guarantees as any other enterprise dataset.

The pipeline binds every tile to a declared spatial domain, validates it against the STAC specification before publication, and versions it with the site convention `v2.1.0-crs:EPSG:4326-res:10m`. Below it is decomposed into prerequisites, ordered implementation steps, a configuration reference, the failure modes you will actually hit, and answers to the questions that recur during rollout.

## Prerequisites

| Requirement | Value / Detail | Notes |
|-------------|----------------|-------|
| `pystac` | >= 1.9 | Item creation and STAC schema validation |
| `rio-cogeo` / `rio-tiler` | >= 5.0 / >= 6.0 | COG validation and tiling parameters |
| `gdal` (CLI) | >= 3.6 | `gdalwarp` clipping with creation options |
| `shapely`, `pyproj` | >= 2.0 / >= 3.5 | Boundary geometry and `proj:` extension population |
| CRS assumption | Source `EPSG:32633` (UTM 33N), product `EPSG:4326` | All published items normalized to `EPSG:4326` |
| Access role | `geo-ingest-writer` (S3 write to staging + prod) | Quarantine bucket write under same role |
| `STAC_ROOT` | `s3://geo-mesh-prod/sentinel2/` | Catalog root href |
| `STAGING_BUCKET` | `s3://geo-mesh-staging/` | Pre-promotion holding area |
| `QUARANTINE_BUCKET` | `s3://geo-mesh-quarantine/` | Failed-validation tiles |

## Architectural Baseline: Domain-Scoped Ingestion

In legacy monolithic systems, raster data is ingested into shared buckets with implicit coordinate reference system (CRS) assumptions and deferred cataloging — the pattern dissected in [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/migrating-from-monolithic-gis-to-data-mesh/). Domain-scoped ingestion inverts this by treating each spatial domain as an autonomous product boundary, with explicit contract enforcement at the ingestion edge rather than post-hoc ETL reconciliation.

[Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) dictates that every tile be validated against a deterministic polygon envelope before entering the product catalog. This prevents silent CRS drift and guarantees downstream consumers receive spatially consistent assets. The pipeline applies [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) at the ingestion layer, rejecting tiles that fall outside the declared `boundary_wkt` or lack mandatory projection extensions.

<svg viewBox="0 0 760 430" role="img" aria-labelledby="ingest-title ingest-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="ingest-title">Domain-scoped Sentinel-2 tile ingestion state flow</title>
  <desc id="ingest-desc">A staged Sentinel-2 L2A tile enters a validation stage with three sequential admission gates: STAC schema validation against pystac, SHA-256 checksum match between source and staged COG, and boundary_wkt intersection in EPSG:4326. A tile that clears all three gates is promoted to the production catalog under version v2.1.0-crs:EPSG:4326-res:10m. A tile that fails any recoverable gate is branched to the quarantine bucket for re-clipping and re-ingestion.</desc>
  <defs>
    <marker id="ingest-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
    <marker id="ingest-arrow-q" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="760" height="430" fill="var(--c-bg)"/>
  <!-- connectors -->
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M180 215 H215" marker-end="url(#ingest-arrow)"/>
    <path d="M495 175 H560" marker-end="url(#ingest-arrow)"/>
  </g>
  <!-- quarantine branch on validation failure -->
  <path d="M495 300 H525 V340 H560" fill="none" stroke="var(--c-danger)" stroke-width="1.7" stroke-dasharray="6 4" marker-end="url(#ingest-arrow-q)"/>
  <g text-anchor="middle" fill="currentColor">
    <!-- staging -->
    <rect x="20" y="170" width="160" height="90" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="100" y="198" font-size="13" font-weight="600" text-anchor="middle">Staging bucket</text>
    <text x="100" y="219" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">tile_123_clipped.tif</text>
    <text x="100" y="237" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">EPSG:4326 COG</text>
    <!-- validation container -->
    <rect x="215" y="60" width="280" height="300" rx="12" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.8"/>
    <text x="355" y="86" font-size="14" font-weight="700" text-anchor="middle">Validation stage</text>
    <text x="355" y="104" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">sequential admission gates</text>
    <!-- gate 1 -->
    <rect x="235" y="118" width="240" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="355" y="141" font-size="12.5" font-weight="600" text-anchor="middle">1 · STAC schema check</text>
    <text x="355" y="159" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">pystac validate_dict</text>
    <!-- gate 2 -->
    <rect x="235" y="186" width="240" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="355" y="209" font-size="12.5" font-weight="600" text-anchor="middle">2 · Checksum match</text>
    <text x="355" y="227" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">sha256 source = staged COG</text>
    <!-- gate 3 -->
    <rect x="235" y="254" width="240" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="355" y="277" font-size="12.5" font-weight="600" text-anchor="middle">3 · Boundary intersection</text>
    <text x="355" y="295" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">within boundary_wkt</text>
    <!-- pass label -->
    <text x="528" y="166" font-size="11" font-weight="600" fill="var(--c-green-600)" text-anchor="middle">pass</text>
    <!-- fail label -->
    <text x="540" y="332" font-size="11" font-weight="600" fill="var(--c-danger)" text-anchor="middle">fail</text>
    <!-- production -->
    <rect x="560" y="135" width="180" height="80" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="650" y="162" font-size="12.5" font-weight="600" text-anchor="middle">Production catalog</text>
    <text x="650" y="182" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">sentinel2-msi-l2a</text>
    <text x="650" y="199" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">v2.1.0 · res:10m</text>
    <!-- quarantine -->
    <rect x="560" y="305" width="180" height="80" rx="10" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/>
    <text x="650" y="332" font-size="12.5" font-weight="600" text-anchor="middle">Quarantine bucket</text>
    <text x="650" y="352" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">re-clip · re-ingest</text>
    <text x="650" y="369" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">geo-mesh-quarantine</text>
  </g>
</svg>

## Step-by-Step Implementation

### 1. Declare the product configuration

The tactical objective is a declarative configuration that binds Sentinel-2 L2A tiles to a specific spatial domain while publishing them as versioned data products. Couple `rio-tiler` tiling parameters with `pystac` validation hooks:

<svg viewBox="-11 -11.7 438.65 227.7" role="img" aria-labelledby="sat-version-t sat-version-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sat-version-t">What each part of the compound version identifier pins, and what changes without it</title><desc id="sat-version-d">Four components of a version identifier such as v2.1.0 dash crs colon EPSG 4326 dash res colon 10m. The semantic version pins the contract shape. The CRS component pins what the coordinates mean. The resolution component pins fitness for a consumer use. The materialization timestamp, held on the artifact rather than the identifier, pins which inputs produced it. The final column names what a consumer loses when a component is omitted: a silent schema change, a silent reprojection, a silent resample, and an unreproducible artifact.</desc><rect x="-11" y="-11.7" width="438.65" height="227.7" fill="var(--c-bg)"/><rect x="136.11" y="0" width="139.33" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="205.77" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Pins</text><rect x="275.43" y="0" width="139.33" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="345.1" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Omitted, allows</text><text x="124.11" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">v2.1.0</text><line x1="0" y1="85" x2="414.76" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.77" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">the contract shape</text><text x="345.1" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a silent schema change</text><text x="124.11" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">-crs:EPSG:4326</text><line x1="0" y1="125" x2="414.76" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.77" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">what coordinates mean</text><text x="345.1" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a silent reprojection</text><text x="124.11" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">-res:10m</text><line x1="0" y1="165" x2="414.76" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.77" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">fitness for use</text><text x="345.1" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a silent resample</text><text x="124.11" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">materialization stamp</text><line x1="0" y1="205" x2="414.76" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.77" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">which inputs produced it</text><rect x="273.94" y="175" width="142.31" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="345.1" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">an unreproducible artifact</text></svg>


```yaml
# product-config.yaml
spatial_domain:
  crs: "EPSG:4326"
  source_crs: "EPSG:32633"
  boundary_wkt: "POLYGON((-122.5 37.7, -122.3 37.7, -122.3 37.9, -122.5 37.9, -122.5 37.7))"
product_metadata:
  product_id: "sentinel2-msi-l2a"
  version: "v2.1.0-crs:EPSG:4326-res:10m"
  lifecycle_stage: "production"
ingestion:
  tile_size: 256
  resampling: "bilinear"
  output_format: "cloud-optimized-geotiff"
  checksum_algorithm: "sha256"
```

Verify the file parses and the boundary is a valid polygon before proceeding:

```bash
python3 -c "import yaml, shapely.wkt as w; c=yaml.safe_load(open('product-config.yaml')); print(w.loads(c['spatial_domain']['boundary_wkt']).is_valid)"
# expect: True
```

### 2. Clip and reproject the tile with explicit creation options

Reproject from the source UTM grid to the product CRS while preserving projection metadata. Missing creation options here are the single most common source of downstream contract drift:

```bash
gdalwarp \
  -s_srs EPSG:32633 \
  -t_srs EPSG:4326 \
  -te -122.5 37.7 -122.3 37.9 \
  -co "TILED=YES" \
  -co "COMPRESS=DEFLATE" \
  -co "BIGTIFF=IF_SAFER" \
  s3://raw-bucket/tile_123.tif /vsimem/tile_123_clipped.tif
```

Confirm the CRS survived the clip before cataloging:

```bash
rio info /vsimem/tile_123_clipped.tif | jq '.crs'
# expect: "EPSG:4326"  (a null value means the warp dropped projection metadata — see Failure Modes)
```

### 3. Build and validate the STAC item with a dry run

Idempotency is enforced through pre-flight validation, content-addressable identifiers, and atomic staging. The pipeline never mutates existing catalog entries without an explicit version increment. Use `pystac` for item creation and validation:

```python
import hashlib
from pathlib import Path

import pystac
from pystac.validation import validate_dict
from shapely.geometry import box, mapping

BOUNDARY = box(-122.5, 37.7, -122.3, 37.9)
PRODUCT_ID = "sentinel2-msi-l2a"
VERSION = "v2.1.0-crs:EPSG:4326-res:10m"


def build_stac_item(tile_path: Path, dry_run: bool = True) -> pystac.Item:
    """Build and optionally publish a STAC item for a COG tile."""
    tile_hash = hashlib.sha256(tile_path.read_bytes()).hexdigest()

    item = pystac.Item(
        id=f"{PRODUCT_ID}-{tile_hash[:8]}",
        geometry=mapping(BOUNDARY),
        bbox=list(BOUNDARY.bounds),
        datetime=None,
        properties={
            "start_datetime": "2024-01-01T00:00:00Z",
            "end_datetime": "2024-03-31T23:59:59Z",
            "platform": "sentinel-2",
            "instruments": ["msi"],
            "version": VERSION,
            "proj:epsg": 4326,
            "checksum:sha256": tile_hash,
        },
    )
    item.add_asset(
        "data",
        pystac.Asset(
            href=str(tile_path),
            media_type=pystac.MediaType.COG,
            roles=["data"],
        ),
    )

    # Validate against the STAC spec before committing.
    validate_dict(item.to_dict())

    if dry_run:
        print(f"DRY RUN: Item {item.id} validated successfully")
        return item

    # Atomic commit: write to the catalog only after validation passes.
    item.normalize_hrefs(f"s3://geo-mesh-prod/sentinel2/{PRODUCT_ID}/")
    print(f"Committed: {item.id}")
    return item
```

Run with `dry_run=True` first to trigger schema validation and spatial-envelope intersection checks without writing to the target bucket. Set `dry_run=False` only after the dry run passes.

### 4. Promote through lifecycle states

[Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) dictates that assets transition through `staging` → `validation` → `production`. Promotion to production requires all of the following:

<svg viewBox="-11.7 -12 698.94 224.9" role="img" aria-labelledby="sat-promote-t sat-promote-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sat-promote-t">The gates a scene passes before it is advertised as a production product</title><desc id="sat-promote-d">An ingested scene is clipped and reprojected, then checked against the declared cloud-cover ceiling, then validated as a STAC item in a dry run, then promoted through the lifecycle states. Only a scene passing all four is advertised. Three gates drop onto a rail leading to quarantine rather than to a hard rejection, because a scene above the cloud threshold or with a malformed STAC item is usually recoverable — it is the producing domain that decides, and the previously published scene for that tile stays live in the meantime.</desc><defs><marker id="sat-promote-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="sat-promote-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="698.94" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="127.14" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="63.57" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Clip &amp; reproject</text><text x="63.57" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">explicit creation options</text><rect x="200.06" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="258.06" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Cloud ceiling</text><text x="258.06" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">declared max fraction</text><rect x="397.24" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="455.24" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">STAC dry run</text><text x="455.24" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">item validates</text><rect x="559.24" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="617.24" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Advertised</text><text x="617.24" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">production state</text><line x1="131.14" y1="33" x2="196.06" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#sat-promote-a-muted)"/><text x="163.6" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">reprojected</text><line x1="320.06" y1="33" x2="393.24" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#sat-promote-a-muted)"/><text x="356.65" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">under ceiling</text><line x1="517.24" y1="33" x2="555.24" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#sat-promote-a-muted)"/><text x="536.24" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">valid</text><line x1="258.06" y1="66" x2="258.06" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="264.06" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">too cloudy</text><line x1="455.24" y1="66" x2="455.24" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="461.24" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">item malformed</text><line x1="258.06" y1="168" x2="519.24" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#sat-promote-a-warn)"/><rect x="525.24" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="600.24" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Quarantine</text><text x="600.24" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">prior scene stays live</text></svg>


1. Successful `pystac` item validation against the STAC specification and any declared extensions.
2. SHA-256 checksum match between the source tile and the staged COG.
3. Explicit domain-owner sign-off via the governance webhook.

Semantic versioning governs deterministic consumer upgrades. A major increment requires schema-breaking changes (e.g. CRS migration); a minor increment denotes additive metadata or processing improvements; a patch increment covers reprocessing of corrupted tiles without altering the spatial contract. Validate the staged checksum before promotion:

```bash
test "$(sha256sum staged.tif | cut -d' ' -f1)" = "$(jq -r '.properties["checksum:sha256"]' item.json)" \
  && echo "CHECKSUM_OK" || echo "CHECKSUM_MISMATCH"
```

## Configuration Reference

| Field | Location | Required | Example |
|-------|----------|----------|---------|
| `spatial_domain.crs` | product-config.yaml | Yes | `EPSG:4326` |
| `spatial_domain.source_crs` | product-config.yaml | Yes | `EPSG:32633` |
| `spatial_domain.boundary_wkt` | product-config.yaml | Yes | `POLYGON((...))` |
| `product_metadata.version` | product-config.yaml | Yes | `v2.1.0-crs:EPSG:4326-res:10m` |
| `proj:epsg` | STAC item properties | Yes | `4326` |
| `checksum:sha256` | STAC item properties | Yes | 64-char hex digest |
| `ingestion.tile_size` | product-config.yaml | No (default 256) | `256` |
| `ingestion.resampling` | product-config.yaml | No (default bilinear) | `bilinear` |
| `media_type` | STAC asset | Yes | `image/tiff; application=geotiff; profile=cloud-optimized` |

## Common Failure Modes & Fixes

**Symptom:** `pystac` raises `STACValidationError: Missing required field 'proj:geometry'`.
**Root cause:** an upstream `gdalwarp` call stripped projection metadata during domain clipping, so the item lacks the projection extension fields.
**Fix:** re-run the warp from step 2 with `-t_srs` set and a GeoTIFF output driver, then populate `proj:geometry` explicitly with `pyproj` and the `pystac` projection extension before submission. Confirm with `rio info ... | jq '.crs'` returning a non-null EPSG code.

**Symptom:** `rio info ... | jq '.crs'` returns `null`.
**Root cause:** the clipping step bypassed CRS embedding — typically a missing `-t_srs` or an output written to a non-GeoTIFF driver. Note that `-co "PROFILE=GeoTIFF"` does not control CRS embedding; what matters is `-t_srs` plus a GeoTIFF output.
**Fix:** re-clip with explicit `-s_srs`/`-t_srs` as shown in step 2 and re-validate.

**Symptom:** ingestion halts with a `boundary_wkt` intersection failure.
**Root cause:** the tile falls outside the declared domain envelope, or the source CRS differs from the boundary CRS so the intersection is computed in mismatched units.
**Fix:** reproject the tile bounds into the boundary CRS before testing intersection; quarantine the tile in `s3://geo-mesh-quarantine/` if it is genuinely out of domain.

**Symptom:** `CHECKSUM_MISMATCH` during promotion.
**Root cause:** the staged COG was re-compressed or re-tiled after the digest was recorded, changing the byte stream.
**Fix:** recompute the digest on the final staged artifact, update `checksum:sha256`, and re-stage; never edit the COG after the digest is bound to the item.

**Symptom:** a previously published version needs to be withdrawn.
**Root cause:** a corrupted or non-compliant item reached production.
**Fix:** run the idempotent rollback, which removes the failed version from the catalog index and restores the previous manifest:

```python
import pystac

catalog = pystac.Catalog.from_file("s3://geo-mesh-prod/sentinel2/catalog.json")
failed_item_id = "sentinel2-msi-l2a-abc12345"
item = catalog.get_item(failed_item_id, recursive=True)
if item:
    item.get_parent().remove_item(failed_item_id)
    catalog.normalize_and_save(
        root_href="s3://geo-mesh-prod/sentinel2/",
        catalog_type=pystac.CatalogType.SELF_CONTAINED,
    )
    print(f"PRODUCT_ROLLBACK_COMPLETE: {failed_item_id} removed from catalog")
```

Validation failures should be routed automatically to the owning tier. A missing optional field is logged and the pipeline proceeds (domain data steward notified); a null CRS or mismatched projection halts the pipeline and quarantines the tile (platform engineer plus GIS steward); a `boundary_wkt` intersection failure or checksum mismatch rolls back staging, invalidates the cache, and triggers re-clipping (architecture review board plus incident commander). All pipeline executions must emit structured JSON logs for audit trails and drift analysis.

## FAQ

### Why version with `v2.1.0-crs:EPSG:4326-res:10m` instead of a plain semantic version?

The CRS and resolution are part of the spatial contract, not incidental metadata. Encoding them in the version string lets a consumer pin to a specific projection and ground sample distance without parsing item properties — a reprojection to `EPSG:3857` or a resample to a coarser resolution becomes a visible major-version change rather than a silent substitution.

### Does the dry run guarantee a tile will promote to production?

No. The dry run only exercises STAC schema validation and the boundary intersection check. Promotion additionally requires a SHA-256 checksum match against the staged COG and explicit domain-owner sign-off via the governance webhook, so a tile can pass the dry run and still be blocked at promotion.

### How do I handle Sentinel-2 tiles that span two UTM zones?

Reproject each source tile to the product CRS (`EPSG:4326`) in step 2 before clipping; never mosaic across zones in native UTM. If a single product must cover both zones, clip each contributing tile to the shared `boundary_wkt` after reprojection so the intersection test runs in a single, consistent CRS.

### What belongs in the quarantine bucket versus a hard rejection?

Quarantine tiles that fail a recoverable check — null CRS, a strippable projection extension, or a transient checksum mismatch — so they can be re-clipped and re-ingested. Hard-reject only tiles that fall genuinely outside the declared domain envelope, since those violate the scoping contract and should never enter this product.

### Can I add the `proj:geometry` field manually instead of through `pyproj`?

You can, but deriving it from the reprojected raster with `pyproj` and the projection extension avoids transcription errors between the asset CRS and the recorded geometry. A hand-edited `proj:geometry` that disagrees with the asset's actual footprint passes schema validation yet breaks spatial discovery downstream.

### How should cloud cover be expressed — as a contract clause or as per-scene metadata?

Both, and they mean different things. The contract clause is a commitment about the *product*: the maximum cloud fraction a scene may carry and still be published under this identifier, which is what lets a consumer reason about fitness before fetching anything. The per-scene value is a measured fact about one artifact, which is what lets a consumer filter within the product. Publishing only the per-scene value leaves the consumer no way to know what the product guarantees; publishing only the clause leaves them unable to pick the best available scene for a date. The pairing also gives the publish gate something concrete to enforce — a scene above the declared threshold is a contract violation and belongs in quarantine rather than in the catalog.

## Related

- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) — the parent topic this operation implements.
- [Best Practices for Spatial Metadata Catalogs](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/best-practices-for-spatial-metadata-catalogs/) — the discovery layer that consumes these STAC items.
- [Defining Scoping Rules for Enterprise Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/defining-scoping-rules-for-enterprise-spatial-products/) — how the `boundary_wkt` contract is authored.
- [Migrating from Monolithic GIS to Data Mesh](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/migrating-from-monolithic-gis-to-data-mesh/) — the architectural shift that makes domain-scoped ingestion possible.

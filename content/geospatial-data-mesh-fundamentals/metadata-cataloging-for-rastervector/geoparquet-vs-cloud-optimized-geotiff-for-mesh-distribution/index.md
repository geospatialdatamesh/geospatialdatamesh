# GeoParquet vs Cloud Optimized GeoTIFF for Mesh Distribution

Choosing the wire format for a spatial data product is a contract decision, not a storage convenience: it fixes how consumers read, filter, and reproject the data across every domain boundary. This page compares GeoParquet against Cloud Optimized GeoTIFF (COG) as the two canonical distribution formats in a mesh, and belongs to [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) under [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/). The short rule: distribute discrete features and attribute tables as GeoParquet with columnar predicate pushdown, and distribute continuous raster surfaces as COG with HTTP range reads and internal overviews. The catalog entry that advertises either format follows the same discipline set out in [Best Practices for Spatial Metadata Catalogs](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/best-practices-for-spatial-metadata-catalogs/).

Both formats are cloud-native and support partial reads over object storage, so the decision turns on the data model, not on whether a file "opens in the cloud." The matrix below draws the line dimension by dimension.

*Figure — A six-dimension comparison matrix contrasting GeoParquet and Cloud Optimized GeoTIFF for mesh distribution.*

<svg viewBox="0 0 820 470" role="img" aria-labelledby="gpqcog-title gpqcog-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:820px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="gpqcog-title">GeoParquet versus Cloud Optimized GeoTIFF comparison matrix</title>
  <desc id="gpqcog-desc">A two-column comparison matrix. The left column is GeoParquet, the right is Cloud Optimized GeoTIFF. Six labelled rows compare them: data model (columnar vector versus tiled raster pixels), access pattern (row-group predicate pushdown versus HTTP range reads and overviews), CRS handling (GeoParquet PROJJSON metadata versus embedded GeoTIFF SRS tags), partitioning (Hive directories and row-group pruning versus internal tiles and pyramids), tooling (ogrinfo, pyarrow and DuckDB versus gdalinfo, rio and GDAL vsicurl), and best-for (feature tables and attribute joins versus imagery and continuous surfaces).</desc>
  <rect x="0" y="0" width="820" height="470" fill="var(--c-bg)"/>
  <g text-anchor="middle" fill="currentColor">
    <rect x="200" y="44" width="300" height="46" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="350" y="72" font-size="14" font-weight="700" text-anchor="middle">GeoParquet</text>
    <rect x="510" y="44" width="290" height="46" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="655" y="72" font-size="14" font-weight="700" text-anchor="middle">Cloud Optimized GeoTIFF</text>
    <text x="105" y="72" font-size="12" font-weight="600" fill="var(--c-text-soft)" text-anchor="middle">Dimension</text>
  </g>
  <g text-anchor="middle">
    <!-- row 1 -->
    <rect x="20" y="100" width="170" height="56" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.3"/>
    <text x="105" y="133" font-size="12.5" font-weight="600" fill="currentColor" text-anchor="middle">Data model</text>
    <rect x="200" y="100" width="300" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="350" y="133" font-size="12" fill="currentColor" text-anchor="middle">Columnar vector / tabular</text>
    <rect x="510" y="100" width="290" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="655" y="133" font-size="12" fill="currentColor" text-anchor="middle">Tiled raster pixels</text>
    <!-- row 2 -->
    <rect x="20" y="160" width="170" height="56" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.3"/>
    <text x="105" y="193" font-size="12.5" font-weight="600" fill="currentColor" text-anchor="middle">Access pattern</text>
    <rect x="200" y="160" width="300" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="350" y="193" font-size="12" fill="currentColor" text-anchor="middle">Row-group predicate pushdown</text>
    <rect x="510" y="160" width="290" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="655" y="193" font-size="12" fill="currentColor" text-anchor="middle">HTTP range reads · overviews</text>
    <!-- row 3 -->
    <rect x="20" y="220" width="170" height="56" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.3"/>
    <text x="105" y="253" font-size="12.5" font-weight="600" fill="currentColor" text-anchor="middle">CRS handling</text>
    <rect x="200" y="220" width="300" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="350" y="253" font-size="12" fill="currentColor" text-anchor="middle">geo metadata (PROJJSON)</text>
    <rect x="510" y="220" width="290" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="655" y="253" font-size="12" fill="currentColor" text-anchor="middle">Embedded GeoTIFF SRS tags</text>
    <!-- row 4 -->
    <rect x="20" y="280" width="170" height="56" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.3"/>
    <text x="105" y="313" font-size="12.5" font-weight="600" fill="currentColor" text-anchor="middle">Partitioning</text>
    <rect x="200" y="280" width="300" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="350" y="313" font-size="12" fill="currentColor" text-anchor="middle">Hive dirs · row-group pruning</text>
    <rect x="510" y="280" width="290" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="655" y="313" font-size="12" fill="currentColor" text-anchor="middle">Internal tiles + pyramids</text>
    <!-- row 5 -->
    <rect x="20" y="340" width="170" height="56" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.3"/>
    <text x="105" y="373" font-size="12.5" font-weight="600" fill="currentColor" text-anchor="middle">Tooling</text>
    <rect x="200" y="340" width="300" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="350" y="373" font-size="12" fill="currentColor" text-anchor="middle">ogrinfo · pyarrow · DuckDB</text>
    <rect x="510" y="340" width="290" height="56" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="655" y="373" font-size="12" fill="currentColor" text-anchor="middle">gdalinfo · rio · vsicurl</text>
    <!-- row 6 -->
    <rect x="20" y="400" width="170" height="56" rx="9" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.6"/>
    <text x="105" y="433" font-size="12.5" font-weight="700" fill="currentColor" text-anchor="middle">Best for</text>
    <rect x="200" y="400" width="300" height="56" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="350" y="433" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">Feature tables · attribute joins</text>
    <rect x="510" y="400" width="290" height="56" rx="9" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="655" y="433" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">Imagery · continuous surfaces</text>
  </g>
</svg>

## Prerequisites

| Requirement | Version / assumption | Notes |
|-------------|----------------------|-------|
| `gdal` (CLI) | >= 3.6 | `ogrinfo`, `ogr2ogr`, `gdalinfo`; GeoParquet driver requires GDAL built with Arrow/Parquet |
| `rio-cogeo` | >= 5.0 | `rio cogeo validate` / `rio cogeo create` for COG conformance |
| `pyarrow` | >= 14.0 | Reads GeoParquet key-value metadata and row-group statistics |
| `curl` | any | HTTP range reads against object storage for COG header probing |
| CRS assumption | Vector products in `EPSG:4326`; raster products may carry `EPSG:32633` and reproject only at egress | GeoParquet stores CRS as PROJJSON; COG stores it in GeoTIFF SRS tags |
| Access role | `geo-catalog-reader` (S3 GET + range) | Range reads must be permitted by the bucket policy |
| Env | `GDAL_HTTP_MULTIRANGE=YES`, `VSI_CACHE=TRUE` | Enables efficient multi-range fetches for `/vsicurl/` |

## Step-by-Step Implementation

### 1. Inspect a GeoParquet product before advertising it

Confirm the geometry column, feature count, CRS, and that the file carries the `geo` metadata GeoParquet requires. `ogrinfo` reads the columnar structure without materializing every row:

```bash
ogrinfo -so -al roads_v1.2.0.parquet
# Layer name: roads
# Geometry: Line String
# Feature Count: 184203
# Extent: (-122.52, 37.70) - (-122.34, 37.83)
# SRS WKT: GEOGCRS["WGS 84", ... ID["EPSG",4326]]
```

Verify the columnar metadata and row-group count with `pyarrow` so you know predicate pushdown will actually prune:

```bash
python3 -c "import pyarrow.parquet as pq; f=pq.ParquetFile('roads_v1.2.0.parquet'); \
print('row_groups=', f.num_row_groups); \
print('has_geo=', b'geo' in f.metadata.metadata)"
# expect: row_groups= 12
# expect: has_geo= True
```

### 2. Inspect and validate a COG product

For raster, confirm the file is a valid COG — internal tiling plus overviews — because a plain GeoTIFF served over HTTP forces whole-file reads. `gdalinfo` reports the block layout and overview levels:

```bash
gdalinfo dem_v1.2.0.tif | grep -E "Block|Overviews|EPSG"
# Band 1 Block=512x512 Type=Float32
# Overviews: 4096x4096, 2048x2048, 1024x1024, 512x512
```

Then run the conformance check that the format actually mandates:

```bash
rio cogeo validate dem_v1.2.0.tif
# dem_v1.2.0.tif is a valid cloud optimized GeoTIFF
```

### 3. Prove the range-read access pattern for COG

The property that makes COG mesh-ready is the HTTP range read: a consumer fetches the header and a single tile without downloading the file. Fetch just the leading bytes that hold the IFD and tile index:

<svg viewBox="-1.7 -11.7 477.78 332.9" role="img" aria-labelledby="gpq-range-t gpq-range-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="gpq-range-t">How a COG range read fetches one viewport without downloading the file</title><desc id="gpq-range-d">A client asks for a viewport. It first requests the header byte range, which returns the internal tile grid and overview layout. From that it computes exactly which tile offsets intersect the viewport at the required overview level, and issues a second range request for just those bytes. The store returns a few hundred kilobytes rather than the whole scene. The final exchange notes what breaks the pattern: a GeoTIFF written without internal tiling has no offsets to compute, so the same viewport request degrades to fetching the entire file.</desc><defs><marker id="gpq-range-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="gpq-range-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="gpq-range-a-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-violet)"/></marker><marker id="gpq-range-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="477.78" height="332.9" fill="var(--c-bg)"/><rect x="10" y="0" width="138.13" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="79.06" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Client</text><line x1="79.06" y1="44" x2="79.06" y2="310" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="168.13" y="0" width="138.13" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="237.19" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Object store</text><line x1="237.19" y1="44" x2="237.19" y2="310" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="326.25" y="0" width="138.13" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="395.32" y="24" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">COG</text><line x1="395.32" y1="44" x2="395.32" y2="310" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="83.06" y1="62" x2="233.19" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#gpq-range-a-brand)"/><text x="158.13" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">GET bytes=0-16384</text><line x1="233.19" y1="102" x2="83.06" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" stroke-dasharray="5 4" marker-end="url(#gpq-range-a-ok)"/><text x="158.13" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">tile grid + overviews</text><line x1="83.06" y1="142" x2="391.32" y2="142" stroke="var(--c-violet)" stroke-width="1.7" fill="none" marker-end="url(#gpq-range-a-accent)"/><text x="237.19" y="134" font-size="9.4" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">compute intersecting offsets</text><line x1="83.06" y1="182" x2="233.19" y2="182" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#gpq-range-a-brand)"/><text x="158.13" y="174" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">GET the intersecting ranges</text><line x1="233.19" y1="222" x2="83.06" y2="222" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#gpq-range-a-ok)"/><text x="158.13" y="214" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">~400 KB, not the scene</text><line x1="83.06" y1="262" x2="233.19" y2="262" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#gpq-range-a-bad)"/><text x="158.13" y="254" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">untiled GeoTIFF → whole file</text><text x="158.13" y="276" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">no offsets to compute</text></svg>


```bash
curl -s -r 0-16383 \
  https://cdn.geo-mesh.example/dem_v1.2.0.tif -o cog_header.bin
# Server must answer 206 Partial Content, not 200 OK
curl -s -o /dev/null -w "%{http_code} %{size_download}\n" \
  -r 0-16383 https://cdn.geo-mesh.example/dem_v1.2.0.tif
# expect: 206 16384
```

Confirm GDAL can then read a window remotely over `/vsicurl/` without pulling the whole raster:

```bash
gdalinfo /vsicurl/https://cdn.geo-mesh.example/dem_v1.2.0.tif | grep "Size is"
# Size is 8192, 8192   (read from the header alone, no full download)
```

### 4. Apply the decision and record the format in the catalog

Use the table below to pick the format, then declare it in the STAC asset `type` so consumers negotiate the right reader. This is the same catalog envelope described in [Best Practices for Spatial Metadata Catalogs](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/best-practices-for-spatial-metadata-catalogs/).

<svg viewBox="-79.48 -11.4 410.88 366.2" role="img" aria-labelledby="gpq-cog-fit-t gpq-cog-fit-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="gpq-cog-fit-t">Where each format lands against read size and data model</title><desc id="gpq-cog-fit-d">A two-axis map. The horizontal axis runs from many small reads to few large reads; the vertical axis from raster to vector data models. Cloud Optimized GeoTIFF sits low and left: raster, served by many small HTTP range reads against an internal tile grid. GeoParquet sits high and right: vector, read in few large column-selective scans. Vector tiles sit low and high — vector data delivered as many small reads — and a plain GeoTIFF sits low and far right as the anti-pattern, a raster that must be fetched whole because it has no internal tiling to range-read.</desc><rect x="-79.48" y="-11.4" width="410.88" height="366.2" fill="var(--c-bg)"/><rect x="0" y="0" width="320" height="320" rx="10" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1.4"/><line x1="160" y1="6" x2="160" y2="314" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="5 5"/><line x1="6" y1="160" x2="314" y2="160" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="5 5"/><text x="160" y="342" font-size="10" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">access shape</text><text x="6" y="342" font-size="9.2" fill="var(--c-text-soft)">many small reads</text><text x="314" y="342" font-size="9.2" fill="var(--c-text-soft)" text-anchor="end">few large reads</text><text x="-14" y="314" font-size="9.2" fill="var(--c-text-soft)" text-anchor="end">raster</text><text x="-14" y="12" font-size="9.2" fill="var(--c-text-soft)" text-anchor="end">vector</text><text x="-14" y="164" font-size="10" fill="var(--c-text-soft)" text-anchor="end" font-weight="650">data model</text><rect x="42.69" y="243" width="42.62" height="26" rx="13" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.6"/><text x="64" y="260" font-size="10" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">COG</text><rect x="217.2" y="44.6" width="77.6" height="26" rx="13" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.6"/><text x="256" y="61.6" font-size="10" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">GeoParquet</text><rect x="18.43" y="51" width="78.35" height="26" rx="13" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.6"/><text x="57.6" y="68" font-size="10" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Vector tiles</text><rect x="215.33" y="249.4" width="94.14" height="26" rx="13" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.6"/><text x="262.4" y="266.4" font-size="10" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Plain GeoTIFF</text></svg>


| If the product is… | Access need | Choose | STAC asset type |
|---|---|---|---|
| Discrete features (roads, parcels) | Attribute filter + spatial bbox | GeoParquet | `application/vnd.apache.parquet` |
| Wide attribute tables joined by key | Column projection, aggregation | GeoParquet | `application/vnd.apache.parquet` |
| Continuous surface (DEM, NDVI) | Windowed pixel reads, zoom | COG | `image/tiff; application=geotiff; profile=cloud-optimized` |
| Multispectral imagery scenes | Overview pyramids for preview | COG | `image/tiff; application=geotiff; profile=cloud-optimized` |
| Mixed feature + raster product | Both | Publish two assets, one per format | both of the above |

Because CRS travels differently in each format — PROJJSON for GeoParquet, embedded SRS tags for COG — pin the projection at the product boundary rather than reprojecting on read, as covered in [Standardizing on EPSG:4326 Across Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/standardizing-on-epsg-4326-across-domains/).

## Configuration Reference

| Format | Key setting | Recommended value | Why it matters |
|--------|-------------|-------------------|----------------|
| GeoParquet | `ROW_GROUP_SIZE` | 50000–150000 rows | Sets predicate-pushdown granularity; too small inflates metadata, too large defeats pruning |
| GeoParquet | `COMPRESSION` | `ZSTD` | Best ratio/speed balance for columnar geometry |
| GeoParquet | `GEOMETRY_ENCODING` | `WKB` | Widest cross-tool interoperability |
| GeoParquet | partition keys | Hive dirs on `region=` / `date=` | Enables directory-level pruning before row groups |
| COG | `BLOCKSIZE` | `512` | Tile size for range reads; 256–512 balances request count and payload |
| COG | `OVERVIEW_RESAMPLING` | `average` (continuous) / `nearest` (categorical) | Wrong choice corrupts previews of classified rasters |
| COG | `COMPRESS` | `DEFLATE` or `ZSTD` | Keeps tiles independently decodable for range reads |
| COG | `PREDICTOR` | `2` (int) / `3` (float) | Improves compression without breaking tiling |

## Common Failure Modes & Fixes

**Symptom:** `curl -r` against the COG returns `200 OK` and the full file size, not `206`.
**Root cause:** the object store or CDN in front of it does not honor `Range` headers, so every "windowed" read downloads the whole raster.
**Fix:** enable range support on the bucket/CDN and re-test with the step 3 command; confirm the response is `206 Partial Content` before advertising the asset.

**Symptom:** `rio cogeo validate` reports "not a valid cloud optimized GeoTIFF."
**Root cause:** the file has no internal tiling or no overviews — it is a striped GeoTIFF that happens to sit in object storage.
**Fix:** rewrite it with `rio cogeo create -p deflate --overview-resampling average in.tif out.tif` and re-validate.

**Symptom:** GeoParquet reads scan every row group despite a bbox filter.
**Root cause:** the writer produced a single giant row group, or geometry bbox statistics were not written, so there is nothing to prune on.
**Fix:** rewrite with a bounded `ROW_GROUP_SIZE` and a spatially sorted order (e.g. Hilbert curve) so row-group bboxes are tight, then confirm `num_row_groups` > 1.

**Symptom:** consumers report the vector product is in the wrong projection.
**Root cause:** the `geo` PROJJSON metadata was stripped during a copy, so readers fall back to assuming `EPSG:4326`.
**Fix:** rewrite with `ogr2ogr -f Parquet -a_srs EPSG:4326 out.parquet in.parquet` and verify `ogrinfo -so` reports the SRS WKT.

## FAQ

### Can a single product be published as both GeoParquet and COG?

Yes, when the product genuinely has both a vector and a raster representation — for example a flood-risk product with a polygon hazard layer and a depth-grid raster. Publish two assets under one catalog item, each with its own `type`, so a consumer selects the representation that fits its access pattern rather than converting on the fly.

### Why not just serve GeoJSON or a plain GeoTIFF over HTTP?

Neither supports partial reads at scale. GeoJSON has no row groups, so any filter reads the whole file; a striped GeoTIFF has no internal tiling, so any window read pulls the whole raster. GeoParquet and COG exist precisely to make bbox and column filters cheap over object storage.

### How does CRS handling differ between the two formats in practice?

GeoParquet records the CRS as PROJJSON inside the `geo` file metadata and, per the GeoParquet spec, defaults to `EPSG:4326` when absent. COG embeds the CRS in GeoTIFF SRS tags read by GDAL. Because the carrier differs, validate CRS with `ogrinfo -so` for GeoParquet and `gdalinfo` for COG rather than assuming a shared mechanism.

### Does GeoParquet replace PostGIS for a vector domain?

No. GeoParquet is a distribution and analytics format for immutable, versioned snapshots read by many consumers; PostGIS remains the transactional engine behind a domain. Export a versioned GeoParquet product from PostGIS at publish time, and let consumers query the snapshot without loading the operational database.

### What decides the format when a product has both a map client and an analytical consumer?

Publish both ports from one materialization rather than compromising on one format. The two access shapes are genuinely incompatible — a map client wants many small viewport-bounded reads with low latency, an analytical consumer wants few large column-selective reads — and any single format that serves both serves both badly. The constraint that matters is that both ports derive from the same materialization of the same product version, so the two consumers never disagree about what `v1.2.0-crs:EPSG:4326-res:10m` contains. The catalog entry then advertises both ports against one version, and the maintenance cost is one extra publication step rather than a second pipeline.

## Related

- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — the parent concern that advertises whichever format you choose.
- [Best Practices for Spatial Metadata Catalogs](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/best-practices-for-spatial-metadata-catalogs/) — the catalog envelope that carries the asset `type`.
- [Standardizing on EPSG:4326 Across Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/standardizing-on-epsg-4326-across-domains/) — how CRS is pinned regardless of format carrier.
- [Implementing Product Thinking for Satellite Imagery Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/implementing-product-thinking-for-satellite-imagery-datasets/) — a COG-centric raster product pipeline end to end.
- [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/) — why format choice is a consumer contract, not a storage detail.

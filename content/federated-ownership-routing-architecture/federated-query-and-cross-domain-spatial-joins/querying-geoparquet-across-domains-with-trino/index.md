# Querying GeoParquet Across Domains with Trino

When a query spans more than two domains, or the sides sit in different storage technologies, a database-to-database foreign wrapper stops being the right shape. A federation engine reading each domain's published `GeoParquet` snapshot handles it — provided the snapshots are partitioned so the engine can prune, and the query is written so the engine's predicate pushdown reaches the file statistics rather than reading every row group. This guide sets that up, proves pruning from the query plan, and shows the layout decisions that decide whether a cross-domain join scans gigabytes or terabytes. It is the engine-based path described in [Federated Query and Cross-Domain Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | Trino ≥ 440 with the Hive connector and geospatial functions | `ST_*` functions are built in |
| Snapshots | Each domain publishes a `GeoParquet` snapshot port | The snapshot is the read surface, not the live store |
| CRS convention | Every snapshot written in `EPSG:4326` | Cross-domain joins declare this CRS |
| Layout | Snapshots partitioned by a spatial key and an observation window | Without partitions there is nothing to prune |
| Access roles | A read-only catalog role per consuming domain | Read access is per published product |
| Environment | `TRINO_URL`, `CATALOG` | Exported before running |

## Step-by-Step Implementation

### 1. Lay the snapshots out so pruning is possible

Partition pruning happens on directory structure; row-group skipping happens on column statistics. Both need to be designed in, and neither can be added retrospectively without rewriting.

```
# Published snapshot layout. Directory partitions prune whole files; the sort order
# inside each file makes the bbox column statistics tight enough to skip row groups.
s3://mesh-published/hydrology/flood_extents/
  version=v3.1.0-crs:EPSG:4326-res:10m/
    grid=33N/            # spatial partition — a UTM zone or a tile-pyramid subtree
      window=2026-08/    # temporal partition — the provider's reissue cadence
        part-0000.parquet
        part-0001.parquet
```

**Verify** the partitions are actually registered rather than merely present on disk:

```bash
trino --server "$TRINO_URL" --execute \
  "SELECT * FROM ${CATALOG}.hydrology.\"flood_extents\$partitions\" LIMIT 5"
```

### 2. Register the tables and confirm the geometry column is typed

A `GeoParquet` geometry column arrives as binary unless the connector is told what it is, and an untyped column defeats every spatial predicate.

```sql
-- register.sql — one external table per published product.
CREATE TABLE IF NOT EXISTS hive.mesh.flood_extents (
    feature_id   VARCHAR,
    severity     INTEGER,
    geom_wkb     VARBINARY,          -- GeoParquet stores WKB
    bbox_minx    DOUBLE,             -- flattened bbox columns carry the statistics
    bbox_miny    DOUBLE,
    bbox_maxx    DOUBLE,
    bbox_maxy    DOUBLE,
    version      VARCHAR,
    grid         VARCHAR,
    window       VARCHAR
)
WITH (
    external_location = 's3://mesh-published/hydrology/flood_extents/',
    format = 'PARQUET',
    partitioned_by = ARRAY['version', 'grid', 'window']
);
```

<svg viewBox="-8 -32.54 692.61 186.14" role="img" aria-labelledby="trino-bytes-t trino-bytes-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="trino-bytes-t">Bytes scanned for one bounded join, by which narrowing stages engaged</title><desc id="trino-bytes-d">Four configurations measured in gigabytes scanned, against a 256 gigabyte session ceiling. With both partition pruning and row-group skipping engaged, the join scans about 3 gigabytes. With partitions only, it scans 41. With flattened bbox columns present but rows unsorted, statistics are too loose to skip anything and it scans 180. With the predicate expressed only against the opaque geometry column, no statistics exist to compare against and the whole snapshot is read.</desc><rect x="-8" y="-32.54" width="692.61" height="186.14" fill="var(--c-bg)"/><text x="120.94" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">partitions + row groups</text><rect x="132.94" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="132.94" y="0" width="3.53" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="542.94" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">3 GB</text><text x="120.94" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">partitions only</text><rect x="132.94" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="132.94" y="38" width="48.24" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="542.94" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">41 GB</text><text x="120.94" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">bbox cols, unsorted rows</text><rect x="132.94" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="132.94" y="76" width="211.76" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="542.94" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">180 GB</text><text x="590.81" y="90.5" font-size="9" fill="var(--c-text-soft)">statistics too loose</text><text x="120.94" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">geometry predicate only</text><rect x="132.94" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="132.94" y="114" width="376.47" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="542.94" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">320 GB</text><text x="590.81" y="128.5" font-size="9" fill="var(--c-text-soft)">no usable statistics</text><line x1="434.11" y1="-10" x2="434.11" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="434.11" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">session ceiling</text></svg>


The flattened bbox columns are what make skipping work. Parquet keeps min/max statistics per row group for scalar columns and nothing usable for an opaque binary geometry, so a predicate expressed against `bbox_minx` and friends can skip row groups while one expressed only against the geometry cannot.

**Verify** the statistics exist and are tight:

```bash
trino --server "$TRINO_URL" --execute \
  "SHOW STATS FOR hive.mesh.flood_extents" | head -12
# The bbox columns must show distinct-value and range statistics, not nulls.
```

### 3. Write the join so both pruning stages engage

```sql
-- cross_domain_join.sql — partition pruning, row-group skipping, then exact predicate.
WITH bounds AS (
    SELECT ST_GeometryFromText('POLYGON((-1 50, 1 50, 1 52, -1 52, -1 50))') AS g,
           -1.0 AS minx, 50.0 AS miny, 1.0 AS maxx, 52.0 AS maxy
)
SELECT p.parcel_id, h.severity,
       ST_Area(ST_Intersection(
           ST_GeomFromBinary(p.geom_wkb), ST_GeomFromBinary(h.geom_wkb))) AS overlap
FROM hive.mesh.parcels p
JOIN hive.mesh.flood_extents h
  ON  p.bbox_minx <= h.bbox_maxx AND p.bbox_maxx >= h.bbox_minx
  AND p.bbox_miny <= h.bbox_maxy AND p.bbox_maxy >= h.bbox_miny
CROSS JOIN bounds b
-- Stage 1: partition pruning. Naming the partition columns skips whole directories.
WHERE p.version = 'v1.2.0-crs:EPSG:4326-res:10m'
  AND h.version = 'v3.1.0-crs:EPSG:4326-res:10m'
  AND p.grid = '33N' AND h.grid = '33N'
  AND h.window = '2026-08'
-- Stage 2: row-group skipping on scalar statistics.
  AND p.bbox_maxx >= b.minx AND p.bbox_minx <= b.maxx
  AND p.bbox_maxy >= b.miny AND p.bbox_miny <= b.maxy
  AND h.bbox_maxx >= b.minx AND h.bbox_minx <= b.maxx
  AND h.bbox_maxy >= b.miny AND h.bbox_miny <= b.maxy
-- Stage 3: the exact predicate, on what survived. Expensive, and now cheap to run.
  AND ST_Intersects(ST_GeomFromBinary(p.geom_wkb), b.g)
  AND ST_Intersects(ST_GeomFromBinary(h.geom_wkb), b.g)
  AND ST_Intersects(ST_GeomFromBinary(p.geom_wkb), ST_GeomFromBinary(h.geom_wkb));
```

<svg viewBox="-11.7 -11.7 555.93 221.4" role="img" aria-labelledby="trino-pruning-t trino-pruning-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="trino-pruning-t">Three stages of narrowing, and what each one needs to have been designed in</title><desc id="trino-pruning-d">Three stages read bottom to top. Directory partitioning by version, spatial grid and observation window skips whole files and needs the layout decided at write time. Row-group skipping on flattened bounding-box columns needs those scalar columns to exist and the rows to be sorted within each file. The exact geometry predicate then runs on what survived. The annotations record what each stage cannot be given retrospectively: partitioning and sort order are writer decisions, and retrofitting either means rewriting the snapshot.</desc><rect x="-11.7" y="-11.7" width="555.93" height="221.4" fill="var(--c-bg)"/><rect x="0" y="0" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-green-text)" font-weight="700">Exact geometry predicate</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">ST_Intersects on survivors</text><line x1="438" y1="29" x2="456" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="32.5" font-size="9.6" fill="var(--c-text-soft)">query-time</text><rect x="0" y="70" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">Row-group skipping</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">flattened bbox statistics</text><line x1="438" y1="99" x2="456" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="102.5" font-size="9.6" fill="var(--c-text-soft)">needs sort order</text><rect x="0" y="140" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">Partition pruning</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">version · grid · window</text><line x1="438" y1="169" x2="456" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="172.5" font-size="9.6" fill="var(--c-text-soft)">needs layout</text></svg>


**Verify** that both pruning stages engaged, by reading the bytes scanned rather than the wall time:

```bash
trino --server "$TRINO_URL" --execute "EXPLAIN ANALYZE $(cat cross_domain_join.sql)" \
  | grep -E 'Input:|physicalInputBytes'
# Compare against the total snapshot size. Scanning a large fraction of it means
# the partition predicates did not match the actual partition column names.
```

### 4. Bound the query before it runs

An engine will happily attempt a join no amount of parallelism can finish. Session limits turn that into a fast, explicit refusal.

```sql
-- Session bounds, set per consuming role rather than per query, so a consumer
-- cannot opt out of them by omitting a clause.
SET SESSION query_max_scan_physical_bytes = '256GB';
SET SESSION query_max_execution_time      = '30m';
SET SESSION query_max_memory              = '64GB';
SET SESSION join_distribution_type        = 'AUTOMATIC';
-- Broadcast the smaller side rather than repartitioning both, where it fits.
SET SESSION join_max_broadcast_table_size = '2GB';
```

## Configuration Reference

| Setting | Scope | Value | Effect |
| --- | --- | --- | --- |
| `partitioned_by` | Table | `version, grid, window` | The only mechanism that skips whole files |
| Flattened bbox columns | Schema | Four `DOUBLE` columns | Enables row-group skipping; geometry alone cannot |
| Sort order within file | Write time | By spatial key | Tightens the statistics; loose ones skip nothing |
| Row group size | Write time | 64–128 MB | Larger groups skip more coarsely |
| `query_max_scan_physical_bytes` | Session | `256GB` | Refuses a join that never had a bounded cost |
| `query_max_execution_time` | Session | `30m` | Frees the cluster from a runaway query |
| `join_max_broadcast_table_size` | Session | `2GB` | Broadcast beats repartition for a small side |


<svg viewBox="-11 -11.7 408.59 267.7" role="img" aria-labelledby="trino-vs-fdw-t trino-vs-fdw-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="trino-vs-fdw-t">Where an engine fits and where a foreign wrapper does</title><desc id="trino-vs-fdw-d">Five properties compared between a Trino-style federation engine reading published snapshots and a PostGIS foreign data wrapper joining live stores. The engine spans many domains and heterogeneous storage, parallelises across a cluster, and reads as of the last snapshot. The wrapper spans two PostGIS stores, reads live data with low latency, and needs no extra infrastructure. Most estates run both, with anything a consumer expects to be current on the wrapper and anything analytical on the engine.</desc><rect x="-11" y="-11.7" width="408.59" height="267.7" fill="var(--c-bg)"/><rect x="121.89" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="187.89" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Federation engine</text><rect x="253.89" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="319.89" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">PostGIS FDW</text><text x="109.89" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Domains spanned</text><line x1="0" y1="85" x2="385.89" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="165.24" y="55" width="45.28" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="187.89" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">many</text><text x="319.89" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">two</text><text x="109.89" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Storage kinds</text><line x1="0" y1="125" x2="385.89" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="143.43" y="95" width="88.91" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="187.89" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">heterogeneous</text><text x="319.89" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">PostGIS only</text><text x="109.89" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Data freshness</text><line x1="0" y1="165" x2="385.89" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="145.92" y="135" width="83.93" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="187.89" y="149.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">last snapshot</text><rect x="301.14" y="135" width="37.49" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="319.89" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">live</text><text x="109.89" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Extra infrastructure</text><line x1="0" y1="205" x2="385.89" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="157.35" y="175" width="61.07" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="187.89" y="189.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">a cluster</text><rect x="298.96" y="175" width="41.85" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="319.89" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">none</text><text x="109.89" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Right for</text><line x1="0" y1="245" x2="385.89" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="187.89" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">analytical breadth</text><text x="319.89" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">tight, frequent joins</text></svg>

## Common Failure Modes & Fixes

**The query scans the entire snapshot despite a bbox predicate.**
Root cause: the predicate is expressed only against the geometry column, which has no usable Parquet statistics. Fix: add the flattened bbox columns and predicate on them; the geometry predicate stays for exactness, not for skipping.

**Partition pruning does not engage.**
Root cause: the predicate uses a computed value or a join-derived value for a partition column, which the engine cannot evaluate at planning time. Fix: supply partition values as literals; resolve them in the client before submitting.

**Row-group skipping is ineffective even with bbox columns.**
Root cause: rows are unsorted within each file, so every row group's bbox range spans the whole partition and none can be skipped. Fix: sort by a spatial key at write time; this is a writer change, not a query change.

**The join succeeds and returns nothing.**
Root cause: the two snapshots are in different CRS. The bbox comparisons operate on numbers that do not overlap and the engine reports an empty result rather than an error. Fix: assert the CRS on both sides from the catalog before submitting.

**Memory exhaustion on a join that used to work.**
Root cause: one side grew past the broadcast threshold, so the engine switched to repartitioning both sides. Fix: expected behaviour — either tighten the extent so the small side stays small, or accept the repartition and raise the memory bound deliberately.

## FAQ

### Why store flattened bbox columns when the geometry already has one?

Because Parquet's column statistics only work on scalar types. A geometry column is stored as opaque binary, so its row-group statistics carry nothing an engine can compare a predicate against — meaning every row group must be read and decoded before anything can be filtered. Four `DOUBLE` columns carrying the feature's envelope give the engine exactly what it needs to skip a row group without decoding a single geometry. The redundancy costs a few bytes per feature and routinely reduces bytes scanned by an order of magnitude.

### Should domains publish snapshots specifically for federation?

They should publish a snapshot port, and federation should read it — but the snapshot is a general-purpose analytical port, not a federation-specific artifact. Building a separate copy for the query engine creates a second thing that can disagree with the first, and consumers eventually discover the two answers differ. The requirement federation adds is on *layout* rather than content: partition by a spatial key and a window, sort within files, and carry the flattened bbox. Those help every analytical consumer, not only the federation engine.

### How does this compare with a foreign data wrapper?

They suit different shapes. A wrapper joins two live PostGIS stores with low latency and modest setup, and it is the right tool for a frequent, tight, two-domain join. An engine reads published snapshots across many domains and many storage technologies, parallelises across a cluster, and handles analytical breadth — at the cost of reading data as of the last snapshot rather than live. Most estates end up with both, and the useful rule is that anything a consumer expects to be current belongs on the wrapper or on a live port, while anything analytical belongs on the engine.

### What freshness should a consumer expect from a snapshot join?

Whatever each side's snapshot cadence provides, which is why per-side provenance is mandatory in the result. A join reading a daily hydrology snapshot and a quarterly cadastral one produces an answer whose sides were materialized weeks apart, and no amount of engine capability changes that. The consumer needs the materialization timestamp of both sides to judge it, and a consumer who needs tighter agreement needs either a live port or a coordinated publish — not a faster query.

## Related

- [Federated Query and Cross-Domain Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/) — the parent topic and the freshness-skew discipline
- [Pushing Spatial Predicates Down with PostGIS FDW](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/pushing-spatial-predicates-down-with-postgis-fdw/) — the live, two-domain alternative
- [GeoParquet vs Cloud Optimized GeoTIFF for Mesh Distribution](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/geoparquet-vs-cloud-optimized-geotiff-for-mesh-distribution/) — why the snapshot port is columnar

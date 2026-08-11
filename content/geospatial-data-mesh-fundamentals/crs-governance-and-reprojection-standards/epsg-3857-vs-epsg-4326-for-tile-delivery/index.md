# EPSG:3857 vs EPSG:4326 for Tile Delivery

The two CRS are not competitors: one is how a spatial estate stores data and the other is how it delivers tiles, and a domain that confuses the roles ends up either reprojecting on every request or shipping a tile grid its consumers' clients cannot use. This guide sets out which belongs where, what each costs at the delivery boundary, and how to serve both without keeping two copies of the data. It applies the CRS conventions from [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) to the tile path described in [Edge Caching and Tile Delivery Topology](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/edge-caching-and-tile-delivery-topology/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | PostGIS ≥ 3.3, `tippecanoe` or an equivalent tiler, `ogrinfo` | `ST_AsMVT` does the projection at query time |
| Storage | Canonical storage in `EPSG:4326` | Delivery CRS is a port concern, not a storage one |
| Matrix sets | `WebMercatorQuad` (3857) and `WorldCRS84Quad` (4326) | Both are OGC-registered |
| Access roles | `domain-owner` declares the published matrix sets | It is a contract decision |
| Environment | `PRODUCT`, `PG_DSN` | Exported before running |

## Step-by-Step Implementation

### 1. Decide from the consumer, not from the data

| Consumer | Expects | Matrix set | Why |
| --- | --- | --- | --- |
| Web map client | Web Mercator | `WebMercatorQuad` | Every major web mapping library assumes it |
| Desktop GIS | Either; usually geographic | `WorldCRS84Quad` | No Mercator assumption; polar data is usable |
| Polar or high-latitude work | Neither | A polar matrix set | Mercator is undefined beyond ±85.05° |
| Analytical consumer | No tiles at all | — | A snapshot port, not a tile port |

The high-latitude row is a genuine constraint rather than a preference: `EPSG:3857` is mathematically undefined outside roughly ±85.05° latitude, so a domain publishing Arctic or Antarctic coverage cannot serve it through a Web Mercator pyramid at all.

<svg viewBox="-11 -11.7 563.34 187.7" role="img" aria-labelledby="crs-roles-t crs-roles-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="crs-roles-t">Three CRS, three roles, and what each is wrong for</title><desc id="crs-roles-d">Three coordinate reference systems against their coverage, their suitability for direct measurement, and the role each should hold. EPSG:4326 covers the globe, is wrong for direct distance and area because its units are degrees, and is the canonical storage CRS. EPSG:3857 covers to about 85 degrees, distorts area badly away from the equator, and is a tile delivery CRS only. A UTM zone gives true metres and covers one zone, which makes it right inside a survey domain and unusable estate-wide.</desc><rect x="-11" y="-11.7" width="563.34" height="187.7" fill="var(--c-bg)"/><rect x="120" y="0" width="140.21" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="190.11" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Coverage</text><rect x="260.21" y="0" width="140.21" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="330.32" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Direct measurement</text><rect x="400.43" y="0" width="140.21" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="470.53" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Role</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">EPSG:4326</text><line x1="0" y1="85" x2="540.64" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="165.65" y="55" width="48.92" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="190.11" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">global</text><rect x="282.96" y="55" width="94.73" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="330.32" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">wrong — degrees</text><rect x="423.95" y="55" width="93.17" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="470.53" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">canonical store</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">EPSG:3857</text><line x1="0" y1="125" x2="540.64" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="163.1" y="95" width="54.01" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="190.11" y="109.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">to ±85°</text><rect x="299.47" y="95" width="61.69" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="330.32" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">distorted</text><text x="470.53" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">tile delivery</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">EPSG:32633</text><line x1="0" y1="165" x2="540.64" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="159.16" y="135" width="61.9" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="190.11" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">one zone</text><rect x="293.45" y="135" width="73.74" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="330.32" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">true metres</text><text x="470.53" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">survey domain</text></svg>


### 2. Serve Web Mercator tiles from geographic storage

`ST_AsMVT` projects at query time, so a single `EPSG:4326` store serves a `EPSG:3857` pyramid without a second copy.

```sql
-- mvt_tile.sql — a WebMercatorQuad tile, from EPSG:4326 storage.
-- Parameters: :z, :x, :y (integers)
WITH bounds AS (
    -- The tile's envelope in EPSG:3857, then back to 4326 for the indexed lookup.
    SELECT ST_TileEnvelope(:z, :x, :y)                       AS env_3857,
           ST_Transform(ST_TileEnvelope(:z, :x, :y), 4326)   AS env_4326
),
src AS (
    SELECT f.feature_id, f.attrs,
           -- Project only the features that survive the indexed 4326 filter.
           ST_AsMVTGeom(
               ST_Transform(f.geom, 3857),
               b.env_3857,
               4096,      -- tile extent in integer units
               64,        -- buffer, so features crossing the edge render cleanly
               true       -- clip to the tile
           ) AS geom
    FROM product_features f, bounds b
    -- && against the 4326 envelope uses the GiST index; transforming the COLUMN
    -- instead would make the index unreachable and scan the table.
    WHERE f.product = :'product' AND f.geom && b.env_4326
)
SELECT ST_AsMVT(src, 'features', 4096, 'geom') FROM src WHERE geom IS NOT NULL;
```

<svg viewBox="-1.7 -11.7 674.47 292.9" role="img" aria-labelledby="crs-mvt-t crs-mvt-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="crs-mvt-t">Serving Web Mercator tiles from geographic storage, without a second copy</title><desc id="crs-mvt-d">A tile request arrives for a WebMercatorQuad coordinate. The service computes the tile envelope in EPSG:3857 and transforms that envelope — not the geometry column — into EPSG:4326, so the indexed lookup remains reachable. PostGIS returns only the features intersecting it, which are then projected into 3857 and encoded as MVT. The final exchange records the mistake that defeats this: transforming the column instead of the envelope makes the GiST index unusable and turns a millisecond lookup into a table scan.</desc><defs><marker id="crs-mvt-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="crs-mvt-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="crs-mvt-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="674.47" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="203.69" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="111.84" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Client</text><line x1="111.84" y1="44" x2="111.84" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="233.69" y="0" width="203.69" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="335.53" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Tile service</text><line x1="335.53" y1="44" x2="335.53" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="457.38" y="0" width="203.69" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="559.22" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">PostGIS (4326)</text><line x1="559.22" y1="44" x2="559.22" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="115.84" y1="62" x2="331.53" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#crs-mvt-a-brand)"/><text x="223.69" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">GET z/x/y, WebMercatorQuad</text><line x1="339.53" y1="102" x2="331.53" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#crs-mvt-a-ok)"/><text x="335.53" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">envelope → EPSG:4326</text><line x1="339.53" y1="142" x2="555.22" y2="142" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#crs-mvt-a-ok)"/><text x="447.38" y="134" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">geom &amp;&amp; envelope — index used</text><line x1="555.22" y1="182" x2="339.53" y2="182" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#crs-mvt-a-ok)"/><text x="447.38" y="174" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">intersecting features only</text><line x1="339.53" y1="222" x2="555.22" y2="222" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#crs-mvt-a-bad)"/><text x="447.38" y="214" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">ST_Transform(geom,…) instead → seq scan</text></svg>


**Verify** the index is reachable — the difference between a tile served in milliseconds and one that scans the layer:

```bash
psql "$PG_DSN" -c "EXPLAIN (ANALYZE) $(cat mvt_tile.sql)" | grep -E 'Index Scan|Seq Scan'
# "Index Scan using ..._geom_idx" is correct. "Seq Scan" means the filter transformed
# the column rather than the envelope.
```

### 3. Publish both matrix sets where consumers need both

```yaml
# product.yaml — two tile ports from one materialization.
spec:
  storage:
    crs: "EPSG:4326"                 # one canonical store
  ports:
    - type: tiles
      matrixSet: WebMercatorQuad     # EPSG:3857 — web clients
      zoom: { min: 6, max: 16 }
    - type: tiles
      matrixSet: WorldCRS84Quad      # EPSG:4326 — desktop GIS, polar-safe
      zoom: { min: 4, max: 14 }
```

**Verify** that the matrix set is part of the cache key, or the two pyramids will overwrite each other — they share `z/x/y` coordinates and are entirely different tiles:

<svg viewBox="-11.7 -12 538.18 224.9" role="img" aria-labelledby="crs-ports-t crs-ports-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="crs-ports-t">Two matrix sets from one materialization, kept apart by the cache key</title><desc id="crs-ports-d">A single EPSG:4326 store serves two tile ports. The WebMercatorQuad pyramid serves web clients and is undefined beyond about 85 degrees latitude. The WorldCRS84Quad pyramid serves desktop GIS and remains usable at all latitudes. Both derive from the same materialization, so the two consumers never disagree about a version. The rail records the failure that follows if the matrix set is left out of the cache key: the two pyramids share z, x and y coordinates and overwrite each other.</desc><defs><marker id="crs-ports-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="crs-ports-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="538.18" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="131.28" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="65.64" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">EPSG:4326 store</text><text x="65.64" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">one materialization</text><rect x="195.32" y="0" width="138.43" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="264.54" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">WebMercatorQuad</text><text x="264.54" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">web clients</text><rect x="379.75" y="0" width="134.72" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="447.12" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">WorldCRS84Quad</text><text x="447.12" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">polar-safe</text><line x1="135.28" y1="33" x2="191.32" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#crs-ports-a-muted)"/><text x="163.3" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">projected</text><line x1="337.75" y1="33" x2="375.75" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#crs-ports-a-muted)"/><text x="356.75" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">and</text><line x1="264.54" y1="66" x2="264.54" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="270.54" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">matrix set not in key</text><line x1="264.54" y1="168" x2="297.04" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#crs-ports-a-warn)"/><rect x="303.04" y="135" width="211.44" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="408.76" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Pyramids overwrite each other</text><text x="408.76" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">same z/x/y, different tiles</text></svg>


```bash
a=$(curl -sS "https://$TILE_HOST/$PRODUCT/WebMercatorQuad/8/128/85.mvt" | sha256sum)
b=$(curl -sS "https://$TILE_HOST/$PRODUCT/WorldCRS84Quad/8/128/85.mvt" | sha256sum)
[ "$a" != "$b" ] && echo "matrix sets are distinguished" || echo "CONTAMINATION"
```

### 4. Measure what the projection actually costs

```bash
# Projection at query time is cheap relative to the spatial filter, but measure it
# rather than assuming — it scales with feature count, not with tile count.
psql "$PG_DSN" -c "\timing on" -c "$(cat mvt_tile.sql)" > /dev/null
```

## Configuration Reference

| Parameter | Value | Effect |
| --- | --- | --- |
| Storage CRS | `EPSG:4326` | One canonical copy; interchange everywhere |
| `WebMercatorQuad` | `EPSG:3857` | Web clients; undefined beyond ±85.05° |
| `WorldCRS84Quad` | `EPSG:4326` | Desktop GIS; usable at all latitudes |
| MVT extent | `4096` | Integer tile units; standard for vector tiles |
| MVT buffer | `64` | Features crossing the tile edge render without seams |
| Filter envelope | Transformed to `4326` | Keeps the GiST index reachable |
| Cache key | Includes matrix set | Two pyramids share `z/x/y` and must not collide |

## Common Failure Modes & Fixes

**Tiles are correct and the query scans the whole table.**
Root cause: the filter transforms the geometry column rather than the tile envelope, so the index cannot be used. Fix: transform the envelope into the column's CRS, as above.

**Features are clipped visibly at tile boundaries.**
Root cause: `ST_AsMVTGeom` buffer of zero, so a feature crossing the edge is cut exactly at it and the two halves do not join. Fix: a buffer of 64 units; the renderer discards the overlap.

**Nothing renders above about 85° latitude.**
Root cause: `EPSG:3857` is undefined there — this is not a bug. Fix: publish a polar matrix set for high-latitude coverage, and state the Web Mercator port's latitude limit in the contract.

**Distances or areas computed from delivered tiles are wrong.**
Root cause: measuring in `EPSG:3857`, where scale distortion grows with latitude and area is badly wrong away from the equator. Fix: measurement belongs against the `EPSG:4326` store using `geography`, never against a delivery pyramid.

**The two matrix sets return each other's tiles.**
Root cause: matrix set absent from the cache key. Fix: add it; the symptom is misaligned geometry at some zoom levels and not others, which makes it easy to misdiagnose as a tiler bug.

## FAQ

### Should a domain ever store data in EPSG:3857?

Only if every consumer is a web map and nothing ever measures anything, which is rarer than it sounds. Web Mercator's distortion makes area and distance computed directly in it wrong by a factor that grows with latitude, so any analytical use of the store produces quietly incorrect answers. Storing in `EPSG:4326` and projecting at delivery costs a small amount of query-time CPU and keeps the store correct for everything else. The one exception is a pre-rendered raster tile pyramid, which is delivery output rather than storage.

### Is projecting at query time expensive enough to matter?

Less than teams expect, because it scales with the features in the tile rather than with the tiles served, and the spatial filter that precedes it eliminates the vast majority of the layer first. In practice the dominant cost in a vector tile query is the indexed lookup and the MVT encoding, with the projection a small fraction of the total. Where profiling shows otherwise, the answer is usually a precomputed pyramid for the hot zoom levels rather than a second store in a different CRS.

### What about `EPSG:4326` tiles with a 2:1 root?

That is `WorldCRS84Quad`, and the two-tile root is exactly what makes it geographically honest: the world in degrees is twice as wide as it is tall. Web clients that hard-code a single square root tile will not handle it, which is precisely why it is a second port rather than a replacement. Desktop GIS and OGC-conformant clients handle it natively, and it remains usable at latitudes where Web Mercator does not exist.

### Does the delivery CRS belong in the product version identifier?

Only for the storage CRS, which is what the `-crs:` component records. Delivery matrix sets are port properties rather than artifact properties: the same materialization serves both pyramids, so encoding a delivery CRS in the version would imply two artifacts where there is one. The port declaration in the manifest is where a consumer looks to find which pyramids exist, and the cache key is where they are kept apart.

### Should a domain precompute both pyramids or render on demand?

Precompute the zoom levels demand actually reaches and render the rest on request, for both matrix sets. Precomputing a full pyramid to maximum zoom across a national extent generates enormous numbers of tiles that will never be requested, and doing it twice for two matrix sets doubles that waste. Measuring the observed zoom distribution and precomputing only down to where demand becomes sparse cuts pipeline cost and storage substantially with no consumer-visible difference, because the rare deep-zoom tile is rendered once on first request and cached thereafter.

### Does serving two matrix sets double the cache footprint?

It roughly doubles the objects for the extents both are actually requested over, which is usually far less than double overall — the two matrix sets typically serve different consumer populations with different areas of interest. The more important consideration is that both pyramids must be in the cache key, since they share `z/x/y` coordinates and would otherwise overwrite each other. Where cache capacity is genuinely constrained, the honest question is whether the second matrix set has consumers, and retiring an unused port is better than under-caching both.

## Related

- [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) — the parent topic and the CRS conventions
- [Edge Caching and Tile Delivery Topology](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/edge-caching-and-tile-delivery-topology/) — why the matrix set must be in the cache key
- [Standardizing on EPSG:4326 Across Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/standardizing-on-epsg-4326-across-domains/) — the canonical storage decision

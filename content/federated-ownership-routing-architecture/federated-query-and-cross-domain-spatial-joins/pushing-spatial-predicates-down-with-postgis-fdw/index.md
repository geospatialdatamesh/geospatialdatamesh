# Pushing Spatial Predicates Down with PostGIS FDW

A federated join either pushes its filter into each domain or pulls each domain's data across the network — and the difference is not a matter of degree. Pushdown turns a cross-domain join into two indexed local scans and a small final join; its absence turns the same query into a full table transfer that scales with the size of both datasets. The maddening part is that both produce correct results, so the failure is invisible until the query is slow enough to notice. This guide configures `postgres_fdw` so spatial predicates push down reliably, proves it from the plan, and shows the specific mistakes that silently disable it. It implements the pushdown discipline in [Federated Query and Cross-Domain Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | PostgreSQL ≥ 15 with `postgres_fdw`, PostGIS ≥ 3.3 both ends | Extension versions must match |
| CRS convention | Both sides stored in `EPSG:4326`; joins declared in that CRS | A mismatch returns zero rows silently |
| Indexes | GiST on every geometry column joined across the boundary | Without it there is nothing to push down to |
| Access roles | A read-only remote role scoped to the published product | FDW credentials are domain-boundary credentials |
| Statistics | `ANALYZE` run on foreign tables | The planner cannot cost what it has not sampled |
| Environment | `REMOTE_HOST`, `LOCAL_DSN` | Exported before running |

## Step-by-Step Implementation

### 1. Create the server and make PostGIS operators shippable

The single most important setting is `extensions`: without it the planner assumes PostGIS operators are unknown to the remote side and refuses to ship any predicate that uses them.

```sql
-- fdw_setup.sql — a foreign server whose PostGIS predicates actually push down.
CREATE EXTENSION IF NOT EXISTS postgres_fdw;

CREATE SERVER hydrology_domain
  FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (
    host 'hydrology-db.internal',
    port '5432',
    dbname 'hydrology',
    -- THE load-bearing option. Without it the planner treats every PostGIS
    -- operator as unshippable and pulls the whole table before filtering.
    extensions 'postgis',
    fetch_size '50000',              -- larger batches; the default 100 is far too small
    async_capable 'true'             -- lets two domains scan concurrently
  );

CREATE USER MAPPING FOR CURRENT_USER
  SERVER hydrology_domain
  OPTIONS (user 'federated_reader', password_required 'true');

IMPORT FOREIGN SCHEMA published
  LIMIT TO (flood_extents)
  FROM SERVER hydrology_domain
  INTO remote_hydrology;
```

<svg viewBox="-11.7 -12 711.85 224.9" role="img" aria-labelledby="fdw-setup-t fdw-setup-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fdw-setup-t">The four settings that decide whether an FDW join is usable</title><desc id="fdw-setup-d">Four configuration decisions in the order they take effect. The extensions option makes PostGIS operators shippable at all. A GiST index on both sides gives the shipped predicate something to use. A current ANALYZE gives the planner a realistic row estimate rather than the default placeholder. A fetch size well above the default of one hundred stops a large result crossing in thousands of round trips. Each of the first three drops onto a rail naming the specific pathology its omission produces.</desc><defs><marker id="fdw-setup-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="fdw-setup-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="711.85" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="156.05" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="78.03" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">extensions='postgis'</text><text x="78.03" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">operators shippable</text><rect x="202.05" y="0" width="125.98" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="265.04" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">GiST both sides</text><text x="265.04" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">something to use</text><rect x="374.03" y="0" width="136.45" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="442.26" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">ANALYZE current</text><text x="442.26" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">realistic estimate</text><rect x="556.48" y="0" width="131.68" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="622.31" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">fetch_size 50000</text><text x="622.31" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">fewer round trips</text><line x1="160.05" y1="33" x2="198.05" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fdw-setup-a-muted)"/><text x="179.05" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">then</text><line x1="332.03" y1="33" x2="370.03" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fdw-setup-a-muted)"/><text x="351.03" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">then</text><line x1="514.48" y1="33" x2="552.48" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#fdw-setup-a-muted)"/><text x="533.48" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">then</text><line x1="78.03" y1="66" x2="78.03" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="84.03" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → whole table crosses</text><line x1="265.04" y1="66" x2="265.04" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="271.04" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → remote seq scan</text><line x1="442.26" y1="66" x2="442.26" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="448.26" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">omit → nested loop</text><line x1="78.03" y1="168" x2="521.46" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#fdw-setup-a-warn)"/><rect x="527.46" y="135" width="160.69" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="607.81" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Correct, and unusable</text><text x="607.81" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">right answer, hours late</text></svg>


**Verify** that PostGIS is declared shippable, which is not visible anywhere except the server options:

```bash
psql "$LOCAL_DSN" -c "SELECT srvname, srvoptions FROM pg_foreign_server;" \
  | grep -q 'extensions=postgis' && echo "PostGIS operators are shippable"
```

### 2. Analyze the foreign table so the planner can cost it

An un-analyzed foreign table defaults to a tiny row estimate, which makes the planner choose a nested loop that fetches the remote table repeatedly.

```sql
-- Sampling a foreign table costs a scan; do it after import and on a schedule.
ANALYZE remote_hydrology.flood_extents;

-- Confirm the estimate is realistic rather than the default placeholder.
SELECT relname, reltuples::bigint AS estimated_rows
FROM pg_class
WHERE relname = 'flood_extents';
```

**Verify** the estimate is within an order of magnitude of the truth; a wildly low estimate is the classic cause of a plan that looks fine and runs for an hour:

```bash
psql "$LOCAL_DSN" -c "SELECT count(*) FROM remote_hydrology.flood_extents;"
```

### 3. Write the join so the predicate is shippable

Pushdown is defeated by anything the remote side cannot evaluate — a local function, a mismatched type, a reprojection applied to the remote column.

<svg viewBox="-11 -11.7 584.35 267.7" role="img" aria-labelledby="fdw-shippable-t fdw-shippable-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fdw-shippable-t">Which expressions ship to the remote domain and which do not</title><desc id="fdw-shippable-d">Five expression forms judged on whether postgres_fdw will ship them to the remote side. The bounding-box operator ships and is index-backed, which is the combination that matters. An exact intersects predicate ships when the extensions option is declared but is not index-backed, so it is better evaluated locally on survivors. A literal geometry constant ships as a constant. A function wrapping the remote geometry column does not ship, which silently defeats the whole arrangement. A local function call does not ship either and forces a fetch.</desc><rect x="-11" y="-11.7" width="584.35" height="267.7" fill="var(--c-bg)"/><rect x="165.65" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="231.65" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Ships</text><rect x="297.65" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="363.65" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Index-backed</text><rect x="429.65" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="495.65" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Use it</text><text x="153.65" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">geom &amp;&amp; constant</text><line x1="0" y1="85" x2="561.65" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="213.58" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="231.65" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="345.58" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="363.65" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="470.1" y="55" width="51.1" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="495.65" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">always</text><text x="153.65" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">ST_Intersects(geom, const)</text><line x1="0" y1="125" x2="561.65" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="213.58" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="231.65" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="348.44" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="363.65" y="109.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">no</text><text x="495.65" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">locally, on survivors</text><text x="153.65" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">geometry literal</text><line x1="0" y1="165" x2="561.65" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="213.58" y="135" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="231.65" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="363.65" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">n/a</text><text x="495.65" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">as a constant</text><text x="153.65" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">ST_Transform(geom, …)</text><line x1="0" y1="205" x2="561.65" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="216.44" y="175" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="231.65" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="348.44" y="175" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="363.65" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="437.64" y="175" width="116.02" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="495.65" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">never on the column</text><text x="153.65" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">local_fn(geom)</text><line x1="0" y1="245" x2="561.65" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="216.44" y="215" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="231.65" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="348.44" y="215" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="363.65" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="453.32" y="215" width="84.65" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="495.65" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">forces a fetch</text></svg>


```sql
-- federated_join.sql — a shippable predicate, both sides filtered remotely.
-- Parameters: :extent (WKT, EPSG:4326)
WITH bounds AS (
    -- The literal is evaluated locally and shipped as a constant. Correct.
    SELECT ST_GeomFromText(:'extent', 4326) AS g
)
SELECT p.parcel_id, h.severity,
       ST_Area(ST_Intersection(p.geom, h.geom)::geography) AS affected_m2
FROM local_cadastral.parcels p
JOIN remote_hydrology.flood_extents h
  -- && is the index-backed bounding-box operator and ships cleanly.
  ON p.geom && h.geom
 AND ST_Intersects(p.geom, h.geom)
CROSS JOIN bounds b
WHERE p.geom && b.g                -- pushes to the local index
  AND h.geom && b.g;               -- ships to the remote side as a constant predicate
```

**Verify** from the plan that the remote SQL carries the filter. This is the check that matters and the one most often skipped:

```bash
psql "$LOCAL_DSN" -c "EXPLAIN (ANALYZE, VERBOSE) $(cat federated_join.sql)" \
  | grep -A3 'Foreign Scan'
# The "Remote SQL" line MUST contain the geometry predicate. If it reads
# "SELECT ... FROM published.flood_extents" with no WHERE, nothing is pushed down.
```

### 4. Compare the two plans to quantify what pushdown buys

```bash
# Deliberately defeat pushdown by wrapping the remote column in a function, and
# compare. The difference is the argument for everything above.
psql "$LOCAL_DSN" <<'SQL'
\timing on
-- Shippable: the filter runs in the hydrology domain.
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM remote_hydrology.flood_extents h
WHERE h.geom && ST_GeomFromText('POLYGON((-1 50, 1 50, 1 52, -1 52, -1 50))', 4326);

-- Not shippable: ST_Transform on the remote column forces a full fetch.
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM remote_hydrology.flood_extents h
WHERE ST_Transform(h.geom, 3857) && ST_Transform(
  ST_GeomFromText('POLYGON((-1 50, 1 50, 1 52, -1 52, -1 50))', 4326), 3857);
SQL
```

<svg viewBox="-8 -32.54 711.68 186.14" role="img" aria-labelledby="fdw-extensions-t fdw-extensions-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="fdw-extensions-t">What the extensions option is worth: rows crossing the boundary, with and without it</title><desc id="fdw-extensions-d">Four measurements in thousands of rows crossing the domain boundary for one bounded join, against the 250 thousand candidate ceiling. With the extensions option declared, the remote filter runs in the hydrology domain and 12 thousand rows cross. Without it every PostGIS operator is treated as unshippable, the filter moves above the foreign scan, and the whole 4.1 million-row table crosses to be discarded locally. The middle bars show the same query with a stale row estimate and with a small fetch size, both of which degrade it without defeating pushdown.</desc><rect x="-8" y="-32.54" width="711.68" height="186.14" fill="var(--c-bg)"/><text x="104.3" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">extensions='postgis'</text><rect x="116.3" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="0" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="526.3" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">12k rows</text><text x="592.51" y="14.5" font-size="9" fill="var(--c-text-soft)">filtered remotely</text><text x="104.3" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">stale ANALYZE</text><rect x="116.3" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="38" width="3" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="526.3" y="52.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">12k rows</text><text x="592.51" y="52.5" font-size="9" fill="var(--c-text-soft)">nested loop, slow</text><text x="104.3" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">fetch_size=100</text><rect x="116.3" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="76" width="3" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="526.3" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">12k rows</text><text x="592.51" y="90.5" font-size="9" fill="var(--c-text-soft)">thousands of round trips</text><text x="104.3" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">no extensions option</text><rect x="116.3" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="114" width="364.44" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="526.3" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">4100k rows</text><text x="592.51" y="128.5" font-size="9" fill="var(--c-text-soft)">whole table crosses</text><line x1="138.52" y1="-10" x2="138.52" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="138.52" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">candidate ceiling</text></svg>


## Configuration Reference

| Option | Scope | Value | Effect |
| --- | --- | --- | --- |
| `extensions` | Server | `postgis` | Without it, no PostGIS predicate ships |
| `fetch_size` | Server | `50000` | The default of 100 makes large results crawl |
| `async_capable` | Server | `true` | Two foreign scans run concurrently |
| `use_remote_estimate` | Table | `true` | Planner asks the remote side for costs |
| `updatable` | Table | `false` | A federated read path must not write |
| GiST index | Both sides | Required | Pushdown with no index is a remote sequential scan |
| `ANALYZE` cadence | Maintenance | Weekly, and after bulk change | Stale statistics produce nested loops |

## Common Failure Modes & Fixes

**The plan shows a Foreign Scan with no WHERE in the remote SQL.**
Root cause: `extensions 'postgis'` missing from the server options. Fix: add it and re-plan; this single option is the difference between a filtered scan and a full table transfer.

**Pushdown works for `&&` and not for `ST_Intersects`.**
Root cause: expected and correct. The bounding-box operator is index-backed and cheap; the exact predicate is neither, and the planner is right to evaluate it locally on the survivors. Fix: nothing — write both, as the join above does, so the cheap one ships and the exact one filters what returns.

**A query that pushed down last month no longer does.**
Root cause: someone added a reprojection or a function around the remote geometry column. Fix: reproject the *constant* into the remote column's CRS instead; a literal transformed locally ships as a constant, a column transformed remotely does not.

**The join returns zero rows and no error.**
Root cause: the two sides are in different SRIDs, so their coordinate ranges do not overlap. Fix: assert both sides' SRID before joining; PostGIS raises on mismatched SRIDs for some operators and silently returns nothing for others.

**The plan is good and the query is still slow.**
Root cause: `fetch_size` at the default of 100, so a large result crosses the network in thousands of round trips. Fix: raise it; 50,000 is reasonable for geometry-bearing rows.

## FAQ

### Why does `extensions 'postgis'` matter so much?

Because `postgres_fdw` will only ship an expression to the remote side if it can prove the remote side understands it, and by default it assumes the remote server knows only built-in operators. Every PostGIS operator — `&&`, `ST_Intersects`, `ST_DWithin` — is provided by an extension, so without the declaration the planner classifies them all as unshippable and moves them into a local filter above the Foreign Scan. The result is correct and pathological: the entire remote table is fetched and then discarded. One option changes a full transfer into an indexed remote scan.

### Should the exact predicate push down too?

No, and wanting it to is usually a sign the join is structured wrongly. `ST_Intersects` on complex geometry is expensive and not index-backed; pushing it remote means paying that cost on every candidate row in the remote domain rather than on the small set that survived the bounding-box filter. The efficient shape is to ship the cheap indexed operator, return the candidates, and evaluate the exact predicate locally on a set that is typically orders of magnitude smaller. If the candidate set is not much smaller than the table, the bounding-box filter is not selective enough and the fix is a tighter extent.

### Is FDW the right tool for a federated mesh at all?

For PostGIS-to-PostGIS joins between a small number of domains, yes — it is simple, the pushdown is well understood, and it needs no additional infrastructure. It stops being right when the join spans more than a few domains, when the sides are in different storage technologies, or when the query engine needs to parallelise across many workers. At that point a dedicated federation engine reading each domain's published snapshot is the better shape, which is the subject of the Trino guide alongside this one. The two coexist comfortably: FDW for tight, frequent, two-domain joins; an engine for broad analytical work.

### How do FDW credentials interact with the zero-trust model?

The user mapping is a domain-boundary credential and should be treated as one: scoped to a read-only role, limited to the schema the producing domain publishes, and rotated on the same schedule as any other cross-domain credential. Importing a whole remote database rather than the published schema is the common mistake — it gives the consuming domain visibility into internals the boundary was meant to hide, and it means a producer's internal refactor can break a consumer. Import the published schema, `LIMIT TO` the specific products, and let the contract rather than the connection define what is visible.

## Related

- [Federated Query and Cross-Domain Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/) — the parent topic and the pushdown taxonomy
- [Querying GeoParquet Across Domains with Trino](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/querying-geoparquet-across-domains-with-trino/) — the engine-based alternative for broad joins
- [Bounding Cross-Domain Join Cost with Query Budgets](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/bounding-cross-domain-join-cost-with-query-budgets/) — refusing the joins that cannot be bounded

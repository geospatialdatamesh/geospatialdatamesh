# Checking Registry-Wide Extent Overlap

Schema validation and containment policy both look at one manifest, and both will happily approve an extent that already belongs to another domain. Because the extent is what resolves ownership, two products claiming the same region make routing non-deterministic — which domain answers depends on evaluation order, and the answer can change between deployments with nothing in either manifest having changed. This guide adds the gate that only a registry-wide check can provide: index every declared extent, test a candidate against all of them, and reject an intersection with the conflicting product named. It closes the gap identified in [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), and it is the precondition for the widening described in [Defining Scoping Rules for Enterprise Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/defining-scoping-rules-for-enterprise-spatial-products/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | PostGIS ≥ 3.3, `python3` ≥ 3.11, the registry API | The registry needs a spatial index of its own |
| CRS convention | Every declared extent stored in `EPSG:4326` | Comparing across SRIDs returns nothing |
| Registry | One row per published product with its coverage geometry | Not the bounding box — the coverage |
| Access roles | Registry service applies the gate; nobody bypasses it | An advisory overlap check is not a gate |
| Environment | `REGISTRY_DSN`, `CANDIDATE_MANIFEST` | Exported before running |

## Step-by-Step Implementation

### 1. Index the registry's declared extents

An overlap check that scans every product linearly becomes the slowest part of registration once an estate has a few hundred products.

```sql
-- registry_schema.sql — declared coverage, spatially indexed.
CREATE TABLE IF NOT EXISTS product_coverage (
    product_id   TEXT PRIMARY KEY,
    domain       TEXT NOT NULL,
    layer        TEXT NOT NULL,
    coverage     geometry(MultiPolygon, 4326) NOT NULL,
    declared_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The whole point of the index: candidate checks become sub-linear.
CREATE INDEX IF NOT EXISTS product_coverage_gix
    ON product_coverage USING GIST (coverage);

-- Two products in the same layer must not overlap; different layers legitimately may.
CREATE INDEX IF NOT EXISTS product_coverage_layer_idx
    ON product_coverage (layer);
```

<svg viewBox="-11 -11.7 461.17 227.7" role="img" aria-labelledby="ovl-scope-t ovl-scope-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="ovl-scope-t">What counts as a conflict, and what legitimately co-locates</title><desc id="ovl-scope-d">Four pairings against whether they conflict and why. Two parcels products covering one city conflict, because both claim to be the authoritative source for the same thing in the same place. A parcels product and a flood-extents product covering the same city do not, because they answer different questions and the routing plane resolves by layer as well as extent. Two versions of one product do not conflict, because version resolution precedes ownership resolution. Two adjacent parcels products sharing a boundary do not.</desc><rect x="-11" y="-11.7" width="461.17" height="227.7" fill="var(--c-bg)"/><rect x="174.47" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="240.47" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Conflicts</text><rect x="306.47" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="372.47" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Because</text><text x="162.47" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">two parcels products, one city</text><line x1="0" y1="85" x2="438.47" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="222.4" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="240.47" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">yes</text><text x="372.47" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">both claim authority</text><text x="162.47" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">parcels + flood extents</text><line x1="0" y1="125" x2="438.47" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="225.26" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="240.47" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">no</text><text x="372.47" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">different layers</text><text x="162.47" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">two versions of one product</text><line x1="0" y1="165" x2="438.47" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="225.26" y="135" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="240.47" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">no</text><text x="372.47" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">version resolves first</text><text x="162.47" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">adjacent parcels products</text><line x1="0" y1="205" x2="438.47" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="225.26" y="175" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="240.47" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">no</text><text x="372.47" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">zero-area intersection</text></svg>


The layer distinction is load-bearing. A parcels product and a flood-extents product covering the same city do not conflict — they answer different questions. Two *parcels* products covering it do.

**Verify** the index is used rather than merely present:

```bash
psql "$REGISTRY_DSN" -c "EXPLAIN ANALYZE
  SELECT product_id FROM product_coverage
  WHERE layer = 'parcels'
    AND coverage && ST_GeomFromText('POLYGON((-1 50,1 50,1 52,-1 52,-1 50))', 4326);" \
  | grep -E 'Index Scan|Seq Scan'
```

### 2. Test the candidate against every registered product in its layer

```sql
-- overlap_check.sql — intersections between a candidate and the registry.
-- Parameters: :candidate_wkt (text), :layer (text), :self_id (text)
WITH candidate AS (
    SELECT ST_GeomFromText(:'candidate_wkt', 4326) AS g
)
SELECT
    p.product_id,
    p.domain,
    ST_Area(ST_Intersection(p.coverage, c.g)::geography) AS overlap_m2,
    -- Share of the candidate that is already claimed, which distinguishes a
    -- boundary-precision artefact from a genuine double claim.
    ST_Area(ST_Intersection(p.coverage, c.g)::geography)
        / nullif(ST_Area(c.g::geography), 0)           AS overlap_fraction
FROM product_coverage p, candidate c
WHERE p.layer = :'layer'
  AND p.product_id <> :'self_id'      -- re-registering a product is not self-conflict
  AND p.coverage && c.g               -- index-backed prefilter
  AND ST_Intersects(p.coverage, c.g)  -- exact, on the survivors
ORDER BY overlap_m2 DESC;
```

**Verify** the check distinguishes a shared boundary from a real overlap — adjacent extents touch and do not conflict:

<svg viewBox="-11.7 -12 827.06 224.9" role="img" aria-labelledby="ovl-gate-t ovl-gate-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="ovl-gate-t">The gate that needs the whole registry, and where it sits</title><desc id="ovl-gate-d">A candidate manifest passes three per-manifest checks — structural schema, containment against the domain perimeter, and jurisdictional policy — each of which needs only the manifest and some policy data. The overlap check sits above them and needs every other registered product in the same layer, which is why it cannot be evaluated earlier and why it is the layer most often missing. Its rail leads to a rejection naming the conflicting product and its owning domain, so the submitter knows who to talk to.</desc><defs><marker id="ovl-gate-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="ovl-gate-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="827.06" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Schema</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">manifest alone</text><rect x="162" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="220" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Containment</text><text x="220" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">+ the domain</text><rect x="344.14" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="402.14" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Jurisdiction</text><text x="402.14" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">+ policy data</text><rect x="507.74" y="0" width="127.83" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="571.66" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Registry overlap</text><text x="571.66" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">+ every product</text><rect x="687.36" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="745.36" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Registered</text><text x="745.36" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">routing deterministic</text><line x1="120" y1="33" x2="158" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#ovl-gate-a-muted)"/><text x="139" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">valid</text><line x1="282" y1="33" x2="340.14" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#ovl-gate-a-muted)"/><text x="311.07" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">contained</text><line x1="464.14" y1="33" x2="503.74" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#ovl-gate-a-muted)"/><text x="483.94" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">lawful</text><line x1="639.57" y1="33" x2="683.36" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#ovl-gate-a-muted)"/><text x="661.47" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">unique</text><line x1="571.66" y1="66" x2="571.66" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="577.66" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">conflicting product named</text><line x1="571.66" y1="168" x2="643.96" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#ovl-gate-a-warn)"/><rect x="649.96" y="135" width="153.41" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="726.66" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Rejected, not warned</text><text x="726.66" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">an advisory check is not a gate</text></svg>


```bash
psql "$REGISTRY_DSN" --csv -f overlap_check.sql \
  -v candidate_wkt="$(jq -r '.coverage_wkt' "$CANDIDATE_MANIFEST")" \
  -v layer=parcels -v self_id=none
# ST_Intersects is true for a shared edge; the area of that intersection is zero,
# which is why the fraction column and not the boolean decides.
```

### 3. Reject with the conflict named, and a tolerance for touching edges

```python
# overlap_gate.py — the registration gate.
TOUCH_TOLERANCE = 1e-9      # fraction of the candidate; a shared edge, not an overlap


class OverlapRejected(Exception):
    pass


def gate(conflicts: list[dict]) -> None:
    """A shared boundary produces a zero-area intersection and is fine. Anything
    with real area is two products claiming one region, which makes routing
    depend on evaluation order rather than on ownership."""
    real = [c for c in conflicts if float(c["overlap_fraction"]) > TOUCH_TOLERANCE]
    if not real:
        return
    lines = [
        f"  {c['product_id']} (domain {c['domain']}): "
        f"{float(c['overlap_fraction']) * 100:.2f}% of the candidate, "
        f"{float(c['overlap_m2']) / 1e6:.1f} km²"
        for c in real
    ]
    raise OverlapRejected(
        "declared extent overlaps registered product(s):\n" + "\n".join(lines)
        + "\n\nResolve with the owning domain(s) before re-submitting."
    )
```

**Verify** the rejection names the counterpart — a rejection that says only "overlap detected" produces a support ticket rather than a conversation:

<svg viewBox="-8 -32.54 660.95 186.14" role="img" aria-labelledby="ovl-tolerance-t ovl-tolerance-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="ovl-tolerance-t">Distinguishing a shared boundary from a real double claim</title><desc id="ovl-tolerance-d">Four intersection cases expressed as a fraction of the candidate area, on a scale where the touch tolerance sits at ten to the minus nine. Two adjacent extents sharing an edge produce an intersection around ten to the minus fifteen, purely floating-point noise. A one-metre coordinate rounding overlap sits near ten to the minus eleven. A genuine city-block overlap is around 0.004 of the candidate, and a whole-region double claim is 0.62. The gap between the noise cases and the real ones spans several orders of magnitude, which is what makes the tolerance easy to set.</desc><rect x="-8" y="-32.54" width="660.95" height="186.14" fill="var(--c-bg)"/><text x="98.58" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">shared edge</text><rect x="110.58" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.58" y="0" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="520.58" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">1e-15</text><text x="560.5" y="14.5" font-size="9" fill="var(--c-text-soft)">floating-point noise</text><text x="98.58" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">1 m rounding</text><rect x="110.58" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.58" y="38" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="520.58" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">1e-11</text><text x="98.58" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">city block overlap</text><rect x="110.58" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.58" y="76" width="3" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="520.58" y="90.5" font-size="10" fill="var(--c-danger)" font-weight="700">0.004</text><text x="560.5" y="90.5" font-size="9" fill="var(--c-text-soft)">a real double claim</text><text x="98.58" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">region double claim</text><rect x="110.58" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.58" y="114" width="310" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="520.58" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">0.62</text><line x1="110.58" y1="-10" x2="110.58" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="110.58" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">touch tolerance</text></svg>


```bash
python3 overlap_gate.py --manifest "$CANDIDATE_MANIFEST" 2>&1 | head -6
```

### 4. Re-run the check across the whole registry on a schedule

Registrations are gated, and coverage can still drift — a product republished with a recomputed coverage, a manual correction, a migration.

```sql
-- registry_sweep.sql — every overlapping pair currently in the registry.
SELECT a.product_id AS product_a, b.product_id AS product_b, a.layer,
       ST_Area(ST_Intersection(a.coverage, b.coverage)::geography) / 1e6 AS overlap_km2
FROM product_coverage a
JOIN product_coverage b
  ON a.layer = b.layer
 AND a.product_id < b.product_id      -- each pair once
 AND a.coverage && b.coverage
 AND ST_Intersects(a.coverage, b.coverage)
WHERE ST_Area(ST_Intersection(a.coverage, b.coverage)::geography) > 1.0
ORDER BY overlap_km2 DESC;
```

```bash
psql "$REGISTRY_DSN" --csv -f registry_sweep.sql | tee /tmp/sweep.csv
[ "$(wc -l < /tmp/sweep.csv)" -eq 1 ] && echo "registry is conflict-free"
```

## Configuration Reference

| Parameter | Value | Effect |
| --- | --- | --- |
| Coverage geometry | The declared polygon, not a bbox | A bbox over-claims concave coverage |
| Comparison CRS | `EPSG:4326` | Mixing SRIDs returns no intersections |
| Scope | Same `layer` only | Different layers legitimately co-locate |
| `TOUCH_TOLERANCE` | `1e-9` of candidate area | Adjacent extents share an edge |
| Self-exclusion | By `product_id` | Re-registration is not self-conflict |
| Sweep cadence | Daily | Catches drift that registration gating cannot |
| Verdict | Rejection | An advisory overlap check is not a gate |

## Common Failure Modes & Fixes

**Adjacent products are rejected for touching.**
Root cause: testing `ST_Intersects` alone, which is true for a shared edge. Fix: decide on intersection *area* against a tolerance, as above.

**The check passes and routing is still ambiguous.**
Root cause: the registry holds bounding boxes rather than coverage polygons, so two concave coverages that do not really overlap have overlapping envelopes — or two that do overlap have envelopes that suggest they do not. Fix: store the coverage geometry.

**Registration becomes slow as the estate grows.**
Root cause: no GiST index, so every candidate is compared against every product. Fix: the index above; the prefilter is what makes the check sub-linear.

**A product overlaps itself after a republish.**
Root cause: the self-exclusion compares on a name that changed, so the previous registration looks like a different product. Fix: exclude on a stable product identifier, never on a version or a display name.

**The sweep finds overlaps the gate approved.**
Root cause: coverage was recomputed on republish and grew — often the reprojected-envelope creep where each cycle derives the extent from the previous one. Fix: recompute coverage from source geometry, and treat the sweep as the backstop it is.

## FAQ

### Why is overlap a rejection rather than a warning?

Because the consequence is non-deterministic routing, which is the hardest class of fault to diagnose. With two products claiming a region, which one answers depends on the routing plane's evaluation order — so a request can be served by one domain today and the other after an unrelated deployment, with no change in either manifest and nothing in any log to explain it. Consumers see intermittently different data from the same query. A warning at registration converts that into a permanent condition nobody owns; a rejection forces the two domains to agree while the change is still cheap.

### Should different layers ever be checked against each other?

No, and doing so would make the estate unworkable. A parcels product and a flood-extents product covering the same city are answering different questions and must both claim it; the routing plane resolves by layer as well as by extent. The conflict that matters is two products claiming to be the authoritative source for the same thing in the same place, which is exactly what a same-layer overlap means.

### What tolerance is right for touching edges?

Small enough that a genuine overlap cannot hide in it, and large enough to absorb coordinate rounding. A fraction of the candidate's area around `1e-9` works because a shared boundary produces a mathematically zero-area intersection and floating-point evaluation gives something on the order of `1e-15` — many orders of magnitude below any real double claim. Expressing the tolerance as a fraction rather than an absolute area keeps it meaningful across products differing in size by orders of magnitude.

### How does this interact with a deliberate widening?

Widening is exactly the operation this gate exists to check. Extending a product's extent looks additive from the product's own perspective and can move requests that a neighbouring domain was serving, so the widening is only safe once it has been tested against every other declared extent in its layer. That makes the check a precondition of widening rather than merely of first registration, and it is why the gate runs on every submission rather than only on new products.

## Related

- [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) — the parent topic and the scope-change rules
- [Defining Scoping Rules for Enterprise Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/defining-scoping-rules-for-enterprise-spatial-products/) — the per-manifest gates this sits above
- [Splitting an Overloaded Spatial Domain](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/splitting-an-overloaded-spatial-domain/) — where two successors must not both claim a region

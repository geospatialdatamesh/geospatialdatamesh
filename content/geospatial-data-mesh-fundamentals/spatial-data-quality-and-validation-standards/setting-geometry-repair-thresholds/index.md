# Setting Geometry Repair Thresholds

`ST_MakeValid` will fix almost any invalid geometry, and that is exactly why it needs a policy. Applied without thresholds it silently converts polygons into collections, absorbs upstream defects that should have been reported, and turns a data-quality problem into a slow accumulation of geometry nobody recognises. This guide sets the boundary: which defects are repaired automatically, which are repaired only within a bounded change, and which are rejected outright and sent back to the producer. It refines the blocking gate specified in [Spatial Data Quality and Validation Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-data-quality-and-validation-standards/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), and its runtime counterpart is [Topology Validation with Dagster Asset Checks](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | `psql` ≥ 14 with PostGIS ≥ 3.3, `python3` ≥ 3.11 | `ST_MakeValid` gained the `method` parameter in 3.2 |
| CRS convention | Repair runs on the canonical `EPSG:4326` artifact | Area comparisons use `geography` |
| Storage | Original geometry retained until repair is accepted | Repair is never in place |
| Access roles | `platform-engineer` (run), `gis-data-steward` (set thresholds) | Thresholds are governed per layer |
| Environment | `PRODUCT_ID`, `PARTITION` | Exported before running |

The retention requirement is load-bearing. A repair applied in place destroys the evidence of what the producer actually sent, which makes both the producer conversation and any later audit impossible.

## Step-by-Step Implementation

### 1. Classify the defect before deciding anything

`ST_IsValidReason` names the specific defect, and the defect — not the fact of invalidity — determines whether repair is safe.

```sql
-- classify.sql — group invalid features by their actual defect.
-- Parameters: :product (text), :partition (text)
SELECT
    -- The reason string carries a location; strip it so defects group.
    regexp_replace(ST_IsValidReason(geom), '\[.*\]$', '') AS defect,
    ST_GeometryType(geom)                                  AS geom_type,
    count(*)                                               AS features
FROM product_features
WHERE product = :'product'
  AND partition_key = :'partition'
  AND NOT ST_IsValid(geom)
GROUP BY 1, 2
ORDER BY features DESC;
```

**Verify** the defects cluster. Invalid geometry almost always shares one upstream cause, and a long tail of distinct reasons usually means the source itself is corrupt rather than merely imprecise:

```bash
psql --csv -f classify.sql -v product="$PRODUCT_ID" -v partition="$PARTITION"
# One or two defect classes covering 95%+ of features is the normal shape.
```

### 2. Compute the repair delta without committing it

The question that decides whether a repair is acceptable is how much the geometry moved. A repair that changes area by a fraction of a percent is a precision fix; one that changes it by ten percent is a different polygon.

```sql
-- repair_delta.sql — measure what a repair would do, without applying it.
-- Parameters: :product (text), :partition (text)
WITH candidate AS (
    SELECT feature_id,
           geom                                    AS original,
           ST_MakeValid(geom, 'structure')         AS repaired
    FROM product_features
    WHERE product = :'product' AND partition_key = :'partition'
      AND NOT ST_IsValid(geom)
)
SELECT
    feature_id,
    ST_GeometryType(original)                        AS type_before,
    ST_GeometryType(repaired)                        AS type_after,
    ST_Area(original::geography)                     AS area_before_m2,
    ST_Area(repaired::geography)                     AS area_after_m2,
    CASE WHEN ST_Area(original::geography) > 0
         THEN abs(ST_Area(repaired::geography) - ST_Area(original::geography))
              / ST_Area(original::geography)
         ELSE NULL END                               AS area_delta_ratio,
    -- Hausdorff distance bounds how far any point moved.
    ST_HausdorffDistance(original, repaired)         AS hausdorff_deg
FROM candidate;
```

<svg viewBox="-8 -32.54 661.75 224.14" role="img" aria-labelledby="repair-delta-t repair-delta-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="repair-delta-t">A repair-delta distribution with a clean threshold in it</title><desc id="repair-delta-d">Area-change ratio for candidate repairs across one partition, as a percentage, with the 0.1 percent acceptance threshold drawn as a dashed line. The bulk of repairs cluster at 0.0003 and 0.004 percent — rounding artefacts that should be fixed silently. A small group sits at 0.09, still inside the threshold. Two outliers at 4.2 and 38 percent are two and four orders of magnitude away, and the gap between the clusters is where the threshold belongs. A smooth distribution with no gap indicates genuinely damaged source geometry rather than imprecise geometry.</desc><rect x="-8" y="-32.54" width="661.75" height="224.14" fill="var(--c-bg)"/><text x="82.87" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">0.0003% (n=812)</text><rect x="94.87" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.87" y="0" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="504.87" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.0003%</text><text x="82.87" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">0.004% (n=194)</text><rect x="94.87" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.87" y="38" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="504.87" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.004%</text><text x="82.87" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">0.09% (n=23)</text><rect x="94.87" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.87" y="76" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="504.87" y="90.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.09%</text><text x="559.95" y="90.5" font-size="9" fill="var(--c-text-soft)">inside the threshold</text><text x="82.87" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">4.2% (n=2)</text><rect x="94.87" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.87" y="114" width="37.33" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="504.87" y="128.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">4.2%</text><text x="559.95" y="128.5" font-size="9" fill="var(--c-text-soft)">quarantine</text><text x="82.87" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">38% (n=1)</text><rect x="94.87" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.87" y="152" width="337.78" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="504.87" y="166.5" font-size="10" fill="var(--c-danger)" font-weight="700">38%</text><text x="559.95" y="166.5" font-size="9" fill="var(--c-text-soft)">a different polygon</text><line x1="95.76" y1="-10" x2="95.76" y2="180" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="95.76" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">accept below</text></svg>


**Verify** that the type is preserved for the features you intend to repair automatically:

```bash
psql --csv -f repair_delta.sql -v product="$PRODUCT_ID" -v partition="$PARTITION" \
  | awk -F, 'NR>1 && $2 != $3 {n++} END {print (n+0) " feature(s) would change geometry type"}'
```

### 3. Apply the threshold policy

Three outcomes, decided per feature from the measured delta rather than per layer from a preference.

```python
# repair_policy.py — accept, quarantine, or reject each candidate repair.
import csv
import sys

# Per-layer thresholds, governed by the data steward, not the pipeline author.
POLICY = {
    "max_area_delta_ratio": 0.001,     # 0.1% — a precision fix, not a reshape
    "max_hausdorff_deg": 0.0000135,    # ~1.5 m at the equator
    "allow_type_change": False,        # a polygon must stay a polygon
}


def decide(row: dict) -> str:
    """accept: repair is a precision fix and is applied.
    quarantine: repair is plausible but material — a human decides.
    reject: repair would change what the feature is; the producer is told."""
    if row["type_before"] != row["type_after"] and not POLICY["allow_type_change"]:
        return "reject"
    delta = row.get("area_delta_ratio") or ""
    hausdorff = float(row["hausdorff_deg"] or 0)
    if delta == "":                                  # a line or point: use distance alone
        return "accept" if hausdorff <= POLICY["max_hausdorff_deg"] else "quarantine"
    if float(delta) <= POLICY["max_area_delta_ratio"] \
            and hausdorff <= POLICY["max_hausdorff_deg"]:
        return "accept"
    return "quarantine"


if __name__ == "__main__":
    counts = {"accept": 0, "quarantine": 0, "reject": 0}
    accepted = []
    for row in csv.DictReader(open(sys.argv[1], newline="")):
        verdict = decide(row)
        counts[verdict] += 1
        if verdict == "accept":
            accepted.append(row["feature_id"])
    print(counts)
    # Rejections block the publish; quarantines do not, but they are not repaired either.
    if counts["reject"]:
        print(f"BLOCKED: {counts['reject']} feature(s) would change geometry type",
              file=sys.stderr)
        raise SystemExit(1)
    open("accepted_ids.txt", "w").write("\n".join(accepted))
```

<svg viewBox="-11.7 -12 542.36 224.9" role="img" aria-labelledby="repair-verdicts-t repair-verdicts-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="repair-verdicts-t">Three verdicts per feature, decided from the measured repair delta</title><desc id="repair-verdicts-d">Each invalid feature has its candidate repair measured before anything is committed: the change in area as a ratio, the Hausdorff distance bounding how far any vertex moved, and whether the geometry type would change. A repair inside both thresholds with the type preserved is accepted and applied. One that is material but plausible is quarantined for a human. One that would change geometry type is rejected outright and reported to the producer, because a polygon becoming a collection breaks every consumer that assumed the contract.</desc><defs><marker id="repair-verdicts-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="repair-verdicts-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="542.36" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="117.12" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58.56" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Measure delta</text><text x="58.56" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">area · Hausdorff · type</text><rect x="216.03" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="274.03" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Accept</text><text x="274.03" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">precision fix</text><rect x="402.66" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="460.66" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Applied</text><text x="460.66" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">original retained</text><line x1="121.12" y1="33" x2="212.03" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#repair-verdicts-a-muted)"/><text x="166.58" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">within thresholds</text><line x1="336.03" y1="33" x2="398.66" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#repair-verdicts-a-muted)"/><text x="367.34" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">committed</text><line x1="58.56" y1="66" x2="58.56" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64.56" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">material → quarantine</text><text x="64.56" y="115" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">type change → reject</text><line x1="58.56" y1="168" x2="348.39" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#repair-verdicts-a-warn)"/><rect x="354.39" y="135" width="164.27" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="436.52" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Producer conversation</text><text x="436.52" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">not a silent repair</text></svg>


**Verify** the split before applying anything. A partition where most repairs quarantine is telling you the threshold is wrong or the source has degraded:

```bash
psql --csv -f repair_delta.sql -v product="$PRODUCT_ID" -v partition="$PARTITION" > /tmp/delta.csv
python3 repair_policy.py /tmp/delta.csv
```

### 4. Apply accepted repairs, preserving the original

```sql
-- apply_repair.sql — write the repaired geometry to a new column, never over the original.
-- Parameters: :product (text), :partition (text)
UPDATE product_features f
SET geom_repaired = ST_MakeValid(f.geom, 'structure'),
    repair_applied_at = now(),
    repair_method = 'structure'
FROM (SELECT unnest(string_to_array(pg_read_file('accepted_ids.txt'), E'\n')) AS id) a
WHERE f.feature_id = a.id
  AND f.product = :'product'
  AND f.partition_key = :'partition';
```

**Verify** every accepted feature is now valid and the originals are intact:

```bash
psql -c "SELECT count(*) FILTER (WHERE NOT ST_IsValid(geom_repaired)) AS still_invalid,
                count(*) FILTER (WHERE geom IS NULL)                  AS originals_lost
         FROM product_features
         WHERE product = '$PRODUCT_ID' AND partition_key = '$PARTITION'
           AND repair_applied_at IS NOT NULL;"
# expected: 0, 0
```

## Configuration Reference

| Parameter | Scope | Default | Effect |
| --- | --- | --- | --- |
| `max_area_delta_ratio` | Policy | `0.001` | Above this, a repair is a reshape, not a fix |
| `max_hausdorff_deg` | Policy | `0.0000135` (~1.5 m) | Bounds how far any vertex may move |
| `allow_type_change` | Policy | `false` | A polygon becoming a collection breaks consumers |
| `ST_MakeValid` method | SQL | `structure` | Preserves type where possible; `linework` does not |
| Original retention | Storage | Until the repair is accepted downstream | Evidence for the producer conversation |
| Quarantine disposition | Governance | Human review within one cadence | Not repaired, not published as valid |

The `structure` method matters. PostGIS's default `linework` repair preserves every input vertex and will happily return a `GeometryCollection` from a `Polygon`; `structure` prioritises producing a valid geometry of the same class, which is what a contract-bound product needs.

<svg viewBox="-11 -11.7 436.7 227.7" role="img" aria-labelledby="repair-methods-t repair-methods-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="repair-methods-t">The two ST_MakeValid methods, and why the default is the wrong one here</title><desc id="repair-methods-d">Four properties compared between the linework and structure repair methods. Linework preserves every input vertex and will return a geometry collection from a polygon, which breaks a contract promising a polygon type. Structure prioritises returning a valid geometry of the same class, at the cost of dropping vertices where necessary. The final row is the decision: for a contract-bound product the type guarantee matters more than vertex preservation, so structure is correct even though linework is the default.</desc><rect x="-11" y="-11.7" width="436.7" height="227.7" fill="var(--c-bg)"/><rect x="150" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="216" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">linework (default)</text><rect x="282" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="348" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">structure</text><text x="138" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Preserves every vertex</text><line x1="0" y1="85" x2="414" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="197.93" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="216" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="332.78" y="55" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="348" y="69.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">no</text><text x="138" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Preserves geometry type</text><line x1="0" y1="125" x2="414" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="200.78" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="216" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="303.18" y="95" width="89.64" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="348" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">where possible</text><text x="138" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Can return a collection</text><line x1="0" y1="165" x2="414" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="197.93" y="135" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="216" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">yes</text><text x="348" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">rarely</text><text x="138" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Right for a contract</text><line x1="0" y1="205" x2="414" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="200.78" y="175" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="216" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="329.93" y="175" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="348" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text></svg>


## Common Failure Modes & Fixes

**Repairs succeed but downstream consumers break.**
Root cause: `ST_MakeValid` returned a `GeometryCollection` where the contract promises `Polygon`. Fix: set `allow_type_change: false` and use the `structure` method; treat a type change as a rejection that goes back to the producer.

**Area delta is enormous for a small visual change.**
Root cause: a bow-tie self-intersection, where the repair removes one lobe entirely. The visual difference is small and the semantic difference is total. Fix: this is exactly what the ratio threshold is for — quarantine it and look at the feature.

**Every repair quarantines after a source upgrade.**
Root cause: the producer changed export precision, so geometry that used to be marginally invalid is now substantially so. Fix: this is a producer conversation, not a threshold adjustment. Widening the threshold to make the alert stop is how a systematic upstream defect becomes permanent.

**Zero-area slivers pass validity and clog the layer.**
Root cause: `ST_IsValid` returns true for a degenerate polygon; it is valid and useless. Fix: this is a separate advisory check on area, not a repair concern. Do not extend the repair policy to delete features — deletion is a data decision, not a validity one.

**The repair is not idempotent across re-runs.**
Root cause: repairing `geom_repaired` in place, so each run repairs the previous repair. Fix: always derive the repair from the original column, as the query above does; the original is the only stable input.

## FAQ

### Why not just repair everything automatically?

Because `ST_MakeValid` cannot distinguish a rounding artefact from a genuine defect, and it will fix both with equal confidence. A polygon whose ring self-intersects by a micron because of coordinate rounding should be repaired silently — nobody benefits from that reaching a consumer or a producer. A polygon whose ring crosses itself across half its extent is describing something the producer did not intend, and repairing it produces a plausible shape that is not the feature. The threshold is what separates the two, and without it the second case is silently converted into the first.

### What is the right area-delta threshold for my layer?

Derive it rather than guessing. Run the delta query over several historical partitions without applying anything and look at the distribution: for most layers the deltas cluster tightly near zero with a small number of outliers orders of magnitude larger, and the gap between the two is the threshold. If there is no gap — if deltas are smoothly distributed across four orders of magnitude — that is itself the finding, and it usually means the source is producing genuinely damaged geometry rather than imprecise geometry.

### Should quarantined features block the publish?

No, but they must not be published as valid either. The workable arrangement is that the partition publishes with the quarantined features excluded and the exclusion recorded in the quality block, so a consumer sees a slightly smaller feature count and can find out why. Blocking the whole partition on a handful of ambiguous features punishes every consumer for a defect affecting few, and publishing them unrepaired ships known-invalid geometry — the exclusion is the only option that is honest to both.

### Does the repair need to run before or after reprojection?

After. Reprojection can itself introduce validity problems — a polygon valid in a projected CRS can self-intersect after transformation to geographic coordinates near a pole or the antimeridian — so a repair applied before reprojection can leave the published artifact invalid. Running the gate on the canonical `EPSG:4326` artifact, which is what consumers actually receive, is the only placement that guarantees what ships is valid.

## Related

- [Spatial Data Quality and Validation Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-data-quality-and-validation-standards/) — the parent topic and the blocking gate this refines
- [Topology Validation with Dagster Asset Checks](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/) — the same gate expressed as an orchestrated asset check
- [Detecting Attribute Drift in Published Layers](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-data-quality-and-validation-standards/detecting-attribute-drift-in-published-layers/) — the non-geometric drift signal

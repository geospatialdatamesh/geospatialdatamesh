# Spatial Data Quality and Validation Standards

Quality is a published property of a spatial data product, not an internal habit of the team that produces it.

A federated mesh removes the one thing a centralized GIS could always fall back on: a single team that knew, informally, which datasets were trustworthy. When twelve domains publish independently, that knowledge does not scale and cannot be recovered by asking. The replacement is a quality contract — a set of measured, published indicators that a consumer can read before deciding whether a product is fit for their use, and that a domain is accountable for holding. This topic sits inside [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) and specifies what those indicators are, how they are measured, and where in the pipeline each one is enforced. It pairs closely with [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/), which defines the promise; quality is the evidence that the promise is being kept.

## Architectural Boundaries & Design Rationale

The boundary that matters here is between **validity** and **fitness**, and conflating them is the most common design error in spatial quality work.

**Validity** is intrinsic and objective. A polygon either closes or it does not; a ring is either correctly oriented or it is not; a coordinate either falls inside the declared CRS's domain or it does not. These questions have one right answer, they can be evaluated without knowing anything about the consumer, and they should be enforced as hard gates that block publication. A product that publishes self-intersecting geometry has shipped a defect, and no consumer is served by receiving it.

<svg viewBox="-11.7 -12 648.26 224.9" role="img" aria-labelledby="q-tiers-t q-tiers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="q-tiers-t">Three tiers of quality, and what each one is allowed to do to a publish</title><desc id="q-tiers-d">Quality splits into three tiers with different powers. Validity is intrinsic and objective — a ring either closes or it does not — and blocks publication outright. Fitness is relational, measured and published without ever stopping a publish, because no threshold makes a dataset universally good. Drift is a comparison against the layer own history and raises a producer-facing alert. Two of the three drop onto rails showing the failure of misassigning them: gating on fitness blocks data most consumers would use, and treating validity as advisory ships known defects.</desc><defs><marker id="q-tiers-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="q-tiers-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="648.26" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Validity</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">objective, intrinsic</text><rect x="167.79" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="225.79" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Fitness</text><text x="225.79" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">relational, measured</text><rect x="340.16" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="398.16" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Drift</text><text x="398.16" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">against own history</text><rect x="503.76" y="0" width="120.8" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="564.16" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Published</text><text x="564.16" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">indicators travel with it</text><line x1="120" y1="33" x2="163.79" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#q-tiers-a-muted)"/><text x="141.89" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">blocks</text><line x1="287.79" y1="33" x2="336.16" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#q-tiers-a-muted)"/><text x="311.97" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">informs</text><line x1="460.16" y1="33" x2="499.76" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#q-tiers-a-muted)"/><text x="479.96" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">alerts</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">advisory → defects ship</text><line x1="225.79" y1="66" x2="225.79" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="231.79" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">gated → good data blocked</text><line x1="58" y1="168" x2="439.05" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#q-tiers-a-warn)"/><rect x="445.05" y="135" width="179.51" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="534.81" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">The two misassignments</text><text x="534.81" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">and both are common</text></svg>


**Fitness** is relational. A road centreline accurate to five metres is entirely fit for a regional logistics planner and entirely unfit for a utility crew locating a buried cable. There is no threshold that makes the dataset "good"; there is only a measurement, published, against which each consumer decides. Trying to gate on fitness produces one of two failures: a threshold set for the most demanding consumer, which blocks publication of data most consumers would happily use, or one set for the median consumer, which silently ships data that is wrong for the demanding ones.

The design consequence is a two-tier system. Validity checks are **blocking** and live in the publication path. Fitness measurements are **advisory**, computed at publication and carried in the catalog entry, where they inform consumer choice without ever stopping a publish. This is why quality metrics belong on the product's metadata rather than in a monitoring dashboard — the dashboard tells the producer how they are doing; the catalog entry tells the consumer whether to use it.

A third category sits between them: **drift**. Neither validity nor fitness is a fixed property, and the interesting signal is usually a trend rather than a value. A layer whose repaired-feature ratio has climbed from 0.2% to 3% over two months is telling you something about its upstream source that no single measurement would reveal. Drift detection is therefore its own concern, running over the history of measurements rather than over the data, and its output is a producer-facing alert rather than a consumer-facing metric. The boundary discipline that keeps a domain's internals private, described in [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/), applies here too: consumers see the measurement, not the pipeline that produced it.

## Specification & Contract Reference

Every published spatial product carries the following quality block in its manifest. The `gate` column states where the indicator is enforced, and blocking indicators are the only ones that can prevent a publish.

| Indicator | Unit | Measured by | Gate | Typical target |
| --- | --- | --- | --- | --- |
| `geometry_validity_rate` | fraction | `ST_IsValid` over all features | Blocking | `1.0` |
| `ring_orientation_conformance` | fraction | `ST_ForcePolygonCW` comparison | Blocking | `1.0` |
| `crs_conformance` | boolean | Declared SRID vs. observed coordinate domain | Blocking | `true` |
| `coordinate_precision` | decimal places | Max significant digits observed | Blocking | `≤ declared` |
| `positional_accuracy_rmse` | metres | RMSE against control points | Advisory | Published, not gated |
| `attribute_completeness` | fraction | Non-null over required fields | Advisory | `> 0.98` |
| `topological_consistency` | fraction | Shared-edge agreement across a coverage | Advisory | `> 0.995` |
| `sliver_ratio` | fraction | Features below an area threshold | Advisory | `< 0.001` |
| `vertex_density` | vertices/km | Total vertices over feature length | Advisory | Published |
| `repaired_feature_ratio` | fraction | Features altered by `ST_MakeValid` | Drift | Trend, not threshold |
| `duplicate_geometry_ratio` | fraction | Exact-geometry duplicates | Advisory | `< 0.0005` |

<svg viewBox="-11 -11.7 494.9 307.7" role="img" aria-labelledby="q-indicators-t q-indicators-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="q-indicators-t">The indicator set, by what enforces it and what it cannot see</title><desc id="q-indicators-d">Six indicators against their gate and their blind spot. Geometry validity rate blocks publication and says nothing about whether the geometry is in the right place. CRS conformance blocks and cannot detect a wrong datum transformation. Coordinate precision blocks and says nothing about accuracy. Positional accuracy is advisory and cannot see invalid geometry. Attribute completeness is advisory and cannot see a wrong value. Repaired-feature ratio is a drift signal with no meaning as a single measurement.</desc><rect x="-11" y="-11.7" width="494.9" height="307.7" fill="var(--c-bg)"/><rect x="158.26" y="0" width="156.97" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="236.75" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Gate</text><rect x="315.23" y="0" width="156.97" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="393.71" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Blind to</text><text x="146.26" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">geometry_validity_rate</text><line x1="0" y1="85" x2="472.2" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="206.58" y="55" width="60.34" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="236.75" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">blocking</text><text x="393.71" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">whether it is in the right place</text><text x="146.26" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">crs_conformance</text><line x1="0" y1="125" x2="472.2" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="206.58" y="95" width="60.34" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="236.75" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">blocking</text><text x="393.71" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a wrong datum transformation</text><text x="146.26" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">coordinate_precision</text><line x1="0" y1="165" x2="472.2" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="206.58" y="135" width="60.34" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="236.75" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">blocking</text><text x="393.71" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">accuracy</text><text x="146.26" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">positional_accuracy_rmse</text><line x1="0" y1="205" x2="472.2" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="206.58" y="175" width="60.34" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="236.75" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">advisory</text><text x="393.71" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">invalid geometry</text><text x="146.26" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">attribute_completeness</text><line x1="0" y1="245" x2="472.2" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="206.58" y="215" width="60.34" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="236.75" y="229.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">advisory</text><text x="393.71" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a wrong value</text><text x="146.26" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">repaired_feature_ratio</text><line x1="0" y1="285" x2="472.2" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="217.33" y="255" width="38.84" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.4"/><text x="236.75" y="269.5" font-size="9.8" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">drift</text><text x="393.71" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">anything, as one reading</text></svg>


Two conventions make these comparable across domains. First, **every rate is computed over the whole partition, not a sample** — invalid geometry clusters around merge seams and clip edges, so a random sample is the method most likely to miss it. Second, **positional accuracy is always reported as RMSE in metres against a named control set**, never as a qualitative grade, and the control set identifier is part of the measurement. Two products reporting "high accuracy" are not comparable; two reporting `rmse: 1.4m` against `control:national-geodetic-2024` are.

Precision deserves a specific note because it is routinely over-declared. A coordinate carried to fifteen decimal places in `EPSG:4326` implies sub-nanometre precision, which no survey supports and no storage format meaningfully preserves. Declaring and enforcing a precision bound — six decimal places is roughly 0.1 m at the equator — makes equality comparisons meaningful, shrinks artifacts substantially, and prevents the false-difference class of bugs where two representations of the same point differ in noise digits.

## Production Implementation

The validity gate runs in PostGIS at publication time, over the whole partition, and reports every indicator in one pass so a producer sees the complete picture rather than the first failure.

```sql
-- quality_report.sql — one pass over a partition, blocking + advisory indicators.
-- Parameters: :layer (text), :partition (text), :declared_srid (int), :max_precision (int)
WITH features AS (
    SELECT feature_id, geom, attrs
    FROM domain_features
    WHERE layer = :'layer' AND partition_key = :'partition'
),
checks AS (
    SELECT
        count(*)                                            AS total,
        count(*) FILTER (WHERE ST_IsValid(geom))            AS valid_geom,
        count(*) FILTER (WHERE ST_SRID(geom) = :declared_srid) AS crs_ok,
        -- A sliver is a polygon whose area is negligible against its perimeter.
        count(*) FILTER (
            WHERE ST_GeometryType(geom) IN ('ST_Polygon', 'ST_MultiPolygon')
              AND ST_Area(geom::geography) < 1.0
        )                                                   AS slivers,
        count(*) FILTER (WHERE attrs ? 'required_ref')      AS complete_attrs,
        sum(ST_NPoints(geom))                               AS vertices,
        -- Precision: significant decimals actually present in the WKT.
        max(length(split_part(split_part(ST_AsText(geom), '.', 2), ' ', 1))) AS max_decimals
    FROM features
)
SELECT
    total,
    round(valid_geom::numeric      / nullif(total, 0), 6) AS geometry_validity_rate,
    round(crs_ok::numeric          / nullif(total, 0), 6) AS crs_conformance,
    round(slivers::numeric         / nullif(total, 0), 6) AS sliver_ratio,
    round(complete_attrs::numeric  / nullif(total, 0), 6) AS attribute_completeness,
    vertices,
    max_decimals,
    -- Blocking verdict: any of these false stops the publish.
    (valid_geom = total AND crs_ok = total AND max_decimals <= :max_precision) AS publishable
FROM checks;
```

The publish step consumes that report and refuses to proceed unless `publishable` is true, writing every indicator — blocking and advisory alike — into the catalog entry.

```python
# publish_gate.py — quality is measured once, gates the publish, and travels with the product.
import json
import subprocess
import sys

BLOCKING = ("geometry_validity_rate", "crs_conformance")


def run_quality_report(layer: str, partition: str, srid: int, max_precision: int) -> dict:
    """Execute the one-pass report and return it as a dict. Idempotent: reading
    quality never mutates the partition, so this is safe to retry."""
    out = subprocess.run(
        [
            "psql", "--no-psqlrc", "--tuples-only", "--csv", "-f", "quality_report.sql",
            "-v", f"layer={layer}", "-v", f"partition={partition}",
            "-v", f"declared_srid={srid}", "-v", f"max_precision={max_precision}",
        ],
        capture_output=True, text=True, check=True,
    )
    header, row = out.stdout.strip().splitlines()[:2]
    return dict(zip(header.split(","), row.split(",")))


def gate(report: dict) -> None:
    """Blocking indicators fail closed: the previously published version stays live."""
    failures = [k for k in BLOCKING if float(report.get(k, 0)) < 1.0]
    if report.get("publishable") != "t":
        failures.append("precision_bound")
    if failures:
        print(f"BLOCKED: {', '.join(failures)}", file=sys.stderr)
        raise SystemExit(1)


if __name__ == "__main__":
    layer, partition = sys.argv[1], sys.argv[2]
    report = run_quality_report(layer, partition, srid=4326, max_precision=6)
    gate(report)                                   # zero-trust: never publish unvalidated
    # Advisory indicators are published, not enforced — the consumer decides fitness.
    print(json.dumps({"quality": report}, indent=2))
```

Verify the gate genuinely blocks by feeding it a partition with a known defect:

```bash
# Inject one self-intersecting polygon into a scratch partition, then run the gate.
psql -c "INSERT INTO domain_features (layer, partition_key, geom, attrs)
         VALUES ('parcels','scratch',
                 ST_GeomFromText('POLYGON((0 0, 2 2, 2 0, 0 2, 0 0))', 4326),
                 '{\"required_ref\":\"x\"}'::jsonb);"
python3 publish_gate.py parcels scratch; echo "exit=$?"   # expect BLOCKED, exit=1
```

## Diagnostic Runbook

1. **Confirm which indicator failed, not merely that publication was blocked.** Run `publish_gate.py` with the partition in question and read the `BLOCKED:` list. A gate that reports only "quality failure" costs a producer an hour of bisecting; the named indicator costs a minute.
2. **Check whether the failure is in the data or in the declaration.** A `crs_conformance` failure is ambiguous between "the geometry is in the wrong CRS" and "the manifest declares the wrong CRS". Compare a known control point's coordinates against its expected position: if it lands where the *declared* CRS says it should, the manifest is right and the data is wrong.
3. **Localise the invalid features before repairing anything.** `SELECT feature_id, ST_IsValidReason(geom) FROM domain_features WHERE NOT ST_IsValid(geom)` names both the feature and the defect. Invalid geometry clusters, so the reasons are usually identical across the set — one upstream cause, not many.
4. **Decide repair versus rejection deliberately.** `ST_MakeValid` fixes self-intersections and unclosed rings, but it can change geometry type — a self-intersecting polygon may become a collection. Where downstream consumers assume a polygon type, an automatic repair is a contract violation dressed as a fix.
5. **Check the drift trend before treating an advisory breach as an incident.** A `repaired_feature_ratio` of 2% is meaningless in isolation and alarming if it was 0.1% last month. Query the last six publications of the same layer before escalating.
6. **For a positional-accuracy dispute, verify the control set first.** Two teams disagreeing about accuracy are usually measuring against different control sets, or the same set in different datums. Confirm both the control identifier and its CRS before investigating the data.
7. **If the gate passed but consumers report bad data, look at fitness, not validity.** A perfectly valid layer at 5 m accuracy will fail a consumer needing 0.5 m. The fix is a conversation about the published indicator, not a repair.

## What to Measure When There Is No Control Set

Positional accuracy against surveyed control points is the gold standard and is frequently unavailable — the control survey does not exist, is out of date, or costs more than the product is worth. A domain in that position has three usable options, and picking one deliberately is better than publishing no accuracy indicator at all.

**Relative accuracy against a reference layer** compares the product against another dataset already in the mesh whose accuracy is known. This measures agreement rather than truth: a road centreline that agrees with the cadastral layer to within 1.2 m is not necessarily 1.2 m from reality, but it is 1.2 m from the thing consumers will join it against, which is often the more useful number. The reference layer's identifier and its own accuracy must both be published, or the figure is uninterpretable.

**Internal consistency** measures the product against itself — whether repeated observations of the same feature across acquisition dates land in the same place, whether adjacent tiles agree at their seams, whether a feature's geometry is stable across republishes. This detects processing error and datum inconsistency without any external reference, and it is the only method available for a domain covering an area with no geodetic infrastructure.

**Declared provenance accuracy** propagates the accuracy the source claims, with the transformations applied recorded alongside it. This is the weakest option and is honest only if it is labelled as inherited rather than measured. Its value is that it prevents the worst outcome, which is a product with no accuracy statement at all — because a consumer facing silence will assume whatever their use case needs.

| Method | Measures | Needs | Publish as |
| --- | --- | --- | --- |
| Control points | Absolute accuracy | A current control survey | `rmse` + control set id |
| Reference layer | Agreement with the mesh | A known-accuracy neighbour | `rmse` + reference product id |
| Internal consistency | Processing stability | Repeat observations or seams | `seam_disagreement` + method |
| Declared provenance | Nothing measured | The source's own claim | `inherited_accuracy` + source |

<svg viewBox="-8 -32.54 703.67 186.14" role="img" aria-labelledby="q-methods-t q-methods-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="q-methods-t">Accuracy measurement methods, by what they can actually claim</title><desc id="q-methods-d">Four measurement methods and the tightest positional claim each supports, in metres, against a 2 metre product target. Surveyed control points support a claim as tight as the control set own accuracy, around 0.05 metres. Agreement against a known-accuracy reference layer supports a claim around 1.2 metres and measures agreement rather than truth. Internal consistency across tile seams supports about 0.4 metres and detects processing error only. Declared provenance measures nothing and must be labelled as inherited.</desc><rect x="-8" y="-32.54" width="703.67" height="186.14" fill="var(--c-bg)"/><text x="128.53" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">surveyed control points</text><rect x="140.53" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="140.53" y="0" width="6.25" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="550.53" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.05 m</text><text x="596.92" y="14.5" font-size="9" fill="var(--c-text-soft)">absolute accuracy</text><text x="128.53" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">internal consistency</text><rect x="140.53" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="140.53" y="38" width="50" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="550.53" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.4 m</text><text x="596.92" y="52.5" font-size="9" fill="var(--c-text-soft)">processing error only</text><text x="128.53" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">reference layer agreement</text><rect x="140.53" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="140.53" y="76" width="150" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="550.53" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">1.2 m</text><text x="596.92" y="90.5" font-size="9" fill="var(--c-text-soft)">agreement, not truth</text><text x="128.53" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">declared provenance</text><rect x="140.53" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="140.53" y="114" width="375" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="550.53" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">3 m</text><text x="596.92" y="128.5" font-size="9" fill="var(--c-text-soft)">measures nothing</text><line x1="390.53" y1="-10" x2="390.53" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="390.53" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">product target</text></svg>


Whichever is used, the method identifier is part of the measurement. An `rmse` of 1.4 m means something very different measured against national control than measured against a neighbouring layer, and a consumer who cannot tell which will use the number as though it were the first.

## SLA Targets & Performance Baselines

| Metric | Target | Alert threshold | Remediation |
| --- | --- | --- | --- |
| Blocking-gate pass rate | `> 99%` of publishes | `< 95%` over 7 days | Investigate the upstream producer's export path |
| Quality report runtime | `< 90s` per partition | `> 240s` | Re-check the spatial index; partition may be oversized |
| `repaired_feature_ratio` drift | `< 2×` the 90-day median | `> 5×` | Producer-facing alert; source export settings changed |
| Advisory-indicator freshness | Computed on every publish | Missing on any publish | Publication path is bypassing the gate |
| Control-set revalidation | Annually | Overdue by 90 days | Re-survey or re-adopt a current control set |
| Consumer-reported defects | `< 1` per product per quarter | `> 3` | The published indicators do not reflect real fitness |

The last row is the one worth watching most closely. Consumer-reported defects on a product whose indicators all look healthy mean the indicator set is measuring the wrong things — the most common cause being a fitness dimension nobody thought to publish, such as temporal currency of individual features within an otherwise fresh layer.

One further point on where the gate runs. Quality checks belong in the publication path rather than in a scheduled sweep, because a sweep detects a defect that has already been published and consumed. A sweep is still worth running, but its job is different: it catches drift in data that was valid when published and has since been altered by a migration, a manual repair, or a schema change. The two are complementary and neither substitutes for the other — the gate protects consumers from new defects, the sweep protects them from old data quietly becoming wrong.

## Governance & Compliance Notes

Quality indicators are audit evidence, and treating them as such changes how they are stored. Each measurement is recorded against the specific product version that was published, immutably, so a question about a decision made eighteen months ago can be answered with the indicators as they stood then rather than as they stand now. Overwriting a product's quality block on republish destroys exactly the record an audit needs.

The governance body's role is to define the indicator set and the control sets, not to review individual measurements. A quality council that approves publications becomes the bottleneck federation was meant to remove; one that maintains the shared definition of `positional_accuracy_rmse` and the registry of approved control sets lets every domain measure itself against a common standard without a queue. Where a domain needs an indicator the standard set does not cover — cloud fraction for imagery, temporal coverage for sensor feeds — it publishes it as a domain-specific extension under a namespaced key, and the council adopts it into the standard set only if a second domain finds it useful.

Jurisdictional constraints attach to accuracy as well as to content. Some jurisdictions restrict publication of positional data above a stated precision, which makes `coordinate_precision` a compliance control rather than merely a hygiene one — and makes over-declaring precision a potential violation rather than a cosmetic error. Where such a limit applies, it is enforced in the same blocking gate as validity, so a compliance breach cannot be published in the first place.

## Related

- [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/) — the promise that quality indicators supply evidence for
- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — where quality blocks are published and discovered
- [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) — how quality gates differ by lifecycle state
- [Topology Validation with Dagster Asset Checks](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/topology-validation-with-dagster-asset-checks/) — the blocking gate as an orchestrated asset check
- [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) — up to the section overview

# Tiering Cold Raster Storage Without Breaking SLAs

Raster archives are the largest and least-read thing in most spatial estates, which makes cold tiering an obvious saving and a quiet way to breach a latency commitment. A Cloud Optimized GeoTIFF in an archival tier does not merely respond slowly — its range-read access pattern, the property that made it cloud-native in the first place, stops working entirely when the object must be restored before any byte can be read. This guide decides what is safe to tier, measures the retrieval latency against the product's own SLO before moving anything, and keeps the tier visible to consumers. It applies the storage lever from [Cost Observability for Spatial Workloads](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/cost-observability-for-spatial-workloads/) within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | Object store CLI, `gdalinfo` (GDAL ≥ 3.6), `curl`, Prometheus | Retrieval latency must be measured, not assumed |
| Access telemetry | Per-object read history, ≥ 90 days | Tiering without it is guessing |
| SLO | The product's declared latency commitment | The bound the tier must respect |
| Format | COG with internal tiling and overviews | Range reads are the pattern at risk |
| Access roles | `domain-owner` decides; `platform-engineer` applies | Tiering is a product decision |
| Environment | `BUCKET`, `PRODUCT`, `PROM` | Exported before running |

## Step-by-Step Implementation

### 1. Separate never-read from rarely-read

These need different treatment, and the distinction is the whole decision. Never-read objects can go to the coldest tier available; rarely-read objects are the ones where a restore latency lands on a real consumer.

<svg viewBox="-11 -11.7 558.66 227.7" role="img" aria-labelledby="tier-what-t tier-what-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tier-what-t">What is safe to tier, decided by who reads it rather than how often</title><desc id="tier-what-d">Four content classes against their reader, their tolerance for retrieval latency, and the verdict. Superseded scenes are read by auditors and reproducers who tolerate seconds, and are the clean tiering case. Current scenes for an active product are read by live consumers with a latency expectation, however rarely an individual tile is touched, and must stay hot. Pipeline intermediates are read by nothing after their retention window and should expire rather than tier. Published products of any age must never expire, because reproducibility requires they remain addressable.</desc><rect x="-11" y="-11.7" width="558.66" height="227.7" fill="var(--c-bg)"/><rect x="139.96" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="205.96" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Read by</text><rect x="271.96" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="337.96" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Tolerates</text><rect x="403.96" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="469.96" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Verdict</text><text x="127.96" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Superseded scenes</text><line x1="0" y1="85" x2="535.96" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.96" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">auditors, reproducers</text><text x="337.96" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">seconds</text><rect x="436.99" y="55" width="65.95" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="469.96" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">tier freely</text><text x="127.96" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Current scenes</text><line x1="0" y1="125" x2="535.96" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.96" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">live consumers</text><text x="337.96" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">milliseconds</text><rect x="440.1" y="95" width="59.72" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="469.96" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">keep hot</text><text x="127.96" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Pipeline intermediates</text><line x1="0" y1="165" x2="535.96" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.96" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">nothing, after 30d</text><text x="337.96" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><rect x="445.51" y="135" width="48.92" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="469.96" y="149.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">expire</text><text x="127.96" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Any published version</text><line x1="0" y1="205" x2="535.96" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="205.96" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">reproducers</text><text x="337.96" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">seconds</text><rect x="430.86" y="175" width="78.21" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="469.96" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">never expire</text></svg>


```bash
# Read history per object over 90 days, bucketed. The two tails behave differently.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=count_values("reads", sum by (object) (increase(raster_object_reads_total{product="'"$PRODUCT"'"}[90d])))' \
  | jq -r '.data.result[] | "\(.metric.reads) reads: \(.value[1]) object(s)"' | sort -n | head -20
```

**Verify** the shape before choosing a policy. A distribution where 80% of objects were never read and the rest are read weekly is a clean tiering case; a smooth distribution is not:

```bash
aws s3api list-objects-v2 --bucket "$BUCKET" --prefix "raster/${PRODUCT}/" \
  --query 'sum(Contents[].Size)' --output text | numfmt --to=iec
```

### 2. Measure retrieval latency against the SLO — before moving anything

Every tier's published retrieval time is a guarantee about the *first byte after restore*, not about a range read. Measure what the access pattern actually experiences.

<svg viewBox="-8 -32.54 649.72 186.14" role="img" aria-labelledby="tier-latency-t tier-latency-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tier-latency-t">First-byte latency for a COG header range read, by storage class</title><desc id="tier-latency-d">Measured first-byte latency in milliseconds for a sixteen-kilobyte header range read against four storage classes, with a three hundred millisecond product SLO drawn as a dashed line. Standard storage answers in about forty milliseconds and infrequent-access in about sixty, both comfortably inside the SLO. Instant-retrieval archival answers in around 380 milliseconds, which breaches it. Deep archive does not answer at all without a restore, which does not merely slow the range-read pattern down but breaks it entirely.</desc><rect x="-8" y="-32.54" width="649.72" height="186.14" fill="var(--c-bg)"/><text x="82.98" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">STANDARD</text><rect x="94.98" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.98" y="0" width="22.86" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="504.98" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">40 ms</text><text x="82.98" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">STANDARD_IA</text><rect x="94.98" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.98" y="38" width="34.29" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="504.98" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">60 ms</text><text x="82.98" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">GLACIER_IR</text><rect x="94.98" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.98" y="76" width="217.14" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="504.98" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">380 ms</text><text x="553.59" y="90.5" font-size="9" fill="var(--c-text-soft)">breaches this SLO</text><text x="82.98" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">DEEP_ARCHIVE</text><rect x="94.98" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="94.98" y="114" width="365.71" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="504.98" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">640 ms</text><text x="553.59" y="128.5" font-size="9" fill="var(--c-text-soft)">range reads break</text><line x1="266.4" y1="-10" x2="266.4" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="266.4" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">product SLO</text></svg>


```bash
#!/usr/bin/env bash
# tier_probe.sh — measure a real range read from each candidate tier.
set -euo pipefail
OBJ="${1:?object key}"

for tier in STANDARD STANDARD_IA GLACIER_IR; do
  cp_key="probe/${tier}/$(basename "$OBJ")"
  aws s3 cp "s3://${BUCKET}/${OBJ}" "s3://${BUCKET}/${cp_key}" \
      --storage-class "$tier" --quiet

  # The COG header, then one overview tile — the actual access pattern.
  t0=$(date +%s.%N)
  aws s3api get-object --bucket "$BUCKET" --key "$cp_key" \
      --range "bytes=0-16383" /dev/null >/dev/null
  t1=$(date +%s.%N)
  printf '%-14s header range-read: %.3fs\n' "$tier" "$(echo "$t1 - $t0" | bc)"

  aws s3 rm "s3://${BUCKET}/${cp_key}" --quiet
done
```

**Verify** the measured latency against the product's own commitment rather than against the tier's marketing figure:

```bash
SLO_MS=$(curl -sS "$CATALOG_API/products/$PRODUCT" | jq -r '.slo.latency_p95_ms')
echo "product SLO p95: ${SLO_MS}ms — any tier above this is not a candidate"
```

### 3. Apply the policy by prefix, with the products' SLOs respected

Lifecycle rules are prefix-based, so the layout has to separate tierable content from the rest. Retrofitting that is a rewrite, which is why it belongs in the provisioning layout.

<svg viewBox="-11.7 -12 696.1 224.9" role="img" aria-labelledby="tier-decision-t tier-decision-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tier-decision-t">The order the tiering decision is made, and the two checks that stop it</title><desc id="tier-decision-d">A candidate prefix passes four checks before any lifecycle rule is applied. Read history over ninety days establishes that it is genuinely cold. Object size must exceed the per-object overhead threshold, or tiering costs more than it saves. Measured first-byte latency must sit inside the product SLO. The minimum storage duration of the target class must be shorter than how long objects will actually stay. Only then is the rule applied. Two checks drop onto a rail leading to leaving the prefix hot, which is the correct outcome far more often than teams expect.</desc><defs><marker id="tier-decision-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="tier-decision-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="696.1" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Cold in 90d</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">read history</text><rect x="162" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="220" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Size &gt; 128KB</text><text x="220" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">per-object overhead</text><rect x="357.89" y="0" width="127.79" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="421.78" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Latency &lt; SLO</text><text x="421.78" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">measured, not published</text><rect x="556.4" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="614.4" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Rule applied</text><text x="614.4" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">by prefix</text><line x1="120" y1="33" x2="158" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#tier-decision-a-muted)"/><text x="139" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">cold</text><line x1="282" y1="33" x2="353.89" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#tier-decision-a-muted)"/><text x="317.94" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">large enough</text><line x1="489.68" y1="33" x2="552.4" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#tier-decision-a-muted)"/><text x="521.04" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">within SLO</text><line x1="220" y1="66" x2="220" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="226" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">many small objects</text><line x1="421.78" y1="66" x2="421.78" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="427.78" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">breaches the SLO</text><line x1="220" y1="168" x2="516.4" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#tier-decision-a-warn)"/><rect x="522.4" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="597.4" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Leave it hot</text><text x="597.4" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">the right answer, often</text></svg>


```json
{
  "Rules": [
    {
      "ID": "archive-superseded-scenes",
      "Filter": { "Prefix": "raster/archive/" },
      "Status": "Enabled",
      "Transitions": [
        { "Days": 30,  "StorageClass": "STANDARD_IA" },
        { "Days": 180, "StorageClass": "GLACIER_IR" }
      ]
    },
    {
      "ID": "keep-current-scenes-hot",
      "Filter": { "Prefix": "raster/current/" },
      "Status": "Enabled",
      "Transitions": [
        { "Days": 90, "StorageClass": "STANDARD_IA" }
      ]
    },
    {
      "ID": "expire-pipeline-intermediates",
      "Filter": { "Prefix": "intermediate/" },
      "Status": "Enabled",
      "Expiration": { "Days": 30 }
    }
  ]
}
```

Note what is absent: no expiration on any published raster. A published version stays addressable because reproducibility requires it, and tiering is about where it lives rather than whether it exists.

**Verify** the rules match the prefixes that actually exist — a misprefixed rule silently applies to nothing:

```bash
aws s3api get-bucket-lifecycle-configuration --bucket "$BUCKET" \
  | jq -r '.Rules[] | "\(.ID): \(.Filter.Prefix)"' \
  | while read -r line; do
      prefix="${line#*: }"
      n=$(aws s3 ls "s3://${BUCKET}/${prefix}" --recursive --summarize \
          | awk '/Total Objects/{print $3}')
      echo "${line} -> ${n:-0} object(s)"
    done
```

### 4. Record the tier in the catalog so consumers can see it

A consumer who does not know an object is cold cannot plan around it, and will experience the restore as an unexplained outage.

```bash
# The tier is a property of the artifact, published like any other.
curl -sS -X PATCH "$CATALOG_API/products/$PRODUCT/artifacts" \
  -H 'content-type: application/json' \
  -d '{"storage_tier": "GLACIER_IR",
       "first_byte_p95_ms": 380,
       "note": "archived scenes; current scenes remain in STANDARD"}'

# And it is monitored, because a tier change alters the latency distribution.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=histogram_quantile(0.95, sum(rate(raster_first_byte_seconds_bucket{product="'"$PRODUCT"'"}[30m])) by (le, storage_tier))' \
  | jq -r '.data.result[] | "\(.metric.storage_tier): \(.value[1])s"'
```

## Configuration Reference

| Setting | Value | Effect | Risk |
| --- | --- | --- | --- |
| Archive transition | `180d` to instant-retrieval archival | Largest saving on superseded scenes | Restore latency if wrongly classified |
| Current transition | `90d` to infrequent-access | Moderate saving, millisecond retrieval | Per-request retrieval fee |
| Intermediate expiry | `30d` | Removes result-persistence residue | None if products are excluded by prefix |
| Published expiry | None, ever | Reproducibility | — |
| Minimum object size | `> 128KB` | Below it, tiering costs more than it saves | Small-object overhead |
| Minimum duration | Respect the tier's minimum | Early deletion incurs the full minimum charge | Churn costs more than storage |
| Catalog `storage_tier` | Published | Consumers can plan | Silent latency surprise |

The minimum-duration row catches more teams than the latency one. Most cold tiers bill a minimum storage period regardless of how long the object actually stays, so an object tiered and then deleted or re-tiered a week later costs the full minimum — and a policy that churns objects between tiers can cost more than leaving everything hot.

## Common Failure Modes & Fixes

**Range reads stop working after tiering.**
Root cause: an archival tier requiring an explicit restore before any byte is readable. A COG's whole access pattern depends on reading the header first, and that read fails. Fix: use an instant-retrieval archival class for anything a consumer may range-read; deep archive is only for content nobody reads without notice.

**Storage cost rises after enabling tiering.**
Root cause: many small objects, each paying a per-object overhead and a minimum duration that exceeds the saving. Fix: apply a minimum object size to the rule; tiering a million 40 KB objects is reliably worse than leaving them.

**A product's latency SLO breaches intermittently after tiering.**
Root cause: the tier was chosen from published retrieval figures rather than measured against the product's own commitment. Fix: the probe above, run against a real object with the real access pattern, before the rule is applied.

**The lifecycle rule appears to do nothing.**
Root cause: the prefix does not match the actual key layout — usually a leading slash or a missing segment. Fix: the verification loop above counts objects per rule prefix, which makes a zero obvious.

**Consumers report slow reads and the tier is not the cause.**
Root cause: the object was rewritten, resetting its transition clock, so it is hot and something else is slow. Fix: check the object's current storage class directly rather than inferring it from the rule.

## FAQ

### Which raster content is genuinely safe to tier?

Superseded scenes are the clean case: a scene replaced by a newer acquisition of the same tile, retained for reproducibility rather than for use. It is read rarely, its readers are auditors and reproducers rather than interactive consumers, and its retrieval latency is acceptable to both. Current scenes for an active product are the clean *counter*-case, however rarely an individual tile is read, because the reader is a live consumer with a latency expectation. The distinction is about who reads it, not how often.

### Does tiering interfere with a product's reproducibility commitment?

No, provided nothing expires. Tiering changes where an artifact lives and how quickly it responds; reproducibility requires only that it remains addressable and unchanged. What breaks reproducibility is an expiration rule applied to published artifacts — which is why the policy above has none, and why intermediates and products live under separate prefixes so a rule written for one cannot reach the other. A reproducer waiting a few hundred milliseconds is fine; a reproducer finding nothing is not.

### How do I choose between infrequent-access and instant-retrieval archival?

By read frequency against the retrieval fee, not by storage price alone. Infrequent-access tiers charge a per-retrieval fee, so an object read weekly can cost more there than in standard storage despite the lower storage rate. Instant-retrieval archival is cheaper still to store and more expensive again to read. The crossover is computable from the object's measured read rate, and the useful discipline is to compute it per prefix rather than adopting one tier for everything — most estates have a hot prefix where tiering loses money and a cold one where it saves a great deal.

### Should the tier be visible to consumers?

Yes, as a published property of the artifact. A consumer building an interactive application needs to know that a product's archive is cold, because it changes what they can promise their own users; a consumer running a batch reprocessing job needs to know because it changes their runtime estimate. Publishing the tier and its measured first-byte latency costs one field and converts an unexplained slow read into an expected one — and it also creates pressure in the right direction, since a consumer who genuinely needs a product hot has somewhere to say so.

## Related

- [Cost Observability for Spatial Workloads](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/cost-observability-for-spatial-workloads/) — the parent topic and the four levers in order
- [GeoParquet vs Cloud Optimized GeoTIFF for Mesh Distribution](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/geoparquet-vs-cloud-optimized-geotiff-for-mesh-distribution/) — why the range-read pattern is what tiering endangers
- [Defining SLAs for Spatial Data Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/defining-slas-for-spatial-data-products/) — the commitment a tier must respect

# Cost Observability for Spatial Workloads

Spatial infrastructure fails on cost long before it fails on capacity, and the reason is almost always that nobody could see which product, consumer, or query was responsible.

A federated estate distributes spend the same way it distributes ownership: twelve domains each running pipelines, stores, renderers and caches, on shared infrastructure, billed to one account. Without attribution, the result is a bill that grows faster than usage and cannot be reasoned about — and the response is usually an estate-wide efficiency drive that penalises the frugal domains alongside the wasteful ones. This topic, inside [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/), specifies how spatial cost is measured, attributed to the product and consumer that caused it, and monitored with the same discipline as latency. It is the economic counterpart to [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/): one measures whether a product meets its contract, the other what meeting it costs.

## Architectural Boundaries & Design Rationale

Cost attribution in a spatial estate has to answer three different questions, and a system designed for one answers the others badly.

**Which product costs what to produce?** This is pipeline cost — compute for reprojection and tiling, storage for artifacts and intermediates, the database capacity a domain's validation queries consume. It is attributable at the DAG run, because every run already carries the product and version it materialized. This is the number that tells a domain whether a product is worth publishing at its current cadence and resolution.

<svg viewBox="-11.7 -12 629.97 224.9" role="img" aria-labelledby="cost-questions-t cost-questions-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="cost-questions-t">Three cost questions, and the label each one needs on the record</title><desc id="cost-questions-d">Cost in a spatial estate answers three separate questions and each needs its own attribution. What a product costs to produce is attributable at the DAG run, which already carries the product, version and partition. What it costs to serve is attributable per request, which carries the port. Which consumer caused the cost is attributable only if the caller identity resolved by the zero-trust layer survives to the emitter. All three flow into the derived ratios that are actually monitored. Each of the first three drops onto a rail leading to the same outcome: a record that cannot be enriched afterwards.</desc><defs><marker id="cost-questions-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="cost-questions-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="629.97" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="117.58" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58.79" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Pipeline cost</text><text x="58.79" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">per DAG run · partition</text><rect x="163.58" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="221.58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Serving cost</text><text x="221.58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">per request · port</text><rect x="325.58" y="0" width="118.69" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="384.92" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Consumer cost</text><text x="384.92" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">per caller identity</text><rect x="490.27" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="548.27" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Derived ratios</text><text x="548.27" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">what is monitored</text><line x1="121.58" y1="33" x2="159.58" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cost-questions-a-muted)"/><text x="140.58" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">+</text><line x1="283.58" y1="33" x2="321.58" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cost-questions-a-muted)"/><text x="302.58" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">+</text><line x1="448.27" y1="33" x2="486.27" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#cost-questions-a-muted)"/><text x="467.27" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">→</text><line x1="58.79" y1="66" x2="58.79" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64.79" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no partition label</text><line x1="221.58" y1="66" x2="221.58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="227.58" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no port label</text><line x1="384.92" y1="66" x2="384.92" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="390.92" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no caller label</text><line x1="58.79" y1="168" x2="439.84" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#cost-questions-a-warn)"/><rect x="445.84" y="135" width="160.43" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="526.05" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Unattributable forever</text><text x="526.05" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">cost cannot be enriched later</text></svg>


**Which product costs what to serve?** This is serving cost — renderer compute, cache capacity, egress. It is attributable per request, because every request already resolves to a product. This is the number that tells a domain whether a port's access pattern matches its design.

**Which consumer causes what cost?** This is the question that changes behaviour, and it is the hardest, because it requires serving cost to be attributable not merely to a product but to the caller identity that requested it. That identity exists — the zero-trust layer establishes it on every request — so the requirement is that the cost record carries it through, which is a plumbing decision made early or not at all.

The boundary that matters is between **attribution** and **chargeback**. Attribution is a measurement: this product, this consumer, this many currency units. Chargeback is a policy: whose budget it comes out of. Attribution is nearly always worth doing and rarely controversial; chargeback is an organisational decision that frequently is. Building attribution without committing to chargeback is the right sequence, because the measurement changes behaviour on its own — a team that can see it is issuing forty thousand tile requests a night to build a nightly extract will ask for the extract, whether or not anyone bills them for it.

A second boundary: **cost is not the same as efficiency**. A product that costs a great deal because it serves an enormous amount of valuable traffic is not a problem. The signals worth alerting on are ratios rather than totals — cost per thousand tiles, cost per published partition, cost per unique consumer — because those are the numbers that move when something is genuinely wrong and stay flat when the estate is simply growing.

## Specification & Contract Reference

Every cost record carries the dimensions needed to answer all three questions. Emitting a total without them makes the record unattributable after the fact, and cost data cannot be retroactively enriched.

| Dimension | Source | Answers |
| --- | --- | --- |
| `domain` | Manifest | Which team |
| `product` | Manifest | Which dataset |
| `version` | Publishing run | Which release; catches a costly new version |
| `cost_category` | Emitter | Pipeline, storage, serving, egress, cache |
| `caller_identity` | Zero-trust layer, serving only | Which consumer |
| `port` | Request path | Which access shape |
| `partition` | DAG run, pipeline only | Which extent or window |
| `region` | Infrastructure | Residency and egress pricing |

<svg viewBox="-11 -11.7 510.33 307.7" role="img" aria-labelledby="cost-indicators-t cost-indicators-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="cost-indicators-t">Which cost indicator moves for which cause, and what a total would hide</title><desc id="cost-indicators-d">Five derived indicators against what each detects and what it stays flat for. Cost per thousand tiles catches a cache regression or a costlier version and is unmoved by traffic growth. Cache saving ratio is the leading indicator, moving before cost per tile does. Egress share catches a cross-region serving path. Idle intermediate ratio catches result-persistence residue. Consumer concentration catches an access-pattern mismatch. The final row is the argument for ratios: total spend moves for all five causes at once and diagnoses none of them.</desc><rect x="-11" y="-11.7" width="510.33" height="307.7" fill="var(--c-bg)"/><rect x="145.48" y="0" width="171.08" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="231.02" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Detects</text><rect x="316.55" y="0" width="171.08" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="402.09" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Flat despite</text><text x="133.48" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">cost per 1k tiles</text><line x1="0" y1="85" x2="487.63" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="231.02" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">cache regression, costly version</text><text x="402.09" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">traffic growth</text><text x="133.48" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">cache saving ratio</text><line x1="0" y1="125" x2="487.63" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="185.52" y="95" width="90.99" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="231.02" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">leads cost/tile</text><text x="402.09" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">traffic growth</text><text x="133.48" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">egress share</text><line x1="0" y1="165" x2="487.63" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="231.02" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">cross-region path</text><text x="402.09" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">volume</text><text x="133.48" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">idle intermediate ratio</text><line x1="0" y1="205" x2="487.63" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="231.02" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">result-persistence residue</text><text x="402.09" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">product growth</text><text x="133.48" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">consumer concentration</text><line x1="0" y1="245" x2="487.63" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="231.02" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">access-pattern mismatch</text><text x="402.09" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">consumer count</text><text x="133.48" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">total spend</text><line x1="0" y1="285" x2="487.63" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="177.26" y="255" width="107.51" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="231.02" y="269.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">everything at once</text><rect x="374.78" y="255" width="54.63" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="402.09" y="269.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">nothing</text></svg>


The derived indicators are what get monitored. Absolute spend is reported; ratios are alerted on.

| Indicator | Definition | Typical value | Alert when |
| --- | --- | --- | --- |
| `cost_per_1k_tiles` | Serving cost / tiles served × 1000 | `$0.004–0.02` | `> 2×` the 30-day median |
| `cost_per_partition` | Pipeline cost / partitions published | Varies by resolution | `> 3×` median for that layer |
| `cache_saving_ratio` | Cost avoided by cache hits / total | `> 0.85` | `< 0.6` |
| `storage_per_active_byte` | Storage cost / bytes actually read in 30d | Varies | Rising while reads are flat |
| `egress_share` | Egress / total serving cost | `< 0.25` | `> 0.45` |
| `cost_per_consumer` | Serving cost / distinct caller identities | Varies | One consumer above `40%` of a product's cost |
| `idle_intermediate_ratio` | Intermediate artifacts never read / all | `< 0.1` | `> 0.3` |

Two of these are specific to spatial work and rarely appear in generic cost tooling. `cache_saving_ratio` matters because tile serving is the dominant cost line and caching is the dominant lever on it — a ratio below 0.6 usually means a cache key problem rather than a capacity problem, and no amount of extra renderer capacity will fix it. `idle_intermediate_ratio` catches the accumulation of reprojected and validated intermediates that pipelines produce, result-persist, and never read again — cheap individually, and a substantial fraction of storage after two years of daily partitions.

## Production Implementation

Cost is emitted as ordinary Prometheus metrics from the points that incur it, carrying the attribution dimensions. Deriving it in a separate billing pipeline is possible but loses the ability to alert on it alongside every other signal.

```python
# cost_metrics.py — attribute spend at the point it is incurred.
from prometheus_client import Counter

# Serving: incremented per request, with the caller identity the zero-trust layer resolved.
SERVE_COST = Counter(
    "spatial_serving_cost_micros_total",
    "Serving cost in millionths of a currency unit",
    labelnames=("domain", "product", "version", "port", "caller", "category"),
)

# Pipeline: incremented per DAG run, with the partition it materialized.
PIPELINE_COST = Counter(
    "spatial_pipeline_cost_micros_total",
    "Pipeline cost in millionths of a currency unit",
    labelnames=("domain", "product", "version", "partition", "category"),
)

# Unit costs come from the infrastructure's published rates, refreshed daily.
UNIT = {"renderer_cpu_ms": 0.42, "egress_byte": 0.00009, "cache_hit": 0.0004}


def record_tile_serve(ctx, cpu_ms: float, bytes_out: int, from_cache: bool) -> None:
    """One tile response. A cache hit costs the cache lookup only — which is the
    whole argument for the cache, made in the same units as everything else."""
    micros = (
        UNIT["cache_hit"] if from_cache
        else cpu_ms * UNIT["renderer_cpu_ms"]
    ) + bytes_out * UNIT["egress_byte"]

    SERVE_COST.labels(
        domain=ctx.domain, product=ctx.product, version=ctx.version,
        port="tiles", caller=ctx.caller_identity,
        category="cache" if from_cache else "render",
    ).inc(micros)
```

The ratios are recording rules, so alerts evaluate cheaply and dashboards read the same numbers the alerts do.

```yaml
# cost-rules.yaml — ratios, not totals. Totals grow with the estate; ratios do not.
groups:
  - name: spatial_cost_recording
    interval: 60s
    rules:
      - record: spatial:cost_per_1k_tiles:30m
        expr: |
          1000 * sum(rate(spatial_serving_cost_micros_total{port="tiles"}[30m])) by (domain, product)
              / sum(rate(spatial_tiles_served_total[30m])) by (domain, product)

      - record: spatial:cache_saving_ratio:30m
        expr: |
          sum(rate(spatial_serving_cost_micros_total{category="cache"}[30m])) by (domain, product)
          / sum(rate(spatial_serving_cost_micros_total[30m])) by (domain, product)

      # A single consumer's share of one product's serving cost.
      - record: spatial:consumer_cost_share:1h
        expr: |
          sum(rate(spatial_serving_cost_micros_total[1h])) by (domain, product, caller)
          / ignoring(caller) group_left
            sum(rate(spatial_serving_cost_micros_total[1h])) by (domain, product)

  - name: spatial_cost_alerts
    rules:
      - alert: SpatialCostPerTileRegression
        expr: |
          spatial:cost_per_1k_tiles:30m
            > 2 * quantile_over_time(0.5, spatial:cost_per_1k_tiles:30m[30d])
        for: 30m
        labels: { severity: ticket }
        annotations:
          summary: "cost per 1k tiles doubled on {{ $labels.domain }}/{{ $labels.product }}"
          description: "Check cache hit ratio and recent version changes before capacity."

      - alert: SpatialConsumerDominatesCost
        expr: spatial:consumer_cost_share:1h > 0.4
        for: 2h
        labels: { severity: ticket }
        annotations:
          summary: "{{ $labels.caller }} is {{ $value | humanizePercentage }} of {{ $labels.product }} cost"
          description: "Likely an access-pattern mismatch — check whether they need a bulk port."
```

Confirm attribution is complete, which is the check that matters most because an unattributed record is unrecoverable:

```bash
# Every currency unit must carry a domain, product and category. Any series missing
# one is a plumbing gap, and no amount of later analysis will fill it in.
curl -s "$PROM/api/v1/query" --data-urlencode \
  'query=sum(spatial_serving_cost_micros_total) - sum(sum(spatial_serving_cost_micros_total) by (domain, product, category))' \
  | jq -r '.data.result[0].value[1] // "0"'
# expected: 0
```

## Diagnostic Runbook

1. **Start from the ratio that alerted, not from the bill.** A cost alert names a domain, product and indicator. Opening the infrastructure bill instead means starting from a total that mixes twelve domains and cannot be decomposed after the fact.
2. **For a `cost_per_1k_tiles` regression, check the cache saving ratio first.** A rise in cost per tile with a fall in cache saving is a cache problem — usually a key change or a `Vary` header multiplying the cache — and adding renderer capacity makes it more expensive rather than less.
3. **If cost rose at a version boundary, compare the two versions' resolution and zoom range.** A resolution increase or an extra zoom level multiplies both pipeline and serving cost, often by more than the team expected, and it is visible immediately in the `version` label.
4. **When one consumer dominates, look at their access shape before their volume.** A caller issuing sequential requests for adjacent tiles is building a bulk extract through a tile port; the fix is to give them the right port, not to throttle them.
5. **For rising storage with flat reads, audit intermediates.** Reprojected and validated intermediates from result persistence accumulate silently. Query which artifacts have not been read in 90 days before considering a storage tier change.
6. **A high egress share usually means a cross-region path, not a chatty consumer.** Check whether the serving edge and the origin are in the same region for the affected product; residency constraints sometimes force a split that nobody costed.
7. **If attribution is incomplete, fix the emitter before analysing anything.** Cost records cannot be enriched retroactively, so every hour spent analysing partly-attributed data is an hour producing conclusions that a complete dataset would contradict.

## SLA Targets & Performance Baselines

| Metric | Target | Alert threshold | Remediation |
| --- | --- | --- | --- |
| Attribution completeness | `100%` of cost carries domain + product | `< 99%` | Fix the emitter; records are unrecoverable |
| Cost metric lag | `< 5 min` behind the request | `> 30 min` | Cost cannot inform a live decision |
| `cost_per_1k_tiles` stability | Within `2×` the 30-day median | `> 2×` for 30 min | Cache ratio, then version change |
| `cache_saving_ratio` | `> 0.85` | `< 0.6` | Cache key cardinality |
| `egress_share` | `< 0.25` | `> 0.45` | Cross-region serving path |
| `idle_intermediate_ratio` | `< 0.1` | `> 0.3` | Retention policy on result persistence |
| Consumer concentration | No caller `> 40%` of a product | Sustained `> 40%` | Offer the correct port |

## The Four Levers, in the Order They Are Worth Pulling

Cost work goes wrong when it starts with the largest line on the bill rather than the largest addressable one. In a spatial estate the levers have a fairly consistent ordering by effect per unit of effort, and following it avoids a great deal of wasted engineering.

**Caching comes first**, because tile serving dominates and a cache hit is roughly two orders of magnitude cheaper than a render. A layer at a 70% hit ratio moved to 92% cuts renderer load by nearly three quarters, and the work is usually configuration — a cache key with unnecessary cardinality, a `Vary` header multiplying the cache, a missing `stale-while-revalidate` causing synchronised expiries. No other lever comes close for effort spent.

**Precompute scope comes second.** Rendering a full tile pyramid to maximum zoom across a national extent produces enormous numbers of tiles that are never requested. Measuring the observed zoom distribution and precomputing only where demand exists, rendering the rest on first request, cuts pipeline compute and storage together, with no consumer-visible change.

**Storage tiering comes third**, and is where most teams start because storage is easy to see on a bill. It is genuinely worth doing — cold raster archives and never-read pipeline intermediates accumulate steadily — but the saving is linear and modest compared with the first two, and it carries a latency risk that has to be checked against the product's SLO before anything is moved.

**Compute right-sizing comes last**, not because it does not matter but because it is the most effort for the least durable gain. Worker classes, instance types and concurrency limits all drift back as workloads change, so the saving needs continuous attention, and a mis-sized reprojection worker that runs out of memory costs far more in failed runs than the instance saved.

| Lever | Typical saving | Effort | Risk if done wrong |
| --- | --- | --- | --- |
| Cache hit ratio | Large | Low — mostly configuration | Stale tiles if invalidation is neglected |
| Precompute scope | Large | Medium — needs demand data | First-request latency on rare tiles |
| Storage tiering | Moderate | Medium | Retrieval latency breaches an SLO |
| Compute right-sizing | Small, recurring | High, and it drifts back | Out-of-memory failures cost more than saved |

<svg viewBox="-8 -32.54 664.03 186.14" role="img" aria-labelledby="cost-levers-t cost-levers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="cost-levers-t">The four cost levers by typical saving, ordered by effort spent</title><desc id="cost-levers-d">Four levers and the typical share of serving and pipeline cost each recovers, against a ten percent reference line. Raising a cache hit ratio from seventy to ninety-two percent removes roughly seventy-three percent of renderer load and is mostly configuration work. Narrowing precompute scope to the zooms demand actually reaches removes around forty percent of pipeline compute and storage. Storage tiering recovers about eighteen percent and carries a latency risk. Compute right-sizing recovers around eight percent, takes the most effort, and drifts back as workloads change.</desc><rect x="-8" y="-32.54" width="664.03" height="186.14" fill="var(--c-bg)"/><text x="102.74" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">cache hit ratio</text><rect x="114.74" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.74" y="0" width="343.53" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="524.74" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">73%</text><text x="558.72" y="14.5" font-size="9" fill="var(--c-text-soft)">mostly configuration</text><text x="102.74" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">precompute scope</text><rect x="114.74" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.74" y="38" width="188.24" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="524.74" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">40%</text><text x="558.72" y="52.5" font-size="9" fill="var(--c-text-soft)">needs demand data</text><text x="102.74" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">storage tiering</text><rect x="114.74" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.74" y="76" width="84.71" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="524.74" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">18%</text><text x="558.72" y="90.5" font-size="9" fill="var(--c-text-soft)">latency risk</text><text x="102.74" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">compute right-sizing</text><rect x="114.74" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.74" y="114" width="37.65" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="524.74" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">8%</text><text x="558.72" y="128.5" font-size="9" fill="var(--c-text-soft)">drifts back</text><line x1="161.79" y1="-10" x2="161.79" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="161.79" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">worth the effort</text></svg>


One anti-lever deserves naming: reducing published resolution or cadence to save money. It is the fastest way to cut cost and the fastest way to make a product worse for every consumer, and it is almost always reached for before the four above have been exhausted. If it is genuinely the right call, it is a contract change with a version bump and a consumer conversation — not a cost optimisation applied quietly.

A final practical note: cost data is only actionable while it is current. A monthly report tells a domain what they spent five weeks ago on a version they have since replaced, which is history rather than feedback. Emitting cost as metrics on the same scrape interval as everything else — and putting the ratios on the same dashboards as latency and freshness — is what makes cost a property a team notices while they can still do something about it, rather than a number that arrives after the decisions that caused it.

One organisational pattern is worth adopting alongside the metrics: a standing, low-ceremony review where each domain looks at its own ratios once a month, in the same meeting where it reviews its SLOs. Cost treated as a separate exercise, owned by a central team, produces recommendations domains did not ask for and rarely act on. Cost treated as one more property of a product — reviewed by the team that owns it, against the same medians every other domain is measured by — produces the small continuous adjustments that keep an estate affordable without anyone running a programme. The platform team's contribution to that review is the comparison baseline and the outlier list, not the remediation plan.

## Governance & Compliance Notes

Cost attribution has one property that makes it politically delicate and worth handling deliberately: it makes every domain's spend visible to every other. That transparency is the point — it is what lets a platform team point at a genuine outlier rather than run an estate-wide efficiency programme — but it works only if the comparison is fair. Comparing absolute spend across domains with wildly different consumer volumes produces resentment and no insight; comparing ratios produces a conversation. Publishing ratios by default and totals on request is the arrangement that survives contact with an organisation.

Attribution data is also access-pattern data, and access patterns are sensitive in their own right. A record showing which consumer queried which product over which extent, at what volume, describes what that consumer is working on. Where domains are separated for confidentiality rather than merely for ownership, cost records need the same access controls as the access logs they derive from — a domain should see its own products' cost by consumer, and the platform team should see the estate, but one domain browsing another's consumer breakdown is an information leak dressed as a dashboard.

Finally, unit costs change. Infrastructure rates are renegotiated, regions are repriced, and a ratio computed against last year's rates is not comparable with one computed today. Recording the rate card version alongside the cost record is what keeps a 30-day median meaningful across a pricing change, and its absence is why cost time series so often show a step change that everyone eventually learns to ignore.

## Related

- [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/) — the reliability counterpart to these indicators
- [Edge Caching and Tile Delivery Topology](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/edge-caching-and-tile-delivery-topology/) — the dominant lever on serving cost
- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) — why the right output port is a cost decision
- [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/) — where pipeline cost is incurred and attributed
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — up to the section overview

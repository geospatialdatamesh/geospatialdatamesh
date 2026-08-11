# Monitoring Vector Query p95 Latency

Measuring the p95 latency of PostGIS and vector-tile queries requires histogram instrumentation, not a naive average, because spatial query cost is heavy-tailed: a handful of large-bbox or high-vertex requests dominate the experience that consumers actually feel. This operation wires bucketed latency histograms into a Prometheus SLI, computes the 95th percentile with `histogram_quantile`, and pages when a per-domain p95 breaches its published ceiling. It implements the latency indicator specified in [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/) within the [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) practice, and sits beside [Prometheus Alerting Rules for Tile Availability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/prometheus-alerting-rules-for-tile-availability/) so a domain covers both latency and availability of its serving layer.

<svg viewBox="-11.7 -12 866.13 224.9" role="img" aria-labelledby="p95-path-t p95-path-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="p95-path-t">The path a single vector query takes from execution to a page</title><desc id="p95-path-d">A vector query is timed in the service, observed into a labelled histogram bucket, scraped by Prometheus over mTLS, reduced to a recorded p95 SLI every 30 seconds, and compared against the 500ms ceiling. Breaching the ceiling for a sustained five minutes routes a page to on-call; any step that loses the domain or le label drops the query out of the SLI entirely.</desc><defs><marker id="p95-path-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="p95-path-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="866.13" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="currentColor" text-anchor="middle" font-weight="700">PostGIS query</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">timed in the service</text><rect x="174.56" y="0" width="142.27" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="245.7" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Histogram observe</text><text x="245.7" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">domain · layer · le</text><rect x="374.11" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="432.11" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Scrape</text><text x="432.11" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">mTLS, 30s</text><rect x="549.87" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="607.87" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Recorded p95</text><text x="607.87" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">histogram_quantile</text><rect x="726.43" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="2"/><text x="784.43" y="31" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Alert</text><text x="784.43" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">p95 &gt; 500ms for 5m</text><line x1="120" y1="33" x2="170.56" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#p95-path-a-muted)"/><text x="145.28" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">duration</text><line x1="320.84" y1="33" x2="370.11" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#p95-path-a-muted)"/><text x="345.47" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">buckets</text><line x1="494.11" y1="33" x2="545.87" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#p95-path-a-muted)"/><text x="519.99" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">rate[5m]</text><line x1="669.87" y1="33" x2="722.43" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#p95-path-a-muted)"/><text x="696.15" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">compare</text><line x1="245.7" y1="66" x2="245.7" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="251.7" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">label dropped</text><line x1="607.87" y1="66" x2="607.87" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="613.87" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">le lost → NaN</text><line x1="245.7" y1="168" x2="651.35" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#p95-path-a-warn)"/><rect x="657.35" y="135" width="185.07" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="749.89" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Query invisible to the SLI</text><text x="749.89" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">no page, no evidence</text></svg>


## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Prometheus | `>= 2.45` | Native `histogram_quantile` support |
| Instrumentation | `prometheus_client` (Python) or equivalent | Emits a `Histogram` metric |
| Query backend | PostGIS `>= 3.3` behind a vector-tile service | `EPSG:4326` storage, `EPSG:3857` tiles |
| Histogram metric | `vector_query_duration_seconds_bucket` | Labelled by `domain`, `layer` |
| Bucket layout | `le` boundaries spanning `5ms`–`5s` | Must bracket the SLA ceiling |
| SLO target | p95 `< 300ms` per domain | Alert ceiling `500ms` |
| Access role | `prometheus-rules-editor` (RBAC) | Apply recording/alert rules |
| Scrape security | mTLS to the exporter | Zero-trust scrape path |

## Step-by-Step Implementation

Each step yields a working fragment and a command that proves it before the next.

### 1. Instrument the query path with a histogram

A histogram pre-buckets observations so a percentile can be estimated server-side. Choose `le` boundaries that bracket the SLA ceiling tightly — clustered buckets around `300ms` give an accurate p95 where it matters.

<svg viewBox="-11 -11.7 580.93 227.7" role="img" aria-labelledby="p95-metric-choice-t p95-metric-choice-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="p95-metric-choice-t">Why a bucketed histogram is the only metric type that yields a fleet-wide p95</title><desc id="p95-metric-choice-d">Three candidate instrumentations compared on four properties. A mean is cheap and aggregates across replicas but cannot express a percentile at all. A Prometheus summary computes quantiles accurately per instance but those quantiles cannot be aggregated, so a fleet p95 is unrecoverable. A histogram aggregates across every replica and supports percentiles, at the cost of accuracy that depends on where the bucket boundaries sit.</desc><rect x="-11" y="-11.7" width="580.93" height="227.7" fill="var(--c-bg)"/><rect x="162.23" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="228.23" y="23" font-size="11.6" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Mean latency</text><rect x="294.23" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="360.23" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Summary</text><rect x="426.23" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="492.23" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Histogram</text><text x="150.23" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Expresses a percentile</text><line x1="0" y1="85" x2="558.23" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="213.02" y="55" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="228.23" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="342.16" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="360.23" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="474.16" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="492.23" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="150.23" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Aggregates across replicas</text><line x1="0" y1="125" x2="558.23" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="210.16" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="228.23" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="345.02" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="360.23" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="474.16" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="492.23" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="150.23" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Survives a heavy tail</text><line x1="0" y1="165" x2="558.23" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="202.68" y="135" width="51.1" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="228.23" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">hidden</text><rect x="321.13" y="135" width="78.21" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="360.23" y="149.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">per-pod only</text><rect x="466.01" y="135" width="52.45" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="492.23" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">visible</text><text x="150.23" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Accuracy depends on</text><line x1="0" y1="205" x2="558.23" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="228.23" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">nothing</text><text x="360.23" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">sliding window</text><text x="492.23" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">bucket placement</text></svg>


```python
# vector_metrics.py — histogram instrumentation on the spatial query path.
from prometheus_client import Histogram
import time

VECTOR_QUERY = Histogram(
    "vector_query_duration_seconds",
    "PostGIS/vector-tile query latency",
    labelnames=("domain", "layer"),
    # Buckets clustered around the 300ms SLA so the p95 estimate is sharp.
    buckets=(0.005, 0.025, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 1.0, 2.5, 5.0),
)

def run_vector_query(domain: str, layer: str, execute) -> object:
    start = time.perf_counter()
    try:
        return execute()             # runs the PostGIS / MVT query
    finally:
        # Idempotent observation: one sample per query, always recorded.
        VECTOR_QUERY.labels(domain=domain, layer=layer).observe(
            time.perf_counter() - start
        )
```

**Verify:** confirm the bucket series is exposed on the metrics endpoint.

```bash
curl -s http://localhost:8000/metrics | grep vector_query_duration_seconds_bucket | head
```

### 2. Record the p95 as an SLI

Compute the 95th percentile from the bucket rates, grouped by `domain` and preserving the `le` label the quantile function needs. Recording it keeps the alert expression cheap.

```yaml
# vector-latency-rules.yaml
groups:
  - name: vector_latency_recording
    interval: 30s
    rules:
      - record: vector:query_latency:p95_5m
        expr: |
          histogram_quantile(
            0.95,
            sum(rate(vector_query_duration_seconds_bucket[5m])) by (le, domain)
          )
```

**Verify:** parse and validate the rule file.

```bash
promtool check rules vector-latency-rules.yaml
```

### 3. Alert when p95 breaches the ceiling

Page when the recorded p95 exceeds `500ms` for a sustained window, keeping the objective (`300ms`) and the alert ceiling (`500ms`) distinct so normal variance does not page.

<svg viewBox="-8 -32.54 646.24 224.14" role="img" aria-labelledby="p95-domain-spread-t p95-domain-spread-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="p95-domain-spread-t">Per-domain p95 against the 300ms objective and the 500ms alert ceiling</title><desc id="p95-domain-spread-d">Five domains measured over the same five-minute window. Parcels sits at 612 milliseconds and imagery at 540, both past the 500 millisecond alert ceiling drawn as a dashed line. Basemap at 288, hydrology at 194 and admin boundaries at 96 are inside the 300 millisecond objective. The gap between the two breaching domains and the rest is the heavy tail of large bounding-box requests.</desc><rect x="-8" y="-32.54" width="646.24" height="224.14" fill="var(--c-bg)"/><text x="89.22" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">parcels</text><rect x="101.22" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="101.22" y="0" width="349.71" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="511.22" y="14.5" font-size="10" fill="var(--c-danger)" font-weight="700">612ms</text><text x="556.86" y="14.5" font-size="9" fill="var(--c-text-soft)">large-bbox tail</text><text x="89.22" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">imagery</text><rect x="101.22" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="101.22" y="38" width="308.57" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="511.22" y="52.5" font-size="10" fill="var(--c-danger)" font-weight="700">540ms</text><text x="556.86" y="52.5" font-size="9" fill="var(--c-text-soft)">reprojection cost</text><text x="89.22" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">basemap</text><rect x="101.22" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="101.22" y="76" width="164.57" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="511.22" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">288ms</text><text x="556.86" y="90.5" font-size="9" fill="var(--c-text-soft)">near objective</text><text x="89.22" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">hydrology</text><rect x="101.22" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="101.22" y="114" width="110.86" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="511.22" y="128.5" font-size="10" fill="var(--c-green-text)" font-weight="700">194ms</text><text x="89.22" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">admin-boundaries</text><rect x="101.22" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="101.22" y="152" width="54.86" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="511.22" y="166.5" font-size="10" fill="var(--c-green-text)" font-weight="700">96ms</text><line x1="386.93" y1="-10" x2="386.93" y2="180" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="386.93" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">ceiling 500ms</text></svg>


```yaml
  - name: vector_latency_alerts
    rules:
      - alert: VectorQueryP95Breach
        expr: vector:query_latency:p95_5m > 0.5
        for: 5m
        labels:
          severity: page
          slo: vector_p95
        annotations:
          summary: "p95 latency breach on {{ $labels.domain }} vector queries"
          description: "p95 above 500ms ceiling (300ms objective) for 5m."
```

**Verify:** confirm the combined file still validates.

```bash
promtool check rules vector-latency-rules.yaml
```

### 4. Prove the alert with a unit test

Drive a synthetic bucket series whose mass sits above the ceiling and assert the page fires.

```yaml
# vector-latency-tests.yaml
rule_files:
  - vector-latency-rules.yaml
evaluation_interval: 30s
tests:
  - interval: 30s
    input_series:
      - series: 'vector_query_duration_seconds_bucket{le="0.5",domain="parcels"}'
        values: '0+2x40'
      - series: 'vector_query_duration_seconds_bucket{le="+Inf",domain="parcels"}'
        values: '0+20x40'     # most mass beyond 500ms → p95 > 0.5
    alert_rule_test:
      - eval_time: 6m
        alertname: VectorQueryP95Breach
        exp_alerts:
          - exp_labels:
              severity: page
              slo: vector_p95
              domain: parcels
```

**Verify:** run the behavioural test.

```bash
promtool test rules vector-latency-tests.yaml
```

### 5. Confirm the SLI in the query console

Evaluate the recorded percentile directly so you see the live per-domain p95, not just the alert state.

```bash
curl -s 'http://localhost:9090/api/v1/query?query=vector:query_latency:p95_5m' \
  | jq '.data.result[] | {domain: .metric.domain, p95: .value[1]}'
```

## Configuration Reference

| Field | Scope | Required value | Effect |
|-------|-------|----------------|--------|
| `buckets` | histogram | span `5ms`–`5s` clustered near ceiling | Determines p95 estimate accuracy |
| quantile arg | recording expr | `0.95` | The percentile computed |
| `by (le, domain)` | recording expr | preserve `le` | `histogram_quantile` requires the `le` label |
| `[5m]` window | recording expr | `5m` | Smoothing window for the rate |
| ceiling | alert expr | `0.5` (seconds) | p95 threshold that pages |
| objective | published SLA | `0.3` (seconds) | Target the ceiling protects |
| `for` | alert | `5m` | Debounce against transient spikes |
| `severity` | alert label | `page` | Alertmanager routing key |

## Common Failure Modes & Fixes

**`histogram_quantile` returns `NaN`.**
Root cause: the `le` label was dropped in the `by ()` aggregation, so the function has no buckets to interpolate. Fix: always include `le` in the recording rule's `by (le, domain)` clause.

**p95 reads suspiciously round, like exactly `0.3`.**
Root cause: the estimate is being clamped to a bucket boundary because too few buckets straddle the ceiling. Fix: add `le` boundaries around `300ms` (for example `0.2, 0.3, 0.4`) so interpolation has resolution where the SLA lives.

**p95 looks healthy but consumers report slowness.**
Root cause: a heavy-tail of large-bbox queries lives beyond your largest finite bucket, collapsing into `+Inf` and dragging the true p99 out of view. Fix: extend the top buckets and consider alerting on p99 as well; large-bbox jobs may belong on the async path from [Optimizing Async Execution for Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/optimizing-async-execution-for-spatial-joins/).

**Alert flaps around the ceiling.**
Root cause: p95 hovers near `500ms` and the `for` duration is too short. Fix: widen `for` to `5m` and confirm the objective/ceiling gap is wide enough to absorb normal variance.

**Per-domain series missing after a deploy.**
Root cause: the instrumentation was called without the `domain`/`layer` labels on one code path. Fix: make the labelled `observe` mandatory in the query wrapper so no path emits an unlabelled sample.

## FAQ

### Why a histogram instead of a summary?

A Prometheus summary computes quantiles client-side per instance and cannot be aggregated across replicas, so a fleet-wide p95 is impossible to recover from summaries. A histogram exposes raw buckets that `histogram_quantile` aggregates across every replica of a domain's service, which is exactly what a per-domain SLI needs. The trade-off is that accuracy depends on bucket placement, so buckets are clustered around the SLA ceiling.

### How do I pick bucket boundaries for spatial queries?

Bracket the SLA ceiling densely and let the tails be coarse. With a `300ms` objective, boundaries at `0.2, 0.3, 0.4, 0.5` give sharp interpolation where decisions are made, while `1.0, 2.5, 5.0` capture the heavy-tail large-bbox queries without wasting resolution. Always include a boundary at or just above the alert ceiling so the p95 estimate near it is not clamped.

### Should latency be scoped per layer or per domain?

Record per `domain` for the pageable SLI so on-call is not fragmented, but keep a `layer` label available for drill-down. A single high-vertex layer can dominate a domain's p95, and the layer label lets a responder localise it without a separate alert per layer.

### Does this replace request tracing?

No — the two are complementary. The p95 SLI tells you *that* a domain's latency contract is breaching over a window; a distributed trace tells you *why* one request was slow. When the p95 alert fires, follow it into [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/) to find the span — the PostGIS scan, the reprojection, the network hop — that consumed the budget.

### How should the SLI treat queries the service rejected?

Exclude rejections from the latency SLI and count them in the availability SLI instead, or the two indicators will lie to each other. A request rejected at the contract gate in three milliseconds is fast and unsuccessful; leaving it in the histogram drags p95 downward exactly when a bad deploy is rejecting everything, so latency looks superb during an outage. The rule is that the latency SLI measures only requests the service genuinely attempted to serve — successes and server-side errors — while client-side rejections belong to availability and to the contract-violation counter. Instrumenting the wrapper so that the histogram observation happens only on the served path, rather than in a blanket `finally`, is what enforces this in practice.

### Does p95 stay meaningful when one layer dominates a domain's traffic?

Only if you keep the layer label available for drill-down. A domain whose basemap layer carries ninety percent of requests has a p95 that is effectively the basemap's p95, and a serious regression in a low-volume but high-value layer — the parcels layer an internal application depends on — can be entirely invisible in the aggregate. Keep the pageable SLI at domain scope so on-call is not fragmented across dozens of alerts, but record the per-layer percentile as a non-paging recording rule so a responder can immediately see whether the breach is spread across the domain or concentrated in one layer. The first question after a p95 page is always "which layer", and the answer should already be recorded rather than needing an ad-hoc query.

## Related

- Up to the parent: [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/)
- [Prometheus Alerting Rules for Tile Availability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/prometheus-alerting-rules-for-tile-availability/) — the availability half of the serving-layer contract
- [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/) — the per-request view that explains a breached p95
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — up to the section overview

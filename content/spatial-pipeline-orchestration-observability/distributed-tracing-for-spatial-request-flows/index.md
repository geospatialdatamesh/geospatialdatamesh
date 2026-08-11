# Distributed Tracing for Spatial Request Flows

Reconstructing the full journey of a single tile or feature request as it crosses ingress, routing, serving backends, and PostGIS — with the spatial parameters of the request attached to every span — so a slow or wrong answer can be diagnosed at the hop that caused it rather than guessed at from aggregate metrics.

In a federated spatial mesh a single map interaction fans out across services that no one team owns end to end, and when one turns slow the aggregate dashboards described in [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/) tell you *that* a latency SLO is burning but never *where*. This page sits within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) and establishes distributed tracing as the per-request counterpart to those metrics: an OpenTelemetry trace that stitches ingress, cross-domain routing, tile and vector backends, and the PostGIS query into one causally-ordered waterfall, with spatial attributes — bounding box, CRS, tile `z/x/y` — recorded on the spans so a responder can see that the cost lived in a large-bbox scan against an unindexed geometry column rather than in the network. Tracing is what converts a burning error budget into a specific, fixable span.

*Figure — A trace waterfall for one tile request: nested spans across ingress, routing, tile backend, and PostGIS, each carrying spatial attributes.*

<svg viewBox="0 0 760 340" role="img" aria-labelledby="trace-title trace-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="trace-title">Distributed trace waterfall across mesh hops</title>
  <desc id="trace-desc">A root span for the ingress GET /tiles request spans the full width of the trace. Nested inside it, a routing span starts slightly later and is narrower. Inside that, a tile-backend span, and inside that a PostGIS query span that consumes most of the remaining time, followed by a short MVT-encode span. Each bar is annotated with spatial attributes such as CRS, bounding box, and tile coordinates.</desc>
  <rect x="0" y="0" width="760" height="340" fill="var(--c-bg)"/>
  <g font-family="var(--font-sans)">
    <line x1="150" y1="46" x2="710" y2="46" stroke="var(--c-text-soft)" stroke-width="1" opacity="0.5"/>
    <text x="150" y="38" font-size="10.5" fill="var(--c-text-soft)" text-anchor="start">0 ms</text>
    <text x="710" y="38" font-size="10.5" fill="var(--c-text-soft)" text-anchor="end">210 ms</text>
  </g>
  <g text-anchor="start">
    <rect x="150" y="58" width="560" height="34" rx="7" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="162" y="79" font-size="11.5" font-weight="700" fill="var(--c-teal)" text-anchor="start">ingress · GET /tiles</text>
    <text x="704" y="79" font-size="10" fill="var(--c-text-soft)" text-anchor="end">210 ms</text>
    <rect x="196" y="100" width="470" height="34" rx="7" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.5"/>
    <text x="208" y="121" font-size="11.5" font-weight="600" text-anchor="start">routing · resolve domain</text>
    <text x="660" y="121" font-size="10" fill="var(--c-text-soft)" text-anchor="end">176 ms</text>
    <rect x="240" y="142" width="392" height="34" rx="7" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.5"/>
    <text x="252" y="163" font-size="11.5" font-weight="600" text-anchor="start">tile-backend · render</text>
    <text x="626" y="163" font-size="10" fill="var(--c-text-soft)" text-anchor="end">150 ms</text>
    <rect x="286" y="184" width="300" height="34" rx="7" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/>
    <text x="298" y="205" font-size="11.5" font-weight="700" text-anchor="start">postgis · ST_AsMVT</text>
    <text x="580" y="205" font-size="10" fill="var(--c-text-soft)" text-anchor="end">118 ms</text>
    <rect x="592" y="226" width="60" height="34" rx="7" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.5"/>
    <text x="586" y="247" font-size="10.5" font-weight="600" text-anchor="end">encode</text>
  </g>
  <g text-anchor="start" font-size="10" fill="var(--c-text-soft)">
    <text x="150" y="290" text-anchor="start">span attributes:</text>
    <text x="150" y="308" font-weight="600" fill="currentColor" text-anchor="start">crs=EPSG:3857 · z/x/y=12/2048/1361 · bbox=[…] · rows=8421</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

Tracing is a cross-cutting concern that must respect the same domain boundaries as everything else in the mesh. The platform owns the trace backbone — the context-propagation convention, the collector, and the sampling policy — while each domain owns the spans it emits and the spatial attributes it attaches, because only the domain team knows which of its operations are worth a dedicated span and which attributes make a trace diagnosable. This mirrors the ownership model of [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/): a domain exposes a stable tracing contract at its edge — it will continue a trace it receives and propagate context to its callees — but it is free to instrument its internals as it sees fit.

A trace is built from spans arranged in a causal tree. The **root span** is opened at ingress when a request arrives without an upstream context; every subsequent hop opens a **child span** whose parent is carried in the incoming request, so the collector can reassemble the tree even though no single service saw the whole path. The identifier that threads the tree is the W3C `traceparent`, and its faithful propagation across every hop — including the asynchronous ones — is the single hardest part of the pattern, which is why it has its own procedure in [Propagating Trace Context Through Tile Pipelines](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/propagating-trace-context-through-tile-pipelines/). Without unbroken propagation the tree fractures into disconnected fragments and the diagnostic value collapses.

<svg viewBox="-8 -11 657.95 196" role="img" aria-labelledby="dt-span-budget-t dt-span-budget-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="dt-span-budget-t">Where the 210 milliseconds of a slow tile request actually went</title><desc id="dt-span-budget-d">Five spans from one traced tile request, measured against a 200 millisecond budget drawn as a dashed line. The PostGIS ST_AsMVT query took 118 milliseconds, more than half the total. Reprojection from EPSG:4326 to EPSG:3857 took 34, the domain-resolution lookup 22, MVT encoding 19, and the gateway hop 17. The shape is typical: the query dominates, and shaving the gateway or the encoder cannot recover a breached budget when the database is over half the trace.</desc><rect x="-8" y="-11" width="657.95" height="196" fill="var(--c-bg)"/><text x="103.98" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">postgis · ST_AsMVT</text><rect x="115.98" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.98" y="0" width="337.14" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="525.98" y="14.5" font-size="10" fill="var(--c-danger)" font-weight="700">118ms</text><text x="571.63" y="14.5" font-size="9" fill="var(--c-text-soft)">56% of the trace</text><text x="103.98" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">reproject 4326→3857</text><rect x="115.98" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.98" y="38" width="97.14" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="525.98" y="52.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">34ms</text><text x="103.98" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">domain resolution</text><rect x="115.98" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.98" y="76" width="62.86" height="22" rx="5" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="1"/><text x="525.98" y="90.5" font-size="10" fill="var(--c-teal-text)" font-weight="700">22ms</text><text x="103.98" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">MVT encode</text><rect x="115.98" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.98" y="114" width="54.29" height="22" rx="5" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="1"/><text x="525.98" y="128.5" font-size="10" fill="var(--c-teal-text)" font-weight="700">19ms</text><text x="103.98" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">gateway hop</text><rect x="115.98" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.98" y="152" width="48.57" height="22" rx="5" fill="var(--c-text-soft)" stroke="var(--c-text-soft)" stroke-width="1"/><text x="525.98" y="166.5" font-size="10" fill="var(--c-text-soft)" font-weight="700">17ms</text></svg>


What makes a spatial trace worth more than a generic one is the attributes. A span that records only `http.status_code` tells you a request was slow; a span that also records `crs`, `bbox`, tile `z/x/y`, and the row count returned tells you the request was slow *because* it asked for a continent-scale bounding box at a low zoom against a layer whose geometry column was missing a spatial index. Three spatial-specific concerns shape the design. First, *attribute discipline*: bbox and CRS belong on spans as low-cardinality, queryable attributes, never baked into the span name, or the backend's cardinality explodes. Second, *sampling that preserves the interesting traces*: uniform head sampling discards exactly the rare slow large-bbox requests you most need, so the policy combines a low baseline head-sampling rate with tail-based rules that keep every errored or over-budget trace. Third, *the async boundary*: tile generation frequently hands off through a queue, and a naive instrumentation loses the parent context at that hop, orphaning the backend spans — closing that gap is the whole point of context propagation through the pipeline. Sampling and attribute conventions are versioned alongside the domain's other contracts so a change to what a trace records is reviewed, not mutated live.

## Specification & Contract Reference

Every domain that participates in a trace pins the same surface: how it names spans, which spatial attributes it must attach, how it propagates context, and how it samples. The table below is the minimum a production tracing setup declares before it is trusted for diagnosis.

| Field / Parameter | Scope | Required | Constraint / Default |
| --- | --- | --- | --- |
| `service.name` | Resource | Yes | Stable per-service identifier; groups spans in the backend |
| `span.name` | Span | Yes | Low-cardinality verb-noun, e.g. `tile.render`; no bbox in the name |
| `traceparent` | Propagation | Yes | W3C Trace Context header, propagated on every hop |
| `attr.crs` | Span | Yes | `EPSG:4326` / `EPSG:3857`; the request's working CRS |
| `attr.bbox` | Span | Where spatial | Compact string `minx,miny,maxx,maxy`; queryable |
| `attr.tile` | Span | Tile paths | `z/x/y` as a single low-cardinality attribute |
| `attr.rows` | Span | Query spans | Row/feature count, to spot runaway scans |
| `sampling.head_ratio` | Collector | Yes | Baseline `0.05`; cheap always-on floor |
| `sampling.tail_rules` | Collector | Yes | Keep 100% of errored or `>budget` traces |
| `baggage.keys` | Propagation | Where needed | `crs`, `bbox` carried for downstream decisions |
| `collector.mtls` | Transport | Yes | Spans exported over mTLS (zero-trust) |

Span names must stay low-cardinality: `tile.render` is a good name, `tile.render z=12 bbox=…` is a cardinality bomb that belongs in attributes. The attribute keys align with the [OpenTelemetry semantic conventions](https://opentelemetry.io/docs/concepts/signals/traces/) so a general-purpose backend can query them, while the spatial keys (`crs`, `bbox`, `tile`) are the domain's stable extension. Because the same `crs` and `bbox` attributes are recorded on spans and can be carried as baggage, a trace becomes joinable against the SLI series behind [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/) — a p95 breach and the traces that caused it share a vocabulary.

## Production Implementation

Instrumentation is done with the OpenTelemetry SDK and versioned in the domain's repository. The reference below sets up a tracer, opens a child span for the spatial query, and attaches the spatial attributes that make the span diagnosable. Idempotency is inherent — a span is a pure record of work that already happened, so re-emitting or retrying export never mutates domain state — and zero-trust applies to the export path: spans leave the process only over mTLS to the collector, and no attribute carries a secret or a raw user identifier.

```python
# tracing.py — OpenTelemetry instrumentation with spatial span attributes.
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource

# Exporter reaches the collector over mTLS (zero-trust transport).
provider = TracerProvider(resource=Resource.create({"service.name": "tile-backend"}))
provider.add_span_processor(
    BatchSpanProcessor(OTLPSpanExporter(endpoint="https://otel-collector.mesh.internal:4317"))
)
trace.set_tracer_provider(provider)
tracer = trace.get_tracer("tile-backend")

def render_tile(z: int, x: int, y: int, bbox: str, crs: str, conn) -> bytes:
    # Child span; parent context is extracted from the inbound request upstream.
    with tracer.start_as_current_span("tile.render") as span:
        # Spatial attributes: low-cardinality, queryable, no bbox in the span name.
        span.set_attribute("crs", crs)
        span.set_attribute("bbox", bbox)
        span.set_attribute("tile", f"{z}/{x}/{y}")
        with tracer.start_as_current_span("postgis.ST_AsMVT") as q:
            rows = conn.execute(
                "SELECT ST_AsMVT(t) FROM mvt_features(%s,%s,%s,%s) AS t",
                (z, x, y, crs),
            )
            q.set_attribute("rows", rows.rowcount)   # spot runaway scans
            return rows.fetchone()[0]
```

Sampling is configured at the collector so the decision is centralised and the interesting traces survive. A cheap head-sampling floor keeps a representative 5% of all traffic, and a tail-based policy retains every trace that errored or exceeded the latency budget, so the rare slow large-bbox request — the one worth diagnosing — is never discarded.

```yaml
# otel-collector.yaml (processors) — keep the interesting traces.
processors:
  tail_sampling:
    decision_wait: 10s
    policies:
      - name: keep-errors
        type: status_code
        status_code: {status_codes: [ERROR]}
      - name: keep-slow
        type: latency
        latency: {threshold_ms: 500}   # every over-budget trace is retained
      - name: baseline
        type: probabilistic
        probabilistic: {sampling_percentage: 5}
```

The parent context must survive every hop for this to work, including the asynchronous tile-generation handoff. The mechanics of injecting and extracting `traceparent` across HTTP and a queue boundary — and carrying `crs`/`bbox` as baggage — are covered in [Propagating Trace Context Through Tile Pipelines](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/propagating-trace-context-through-tile-pipelines/), which this instrumentation assumes is already in place upstream.

## Diagnostic Runbook

When a trace is unhelpful the fault is almost always broken propagation, missing attributes, or a sampling policy that discarded the evidence — rarely the backend itself. Work the steps in order.

1. **Confirm the trace is whole.** Look up the `trace_id` and count distinct `service.name` spans. Fewer services than the request touched means propagation broke at a hop — the async boundary is the usual culprit.
2. **Find the dominant span.** Sort the tree by self-time, not total time. The span with the largest self-time is where the latency actually lived; a long parent with a longer child means the child is the target, not the parent.
3. **Read the spatial attributes.** On the dominant span, inspect `bbox`, `crs`, and `rows`. A continent-scale bbox at low zoom or a row count in the millions localises the fault to the query shape, not the infrastructure.
4. **Check for a CRS mismatch.** Compare the span's `crs` attribute against the layer's storage CRS. An on-the-fly reprojection inside the query is a common hidden cost that a `crs` attribute makes visible.
5. **Verify the sample was kept for a reason.** Confirm whether the trace survived on the error or latency tail rule or merely the baseline. A slow trace that was kept only by chance means the tail policy is not catching the class of request you care about.
6. **Correlate with the SLI.** Join the trace's `crs`/`bbox` against the p95 series for the same window; if the burning percentile shares the trace's attributes, you have found the representative cause, not an outlier.
7. **Reproduce with the same attributes.** Replay a request with the offending `bbox`/`z/x/y` in staging and confirm the same span dominates, which proves the fix before it ships.

## SLA Targets & Performance Baselines

Tracing must be cheap enough to leave on and complete enough to trust. The budget below is what the tracing subsystem holds so it aids rather than distorts the request path.

| Metric | Target | Alert Threshold | Remediation Action |
| --- | --- | --- | --- |
| Instrumentation overhead | `< 2%` added p95 | `> 5%` added p95 | Reduce span count; batch export |
| Trace completeness | `> 0.99` spans linked | `< 0.95` for 10m | Audit propagation at each hop |
| Context-propagation loss | `0` orphaned spans | any across async hop | Fix `traceparent` extract/inject |
| Export success ratio | `> 0.99` to collector | `< 0.95` for 5m | Check collector mTLS + queue |
| Tail-sample retention | 100% of errored/slow | any dropped over-budget trace | Widen tail policy thresholds |
| Attribute completeness | `crs`+`bbox` on span | missing on query spans | Enforce attribute setters in code |

Holding these baselines depends on batching span export so instrumentation never blocks the request, keeping span counts per request bounded, and centralising the sampling decision at the collector so the interesting traces are retained without every service carrying its own policy.

## Sampling Strategy & Cost Control

Tracing every request at full fidelity is affordable for a prototype and ruinous for a tile service. A single slippy-map pan issues dozens of tile requests, each producing four to six spans, so a modest 2,000 requests per second becomes upwards of 40,000 spans per second before a single analytical query is traced. Storage and query cost scale with that volume, and the traces that actually matter — the slow ones, the failing ones, the ones that crossed three domains — are a vanishing fraction of it.

The strategy that works for spatial workloads is **tail-based sampling with a head-based floor**. A small head sample (typically 1% of ingress requests) is decided at the gateway and guarantees a baseline of ordinary traces for latency distribution work. Every trace is then buffered briefly at the collector, and a tail decision keeps it in full if it satisfies any interesting predicate: it contains an error span, its total duration exceeded the product's p95 ceiling, it crossed a domain boundary, or it carried a bounding box above a size threshold. This inverts the usual economics — the expensive traces are exactly the ones worth keeping, and they are a small share of traffic.

| Trace class | Sampling decision | Retention | Rationale |
| --- | --- | --- | --- |
| Ordinary tile hit | Head, 1% | 7 days | Enough for a latency distribution; individually uninteresting |
| Cache miss | Head, 10% | 14 days | Explains the tail of the latency curve |
| Cross-domain request | Tail, always | 30 days | The linkage no single domain's telemetry can reconstruct |
| Error or 5xx | Tail, always | 30 days | Every failure is worth a full trace |
| Over p95 duration | Tail, always | 30 days | The traces an SLO breach will ask about |
| Large-bbox analytical | Tail, always | 90 days | Rare, expensive, and the subject of capacity planning |

<svg viewBox="-11 -11.7 553.59 267.7" role="img" aria-labelledby="dt-sampling-t dt-sampling-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="dt-sampling-t">Which traces are kept, by what decision, and for how long</title><desc id="dt-sampling-d">Four trace classes against three properties. Ordinary tile hits are sampled at the head at one percent and kept a week — enough for a latency distribution. Cross-domain requests are kept always by a tail decision for thirty days, because no single domain can reconstruct that linkage. Errors are kept always for thirty days. Large-bounding-box analytical queries are kept always for ninety days, since they are rare and drive capacity planning. The pattern is that cheap, frequent traces are sampled and expensive, rare ones are kept in full.</desc><rect x="-11" y="-11.7" width="553.59" height="267.7" fill="var(--c-bg)"/><rect x="134.89" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="200.89" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Decision</text><rect x="266.89" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="332.89" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Kept</text><rect x="398.89" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="464.89" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Retention</text><text x="122.89" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Ordinary tile hit</text><line x1="0" y1="85" x2="530.89" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="179.97" y="55" width="41.85" height="21" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.4"/><text x="200.89" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">head</text><text x="332.89" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">1%</text><text x="464.89" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">7 days</text><text x="122.89" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Cache miss</text><line x1="0" y1="125" x2="530.89" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="179.97" y="95" width="41.85" height="21" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.4"/><text x="200.89" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">head</text><text x="332.89" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">10%</text><text x="464.89" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">14 days</text><text x="122.89" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Cross-domain</text><line x1="0" y1="165" x2="530.89" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="183.24" y="135" width="35.31" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="200.89" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">tail</text><text x="332.89" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">always</text><text x="464.89" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">30 days</text><text x="122.89" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Error or 5xx</text><line x1="0" y1="205" x2="530.89" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="183.24" y="175" width="35.31" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="200.89" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">tail</text><text x="332.89" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">always</text><text x="464.89" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">30 days</text><text x="122.89" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Large-bbox analytical</text><line x1="0" y1="245" x2="530.89" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="183.24" y="215" width="35.31" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.4"/><text x="200.89" y="229.5" font-size="9.8" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">tail</text><text x="332.89" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">always</text><text x="464.89" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">90 days</text></svg>


Two spatial-specific cautions apply. First, **the sampling decision must be made once and propagated**, not re-decided per hop — a downstream service that samples independently produces traces with holes in them, which are worse than no trace at all because they read as evidence that a hop did not happen. The `sampled` flag in the `traceparent` header carries that decision, which is why the propagation discipline matters as much as the sampling policy. Second, **baggage costs bytes on every hop**. Carrying `crs`, `bbox`, `layer` and `domain` as baggage is worth it because those four turn a trace from a timing record into a spatial diagnosis, but baggage is not a general-purpose context bus; adding a full manifest to it inflates every inter-service request in the estate.

Buffering for a tail decision has a memory cost at the collector proportional to trace duration times throughput, which is the constraint that usually decides the buffer window rather than any analytical requirement. A 10-second window covers the overwhelming majority of tile and vector-query traces; the rare long-running analytical job is better handled by marking it interesting at head time, since its identity is known when it is admitted.

One further economy is worth taking. Span attributes are cheaper than spans: a request that touches eight tiles does not need eight sibling spans if the interesting variation is captured as attributes on one. Collapsing uniform fan-out into a single span carrying counts and aggregate timings — tiles requested, tiles hit, tiles rendered, slowest tile — cuts span volume by close to an order of magnitude on the tile path while preserving every question an operator actually asks of it. Reserve a span per unit of work for hops that can fail independently, and use attributes for work that succeeds or fails together.

## Governance & Compliance Notes

Tracing conventions are governance artifacts because a trace can leak as much as it reveals. Span names, required spatial attributes, and sampling policy are committed to source control and reviewed, so a change to what a trace records — or retains — is auditable rather than silent. This keeps the tracing contract aligned with the catalog records in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/): a traced service maps to a governed data product with a documented instrumentation surface.

Privacy and residency are concrete constraints on attributes. Spans must never carry a raw user identifier, an API key, or a full address string; a bounding box is spatial context, but a precise point tied to an identity is personal data, so the attribute convention forbids it and review enforces the ban. Where a tenant carries data-residency obligations, its traces inherit them — spans are exported to an in-region collector and retained in-region rather than crossing a boundary for centralised analysis. Exercise the propagation path in game-day drills that inject a broken `traceparent` at the async hop, so orphaned-span detection, the tail-sampling retention of errored traces, and the mTLS export path are all validated before an incident depends on the trace being whole.

## Related

- Up to the parent: [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/)
- [Propagating Trace Context Through Tile Pipelines](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/propagating-trace-context-through-tile-pipelines/) — carrying `traceparent` across HTTP and queue hops
- [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/) — the aggregate SLOs a trace explains
- [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/) — the p95 signal traces join against
- [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/) — the pipelines whose async hops must propagate context

# Propagating Trace Context Through Tile Pipelines

A tile request that hands off to an asynchronous generation worker through a queue loses its parent trace unless the W3C `traceparent` is carried explicitly across the boundary, because message brokers do not forward HTTP headers and the SDK's automatic context ends at the process edge. This operation injects and extracts `traceparent` across both an HTTP hop and a Kafka queue hop, and carries `crs` and `bbox` as OpenTelemetry baggage, so a tile request stays traceable end to end even when its work runs minutes later on a different node. It is the propagation procedure the instrumentation in [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/) assumes, within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/), and it keeps the async tile path consistent with the idempotent DAGs of [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| OTel SDK | `opentelemetry-sdk` `>= 1.24` | Python; `propagate` + `baggage` APIs |
| Propagators | `tracecontext` + `baggage` composite | W3C headers |
| Broker | Kafka `>= 3.5` with message headers | Carries `traceparent` per record |
| HTTP client | `httpx` or `requests` with header injection | Downstream HTTP hop |
| CRS baggage | `crs`, `bbox` propagated as baggage | Drives downstream tile decisions |
| Collector | OTLP endpoint over mTLS | Zero-trust export |
| Env var | `OTEL_PROPAGATORS=tracecontext,baggage` | Enables composite propagation |
| Access role | `pipeline-instrumentation` (RBAC) | Deploy instrumented workers |

*Figure — Trace context is injected into the HTTP request, re-injected into the Kafka record headers at the async boundary, then extracted by the worker so the span tree stays connected.*

<svg viewBox="4 35 732 149" role="img" aria-labelledby="prop-title prop-desc" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="prop-title">Trace context propagation across HTTP and a queue boundary</title>
  <desc id="prop-desc">A client request reaches an API service, which extracts the inbound traceparent, then injects it into a Kafka record's headers along with crs and bbox baggage. The tile worker consumes the record, extracts the context, and continues the same trace, so spans across the async boundary remain linked.</desc>
  <defs>
    <marker id="prop-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="4" y="35" width="732" height="149" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M148 96 L192 96" marker-end="url(#prop-arrow)"/>
    <path d="M356 96 L400 96" marker-end="url(#prop-arrow)"/>
    <path d="M556 96 L600 96" marker-end="url(#prop-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="20" y="70" width="128" height="52" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.5"/>
    <text x="84" y="92" font-size="12" font-weight="700" text-anchor="middle">Client</text>
    <text x="84" y="110" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">GET /tiles</text>
    <rect x="192" y="70" width="164" height="52" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="274" y="92" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">API service</text>
    <text x="274" y="110" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">extract + inject</text>
    <rect x="400" y="70" width="156" height="52" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/>
    <text x="478" y="92" font-size="12" font-weight="700" text-anchor="middle">Kafka topic</text>
    <text x="478" y="110" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">headers carry ctx</text>
    <rect x="600" y="70" width="120" height="52" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="660" y="92" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Tile worker</text>
    <text x="660" y="110" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">extract + continue</text>
  </g>
  <g text-anchor="middle" font-size="10" font-weight="600" fill="var(--c-text-soft)">
    <text x="170" y="60" text-anchor="middle">traceparent</text>
    <text x="478" y="150" text-anchor="middle">traceparent + baggage</text>
    <text x="478" y="166" font-size="9.5" text-anchor="middle">crs · bbox</text>
    <text x="578" y="60" text-anchor="middle">extract</text>
  </g>
</svg>

## Step-by-Step Implementation

Each step carries the context one hop further and verifies the link before the next.

### 1. Configure the composite propagator

Trace context and baggage travel in separate headers, so the process must run both propagators. Set them globally at startup so every inject/extract uses the same format.

```python
# propagation_setup.py — enable W3C tracecontext + baggage globally.
from opentelemetry.propagate import set_global_textmap
from opentelemetry.propagators.composite import CompositePropagator
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator
from opentelemetry.baggage.propagation import W3CBaggagePropagator

set_global_textmap(CompositePropagator([
    TraceContextTextMapPropagator(),   # traceparent header
    W3CBaggagePropagator(),            # baggage header (crs, bbox)
]))
```

**Verify:** confirm both propagator fields are advertised.

```bash
python -c "from opentelemetry.propagate import get_global_textmap; print(get_global_textmap().fields)"
# expect: {'traceparent', 'tracestate', 'baggage'}
```

### 2. Extract the inbound context and set spatial baggage

At the API service, extract the parent context from the incoming HTTP headers so the API span is a child of the caller, then attach `crs` and `bbox` as baggage that will ride downstream.

<svg viewBox="-11 -11.7 556.68 267.7" role="img" aria-labelledby="ptc-baggage-t ptc-baggage-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="ptc-baggage-t">What belongs in baggage, what belongs on a span, and what belongs in neither</title><desc id="ptc-baggage-d">Four kinds of context compared on three properties. CRS, bounding box and layer travel as baggage because every downstream hop needs them to make its own decisions, and they are small. Span duration and row counts are span attributes: recorded once where they are measured, never propagated. Credentials must be in neither, since baggage crosses trust boundaries in cleartext headers. A full product manifest belongs in neither either, because baggage costs bytes on every hop in the estate.</desc><rect x="-11" y="-11.7" width="556.68" height="267.7" fill="var(--c-bg)"/><rect x="137.98" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="203.98" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Baggage</text><rect x="269.98" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="335.98" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Span attribute</text><rect x="401.98" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="467.98" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Neither</text><text x="125.98" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">crs · bbox · layer</text><line x1="0" y1="85" x2="533.98" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="185.91" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="203.98" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="335.98" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">mirrored</text><text x="467.98" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="125.98" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">domain id</text><line x1="0" y1="125" x2="533.98" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="185.91" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="203.98" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="335.98" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">mirrored</text><text x="467.98" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="125.98" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">rows returned, duration</text><line x1="0" y1="165" x2="533.98" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="203.98" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><rect x="317.91" y="135" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.4"/><text x="335.98" y="149.5" font-size="9.8" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">yes</text><text x="467.98" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="125.98" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">credentials, tokens</text><line x1="0" y1="205" x2="533.98" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="203.98" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="335.98" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><rect x="445.29" y="175" width="45.39" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="467.98" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">never</text><text x="125.98" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">full product manifest</text><line x1="0" y1="245" x2="533.98" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="203.98" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="335.98" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><rect x="435.26" y="215" width="65.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="467.98" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">too heavy</text></svg>


```python
# api_ingest.py — continue the inbound trace and set spatial baggage.
from opentelemetry import trace, baggage, context
from opentelemetry.propagate import extract

def handle_request(headers: dict, crs: str, bbox: str):
    ctx = extract(headers)                        # parent from inbound traceparent
    ctx = baggage.set_baggage("crs", crs, context=ctx)
    ctx = baggage.set_baggage("bbox", bbox, context=ctx)
    tracer = trace.get_tracer("api-service")
    with tracer.start_as_current_span("tiles.enqueue", context=ctx):
        return ctx                                # carried into the producer
```

**Verify:** log the active context's trace id to confirm it matches the caller's.

```bash
curl -s -H 'traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' \
  http://localhost:8000/tiles?bbox=... | jq '.trace_id'   # must echo 4bf92f35...
```

### 3. Inject context into the Kafka record headers

The broker will not forward the HTTP header, so inject `traceparent` and `baggage` into the record's message headers as bytes. This is the boundary where propagation is most often lost.

<svg viewBox="-1.7 -11.7 658.62 252.9" role="img" aria-labelledby="ptc-hop-t ptc-hop-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="ptc-hop-t">Where the trace context is lost, and where it has to be re-injected by hand</title><desc id="ptc-hop-d">A tile request arrives at the ingress with a traceparent header, which the API instruments automatically. When the API publishes a job onto Kafka the SDK does not carry context across the broker, so the producer must inject traceparent and baggage into the record headers explicitly. The worker then extracts them from the record and continues the same trace, rather than starting a new root. Without the explicit inject and extract, the worker span appears as an unrelated root trace and the async half of the request becomes invisible.</desc><defs><marker id="ptc-hop-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="ptc-hop-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker><marker id="ptc-hop-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker></defs><rect x="-1.7" y="-11.7" width="658.62" height="252.9" fill="var(--c-bg)"/><rect x="10" y="0" width="143.81" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="81.9" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Ingress</text><line x1="81.9" y1="44" x2="81.9" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="173.81" y="0" width="143.81" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="245.71" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Tile API</text><line x1="245.71" y1="44" x2="245.71" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="337.61" y="0" width="143.81" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="409.51" y="24" font-size="11.2" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Kafka</text><line x1="409.51" y1="44" x2="409.51" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="501.42" y="0" width="143.81" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="573.32" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Render worker</text><line x1="573.32" y1="44" x2="573.32" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="85.9" y1="62" x2="241.71" y2="62" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#ptc-hop-a-ok)"/><text x="163.81" y="54" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">traceparent (auto)</text><line x1="249.71" y1="102" x2="405.51" y2="102" stroke="var(--c-amber)" stroke-width="1.7" fill="none" marker-end="url(#ptc-hop-a-warn)"/><text x="327.61" y="94" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">inject into record headers</text><text x="327.61" y="116" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">manual — the SDK stops here</text><line x1="413.51" y1="142" x2="569.32" y2="142" stroke="var(--c-text-soft)" stroke-width="1.7" fill="none" stroke-dasharray="5 4" marker-end="url(#ptc-hop-a-muted)"/><text x="491.42" y="134" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">record delivered</text><line x1="577.32" y1="182" x2="569.32" y2="182" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#ptc-hop-a-ok)"/><text x="573.32" y="174" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">extract → continue same trace</text></svg>


```python
# producer.py — carry trace context across the async boundary.
from opentelemetry.propagate import inject

def enqueue_tile_job(producer, topic: str, payload: bytes, ctx):
    carrier: dict[str, str] = {}
    inject(carrier, context=ctx)                  # writes traceparent + baggage
    headers = [(k, v.encode()) for k, v in carrier.items()]
    producer.produce(topic, value=payload, headers=headers)  # ctx rides the record
    producer.flush()
```

**Verify:** read the record headers back off the topic and confirm `traceparent` is present.

```bash
kcat -b broker:9092 -t tile-jobs -C -c1 -f '%h\n'   # prints headers; expect traceparent=...
```

### 4. Extract context in the worker and continue the trace

The consumer rebuilds the carrier from the record headers, extracts the context, and opens the tile-generation span as a child — reconnecting the tree across the queue.

```python
# worker.py — resume the trace in the async tile generator.
from opentelemetry import trace, baggage
from opentelemetry.propagate import extract

def process_record(record):
    carrier = {k: v.decode() for k, v in record.headers()}
    ctx = extract(carrier)                         # parent from the record headers
    crs = baggage.get_baggage("crs", context=ctx)  # spatial context survives the hop
    bbox = baggage.get_baggage("bbox", context=ctx)
    tracer = trace.get_tracer("tile-worker")
    with tracer.start_as_current_span("tile.generate", context=ctx) as span:
        span.set_attribute("crs", crs)
        span.set_attribute("bbox", bbox)
        return render(record.value(), crs, bbox)
```

**Verify:** query the backend for the trace id and confirm the worker span is a descendant, not a new root.

```bash
curl -s "http://otel-query.mesh.internal/api/traces/4bf92f35...b34da6" \
  | jq '[.spans[].operationName]'   # includes tile.generate under the same trace
```

## Configuration Reference

| Field | Scope | Required value | Effect |
|-------|-------|----------------|--------|
| `OTEL_PROPAGATORS` | env | `tracecontext,baggage` | Enables both header formats |
| `traceparent` | HTTP + Kafka header | W3C format | Links child span to parent |
| `baggage` | HTTP + Kafka header | `crs=…,bbox=…` | Carries spatial context downstream |
| record `headers` | Kafka producer | bytes-encoded carrier | Transports context across the broker |
| `extract(carrier)` | consumer | inbound context | Reparents the worker span |
| `start_as_current_span(context=ctx)` | worker | explicit `ctx` | Prevents a new root span |
| baggage value size | convention | keep small | Baggage rides every downstream hop |

## Common Failure Modes & Fixes

**Worker spans appear as separate root traces.**
Root cause: `start_as_current_span` was called without the extracted `context=ctx`, so the SDK opens a fresh root. Fix: pass the extracted context explicitly into the span start in the consumer.

**`traceparent` missing from Kafka records.**
Root cause: `inject` wrote to a carrier that was never attached to the record, or headers were dropped by a serializer. Fix: encode the carrier into the record `headers` as bytes and confirm with `kcat -f '%h'`.

**Baggage is empty in the worker.**
Root cause: only the `tracecontext` propagator is configured, so the `baggage` header is neither written nor read. Fix: register the composite propagator with both `TraceContextTextMapPropagator` and `W3CBaggagePropagator`.

**Trace links but `crs`/`bbox` are wrong downstream.**
Root cause: baggage was set on a context that was not the one injected, so a stale value rode the record. Fix: thread the same `ctx` through set-baggage, span start, and inject without reassigning it in between.

**Context leaks across unrelated jobs in the worker.**
Root cause: the extracted context was attached globally and never detached, so the next record inherits the previous trace. Fix: scope the context to the `with` block per record and never call a bare `context.attach` without a matching detach.

## FAQ

### Why doesn't the SDK propagate context across Kafka automatically?

Automatic instrumentation covers in-process calls and HTTP clients that share the header namespace, but a message broker is an opaque transport that carries bytes, not HTTP headers. The producer must explicitly serialize the context into the record's message headers and the consumer must explicitly extract it, because nothing in the broker understands `traceparent`. This manual inject/extract at the queue boundary is the defining step of the pattern.

### What belongs in baggage versus a span attribute?

Baggage is for values a *downstream* hop needs to make a decision or to tag its own spans — here `crs` and `bbox`, which the worker records on its generation span. A span attribute is for values you only need on the span where they are set. Keep baggage small, because it is copied onto every subsequent hop; putting a large payload in baggage inflates every record and request that follows.

### How do I confirm the async hop actually preserved the trace?

Look up the original `trace_id` in the backend and assert that the worker's `tile.generate` span appears under it as a descendant rather than as a new root. The verification in step 4 does exactly this. A trace that fractures into two roots at the queue is the signature of a lost `traceparent`, and it should fail a game-day drill before it fails in production.

### Does propagation interfere with idempotency of the tile job?

No — trace context is diagnostic metadata and carries no processing semantics, so a retried record with the same `traceparent` is still deduplicated by the job's own idempotency key. The two concerns are orthogonal: the idempotency key prevents double work, while the trace context links whichever attempt actually ran, which is why both ride the same record without conflict.

### What happens to the trace when a tile job is retried from the dead-letter queue?

A dead-letter replay is a new trace, and it should be. The original trace already records what happened up to the failure and is the evidence for why the record was parked; grafting a replay onto it days later produces a trace whose duration is meaningless. Instead, start a fresh trace for the replay and add a span link back to the original trace and span identifiers, which most backends render as a navigable relationship. The replay is then independently timeable while remaining one click from the failure that caused it. Keep the spatial baggage — `crs`, `bbox`, `layer` — identical across both, since that is what lets a query find every attempt at the same partition regardless of which trace it belonged to.

### Does sampling have to be decided before baggage is set?

Yes, and the ordering matters more than it looks. The sampling flag travels in `traceparent`, and baggage travels in a separate `baggage` header, so a service that sets baggage on a request whose trace was never sampled pays the byte cost on every hop for context nobody will read. Decide sampling at the ingress gateway, propagate the decision unchanged, and set baggage only on the path — which is also why a downstream service must never re-decide sampling. A hop that samples independently produces a trace with a gap in the middle, and a gap reads as "this service was not called", which is the most misleading thing a trace can say.

## Related

- Up to the parent: [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/)
- [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/) — the async pipelines whose hops carry this context
- [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/) — the SLOs a whole trace helps diagnose
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — up to the section overview

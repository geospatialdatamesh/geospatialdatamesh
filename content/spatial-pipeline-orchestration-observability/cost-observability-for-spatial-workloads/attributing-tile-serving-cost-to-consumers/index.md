# Attributing Tile Serving Cost to Consumers

Cost data cannot be enriched retroactively. A tile response that was served without recording which consumer asked for it is permanently unattributable, and no amount of later analysis recovers it — which is why attribution is a plumbing decision made before the first request rather than a reporting exercise afterwards. This guide wires caller identity from the zero-trust layer through to the cost record, computes each consumer's share of a product's serving cost, and shows what to do with the answer. It implements the attribution requirement in [Cost Observability for Spatial Workloads](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/cost-observability-for-spatial-workloads/) within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | Prometheus ≥ 2.45, the tile service, an edge exporter | Cost is a metric, not a report |
| Identity | mTLS workload identity resolved at the edge | An unattributed request is unattributable forever |
| Rate card | Published unit costs, versioned | A ratio across a pricing change is not comparable |
| Cardinality budget | Bounded caller set — roles, not end users | Per-end-user labels will exhaust Prometheus |
| Access roles | `platform-engineer` (emitters), `domain-owner` (reads own products) | One domain must not browse another's consumers |
| Environment | `PROM`, `PRODUCT` | Exported before running |

The cardinality row is the constraint that shapes everything. Caller identity must be a bounded set — service identities, team roles — not end users, or the label combination count grows without limit and the metric becomes the most expensive thing in the estate.

## Step-by-Step Implementation

### 1. Carry the caller identity from the edge to the emitter

The identity exists at the edge, where mTLS resolved it. It has to survive to the point where cost is recorded, which usually means an explicit header rather than an assumption.

<svg viewBox="-1.7 -11.7 609.6 292.9" role="img" aria-labelledby="attr-identity-t attr-identity-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="attr-identity-t">The identity has to survive from the edge to the emitter, or the record is lost</title><desc id="attr-identity-d">A caller presents a client certificate at the edge, which authenticates it and resolves a workload identity. The edge sets that identity as a header on the forwarded request. The tile service reads it from the header — never from a client-supplied value — and passes it to the cost emitter, which labels the metric with it. The final exchange records the failure this prevents: a serving path that bypasses the edge produces a record with an empty caller, and cost records cannot be enriched afterwards.</desc><defs><marker id="attr-identity-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="attr-identity-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="attr-identity-a-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-violet)"/></marker><marker id="attr-identity-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="609.6" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="131.55" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="75.78" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Caller</text><line x1="75.78" y1="44" x2="75.78" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="161.55" y="0" width="131.55" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="227.33" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Edge (mTLS)</text><line x1="227.33" y1="44" x2="227.33" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="313.1" y="0" width="131.55" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="378.88" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Tile service</text><line x1="378.88" y1="44" x2="378.88" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="464.65" y="0" width="131.55" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="530.43" y="24" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Cost emitter</text><line x1="530.43" y1="44" x2="530.43" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="79.78" y1="62" x2="223.33" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#attr-identity-a-brand)"/><text x="151.55" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">request + client cert</text><line x1="231.33" y1="102" x2="223.33" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#attr-identity-a-ok)"/><text x="227.33" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">authenticate → identity</text><line x1="231.33" y1="142" x2="374.88" y2="142" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#attr-identity-a-ok)"/><text x="303.1" y="134" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">x-authenticated-identity</text><line x1="382.88" y1="182" x2="526.43" y2="182" stroke="var(--c-violet)" stroke-width="1.7" fill="none" marker-end="url(#attr-identity-a-accent)"/><text x="454.65" y="174" font-size="9.4" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">label the metric</text><line x1="382.88" y1="222" x2="526.43" y2="222" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#attr-identity-a-bad)"/><text x="454.65" y="214" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">bypass path → empty caller</text><text x="454.65" y="236" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">unrecoverable</text></svg>


```python
# request_context.py — the identity travels with the request, deliberately.
from dataclasses import dataclass


@dataclass(frozen=True)
class ServeContext:
    domain: str
    product: str
    version: str
    port: str
    caller: str          # the workload identity the edge authenticated
    from_cache: bool


def context_from_request(req) -> ServeContext:
    """The caller comes from the identity header the edge sets after mTLS. It is
    never read from a client-supplied value: a caller who can name themselves can
    also name somebody else, which makes attribution worse than having none."""
    caller = req.headers.get("x-authenticated-identity")
    if not caller:
        # Fail loudly rather than recording "unknown": an unattributed record is
        # indistinguishable from a bug, and it cannot be repaired later.
        raise RuntimeError("no authenticated identity on a served request")
    return ServeContext(
        domain=req.route.domain, product=req.route.product,
        version=req.route.version, port=req.route.port,
        caller=caller, from_cache=req.served_from_cache,
    )
```

**Verify** that no served request reaches the emitter without an identity:

```bash
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=sum(rate(tile_responses_total{caller=""}[5m]))' | jq -r '.data.result[0].value[1] // "0"'
# expected: 0
```

### 2. Emit cost at the point it is incurred

Deriving cost later from request counts loses the distinction between a cache hit and a render, which is the largest single factor in what a request costs.

<svg viewBox="-8 -32.54 647.64 186.14" role="img" aria-labelledby="attr-cachecost-t attr-cachecost-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="attr-cachecost-t">What a cache hit and a render actually cost, per tile</title><desc id="attr-cachecost-d">Four cost components in millionths of a currency unit per tile, against the one-unit reference. A cache lookup costs about 0.0004 and egress about 0.09 for a typical tile. A render costs roughly 20 units of renderer CPU. A render whose PostGIS query missed its index costs around 140. The two orders of magnitude between a hit and a miss are the whole reason the cost record separates the two categories: folding them together hides the cache entire contribution and makes every capacity decision wrong.</desc><rect x="-8" y="-32.54" width="647.64" height="186.14" fill="var(--c-bg)"/><text x="104.3" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">cache lookup</text><rect x="116.3" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="0" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="526.3" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.0004µ</text><text x="104.3" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">egress, typical tile</text><rect x="116.3" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="38" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="526.3" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.09µ</text><text x="104.3" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">render, indexed</text><rect x="116.3" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="76" width="47.06" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="526.3" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">20µ</text><text x="104.3" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">render, index missed</text><rect x="116.3" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="116.3" y="114" width="329.41" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="526.3" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">140µ</text><text x="577.88" y="128.5" font-size="9" fill="var(--c-text-soft)">see the plan</text><line x1="118.65" y1="-10" x2="118.65" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="118.65" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">1 unit</text></svg>


```python
# serve_cost.py — cost recorded per response, in the units the rate card publishes.
from prometheus_client import Counter

SERVE_COST = Counter(
    "spatial_serving_cost_micros_total",
    "Serving cost in millionths of a currency unit",
    labelnames=("domain", "product", "version", "port", "caller", "category", "rate_card"),
)
TILES = Counter(
    "spatial_tiles_served_total", "Tiles served",
    labelnames=("domain", "product", "port", "caller", "category"),
)

RATE_CARD = "2026-07"
UNIT = {"render_cpu_ms": 0.42, "cache_lookup": 0.0004, "egress_byte": 0.00009}


def record(ctx, cpu_ms: float, bytes_out: int) -> None:
    """A cache hit costs a lookup plus egress; a miss costs the render as well.
    Recording them under one category would hide the entire value of the cache."""
    category = "cache" if ctx.from_cache else "render"
    micros = (UNIT["cache_lookup"] if ctx.from_cache else cpu_ms * UNIT["render_cpu_ms"])
    micros += bytes_out * UNIT["egress_byte"]

    SERVE_COST.labels(
        domain=ctx.domain, product=ctx.product, version=ctx.version,
        port=ctx.port, caller=ctx.caller, category=category, rate_card=RATE_CARD,
    ).inc(micros)
    TILES.labels(
        domain=ctx.domain, product=ctx.product, port=ctx.port,
        caller=ctx.caller, category=category,
    ).inc()
```

**Verify** the label cardinality stays bounded before this runs in production:

```bash
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=count(count by (caller) (spatial_serving_cost_micros_total))' | jq -r '.data.result[0].value[1]'
# Dozens is healthy. Thousands means end users are being labelled, not services.
```

### 3. Compute each consumer's share

Share, not absolute spend. A consumer costing a great deal because they serve enormous valuable traffic is not a problem; one costing 60% of a product's budget while representing 2% of its value is.

```yaml
# consumer-cost-rules.yaml
groups:
  - name: spatial_consumer_cost
    interval: 60s
    rules:
      - record: spatial:consumer_cost_share:1h
        expr: |
          sum(rate(spatial_serving_cost_micros_total[1h])) by (domain, product, caller)
          / ignoring(caller) group_left
            sum(rate(spatial_serving_cost_micros_total[1h])) by (domain, product)

      # Cost per tile, per consumer — the number that exposes an access-pattern mismatch.
      - record: spatial:consumer_cost_per_tile:1h
        expr: |
          sum(rate(spatial_serving_cost_micros_total[1h])) by (domain, product, caller)
          / sum(rate(spatial_tiles_served_total[1h])) by (domain, product, caller)

      # A consumer's cache hit ratio. Far below the product's average means they are
      # requesting tiles nobody else does — usually a bulk extract through a tile port.
      - record: spatial:consumer_cache_ratio:1h
        expr: |
          sum(rate(spatial_tiles_served_total{category="cache"}[1h])) by (domain, product, caller)
          / sum(rate(spatial_tiles_served_total[1h])) by (domain, product, caller)

  - name: spatial_consumer_cost_alerts
    rules:
      - alert: ConsumerDominatesProductCost
        expr: spatial:consumer_cost_share:1h > 0.4
        for: 2h
        labels: { severity: ticket }
        annotations:
          summary: "{{ $labels.caller }} is {{ $value | humanizePercentage }} of {{ $labels.product }}"
          description: "Check their cache ratio — a low one means they need a bulk port."

      - alert: ConsumerAccessPatternMismatch
        expr: |
          spatial:consumer_cache_ratio:1h < 0.3
          and on(domain, product, caller) rate(spatial_tiles_served_total[1h]) > 5
        for: 1h
        labels: { severity: ticket }
        annotations:
          summary: "{{ $labels.caller }} has a {{ $value | humanizePercentage }} cache ratio"
          description: "Sequential coverage of a tile port is a bulk extract in disguise."
```

**Verify** the alert identifies a known bulk consumer before you trust it on unknown ones:

```bash
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=topk(5, spatial:consumer_cost_share:1h{product="'"$PRODUCT"'"})' \
  | jq -r '.data.result[] | "\(.metric.caller) \(.value[1])"'
```

### 4. Act on the answer by offering a port, not a limit

The finding is almost never "this consumer is wasteful". It is "this consumer is using the wrong port", and the fix is on the producer's side.

```bash
# A consumer with a low cache ratio and high sequential coverage is building an
# extract. Confirm the pattern before the conversation.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=sum by (z) (rate(spatial_tiles_served_total{caller="'"$CALLER"'"}[1h]))' \
  | jq -r '.data.result[] | "z\(.metric.z) \(.value[1])"' | sort -V
# Flat volume across every zoom is coverage, not browsing. Offer the snapshot port.
```

## Configuration Reference

| Label / setting | Value | Effect | Omission |
| --- | --- | --- | --- |
| `caller` | Workload identity | The whole point of attribution | Records unattributable forever |
| `category` | `cache` / `render` | Separates a hit from a miss | Hides the cache's entire value |
| `rate_card` | Version string | Ratios stay comparable across repricing | A step change everyone learns to ignore |
| `version` | Product version | Catches a costly new release | Regressions look like growth |
| Cardinality ceiling | ~100 callers | Keeps the metric affordable | Prometheus becomes the biggest cost |
| Emission point | The response path | Cost includes cache/render distinction | Later derivation loses it |
| Retention | 13 months | Year-over-year comparison | Seasonal patterns invisible |

## Common Failure Modes & Fixes

**A large share of cost carries an empty caller.**
Root cause: a serving path that bypasses the edge — a health check, an internal warm-up job, a legacy route. Fix: give those paths their own service identity rather than letting them record as empty; "unknown" is not a consumer.

<svg viewBox="-11 -11.7 538.7 227.7" role="img" aria-labelledby="attr-cardinality-t attr-cardinality-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="attr-cardinality-t">Which identity granularity to label with, and what each costs</title><desc id="attr-cardinality-d">Four granularities compared on label cardinality, whether the resulting finding is actionable, and sensitivity. A service or team identity produces dozens of label values, names somebody who can be talked to, and is the right choice. A per-instance identity multiplies by the replica count and names a pod nobody can have a conversation with. A per-end-user identity is unbounded and sensitive. A single shared gateway identity is cheap and collapses every consumer behind it into one entry.</desc><rect x="-11" y="-11.7" width="538.7" height="227.7" fill="var(--c-bg)"/><rect x="120" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="186" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Cardinality</text><rect x="252" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="318" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Actionable</text><rect x="384" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="450" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Verdict</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Service / team</text><line x1="0" y1="85" x2="516" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">dozens</text><rect x="299.93" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="318" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="421.23" y="55" width="57.54" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="450" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">use this</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Per instance</text><line x1="0" y1="125" x2="516" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">× replicas</text><rect x="302.79" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="450" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">wasteful</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Per end user</text><line x1="0" y1="165" x2="516" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="150.79" y="135" width="70.42" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="186" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">unbounded</text><text x="318" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">partly</text><rect x="409.13" y="135" width="81.74" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="450" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">sensitive too</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Shared gateway</text><line x1="0" y1="205" x2="516" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one</text><rect x="302.79" y="175" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="450" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">propagate instead</text></svg>


**Prometheus memory grows sharply after enabling attribution.**
Root cause: caller cardinality is unbounded, usually because end-user identities are being used. Fix: map identities to a bounded set of service or team roles at the edge before labelling.

**Cost per tile jumps for every consumer on the same day.**
Root cause: a rate-card change, not a behaviour change. Fix: the `rate_card` label distinguishes the two; without it this is indistinguishable from a genuine regression.

**One consumer's share is high and their cache ratio is also high.**
Root cause: they are simply a large, well-behaved consumer. Fix: nothing — this is what a successful product looks like, and the alert threshold may need raising for that product.

**Attribution is complete and nobody looks at it.**
Root cause: it lives on a separate cost dashboard rather than beside latency and freshness. Fix: put the ratios on the product's own dashboard; cost noticed alongside reliability gets acted on, cost in its own report does not.

## FAQ

### Why attribute cost if we do not charge anyone for it?

Because the measurement changes behaviour on its own, and chargeback is a separate, harder organisational decision that attribution does not require. A team that can see it is issuing forty thousand tile requests a night to assemble a nightly extract will ask for the extract, because that is obviously better for them too — faster, more reliable, and less code. The conversation is about fit rather than money, and it is available as soon as the numbers exist. Building attribution first and deciding about chargeback later is the right sequence; the reverse stalls on a policy question before any data exists to inform it.

### Is per-consumer cost data sensitive?

Yes, and it needs the same access controls as the access logs it derives from. A record of which consumer queried which product, over which extent, at what volume, describes what that consumer is working on — which is why a domain should see its own products' consumer breakdown and the platform team should see the estate, but one domain browsing another's consumer list is an information leak rendered as a dashboard. The aggregate ratios are safe to publish widely; the per-caller detail is not.

### What granularity should the caller label use?

The coarsest granularity that still identifies who to talk to, which is almost always a service or team identity rather than an individual or an instance. Per-instance labels multiply cardinality by the replica count and tell you nothing actionable — you cannot have a conversation with a pod. Per-end-user labels are both unbounded and sensitive. A few dozen service identities across an estate is the right order of magnitude, and it keeps the metric cheap enough to retain for a year.

### How do I handle cost for a consumer that goes through a shared gateway?

Make the gateway propagate the original identity rather than substituting its own, or every downstream consumer collapses into one entry called "gateway". Where the gateway genuinely cannot — a public endpoint, an unauthenticated path — record that as its own named identity and accept that the traffic behind it is unattributable. What matters is that the unattributable share is visible and bounded, so nobody mistakes a large "gateway" entry for a single very expensive consumer.

## Related

- [Cost Observability for Spatial Workloads](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/cost-observability-for-spatial-workloads/) — the parent topic and the full indicator set
- [Measuring Cost per Thousand Tiles in Prometheus](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/cost-observability-for-spatial-workloads/measuring-cost-per-thousand-tiles-in-prometheus/) — the product-level ratio these labels feed
- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) — why the answer is usually a different port

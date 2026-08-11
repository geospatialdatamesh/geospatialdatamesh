# SLA Monitoring for Spatial Data Products

Turning tile availability, vector query latency, and dataset freshness into measured, alertable service-level objectives with explicit error budgets that hold every domain accountable for its published contract.

A spatial data product is only as trustworthy as the evidence that it is meeting its promises, and in a federated mesh those promises are made per domain rather than centrally. This page sits within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) and treats monitoring not as a dashboard afterthought but as the enforcement surface for the SLAs a domain commits to when it publishes a product. Where [Orchestrating Spatial Pipelines in Python](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/orchestrating-spatial-pipelines-in-python/) guarantees that a dataset is *produced* idempotently, and [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/) explains *why* a single request was slow, this concern answers a different question: is the product, in aggregate and over its measurement window, honouring the availability, latency, and freshness targets its consumers depend on? The answer must be a number with an alert attached, not a subjective judgement.

*Figure — Tile and vector services emit metrics through exporters into Prometheus, which computes SLO burn rate and pages on-call while an error-budget gauge tracks remaining tolerance.*

<svg viewBox="0 0 760 430" role="img" aria-labelledby="slatopo-title slatopo-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="slatopo-title">Spatial SLA monitoring topology with error-budget gauge</title>
  <desc id="slatopo-desc">Tile services and vector services on the left emit request metrics to a bank of Prometheus exporters. The exporters are scraped by a Prometheus server, which evaluates recording rules and multi-window burn-rate alerting rules. A fast burn breaches the error budget and forwards an alert through Alertmanager to on-call. Below, a semicircular error-budget gauge shows remaining tolerance for the 30-day window.</desc>
  <defs>
    <marker id="slatopo-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="760" height="430" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M162 72 L206 112" marker-end="url(#slatopo-arrow)"/>
    <path d="M162 180 L206 140" marker-end="url(#slatopo-arrow)"/>
    <path d="M338 126 L372 126" marker-end="url(#slatopo-arrow)"/>
    <path d="M516 112 L560 80" marker-end="url(#slatopo-arrow)"/>
    <path d="M650 108 L650 168" marker-end="url(#slatopo-arrow)"/>
  </g>
  <g fill="none" stroke="var(--c-amber)" stroke-width="1.6" stroke-dasharray="5 4">
    <path d="M442 152 L360 250" marker-end="url(#slatopo-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="22" y="44" width="140" height="56" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="92" y="68" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Tile services</text>
    <text x="92" y="86" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">OGC Tiles / MVT</text>
    <rect x="22" y="152" width="140" height="56" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="92" y="176" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Vector services</text>
    <text x="92" y="194" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">PostGIS / Features</text>
    <rect x="206" y="98" width="132" height="56" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="272" y="122" font-size="12.5" font-weight="700" text-anchor="middle">Exporters</text>
    <text x="272" y="140" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">histograms + counters</text>
    <rect x="372" y="98" width="144" height="56" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.8"/>
    <text x="444" y="122" font-size="12.5" font-weight="700" text-anchor="middle">Prometheus</text>
    <text x="444" y="140" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">recording + alert rules</text>
    <rect x="560" y="46" width="180" height="62" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/>
    <text x="650" y="70" font-size="12.5" font-weight="700" text-anchor="middle">Alertmanager</text>
    <text x="650" y="90" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">SLO burn-rate routing</text>
    <rect x="582" y="170" width="136" height="52" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="650" y="200" font-size="12.5" font-weight="700" text-anchor="middle">On-call</text>
  </g>
  <g>
    <path d="M300 340 A 96 96 0 0 1 480 340" fill="none" stroke="var(--c-surface-2)" stroke-width="14" stroke-linecap="round"/>
    <path d="M300 340 A 96 96 0 0 1 396 244" fill="none" stroke="var(--c-green)" stroke-width="14" stroke-linecap="round"/>
    <line x1="390" y1="340" x2="352" y2="281" stroke="currentColor" stroke-width="2.4"/>
    <circle cx="390" cy="340" r="5" fill="currentColor"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <text x="390" y="372" font-size="12.5" font-weight="700" text-anchor="middle">Error budget</text>
    <text x="390" y="390" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">68% remaining · 30-day window</text>
  </g>
  <g text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--c-text-soft)">
    <text x="470" y="210" fill="var(--c-amber)" text-anchor="middle">burn rate</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

SLA monitoring for a data mesh is a domain-owned concern, not a platform-owned one. The platform provides the metric pipeline — exporters, a scrape target convention, a Prometheus estate, and Alertmanager routing — but each domain writes the recording and alerting rules that encode *its* product's promises, because only the owning team knows what tile z-levels are hot, which vector layers carry a sub-second contract, and how stale a freshness feed is allowed to become before consumers are misled. Centralising those rules would recreate the monolithic bottleneck that [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) exists to dissolve. The monitoring layer therefore inherits the same boundary: a domain exposes a stable metric contract at its edge, and the SLO rules that consume it live in the domain's own repository under the same review gate as its data contracts.

The design rests on the SLI–SLO–error-budget triad applied to spatial signals. A **service-level indicator** is a ratio computed from raw telemetry — the fraction of tile requests that returned `200` within the freshness window, or the fraction of vector queries under the latency ceiling. A **service-level objective** is the target that indicator must hold over a rolling window, for example 99.5% tile availability over 30 days. The **error budget** is the arithmetic complement: 0.5% of requests may fail before the objective is breached. Expressing the objective as a budget is what makes the signal actionable, because it converts an abstract percentage into a depletable quantity that a burn-rate alert can watch draining in real time.

Three spatial-specific failure modes justify treating this as first-class architecture rather than generic uptime monitoring. First, *freshness decoupled from availability*: a tile endpoint can return `200` for every request while serving hours-old data because an upstream reprojection job stalled, so availability alone is a lie and freshness must be a separate indicator. Second, *hot-key skew*: tile traffic follows a Zipfian distribution across `z/x/y`, so a global p95 hides a specific metropolitan tile pyramid that is timing out — labels must preserve enough dimensionality to isolate it without exploding cardinality. Third, *cross-domain budget contamination*: when one domain's product is composed from another's, a naive alert pages the wrong team. Every indicator therefore carries a `domain` label, and burn-rate alerts route on it so the page reaches the team that owns the breaching product. Corrected thresholds and objective changes propagate through the same review path as the rules themselves, keeping the on-call contract auditable rather than mutated by hand under incident pressure.

## Specification & Contract Reference

Every SLO a domain publishes pins the same surface: the indicator expression, the objective and its window, the burn-rate windows that arm paging versus ticketing, and the labels that scope the alert to a product. The table below is the minimum a production SLO definition must declare before it is allowed to route a page.

| Field / Parameter | Scope | Required | Constraint / Default |
| --- | --- | --- | --- |
| `slo.name` | Product | Yes | Stable identifier; emitted as an alert label |
| `slo.objective` | Product | Yes | Target ratio, e.g. `0.995` availability over the window |
| `slo.window` | Product | Yes | Rolling compliance window; `30d` default |
| `sli.expr` | Indicator | Yes | PromQL ratio of good events to valid events |
| `recording.interval` | Rule group | Yes | Evaluation cadence; `30s` for latency, `1m` for availability |
| `burn.page.short` | Alert | Yes | Fast window `5m` at burn `14.4` (page) |
| `burn.page.long` | Alert | Yes | Confirmation window `1h` paired with the short window |
| `burn.ticket` | Alert | Yes | Slow window `6h` at burn `1` (ticket, no page) |
| `labels.domain` | Alert | Yes | Routes the alert to the owning team |
| `labels.crs` | Indicator | Where relevant | `EPSG:4326` / `EPSG:3857` to isolate reprojection faults |
| `freshness.max_age_seconds` | Indicator | Yes for feeds | Age ceiling beyond which a `200` counts as unavailable |

<svg viewBox="-11.7 -11.7 625.6 224.6" role="img" aria-labelledby="slm-indicators-t slm-indicators-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="slm-indicators-t">Four indicators a spatial product publishes, and the distinct question each answers</title><desc id="slm-indicators-d">Four indicator boxes fan out from a published spatial product: availability answers whether the port responds, latency whether it responds fast enough, freshness whether the artifact behind it is current, and validity whether its geometry is sound. Availability, latency and validity each drop onto a rail leading to a paging alert, while freshness routes there too. The point of the layout is that a product can be perfectly available and perfectly fast while serving three-day-old data, so freshness needs its own budget and its own alert path rather than being folded into availability.</desc><defs><marker id="slm-indicators-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="slm-indicators-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-11.7" width="625.6" height="224.6" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Availability</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">does the port answer</text><rect x="162" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="220" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Latency p95</text><text x="220" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">fast enough</text><rect x="324" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="382" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Freshness lag</text><text x="382" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">is it current</text><rect x="486" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="544" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Validity rate</text><text x="544" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">is geometry sound</text><line x1="120" y1="33" x2="158" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#slm-indicators-a-muted)"/><text x="139" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">then</text><line x1="282" y1="33" x2="320" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#slm-indicators-a-muted)"/><text x="301" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">then</text><line x1="444" y1="33" x2="482" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#slm-indicators-a-muted)"/><text x="463" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">then</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">&lt; 99.9% / 1h</text><line x1="220" y1="66" x2="220" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="226" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">&gt; 750ms / 5m</text><line x1="382" y1="66" x2="382" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="388" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">&gt; 2× cadence</text><line x1="58" y1="168" x2="446" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#slm-indicators-a-warn)"/><rect x="452" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="527" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Burn-rate alert</text><text x="527" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">scoped to the product</text></svg>


The burn-rate figures are not arbitrary. A burn rate of 1 means the budget is being consumed exactly at the pace that would exhaust it precisely at the end of the window; a burn rate of 14.4 over a 30-day window would exhaust the entire budget in roughly two days, which is why it warrants an immediate page. Pairing a fast 5-minute window with a 1-hour confirmation window suppresses the single-scrape spikes that a deploy produces while still catching a genuine fast burn within minutes. These conventions are the same ones the child pages apply concretely — the availability rules in [Prometheus Alerting Rules for Tile Availability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/prometheus-alerting-rules-for-tile-availability/), the histogram-based latency signal in [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/), and the autoscaling response wired in [HPA Configuration for Spatial Tile Cache Nodes](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/hpa-configuration-for-spatial-tile-cache-nodes/).

## Production Implementation

The source of truth for a product's SLOs is a Prometheus rule file, versioned in the domain's repository and validated in CI with `promtool` before it can be applied. The recording rules pre-compute the SLI ratios so that alert expressions stay cheap and readable, and the alerting rules implement the multi-window multi-burn-rate pattern. Idempotency is inherent: applying the same rule file twice is a no-op, and because the rules are pure functions of scraped series they never mutate state. Zero-trust applies to the metric pipeline itself — exporters are scraped over mTLS and every rule file is signed and admitted only from the owning domain's namespace.

```yaml
# spatial-slo-rules.yaml — recording + multi-window burn-rate alerting.
# Validate: promtool check rules spatial-slo-rules.yaml
groups:
  - name: spatial_sli_recording
    interval: 30s
    rules:
      # Tile availability: fraction of tile requests that returned 200.
      - record: tile:availability:ratio_rate5m
        expr: |
          sum(rate(tile_requests_total{code="200"}[5m])) by (domain)
          /
          sum(rate(tile_requests_total[5m])) by (domain)
      # Same ratio over a 1h window for the confirmation leg of the alert.
      - record: tile:availability:ratio_rate1h
        expr: |
          sum(rate(tile_requests_total{code="200"}[1h])) by (domain)
          /
          sum(rate(tile_requests_total[1h])) by (domain)

  - name: spatial_slo_alerts
    rules:
      # Fast burn: budget for a 0.995 SLO drains 14.4x too fast over 5m AND 1h.
      - alert: TileAvailabilityFastBurn
        expr: |
          (1 - tile:availability:ratio_rate5m) > (14.4 * 0.005)
          and
          (1 - tile:availability:ratio_rate1h) > (14.4 * 0.005)
        for: 2m
        labels:
          severity: page
          slo: tile_availability
        annotations:
          summary: "Fast error-budget burn on {{ $labels.domain }} tiles"
          description: "Availability SLI breaching 99.5% budget at >14.4x burn."
      # Slow burn: opens a ticket, does not page.
      - alert: TileAvailabilitySlowBurn
        expr: (1 - tile:availability:ratio_rate1h) > (1 * 0.005)
        for: 15m
        labels:
          severity: ticket
          slo: tile_availability
        annotations:
          summary: "Slow error-budget burn on {{ $labels.domain }} tiles"
```

CI gates the file on both static validity and behavioural correctness. `promtool check rules` parses every expression and rejects a malformed PromQL or a label typo before it can reach the Prometheus estate, and `promtool test rules` replays a synthetic time series through the group to assert that a crafted outage actually fires `TileAvailabilityFastBurn` and a slow steady leak fires only the ticket. Gating on the behavioural test is what stops a silently-broken alert — an expression that parses but never evaluates true — from shipping.

```bash
# CI step: reject the rule file unless it is both valid and behaviourally correct.
promtool check rules spatial-slo-rules.yaml
promtool test rules spatial-slo-tests.yaml   # asserts fast-burn fires, slow-burn tickets
```

Alertmanager routes on the `severity` and `domain` labels so a `page` reaches the owning team's on-call rotation while a `ticket` is filed without waking anyone. Because the routing key is the domain label the indicator already carries, a product composed across domains still pages the team that owns the breaching leg rather than the aggregator.

## Diagnostic Runbook

When an SLO fires — or worse, fails to fire during a known incident — the fault is almost always in indicator definition, label cardinality, rule evaluation, or budget arithmetic rather than the raw exporter. Work the steps in order; each isolates one layer of the pipeline.

1. **Confirm the indicator is populated.** Query `tile:availability:ratio_rate5m` directly. An empty result means the recording rule never matched — usually a label selector drift between the exporter's emitted labels and the rule's `by (domain)` grouping.
2. **Separate availability from freshness.** If availability reads healthy during a consumer complaint, evaluate the freshness indicator independently. A stalled upstream job returns `200` on stale tiles, so a green availability SLI with a red freshness SLI localises the fault to production, not serving.
3. **Check burn-rate window alignment.** Verify the short and long windows are both breaching before expecting a page. A fast window alone that clears within a scrape interval is deploy noise the confirmation window is designed to suppress.
4. **Audit label cardinality.** Inspect the series count for the underlying counter. A hot-key label such as raw `z/x/y` can explode cardinality and stall rule evaluation; aggregate to a bounded label set and keep the tile pyramid identity in a separate low-cardinality dimension.
5. **Reconcile the error-budget arithmetic.** Confirm the objective in the alert threshold (`14.4 * budget`) matches the published `slo.objective`. A stale objective left after a target change is the classic cause of an alert that pages too eagerly or never at all.
6. **Validate rule provenance.** Confirm the deployed rule file's revision matches the Git SHA in source control; a partial apply can leave one domain running last quarter's objective.
7. **Replay against a synthetic outage.** If the cause is still unclear, run `promtool test rules` with a fixture that reproduces the reported symptom and confirm the group fires as expected, then trace the divergence between fixture and production series.

## SLA Targets & Performance Baselines

The monitoring layer itself carries an SLA: an alert that arrives late is as useless as no alert. The budget below is what the observability domain must hold so downstream product SLAs stay meaningful.

| Metric | Target | Alert Threshold | Remediation Action |
| --- | --- | --- | --- |
| Rule evaluation latency | `< 2s` p95 per group | `> 10s` p95 for 5m | Reduce cardinality; split rule group |
| Alert delivery latency | `< 30s` fire-to-page | `> 90s` for any page | Inspect Alertmanager queue; check mTLS to receiver |
| Scrape success ratio | `> 0.99` per target | `< 0.95` for 10m | Check exporter health; verify scrape mTLS certs |
| Fast-burn detection time | `< 5m` from onset | `> 10m` | Tighten short window; confirm confirmation-window pairing |
| Metric staleness | `< 2` scrape intervals | `> 5` intervals | Investigate exporter; check `honor_timestamps` |
| Error-budget report drift | `0` vs source-of-truth | any mismatch | Re-pin objective; re-run `promtool test rules` |

Holding these baselines depends on keeping rule groups small and label-bounded, evaluating latency indicators on a tighter interval than availability, and treating the burn-rate windows as event-driven thresholds rather than fixed cron so a fast burn is caught within minutes of onset.

## Error Budgets & the Decision They Force

An SLO without an error budget is a target nobody has to act on. The budget is what converts a percentage into a decision: at `99.95%` tile availability over 30 days, a domain may be unavailable for 21 minutes and 36 seconds. That number is not an allowance to be spent carelessly, nor a threshold to be defended at any cost — it is the quantity that decides whether the next change ships.

The operating rule is simple and deliberately mechanical. While budget remains, the domain ships: new tile schemes, resolution changes, index rebuilds, migrations. When the budget is exhausted, feature work stops and reliability work starts, until the trailing window recovers. This removes the recurring argument between shipping and stability by settling it in advance with a measurement, and it makes the SLO honest — a target that never constrains anything was set too loosely, and one that is permanently exhausted was set beyond what the architecture can deliver.

**Burn rate** is the useful derivative. A burn rate of 1 consumes the budget exactly over the window; a burn rate of 14.4 consumes 2% of a 30-day budget in an hour. That is why alerting is layered rather than single-threshold: a fast-burn rule pages on a rate that will exhaust the budget within hours, while a slow-burn rule opens a ticket on a rate that is survivable today but unsustainable across the window. A single static threshold cannot express both, and the attempt to make it do so is what produces alerts that either miss real outages or fire on every deploy.

<svg viewBox="-8 -32.54 603.41 224.14" role="img" aria-labelledby="slm-budget-ladder-t slm-budget-ladder-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="slm-budget-ladder-t">Burn rate against the posture it forces, over a 30-day availability budget</title><desc id="slm-budget-ladder-d">Five burn rates measured against the 14.4 threshold that exhausts a 30-day error budget, drawn as a dashed line. A burn rate below 1 is healthy and the domain ships normally. Between 1 and 3 is a watch posture: ship, but hold risky migrations. Between 3 and 6 is constrained, with reliability work prioritised. Between 6 and 14.4 is a feature freeze. Above 14.4 is an incident that pages on-call, and the first action is rolling back the most recent change.</desc><rect x="-8" y="-32.54" width="603.41" height="224.14" fill="var(--c-bg)"/><text x="141.32" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">healthy — ship</text><rect x="153.32" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="153.32" y="0" width="18.82" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="563.32" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.8×</text><text x="141.32" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">watch — no risky migrations</text><rect x="153.32" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="153.32" y="38" width="56.47" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="563.32" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">2.4×</text><text x="141.32" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">constrained — reliability first</text><rect x="153.32" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="153.32" y="76" width="105.88" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="563.32" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">4.5×</text><text x="141.32" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">freeze — fixes only</text><rect x="153.32" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="153.32" y="114" width="211.76" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="563.32" y="128.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">9×</text><text x="141.32" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">incident — page, roll back</text><rect x="153.32" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="153.32" y="152" width="376.47" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="563.32" y="166.5" font-size="10" fill="var(--c-danger)" font-weight="700">16×</text><line x1="492.14" y1="-10" x2="492.14" y2="180" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="492.14" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">exhausts budget</text></svg>


| Budget consumed | Burn rate over 1h | Posture | Action |
| --- | --- | --- | --- |
| `< 25%` | `< 1` | Healthy | Ship normally |
| `25–50%` | `1–3` | Watch | Ship, but no risky migrations |
| `50–75%` | `3–6` | Constrained | Reliability work prioritised; changes reviewed |
| `> 75%` | `6–14.4` | Freeze | Feature work stops; only fixes ship |
| Exhausted | `> 14.4` | Incident | Page on-call; roll back the most recent change first |

Spatial products need one refinement that generic SLO practice omits: **the budget must be scoped to the product, not the platform**. A tile port and a bulk `GeoParquet` export served by the same infrastructure have different consumers, different failure tolerances, and different commercial weight. Pooling their budgets means a bulk export's overnight failures quietly consume the interactive tile service's headroom, and the first anyone notices is when a genuine tile outage has no budget left to absorb it. Each published product carries its own SLO, its own budget, and its own burn-rate alerts, tagged with the product identifier so that a breach names the artifact a consumer actually depends on.

Freshness deserves its own budget and its own alert path, separate from availability. A tile service can be perfectly available and serving data three days stale; availability monitoring will report a flawless month. Because staleness in spatial data is acted on — a routing engine plans against an outdated road network, a response team works from a superseded flood extent — freshness breaches are frequently more consequential than the availability breaches that get all the attention.

## Governance & Compliance Notes

SLO definitions are governance artifacts because they encode a public promise. Objectives, windows, and burn-rate thresholds are committed to source control, reviewed, and promoted only after CI validates the rules with `promtool check rules` and asserts their behaviour with `promtool test rules`. This keeps every alertable objective mapped to a catalog record described in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/), so a consumer reading a product's advertised SLA sees the same objective the on-call rotation is paged against.

Audit requirements are concrete. Every error-budget consumption event and every objective change is written to an append-only, domain-partitioned record, so a reviewer can reconstruct exactly how much budget a product had spent when a decision — a freeze, a rollback, a capacity request — was taken. Where a product carries data-residency constraints, its metrics inherit them: exporter series for a region-bound tenant are scraped and retained in-region, and burn-rate alerts route to the in-region rotation rather than crossing a residency boundary. Regularly exercise the alerts in game-day drills that inject synthetic outages, so failover of the paging path, correctness of the burn-rate arithmetic, and the freshness-versus-availability separation are all validated before a real incident depends on them.

## Related

- Up to the parent: [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/)
- [Prometheus Alerting Rules for Tile Availability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/prometheus-alerting-rules-for-tile-availability/) — the concrete multi-window burn-rate rules for tile 200-rate
- [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/) — histogram instrumentation of PostGIS query latency
- [HPA Configuration for Spatial Tile Cache Nodes](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/hpa-configuration-for-spatial-tile-cache-nodes/) — autoscaling the tile cache on a custom Prometheus metric
- [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/) — the per-request view that explains a breached latency SLO

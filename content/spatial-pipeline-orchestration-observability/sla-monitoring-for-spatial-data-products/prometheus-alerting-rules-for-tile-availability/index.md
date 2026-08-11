# Prometheus Alerting Rules for Tile Availability

This procedure builds the multi-window, multi-burn-rate Prometheus rules that turn the raw `200`-response rate of an OGC API Tiles or MVT endpoint into a paging-grade availability SLO, with recording rules that keep the alert expressions cheap and a `promtool` gate that proves they fire before they ship. It is the concrete rule set behind the availability objective defined in [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/), under the broader [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) practice, and it pairs naturally with [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/) so a domain covers both the availability and the latency halves of its tile contract. Get the burn-rate windows right and a genuine outage pages within minutes while a deploy blip stays silent.

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Prometheus | `>= 2.45` with rule evaluation enabled | Recording + alerting rule groups |
| Validation | `promtool` (ships with Prometheus) | `check rules` and `test rules` |
| Tile metric | `tile_requests_total{code,domain,layer}` counter | Emitted by the tile server exporter |
| CRS labels | `EPSG:4326` and `EPSG:3857` layers labelled distinctly | Isolates reprojection-path faults |
| SLO target | `0.995` availability over `30d` | Error budget `0.005` |
| Alert routing | Alertmanager receiver keyed on `severity`, `domain` | `page` vs `ticket` split |
| Access role | `prometheus-rules-editor` (RBAC) | Required to apply rule files |
| Scrape security | mTLS to exporter targets | Zero-trust scrape path |

*Figure — Two burn-rate windows must both breach before a page fires; a slow single-window breach opens a ticket instead.*

<svg viewBox="0 0 700 320" role="img" aria-labelledby="burn-title burn-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:700px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="burn-title">Multi-window multi-burn-rate alert decision</title>
  <desc id="burn-desc">The availability error rate is evaluated over a fast 5-minute window and a confirming 1-hour window. When both exceed 14.4 times the budget the AND gate fires a page. A separate 6-hour window exceeding 1 times the budget opens a ticket without paging.</desc>
  <defs>
    <marker id="burn-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="700" height="320" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M214 74 L286 118" marker-end="url(#burn-arrow)"/>
    <path d="M214 160 L286 138" marker-end="url(#burn-arrow)"/>
    <path d="M410 128 L482 128" marker-end="url(#burn-arrow)"/>
    <path d="M214 250 L482 250" marker-end="url(#burn-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="34" y="50" width="180" height="50" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="124" y="72" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">5m window</text>
    <text x="124" y="90" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">error &gt; 14.4 × budget</text>
    <rect x="34" y="138" width="180" height="50" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="124" y="160" font-size="12" font-weight="700" fill="var(--c-teal)" text-anchor="middle">1h window</text>
    <text x="124" y="178" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">error &gt; 14.4 × budget</text>
    <rect x="286" y="104" width="124" height="48" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.9"/>
    <text x="348" y="126" font-size="12.5" font-weight="700" text-anchor="middle">AND</text>
    <text x="348" y="143" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">both breaching</text>
    <rect x="482" y="104" width="184" height="48" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/>
    <text x="574" y="126" font-size="12.5" font-weight="700" text-anchor="middle">PAGE on-call</text>
    <text x="574" y="143" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">severity: page</text>
    <rect x="34" y="226" width="180" height="48" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="124" y="248" font-size="12" font-weight="700" text-anchor="middle">6h window</text>
    <text x="124" y="265" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">error &gt; 1 × budget</text>
    <rect x="482" y="226" width="184" height="48" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="574" y="248" font-size="12.5" font-weight="700" text-anchor="middle">TICKET</text>
    <text x="574" y="265" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">severity: ticket</text>
  </g>
</svg>

## Step-by-Step Implementation

Each step below produces a fragment of the rule file and a command that proves the fragment is correct before you build on it.

### 1. Record the availability ratio at two windows

The alert expressions stay cheap and readable only if the SLI ratio is pre-computed. Record the `200`-rate over both the fast and the confirming window, grouped by `domain` and `layer` so a single hot layer can be isolated.

```yaml
# tile-availability-rules.yaml
groups:
  - name: tile_availability_recording
    interval: 30s
    rules:
      - record: tile:availability:ratio_rate5m
        expr: |
          sum(rate(tile_requests_total{code="200"}[5m])) by (domain, layer)
          /
          sum(rate(tile_requests_total[5m])) by (domain, layer)
      - record: tile:availability:ratio_rate1h
        expr: |
          sum(rate(tile_requests_total{code="200"}[1h])) by (domain, layer)
          /
          sum(rate(tile_requests_total[1h])) by (domain, layer)
```

**Verify:** confirm the rule file parses and the recording rules are well-formed.

```bash
promtool check rules tile-availability-rules.yaml
```

### 2. Add the fast-burn page rule

The page fires only when the 5-minute and 1-hour windows both breach 14.4 times the `0.005` budget, which suppresses single-scrape spikes while still catching a fast burn within minutes.

<svg viewBox="-8 -11 565.34 196" role="img" aria-labelledby="avail-burn-t avail-burn-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="avail-burn-t">How long each burn rate takes to exhaust a 30-day 99.95 percent budget</title><desc id="avail-burn-d">Five burn rates and the time each takes to consume the full 21 minutes and 36 seconds of a 30-day 99.95 percent availability budget. A burn rate of 1 takes the whole 30 days, which is the definition of the budget. A rate of 6 exhausts it in five days. The fast-burn factor of 14.4 exhausts it in about 50 hours, which is why it pages. A rate of 30 exhausts it in a day and a rate of 100 in around seven hours. The two-window rule pages on the high rates and opens a ticket on the low ones, because a single threshold cannot separate a sustained slow leak from an active outage.</desc><rect x="-8" y="-11" width="565.34" height="196" fill="var(--c-bg)"/><text x="98.06" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">burn 1× (the budget)</text><rect x="110.06" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.06" y="0" width="360" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="520.06" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">720 h</text><text x="98.06" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">burn 6× (ticket)</text><rect x="110.06" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.06" y="38" width="60" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="520.06" y="52.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">120 h</text><text x="98.06" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">burn 14.4× (page)</text><rect x="110.06" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.06" y="76" width="25" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="520.06" y="90.5" font-size="10" fill="var(--c-danger)" font-weight="700">50 h</text><text x="98.06" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">burn 30×</text><rect x="110.06" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.06" y="114" width="12" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="520.06" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">24 h</text><text x="98.06" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">burn 100×</text><rect x="110.06" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.06" y="152" width="3.5" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="520.06" y="166.5" font-size="10" fill="var(--c-danger)" font-weight="700">7 h</text></svg>


```yaml
  - name: tile_availability_alerts
    rules:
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
          summary: "Fast burn on {{ $labels.domain }}/{{ $labels.layer }} tiles"
          description: "Tile 200-rate breaching 99.5% budget at >14.4x."
```

**Verify:** re-check the combined file after adding the alert group.

```bash
promtool check rules tile-availability-rules.yaml
```

### 3. Add the slow-burn ticket rule

A slow leak that would still exhaust the budget over the window should open a ticket, not wake anyone. Use a wider window at a burn rate of 1.

<svg viewBox="-11.7 -12 680.54 224.9" role="img" aria-labelledby="avail-windows-t avail-windows-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="avail-windows-t">The two-window rule: a long window decides severity, a short one decides whether it is still happening</title><desc id="avail-windows-d">Availability is recorded at two windows in parallel. The long window, one hour, establishes that the burn rate is genuinely high rather than a scrape artefact. The short window, five minutes, establishes that the condition is still current rather than a spike that has already recovered. Only when both agree does the rule page. Either window alone produces a known failure: the long window alone keeps paging for an outage that ended, and the short window alone pages on every deploy blip.</desc><defs><marker id="avail-windows-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="avail-windows-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="680.54" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Long window</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">1h burn rate</text><rect x="162" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="220" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Short window</text><text x="220" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">5m burn rate</text><rect x="338.66" y="0" width="156.19" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="416.75" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Both above threshold</text><text x="416.75" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">AND</text><rect x="540.84" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="2"/><text x="598.84" y="31" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Page on-call</text><text x="598.84" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">severity: page</text><line x1="120" y1="33" x2="158" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#avail-windows-a-muted)"/><text x="139" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">and</text><line x1="282" y1="33" x2="334.66" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#avail-windows-a-muted)"/><text x="308.33" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">evaluate</text><line x1="498.84" y1="33" x2="536.84" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#avail-windows-a-muted)"/><text x="517.84" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">fire</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">long only → pages after recovery</text><line x1="220" y1="66" x2="220" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="226" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">short only → pages on every deploy</text><line x1="58" y1="168" x2="500.84" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#avail-windows-a-warn)"/><rect x="506.84" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="581.84" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Alert nobody trusts</text><text x="581.84" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">silenced within a week</text></svg>


```yaml
      - alert: TileAvailabilitySlowBurn
        expr: |
          (1 - avg_over_time(tile:availability:ratio_rate1h[6h])) > (1 * 0.005)
        for: 15m
        labels:
          severity: ticket
          slo: tile_availability
        annotations:
          summary: "Slow burn on {{ $labels.domain }}/{{ $labels.layer }} tiles"
```

**Verify:** confirm both alerts are registered in the group.

```bash
promtool check rules tile-availability-rules.yaml | grep -E 'SUCCESS|FAILED'
```

### 4. Prove the rules fire with a unit test

A rule that parses but never evaluates true is worse than no rule. Drive a synthetic series through `promtool test rules` to assert the page fires on a crafted outage and the slow burn tickets on a steady leak.

```yaml
# tile-availability-tests.yaml
rule_files:
  - tile-availability-rules.yaml
evaluation_interval: 30s
tests:
  - interval: 30s
    input_series:
      - series: 'tile_requests_total{code="200",domain="basemap",layer="roads"}'
        values: '0+5x120'          # steady successes then...
      - series: 'tile_requests_total{code="503",domain="basemap",layer="roads"}'
        values: '0+95x120'         # ...a heavy 503 flood
    alert_rule_test:
      - eval_time: 10m
        alertname: TileAvailabilityFastBurn
        exp_alerts:
          - exp_labels:
              severity: page
              slo: tile_availability
              domain: basemap
              layer: roads
```

**Verify:** run the behavioural test; a non-zero exit fails CI.

```bash
promtool test rules tile-availability-tests.yaml
```

### 5. Apply and confirm the rules are live

Load the file into Prometheus and confirm the alert is registered and evaluating, not just present on disk.

```bash
# after reload (SIGHUP or /-/reload), confirm the alert is loaded
curl -s http://localhost:9090/api/v1/rules \
  | jq '.data.groups[].rules[] | select(.name=="TileAvailabilityFastBurn") | {name, state}'
```

## Configuration Reference

| Field | Scope | Required value | Effect |
|-------|-------|----------------|--------|
| `interval` | recording group | `30s` | Evaluation cadence for the SLI ratios |
| `[5m]` fast window | fast-burn expr | `5m` | Detection window for a rapid outage |
| `[1h]` long window | fast-burn expr | `1h` | Confirmation leg suppressing deploy spikes |
| `14.4` burn factor | fast-burn expr | `14.4` | Pages when budget drains ~30x too fast |
| `[6h]` slow window | slow-burn expr | `6h` | Detection window for a slow leak |
| `1` burn factor | slow-burn expr | `1` | Tickets when budget is on pace to exhaust |
| `0.005` budget | both exprs | `1 - objective` | Derived from the `0.995` SLO |
| `for` | both alerts | `2m` / `15m` | Debounce before firing |
| `severity` | alert labels | `page` / `ticket` | Alertmanager routing key |

## Common Failure Modes & Fixes

**The page never fires during a real outage.**
Root cause: only the fast window is breaching because the outage is shorter than the 1-hour confirmation leg, or the `by (domain, layer)` grouping in the alert does not match the recorded series labels. Fix: confirm the recording rule and alert share identical grouping, and verify with `promtool test rules` using a fixture that spans both windows.

**The page fires on every deploy.**
Root cause: the alert is watching only the 5-minute window without the 1-hour `and` leg, so a brief restart blip trips it. Fix: restore the two-window `and` condition and keep `for: 2m` so a single scrape cannot page.

**No series returned from the recording rule.**
Root cause: the exporter emits `status` rather than `code`, or omits the `domain` label the rule groups by. Fix: align the selector to the exporter's actual label set — `promtool check metrics` against a scrape sample reveals the true names.

**Alert fires but never routes to on-call.**
Root cause: the `severity: page` label is present but Alertmanager's route tree matches on a different key. Fix: confirm the receiver's `match` block keys on `severity` and `domain`, and reload Alertmanager after the change.

**Cardinality explosion stalls rule evaluation.**
Root cause: a raw `z/x/y` tile-coordinate label multiplies series into the millions. Fix: drop the per-tile label in the recording rule's `by ()` clause and keep tile identity in a separate, sampled diagnostic metric.

## FAQ

### Why 14.4 as the fast-burn factor?

With a `0.995` objective over 30 days, the total error budget is `0.005` of requests. A burn rate of 14.4 means the budget is being consumed 14.4 times faster than the window can absorb, which would exhaust the entire 30-day budget in about two days. That pace is unambiguously an incident, so it warrants a page rather than a ticket. Pairing it with the 1-hour confirmation window is what stops a momentary spike from reaching the same conclusion.

### Should I alert per layer or per domain?

Both, at different severities. Group the recording rules by `domain` and `layer` so a single hot `EPSG:3857` basemap layer timing out is visible, but consider routing the page on `domain` so on-call is not fragmented across dozens of layer-scoped alerts. The layer label stays on the alert as context for the responder without splitting the rotation.

### How do I keep freshness separate from availability here?

This rule set measures only the `200`-rate, which a stale-but-serving endpoint passes. Add a distinct freshness indicator — for example an age gauge compared against `freshness.max_age_seconds` — as its own recording rule and alert, so a green availability SLI and a red freshness SLI point unambiguously at the production pipeline rather than the tile server.

### Can I test the rules without a live Prometheus?

Yes, and you should gate CI on it. `promtool test rules` evaluates the rule file against an inline synthetic series with no server running, so a crafted outage fixture proves the page fires and a steady-leak fixture proves the ticket fires. A rule change that breaks either assertion fails the build before it can reach the estate.

### How should the rules behave during a planned maintenance window?

Silence the page, keep the recording. Suppressing the recording rule during maintenance produces a gap in the availability series, and a gap is not zero — it silently shortens the window the SLO is computed over, which quietly inflates the reported availability for the whole month. The correct posture is to let the recording rules run continuously so the error budget genuinely absorbs the maintenance, and to silence only the notification in Alertmanager for the window's duration. This has the useful side effect of making planned downtime cost budget, which is exactly the incentive you want: maintenance that consumes a quarter of the month's budget should be visible as such rather than accounted as free.

### What is the right way to alert on a partial outage that affects one tile pyramid?

Add a per-layer recording rule alongside the domain-level one, and page only on the domain rule. A single failing zoom range or a corrupt pyramid subtree can leave domain-wide availability at `99.9%` while a specific layer is entirely unavailable — technically within the SLO, practically an outage for whoever depends on that layer. Recording availability per layer costs little because the label cardinality is bounded by the number of published layers, and it lets the domain page carry the layer breakdown as an annotation. Paging per layer as well is a mistake: it fragments on-call attention across alerts that almost always share a single root cause.

## Related

- Up to the parent: [SLA Monitoring for Spatial Data Products](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/)
- [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/) — the latency half of the tile contract
- [HPA Configuration for Spatial Tile Cache Nodes](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/hpa-configuration-for-spatial-tile-cache-nodes/) — scaling the cache when availability burns
- [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/) — up to the section overview

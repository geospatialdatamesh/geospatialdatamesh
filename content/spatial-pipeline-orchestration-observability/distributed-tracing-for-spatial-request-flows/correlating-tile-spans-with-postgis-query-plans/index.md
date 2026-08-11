# Correlating Tile Spans with PostGIS Query Plans

A trace tells you a tile request spent 118 milliseconds in PostGIS. It does not tell you whether that was an index scan over a dense extent or a sequential scan because a predicate stopped being index-eligible — and those have entirely different fixes. This guide closes the gap: stamp each query with its trace identifiers, capture the plan for slow executions, and join the two so a slow span resolves to the plan that produced it. It extends the tracing model in [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/) within [Spatial Pipeline Orchestration & Observability](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/), and it is the drill-down a breached p95 from [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/) leads into.

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | PostgreSQL ≥ 15 with `auto_explain` and `pg_stat_statements`, PostGIS ≥ 3.3 | Plan capture is server-side |
| Tracing | W3C `traceparent` propagated to the tile service | The span must exist before it can be joined |
| Log pipeline | Postgres logs shipped with structured fields preserved | The join happens in the log store |
| Access roles | `platform-engineer` (server config), `domain-owner` (reads own plans) | Plans can reveal data shape |
| Environment | `PG_DSN`, `TRACE_BACKEND` | Exported before running |

## Step-by-Step Implementation

### 1. Capture plans automatically for slow executions only

Capturing every plan is expensive and produces noise; capturing none leaves the trace unexplained.

<svg viewBox="-8 -32.54 602.48 224.14" role="img" aria-labelledby="plan-threshold-t plan-threshold-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="plan-threshold-t">Choosing the plan-capture threshold from the span duration distribution</title><desc id="plan-threshold-d">Tile query durations at five percentiles in milliseconds, against the 150 millisecond capture threshold drawn as a dashed line. The median at 18 milliseconds, p75 at 34 and p90 at 88 all sit below the threshold and are fully explained by the span duration alone. The p95 at 210 and p99 at 640 sit above it and get a plan. Setting the threshold in the gap between p90 and p95 captures the executions a trace cannot explain while leaving the overwhelming majority uninstrumented.</desc><rect x="-8" y="-32.54" width="602.48" height="224.14" fill="var(--c-bg)"/><text x="20.16" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">p50</text><rect x="32.16" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="32.16" y="0" width="10" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="442.16" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">18 ms</text><text x="20.16" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">p75</text><rect x="32.16" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="32.16" y="38" width="18.89" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="442.16" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">34 ms</text><text x="20.16" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">p90</text><rect x="32.16" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="32.16" y="76" width="48.89" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="442.16" y="90.5" font-size="10" fill="var(--c-green-text)" font-weight="700">88 ms</text><text x="490.78" y="90.5" font-size="9" fill="var(--c-text-soft)">span duration suffices</text><text x="20.16" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">p95</text><rect x="32.16" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="32.16" y="114" width="116.67" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="442.16" y="128.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">210 ms</text><text x="490.78" y="128.5" font-size="9" fill="var(--c-text-soft)">plan captured</text><text x="20.16" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">p99</text><rect x="32.16" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="32.16" y="152" width="355.56" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="442.16" y="166.5" font-size="10" fill="var(--c-danger)" font-weight="700">640 ms</text><text x="490.78" y="166.5" font-size="9" fill="var(--c-text-soft)">plan captured</text><line x1="115.49" y1="-10" x2="115.49" y2="180" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="115.49" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">capture above</text></svg>


```ini
# postgresql.conf — plan capture for the executions that matter.
shared_preload_libraries = 'auto_explain,pg_stat_statements'

# Only executions above the tile service's own budget. Below this, the trace's
# span duration is sufficient and a plan adds nothing.
auto_explain.log_min_duration = '150ms'
auto_explain.log_analyze = on              # actual rows and timing, not estimates
auto_explain.log_buffers = on              # distinguishes a cold cache from a bad plan
auto_explain.log_timing = off              # per-node timing is costly; omit at first
auto_explain.log_format = 'json'           # parseable in the log pipeline
auto_explain.log_nested_statements = on

# The application_name carries the trace context into every log line.
log_line_prefix = '%m [%p] app=%a '
```

**Verify** capture fires at the threshold and not below it:

```bash
psql "$PG_DSN" -c "SELECT pg_sleep(0.05);"     # no plan expected
psql "$PG_DSN" -c "SELECT pg_sleep(0.20);"     # plan expected
grep -c 'auto_explain' /var/log/postgresql/postgresql.log
```

### 2. Stamp the trace context onto every query

`application_name` is the cheapest reliable channel: it appears in the log prefix and in `pg_stat_activity` without any query rewriting.

<svg viewBox="-11.7 -12 672.68 224.9" role="img" aria-labelledby="plan-join-t plan-join-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="plan-join-t">How a span and a plan become one row, and where the join key can be lost</title><desc id="plan-join-d">The tile service sets application_name from the current trace and span before running the query. Postgres writes that value into every log line the session emits, and auto_explain captures a plan for executions above the threshold. The log pipeline parses the trace and span identifiers back out, and the log store joins them to the span record. Two failure rails leave the flow: application_name truncated at sixty-three characters loses the span identifier, and a plan captured for an execution with no trace context cannot be joined at all.</desc><defs><marker id="plan-join-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="plan-join-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="672.68" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Span active</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">trace + span id</text><rect x="176.56" y="0" width="136.84" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="244.98" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">application_name</text><text x="244.98" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">set at checkout</text><rect x="365.19" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="423.19" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">auto_explain</text><text x="423.19" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">plan above 150ms</text><rect x="532.98" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="590.98" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Joined row</text><text x="590.98" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">span + plan</text><line x1="120" y1="33" x2="172.56" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#plan-join-a-muted)"/><text x="146.28" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">stamped</text><line x1="317.4" y1="33" x2="361.19" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#plan-join-a-muted)"/><text x="339.29" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">logged</text><line x1="485.19" y1="33" x2="528.98" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#plan-join-a-muted)"/><text x="507.08" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">parsed</text><line x1="244.98" y1="66" x2="244.98" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="250.98" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">truncated at 63 chars</text><line x1="423.19" y1="66" x2="423.19" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="429.19" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no trace context</text><line x1="244.98" y1="168" x2="492.98" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#plan-join-a-warn)"/><rect x="498.98" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="573.98" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Two unrelated facts</text><text x="573.98" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">a slow span and a slow plan</text></svg>


```python
# traced_pool.py — trace identifiers travel with the connection checkout.
from opentelemetry import trace


def checkout(pool, ctx):
    """Set application_name to the current trace and span before running the tile
    query. This is what lets a plan in the Postgres log be joined to the span that
    caused it — without it, a slow plan and a slow span are two unrelated facts."""
    span = trace.get_current_span().get_span_context()
    app_name = f"tile|{span.trace_id:032x}|{span.span_id:016x}|{ctx.product}"
    conn = pool.getconn()
    with conn.cursor() as cur:
        # Truncated by Postgres at NAMEDATALEN; keep the trace id first so it survives.
        cur.execute("SET application_name = %s", (app_name[:63],))
    return conn


def add_span_attributes(span, ctx, rows: int, plan_captured: bool) -> None:
    """Mirror the join key onto the span, so the correlation works from either end."""
    span.set_attribute("db.system", "postgresql")
    span.set_attribute("mesh.product", ctx.product)
    span.set_attribute("mesh.crs", ctx.crs)
    span.set_attribute("mesh.bbox", ctx.bbox_wkt)
    span.set_attribute("mesh.rows_returned", rows)
    span.set_attribute("db.plan_captured", plan_captured)
```

**Verify** the identifiers reach the server intact — truncation at 63 characters is the usual surprise:

```bash
psql "$PG_DSN" -c "SELECT application_name FROM pg_stat_activity WHERE application_name LIKE 'tile|%' LIMIT 3;"
```

### 3. Join spans to plans in the log store

```sql
-- correlate.sql — one row per slow tile query, with its plan and its span.
-- Run against the log store, where Postgres logs and span records both land.
WITH plans AS (
    SELECT
        split_part(split_part(app_name, '|', 2), '|', 1) AS trace_id,
        split_part(app_name, '|', 3)                     AS span_id,
        duration_ms,
        plan_json,
        -- The single most useful derived field: did the planner reach the index?
        (plan_json::text LIKE '%"Node Type": "Seq Scan"%')          AS had_seq_scan,
        (plan_json::text LIKE '%"Index Cond"%')                     AS used_index
    FROM postgres_logs
    WHERE source = 'auto_explain' AND app_name LIKE 'tile|%'
)
SELECT
    s.trace_id, s.name AS span_name, s.duration_ms AS span_ms,
    p.duration_ms AS query_ms,
    s.attributes ->> 'mesh.product' AS product,
    s.attributes ->> 'mesh.bbox'    AS bbox,
    p.had_seq_scan, p.used_index,
    p.plan_json
FROM spans s
JOIN plans p ON p.trace_id = s.trace_id AND p.span_id = s.span_id
WHERE s.duration_ms > 300
ORDER BY s.duration_ms DESC;
```

**Verify** the join actually matches — an empty result usually means the identifier formatting differs between the two sides:

```bash
psql "$LOGSTORE_DSN" -f correlate.sql | head -20
```

### 4. Turn the correlation into a signal, not a manual query

```yaml
# plan-quality-rules.yaml — sequential scans on the tile path are always a defect.
groups:
  - name: tile_plan_quality
    rules:
      - record: tile:seq_scan_ratio:30m
        expr: |
          sum(rate(tile_query_plans_total{had_seq_scan="true"}[30m])) by (domain, product)
          / sum(rate(tile_query_plans_total[30m])) by (domain, product)

  - name: tile_plan_alerts
    rules:
      - alert: TileQueryLostItsIndex
        expr: tile:seq_scan_ratio:30m > 0.01
        for: 15m
        labels: { severity: ticket }
        annotations:
          summary: "{{ $labels.product }} tile queries are sequential-scanning"
          description: >-
            A predicate has stopped being index-eligible — usually a function wrapping
            the geometry column, or an SRID mismatch forcing an implicit transform.
```

<svg viewBox="-11 -11.7 484.01 227.7" role="img" aria-labelledby="plan-shapes-t plan-shapes-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="plan-shapes-t">What each plan shape means for a tile query, and what actually fixes it</title><desc id="plan-shapes-d">Four plan shapes against the cause and the fix. An index scan with a bounding-box condition is the healthy shape. A sequential scan means a predicate stopped being index-eligible, usually a function wrapping the geometry column, and the fix is to transform the envelope rather than the column. An index scan with high buffer reads means a cold cache rather than a bad plan. A bitmap heap scan with a lossy recheck means the extent is too large for the index to be selective, and the fix is a tighter bound.</desc><rect x="-11" y="-11.7" width="484.01" height="227.7" fill="var(--c-bg)"/><rect x="165.21" y="0" width="148.05" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="239.23" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Means</text><rect x="313.26" y="0" width="148.05" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="387.28" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Fix</text><text x="153.21" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Index Scan + Index Cond</text><line x1="0" y1="85" x2="461.31" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="239.23" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">healthy</text><rect x="359.97" y="55" width="54.63" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="387.28" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">nothing</text><text x="153.21" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Seq Scan</text><line x1="0" y1="125" x2="461.31" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="163.46" y="95" width="151.55" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="239.23" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">predicate not index-eligible</text><text x="387.28" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">transform the envelope</text><text x="153.21" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Index Scan, high buffers</text><line x1="0" y1="165" x2="461.31" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="203.66" y="135" width="71.15" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="239.23" y="149.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">cold cache</text><text x="387.28" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">warm, or more memory</text><text x="153.21" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Bitmap heap, lossy recheck</text><line x1="0" y1="205" x2="461.31" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="239.23" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">extent too large</text><text x="387.28" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">tighter bbox</text></svg>


## Configuration Reference

| Setting | Value | Effect |
| --- | --- | --- |
| `auto_explain.log_min_duration` | `150ms` | Capture only what the trace cannot explain |
| `auto_explain.log_analyze` | `on` | Actual rows; estimates alone mislead |
| `auto_explain.log_buffers` | `on` | Distinguishes a cold cache from a bad plan |
| `auto_explain.log_timing` | `off` initially | Per-node timing is costly on a hot path |
| `application_name` | `tile\|<trace>\|<span>\|<product>` | The join key; trace id first to survive truncation |
| Span attributes | product, CRS, bbox, rows | Makes a span diagnosable on its own |
| `seq_scan_ratio` alert | `> 1%` | A sequential scan here is never correct |

## Common Failure Modes & Fixes

**The join returns nothing.**
Root cause: `application_name` truncated at 63 characters, losing the span id. Fix: put the trace id first and keep the product last; verify from `pg_stat_activity` rather than from the client's intent.

**Plans are captured for everything and the log volume explodes.**
Root cause: `log_min_duration` set at or near zero. Fix: set it above the tile budget; the trace already covers the fast path.

**A slow span has no plan.**
Root cause: the time was not spent in the query — it was connection acquisition, serialization, or the encoder. Fix: this is a useful result. Add spans around pool checkout and MVT encoding so the gap is attributable.

**`seq_scan_ratio` alerts and the query looks unchanged.**
Root cause: an SRID mismatch introduced upstream, forcing an implicit transform that makes the index unusable. Fix: assert the SRID at ingest; the query text is identical, which is why the plan rather than the query is the evidence.

**Plans reveal data volumes to consumers.**
Root cause: plan output surfaced in a consumer-visible error. Fix: plans belong in the log store behind domain access controls, never in a response.

## FAQ

### Why `application_name` rather than a query comment?

Because it survives the whole execution and appears in places a comment does not. A comment embedded in the SQL reaches the log if the statement is logged, but `application_name` also appears in `pg_stat_activity`, in `pg_stat_statements` attribution, and in the log prefix of every line the session emits — including lock waits and errors that are not statement logs. That means a session blocked on a lock is attributable to a trace even though its query never completed, which is exactly the case where correlation is most valuable.

### Should per-node timing be enabled?

Not initially. `log_timing` instruments every plan node and can add meaningful overhead on a query-heavy path, which is a poor trade when the first question is usually "did it use the index" — answerable from the plan shape alone. Enable it temporarily when investigating a specific product whose plan shape looks correct and whose duration does not, then turn it off again. Treating it as a diagnostic tool rather than a standing configuration keeps the hot path fast.

### What does a sequential scan on a tile query usually mean?

Almost always that a predicate has stopped being index-eligible, and there are two common causes. A function wrapping the geometry column — `ST_Transform(geom, 3857) && envelope` — makes the GiST index unusable, and the fix is to transform the envelope into the column's CRS instead. An SRID mismatch between the column and the literal forces an implicit transform with the same effect. Both leave the query text looking reasonable, which is why the plan is the evidence and the query is not.

### How long should plans be retained?

Long enough to compare against the same product's plans before a regression, which in practice means weeks rather than days. Plans are small relative to trace volume, and the question they answer — "what did this query's plan look like before the change" — cannot be reconstructed later. Retaining them under the same access controls as the domain's other telemetry, and pruning by age rather than volume, keeps the comparison available without the store growing without bound.

### Does this work for queries issued by the pipeline rather than the tile service?

Yes, and the correlation is arguably more valuable there because pipeline queries run longer and less often. The mechanism is identical — set `application_name` from the DAG run's trace context at connection checkout — and the join key becomes the run and task identifiers rather than a request span. A pipeline stage whose duration doubled between two runs, with both plans captured, is diagnosable in a way that a duration alone never is.

## Related

- [Distributed Tracing for Spatial Request Flows](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/) — the parent topic and the sampling strategy
- [Monitoring Vector Query p95 Latency](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/sla-monitoring-for-spatial-data-products/monitoring-vector-query-p95-latency/) — the SLI whose breach leads here
- [Propagating Trace Context Through Tile Pipelines](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/distributed-tracing-for-spatial-request-flows/propagating-trace-context-through-tile-pipelines/) — how the trace reaches the tile service

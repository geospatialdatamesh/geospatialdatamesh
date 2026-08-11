# Optimizing async execution for spatial joins

Cross-boundary polygon intersections and point-in-polygon validations across federated domains routinely exhaust synchronous connection pools and trigger cascading ingress timeouts. This guide is a concrete operation under [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/), itself part of the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/): it walks through tuning a bounded work-queue pipeline that materializes spatial join results off the request path while preserving deterministic ordering and exactly-once delivery. The worker pool consumes only payloads that have already cleared [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/), so every step below assumes a validated, EPSG:4326 geometry contract at the edge.

<svg viewBox="0 0 840 380" role="img" aria-labelledby="pipe-title pipe-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:840px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="pipe-title">Async spatial-join pipeline, from job submission to materialized result</title>
  <desc id="pipe-desc">A validated EPSG:4326 job carrying a trace_id is submitted to a broker topic with twelve partitions, one per spatial domain bounding box. A bounded worker pool with concurrency eight consumes partitions and runs the ST_Intersects join. Successful results are written to Parquet with an exactly-once conditional write, then polled by the caller in deterministic order. Payloads that fail geometry validation or carry a schema-version mismatch branch off the worker pool into a dead-letter queue for a steward to reconcile.</desc>
  <defs>
    <marker id="pipe-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="840" height="380" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M145 108 H183" marker-end="url(#pipe-arrow)"/>
    <path d="M315 108 H353" marker-end="url(#pipe-arrow)"/>
    <path d="M485 108 H523" marker-end="url(#pipe-arrow)"/>
    <path d="M655 108 H693" marker-end="url(#pipe-arrow)"/>
    <path d="M420 156 V268" marker-end="url(#pipe-arrow)" stroke-dasharray="5 4"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- 1. Submit job -->
    <rect x="15" y="60" width="130" height="96" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="80" y="90" font-size="12.5" font-weight="700" text-anchor="middle">Submit job</text>
    <text x="80" y="110" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">validated geometry</text>
    <text x="80" y="126" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">EPSG:4326 bbox</text>
    <text x="80" y="142" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">+ trace_id</text>
    <!-- 2. Broker topic -->
    <rect x="185" y="60" width="130" height="96" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="250" y="86" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Broker topic</text>
    <text x="250" y="104" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">12 partitions</text>
    <text x="250" y="119" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">1 per domain bbox</text>
    <g stroke="var(--c-teal)" stroke-width="1.4">
      <line x1="200" y1="134" x2="300" y2="134"/>
      <line x1="217" y1="128" x2="217" y2="148"/>
      <line x1="234" y1="128" x2="234" y2="148"/>
      <line x1="250" y1="128" x2="250" y2="148"/>
      <line x1="267" y1="128" x2="267" y2="148"/>
      <line x1="283" y1="128" x2="283" y2="148"/>
    </g>
    <!-- 3. Worker pool -->
    <rect x="355" y="60" width="130" height="96" rx="10" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.8"/>
    <text x="420" y="88" font-size="12.5" font-weight="700" fill="var(--c-green-text)" text-anchor="middle">Worker pool</text>
    <text x="420" y="108" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">concurrency 8</text>
    <text x="420" y="124" font-size="10.5" font-weight="600" font-family="var(--font-mono, monospace)" text-anchor="middle">ST_Intersects</text>
    <text x="420" y="140" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">bounded join</text>
    <!-- 4. Materialize -->
    <rect x="525" y="60" width="130" height="96" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="590" y="86" font-size="12.5" font-weight="700" text-anchor="middle">Materialize</text>
    <text x="590" y="104" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">exactly-once</text>
    <text x="590" y="120" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">ON CONFLICT</text>
    <text x="590" y="136" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">Parquet · zstd</text>
    <!-- 5. Poll result -->
    <rect x="695" y="60" width="130" height="96" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="760" y="92" font-size="12.5" font-weight="700" text-anchor="middle">Poll result</text>
    <text x="760" y="112" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">deterministic</text>
    <text x="760" y="128" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">order from S3</text>
    <!-- DLQ branch -->
    <rect x="355" y="268" width="130" height="84" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="420" y="296" font-size="12" font-weight="700" text-anchor="middle">Dead-letter queue</text>
    <text x="420" y="316" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">invalid geometry</text>
    <text x="420" y="332" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">schema mismatch</text>
    <text x="438" y="216" font-size="9.5" text-anchor="start" fill="var(--c-text-soft)">reject</text>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Constraint |
|-------------|--------------------|
| Spatial engine | PostGIS 3.4+ with GiST indexes on every joined `geom` column |
| Broker | Kafka 3.5+ (or Redpanda), one partition per spatial domain bounding box |
| CLI tools | `psql`, `kubectl`, `kafka-topics`, `kafka-consumer-groups`, `jq` |
| Storage CRS | Geometries stored in EPSG:4326; web mosaicking reprojected to EPSG:3857 on egress only |
| Access roles | `spatial-worker` service account (consume + write); `GIS Data Steward` for dead-letter reconciliation |
| Env vars | `BROKER_BOOTSTRAP`, `SPATIAL_PARTITION`, `MAX_HEAP_MB`, `IDEMPOTENCY_TTL_SECONDS` |

## Step-by-Step Implementation

### 1. Provision a spatially-partitioned topic

Each partition maps to one domain's bounding box so join fan-out stays localized and a single hot domain cannot starve its neighbours. Partition count is the upper bound on worker parallelism.

```bash
# One partition per spatial domain; durable acks for zero loss on failover.
kafka-topics --bootstrap-server "$BROKER_BOOTSTRAP" \
  --create --topic spatial-join-jobs \
  --partitions 12 --replication-factor 3 \
  --config retention.ms=3600000 --config min.insync.replicas=2
```

Verify the partition layout matches the domain registry before routing any jobs:

```bash
kafka-topics --bootstrap-server "$BROKER_BOOTSTRAP" \
  --describe --topic spatial-join-jobs | grep -E 'PartitionCount|Leader'
```

### 2. Configure the worker pool orchestrator

The worker manifest pins memory caps, concurrency, and the join template. `acks: all` with `min.insync.replicas=2` guarantees no message loss during a broker election; `linger_ms` and `batch_size` raise throughput for geometry-heavy payloads.

```yaml
async_spatial_join:
  broker:
    type: kafka
    partitions: 12
    retention_ms: 3600000
    acks: all
    linger_ms: 5
    batch_size: 16384
  worker_pool:
    concurrency: 8
    max_heap_mb: 4096
    spatial_engine: postgis
    query_template: |
      SELECT a.domain_id, b.feature_id, ST_Intersection(a.geom, b.geom) AS intersect_geom
      FROM domain_a_polygons a
      JOIN domain_b_points b ON ST_Intersects(a.geom, b.geom)
      WHERE a.spatial_partition = $1
      AND a.geom && ST_MakeEnvelope($2, $3, $4, $5, 4326)
      ORDER BY a.spatial_partition, a.geom
  materialization:
    strategy: parquet_s3
    compression: zstd
    schema_version: v2.1
    idempotency_key: trace_id
    retry_policy: exponential_backoff
    max_retries: 3
```

Confirm the pool rolled out and is consuming its partitions:

```bash
kubectl get deploy spatial-join-worker -n geospatial-mesh -o jsonpath='{.status.readyReplicas}'
kafka-consumer-groups --bootstrap-server "$BROKER_BOOTSTRAP" \
  --group spatial-join-workers --describe
```

### 3. Enforce bounding-box pre-filtering in the join

The `&&` operator applies a GiST bounding-box test before the expensive `ST_Intersection` topology calculation, which keeps the planner off full-table scans across federated tables. Never ship a join template without it.

<svg viewBox="-11.7 -12 546.15 224.9" role="img" aria-labelledby="join-filter-t join-filter-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="join-filter-t">The order the join evaluates predicates, and why the cheap one has to come first</title><desc id="join-filter-d">A candidate feature pair is tested first by the index-backed bounding-box overlap, which compares four numbers and eliminates the overwhelming majority of pairs. Survivors are tested against the exact geometry predicate, whose cost scales with vertex counts. Only pairs passing both are materialized. The rail shows what defeats the ordering: a function wrapping the geometry column or a mismatched SRID forcing an on-the-fly transform makes the index unreachable, and the planner falls back to evaluating the exact predicate on every pair — at which point runtime scales with the product of both table sizes.</desc><defs><marker id="join-filter-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="join-filter-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="546.15" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="129.72" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="64.86" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Bbox overlap</text><text x="64.86" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">index-backed, 4 numbers</text><rect x="216.38" y="0" width="144.07" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="288.42" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Exact predicate</text><text x="288.42" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">ST_Intersects, vertex-bound</text><rect x="406.45" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/><text x="464.45" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Materialized</text><text x="464.45" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">exactly-once</text><line x1="133.72" y1="33" x2="212.38" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#join-filter-a-muted)"/><text x="173.05" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">survivors only</text><line x1="364.45" y1="33" x2="402.45" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#join-filter-a-muted)"/><text x="383.45" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">true</text><line x1="64.86" y1="66" x2="64.86" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="70.86" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">index unreachable</text><line x1="64.86" y1="168" x2="366.45" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#join-filter-a-warn)"/><rect x="372.45" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="447.45" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Full pairwise scan</text><text x="447.45" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">runtime = |A| × |B|</text></svg>


```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT a.domain_id, b.feature_id, ST_Intersection(a.geom, b.geom) AS intersect_geom
FROM domain_a_polygons a
JOIN domain_b_points b ON ST_Intersects(a.geom, b.geom)
WHERE a.spatial_partition = 'us-east-1'
AND a.geom && ST_MakeEnvelope(-74.5, 40.1, -73.9, 40.9, 4326);
```

A healthy plan shows an `Index Scan using idx_domain_a_geom`. A `Seq Scan` means the GiST index is missing or `ANALYZE` statistics are stale — fix it before tuning anything else.

### 4. Guarantee exactly-once materialization

Bind every submission to a `trace_id` fingerprint and use a conditional write so a retried or rebalanced job can never double-insert. This mirrors the idempotency guarantees used in [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/).

<svg viewBox="-11 -11.7 428.47 227.7" role="img" aria-labelledby="join-straddle-t join-straddle-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="join-straddle-t">Two ways to handle a feature that crosses a partition edge, and why only one is exactly-once</title><desc id="join-straddle-d">Deterministic ownership assigns each straddling feature to exactly one partition, chosen by a rule such as the partition containing its centroid, and gives neighbouring workers read-only access to a halo region. Processing in both partitions and deduplicating afterwards emits a result from each worker and relies on a deduplication step keyed differently from the join, which is where exactly-once quietly becomes at-least-once. The rows compare replay stability, result count and what happens when the deduplication key and the join key disagree.</desc><rect x="-11" y="-11.7" width="428.47" height="227.7" fill="var(--c-bg)"/><rect x="130.26" y="0" width="137.75" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="199.14" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Deterministic owner</text><rect x="268.02" y="0" width="137.75" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="336.9" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Both + dedup</text><text x="118.26" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Results emitted</text><line x1="0" y1="85" x2="405.77" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="181.07" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="199.14" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">one</text><rect x="287.51" y="55" width="98.78" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="336.9" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">two, then filtered</text><text x="118.26" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Stable across replay</text><line x1="0" y1="125" x2="405.77" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="181.07" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="199.14" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="283.19" y="95" width="107.4" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="336.9" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">depends on timing</text><text x="118.26" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Needs a halo read</text><line x1="0" y1="165" x2="405.77" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="199.14" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">yes</text><text x="336.9" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">no</text><text x="118.26" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Dedup key mismatch</text><line x1="0" y1="205" x2="405.77" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="160.03" y="175" width="78.21" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="199.14" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">not possible</text><rect x="282.83" y="175" width="108.13" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="336.9" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">duplicate survives</text></svg>


```sql
INSERT INTO spatial_join_results (trace_id, partition_key, result_blob, materialized_at)
VALUES ($1, $2, $3, NOW())
ON CONFLICT (trace_id, partition_key) DO NOTHING;
```

Verify that replaying the same `trace_id` yields exactly one row:

```sql
SELECT trace_id, COUNT(*) FROM spatial_join_results
GROUP BY trace_id HAVING COUNT(*) > 1;  -- must return zero rows
```

### 5. Route invalid payloads to a dead-letter queue

Materialized output adheres to `schema_version: v2.1`; any geometry that fails validation is diverted rather than corrupting downstream tile servers. Pre-filter heavy candidates with `ST_DWithin` before `ST_Intersection` to shrink the compute surface, and gate egress through [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/).

```bash
# Inspect what the worker quarantined and why.
kafka-console-consumer --bootstrap-server "$BROKER_BOOTSTRAP" \
  --topic spatial-join-jobs.DLQ --from-beginning --max-messages 20 | \
  jq '{trace_id, partition_key, reject_reason}'
```

## Configuration Reference

| Parameter | Tier | Value | Rationale |
|-----------|------|-------|-----------|
| `partitions` | broker | 12 | One per spatial domain bbox; caps worker parallelism |
| `acks` | broker | `all` | Zero message loss during broker failover |
| `linger_ms` / `batch_size` | broker | `5` / `16384` | Batches geometry payloads for throughput |
| `concurrency` | worker_pool | 8 | Parallel joins per pod; raise to 12 under P3 latency |
| `max_heap_mb` | worker_pool | 4096 | Hard cap to prevent OOM on geometry serialization |
| `compression` | materialization | `zstd` | 40–60% smaller egress than Snappy for geometry blobs |
| `schema_version` | materialization | `v2.1` | Locks the Parquet metadata footprint |
| `idempotency_key` | materialization | `trace_id` | Deduplication key for exactly-once writes |
| `IDEMPOTENCY_TTL_SECONDS` | env | 3600 | Retention of the dedup record; align to `retention.ms` |

## Common Failure Modes & Fixes

- **Symptom:** join latency spikes above the 90s SLA. **Root cause:** `Seq Scan` on `domain_a_polygons` from a missing or fragmented GiST index. **Fix:** `REINDEX INDEX CONCURRENTLY idx_domain_a_geom;` during an off-peak window, then re-run `ANALYZE domain_a_polygons;`.
- **Symptom:** worker pods restart with `OutOfMemoryError`. **Root cause:** unbounded geometry serialization on a dense partition. **Fix:** lower `concurrency`, confirm `max_heap_mb` is enforced, and pre-filter with `ST_DWithin` before `ST_Intersection`.
- **Symptom:** consumer lag climbs past 10k messages. **Root cause:** broker backpressure or partition skew. **Fix:** add consumer instances and tune `max.poll.records`; rebalance hot partitions across the domain registry.
- **Symptom:** downstream tile server rejects results. **Root cause:** schema drift from a `v2.0` producer writing a `v2.1` topic. **Fix:** roll the producer back to the `v2.0` contract, validate geometries with `ST_IsValid`, and replay from the DLQ.
- **Symptom:** index bloat degrades `ST_Intersects`. **Root cause:** `pg_indexes_size` exceeds 60% of `pg_total_relation_size`. **Fix:** run `pg_repack` (or `VACUUM FULL` in a maintenance window) to reclaim space without a long table lock.

## FAQ

### Why partition the broker topic by bounding box instead of by feature count?

Bounding-box partitioning keeps every join localized to one domain's geometry, which prevents cross-partition fan-out and the thread-pool contention that a count-based scheme would reintroduce. It also lets a single hot domain be scaled or throttled independently without disturbing its neighbours.

### How is exactly-once delivery preserved when a worker rebalances mid-job?

The `ON CONFLICT (trace_id, partition_key) DO NOTHING` write makes materialization idempotent, so a job that is re-delivered after a rebalance commits at most one result row. The `trace_id` is a fingerprint of the request, not a per-attempt id, so retries collapse to the same key.

### What belongs in the dead-letter queue versus a retry?

Transient faults — broker timeouts, `5xx` from object storage — go through `exponential_backoff` up to `max_retries: 3`. Deterministic faults — invalid geometry, schema-version mismatch — are routed straight to the DLQ for a GIS Data Steward to reconcile, because retrying them only burns compute.

### Should results be reprojected to EPSG:3857 before materialization?

No. Store and join in EPSG:4326 and reproject to EPSG:3857 only on egress to a web tile consumer. Reprojecting before materialization bakes a presentation CRS into the canonical artifact and breaks downstream analytical engines that expect the contract CRS.

### How should the join handle a feature that straddles two bounding-box partitions?

Assign it to exactly one partition deterministically and let the other partition read it as a boundary input. The tempting alternative — processing it in both partitions and deduplicating afterwards — is where exactly-once semantics quietly become at-least-once: the two workers each materialize a result, the deduplication step runs on a different key than the join did, and one copy survives that the other partition also emitted. Choose an owning partition from a deterministic rule such as the partition containing the feature's centroid or its lowest-ordered corner, so the assignment is identical on every replay, and give each worker read access to the halo region just outside its own extent so the join has the neighbouring geometry it needs without owning it.

### Why does bounding-box pre-filtering matter so much when the join predicate is exact anyway?

Because the exact predicate is expensive and the bounding-box test is nearly free, and the ratio between them decides whether the join finishes. `ST_Intersects` on two complex polygons evaluates edge intersections proportional to their vertex counts; a bounding-box overlap test compares four numbers. PostGIS will use the index-backed bounding-box test automatically when the geometry column is indexed and the query is written to allow it, but a join expressed so that the planner cannot reach the index — a function wrapping the geometry column, a mismatched SRID forcing an on-the-fly transform — silently falls back to evaluating the exact predicate against every candidate pair. The symptom is a join whose runtime scales with the product of both table sizes rather than with the number of genuinely overlapping features, and the fix is almost always to make the index reachable rather than to add workers.

## Related

- [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) — parent reference for the broker and worker-pool pattern
- [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — the validation gate every payload must clear first
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — synchronous-fallback routing for degraded requests

# Domain Sync Protocols for Spatial Data

Deterministic state propagation across autonomous spatial domains within the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/).

Domain synchronization operates as the control plane that propagates spatial state — feature edits, tile invalidations, schema patches — across isolated domain boundaries without coupling their internals. For data architects, platform engineers, and GIS data stewards, production-ready sync protocols demand strict architectural separation, explicit contract enforcement, and measurable service-level agreements (SLAs). This guide defines the procedural implementation of spatial sync workflows so that cross-domain dependencies stay decoupled, auditable, and resilient under enterprise routing loads. It sits one layer below the [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) that govern payload shape, and it feeds the [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) that decide where validated changes travel.

*Figure — Spatial changes propagate through validation and a partitioned broker with exactly-once, conflict-resolved delivery.*

<svg viewBox="0 0 880 296" role="img" aria-labelledby="sync-title sync-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:880px;margin:1.5rem auto;font-family:var(--font-sans)">
  <title id="sync-title">Spatial domain sync propagation path</title>
  <desc id="sync-desc">A change from a source domain enters the ingestion gate, which validates schema, CRS, and topology. Invalid payloads divert to a dead-letter queue; valid payloads publish to a partitioned broker keyed by spatial grid. A duplicate-idempotency-key check skips changes already applied, while new keys pass through last-write-wins or CRDT conflict resolution before delivery to consumer domains.</desc>
  <defs>
    <marker id="sync-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="880" height="296" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="142" y1="82" x2="178" y2="82" marker-end="url(#sync-arrow)"/>
    <line x1="310" y1="82" x2="356" y2="82" marker-end="url(#sync-arrow)"/>
    <line x1="520" y1="82" x2="578" y2="82" marker-end="url(#sync-arrow)"/>
    <line x1="714" y1="82" x2="744" y2="82" marker-end="url(#sync-arrow)"/>
    <line x1="246" y1="122" x2="246" y2="209" marker-end="url(#sync-arrow)"/>
    <line x1="648" y1="122" x2="648" y2="209" marker-end="url(#sync-arrow)"/>
    <line x1="573" y1="238" x2="519" y2="238" marker-end="url(#sync-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- edge labels -->
    <text x="333" y="74" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">yes</text>
    <text x="731" y="74" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">yes</text>
    <text x="262" y="172" font-size="11" text-anchor="start" fill="var(--c-text-soft)">invalid</text>
    <text x="664" y="172" font-size="11" text-anchor="start" fill="var(--c-text-soft)">no</text>
    <!-- Source domain change -->
    <rect x="14" y="57" width="128" height="50" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="78" y="78" font-size="12.5" font-weight="600" text-anchor="middle">Source domain</text>
    <text x="78" y="95" font-size="12.5" font-weight="600" text-anchor="middle">change</text>
    <!-- Validate diamond -->
    <polygon points="182,82 246,42 310,82 246,122" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="246" y="78" font-size="11.5" font-weight="600" text-anchor="middle">Schema · CRS ·</text>
    <text x="246" y="94" font-size="11.5" font-weight="600" text-anchor="middle">topology valid?</text>
    <!-- Partitioned broker -->
    <rect x="360" y="57" width="160" height="50" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="440" y="78" font-size="12" font-weight="700" text-anchor="middle">Partitioned broker</text>
    <text x="440" y="95" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">keyed by spatial grid</text>
    <!-- Duplicate key diamond -->
    <polygon points="582,82 648,42 714,82 648,122" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="648" y="78" font-size="11.5" font-weight="600" text-anchor="middle">Duplicate</text>
    <text x="648" y="94" font-size="11.5" font-weight="600" text-anchor="middle">idempotency key?</text>
    <!-- Skip -->
    <rect x="748" y="57" width="128" height="50" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="812" y="78" font-size="12.5" font-weight="600" text-anchor="middle">Skip —</text>
    <text x="812" y="95" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">already applied</text>
    <!-- Dead-letter queue -->
    <rect x="176" y="213" width="140" height="50" rx="9" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="246" y="234" font-size="12.5" font-weight="600" text-anchor="middle">Dead-letter</text>
    <text x="246" y="251" font-size="12.5" font-weight="600" text-anchor="middle">queue</text>
    <!-- Conflict resolution -->
    <rect x="573" y="213" width="150" height="50" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="648" y="234" font-size="12" font-weight="600" text-anchor="middle">Conflict resolution</text>
    <text x="648" y="251" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">LWW or CRDT</text>
    <!-- Consumer domains -->
    <rect x="365" y="213" width="150" height="50" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="440" y="236" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Consumer domains</text>
    <text x="440" y="252" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">exactly-once delivery</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

The foundation of spatial domain sync is enforcing strict boundary isolation while preserving a unified routing topology. Each domain is an autonomous unit with its own spatial data products, compute resources, and governance policies — boundaries first established through [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/). Cross-domain synchronization is mediated through a control plane that routes state changes without exposing underlying infrastructure or raw datasets, treating domain edges as immutable security perimeters rather than convenience seams.

This separation exists to prevent three concrete failure modes. First, **topology drift**: when a consumer applies the same edit twice, ring orientations and shared edges silently diverge from the source of truth. Second, **schema-bleed cascades**: an un-versioned attribute change in one domain corrupts every downstream tile cache that assumed the old contract. Third, **blast-radius coupling**: a synchronous fan-out call lets one slow domain stall the whole mesh. The protocol answers each with, respectively, idempotent keys, contract gates upstream of the broker, and an asynchronous partitioned transport.

Implementation begins by provisioning domain-scoped message brokers and configuring topic partitions that map to specific spatial extents — UTM zones such as EPSG:32633, administrative boundaries, or tile-matrix grids. Platform engineers enforce namespace isolation at the network layer using VPC peering restrictions, private service endpoints, and domain-specific DNS resolution. All sync traffic traverses a dedicated control channel that logs metadata-only payloads during the initial handshake, ensuring bulk spatial transfers never bypass domain routing policies. Where a change requires enrichment that may fail, the protocol defers to the [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) pattern, and where the transformation is heavy it offloads to [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) rather than blocking the sync path.

```yaml
# Example: Domain-scoped Kafka topic partitioning by spatial grid
kafka:
  topics:
    - name: spatial.sync.vector
      partitions: 360
      replication.factor: 3
      config:
        retention.ms: 604800000
        cleanup.policy: "compact"
        min.insync.replicas: 2
```

Note: `partitioner` is a producer-side configuration, not a topic-level property. To route messages to partitions by spatial grid, implement a custom `org.apache.kafka.clients.producer.Partitioner` on the producer and configure it via the producer's `partitioner.class` property rather than in the topic definition.

## Specification & Contract Reference

Every sync message carries a metadata envelope that the control plane evaluates before the payload reaches a partition. The envelope is contract-bound: a message missing a mandatory header, or declaring a coordinate reference system outside the domain's allow-list, is rejected at ingress with `422` and never enters the broker. Spatial precision is pinned to the declared CRS — geographic payloads in EPSG:4326 are stored at 7 decimal places (~11 mm), while web-mercator EPSG:3857 and projected UTM (EPSG:32633) payloads are stored in metres to 3 decimal places.

| Envelope field | Type | Required | Constraint / semantics |
| --- | --- | --- | --- |
| `x-domain-id` | string | yes | Source domain identifier; must match a registered owner in the federated catalog |
| `x-idempotency-key` | string | yes | `domain_id:feature_id:crs_hash:version_vector`; deduplication primary key |
| `x-crs` | string | yes | EPSG code; rejected unless in the topic's allow-list (EPSG:4326 / EPSG:3857 / EPSG:32633) |
| `x-schema-version` | semver | yes | Versioned contract tag, e.g. `v1.2.0-crs:EPSG:4326-res:10m`; must satisfy backward-compatible range |
| `x-spatial-extent` | bbox | yes | `minx,miny,maxx,maxy` used for partition routing and ABAC extent checks |
| `x-geometry-precision` | int | no | Coordinate decimal places; defaults to CRS profile above |
| `x-security-level` | enum | yes | `public \| internal \| confidential \| restricted`; gates routing |
| `x-mtls-cert-issuer` | string | yes | Issuing CA; must equal `enterprise-pki` for the message to be forwarded |

<svg viewBox="-1.7 -11.7 863.08 292.9" role="img" aria-labelledby="sync-tombstone-t sync-tombstone-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sync-tombstone-t">Why a deletion has to be a record, and what happens when it expires too early</title><desc id="sync-tombstone-d">A producer deletes a feature and emits an explicit tombstone record keyed on the feature id. A consumer rebuilding from the compacted feed reads the tombstone and correctly omits the feature. A second consumer, offline for longer than the tombstone retention, rebuilds after the tombstone has been compacted away — it sees no record for that feature at all, which is indistinguishable from not yet delivered, and resurrects a feature that was deleted. Tombstone retention therefore has to exceed the longest permitted consumer lag, and that lag has to be a published property of the feed.</desc><defs><marker id="sync-tombstone-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="sync-tombstone-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="sync-tombstone-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker><marker id="sync-tombstone-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="863.08" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="194.92" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="107.46" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Producer</text><line x1="107.46" y1="44" x2="107.46" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="224.92" y="0" width="194.92" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="322.38" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Compacted feed</text><line x1="322.38" y1="44" x2="322.38" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="439.84" y="0" width="194.92" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="537.3" y="24" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Live consumer</text><line x1="537.3" y1="44" x2="537.3" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="654.76" y="0" width="194.92" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="752.22" y="24" font-size="11.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Lagging consumer</text><line x1="752.22" y1="44" x2="752.22" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="111.46" y1="62" x2="318.38" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#sync-tombstone-a-brand)"/><text x="214.92" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">tombstone: id, null</text><line x1="326.38" y1="102" x2="533.3" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#sync-tombstone-a-ok)"/><text x="429.84" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">delivered — feature omitted</text><line x1="326.38" y1="142" x2="318.38" y2="142" stroke="var(--c-amber)" stroke-width="1.7" fill="none" marker-end="url(#sync-tombstone-a-warn)"/><text x="322.38" y="134" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">retention elapses, tombstone compacted</text><line x1="326.38" y1="182" x2="748.22" y2="182" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#sync-tombstone-a-bad)"/><text x="537.3" y="174" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">rebuild sees no record at all</text><line x1="756.22" y1="222" x2="748.22" y2="222" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#sync-tombstone-a-bad)"/><text x="752.22" y="214" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">deleted feature resurrected</text><text x="752.22" y="236" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">absence ≠ deletion</text></svg>


Schema validation at the ingestion boundary is non-negotiable. Domain sync protocols enforce the versioned contracts defined by [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/), which fix the acceptable geometries, coordinate reference systems, attribute types, and topology rules before a payload is allowed onto the wire. Validation logic must include CRS normalization gates that reject non-conforming projections, topology checks that flag self-intersecting polygons and invalid ring orientations, tile-boundary alignment checks that snap MVT coordinates to grid thresholds, and backward-compatibility enforcement using semantic versioning for every contract update.

## Production Implementation

The ingestion gate runs synchronously at the domain edge before any message is keyed and published. It is the single point where **zero-trust** is asserted on data shape: nothing is trusted until its topology is proven valid and its CRS is normalized to the declared target. The gate is also the anchor for **idempotency** — the deterministic `schema_version` and reprojected geometry it emits feed directly into the idempotency key derived downstream, so a replayed payload always produces the identical key and is skipped.

```python
# Production-ready ingestion gate: CRS & Topology validation
from shapely.geometry import shape, mapping
from shapely.ops import transform as reproject
from pyproj import Transformer


def validate_spatial_payload(payload: dict, target_crs: str = "EPSG:4326") -> dict:
    geom = shape(payload["geometry"])
    if not geom.is_valid:
        raise ValueError("Invalid topology: self-intersection or ring orientation error")

    source_crs_name = (
        payload.get("crs", {}).get("properties", {}).get("name", "EPSG:4326")
    )
    if source_crs_name != target_crs:
        transformer = Transformer.from_crs(
            source_crs_name, target_crs, always_xy=True
        )
        # Reproject every coordinate, then re-emit GeoJSON geometry
        geom = reproject(transformer.transform, geom)
        payload["geometry"] = mapping(geom)
        payload["crs"] = {"type": "name", "properties": {"name": target_crs}}

    payload["schema_version"] = "v2.1.0"
    return payload
```

Cross-domain sync must guarantee exactly-once semantics to prevent duplicate feature ingestion or topology drift. Idempotency is achieved by deriving deterministic message keys from spatial fingerprints — `domain_id:feature_id:crs_hash:version_vector` — and producers maintain deduplication tables backed by distributed state stores (RocksDB or a Redis cluster) that track processed sequence IDs. When network partitions occur, the control plane applies conflict resolution using last-write-wins (LWW) with spatial bounding-box precedence, or CRDT-based merge for overlapping geometries. Retry logic uses exponential backoff with jitter, capped at domain-defined SLA thresholds; operations that exceed the synchronous timeout window are routed to asynchronous job queues with explicit status-polling endpoints. Reference patterns for exactly-once delivery are documented in the [Apache Kafka documentation](https://kafka.apache.org/documentation/#exactlyonce).

Zero-trust extends from data shape to routing identity. Synchronization authority is evaluated at the routing layer with attribute-based access control (ABAC), restricting each message to authorized spatial extents, data classifications, and tenant contexts. Open Policy Agent (OPA) sidecars intercept sync requests and evaluate Rego against the envelope metadata before forwarding to any consumer.

```rego
# OPA Policy: Restrict sync to authorized administrative boundaries
package spatial.sync

import rego.v1

default allow = false

allow if {
    input.metadata.domain == "planning_dept"
    input.geometry.extent.admin_code in data.authorized_zones
    input.metadata.security_level <= "confidential"
    input.headers["x-mtls-cert-issuer"] == "enterprise-pki"
}
```

All sync channels enforce mutual TLS (mTLS) with certificate rotation managed via HashiCorp Vault or AWS ACM Private CA. Configuring an individual live feed end-to-end — connector settings, offset management, and partition locality — is covered in [Configuring domain sync for real-time spatial feeds](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/configuring-domain-sync-for-real-time-spatial-feeds/).

## Diagnostic Runbook

Clear diagnostic steps are critical when sync pipelines degrade or topology validation fails. Instrument the control plane with distributed tracing via [OpenTelemetry](https://opentelemetry.io/) and expose domain-scoped metrics over Prometheus endpoints, then work the failure modes in dependency order:

1. **Verify sync lag.** Query `spatial_sync_lag_seconds{domain="target"}`. A value above 300 s indicates the consumer cannot keep pace — check partition assignment and consumer-group rebalances before assuming a producer fault.
2. **Check contract rejections.** Inspect `schema_validation_failures_total{reason="crs_mismatch"}` and cross-reference registry version drift; a spike usually means a producer shipped a payload outside its declared `x-schema-version` range.
3. **Trace topology errors.** Follow `trace_id` through the ingestion gateway and validate the ring-orientation and self-intersection flags emitted by the validation service against the source geometry.
4. **Audit routing decisions.** Review OPA decision logs for `allow=false` events; confirm mTLS certificate validity, the `x-mtls-cert-issuer` value, and ABAC extent alignment against `x-spatial-extent`.
5. **Inspect idempotency state.** Confirm the deduplication store is reachable and that keys are being written; an unreachable Redis or RocksDB node turns exactly-once into at-least-once and produces duplicate features.
6. **Validate broker health.** Check `min.insync.replicas` is satisfied and that the spatial `Partitioner` is mapping extents to the expected partitions; a partition hot-spot manifests as uneven lag across the grid.
7. **Replay failed messages.** Use the dead-letter queue (DLQ) consumer to reprocess payloads only after the contract alignment or CRS-normalization patch is deployed, so the replay does not re-enter the DLQ.

## SLA Targets & Performance Baselines

These baselines are the contract the control plane is held to. Each metric carries an alert threshold and a defined remediation so on-call response is mechanical rather than improvised.

| Metric | Target | Alert threshold | Remediation action |
| --- | --- | --- | --- |
| End-to-end sync lag (p95) | < 60 s | > 300 s for 5 min | Scale consumer group; inspect partition rebalance |
| Routing overhead per message (p95) | < 100 ms | > 250 ms | Enable spatial-index caching and connection pooling |
| Contract validation reject rate | < 0.5% | > 2% | Freeze producer; reconcile schema registry version |
| Idempotency duplicate rate | 0% (exactly-once) | any duplicate observed | Check dedup store health; verify key derivation |
| DLQ depth | < 100 messages | > 1000 or rising 15 min | Deploy contract/CRS patch, then replay |
| Watermark recovery after failover | < 30 s | > 120 s | Verify state-store replication and offset commit |

For high-throughput environments, prioritize low-latency paths for real-time telemetry while batching historical updates during off-peak windows, and apply spatial-index caching, connection pooling, and protocol-buffer serialization to hold routing overhead under the 100 ms target. External consumer traffic should enter through [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/), which translates REST/gRPC calls into internal sync topics while preserving spatial-context headers.

## Ordering, Compaction, and What Replay Actually Restores

A sync protocol is judged by what a consumer holds after a replay, and that depends on two properties most designs leave implicit: what ordering guarantee the feed provides, and whether the feed's history is complete or compacted.

**Ordering is per-partition, never global**, and spatial feeds make this consequential in a way that generic event streams do not. If a topic is partitioned by bounding box, updates to one region arrive in order and updates to different regions have no defined relative order — which is correct and efficient, because two regions genuinely do not interact. But a consumer that maintains a global index and assumes total ordering will apply a later update to region A before an earlier one to region B and produce an index that never existed. The contract must state the partitioning key and the ordering it implies, and consumers must build state per partition rather than globally.

**Compaction changes what replay means.** A compacted feed retains only the latest record per key, so replaying it reconstructs current state and nothing else — no history, no intermediate versions, no record that a feature was ever different. A retained feed keeps every record, so replay reconstructs any point in time at the cost of unbounded growth. Neither is wrong, but they answer different questions, and a consumer that needs point-in-time reproduction cannot get it from a compacted feed no matter how far back it seeks.

| Feed shape | Replay reconstructs | Storage | Right for |
| --- | --- | --- | --- |
| Compacted by feature id | Current state only | Bounded by feature count | Cache and index rebuilds |
| Retained, time-bounded | Any point within the window | Bounded by window × rate | Recent audit; late-joining consumers |
| Retained, unbounded | Any point in history | Grows without limit | Regulatory reproduction |
| Compacted + periodic snapshot | Current state, plus snapshot points | Bounded, with checkpoints | The usual compromise |

<svg viewBox="-11 -11.7 563.52 227.7" role="img" aria-labelledby="sync-replay-t sync-replay-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sync-replay-t">What a replay actually restores, by feed shape</title><desc id="sync-replay-d">Four feed shapes and what replaying each one reconstructs. A feed compacted by feature id restores current state only, with storage bounded by feature count, which suits cache and index rebuilds. A time-bounded retained feed restores any point inside its window. An unbounded retained feed restores any point in history at the cost of unbounded growth, which is what regulatory reproduction requires. Compaction plus periodic snapshots restores current state and the snapshot points, bounded, and is the usual compromise. A consumer needing point-in-time reproduction cannot get it from a compacted feed however far back it seeks.</desc><rect x="-11" y="-11.7" width="563.52" height="227.7" fill="var(--c-bg)"/><rect x="144.82" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="210.82" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Replay restores</text><rect x="276.82" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="342.82" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Storage</text><rect x="408.82" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="474.82" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Right for</text><text x="132.82" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Compacted by id</text><line x1="0" y1="85" x2="540.82" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="172.8" y="55" width="76.03" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="210.82" y="69.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">current only</text><text x="342.82" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">bounded by features</text><text x="474.82" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">cache &amp; index rebuild</text><text x="132.82" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Retained, windowed</text><line x1="0" y1="125" x2="540.82" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="210.82" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">any point in window</text><text x="342.82" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">window × rate</text><text x="474.82" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">recent audit</text><text x="132.82" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Retained, unbounded</text><line x1="0" y1="165" x2="540.82" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="167.4" y="135" width="86.83" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="210.82" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">any point ever</text><rect x="301.94" y="135" width="81.74" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="342.82" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">grows forever</text><text x="474.82" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">regulatory reproduction</text><text x="132.82" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Compacted + snapshots</text><line x1="0" y1="205" x2="540.82" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="210.82" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">current + checkpoints</text><text x="342.82" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">bounded</text><text x="474.82" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">the usual compromise</text></svg>


The tombstone question follows directly. A deleted feature must appear in the feed as an explicit deletion record, not as an absence — because absence is indistinguishable from "not yet delivered", and a consumer rebuilding from a compacted feed with no tombstone will resurrect every feature ever deleted. The tombstone's retention must then be at least as long as the longest permitted consumer lag, or a consumer that was offline across the retention window rebuilds with deleted features present and no way to know.

**Late and out-of-order arrivals** need a declared policy rather than an implicit one. A sensor feed that delivers an observation timestamped an hour ago, after later observations have already been applied, forces a choice: apply it anyway and let the newest write win by arrival, or reject it as late and record the rejection. The first produces state that depends on network timing; the second loses data. The workable middle is a declared lateness window inside which out-of-order records are merged by event time, and outside which they are routed to a separate correction path that a human or a backfill can act on deliberately.

A final note on consumer lag as a contract term. Because tombstone retention, compaction cadence, and the lateness window all bound how far behind a consumer may fall and still rebuild correctly, the maximum permitted lag is a published property of the feed rather than an operational detail. A consumer that exceeds it cannot resume from its last offset and must rebuild from a snapshot — which is a supported operation, but only if the feed says so in advance and the snapshot exists.

None of these properties can be discovered by a consumer at runtime, which is the reason they belong in the feed's published contract rather than in an operations document. A consumer designing its rebuild strategy needs to know, before it writes any code, whether replay reconstructs history or only current state, what ordering it may assume within and across partitions, how long tombstones persist, and how far it may fall behind before a snapshot rebuild becomes mandatory. Every one of those is a property the producer chose and can state in a line; leaving them implicit means each consumer discovers them separately, usually during an incident, and usually by finding that their assumption was the wrong one.

## Governance & Compliance Notes

Governance is enforced as code, not documentation. The Rego policy above is the audited control point: every `allow`/`deny` decision is logged with the payload hash, CRS transformations applied, the evaluating policy version, and routing latency, giving compliance reviewers an immutable trail for SLA-breach and access investigations. Audit records must retain the `x-idempotency-key` and `x-schema-version` so any propagated change can be reconstructed to its source domain and contract revision.

Jurisdictional constraints bind directly to the spatial envelope. Because `x-spatial-extent` and `admin_code` are evaluated at routing time, data-residency rules — keeping a given administrative region's features inside a regional partition — become an ABAC clause rather than an operational convention. Sync into a restricted extent is denied unless the consuming domain holds an explicit grant, and field-level redaction or geometry generalization is applied when a consumer's clearance is below the payload's `x-security-level`. Lifecycle state from [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) gates propagation as well: `Deprecated` and `Archived` products are excluded from live sync and surfaced only to consumers that subscribe to historical replay. Validate disaster recovery on a quarterly cadence by simulating control-plane partitioning, verifying state-store replication, and confirming consumers resume from exact watermark offsets without data loss.

## Related

- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — parent architecture this protocol operates within
- [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — the contracts validated before sync
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — where validated changes are routed
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — external entry point into sync topics
- [Configuring domain sync for real-time spatial feeds](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/configuring-domain-sync-for-real-time-spatial-feeds/) — end-to-end live-feed setup

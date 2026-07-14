# Data Mesh vs Traditional GIS Architecture

This page sits inside [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) and exists to answer one architectural question precisely: what structurally changes when an enterprise moves a spatial estate off a centralized geodatabase and onto a federated mesh of owned products. Traditional GIS architectures operate on centralized geodatabases, monolithic ETL pipelines, and tightly coupled spatial processing engines. This model forces enterprise tech teams to manage schema evolution, coordinate reference system (CRS) transformations, and spatial indexing through a single operational bottleneck — every consumer query competes for the same locks, the same index, and the same maintenance window. The architectural shift to a domain-driven topology requires strict decoupling of data ownership, deterministic routing, and productized delivery contracts. Drawing the boundaries that make this decoupling real is the subject of the sibling reference [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/); here we focus on the before-and-after comparison itself, treating spatial datasets as autonomous products with explicit consumer SLAs rather than internal storage artifacts.

*Figure — From a single central geodatabase to independently owned products discoverable through a federated catalog.*

<svg viewBox="0 0 820 360" role="img" aria-labelledby="arch-title arch-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:820px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="arch-title">Centralized geodatabase versus a federated geospatial data mesh</title>
  <desc id="arch-desc">On the left, consumer teams funnel through a single monolithic ETL into one central geodatabase, so every query competes for the same lock and index. A decompose arrow leads to the right, where a federated catalog fronts three independently owned domain products — flood-risk, road-network and parcel-ownership — each owning its own CRS, schema and update cadence.</desc>
  <defs>
    <marker id="arch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <g text-anchor="middle" fill="currentColor">
    <text x="180" y="26" font-size="14" font-weight="700">Traditional GIS — centralized</text>
    <text x="640" y="26" font-size="14" font-weight="700">Geospatial data mesh — federated</text>
  </g>
  <!-- left: centralized stack -->
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="180" y1="96" x2="180" y2="118" marker-end="url(#arch-arrow)"/>
    <line x1="180" y1="162" x2="180" y2="186" marker-end="url(#arch-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="95" y="54" width="170" height="42" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="180" y="80" font-size="13.5" font-weight="600">Consumer teams</text>
    <rect x="95" y="120" width="170" height="42" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="180" y="146" font-size="13.5" font-weight="700">Monolithic ETL</text>
  </g>
  <!-- central geodatabase cylinder -->
  <g fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6">
    <path d="M112 200 V262 A68 13 0 0 0 248 262 V200" />
    <ellipse cx="180" cy="200" rx="68" ry="13"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <text x="180" y="234" font-size="13" font-weight="700">Central</text>
    <text x="180" y="251" font-size="13" font-weight="700">geodatabase</text>
    <text x="180" y="300" font-size="11.5" fill="var(--c-text-soft)">every query competes for</text>
    <text x="180" y="317" font-size="11.5" fill="var(--c-text-soft)">one lock · index · window</text>
  </g>
  <!-- decompose arrow -->
  <path d="M280 224 C 372 210, 430 110, 524 92" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#arch-arrow)"/>
  <text x="402" y="150" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--c-text-soft)">decompose into products</text>
  <!-- right: federated mesh -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="550" y="50" width="180" height="44" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="640" y="71" font-size="13.5" font-weight="700">Federated catalog</text>
    <text x="640" y="87" font-size="11" fill="var(--c-text-soft)">discovery · lineage</text>
  </g>
  <!-- spine + branches -->
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M640 94 V112 H544 V278"/>
    <line x1="544" y1="162" x2="566" y2="162" marker-end="url(#arch-arrow)"/>
    <line x1="544" y1="220" x2="566" y2="220" marker-end="url(#arch-arrow)"/>
    <line x1="544" y1="278" x2="566" y2="278" marker-end="url(#arch-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="566" y="142" width="184" height="40" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="658" y="167" font-size="13" font-weight="600">Flood-risk domain</text>
    <rect x="566" y="200" width="184" height="40" rx="9" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="658" y="225" font-size="13" font-weight="600">Road-network domain</text>
    <rect x="566" y="258" width="184" height="40" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="658" y="283" font-size="13" font-weight="600">Parcel-ownership domain</text>
    <text x="658" y="320" font-size="11.5" fill="var(--c-text-soft)">each product owns its CRS · schema · cadence</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

The mesh exists to remove a specific failure mode: in a centralized geodatabase, ownership of accuracy is diffuse, so when a parcel layer drifts or a CRS is silently mis-tagged, no single team is accountable and every downstream query inherits the error. The mesh inverts this by binding each spatial product to a domain that owns its topology, projection, and update cadence end to end. Implementation therefore begins with enforcing strict architectural boundaries that prevent schema leakage and computational interference between domains. Platform engineers must configure isolated compute namespaces, deploy domain-specific storage buckets, and establish routing tables that map spatial endpoints to underlying vector and raster engines.

Executing [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) requires defining clear ingress and egress contracts, enforcing network segmentation via cloud VPC peering or service mesh sidecars, and configuring API gateways that validate bounding-box constraints before query execution. Where a request must reach a different domain, it travels through the published interface described in [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) and the [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) layer — never through a shared mutable table. This is the central design rationale: the boundary is the contract, and the contract is enforced in code at the ingress.

Two failure modes drive every boundary decision. The first is *format-aligned coupling*, where a "raster team" and a "vector team" each touch every consumer query and recreate the monolith under new names; the cure is capability-aligned domains (flood-risk, road-network, parcel-ownership) so a typical query stays inside one domain. The second is *silent CRS contamination*, where a domain reprojects on write and corrupts positional accuracy for every consumer; the cure is to pin the CRS into the contract and validate it at the gateway. Network segmentation should be automated via Infrastructure-as-Code: platform teams deploy `NetworkPolicy` resources or equivalent cloud-native security groups that restrict lateral movement, then verify that cross-domain traffic is denied by default and only permitted through authenticated service-mesh routes (mutual TLS with SPIFFE/SPIRE identities). How domains stay consistent without sharing storage is handled separately by [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/).

## Specification & Contract Reference

The comparison becomes actionable when expressed as a concrete contract surface. The table below maps each architectural concern from the traditional model to its mesh equivalent and names the field or header that carries the contract in production.

<svg viewBox="0 0 820 350" role="img" aria-labelledby="blast-title blast-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:820px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="blast-title">Shared blast radius versus per-domain blast radius</title>
  <desc id="blast-desc">On the left, four consumer teams all route to a single geodatabase and ETL core; a fault in that shared core stalls every consumer at once. On the right, each consumer is paired with one domain product inside an isolated namespace, so a fault in the flood-risk namespace is contained while the road-network and parcel namespaces stay healthy.</desc>
  <defs>
    <marker id="blast-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <g text-anchor="middle" fill="currentColor">
    <text x="205" y="26" font-size="14" font-weight="700">Centralized — shared blast radius</text>
    <text x="620" y="26" font-size="14" font-weight="700">Mesh — per-domain blast radius</text>
  </g>
  <!-- left: consumers funnel to shared core -->
  <g fill="none" stroke="currentColor" stroke-width="1.5">
    <line x1="108" y1="83" x2="236" y2="150" marker-end="url(#blast-arrow)"/>
    <line x1="108" y1="128" x2="236" y2="155" marker-end="url(#blast-arrow)"/>
    <line x1="108" y1="173" x2="236" y2="172" marker-end="url(#blast-arrow)"/>
    <line x1="108" y1="218" x2="236" y2="190" marker-end="url(#blast-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="32" y="68" width="76" height="30" rx="7" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="70" y="88" font-size="12">Team A</text>
    <rect x="32" y="113" width="76" height="30" rx="7" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="70" y="133" font-size="12">Team B</text>
    <rect x="32" y="158" width="76" height="30" rx="7" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="70" y="178" font-size="12">Team C</text>
    <rect x="32" y="203" width="76" height="30" rx="7" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="70" y="223" font-size="12">Team D</text>
  </g>
  <g text-anchor="middle">
    <rect x="240" y="120" width="160" height="74" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="2.4"/>
    <text x="320" y="150" font-size="13" font-weight="700" fill="currentColor">Geodatabase + ETL</text>
    <text x="320" y="170" font-size="11.5" fill="#c2410c" font-weight="700">fault</text>
    <text x="320" y="186" font-size="10.5" fill="var(--c-text-soft)">shared lock · index</text>
  </g>
  <text x="205" y="270" text-anchor="middle" font-size="11.5" fill="var(--c-text-soft)">one fault stalls every consumer</text>
  <!-- divider -->
  <line x1="425" y1="44" x2="425" y2="300" stroke="currentColor" stroke-width="1" stroke-dasharray="3 5" opacity="0.5"/>
  <!-- right: isolated namespaces -->
  <g font-family="var(--font-sans)">
    <!-- namespace flood-risk (faulted) -->
    <rect x="456" y="46" width="350" height="78" rx="11" fill="none" stroke="var(--c-amber)" stroke-width="1.8" stroke-dasharray="6 4"/>
    <text x="468" y="64" font-size="10.5" fill="var(--c-text-soft)">namespace · flood-risk</text>
    <rect x="468" y="72" width="92" height="38" rx="8" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="514" y="96" text-anchor="middle" font-size="12" fill="currentColor">Consumer</text>
    <line x1="562" y1="91" x2="624" y2="91" stroke="currentColor" stroke-width="1.5" fill="none" marker-end="url(#blast-arrow)"/>
    <rect x="626" y="70" width="166" height="42" rx="8" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2.4"/>
    <text x="709" y="89" text-anchor="middle" font-size="12.5" font-weight="600" fill="currentColor">Flood-risk product</text>
    <text x="709" y="104" text-anchor="middle" font-size="10.5" fill="#c2410c" font-weight="700">fault — contained</text>
    <!-- namespace road-network (healthy) -->
    <rect x="456" y="134" width="350" height="78" rx="11" fill="none" stroke="var(--c-green)" stroke-width="1.6" stroke-dasharray="6 4"/>
    <text x="468" y="152" font-size="10.5" fill="var(--c-text-soft)">namespace · road-network</text>
    <rect x="468" y="160" width="92" height="38" rx="8" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="514" y="184" text-anchor="middle" font-size="12" fill="currentColor">Consumer</text>
    <line x1="562" y1="179" x2="624" y2="179" stroke="currentColor" stroke-width="1.5" fill="none" marker-end="url(#blast-arrow)"/>
    <rect x="626" y="158" width="166" height="42" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="709" y="177" text-anchor="middle" font-size="12.5" font-weight="600" fill="currentColor">Road-network product</text>
    <text x="709" y="192" text-anchor="middle" font-size="10.5" fill="#166534" font-weight="700">healthy</text>
    <!-- namespace parcel (healthy) -->
    <rect x="456" y="222" width="350" height="78" rx="11" fill="none" stroke="var(--c-green)" stroke-width="1.6" stroke-dasharray="6 4"/>
    <text x="468" y="240" font-size="10.5" fill="var(--c-text-soft)">namespace · parcel-ownership</text>
    <rect x="468" y="248" width="92" height="38" rx="8" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.3"/>
    <text x="514" y="272" text-anchor="middle" font-size="12" fill="currentColor">Consumer</text>
    <line x1="562" y1="267" x2="624" y2="267" stroke="currentColor" stroke-width="1.5" fill="none" marker-end="url(#blast-arrow)"/>
    <rect x="626" y="246" width="166" height="42" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="709" y="265" text-anchor="middle" font-size="12.5" font-weight="600" fill="currentColor">Parcel product</text>
    <text x="709" y="280" text-anchor="middle" font-size="10.5" fill="#166534" font-weight="700">healthy</text>
  </g>
  <text x="620" y="324" text-anchor="middle" font-size="11.5" fill="var(--c-text-soft)">a fault is contained to one namespace</text>
</svg>

| Concern | Traditional GIS | Geospatial data mesh | Contract carrier |
|---|---|---|---|
| Ownership | Central DBA team | Domain product owner + steward | `x-domain-id` routing header |
| CRS handling | Implicit, set on write | Pinned per product, validated at ingress | `x-spatial-crs` (e.g. `EPSG:4326`, `EPSG:3857`, `EPSG:32633`) |
| Schema evolution | In-place `ALTER TABLE` | Immutable versioned releases | `v1.2.0-crs:EPSG:4326-res:10m` tags |
| Query scope | Unbounded full-table scans | Bounding-box limited at gateway | `bbox` body field, max ~5000 km diagonal |
| Discovery | Tribal knowledge / wiki | Federated catalog with lineage | STAC Item / OGC API records |
| Governance | Review meeting | Policy-as-code at publish + routing | OPA/Rego decision |
| Failure isolation | Shared blast radius | Per-domain blast radius | Namespace + `NetworkPolicy` |

Two specification rules are non-negotiable for compliant items. First, geometry precision and CRS must travel with every product: a domain publishing UTM ortho-imagery declares `EPSG:32633` in its manifest and reprojects only at the egress contract, never mutating the source. Second, RFC 7946 (GeoJSON) and STAC 1.0 explicitly drop the `crs` member — the coordinate reference system is always WGS 84 (`EPSG:4326`) for compliant items, so CRS metadata for non-WGS84 assets belongs in extension fields such as `proj:epsg` from the [STAC Projection Extension](https://github.com/stac-extensions/projection). These conventions align with the broader product contract defined in [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) and the acceptance gates set by [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/).

## Production Implementation

Security policy enforcement must be declarative, version-controlled, and evaluated at the edge before a request ever reaches a domain engine — the zero-trust default is *deny*. The following Open Policy Agent (OPA) Rego policy enforces spatial query limits and CRS compliance idempotently; identical input always yields an identical decision, so it can be evaluated at every hop without side effects:

```rego
package spatial.gateway.authz

import rego.v1

# Default deny — zero-trust: no request is routed unless a rule allows it
default allow := false

# Enforce bounding box limits and CRS whitelist
allow if {
    input.method == "POST"
    input.path == "/api/v1/spatial/query"
    bbox := input.body.bbox
    bbox[3] - bbox[1] <= 5000000  # Max ~5000km diagonal
    input.headers["x-spatial-crs"] in {"EPSG:4326", "EPSG:3857", "EPSG:4269"}
    not is_malicious_payload(input.body)
}

is_malicious_payload(body) if {
    count(body.geometry) > 100000
}
```

Productization then relies on [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/), where stewards define measurable delivery metrics instead of internal storage quotas. Each spatial product carries a machine-readable manifest with spatial extent, update cadence, and consumer-facing quality gates, and CI/CD rejects non-compliant products before they propagate to the mesh. The following GitLab pipeline fragment makes validation idempotent through checksum-based deduplication — re-running the same pipeline never double-publishes:

```yaml
validate-spatial-product:
  stage: validate
  variables:
    IDEMPOTENCY_KEY: "${CI_PIPELINE_ID}-${PRODUCT_MANIFEST_HASH}"
  script:
    - |
      # Validate manifest against schema and spatial scoping rules
      ajv validate -s ./schemas/spatial-product-v2.json -d ./product.yaml --strict=false
    - |
      # Idempotent state check — skip if this pipeline already completed
      STATUS=$(curl -sf "${CATALOG_API}/pipelines/${IDEMPOTENCY_KEY}/status" || echo "NOT_FOUND")
      if [ "$STATUS" = "COMPLETED" ]; then
        echo "Pipeline already executed successfully. Skipping."
        exit 0
      fi
    - |
      # Push validated manifest to catalog
      curl -sf -X POST "${CATALOG_API}/products" \
        -H "Content-Type: application/json" \
        -d @product.yaml
  artifacts:
    paths:
      - validation-report.json
```

Catalog freshness is the third cornerstone. Traditional architectures suffer metadata drift, where catalog entries lag actual spatial state; in a mesh, [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) must be event-driven and schema-enforced. Every domain publishes a standardized metadata envelope to a distributed registry immediately after a successful commit. The following STAC Item, aligned with [OGC API - Features](https://www.ogc.org/standard/ogcapi-features/) interoperability standards, is the unit a webhook consumer ingests with exactly-once semantics:

```json
{
  "type": "Feature",
  "stac_version": "1.0.0",
  "id": "urban-footprint-2024-q3",
  "geometry": {
    "type": "Polygon",
    "coordinates": [[[-122.5, 37.7], [-122.3, 37.7], [-122.3, 37.8], [-122.5, 37.8], [-122.5, 37.7]]]
  },
  "properties": {
    "datetime": "2024-09-30T00:00:00Z",
    "spatial_precision_meters": 0.5,
    "topology_validated": true,
    "pyramid_depth": 12,
    "update_cadence": "quarterly"
  },
  "assets": {
    "raster": {
      "href": "s3://domain-bucket/urban-footprint-2024-q3.tif",
      "type": "image/tiff; application=geotiff",
      "roles": ["data"]
    }
  },
  "links": []
}
```

Webhook consumers must implement exactly-once delivery using message deduplication tokens, so a redelivered metadata event never triggers a second pyramid build. This is the same contract-first discipline that governs the routing layer in [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/).

## Diagnostic Runbook

When a migrated estate misbehaves, the failure almost always sits at one of five seams — header propagation, policy evaluation, registry sync, artifact integrity, or SLA breach. Work the seams in order:

1. **Verify the CRS header propagated.** Confirm the gateway received `x-spatial-crs` and that it matches the product manifest:
   ```bash
   curl -sf -D - -o /dev/null "${GATEWAY}/api/v1/spatial/query" \
     -H "x-spatial-crs: EPSG:4326" -H "x-domain-id: urban-analytics"
   ```
   A missing or rewritten header means a sidecar stripped it — inspect the service-mesh route before suspecting the engine.

2. **Trace policy evaluation.** A request that should pass but 403s is usually a policy denial, not a network fault:
   ```bash
   kubectl logs -n platform-gateway -l app=envoy-proxy | \
     grep "policy_denied" | jq -r '.request_id, .policy_name, .violation'
   ```
   *Expected output:* `req-8f3a2b | spatial-bbox-limit | BBOX diagonal exceeds 5000km`. Remediate by narrowing the consumer query or raising a governance exemption — never by widening the policy globally.

3. **Validate CRS and geometry of the product.** Confirm the on-disk artifact actually carries the SRS its manifest claims:
   ```bash
   ogrinfo -al -so /path/to/product.gpkg | grep -E "SRS|Geometry"
   ```
   If the reported SRS is not `EPSG:4326`, re-run the deterministic transformation with explicit `-t_srs EPSG:4326` and audit the source control points.

4. **Check registry sync drift.** Compare catalog timestamps against object-storage modification times:
   ```bash
   curl -sf "${CATALOG_API}/collections/urban-analytics/items" | \
     jq '.features[] | {id, updated: .properties.updated}'
   ```
   Trigger a reconciliation job when the delta exceeds the configured SLA threshold; a persistent delta points at a dropped webhook, covered by [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/).

5. **Confirm artifact integrity.** Verify the published manifest hash matches the catalog record so a partial upload is not serving as a product:
   ```bash
   sha256sum product.tif | awk '{print $1}' | \
     xargs -I{} curl -sf "${CATALOG_API}/products/urban-footprint-2024-q3?checksum={}"
   ```
   A mismatch means the idempotency key was reused across distinct payloads — purge and re-publish.

6. **Diagnose SLA breach.** When latency alerts fire, separate cache misses from engine saturation before scaling:
   ```bash
   kubectl top pods -n urban-analytics --sort-by=cpu | head
   ```
   Saturated tile engines should shed heavy work to the pattern in [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/) rather than blocking the synchronous path.

7. **Confirm zero-downtime during migration.** If consumers report stale reads mid-cutover, verify dual-write and traffic-shadowing are both active per [Migrating from monolithic GIS to data mesh](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/migrating-from-monolithic-gis-to-data-mesh/).

## SLA Targets & Performance Baselines

A mesh is only better than the monolith if its products carry measurable, enforceable commitments. The targets below are written so each one is enforced by a specific layer — routing and cache for availability and latency, the idempotent pipeline for freshness, policy-as-code for accuracy and conformance.

| Metric | Target | Alert threshold | Remediation action |
|---|---|---|---|
| Tile read availability | ≥ 99.9% monthly | < 99.95% over 1h | Fail over to replica tile cache; scale cache nodes |
| Vector query p95 latency | ≤ 400 ms | > 600 ms over 15m | Warm spatial index; shed to async execution |
| Data freshness (lag) | ≤ 15 min | > 30 min | Re-drive idempotent pipeline; check upstream stream |
| Positional accuracy | ≤ 0.5 m at native res | regression vs baseline | Block publish via policy; quarantine artifact |
| CRS-contract conformance | 100% of publishes | any failed validation | Reject manifest at catalog ingest; alert owner |
| Catalog sync delta | ≤ 5 min | > 10 min | Replay webhook; run reconciliation job |

These baselines replace the implicit, unmeasured "best effort" of a centralized geodatabase with explicit numbers the owning team is paged against.

## Governance & Compliance Notes

Governance in a mesh is not a review meeting; it is the set of automated hooks that keep the lifecycle and SLA tables true. Managing change requires rigorous [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/): domains separate schema evolution from data refresh by mapping semantic versioning to spatial semantics — `MAJOR` for CRS or topology-rule changes, `MINOR` for attribute additions, `PATCH` for data refreshes — and publish immutable version tags such as `v1.2.0-crs:EPSG:4326-res:10m` so a consumer pinned to a version never breaks under an upstream refactor.

Cross-team governance is codified into policy-as-code repositories. Stewards, platform engineers, and consumer teams pass automated approval gates that verify backward compatibility of attribute schemas, CRS transformation accuracy against certified control points, and SLA adherence for latency, availability, and positional precision. Every publish and every routing decision leaves an audit record keyed by the `IDEMPOTENCY_KEY`, so the lineage of any served tile is reconstructable for jurisdictional or regulatory review — important where spatial data carries land-tenure or environmental-compliance weight. When decommissioning legacy systems, teams follow the phased patterns in [Migrating from monolithic GIS to data mesh](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/migrating-from-monolithic-gis-to-data-mesh/) — dual-write synchronization, traffic shadowing, and consumer contract negotiation — so the cutover is reversible and never blind.

The result is an estate where discovery is self-service, accuracy is measured rather than asserted, and adding a domain is an additive change instead of another load on an overstretched core. Platform engineers and GIS stewards treat spatial datasets as first-class software artifacts, governed by explicit contracts and continuously validated against enterprise standards.

## Related

- [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) — the parent reference that frames the four mesh principles this comparison rests on.
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) — drawing the capability-aligned bounded contexts that replace the central geodatabase.
- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) and [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) — turning the migrated layers into contracted products.
- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) and [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) — keeping products discoverable and governable after the cutover.
- [Migrating from monolithic GIS to data mesh](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/migrating-from-monolithic-gis-to-data-mesh/) — the step-by-step execution of the transition described above.

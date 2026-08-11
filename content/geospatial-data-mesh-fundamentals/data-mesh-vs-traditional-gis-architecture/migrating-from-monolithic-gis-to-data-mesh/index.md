# Migrating from monolithic GIS to data mesh

Cutting a production estate over from a centralized PostGIS/ArcSDE geodatabase to a federated set of owned spatial products is the one operation where a botched routing change silently corrupts every downstream query at once. This guide is a concrete migration runbook under [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/), itself part of [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/): it walks through standing up a deterministic routing layer that intercepts, validates, and forwards spatial queries only after strict schema and catalog parity are proven, so the monolith can be decomposed domain by domain without spatial index fragmentation or metadata desynchronization. Every domain you carve out must already have its ownership lines drawn through [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/); this page assumes those boundaries exist and focuses on the cutover mechanics that move traffic onto them safely.

<svg viewBox="0 0 760 470" role="img" aria-labelledby="cutover-title cutover-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="cutover-title">Monolith-to-mesh cutover flow through the SpatialDomainRouter</title>
  <desc id="cutover-desc">Spatial queries leave the monolithic PostGIS or ArcSDE geodatabase and enter a deterministic SpatialDomainRouter. The router applies three admission gates in sequence — CRS validation to EPSG:4326, schema validation of partition_key, geom and temporal_index, and catalog sync within a 120-second drift budget. Admitted traffic is routed to per-domain spatial products: hydrology, cadastre, and transport. If any gate trips, the circuit breaker opens and traffic falls back to the warm monolith-legacy-fallback route.</desc>
  <defs>
    <marker id="cutover-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
    <marker id="cutover-arrow-fb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="760" height="470" fill="var(--c-bg)"/>
  <!-- connectors -->
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M190 232 H255" marker-end="url(#cutover-arrow)"/>
    <path d="M495 150 L565 125" marker-end="url(#cutover-arrow)"/>
    <path d="M495 220 L565 215" marker-end="url(#cutover-arrow)"/>
    <path d="M495 290 L565 305" marker-end="url(#cutover-arrow)"/>
  </g>
  <!-- circuit-breaker fallback path -->
  <path d="M375 360 V425 H105 V292" fill="none" stroke="var(--c-danger)" stroke-width="1.8" stroke-dasharray="6 4" marker-end="url(#cutover-arrow-fb)"/>
  <g text-anchor="middle" fill="currentColor">
    <!-- monolith -->
    <rect x="20" y="190" width="170" height="100" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="105" y="218" font-size="13.5" font-weight="600" text-anchor="middle">Monolithic GIS</text>
    <text x="105" y="240" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">PostGIS / ArcSDE</text>
    <text x="105" y="260" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">GiST-indexed geom</text>
    <text x="222" y="222" font-size="11" fill="var(--c-text-soft)" text-anchor="start">spatial</text>
    <text x="222" y="237" font-size="11" fill="var(--c-text-soft)" text-anchor="start">queries</text>
    <!-- router container -->
    <rect x="255" y="60" width="240" height="300" rx="12" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.8"/>
    <text x="375" y="86" font-size="14" font-weight="700" text-anchor="middle">SpatialDomainRouter</text>
    <text x="375" y="104" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">deterministic admission gates</text>
    <!-- gate 1 -->
    <rect x="275" y="120" width="200" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="375" y="143" font-size="12.5" font-weight="600" text-anchor="middle">1 · CRS validation</text>
    <text x="375" y="161" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">→ EPSG:4326, reject mismatch</text>
    <!-- gate 2 -->
    <rect x="275" y="190" width="200" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="375" y="213" font-size="12.5" font-weight="600" text-anchor="middle">2 · Schema validation</text>
    <text x="375" y="231" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">partition_key · geom · temporal</text>
    <!-- gate 3 -->
    <rect x="275" y="260" width="200" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.6"/>
    <text x="375" y="283" font-size="12.5" font-weight="600" text-anchor="middle">3 · Catalog sync</text>
    <text x="375" y="301" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">drift &lt; 120s or block traffic</text>
    <!-- admitted label -->
    <text x="530" y="113" font-size="11" font-weight="600" fill="var(--c-green-600)" text-anchor="middle">admitted</text>
    <!-- domain products -->
    <rect x="565" y="95" width="175" height="60" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="652" y="120" font-size="12" font-weight="600" text-anchor="middle">domain-hydrology</text>
    <text x="652" y="138" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">h3_resolution_7</text>
    <rect x="565" y="185" width="175" height="60" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="652" y="210" font-size="12" font-weight="600" text-anchor="middle">domain-cadastre</text>
    <text x="652" y="228" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">owned spatial product</text>
    <rect x="565" y="275" width="175" height="60" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="652" y="300" font-size="12" font-weight="600" text-anchor="middle">domain-transport</text>
    <text x="652" y="318" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">owned spatial product</text>
    <!-- fallback label -->
    <text x="305" y="444" font-size="11.5" font-weight="600" fill="var(--c-danger)" text-anchor="middle">circuit breaker open · any gate trips → monolith-legacy-fallback</text>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Constraint |
|-------------|--------------------|
| Source system | PostGIS 3.4+ or ArcSDE geodatabase with GiST indexes on every `geom` column |
| Routing plane | Kubernetes 1.28+ with server-side apply; Envoy or equivalent L7 proxy at ingress |
| Storage CRS | Geometries canonicalized to `EPSG:4326`; web egress reprojected to `EPSG:3857` only |
| Catalog | Federated metadata catalog reachable at `catalog-api.internal/v1` with sync-status endpoint |
| CLI tools | `kubectl`, `ogrinfo`, `psql`, `curl`, `jq`, `sha256sum`, `opa` |
| Access roles | `platform-engineer` (router deploy); `GIS Data Steward` for catalog reconciliation |
| Env vars | `DB_URL`, `CATALOG_TOKEN`, `CONFIG_HASH`, `BROKER_BOOTSTRAP` |

## Step-by-Step Implementation

### 1. Map the dependency chain before any routing change

The routing layer is a state machine: traffic admission is gated by explicit architectural controls, and activating it before its dependencies are satisfied is what triggers silent spatial drift or timeout cascades. Confirm each control below resolves to a real, versioned artifact before you touch the route table. [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) assigns routing accountability to domain product owners rather than central DBAs; [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) supplies the schema validation (geometry types, CRS, attribute nullability) that runs before traffic is admitted; and [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) governs deterministic partition-key generation so spatial indexing stays uniform across boundaries.

<svg viewBox="-15 -61.38 791.21 148.07" role="img" aria-labelledby="mig-order-t mig-order-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="mig-order-t">Why the dependency chain is mapped before anything is repointed</title><desc id="mig-order-d">Five stages of a migration in order. The dependency chain is mapped first, from access telemetry rather than from documentation, because a consumer nobody knew about is the usual cause of a failed cutover. The router is deployed idempotently next, still sending everything to the monolith. Diagnostics run against staging replicas. Circuit breakers gate admission so a failing new domain cannot take traffic. Only then does the first domain cut over. The axis note records the ordering that fails: repointing connection strings before the dependency chain is known.</desc><defs><marker id="mig-order-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker></defs><rect x="-15" y="-61.38" width="791.21" height="148.07" fill="var(--c-bg)"/><line x1="0" y1="0" x2="761.21" y2="0" stroke="var(--c-text-soft)" stroke-width="2" fill="none" marker-end="url(#mig-order-a-muted)"/><circle cx="74.32" cy="0" r="7" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="0"/><line x1="74.32" y1="-8" x2="74.32" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="74.32" y="-30" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">1 · Map dependencies</text><text x="74.32" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">from telemetry, not docs</text><circle cx="222.96" cy="0" r="7" fill="var(--c-azure)" stroke="var(--c-azure)" stroke-width="0"/><line x1="222.96" y1="8" x2="222.96" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="222.96" y="40" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">2 · Deploy router</text><text x="222.96" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">idempotent, no-op at first</text><circle cx="371.61" cy="0" r="7" fill="var(--c-violet)" stroke="var(--c-violet)" stroke-width="0"/><line x1="371.61" y1="-8" x2="371.61" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="371.61" y="-30" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">3 · Staging diagnostics</text><text x="371.61" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">against replicas</text><circle cx="520.25" cy="0" r="7" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="0"/><line x1="520.25" y1="8" x2="520.25" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="520.25" y="40" font-size="11.2" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">4 · Circuit breakers</text><text x="520.25" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">gate admission</text><circle cx="668.89" cy="0" r="7" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="0"/><line x1="668.89" y1="-8" x2="668.89" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="668.89" y="-30" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">5 · Cut over one domain</text><text x="668.89" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">rollback one command away</text><text x="371.61" y="74" font-size="9.6" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">The failing order is repointing connection strings before the dependency chain is known</text></svg>


```bash
# Verify every domain product carries an immutable, versioned tag before cutover.
# Unversioned or mutable staging artifacts must never be routed to.
for domain in hydrology cadastre transport; do
  curl -s -H "Authorization: Bearer $CATALOG_TOKEN" \
    "https://catalog-api.internal/v1/spatial/products/${domain}" | \
    jq -r 'select(.schema_version | test("^v[0-9]+\\.[0-9]+\\.[0-9]+-crs:EPSG:[0-9]+-res:")) | .schema_version
           // "UNVERSIONED — block routing"'
done
```

Any product printing `UNVERSIONED` must be tagged — following the site convention `v1.2.0-crs:EPSG:4326-res:10m` — and its retention and archival triggers configured through [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) before it is eligible for traffic.

### 2. Deploy the deterministic router idempotently

The routing layer is deployed as a declarative, idempotent manifest that enforces CRS normalization, partition alignment, and SLA circuit breaking at admission. Wrap the apply in an atomic state check so a partial activation can never leave half the domains routed.

```yaml
# routing-layer-config.yaml
apiVersion: routing.mesh/v1
kind: SpatialDomainRouter
metadata:
  name: gis-domain-router
  annotations:
    idempotency-key: "sha256-placeholder-replace-at-deploy-time"
spec:
  admission_gates:
    crs_validation:
      target_crs: "EPSG:4326"
      fallback_transform: true
      reject_on_mismatch: true
    schema_validation:
      required_fields: ["partition_key", "geom", "temporal_index"]
      geometry_type: ["Polygon", "MultiPolygon", "Point"]
    catalog_sync:
      max_drift_seconds: 120
      block_traffic_on_desync: true
  circuit_breaker:
    error_threshold: 0.05
    timeout_ms: 3000
    fallback_route: "monolith-legacy-fallback"
  routing_rules:
    - match:
        header: "x-domain-scope: hydrology"
      route: "domain-hydrology-v1.4.2"
      partition_strategy: "h3_resolution_7"
```

```bash
# Compute manifest hash for the audit trail, then apply server-side (idempotent).
CONFIG_HASH=$(sha256sum routing-layer-config.yaml | awk '{print $1}')
kubectl apply -f routing-layer-config.yaml \
  --server-side --field-manager=platform-engineer
kubectl rollout status deploy/gis-domain-router --timeout=300s
echo "Routing state locked: ${CONFIG_HASH}"
```

### 3. Run pre-cutover diagnostics against staging replicas

Validate partition alignment and catalog drift on a replica before admitting any production traffic. The three checks below isolate the failures that most often surface only after cutover.

```bash
# Validate spatial partition alignment and CRS consistency.
ogrinfo -al -so /path/to/spatial_product_staging.gpkg | \
  grep -E "Geometry|SRS WKT|Feature Count"

# Identify non-WGS84 or invalid features in a PostGIS staging table.
psql "$DB_URL" -c "
SELECT partition_key, ST_SRID(geom) AS detected_srid, ST_IsValid(geom) AS valid
FROM spatial_product_staging
WHERE ST_SRID(geom) != 4326 OR NOT ST_IsValid(geom)
LIMIT 50;"

# Audit metadata catalog sync latency.
curl -s -H "Authorization: Bearer $CATALOG_TOKEN" \
  https://catalog-api.internal/v1/spatial/metadata/sync-status | jq '.drift_seconds'
```

If `drift_seconds` exceeds `120` or the PostGIS query returns rows, the router must keep blocking traffic until catalog parity is restored. Authoritative CRS transformation matrices live in the [OGC Coordinate Reference Systems Registry](https://www.opengis.net/def/crs/), and partition-aligned geometry encoding follows the [GeoParquet Specification v1.1.0](https://geoparquet.org/releases/v1.1.0/).

### 4. Gate traffic admission behind circuit breakers

Circuit breakers operate at the query execution boundary, not the network layer, so they can read spatial join latency and catalog sync status atomically. Admission requires three concurrent conditions: `drift_seconds < 120` across all domain catalogs, zero `CRS_MISMATCH` or `PARTITION_DRIFT` logs in the last 15-minute window, and a passing immutable-tag validation.

```bash
# Refuse to shift traffic while the breaker is open.
CIRCUIT_STATE=$(curl -s http://router-internal:8080/health/circuit-breaker | jq -r '.state')
if [[ "$CIRCUIT_STATE" == "OPEN" ]]; then
  echo "Circuit OPEN: routing blocked, awaiting catalog sync stabilization."
  exit 1
fi

# Atomic, reversible traffic shift onto domain routing.
kubectl patch configmap gis-routing-flags \
  --patch '{"data":{"allow_domain_routing":"true"}}'
```

### 5. Cut over per domain and keep rollback one command away

Shift one domain at a time, watch the log patterns in Section *Common Failure Modes*, and confirm the active route before proceeding. The `monolith-legacy-fallback` route stays warm throughout, so rollback is a single idempotent patch. Contract-aware dispatch during the dual-run window is handled by [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/), which reads each payload's contract fingerprint to pick the correct domain.

<svg viewBox="-11.7 -11.7 730.35 143.28" role="img" aria-labelledby="mig-cutover-t mig-cutover-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="mig-cutover-t">One domain cutting over, with the rollback available at every state</title><desc id="mig-cutover-d">A domain moves through four routing states. It begins with all traffic on the monolith. Shadow mode sends a copy of each request to the new domain and compares results without serving them. Canary serves a small percentage from the new domain while the monolith remains authoritative. Cut over serves everything from the domain with the monolith read-only behind it. Every state can return directly to monolith-only with a single idempotent router change, which is what makes each step independently safe rather than part of a coordinated leap.</desc><defs><marker id="mig-cutover-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="mig-cutover-a-info" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-azure)"/></marker><marker id="mig-cutover-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="mig-cutover-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-11.7" width="730.35" height="143.28" fill="var(--c-bg)"/><rect x="0" y="0" width="108.03" height="56" rx="26" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="54.01" y="25" font-size="12" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Monolith only</text><text x="54.01" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">100% legacy</text><rect x="193.7" y="0" width="111.02" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="249.21" y="25" font-size="12" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Shadow</text><text x="249.21" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">compare, do not serve</text><rect x="387.91" y="0" width="107.94" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="441.88" y="25" font-size="12" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Canary</text><text x="441.88" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">5% served by domain</text><rect x="602.95" y="0" width="104" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="654.95" y="25" font-size="12" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Cut over</text><text x="654.95" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">monolith read-only</text><line x1="112.03" y1="28" x2="189.7" y2="28" stroke="var(--c-teal)" stroke-width="1.8" fill="none" marker-end="url(#mig-cutover-a-brand)"/><text x="150.86" y="19" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">router mirrors</text><line x1="308.72" y1="28" x2="383.91" y2="28" stroke="var(--c-azure)" stroke-width="1.8" fill="none" marker-end="url(#mig-cutover-a-info)"/><text x="346.32" y="19" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">results agree</text><line x1="499.85" y1="28" x2="598.95" y2="28" stroke="var(--c-green)" stroke-width="1.8" fill="none" marker-end="url(#mig-cutover-a-ok)"/><text x="549.4" y="19" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">error budget intact</text><path d="M654.95 56 L654.95 106 L54.01 106 L54.01 61" fill="none" stroke="var(--c-amber)" stroke-width="1.5" marker-end="url(#mig-cutover-a-warn)" stroke-linejoin="round"/><text x="354.48" y="119" font-size="9.2" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">rollback — one idempotent router change, available from every state</text></svg>


```bash
# Idempotent rollback to the legacy monolith and a diagnostic snapshot.
kubectl patch configmap gis-routing-flags \
  --patch '{"data":{"allow_domain_routing":"false"}}'
curl -s http://router-internal:8080/routing/status | jq '.active_route'
kubectl logs deploy/gis-domain-router --tail=5000 > /tmp/router-failure-$(date +%s).log
```

Do not reactivate domain routing until catalog parity, partition alignment, and schema validation all return zero anomalies.

## Configuration Reference

| Parameter | Scope | Value / Default | Rationale |
|-----------|-------|-----------------|-----------|
| `target_crs` | crs_validation | `EPSG:4326` | Canonical storage CRS; mismatches transform or reject |
| `reject_on_mismatch` | crs_validation | `true` | Blocks silent reprojection drift at admission |
| `required_fields` | schema_validation | `partition_key, geom, temporal_index` | Minimum contract for a routable product |
| `max_drift_seconds` | catalog_sync | `120` | Catalog parity budget; exceeded → block traffic |
| `error_threshold` | circuit_breaker | `0.05` | Trip ratio over the rolling window |
| `timeout_ms` | circuit_breaker | `3000` | Per-query execution ceiling before fallback |
| `fallback_route` | circuit_breaker | `monolith-legacy-fallback` | Warm legacy path for instant rollback |
| `partition_strategy` | routing_rules | `h3_resolution_7` | Deterministic spatial partition keying |
| `schema_version` | product tag | `v1.2.0-crs:EPSG:4326-res:10m` | Immutable, CRS- and resolution-pinned identifier |

## Common Failure Modes & Fixes

Monitor these regex patterns in centralized aggregation (Splunk/ELK); each maps to a specific cutover fault.

| Failure Mode | Log Pattern (Regex) | Symptom → Root Cause → Fix |
|--------------|---------------------|-----------------------------|
| CRS mismatch | `CRS_MISMATCH.*expected=EPSG:4326.*actual=EPSG:\d{4,5}` | Joins offset → a domain ships a non-WGS84 product → reject the query, trigger the transform pipeline, re-tag the product |
| Partition drift | `PARTITION_DRIFT.*h3_cell_mismatch.*index_fragmentation` | Query latency spikes → spatial index fragmented during bulk vector-to-GeoParquet conversion → halt routing for that domain, rebuild the spatial index |
| Catalog desync | `CATALOG_SYNC_TIMEOUT.*drift_seconds>\d{3}` | Stale partition reads → catalog lag past the `120`s budget → block traffic, invoke the reconciliation job with a `GIS Data Steward` |
| Schema violation | `SCHEMA_REJECT.*geometry_type_violation.*null_geometry` | Malformed batch admitted → producer emitted a null or out-of-contract geometry → drop the batch, notify the domain steward, quarantine the producer above 5% reject rate |
| Breaker stuck open | `CIRCUIT_OPEN.*duration_ms>6\d{5}` | All domain traffic on fallback >10m → unresolved drift or partition fault → force rollback, capture heap/trace dumps, escalate to architecture review |

## FAQ

### Why route through a state machine instead of just repointing connection strings?

Repointing connection strings admits traffic the instant DNS or a config map changes, with no gate between a half-migrated product and its consumers. Modeling admission as a state machine means CRS validation, schema parity, and catalog sync must all pass before a single query lands on a domain, so a partially converted GeoParquet partition or a desynced catalog can never serve corrupt results.

### How do I migrate one domain without disturbing the others still on the monolith?

Keep the `monolith-legacy-fallback` route warm and shift domains one `x-domain-scope` header at a time. The circuit breaker evaluates each domain independently, so a hydrology cutover that trips on partition drift halts only hydrology routing — cadastre and transport keep serving from whichever side they currently target.

### What makes the rollback safe to run repeatedly?

The rollback is a single `kubectl patch` that flips `allow_domain_routing` to `false`, which is idempotent: applying it when routing is already disabled is a no-op. Because the legacy route never went cold during the dual-run window, traffic returns to the monolith without a cache warm-up or index rebuild.

### When is it safe to decommission the monolith?

Only after every domain has sustained zero `CRS_MISMATCH`, `PARTITION_DRIFT`, and `CATALOG_SYNC_TIMEOUT` events across a full business cycle and `drift_seconds` has held under `120` for all catalogs. Until then the fallback route is load-bearing, and its absence would remove your only single-command rollback.

### How long should the monolith keep serving after the first domain cuts over?

Until its last consumer has moved, measured rather than assumed — which in a large estate is usually a year or more, and that is fine. The instinct to set a decommissioning date early is understandable and almost always counterproductive: it converts the migration from a sequence of independently safe cutovers into a deadline that pressures teams to cut over before their rollback is ready. Keep the monolith live and read-only behind the router, let its query volume be the progress metric, and decommission when that volume reaches zero and stays there through a full consumer release cycle. The cost of running a read-only legacy estate for an extra quarter is small; the cost of a forced cutover that has to be rolled back is not.

## Related

- Up to the parent: [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/)
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) — drawing the ownership lines each migrated domain follows
- [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) — deterministic partition keying for uniform indexing
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — contract-aware dispatch during the dual-run cutover

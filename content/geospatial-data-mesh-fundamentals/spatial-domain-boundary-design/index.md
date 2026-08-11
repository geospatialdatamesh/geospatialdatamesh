# Spatial Domain Boundary Design

Spatial domain boundary design is the foundational discipline that decides where one owned spatial product ends and another begins — and it is the contract every other concern in [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) ultimately depends on. Establishing strict boundaries requires a deliberate departure from monolithic GIS data lakes and centralized ETL pipelines: instead of routing all raster ingestion, vector topology validation, and coordinate transformation through a single enterprise geodatabase, each domain operates as an autonomous, self-contained product unit with explicit ownership, isolated compute and storage, and standardized interoperability contracts. This page is written for the data architects, platform engineers, and GIS data stewards who draw those lines and enforce them in production. It sits beside [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/), which decides *what* belongs in a domain, while this reference decides *how* the resulting perimeter is isolated, validated, and routed. Traditional architectures create cascading latency, schema contention, and single-point governance bottlenecks; domain-driven spatial architecture inverts that model by enforcing isolation at the network, IAM, and catalog layers, so cross-domain exchange happens exclusively through published APIs, event streams, or federated query endpoints — never through direct table joins or shared scratch space.

*Figure — Domains exchange data only through published APIs or event streams, never through shared storage or direct table joins.*

<svg viewBox="0 0 860 380" role="img" aria-labelledby="dx-title dx-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:860px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="dx-title">Domains exchange data only through published APIs or event streams</title>
  <desc id="dx-desc">Two isolated spatial domains. Within each domain, private storage and compute feed a public API and event endpoint. The only sanctioned path between Domain A and Domain B runs from one domain's public API to the other's, labelled published API or event stream only. A direct connection between the two domains' private storage layers is drawn dashed and crossed out, marked as blocked: no shared storage or direct table joins.</desc>
  <defs>
    <marker id="dx-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="860" height="380" fill="var(--c-bg)"/>
  <!-- domain perimeters -->
  <g fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6" stroke-dasharray="6 4">
    <rect x="40" y="64" width="320" height="150" rx="14"/>
    <rect x="500" y="64" width="320" height="150" rx="14"/>
  </g>
  <g fill="var(--c-text-soft)" font-size="12" font-weight="700">
    <text x="56" y="86">Domain A</text>
    <text x="516" y="86">Domain B</text>
  </g>
  <!-- domain A nodes -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="64" y="114" width="120" height="58" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="124" y="139" font-size="11.5" font-weight="700" text-anchor="middle">Storage &amp;</text>
    <text x="124" y="155" font-size="11.5" font-weight="700" text-anchor="middle">compute</text>
    <rect x="216" y="114" width="120" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="276" y="139" font-size="11.5" font-weight="700" text-anchor="middle">Public API</text>
    <text x="276" y="155" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">+ events</text>
  </g>
  <!-- domain B nodes -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="516" y="114" width="120" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="576" y="139" font-size="11.5" font-weight="700" text-anchor="middle">Public API</text>
    <text x="576" y="155" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">+ events</text>
    <rect x="668" y="114" width="120" height="58" rx="9" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="728" y="139" font-size="11.5" font-weight="700" text-anchor="middle">Storage &amp;</text>
    <text x="728" y="155" font-size="11.5" font-weight="700" text-anchor="middle">compute</text>
  </g>
  <!-- intra-domain flows -->
  <g fill="none" stroke="currentColor" stroke-width="1.7">
    <line x1="184" y1="143" x2="210" y2="143" marker-end="url(#dx-arrow)"/>
    <line x1="636" y1="143" x2="662" y2="143" marker-end="url(#dx-arrow)"/>
  </g>
  <!-- sanctioned cross-domain exchange -->
  <line x1="336" y1="143" x2="510" y2="143" fill="none" stroke="var(--c-green)" stroke-width="3" marker-end="url(#dx-arrow)"/>
  <text x="423" y="126" text-anchor="middle" font-size="11" font-weight="700" fill="var(--c-green-600)">published API / event stream only</text>
  <!-- blocked direct storage path -->
  <path d="M124 172 V300 H728 V172" fill="none" stroke="var(--c-amber)" stroke-width="1.8" stroke-dasharray="6 5"/>
  <circle cx="423" cy="300" r="16" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
  <g stroke="var(--c-amber)" stroke-width="2.4" stroke-linecap="round">
    <line x1="414" y1="291" x2="432" y2="309"/>
    <line x1="432" y1="291" x2="414" y2="309"/>
  </g>
  <text x="423" y="338" text-anchor="middle" font-size="11" font-weight="700" fill="var(--c-amber-text)">blocked: no shared storage or direct table joins</text>
</svg>

## Architectural Boundaries & Design Rationale

A spatial domain boundary is a security and contract perimeter first, and an organizational convenience second. It exists because a centralized geodatabase couples every team's failure modes: one domain's CRS drift, schema mutation, or topology corruption propagates silently to every consumer that shares the same tables. By making the boundary explicit and policy-enforced, a producer can re-project, re-tile, or re-version its products without negotiating a change window with the entire enterprise. This is the operational consequence of the shift detailed in [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/): once the canonical record no longer lives in one shared store, the boundary itself becomes the unit of governance.

A correctly designed boundary prevents four concrete failure modes that recur in centralized spatial estates:

- **Silent cross-domain joins.** A consumer issues a query whose bounding box straddles two domains and unknowingly mixes products with incompatible CRS, resolution, or freshness SLAs. The boundary forces the join to happen through a contracted federated query that surfaces the mismatch instead of hiding it.
- **Schema contention.** Two teams sharing a geodatabase serialize their migrations behind one another. Isolated storage removes the contention entirely — each domain owns its own schema evolution cadence.
- **Ownership ambiguity.** An asset lands in shared storage with no enforceable `product_owner_id`, leaving lineage and incident response with no accountable party. A boundary that rejects unowned writes makes accountability structural.
- **Governance fan-out.** A single shared store concentrates every access decision into one IAM policy that nobody fully understands. Per-domain policy keeps each decision local and auditable.

The boundary is realized at three layers simultaneously, and a defect in any one of them defeats the other two. At the **network layer**, pod-to-pod and egress traffic is restricted to explicitly declared namespaces so that no workload can reach storage it was not granted. At the **IAM layer**, every principal is scoped to a single `domain_id` and write roles are enumerated rather than inherited. At the **catalog layer**, the only discoverable surface for a domain is its published product manifest — direct storage URIs are never advertised. Producers publish; they do not expose. Consumers subscribe; they do not reach in. The zero-trust posture this enforces is the same one that [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) applies to query traffic across the wider [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/).

For the formalized boundary-validation matrices and anti-pattern checklists that operationalize this rationale, see [How to define domain boundaries for geospatial data](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/how-to-define-domain-boundaries-for-geospatial-data/).

## Specification & Contract Reference

Every spatial domain publishes a boundary manifest that codifies its perimeter as a versioned, machine-readable contract. The manifest is the single source of truth that network policy, IAM scopes, and the federated catalog all bind to — none of them may invent their own view of where the boundary lies. The mandatory contract surface is as follows.

| Field | Type | Required | Constraint / Convention |
| --- | --- | --- | --- |
| `domain_id` | string | yes | Matches `^domain_[a-z0-9_]+$`; bound to IAM scope and RLS context |
| `product_owner_id` | email | yes | Accountable steward for boundary changes and incidents |
| `storage_uri_prefix` | string | yes | Single authoritative prefix, e.g. `s3://mesh-prod/cadastral/`; no wildcards |
| `spatial_extent` | object | yes | WKT/GeoJSON envelope defining the domain's geographic perimeter |
| `crs_allowlist` | array | yes | Approved EPSG codes, e.g. `[4326, 3857, 32633]`; cross-domain joins reject anything else |
| `geometry_precision_m` | number | yes | Asserted coordinate precision in metres; `> 0`; gates topology validation |
| `published_interfaces` | array | yes | API/event endpoints exposed to consumers; storage URIs are never listed here |
| `tile_matrix_set` | enum | raster only | `WebMercatorQuad` \| `WorldCRS84Quad`; aligns WMTS/XYZ schemes across domains |
| `topology_rule_set` | enum | vector only | `none` \| `planar` \| `network` \| `3d_solid` |
| `schema_version` | string | yes | `v1.2.0-crs:EPSG:4326-res:10m` site convention; monotonic per domain |
| `boundary_version` | string | yes | Bumped on any extent, CRS, or interface change; consumers pin to it |

The isolation and routing contract is carried in transport headers and policy inputs rather than the payload, so that the perimeter can be enforced before a request ever reaches storage:

| Surface | Key | Purpose |
| --- | --- | --- |
| HTTP header | `X-Domain-Id` | Selects the domain partition; matched by the routing sidecar |
| HTTP header | `X-Spatial-Extent` | WKT/GeoJSON envelope evaluated against the domain perimeter |
| Session var | `app.current_domain_id` | Activates PostgreSQL Row-Level Security for the connection |
| Policy input | `input.config.storage_uri` | Validated against the domain's `storage_uri_prefix` |
| Policy input | `input.body.crs_epsg` | Validated against the domain `crs_allowlist` |
| Idempotency key | `SHA-256(domain_id ‖ storage_uri_prefix ‖ boundary_version)` | Conflict-resolution key for boundary registration |

CRS identifiers are governed at the boundary, not deferred to consumers: only codes in the domain `crs_allowlist` may be registered, because an unapproved projection silently breaks every cross-domain spatial join downstream. EPSG codes extend beyond four digits — UTM zone codes such as EPSG:32633 are five-digit integers — so any validation range must admit five-digit values. Geometry precision is carried explicitly in `geometry_precision_m`: a vector product that asserts sub-metre topology but is stored at coarser precision will fail planar topology validation at the perimeter rather than corrupting a consumer. The interface contract aligns with [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) so that a domain's published tile schema and its boundary manifest never diverge.

## Production Implementation

Boundary enforcement must be idempotent and zero-trust by default: repeated pipeline executions converge to one canonical perimeter, and no configuration is admitted without an explicit policy decision. The following [OPA/Rego policy](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) demonstrates boundary validation for infrastructure-as-code pipelines. It denies by default and admits a configuration only when the declared storage URI falls under the domain's authoritative prefix and the requested CRS is on the domain allowlist — anything not explicitly permitted is rejected, and every denial emits structured diagnostic metadata for the audit trail.

```rego
package spatial.domain_boundary

import rego.v1

# Zero-trust: deny unless a rule explicitly admits the configuration.
default allow := false

# Authoritative per-domain storage prefixes and approved CRS sets.
domain_prefix := {
    "cadastral": "s3://mesh-prod/cadastral/",
    "hydrology": "s3://mesh-prod/hydrology/",
}

crs_allowlist := {4326, 3857, 32633}

# Admit only if storage stays inside the domain prefix AND the CRS is approved.
allow if {
    prefix := domain_prefix[input.domain_id]
    startswith(input.config.storage_uri, prefix)
    input.config.crs_epsg in crs_allowlist
}

# Diagnostic metadata for audit logs on every denied configuration.
violation contains {"msg": msg} if {
    not allow
    msg := sprintf(
        "Boundary violation: domain %q attempted %q with CRS %d",
        [input.domain_id, input.config.storage_uri, input.config.crs_epsg],
    )
}
```

<svg viewBox="-11.7 -12 666.28 224.9" role="img" aria-labelledby="sdb-admission-t sdb-admission-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sdb-admission-t">The three assertions the ingress makes before a geometry reaches domain storage</title><desc id="sdb-admission-d">An incoming geometry payload is checked against three assertions in order: its SRID equals the domain declared CRS, its extent is contained within the domain perimeter under ST_Within, and its ownership tag matches the owning team. A payload passing all three is written to the GiST-indexed domain store. Each assertion drops onto a shared rejection rail labelled crs mismatch, extent overflow and tag denied, terminating in a diagnostic rejection before the geometry reaches storage — so a boundary violation is a request-time error rather than a data-quality problem discovered later.</desc><defs><marker id="sdb-admission-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="sdb-admission-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="666.28" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="119.48" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="59.74" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">SRID assertion</text><text x="59.74" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">equals declared CRS</text><rect x="180.04" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="238.04" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Containment</text><text x="238.04" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">ST_Within(perimeter)</text><rect x="362.18" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="420.18" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Ownership tag</text><text x="420.18" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">team match</text><rect x="526.58" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="584.58" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Domain store</text><text x="584.58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">GiST-indexed write</text><line x1="123.48" y1="33" x2="176.04" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#sdb-admission-a-muted)"/><text x="149.76" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">matches</text><line x1="300.04" y1="33" x2="358.18" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#sdb-admission-a-muted)"/><text x="329.11" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">contained</text><line x1="482.18" y1="33" x2="522.58" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#sdb-admission-a-muted)"/><text x="502.38" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">owned</text><line x1="59.74" y1="66" x2="59.74" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="65.74" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">crs_mismatch</text><line x1="238.04" y1="66" x2="238.04" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="244.04" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">extent_overflow</text><line x1="420.18" y1="66" x2="420.18" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="426.18" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">tag_denied</text><line x1="59.74" y1="168" x2="486.58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#sdb-admission-a-warn)"/><rect x="492.58" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="567.58" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Rejected at ingress</text><text x="567.58" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">never reaches storage</text></svg>


Run the policy as an admission step before any merge — `opa eval -i config.json -d boundary.rego "data.spatial.domain_boundary.allow"` in CI, or the OPA HTTP API at runtime — and deploy it through a GitOps controller so that policy drift is corrected automatically on every reconcile. Because the same manifest backs the network and IAM layers, the perimeter is enforced three times independently and no single bypass can leak a product across a boundary.

The database layer carries its own copy of the perimeter through Row-Level Security bound to `domain_id`, so isolation holds even if an application bug forgets to filter:

```sql
-- Idempotent domain provisioning: re-running yields the same perimeter.
CREATE SCHEMA IF NOT EXISTS domain_cadastral;
ALTER SCHEMA domain_cadastral OWNER TO platform_admin;

ALTER TABLE domain_cadastral.spatial_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY domain_isolation_policy ON domain_cadastral.spatial_products
    USING (domain_id = current_setting('app.current_domain_id', true));
```

Network isolation is declared with a default-deny posture so workloads can reach only the namespaces their domain manifest authorizes. A Kubernetes `NetworkPolicy` that selects the domain's pods and whitelists ingress from only its own namespace makes the boundary structural rather than advisory:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: cadastral-boundary
  namespace: domain-cadastral
spec:
  podSelector: {}            # all pods in the domain namespace
  policyTypes: ["Ingress", "Egress"]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              domain-id: domain-cadastral   # only same-domain traffic
  egress:
    - to:
        - namespaceSelector:
            matchLabels:
              role: api-gateway             # outbound only via published gateways
```

## Diagnostic Runbook

Platform engineers must maintain deterministic diagnostic pathways for boundary failures. The following steps isolate the most common failure modes in production, from header propagation through policy evaluation to registry sync.

1. **Routing proxy rejection (HTTP 403/404).** Verify the `X-Domain-Id` header matches the provisioned namespace and check the sidecar access logs for `RBAC_DENIED` events. Confirm the requested extent actually intersects the domain perimeter before assuming a misconfiguration:
   ```sql
   SELECT ST_Intersects(
     ST_MakeEnvelope(xmin, ymin, xmax, ymax, 4326),
     domain_boundary
   ) FROM domain_registry WHERE domain_id = 'domain_cadastral';
   ```
   *Remediation:* correct the header or adjust the boundary WKT, then reload the sidecar via its admin API.

2. **Policy evaluation denial (OPA `allow = false`).** Replay the exact input with `opa eval -i config.json -d boundary.rego "data.spatial.domain_boundary.allow"`. A `false` result with a matching `domain_id` almost always means the `storage_uri` escaped the domain prefix or the CRS is off-allowlist. *Remediation:* correct the storage URI in the pipeline config; never widen `crs_allowlist` to force a pass.

3. **Cross-domain storage escape.** When a pipeline references an object outside its prefix, inspect the `violation` messages emitted by the Rego policy — they name the offending URI directly. *Remediation:* repoint the pipeline at the domain's authoritative prefix and re-run; the idempotent reconciliation converges without side effects.

4. **RLS permission denial (PostgreSQL error 42501).** Confirm `app.current_domain_id` is set at connection initialization and verify the policy attachment:
   ```sql
   SELECT policyname, cmd, qual FROM pg_policies
   WHERE tablename = 'spatial_products';
   ```
   *Remediation:* ensure the connection-pool middleware injects tenant context before executing queries.

5. **Boundary manifest / catalog drift.** When consumers report a missing or stale product, compare the catalog's `boundary_version` against the Git-backed manifest commit hash. *Remediation:* trigger the webhook reconciliation loop and confirm the resolved version matches, following the same cadence as [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/).

6. **Cross-domain query latency spike.** Trace network flows through service-mesh telemetry and verify egress rules. A spike usually means traffic is bypassing the published gateway via direct VPC peering. *Remediation:* audit egress rules, restrict to published API gateways, and disable any direct peering.

7. **Idempotency key collision on boundary registration.** Look up the existing `idempotency_key` and compare `boundary_version` timestamps to detect stale retries. *Remediation:* if the manifest matches, return the existing record; if it differs, reject with `409 Conflict` and require an explicit `boundary_version` bump.

## SLA Targets & Performance Baselines

Boundary guarantees are first-class product SLAs, not best-effort metrics. The following baselines apply per domain and feed the alerting rules that govern remediation.

| Metric | Target | Alert Threshold | Remediation Action |
| --- | --- | --- | --- |
| Boundary policy evaluation (p95) | < 25 ms | > 75 ms for 10 min | Cache the compiled Rego bundle; co-locate the OPA sidecar |
| Cross-domain leak attempts | 0 successful | any `RBAC_DENIED` bypass | Page on-call; audit boundary policy and network rules |
| Manifest vs catalog drift | 0 version mismatch | > 0 for 1 reconcile cycle | Trigger webhook sync; pin consumers to `boundary_version` |
| Federated query latency (p95) | < 300 ms | > 600 ms for 5 min | Restrict to published gateways; split oversized extents |
| Boundary registration latency (p95) | < 400 ms | > 800 ms for 5 min | Scale admission workers; inspect policy hot path |
| Idempotency convergence | 100% | any forked `domain_id` perimeter | Enforce `boundary_version` bump; dedupe manifests |
| CRS validation failures | 0 off-allowlist writes | any successful off-allowlist write | Block at admission; re-assert `crs_allowlist` |

## Boundaries That Cut Through a Geometry

Most boundary discussion assumes features sit cleanly inside one domain. The interesting cases are the ones that do not: a river forming an administrative border, a pipeline crossing three jurisdictions, a building footprint straddling two municipal domains. How a design handles these decides whether the boundary holds under real data.

There are three workable patterns and one that always fails. The failing one is **duplication** — each domain stores its own copy of the shared feature — because the copies diverge within one update cycle and there is no mechanism to detect it. The three that work are: **single custodian**, where one domain owns the whole feature and the others consume it through a contract; **clipped ownership**, where the feature is split at the boundary and each domain owns its portion with a shared identifier linking them; and **a dedicated shared domain**, where cross-cutting reference geometry becomes its own product with its own owner.

| Pattern | Best when | Cost | Failure mode |
| --- | --- | --- | --- |
| Single custodian | One domain has clear authority | Consumers depend on another domain's cadence | Custodian's priorities do not match consumers' |
| Clipped ownership | Attributes genuinely differ by side | Reassembly needs a join; edges must match exactly | Slivers and gaps at the seam |
| Shared reference domain | Many domains need the same geometry | A domain that produces no capability of its own | Becomes a dumping ground for anything shared |
| Duplication | Never | Appears free | Silent divergence; no one detects it |

<svg viewBox="-11 -11.7 613.02 227.7" role="img" aria-labelledby="sdb-straddle-t sdb-straddle-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sdb-straddle-t">Four ways to own a geometry that crosses a domain boundary, and how three of them fail</title><desc id="sdb-straddle-d">Four ownership patterns for cross-boundary features compared on when each fits, what it costs, and how it fails. Single custodian fits where one domain has clear authority but ties consumers to another domain cadence. Clipped ownership fits where attributes genuinely differ by side, at the cost of a join on reassembly and edges that must match exactly. A shared reference domain fits where many domains need the same geometry, at the cost of a domain producing no capability of its own. Duplication fits nowhere: it appears free and diverges within an update cycle with nothing to detect it.</desc><rect x="-11" y="-11.7" width="613.02" height="227.7" fill="var(--c-bg)"/><rect x="150" y="0" width="146.77" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="223.38" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Fits when</text><rect x="296.77" y="0" width="146.77" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="370.16" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Costs</text><rect x="443.54" y="0" width="146.77" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="516.93" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Fails by</text><text x="138" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Single custodian</text><line x1="0" y1="85" x2="590.32" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="223.38" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one domain has authority</text><text x="370.16" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">another domain's cadence</text><text x="516.93" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">priorities diverge</text><text x="138" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Clipped ownership</text><line x1="0" y1="125" x2="590.32" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="223.38" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">attributes differ by side</text><text x="370.16" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">join on reassembly</text><text x="516.93" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">slivers at the seam</text><text x="138" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Shared reference domain</text><line x1="0" y1="165" x2="590.32" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="223.38" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">many domains need it</text><text x="370.16" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a domain with no capability</text><text x="516.93" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">becomes a dumping ground</text><text x="138" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Duplication</text><line x1="0" y1="205" x2="590.32" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="200.69" y="175" width="45.39" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="223.38" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">never</text><text x="370.16" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">appears free</text><rect x="465.72" y="175" width="102.42" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="516.93" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">silent divergence</text></svg>


Clipped ownership carries the subtlest requirement: the clip must be computed once, from one authoritative boundary, at a pinned precision, and both sides must use that same result. Two domains independently clipping against their own copy of the boundary will produce edges that differ in the last decimal place, which yields slivers and gaps on reassembly — the kind of defect that passes every validity check and shows up as a rendering artefact or a failed spatial join months later. Compute the clip in the shared reference domain, publish both halves, and let each owning domain consume its own.

## Governance & Compliance Notes

Governance in a federated spatial estate is distributed but coordinated: domain product owners define interface contracts, GIS data stewards enforce quality and metadata standards, and platform engineers maintain the underlying isolation primitives. The boundary manifest is the policy-as-code hook that ties these roles together — it is version-controlled in a Git-backed registry, validated against an [OGC API Records](https://www.ogc.org/standards/ogcapi-records) compliant profile, and reconciled to the enterprise catalog through a webhook-driven loop so that the declared perimeter and the enforced perimeter never diverge. Every boundary mutation must emit an append-only audit event capturing the actor (`product_owner_id` or service principal), the `domain_id`, the resolved `idempotency_key`, the prior and new `boundary_version`, and the policy decision — this is what lets compliance reconstruct exactly who changed which perimeter, when, and under which contract.

Jurisdictional and classification constraints attach at the boundary rather than downstream: products tagged with residency or `restricted` labels must be denied admission into any domain whose perimeter does not satisfy the corresponding constraint, and the [OPA/Rego policy](https://www.openpolicyagent.org/docs/latest/) is the single enforcement point for those labels. When a domain bumps its boundary version, the change propagates through a versioned event stream; consumers subscribed to that stream adapt to the new perimeter automatically instead of breaking on an unannounced migration. Treating spatial boundaries as immutable, policy-enforced, version-controlled constructs is what eliminates the fragility of shared geodatabases while preserving the interoperability large-scale geospatial analytics depends on. Versioning, deprecation windows, and retirement of superseded boundaries are governed under [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/), which keeps a retired perimeter queryable long enough for consumers to migrate safely.

## Related

- [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) — parent reference and architectural overview
- [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) — deciding what belongs inside a domain before drawing its perimeter
- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) — the ownership and SLA model the boundary enforces
- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — how the catalog registers what each boundary publishes
- [How to define domain boundaries for geospatial data](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/how-to-define-domain-boundaries-for-geospatial-data/) — boundary-validation matrices and anti-pattern checklists

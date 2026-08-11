# Scoping Rules for Spatial Products

Scoping rules are the executable contract that decides what a spatial product is allowed to contain, publish, and expose before it ever reaches a consumer — the admission gate that keeps a federated geospatial estate from drifting back into a monolith.

Enterprise spatial platforms require deterministic scoping mechanisms to prevent architectural bleed, enforce domain autonomy, and guarantee predictable product delivery. When an organisation moves off a monolithic geodatabase toward domain-aligned ownership, scoping rules establish the immutable boundary between what a domain team controls and what the shared platform guarantees. This guide sits inside the [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) reference and assumes you have already separated your estate into autonomous domains as described in [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/). Where boundary design answers *who owns this geometry*, scoping rules answer *under exactly what coordinate reference system, extent, resolution, and access contract may this product be published* — the difference between a soft organisational convention and a gate that rejects a non-conforming manifest at publication time. The most granular field-by-field reference for those gates lives in [Defining scoping rules for enterprise spatial products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/defining-scoping-rules-for-enterprise-spatial-products/).

*Figure — Scoping rules as policy-as-code: a manifest must clear CRS, extent, and resolution gates before it can publish to the mesh.*

<svg viewBox="0 0 820 540" role="img" aria-labelledby="gate-title gate-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:820px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="gate-title">Scoping rules as a sequential admission gate for a spatial product manifest</title>
  <desc id="gate-desc">A product manifest enters at the top and passes through three sequential gates: CRS in the domain allowlist, bounding box within the domain extent, and resolution within the limit. Passing every gate publishes the product to the mesh; failing any single gate routes the manifest to a single shared reject-publication outcome on the right.</desc>
  <defs>
    <marker id="gate-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="820" height="540" fill="var(--c-bg)"/>
  <!-- manifest -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="160" y="22" width="160" height="46" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="240" y="44" font-size="13.5" font-weight="700" text-anchor="middle">Product manifest</text>
    <text x="240" y="60" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">crs · extent · resolution</text>
  </g>
  <!-- yes spine arrows -->
  <g fill="none" stroke="currentColor" stroke-width="1.7">
    <line x1="240" y1="68" x2="240" y2="102" marker-end="url(#gate-arrow)"/>
    <line x1="240" y1="202" x2="240" y2="222" marker-end="url(#gate-arrow)"/>
    <line x1="240" y1="322" x2="240" y2="342" marker-end="url(#gate-arrow)"/>
    <line x1="240" y1="442" x2="240" y2="462" marker-end="url(#gate-arrow)"/>
  </g>
  <!-- pass labels -->
  <g text-anchor="end" fill="var(--c-text-soft)" font-size="11" font-weight="600">
    <text x="232" y="217" text-anchor="end">pass</text>
    <text x="232" y="337" text-anchor="end">pass</text>
    <text x="232" y="457" text-anchor="end">pass</text>
  </g>
  <!-- gate diamonds -->
  <g fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2">
    <polygon points="240,104 353,152 240,200 127,152"/>
    <polygon points="240,224 353,272 240,320 127,272"/>
    <polygon points="240,344 353,392 240,440 127,392"/>
  </g>
  <g text-anchor="middle" fill="currentColor" font-size="12.5" font-weight="600">
    <text x="240" y="148" text-anchor="middle">CRS in</text>
    <text x="240" y="164" text-anchor="middle">allowlist?</text>
    <text x="240" y="268" text-anchor="middle">Bbox within</text>
    <text x="240" y="284" text-anchor="middle">domain extent?</text>
    <text x="240" y="388" text-anchor="middle">Resolution</text>
    <text x="240" y="404" text-anchor="middle">within limit?</text>
  </g>
  <!-- publish outcome -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="150" y="464" width="180" height="50" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2.2"/>
    <text x="240" y="487" font-size="13.5" font-weight="700" text-anchor="middle">Publish to mesh</text>
    <text x="240" y="504" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">indexed · routable</text>
  </g>
  <!-- fail arrows to shared reject -->
  <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4">
    <path d="M353 152 C 470 152, 520 220, 560 256" marker-end="url(#gate-arrow)"/>
    <path d="M353 272 H 558" marker-end="url(#gate-arrow)"/>
    <path d="M353 392 C 470 392, 520 324, 560 288" marker-end="url(#gate-arrow)"/>
  </g>
  <g text-anchor="middle" fill="var(--c-amber-text)" font-size="11" font-weight="700">
    <text x="455" y="186" text-anchor="middle">fail</text>
    <text x="455" y="263" text-anchor="middle">fail</text>
    <text x="455" y="376" text-anchor="middle">fail</text>
  </g>
  <!-- reject outcome -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="560" y="244" width="180" height="56" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="2.2"/>
    <text x="650" y="269" font-size="13.5" font-weight="700" text-anchor="middle">Reject publication</text>
    <text x="650" y="287" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">hard fail · audited</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

Scoping rules exist because spatial coupling is silent. Two domains can share an EPSG code, a tile matrix set, or a column name and appear interoperable while quietly accumulating dependencies that fail only under reprojection, rescaling, or topology repair. A monolithic geodatabase masks this by forcing one CRS and one schema registry on everyone; a federated mesh removes that crutch, so the platform must replace implicit agreement with an explicit, machine-checked contract. A scoping rule is that contract expressed as policy-as-code: a manifest declares its coordinate reference system, spatial extent, resolution, geometry type, and service-level targets, and the platform admits the product only if every declared field clears a gate.

The failure modes this pattern prevents are concrete. **Extent bleed** occurs when a domain publishes geometry outside its assigned bounding box — a hydrology domain emitting features in a neighbouring catchment — which corrupts federated query results and lineage. **Resolution leakage** occurs when a sub-metre raster is published into a contract that consumers expect to be coarse, breaking both bandwidth budgets and, frequently, data-classification rules. **CRS drift** occurs when a product silently changes projection between versions, so downstream joins that assumed `EPSG:4326` now misalign by hundreds of metres. **Schema coupling** occurs when a consumer reaches past the published API into a domain's internal geometry types. Scoping rules close each of these by making the conforming path the only path to publication.

<svg viewBox="-11.7 -11.7 561.55 291.4" role="img" aria-labelledby="sr-gates-t sr-gates-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sr-gates-t">The four gates a manifest passes, and the one that needs the whole registry</title><desc id="sr-gates-d">Four validation layers stacked in evaluation order from the bottom up. Structural schema validation checks the manifest is well formed. Containment policy, expressed in Rego, checks the declared extent sits inside the domain perimeter. Jurisdictional policy checks residency and resolution limits. Registry overlap, at the top, is the only gate that cannot be evaluated from the manifest alone — it needs every other registered product — and it is the one most often missing, which is why non-deterministic routing between two claimants is a recurring failure.</desc><rect x="-11.7" y="-11.7" width="561.55" height="291.4" fill="var(--c-bg)"/><rect x="0" y="0" width="400" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-danger)" font-weight="700">Registry overlap</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">against every other product</text><line x1="408" y1="29" x2="426" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="32.5" font-size="9.6" fill="var(--c-text-soft)">needs the whole registry</text><rect x="0" y="70" width="400" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">Jurisdictional policy</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">residency, resolution limits</text><line x1="408" y1="99" x2="426" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="102.5" font-size="9.6" fill="var(--c-text-soft)">manifest + policy data</text><rect x="0" y="140" width="400" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">Containment policy</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">extent inside the perimeter</text><line x1="408" y1="169" x2="426" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="172.5" font-size="9.6" fill="var(--c-text-soft)">manifest + domain</text><rect x="0" y="210" width="400" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="16" y="236" font-size="12.8" fill="var(--c-text-soft)" font-weight="700">Structural schema</text><text x="16" y="253" font-size="9.2" fill="var(--c-text-soft)">JSON Schema, strict</text><line x1="408" y1="239" x2="426" y2="239" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="242.5" font-size="9.6" fill="var(--c-text-soft)">manifest alone</text></svg>


Because scoping is enforced at admission rather than at read time, it composes cleanly with the rest of the mesh. The routing layer described in the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) trusts that any product reaching it has already cleared its CRS and extent gates, so [cross-domain routing strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) can dispatch on declared metadata without re-validating geometry. The productization discipline from [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) supplies the SLA fields a scoping rule binds, and [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) supplies the index those declarations are written into. Scoping is the gate; those capabilities are the systems on either side of it.

## Specification & Contract Reference

A spatial product manifest is the unit a scoping rule evaluates. Every field below is mandatory; a missing or out-of-range field is a hard rejection, never a warning. CRS identifiers use EPSG codes, extents are expressed in the product's declared CRS, and resolution is metres-per-pixel for raster or coordinate precision (decimal places) for vector.

| Manifest field | Type | Constraint / gate | Example |
|----------------|------|-------------------|---------|
| `domain` | string | Must match an owned domain in the boundary registry | `hydrology` |
| `crs` | string | Must be in the domain CRS allowlist | `EPSG:4326` |
| `extent_bbox` | float[4] | Must be fully contained in the domain's assigned extent | `[5.8, 47.2, 10.5, 55.1]` |
| `geometry_type` | enum | One of `point\|line\|polygon\|raster`; immutable across minor versions | `polygon` |
| `resolution` | float | `<=` domain max for raster; `>=` declared precision for vector | `10.0` (m/px) |
| `version` | string | `v<semver>-crs:<epsg>-res:<n>m`; CRS or resolution change forces a major bump | `v1.2.0-crs:EPSG:4326-res:10m` |
| `max_query_latency_ms` | int | Bound to the published SLA; enforced at the gateway | `200` |
| `refresh_frequency_hours` | int | Freshness contract surfaced in the catalog | `24` |
| `classification` | enum | `open\|internal\|restricted`; gates resolution and consumer role | `internal` |

The versioning convention is load-bearing. A string like `v1.2.0-crs:EPSG:4326-res:10m` encodes the two attributes that most often break consumers — projection and resolution — directly in the identifier, so a change from `EPSG:4326` to `EPSG:3857` or from `10m` to `1m` is forced to a new major version rather than smuggled into a patch. The geometry contract carried in `geometry_type` and the per-tile schema are owned upstream of routing by [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/); a scoping rule references that contract rather than redefining it, which keeps a single source of truth for what fields a tile may carry.

## Production Implementation

Scoping is enforced at three layers — routing admission, catalog registration, and access evaluation — and each layer must be **idempotent** (re-applying the same manifest yields the same state, never a duplicate) and **zero-trust** (no request is admitted on network position alone).

The routing layer rejects any request whose declared domain and CRS headers do not match an authorised destination. This is the same gateway discipline covered in [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/), applied here as a scoping gate. Note the explicit deny route — anything not matching the domain header returns HTTP 400 rather than falling through to a default backend.

```yaml
# istio-virtualservice-scoping.yaml — applied via GitOps for idempotent reconciliation
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: spatial-domain-router
  namespace: platform-gateway
spec:
  hosts:
  - api.spatial-platform.internal
  http:
  - match:
    - headers:
        x-spatial-domain:
          exact: "hydrology"
        x-crs-code:
          exact: "EPSG:4326"
    route:
    - destination:
        host: hydrology-processor.hydrology.svc.cluster.local
        port:
          number: 8080
    headers:
      request:
        remove: ["x-geometry-type"]   # strip internal type to prevent implicit schema coupling
  - match:
    - uri:
        prefix: "/"
    fault:
      abort:
        httpStatus: 400               # zero-trust default-deny: unmatched scope is rejected at the edge
        percentage:
          value: 100
    route:
    - destination:
        host: hydrology-processor.hydrology.svc.cluster.local
        port:
          number: 8080
```

Catalog registration promotes a raw asset to a published product only after the manifest clears schema and extent validation. Driving it through ArgoCD makes the operation idempotent: re-syncing the same revision reconciles to the same catalog entry instead of creating a duplicate during a pipeline retry or network partition.

```yaml
# argocd-catalog-sync.yaml — declarative, idempotent product registration
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: catalog-sync-hydrology
spec:
  project: data-mesh
  source:
    repoURL: https://git.platform.internal/spatial-catalogs.git
    targetRevision: main
    path: hydrology/v1.2.0-crs-EPSG-4326-res-10m
    plugin:
      name: spatial-catalog-validator
      env:
      - name: VALIDATE_SCHEMA
        value: "iso-19115-3"          # metadata schema compliance
      - name: ENFORCE_EXTENT
        value: "true"                 # reject geometry outside domain bbox
      - name: ENFORCE_IDEMPOTENCY
        value: "true"
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
    - CreateNamespace=true
    - RespectIgnoreDifferences=true
  destination:
    server: https://kubernetes.default.svc
    namespace: spatial-catalog
```

Access evaluation enforces the resolution and classification gates at request time. The following OPA/Rego policy denies by default, admits only when the consumer's role matches the product's domain role, confirms the requested bounding box stays inside the product extent, and blocks sub-metre raster access without an explicit approval grant.

```rego
# scoping.rego — default-deny spatial extent and resolution policy
package spatial.access

import rego.v1

default allow = false

allow if {
    # consumer role must match the product's domain clearance
    input.user.roles[_] == input.resource.domain_role
    # requested bbox must stay inside the published product extent
    input.request.bbox.latitude_max <= input.resource.max_lat
    input.request.bbox.latitude_min >= input.resource.min_lat
    # high-resolution rasters require an explicit grant
    resolution_authorized
}

# sub-metre rasters need an explicit approval; coarser data is allowed
resolution_authorized if {
    input.resource.resolution_meters >= 1.0
}

resolution_authorized if {
    input.user.approvals[_] == "high-res-spatial"
}
```

Compile and distribute the policy from a central registry, and evaluate it in the service-mesh sidecar so every product endpoint enforces the same gate. Align denial responses with the [OGC API - Features specification](https://docs.ogc.org/is/17-069r4/17-069r4.html) so consumers receive a standard, machine-readable error rather than an opaque 403.

## Diagnostic Runbook

When a product fails to publish or a consumer is unexpectedly denied, work the gates in admission order — header propagation first, then registry sync, then policy, then artifact and SLA.

1. **Confirm header propagation.** A `404` on a spatial endpoint almost always means the `x-spatial-domain` or `x-crs-code` header never reached the gateway. Inspect the route table with `kubectl get vs -n platform-gateway -o yaml` and replay the request with the headers set explicitly via `curl -H "x-spatial-domain: hydrology" -H "x-crs-code: EPSG:4326"`. A 400 here confirms the default-deny route fired because the headers did not match.
2. **Verify catalog sync state.** A registration that never appears means the validator rejected the manifest or the sync stalled. Run `argocd app get catalog-sync-hydrology` and read the `spatial-catalog-validator` pod logs; a schema or extent failure halts promotion by design.
3. **Re-run the extent gate locally.** Reproduce an extent rejection before touching the policy: `ogrinfo -so -al product.gpkg` reports the layer envelope, which you compare against `extent_bbox` in the manifest. Geometry outside the declared box is the root cause, not the gateway.
4. **Evaluate the access policy offline.** For a `403`, capture the OPA input and run `opa eval -i input.json -d scoping.rego 'data.spatial.access.allow'`. A `false` result with a matching role usually means the requested bbox exceeded `max_lat`/`min_lat` or the consumer lacked the `high-res-spatial` approval.
5. **Check version and CRS alignment.** If consumers report misaligned joins, compare the `version` strings: a silent CRS or resolution change should have forced a major bump. Mismatched `crs:` segments between producer and consumer versions are the signal.
6. **Validate artifact integrity.** Before blaming scope, confirm the published artifact matches what was registered — verify the signature with `cosign verify` and the manifest checksum, so a corrupted upload is not misread as a policy denial.
7. **Trace an SLA breach to a layer.** If `max_query_latency_ms` is exceeded, trace the request across compute nodes and inspect spatial index health (`pg_stat_user_tables` for fragmentation) before scaling — an unmaintained index, not insufficient capacity, is the common cause.

## SLA Targets & Performance Baselines

Scoping rules bind these targets to the manifest so the gateway and observability stack enforce them rather than treating them as documentation. Tie alert thresholds to product SLAs, not to generic infrastructure metrics.

| Metric | Target | Alert threshold | Remediation action |
|--------|--------|-----------------|--------------------|
| Manifest admission latency | < 2 s | > 5 s for 3 consecutive syncs | Inspect validator pod; check schema registry connectivity |
| Query latency (p95) | `<= max_query_latency_ms` (e.g. 200 ms) | p95 > target for 5 min | `VACUUM ANALYZE` vector store; scale read replicas |
| Extent-violation rejections | 0 admitted | any admitted out-of-extent product | Audit producer pipeline; tighten `ENFORCE_EXTENT` |
| Policy denial rate | < 1% of authorised consumers | > 5% sustained 10 min | Reconcile consumer RBAC against `domain_role` |
| Catalog sync drift | 0 (GitOps reconciled) | OutOfSync > 15 min | Re-sync ArgoCD app; validate manifest checksum |
| Product freshness | `<= refresh_frequency_hours` | overdue by 25% | Trigger refresh job; alert domain steward |

## When Scope Must Change: Widening, Splitting and Retiring

Scoping rules are written as though a product's boundary is permanent. In practice it moves: coverage expands into a new region, a product outgrows its ownership, a jurisdiction changes what may be published. The rules are only useful if they describe how scope changes as clearly as how it is enforced.

**Widening** is the common case and the one with a trap in it. Extending a product's declared extent looks additive — no existing consumer loses anything — so it is tempting to treat as a `MINOR` change. That is right for the schema and wrong for the routing plane. Because the extent is what resolves ownership, widening one product's extent can move requests that another domain was serving, so the change is only safe once it has been checked against every neighbouring extent for overlap. A widening that silently creates an overlap produces non-deterministic routing: two domains both claim the region, and which one answers depends on evaluation order. The rule is that widening requires an overlap check across the registry, and an overlap is a rejection, not a warning.

**Splitting** happens when one product has accumulated two consumer classes with divergent cadences or precision needs — typically a survey-grade cadastral layer that has grown an operational derivative. The mechanically safe sequence is to publish the two new products alongside the original, run all three in parallel for at least one full consumer cycle, migrate consumers by name rather than by announcement, and only then deprecate the original. The tempting shortcut — repointing the original identifier at one of the halves — breaks every consumer whose queries fell in the other half, and does so silently, since their requests keep succeeding and simply return less.

**Narrowing and retiring** are the changes that must never be silent. Removing area from a declared extent, dropping a resolution, or retiring a product converts working consumer queries into empty results or `404`s. These are always `MAJOR`, always require a deprecation window proportional to the consumer's own release cadence, and always require that the removed region be explicitly discoverable as *withdrawn* rather than simply absent — otherwise a consumer cannot distinguish "this coverage was retired" from "this was never covered", and will spend the outage looking for a bug on their side.

<svg viewBox="-19.16 -11.7 824.88 143.28" role="img" aria-labelledby="sr-scope-change-t sr-scope-change-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="sr-scope-change-t">The four scope changes, and which of them can be made without a consumer migration</title><desc id="sr-scope-change-d">A published product can undergo four scope changes. Widening its extent and increasing its resolution are additive and reach consumers without migration, provided a registry-wide overlap check passes first. Splitting the product and narrowing or retiring its extent both require named consumer migration and a deprecation window. The return path shows the failure that follows a skipped overlap check: two domains claiming one region, which makes routing depend on evaluation order rather than on ownership.</desc><defs><marker id="sr-scope-change-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="sr-scope-change-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker><marker id="sr-scope-change-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-19.16" y="-11.7" width="824.88" height="143.28" fill="var(--c-bg)"/><rect x="0" y="0" width="124.82" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="62.41" y="25" font-size="12" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Published scope</text><text x="62.41" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">current manifest</text><rect x="185.38" y="0" width="122.2" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="246.48" y="25" font-size="12" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Widened</text><text x="246.48" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">MINOR, overlap-checked</text><rect x="451.64" y="0" width="104.6" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="503.94" y="25" font-size="12" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Split</text><text x="503.94" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">MAJOR, parallel run</text><rect x="659.85" y="0" width="134.17" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="726.94" y="25" font-size="12" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Retired</text><text x="726.94" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">MAJOR, window + migration</text><line x1="128.82" y1="28" x2="181.38" y2="28" stroke="var(--c-green)" stroke-width="1.8" fill="none" marker-end="url(#sr-scope-change-a-ok)"/><text x="155.1" y="19" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">additive</text><line x1="311.58" y1="28" x2="447.64" y2="28" stroke="var(--c-amber)" stroke-width="1.8" fill="none" marker-end="url(#sr-scope-change-a-warn)"/><text x="379.61" y="19" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">consumer classes diverge</text><line x1="560.24" y1="28" x2="655.85" y2="28" stroke="var(--c-danger)" stroke-width="1.8" fill="none" marker-end="url(#sr-scope-change-a-bad)"/><text x="608.05" y="19" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">last caller moved</text><path d="M246.48 56 L246.48 106 L62.41 106 L62.41 61" fill="none" stroke="var(--c-danger)" stroke-width="1.5" marker-end="url(#sr-scope-change-a-bad)" stroke-linejoin="round"/><text x="154.44" y="119" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">overlap check fails — two claimants, routing depends on evaluation order</text></svg>


| Scope change | Version impact | Precondition | Silent failure if skipped |
| --- | --- | --- | --- |
| Widen extent | `MINOR` for schema, gated on routing | Overlap check across the registry | Non-deterministic routing between two claimants |
| Increase resolution | `MINOR`, new `-res:` identifier | Old resolution stays addressable | Consumers pinned to the old artifact break |
| Split product | `MAJOR` on the original | Parallel run through one consumer cycle | Half the queries silently return nothing |
| Narrow extent | `MAJOR` | Deprecation window; withdrawal recorded | Empty results read as a consumer-side bug |
| Retire product | `MAJOR` | Window + named consumer migration | Working integrations break without warning |

The through-line is that scope changes are routing changes first and schema changes second. A scoping rule engine that validates a manifest in isolation will approve every one of the rows above; only a check that evaluates the proposed manifest against the whole registry can catch the failures that actually occur.

## Governance & Compliance Notes

Scoping rules are governance expressed as code, so every gate decision must leave an audit trail. Write each admission and denial — manifest hash, evaluated CRS, extent, resolution, and the policy decision — to an immutable ledger, so a compliance reviewer can reconstruct why any product version was published or rejected. The OPA decision log and the GitOps commit history together form that record without a separate bespoke system.

Lifecycle transitions inherit the same discipline. Marking a product deprecated should be idempotent: it routes legacy consumers to a migration endpoint while preserving historical query access for a defined retention window, and it never silently deletes a version that lineage still references. The state machine that governs those transitions — experimental, production, deprecated, archived — is detailed in [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/); scoping rules are simply the admission gate that each new version must clear before it can advance through it.

Jurisdictional constraints attach to the `classification` and `resolution` fields. Sub-metre imagery and personally locatable vector data frequently carry residency or export restrictions, so the resolution gate doubles as a compliance control: a `restricted` product cannot be admitted at a resolution finer than policy allows, regardless of consumer role, and cross-border access is denied at the same OPA layer that enforces extent. Keeping these constraints in the same policy-as-code path as routing means a regulatory change is a versioned policy commit, not a manual audit.

## Related

- Up to the parent reference: [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/)
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) — who owns each geometry, the prerequisite to scoping it
- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) — the SLA and contract fields a scoping rule binds
- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — the index that admitted manifests are written into
- [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) — the state machine scoping feeds into
- [Defining scoping rules for enterprise spatial products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/defining-scoping-rules-for-enterprise-spatial-products/) — the field-by-field implementation detail

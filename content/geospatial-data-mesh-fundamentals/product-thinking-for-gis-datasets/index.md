# Product Thinking for GIS Datasets

Treating spatial assets as owned, contracted, SLA-backed products instead of shared files is the foundational shift that makes a federated geospatial architecture work.

Transitioning from centralized spatial repositories to a federated architecture requires treating geospatial assets as first-class enterprise products. This paradigm shift demands rigorous product thinking, where explicit ownership, deterministic SLAs, and consumer contracts replace ad-hoc file sharing and implicit access models. The principles in [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) establish the baseline for this transition — decentralized ownership, standardized interoperability, and self-serve infrastructure — and this page details how those principles are applied to a single dataset. Product thinking is the connective tissue between [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/), which determines *which* dataset a team owns, and [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/), which determines *what* that dataset is allowed to contain. Data architects, platform engineers, and GIS data stewards operationalize spatial assets through domain-driven ownership, machine-validated data contracts, and measurable service-level objectives.

*Figure — Anatomy of a GIS dataset treated as a product: explicit ownership plus a machine-validated contract of SLOs, formats, and access patterns.*

<svg viewBox="0 0 760 320" role="img" aria-labelledby="anatomy-title anatomy-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="anatomy-title">Anatomy of a GIS dataset treated as a product</title>
  <desc id="anatomy-desc">A spatial data product resolves into two foundations: an accountable product owner and steward, and a machine-validated data contract. The contract in turn declares four enforceable surfaces — service-level objectives (accuracy, freshness, latency, availability), supported formats (COG, GeoParquet, 3D Tiles), access patterns (streaming, batch, tiles), and CI/CD contract validation that runs idempotently on every push.</desc>
  <defs>
    <marker id="anatomy-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M360 68 L200 110" marker-end="url(#anatomy-arrow)"/>
    <path d="M400 68 L540 110" marker-end="url(#anatomy-arrow)"/>
    <line x1="540" y1="162" x2="540" y2="200"/>
    <line x1="95" y1="200" x2="665" y2="200"/>
    <line x1="95" y1="200" x2="95" y2="235" marker-end="url(#anatomy-arrow)"/>
    <line x1="285" y1="200" x2="285" y2="235" marker-end="url(#anatomy-arrow)"/>
    <line x1="475" y1="200" x2="475" y2="235" marker-end="url(#anatomy-arrow)"/>
    <line x1="665" y1="200" x2="665" y2="235" marker-end="url(#anatomy-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="280" y="18" width="200" height="50" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.8"/>
    <text x="380" y="42" font-size="14" font-weight="700">Spatial data product</text>
    <text x="380" y="59" font-size="11.5" fill="var(--c-text-soft)">domain-owned, contract-bound</text>
    <rect x="80" y="112" width="200" height="50" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.5"/>
    <text x="180" y="136" font-size="13" font-weight="600">Product owner</text>
    <text x="180" y="153" font-size="11.5" fill="var(--c-text-soft)">&amp; technical steward</text>
    <rect x="440" y="112" width="200" height="50" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="540" y="136" font-size="13" font-weight="600">Data contract</text>
    <text x="540" y="153" font-size="11.5" fill="var(--c-text-soft)">machine-validated</text>
    <rect x="10" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="95" y="258" font-size="12.5" font-weight="600">SLOs</text>
    <text x="95" y="276" font-size="11" fill="var(--c-text-soft)">accuracy &#183; freshness</text>
    <text x="95" y="292" font-size="11" fill="var(--c-text-soft)">latency &#183; availability</text>
    <rect x="200" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="285" y="258" font-size="12.5" font-weight="600">Formats</text>
    <text x="285" y="276" font-size="11" fill="var(--c-text-soft)">COG &#183; GeoParquet</text>
    <text x="285" y="292" font-size="11" fill="var(--c-text-soft)">3D Tiles</text>
    <rect x="390" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="475" y="258" font-size="12.5" font-weight="600">Access patterns</text>
    <text x="475" y="276" font-size="11" fill="var(--c-text-soft)">streaming &#183; batch</text>
    <text x="475" y="292" font-size="11" fill="var(--c-text-soft)">tiles</text>
    <rect x="580" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="665" y="258" font-size="12.5" font-weight="600">CI/CD validation</text>
    <text x="665" y="276" font-size="11" fill="var(--c-text-soft)">every push,</text>
    <text x="665" y="292" font-size="11" fill="var(--c-text-soft)">idempotent</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

Traditional monolithic GIS architectures rely on centralized storage, shared compute pools, and implicit access controls, creating severe bottlenecks during high-concurrency spatial queries and schema migrations. The shift away from that model is detailed in [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/); product thinking is what gives the resulting decentralized topology its unit of accountability. A domain-aligned mesh isolates compute, storage, and governance at the product level so that each spatial product owns its own failure domain.

This pattern exists to prevent three concrete failure modes that plague shared geodatabases:

- **Schema-contention deadlocks.** When unrelated teams write to a shared enterprise geodatabase, a long-running CRS reprojection on one layer blocks topology validation on another. Product isolation removes the shared lock surface entirely.
- **Silent consumer breakage.** Without a contract, a producer can change geometry precision or drop an attribute and only discover the impact when a downstream dashboard renders empty. A versioned data contract makes the breaking change explicit and gated.
- **Unbounded blast radius.** A single corrupt tile pyramid in a monolith can poison every consumer. Domain isolation zones — network segmentation, IAM roles scoped to dataset URIs, and encryption-at-rest with domain-managed keys — confine the impact to one product.

Security boundaries are enforced via policy-as-code so that cross-domain access requires explicit contract negotiation rather than tribal knowledge of which bucket holds which layer. Routing decisions must be idempotent: identical requests from the same consumer identity always resolve to the same product endpoint, regardless of retries or transient network partitions. Cross-domain request handling itself is owned upstream by the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) layer, and the schema guarantees a product publishes are enforced through [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/).

Boundary and ownership definition follows a deterministic scoping workflow:

1. **Define product ownership.** Assign a dedicated product owner and technical steward to each spatial dataset. Ownership encompasses ingestion pipelines, quality assurance, deprecation protocols, and consumer support, and is codified in the product manifest and enforced via repository branch-protection rules.
2. **Align to a domain boundary.** Map geographic extents, coordinate reference systems, and thematic attributes to a single logical boundary using the methodology in [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/). Each boundary encapsulates one business capability to prevent semantic overlap and routing ambiguity.
3. **Establish scoping rules.** Document explicit inclusion/exclusion criteria — resolution limits, temporal coverage, update cadence, acceptable error margins. These machine-readable rules become the foundation of the data contract and are validated during pipeline execution to prevent out-of-spec publications.

## Specification & Contract Reference

The data contract is the executable interface of a spatial product. It is codified as JSON Schema and validated idempotently in CI/CD, with metadata aligned to ISO 19115/19139 as described in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/). The fields below are the minimum contract surface every published spatial product must declare.

| Contract field | Type / example | Purpose | Required |
|---|---|---|---|
| `product_id` | `environmental-monitoring/no2-surface` | Stable, domain-scoped product identifier | Yes |
| `version` | `v1.2.0-crs:EPSG:4326-res:10m` | Semantic version annotated with CRS and resolution | Yes |
| `crs_epsg` | `EPSG:4326`, `EPSG:3857`, `EPSG:32633` | Authoritative coordinate reference system | Yes |
| `spatial_resolution_m` | `10` | Ground sample distance / vector snapping tolerance (m) | Yes |
| `spatial_extent` | `[-9.6, 36.0, 3.4, 43.8]` | Bounding box (minx, miny, maxx, maxy) in declared CRS | Yes |
| `temporal_granularity` | `P1D` (ISO 8601 duration) | Update cadence the SLA is measured against | Yes |
| `tile_matrix_set` | `WebMercatorQuad` | OGC tile matrix set for raster/vector tile delivery | If tiled |
| `geometry_precision` | `6` | Decimal-degree precision of published vector coordinates | If vector |
| `allowed_consumers` | `["urban_planning", "logistics"]` | Domains permitted to bind a read contract | Yes |
| `access_patterns` | `["tiles", "batch", "streaming"]` | Supported delivery surfaces | Yes |

CRS and geometry-precision fields are load-bearing: a consumer that requests `EPSG:3857` tiles from a product whose canonical storage is `EPSG:32633` triggers an on-the-fly reprojection that the contract must declare as supported, or the request is rejected at the gateway. Versioning follows semantic rules where `MAJOR` denotes a CRS change or schema-breaking transformation, `MINOR` denotes additive coverage or resolution improvement, and `PATCH` covers metadata corrections — encoded compactly as `v1.2.0-crs:EPSG:4326-res:10m` so the version string itself is a routable key.

## Production Implementation

Contract validation must be **stateless, idempotent, and zero-trust**: it runs identically on every push, makes no assumption about prior catalog state, and treats every consumer identity as unauthenticated until the contract proves otherwise. The pipeline below validates a product manifest against its JSON Schema, verifies the declared bounds are geometrically valid, and only then publishes a catalog entry. Re-running it against an unchanged manifest produces no side effects.

```yaml
# .github/workflows/validate-spatial-contract.yml
name: Validate Spatial Product Contract
on:
  push:
    paths: ['metadata/**', 'schema/**']
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install dependencies
        run: pip install jsonschema && sudo apt-get install -y gdal-bin
      - name: Validate contract schema
        run: |
          python3 -m jsonschema --instance metadata.json contract-schema.json
      - name: Verify declared CRS and bounds against the payload
        run: |
          # ogrinfo must report the same CRS the contract claims; fail closed otherwise.
          ogrinfo -so -al data/parcels.fgb | grep -q "EPSG:4326"
      - name: Publish catalog entry (idempotent)
        run: ./scripts/publish-catalog-entry.sh --manifest metadata.json --idempotent
```

Cross-domain access is itself negotiated as code. When a new consumer requests a product, the platform orchestrator opens a pull request against the producer repository containing a proposed `access_contract.yaml`; the steward reviews and merges, which triggers an idempotent policy sync. The gateway enforces the resulting grant with an Open Policy Agent rule evaluated before any request reaches a spatial compute node — see the [OPA Documentation](https://www.openpolicyagent.org/docs/latest/) for the policy-as-code model.

```rego
package spatial.mesh.routing

import rego.v1

default allow := false

# Zero-trust: every claim must be present and match the registered contract.
allow if {
    input.consumer_domain == "urban_planning"
    input.dataset_domain == "environmental_monitoring"
    input.query_type == "read"
    input.contract_version == "v1.2.0-crs:EPSG:4326-res:10m"
    data.contracts["environmental_monitoring"].allowed_consumers[_] == "urban_planning"
}
```

All access grants are written to an immutable ledger so that every cross-domain read is auditable after the fact. Higher-volume raster products extend this same skeleton with tiling and temporal partitioning; see [Implementing product thinking for satellite imagery datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/implementing-product-thinking-for-satellite-imagery-datasets/) for STAC-aligned catalog integration and lifecycle gates.

*Figure — Consumer onboarding as code: every cross-domain grant flows through a reviewed PR, an idempotent policy sync, a gateway evaluation, and an immutable ledger entry.*

<svg viewBox="0 0 780 430" role="img" aria-labelledby="onboard-title onboard-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:780px;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="onboard-title">Consumer onboarding sequence for a spatial data product</title>
  <desc id="onboard-desc">The platform orchestrator opens an access_contract.yaml pull request against the producer repository. The product steward reviews and merges it, which triggers an idempotent OPA policy sync via GitOps. The gateway evaluates the Rego rule and activates a zero-trust grant, then appends an immutable entry keyed by product_id and contract_version to the audit ledger.</desc>
  <defs>
    <marker id="onboard-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <g fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 4">
    <line x1="110" y1="64" x2="110" y2="392"/>
    <line x1="320" y1="64" x2="320" y2="392"/>
    <line x1="530" y1="64" x2="530" y2="392"/>
    <line x1="700" y1="64" x2="700" y2="392"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="35" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="110" y="40" font-size="12.5" font-weight="600">Orchestrator</text>
    <text x="110" y="56" font-size="10.5" fill="var(--c-text-soft)">platform control plane</text>
    <rect x="245" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="320" y="40" font-size="12.5" font-weight="600">Producer repo</text>
    <text x="320" y="56" font-size="10.5" fill="var(--c-text-soft)">steward review</text>
    <rect x="455" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="530" y="40" font-size="12.5" font-weight="600">Gateway / OPA</text>
    <text x="530" y="56" font-size="10.5" fill="var(--c-text-soft)">zero-trust enforce</text>
    <rect x="625" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="700" y="40" font-size="12.5" font-weight="600">Audit ledger</text>
    <text x="700" y="56" font-size="10.5" fill="var(--c-text-soft)">append-only</text>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="215" y="106" font-size="11">Open PR &#8212; access_contract.yaml</text>
    <text x="425" y="221" font-size="11">Idempotent OPA policy sync (GitOps)</text>
    <text x="615" y="336" font-size="11">Append immutable grant entry</text>
  </g>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="110" y1="114" x2="320" y2="114" marker-end="url(#onboard-arrow)"/>
    <line x1="320" y1="229" x2="530" y2="229" marker-end="url(#onboard-arrow)"/>
    <line x1="530" y1="344" x2="700" y2="344" marker-end="url(#onboard-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="245" y="132" width="150" height="44" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.8"/>
    <text x="320" y="152" font-size="11.5" font-weight="600">Steward review</text>
    <text x="320" y="168" font-size="10.5" fill="var(--c-text-soft)">+ merge to main</text>
    <rect x="450" y="247" width="160" height="44" rx="8" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="530" y="267" font-size="11.5" font-weight="600">Evaluate Rego rule</text>
    <text x="530" y="283" font-size="10.5" fill="var(--c-text-soft)">grant activated</text>
  </g>
</svg>

## Diagnostic Runbook

When spatial routing or contract validation fails, work these steps in order; each isolates one of the common failure modes between consumer and product.

1. **Verify consumer identity claims.** Decode the JWT payload and confirm `consumer_domain` matches the registered IAM group. Mismatched claims are the primary cause of `403` routing denials.
2. **Audit OPA decision logs.** Query the policy engine for recent `deny` evaluations. Usual culprits are an expired or mistyped `contract_version`, a missing `spatial_extent` claim, or an unregistered `query_type`.
3. **Check contract version propagation.** Confirm the gateway forwarded the `X-Contract-Version` header end to end; a stripped header makes a valid request look unregistered.
4. **Validate dataset URI routing.** Run a health probe with explicit headers and confirm a `200` with the expected `product_uri`:
   ```bash
   curl -H "X-Consumer-Domain: urban_planning" \
        -H "X-Contract-Version: v1.2.0-crs:EPSG:4326-res:10m" \
        "${GATEWAY_URL}/health/routing"
   ```
5. **Check artifact integrity.** Compare the published tile/feature checksum against the manifest. A mismatch means a partial upload reached storage and the product must be re-published before serving.
6. **Check encryption key alignment.** Verify the dataset's KMS key alias matches the domain's active rotation schedule; cross-domain decryption against an expired key version causes silent routing failures.
7. **Replay idempotent validation.** Re-run the contract pipeline against the latest metadata snapshot. If schema drift is detected, trigger a forced re-sync through the reconciliation operator.

## SLA Targets & Performance Baselines

Every spatial product publishes the service-level objectives below as part of its contract. Alert thresholds are wired to the catalog so a breach pages the owning domain, not a central team.

| Metric | Target | Alert threshold | Remediation action |
|---|---|---|---|
| Tile/feature availability | ≥ 99.9% monthly | < 99.5% over 1h | Fail over to read-only replica; eject unhealthy compute node |
| Routing latency (p95) | < 200 ms | > 350 ms over 5m | Scale tile-cache nodes; inspect cross-domain reprojection cost |
| Freshness vs `temporal_granularity` | within 1× cadence | > 2× cadence (e.g. > P2D for `P1D`) | Re-trigger ingestion DAG; verify upstream feed |
| Positional accuracy | ≤ declared `spatial_resolution_m` | drift > 1 pixel | Recompute control points; bump `MINOR` version |
| Contract validation pass rate | 100% on publish | any CI failure | Block publish; reconcile schema before merge |
| Deprecation read window | 90 days read-only | < 7 days remaining | Notify consumers via webhook; extend or finalize archive |

Lifecycle transitions that affect these numbers — blue-green API cutovers, `MAJOR` version migrations with backward-compatible query-translation shims, and cold-storage archival with immutable checksums — are governed end to end by [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/).

## Governance & Compliance Notes

Governance in a mesh is decentralized in execution but centralized in policy. The hooks that keep it auditable:

- **Policy-as-code at the boundary.** OPA/Rego policies are version-controlled alongside the dataset schema and deployed through GitOps, so policy drift is automatically reconciled rather than manually patched.
- **Immutable audit trail.** Every access grant, contract change, and deprecation event is appended to an immutable ledger keyed by `product_id` and `contract_version`, giving auditors a replayable history of who could read what, when.
- **Jurisdictional constraints.** Products carrying regulated geospatial data (cadastral parcels, infrastructure positions, person-linked location) must declare residency in the manifest; the routing policy refuses to bind a consumer whose domain is outside the permitted residency zone, and encryption keys never cross those zones.
- **Contract as the audit unit.** Because scoping rules, CRS, and `allowed_consumers` all live in the versioned contract, a compliance review reduces to diffing contract versions rather than reverse-engineering pipeline behavior.

Treating geospatial data as a governed product — owned, contracted, versioned, and SLA-backed — converts it from a shared liability into a scalable enterprise asset with a predictable mean-time-to-resolution.

## Related

- Parent: [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/)
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/)
- [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/)
- [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/)
- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/)
- [Defining SLAs for Spatial Data Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/defining-slas-for-spatial-data-products/) — turning the product's promises into measurable availability, freshness, and latency targets
- [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/) — the machine-checked boundary those SLAs are published in
- [Implementing product thinking for satellite imagery datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/implementing-product-thinking-for-satellite-imagery-datasets/)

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
  <rect x="0" y="0" width="760" height="320" fill="var(--c-bg)"/>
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
    <text x="380" y="42" font-size="14" font-weight="700" text-anchor="middle">Spatial data product</text>
    <text x="380" y="59" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">domain-owned, contract-bound</text>
    <rect x="80" y="112" width="200" height="50" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.5"/>
    <text x="180" y="136" font-size="13" font-weight="600" text-anchor="middle">Product owner</text>
    <text x="180" y="153" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">&amp; technical steward</text>
    <rect x="440" y="112" width="200" height="50" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="540" y="136" font-size="13" font-weight="600" text-anchor="middle">Data contract</text>
    <text x="540" y="153" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">machine-validated</text>
    <rect x="10" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="95" y="258" font-size="12.5" font-weight="600" text-anchor="middle">SLOs</text>
    <text x="95" y="276" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">accuracy &#183; freshness</text>
    <text x="95" y="292" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">latency &#183; availability</text>
    <rect x="200" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="285" y="258" font-size="12.5" font-weight="600" text-anchor="middle">Formats</text>
    <text x="285" y="276" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">COG &#183; GeoParquet</text>
    <text x="285" y="292" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">3D Tiles</text>
    <rect x="390" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="475" y="258" font-size="12.5" font-weight="600" text-anchor="middle">Access patterns</text>
    <text x="475" y="276" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">streaming &#183; batch</text>
    <text x="475" y="292" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">tiles</text>
    <rect x="580" y="235" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="665" y="258" font-size="12.5" font-weight="600" text-anchor="middle">CI/CD validation</text>
    <text x="665" y="276" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">every push,</text>
    <text x="665" y="292" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">idempotent</text>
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
  <rect x="0" y="0" width="780" height="430" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 4">
    <line x1="110" y1="64" x2="110" y2="392"/>
    <line x1="320" y1="64" x2="320" y2="392"/>
    <line x1="530" y1="64" x2="530" y2="392"/>
    <line x1="700" y1="64" x2="700" y2="392"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="35" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="110" y="40" font-size="12.5" font-weight="600" text-anchor="middle">Orchestrator</text>
    <text x="110" y="56" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">platform control plane</text>
    <rect x="245" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="320" y="40" font-size="12.5" font-weight="600" text-anchor="middle">Producer repo</text>
    <text x="320" y="56" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">steward review</text>
    <rect x="455" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="530" y="40" font-size="12.5" font-weight="600" text-anchor="middle">Gateway / OPA</text>
    <text x="530" y="56" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">zero-trust enforce</text>
    <rect x="625" y="20" width="150" height="44" rx="9" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.5"/>
    <text x="700" y="40" font-size="12.5" font-weight="600" text-anchor="middle">Audit ledger</text>
    <text x="700" y="56" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">append-only</text>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="215" y="106" font-size="11" text-anchor="middle">Open PR &#8212; access_contract.yaml</text>
    <text x="425" y="221" font-size="11" text-anchor="middle">Idempotent OPA policy sync (GitOps)</text>
    <text x="615" y="336" font-size="11" text-anchor="middle">Append immutable grant entry</text>
  </g>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="110" y1="114" x2="320" y2="114" marker-end="url(#onboard-arrow)"/>
    <line x1="320" y1="229" x2="530" y2="229" marker-end="url(#onboard-arrow)"/>
    <line x1="530" y1="344" x2="700" y2="344" marker-end="url(#onboard-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="245" y="132" width="150" height="44" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.8"/>
    <text x="320" y="152" font-size="11.5" font-weight="600" text-anchor="middle">Steward review</text>
    <text x="320" y="168" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">+ merge to main</text>
    <rect x="450" y="247" width="160" height="44" rx="8" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="530" y="267" font-size="11.5" font-weight="600" text-anchor="middle">Evaluate Rego rule</text>
    <text x="530" y="283" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">grant activated</text>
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

## Knowing the Consumer, and Shaping the Output Port Around Them

Product thinking becomes concrete at the output port, because that is the only surface a consumer touches. The most common mistake is to publish one port — usually whichever the producing team found easiest — and treat the mismatch between it and consumer needs as the consumer's problem. A dataset with one port is a dataset; a product has the ports its consumers actually use.

Spatial consumers fall into a small number of recognizable classes, and each has a different access shape.

| Consumer class | Access shape | Right output port | Wrong port costs them |
| --- | --- | --- | --- |
| Interactive map client | Many small reads, viewport-bounded, latency-critical | Vector or raster tiles, cached | A `GeoParquet` snapshot they cannot page through |
| Analytical notebook | Few large reads, column-selective | `GeoParquet` on object storage | A tile endpoint they must scrape tile by tile |
| Operational service | Point queries by identifier or predicate | OGC API – Features with filtering | A bulk export refreshed nightly |
| Downstream pipeline | Full-partition reads, scheduled | Partitioned snapshot + change feed | A paginated API they must walk |
| Regulator or auditor | Point-in-time reproduction | Immutable versioned artifact | A live endpoint that has moved on |

<svg viewBox="-11 -11.7 547.42 267.7" role="img" aria-labelledby="pt-ports-t pt-ports-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="pt-ports-t">Which output port each consumer class needs, and what the wrong one costs them</title><desc id="pt-ports-d">Five consumer classes against their access shape, the right output port, and the cost of the wrong one. An interactive map client makes many small viewport-bounded reads and needs cached tiles; handed a GeoParquet snapshot it cannot page through, it fails. An analytical notebook makes few large column-selective reads and needs GeoParquet; handed a tile endpoint it scrapes tile by tile. An operational service needs filtered feature queries. A downstream pipeline needs partition reads plus a change feed. A regulator needs an immutable versioned artifact, which is the port most often omitted and the one whose absence costs most after something goes wrong.</desc><rect x="-11" y="-11.7" width="547.42" height="267.7" fill="var(--c-bg)"/><rect x="128.72" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="194.72" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Access shape</text><rect x="260.72" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="326.72" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Right port</text><rect x="392.72" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="458.72" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Wrong port costs</text><text x="116.72" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Map client</text><line x1="0" y1="85" x2="524.72" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.72" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">many small, viewport</text><text x="326.72" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">cached tiles</text><text x="458.72" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">cannot page a snapshot</text><text x="116.72" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Analytical notebook</text><line x1="0" y1="125" x2="524.72" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.72" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">few large, columnar</text><text x="326.72" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">GeoParquet</text><text x="458.72" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">scrapes tile by tile</text><text x="116.72" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Operational service</text><line x1="0" y1="165" x2="524.72" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.72" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">point queries</text><text x="326.72" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">OGC API – Features</text><text x="458.72" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">nightly bulk export</text><text x="116.72" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Downstream pipeline</text><line x1="0" y1="205" x2="524.72" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.72" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">full partitions</text><text x="326.72" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">snapshot + change feed</text><text x="458.72" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">walks a paginated API</text><text x="116.72" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Regulator</text><line x1="0" y1="245" x2="524.72" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="194.72" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">point-in-time</text><text x="326.72" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">immutable version</text><rect x="412.08" y="215" width="93.27" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="458.72" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no answer at all</text></svg>


Reading the table the other way round is the useful exercise: most consumer pain in a spatial estate comes from being handed a port designed for a different class. The analyst scraping a tile endpoint and the map client paging a bulk export are the same failure in mirror image, and both are usually invisible to the producer, because from the producer's side the port is up and serving.

Two design consequences follow. First, **the number of ports is a product decision with a maintenance cost**, so it should be driven by evidence rather than completeness. Publish the port your dominant consumer class needs, instrument who is actually calling it and how, and add a second port when the access pattern in the telemetry stops matching the port's shape — a caller issuing thousands of sequential tile requests for adjacent tiles is asking for a bulk port, whatever they are using. Second, **every port must serve the same artifact**. The tile endpoint and the `GeoParquet` snapshot for a given product version have to be derived from one materialization, or two consumers will disagree about the same version and the version identifier stops meaning anything.

The reproducibility port is the one most often omitted and the one that costs most when it is missing. Interactive and analytical ports both serve *current* data, and both move on when a new version publishes. A regulator asking what the flood extent said on a date eighteen months ago, or a consumer reproducing an analysis that fed a decision, needs the artifact as it was — which requires that versions are immutable and remain addressable after they cease to be current. Retention is finite and should be declared, but a product with no addressable history has no answer to the only question that matters after something goes wrong.

Pricing and cost attribution deserve a brief mention, because they change consumer behaviour more reliably than any guidance does. Where a product's serving cost is invisible, consumers optimise for their own convenience — scraping tiles rather than requesting a bulk export, polling for changes rather than subscribing to a feed — and the producing domain absorbs the cost without any signal that a port is being misused. Attributing serving cost back to the calling identity, even without charging for it internally, makes the mismatch visible to both sides and usually resolves it without a conversation: a team that can see it is issuing forty thousand tile requests a night to build a nightly extract will ask for the extract.

The corollary is that a product's telemetry is part of its design, not an operational afterthought. Knowing which consumers call which port, at what volume, in what access shape, and against which version is what makes every other decision in this section evidence-driven rather than speculative — which ports to add, which to retire, how long a deprecation window needs to be, and whether an SLO is set anywhere near where consumers actually need it.

None of this requires a heavyweight measurement programme. Caller identity, port, version, response size and latency are already present in the access logs the zero-trust layer produces; aggregating them per product per week is enough to answer every question above.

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

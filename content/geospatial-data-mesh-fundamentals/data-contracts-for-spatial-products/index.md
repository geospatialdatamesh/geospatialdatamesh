# Data Contracts for Spatial Products

A data contract for a spatial product is the machine-checkable agreement that pins down five things at once — schema, coordinate reference system, geometry precision, service-level guarantees, and semantics — and enforces them at the exact boundary where a producing domain hands data to a consuming one. This reference sits inside [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) and treats the contract as executable infrastructure, not a wiki page: if a producer changes its CRS from `EPSG:4326` to `EPSG:3857`, drops a required attribute, or coarsens geometry precision below the promised tolerance, the boundary rejects the payload before any consumer resolves it. Platform engineers and GIS data stewards should read this alongside [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/), which applies the same discipline to the tile-serving layer, and [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/), which supplies the ownership and SLA model that a contract encodes. Where the two diverge, the version stamp `v1.2.0-crs:EPSG:4326-res:10m` is the arbiter — it is the immutable identity a consumer pins to.

*Figure — A spatial data contract mediates the producer/consumer boundary, checking schema, CRS, geometry precision, SLA, and semantics before stamping an immutable version on the payload.*

<svg viewBox="0 0 720 330" role="img" aria-labelledby="dc-title dc-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:720px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="dc-title">Producer to contract gate to consumer flow with contract fields and version stamp</title>
  <desc id="dc-desc">A producing domain team sends a spatial product left to right into a central data-contract gate positioned at the producer/consumer boundary. The gate checks five fields listed inside it: schema, CRS plus axis order, geometry precision, SLA, and semantics. A payload that passes flows on to the consumer, which machine-checks the contract on receipt; a payload that violates any field is blocked. The gate emits an immutable version stamp reading v1.2.0-crs:EPSG:4326-res:10m that the consumer pins to.</desc>
  <defs>
    <marker id="dc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="720" height="330" fill="var(--c-bg)"/>
  <!-- connectors -->
  <g fill="none" stroke="currentColor" stroke-width="1.7">
    <line x1="160" y1="140" x2="205" y2="140" marker-end="url(#dc-arrow)"/>
    <line x1="410" y1="140" x2="455" y2="140" marker-end="url(#dc-arrow)"/>
    <line x1="310" y1="244" x2="310" y2="261" marker-end="url(#dc-arrow)"/>
  </g>
  <!-- edge label -->
  <g text-anchor="middle" fill="var(--c-text-soft)" font-size="10" font-weight="700">
    <text x="432" y="130" text-anchor="middle">pass</text>
  </g>
  <!-- producer -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="20" y="110" width="140" height="60" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="90" y="138" font-size="13" font-weight="700" text-anchor="middle">Producer</text>
    <text x="90" y="156" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">domain team</text>
  </g>
  <!-- contract gate -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="210" y="48" width="200" height="196" rx="10" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="310" y="76" font-size="13" font-weight="700" text-anchor="middle">Data contract</text>
    <text x="310" y="92" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">producer/consumer boundary</text>
    <text x="310" y="120" font-size="11.5" text-anchor="middle">schema</text>
    <text x="310" y="142" font-size="11.5" text-anchor="middle">CRS + axis order</text>
    <text x="310" y="164" font-size="11.5" text-anchor="middle">geometry precision</text>
    <text x="310" y="186" font-size="11.5" text-anchor="middle">SLA</text>
    <text x="310" y="208" font-size="11.5" text-anchor="middle">semantics</text>
  </g>
  <!-- consumer -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="460" y="110" width="150" height="60" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="535" y="138" font-size="13" font-weight="700" text-anchor="middle">Consumer</text>
    <text x="535" y="156" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">machine-checked</text>
  </g>
  <!-- version stamp -->
  <g text-anchor="middle" fill="currentColor">
    <rect x="175" y="264" width="270" height="50" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.8"/>
    <text x="310" y="286" font-size="12.5" font-weight="700" text-anchor="middle">v1.2.0-crs:EPSG:4326-res:10m</text>
    <text x="310" y="303" font-size="9.5" fill="var(--c-text-soft)" text-anchor="middle">immutable version stamp</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

The contract exists because a federated mesh removes the single geodatabase that once forced every producer and consumer to share one implicit schema. Once each domain owns and publishes independently, "the data changed and nothing told me" becomes the dominant failure mode. A data contract restores the missing signal by making the boundary itself refuse any product that no longer matches what consumers agreed to depend on. It is enforced at ingress — the same zero-trust posture the catalog applies in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — so a non-conforming payload never reaches storage, discovery, or a downstream join.

Five surfaces make up the contract, and each maps to a distinct class of silent breakage:

- **Schema** — attribute names, types, nullability, and cardinality. Removing a required field or narrowing a type breaks every consumer that projected it.
- **CRS** — the declared `crs_epsg` and axis order. A producer that flips from `EPSG:4326` to `EPSG:32633`, or serves lat/lon where consumers expect lon/lat, corrupts every spatial predicate downstream. The governance model for this surface lives in [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/).
- **Geometry precision** — coordinate resolution and the topology rule set. A product promising sub-metre planar topology that ships decimated geometry fails validation rather than quietly degrading a routing graph.
- **SLA** — freshness, availability, and latency targets. These are the guarantees a consumer plans capacity against, drawn from the same model as [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/).
- **Semantics** — units, enumerations, null conventions, and the meaning of each field. A `population` column that switches from count to density is schema-valid and semantically catastrophic.

The rationale for enforcing all five at one gate rather than scattering checks across pipelines is idempotency and single-point accountability: a payload validated once against a pinned contract version behaves identically on every retry, and a breach has exactly one place to page. Contract evolution is governed by [Versioning Spatial Data Contracts with SemVer](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/), which decides whether a change is a compatible `MINOR` bump or a breaking `MAJOR` that forces a parallel version.

## Specification & Contract Reference

A spatial data contract is a versioned document, stored beside the product and referenced by its stamp. The mandatory fields below are the minimal surface every producer must publish and every consumer may rely on.

| Field | Type | Required | Constraint / Convention |
| --- | --- | --- | --- |
| `contract_version` | string | yes | `v1.2.0-crs:EPSG:4326-res:10m` site convention; immutable once published |
| `product_id` | UUID | yes | Stable identity across contract versions |
| `crs_epsg` | integer | yes | EPSG code; change is always a `MAJOR` bump |
| `axis_order` | enum | yes | `lon_lat` \| `lat_lon`; explicit to avoid silent inversion |
| `geometry_type` | enum | yes | `point` \| `linestring` \| `polygon` \| `multipolygon` \| `raster` |
| `coordinate_precision` | integer | yes | Decimal places retained; drives precision validation |
| `topology_rule_set` | enum | vector only | `none` \| `planar` \| `network` \| `3d_solid` |
| `schema_fields` | array | yes | Ordered `{name, type, nullable, unit}` records |
| `freshness_sla_minutes` | integer | yes | `0` means real-time; drives drift alerts |
| `availability_target` | number | yes | Fractional, e.g. `0.999`; consumer capacity input |
| `semantics` | object | yes | Per-field units, enums, and null meaning |
| `product_owner_id` | email | yes | Accountable steward for breaches and incidents |

<svg viewBox="-11.7 -11.7 734.17 169.28" role="img" aria-labelledby="dc-negotiation-t dc-negotiation-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="dc-negotiation-t">How a contract change reaches consumers without a coordinated release</title><desc id="dc-negotiation-d">A proposed contract change moves through four states. It is drafted from a structural diff against the current version, classified as major, minor or patch by a consumer-driven compatibility rule, published immutably alongside the current version, and finally becomes current once consumer-driven contract tests pass. Two return paths exist: a classification the diff cannot justify sends the proposal back to draft, and a failing consumer test sends a published candidate back rather than promoting it — so a breaking change is caught by a consumer test rather than by a consumer.</desc><defs><marker id="dc-negotiation-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="dc-negotiation-a-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-violet)"/></marker><marker id="dc-negotiation-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="dc-negotiation-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker><marker id="dc-negotiation-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-11.7" y="-11.7" width="734.17" height="169.28" fill="var(--c-bg)"/><rect x="0" y="0" width="104" height="56" rx="26" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="52" y="25" font-size="12" fill="currentColor" text-anchor="middle" font-weight="700">Drafted</text><text x="52" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">structural diff</text><rect x="190.47" y="0" width="130.82" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="255.88" y="25" font-size="12" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Classified</text><text x="255.88" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">MAJOR / MINOR / PATCH</text><rect x="383.85" y="0" width="104" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="435.85" y="25" font-size="12" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Published</text><text x="435.85" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">immutable, parallel</text><rect x="606.61" y="0" width="104.16" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="658.69" y="25" font-size="12" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Current</text><text x="658.69" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">consumers migrated</text><line x1="108" y1="28" x2="186.47" y2="28" stroke="var(--c-teal)" stroke-width="1.8" fill="none" marker-end="url(#dc-negotiation-a-brand)"/><text x="147.24" y="19" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">diff computed</text><line x1="325.29" y1="28" x2="379.85" y2="28" stroke="var(--c-violet)" stroke-width="1.8" fill="none" marker-end="url(#dc-negotiation-a-accent)"/><text x="352.57" y="19" font-size="9.4" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">stamped</text><line x1="491.85" y1="28" x2="602.61" y2="28" stroke="var(--c-green)" stroke-width="1.8" fill="none" marker-end="url(#dc-negotiation-a-ok)"/><text x="547.23" y="19" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">consumer tests pass</text><path d="M255.88 56 L255.88 106 L52 106 L52 61" fill="none" stroke="var(--c-amber)" stroke-width="1.5" marker-end="url(#dc-negotiation-a-warn)" stroke-linejoin="round"/><text x="153.94" y="119" font-size="9.2" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">classification unsupported by the diff</text><path d="M435.85 56 L435.85 132 L52 132 L52 61" fill="none" stroke="var(--c-danger)" stroke-width="1.5" marker-end="url(#dc-negotiation-a-bad)" stroke-linejoin="round"/><text x="243.93" y="145" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">consumer contract test fails — caught by a test, not a consumer</text></svg>


The enforcement surface — where the contract is evaluated — is carried in transport and policy inputs rather than the payload body, so the same contract can gate a REST ingress, a stream consumer, or a CI check.

| Surface | Key | Purpose |
| --- | --- | --- |
| HTTP header | `X-Contract-Version` | Pins the exact contract the payload claims to satisfy |
| Policy input | `input.contract.crs_epsg` | Validated against the CRS allowlist and the pinned version |
| Policy input | `input.payload.schema_hash` | Detects drift between declared and actual schema |
| Idempotency key | `SHA-256(product_id ‖ contract_version ‖ payload_hash)` | Makes re-validation of the same payload side-effect free |
| Registry entry | `contract://<product_id>/<contract_version>` | Canonical, immutable storage path for the contract document |

Consumers subscribe to a specific `contract_version` and are notified only when a compatible `MINOR`/`PATCH` supersedes it; a `MAJOR` requires an explicit, tested migration rather than an automatic upgrade.

## Production Implementation

The contract is authored as a machine-readable document and enforced by a policy engine at the boundary. Below is a data-contract schema in YAML (the human-authored source) and its JSON Schema projection used for structural validation, followed by an `opa eval` gate that checks the cross-cutting rules JSON Schema cannot express — CRS allowlisting, version pinning, and ownership. The gate is idempotent and zero-trust by default: identity is verified upstream, `default allow = false` denies anything not explicitly permitted, and re-evaluating the same payload against the same contract version always yields the same decision.

```yaml
# contract://parcels_cadastre/v1.2.0  — authored source of truth
contract_version: "v1.2.0-crs:EPSG:4326-res:10m"
product_id: "7c9e6a1b-2f34-4d8a-9b11-0a5c2e7f4d21"
crs_epsg: 4326
axis_order: lon_lat
geometry_type: multipolygon
coordinate_precision: 6          # ~0.11 m at the equator
topology_rule_set: planar
schema_fields:
  - { name: parcel_id,   type: string,  nullable: false, unit: none }
  - { name: area_m2,     type: number,  nullable: false, unit: square_metre }
  - { name: land_use,    type: string,  nullable: false, unit: enum }
freshness_sla_minutes: 1440
availability_target: 0.999
semantics:
  land_use: { enum: [residential, commercial, agricultural, industrial] }
  area_m2:  { null_means: not_applicable }
product_owner_id: cadastre-steward@example.org
```

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "SpatialDataContract",
  "type": "object",
  "required": ["contract_version", "product_id", "crs_epsg", "axis_order",
               "geometry_type", "coordinate_precision", "schema_fields",
               "freshness_sla_minutes", "availability_target", "product_owner_id"],
  "properties": {
    "contract_version": { "type": "string", "pattern": "^v\\d+\\.\\d+\\.\\d+-crs:EPSG:\\d{4,5}-res:.+$" },
    "product_id": { "type": "string", "format": "uuid" },
    "crs_epsg": { "type": "integer", "minimum": 1000, "maximum": 99999 },
    "axis_order": { "type": "string", "enum": ["lon_lat", "lat_lon"] },
    "geometry_type": { "type": "string",
      "enum": ["point", "linestring", "polygon", "multipolygon", "raster"] },
    "coordinate_precision": { "type": "integer", "minimum": 0, "maximum": 15 },
    "topology_rule_set": { "type": "string", "enum": ["none", "planar", "network", "3d_solid"] },
    "schema_fields": { "type": "array", "minItems": 1 },
    "freshness_sla_minutes": { "type": "integer", "minimum": 0 },
    "availability_target": { "type": "number", "exclusiveMinimum": 0, "maximum": 1 },
    "product_owner_id": { "type": "string", "format": "email" }
  },
  "additionalProperties": false
}
```

```rego
package contract.boundary

import rego.v1

default allow = false

# Zero-trust: the payload is admitted only if it pins the published contract
# version, declares an allowlisted CRS, and its schema hash matches the contract.
allow if {
    input.header["x-contract-version"] == input.contract.contract_version
    input.contract.crs_epsg in [4326, 3857, 32610, 32611, 32612, 32633]
    input.payload.schema_hash == input.contract.schema_hash
    input.payload.coordinate_precision >= input.contract.coordinate_precision
}
```

Run the JSON Schema check and the policy together at ingress. In CI, `opa eval -i request.json -d boundary.rego "data.contract.boundary.allow"` fails the producer's merge before a breaking payload is ever published; at runtime the same bundle runs as an admission sidecar so the boundary, the registry, and the consumer all enforce the identical contract independently. A `false` decision returns `409 Conflict` with the offending field, and the producer must either fix the payload or, if the change is intentional, cut a new contract version.

## Diagnostic Runbook

When a consumer reports broken or empty results downstream, isolate the failing contract surface in order from transport to semantics.

1. **Version pin mismatch (HTTP 409).** Compare the `X-Contract-Version` header against the registry entry the consumer subscribed to. A mismatch means a producer published a new version without a compatible migration. *Remediation:* re-tag the payload with the pinned version, or coordinate a `MAJOR` migration per [Versioning Spatial Data Contracts with SemVer](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/).
2. **Schema-hash drift.** If `input.payload.schema_hash` differs from `input.contract.schema_hash`, the producer changed columns without bumping the contract. *Remediation:* diff the field list, classify the change, and republish under the correct version bump.
3. **CRS or axis-order rejection.** An `allow = false` with a matching version usually means `crs_epsg` fell outside the allowlist or `axis_order` was inverted. *Remediation:* reproject at the boundary per [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/); never widen the allowlist to force a pass.
4. **Precision violation.** `coordinate_precision` below the contract minimum fails the policy. *Remediation:* stop decimating geometry upstream, or bump the contract if the coarser precision is a deliberate, communicated change.
5. **Semantic breakage that passes schema.** Values are schema-valid but wrong (units flipped, enum extended). *Remediation:* add the changed enum/unit to the contract `semantics` block and treat an incompatible change as `MAJOR`.
6. **Idempotency collision.** The same `product_id` and `contract_version` produced two divergent payload hashes. *Remediation:* return the existing record for identical payloads; reject divergent ones with `409` and require a version bump.
7. **SLA breach without a schema fault.** Data is valid but stale or unavailable. *Remediation:* page the `product_owner_id`, trigger a producer re-run, and check the freshness monitor against `freshness_sla_minutes`.

## SLA Targets & Performance Baselines

Contract enforcement is itself a product surface with guarantees. These baselines apply per boundary and feed the alerting that governs remediation.

| Metric | Target | Alert Threshold | Remediation Action |
| --- | --- | --- | --- |
| Contract validation latency (p95) | < 30 ms | > 90 ms for 10 min | Cache compiled policy bundle; co-locate the gate sidecar |
| Breaking-change escape rate | 0 | any breach reaching a consumer | Add the missing rule; block on CI, not runtime |
| Schema-drift detection lag | < 1 publish cycle | drift found post-publish | Move the hash check into the producer's merge gate |
| Contract-version pin coverage | 100% of consumers | any unpinned consumer | Require `X-Contract-Version`; deny unpinned reads |
| Freshness vs `freshness_sla_minutes` | within SLA | 2× SLA exceeded | Re-run producer pipeline; page owner |
| Idempotent re-validation | 100% identical decisions | any nondeterministic result | Pin policy bundle version; remove clock/random inputs |

## What Belongs in the Contract, and What Must Not

A contract is only useful if both sides can rely on it, which means every clause has to be something the producer can genuinely commit to and the consumer can genuinely verify. Contracts fail in two symmetrical ways: they promise things the producer cannot control, and they omit things the consumer silently depends on.

The clauses that belong are those that are **observable from the output port alone**. A consumer can verify a geometry type, a CRS, an attribute's presence and type, a coordinate precision, a bounding box, a resolution, and an update cadence, all without any knowledge of how the product is made. Each of these can be asserted mechanically at request time and each of them, if violated, breaks a consumer in a way that is attributable. These are the load-bearing clauses.

| Clause | Belongs in the contract because | Verified by |
| --- | --- | --- |
| Native CRS | Determines what every coordinate means | Reading the manifest; comparing against a known control point |
| Geometry type & dimensionality | A consumer's spatial predicates depend on it | Schema validation at the boundary |
| Attribute schema & nullability | Drives every downstream join and filter | Contract test against a sample response |
| Coordinate precision | Sets the resolution at which equality is meaningful | Inspecting returned coordinates |
| Declared extent | Distinguishes "no data here" from "outside coverage" | Comparing a query bbox against the manifest |
| Resolution / scale | Determines fitness for a consumer's use | Metadata; measured feature density |
| Update cadence | The basis of every freshness expectation | Observed publication timestamps |
| Availability & latency SLO | What the consumer designs their own SLO against | The producer's published indicators |

<svg viewBox="-11 -11.7 427.06 307.7" role="img" aria-labelledby="dc-clauses-t dc-clauses-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="dc-clauses-t">Which clauses belong in a contract, and which couple a consumer to an implementation</title><desc id="dc-clauses-d">Six candidate clauses judged on whether a consumer can verify them from the output port alone and whether committing to them constrains the producer unnecessarily. Native CRS, geometry type, attribute schema and declared extent are all observable from the port and belong in the contract. Storage format and index strategy are not observable and must not be committed to, because promising them turns an internal improvement into a breaking change. The final row names the category that causes most trouble: undeclared behaviour like feature ordering, which consumers depend on and no one wrote down.</desc><rect x="-11" y="-11.7" width="427.06" height="307.7" fill="var(--c-bg)"/><rect x="120" y="0" width="142.18" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="191.09" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Consumer can verify</text><rect x="262.18" y="0" width="142.18" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="333.27" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Verdict</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Native CRS</text><line x1="0" y1="85" x2="404.36" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="173.02" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="191.09" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="289.18" y="55" width="88.18" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="333.27" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">in the contract</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Attribute schema</text><line x1="0" y1="125" x2="404.36" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="173.02" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="191.09" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="289.18" y="95" width="88.18" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="333.27" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">in the contract</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Declared extent</text><line x1="0" y1="165" x2="404.36" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="173.02" y="135" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="191.09" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="289.18" y="135" width="88.18" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="333.27" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">in the contract</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Storage format</text><line x1="0" y1="205" x2="404.36" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="175.88" y="175" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="191.09" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="287.41" y="175" width="91.72" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="333.27" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">keep it internal</text><text x="108" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Index strategy</text><line x1="0" y1="245" x2="404.36" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="175.88" y="215" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="191.09" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="287.41" y="215" width="91.72" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="333.27" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">keep it internal</text><text x="108" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Feature ordering</text><line x1="0" y1="285" x2="404.36" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="159.83" y="255" width="62.53" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="191.09" y="269.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">observed</text><rect x="276.35" y="255" width="113.84" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="333.27" y="269.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">declare unspecified</text></svg>


The clauses that do **not** belong are internal mechanisms. Storage format, indexing strategy, partitioning scheme, tile pyramid internals, the database product, the orchestrator — none of these should appear in a contract, because committing to them removes the producer's freedom to improve without a breaking change, and because a consumer who depends on them has coupled to something the boundary was supposed to hide. A contract that specifies "features are stored in PostGIS with a GiST index" has converted an implementation choice into a promise, and the first time the domain moves to a columnar store it will be a `MAJOR` version bump for no consumer-visible reason.

There is a third category worth naming explicitly, because it causes the most trouble: **things consumers depend on that nobody wrote down**. Feature ordering is the classic example — a consumer builds a pipeline that assumes results arrive in a stable order, the producer changes an index, and the consumer breaks with no contract having been violated. Others include the presence of a particular attribute value, the maximum number of features in a response, the behaviour at the antimeridian, and whether an empty result is a `200` with zero features or a `404`. The remedy is not to enumerate every possible dependency in advance; it is to state the *negative* clauses explicitly. A contract that says "feature order is unspecified and will change" gives the consumer a fair warning and the producer a defensible position, and it costs one line.

Finally, a contract must state what happens when it cannot be met. A product that is unavailable, stale, or degraded is in a state the contract should describe — which response a consumer receives, how degradation is labelled, and how long the producer commits to holding the previous version live during a deprecation. A contract that only describes the happy path leaves the most consequential moments undefined, which is exactly when both sides most need to know what to expect.

One practical note on where the contract lives. A contract that exists only as a document describing an endpoint will drift from the endpoint within a release or two, because nothing forces them to agree. The arrangement that holds is for the machine-readable contract to be the artifact from which both the boundary validator and the published documentation are generated — so a clause that is not enforced cannot be published, and a clause that is enforced cannot be omitted from the documentation. Where that generation step exists, contract drift stops being a discipline problem and becomes a build failure.

## Governance & Compliance Notes

Every contract version is immutable and append-only. Publishing `v1.3.0` never mutates `v1.2.0`; the older document stays queryable for a defined retention window (typically 90 days) so audit and rollback can reconstruct exactly which contract a historical payload satisfied. Each boundary decision emits an audit event capturing the actor, the `product_id`, the resolved `contract_version`, the policy result, and the offending field on denial — the same evidentiary discipline the catalog applies at registration. The CRS allowlist in the Rego gate is the single enforcement point for approved projections, so an unapproved `crs_epsg` cannot enter the mesh regardless of which producer publishes it. Ownership is non-negotiable: a contract without an accountable `product_owner_id` is itself invalid, because a breach with no steward has no path to resolution. Managed this way, the contract becomes the durable interface of a spatial product — consumers plan against it, producers evolve behind it, and the version stamp guarantees the two never drift apart silently.

## Related

- [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) — parent reference and architectural overview
- [Versioning Spatial Data Contracts with SemVer](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/) — how contract versions evolve without breaking consumers
- [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — the same discipline applied at the tile-serving layer
- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) — the ownership and SLA model a contract encodes
- [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) — how the CRS surface of the contract is governed across domains

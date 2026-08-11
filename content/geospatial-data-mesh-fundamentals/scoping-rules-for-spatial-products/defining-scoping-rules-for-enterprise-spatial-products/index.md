# Defining scoping rules for enterprise spatial products

In a domain-driven geospatial data mesh, product scoping is not a documentation exercise; it is a hard enforcement boundary. When spatial products cross domain lines without explicit extent, resolution, and coordinate reference system (CRS) constraints, downstream consumers hit silent join failures, raster-vector misalignment, and cascading pipeline timeouts. This page is the field-by-field implementation reference for the gates introduced in [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/), which itself sits inside the [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/) reference. It assumes you have already partitioned your estate into autonomous domains using [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/); scoping rules answer the narrower question of *under exactly which CRS, bounding box, and resolution may this product publish*, enforced declaratively at the registry ingestion layer before any asset becomes visible to a consumer.

<svg viewBox="6 68 892 260" role="img" aria-labelledby="sc-title sc-desc" xmlns="http://www.w3.org/2000/svg" style="margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="sc-title">Manifest admission pipeline with a single rejection branch</title>
  <desc id="sc-desc">A spatial product manifest flows left to right through three sequential gates: JSON Schema validation, then OPA/Rego policy evaluation enforcing CRS, bounding-box and resolution checks, then registry admission ending in a 200 OK result. Both the schema gate and the policy gate divert a failing manifest downward to a single shared outcome labelled 409 Conflict — manifest rejected, never published.</desc>
  <defs>
    <marker id="sc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
    <marker id="sc-arrow-rej" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/>
    </marker>
  </defs>
  <rect x="6" y="68" width="892" height="260" fill="var(--c-bg)"/>
  <!-- pipeline stages -->
  <g text-anchor="middle" fill="currentColor">
    <!-- manifest -->
    <rect x="22" y="98" width="142" height="72" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="93" y="128" font-size="12.5" font-weight="700" text-anchor="middle">Product</text>
    <text x="93" y="146" font-size="12.5" font-weight="700" text-anchor="middle">manifest</text>
    <text x="93" y="162" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">spatial_scope.yaml</text>
    <!-- schema gate -->
    <rect x="222" y="98" width="148" height="72" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="296" y="123" font-size="12" font-weight="700" text-anchor="middle">JSON Schema</text>
    <text x="296" y="140" font-size="12" font-weight="700" text-anchor="middle">validation</text>
    <text x="296" y="160" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">structural gate</text>
    <!-- policy gate -->
    <rect x="428" y="84" width="168" height="100" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="512" y="108" font-size="12" font-weight="700" text-anchor="middle">OPA / Rego policy</text>
    <text x="512" y="132" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">crs &#183; bbox &#183; resolution</text>
    <text x="512" y="152" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">containment gate</text>
    <text x="512" y="172" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">stateless eval</text>
    <!-- registry -->
    <rect x="654" y="98" width="142" height="72" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="725" y="128" font-size="12.5" font-weight="700" text-anchor="middle">Registry</text>
    <text x="725" y="146" font-size="12.5" font-weight="700" text-anchor="middle">admission</text>
    <text x="725" y="162" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">catalog write</text>
  </g>
  <!-- success outcome pill -->
  <g text-anchor="middle">
    <rect x="826" y="112" width="56" height="44" rx="22" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="854" y="130" font-size="11" font-weight="700" fill="var(--c-green-600)" text-anchor="middle">200</text>
    <text x="854" y="146" font-size="11" font-weight="700" fill="var(--c-green-600)" text-anchor="middle">OK</text>
  </g>
  <!-- forward flow -->
  <g fill="none" stroke="currentColor" stroke-width="1.8">
    <line x1="164" y1="134" x2="216" y2="134" marker-end="url(#sc-arrow)"/>
    <line x1="370" y1="134" x2="422" y2="134" marker-end="url(#sc-arrow)"/>
    <line x1="596" y1="134" x2="648" y2="134" marker-end="url(#sc-arrow)"/>
    <line x1="796" y1="134" x2="822" y2="134" marker-end="url(#sc-arrow)"/>
  </g>
  <g fill="var(--c-text-soft)" font-size="9.5" text-anchor="middle">
    <text x="190" y="124" text-anchor="middle">pass</text>
    <text x="396" y="124" text-anchor="middle">pass</text>
    <text x="622" y="124" text-anchor="middle">pass</text>
  </g>
  <!-- rejection branch -->
  <g fill="none" stroke="var(--c-amber)" stroke-width="1.8" stroke-dasharray="6 4">
    <path d="M296 170 L296 252" marker-end="url(#sc-arrow-rej)"/>
    <path d="M512 184 L512 252" marker-end="url(#sc-arrow-rej)"/>
  </g>
  <g fill="var(--c-amber-text)" font-size="9.5" text-anchor="middle">
    <text x="296" y="206" text-anchor="middle">fail</text>
    <text x="512" y="206" text-anchor="middle">deny</text>
  </g>
  <!-- 409 outcome -->
  <g text-anchor="middle">
    <rect x="252" y="254" width="304" height="58" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="404" y="280" font-size="12.5" font-weight="700" fill="var(--c-amber-text)" text-anchor="middle">409 Conflict &#8212; manifest rejected</text>
    <text x="404" y="299" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">never published; no catalog entry, no reconciliation debt</text>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Constraint |
|-------------|--------------------|
| Manifest format | YAML conforming to the `spatial_scope` JSON Schema; one manifest per product version |
| Policy engine | OPA 0.60+ run in stateless mode (`opa eval`) with explicit input binding |
| CLI tools | `opa`, `jq`, `gdalinfo`, `ogr2ogr` (GDAL 3.6+), `python3` with `jsonschema` |
| Storage CRS | Canonical geometry in a declared projected CRS (e.g. `EPSG:32633`); never auto-projected to `EPSG:4326` at ingest |
| Access roles | `Data Steward` (corrects manifests), `Platform Engineer` (re-runs ingestion), `Domain Architect` (approves extent changes) |
| Env vars | `REGISTRY_ENDPOINT`, `POLICY_BUNDLE_PATH`, `SCHEMA_PATH`, `DOMAIN_OWNER` |

## Step-by-Step Implementation

### 1. Author the declarative manifest

Each spatial product declares a `spatial_scope` block that bounds it to a single domain's operational envelope. Treat this block as the authoritative dependency contract: the registry rejects any asset whose physical headers disagree with the declared values.

```yaml
product_id: "urban-canopy-coverage-v2"
domain_owner: "environmental-analytics"
spatial_scope:
  crs: "EPSG:32633"
  bounding_box: [10.5, 45.2, 12.1, 46.8]
  resolution_meters: 1.0
  temporal_cadence: "P1Y"
  allowed_formats: ["GeoParquet", "Cloud-Optimized GeoTIFF"]
```

Verify the file parses and carries every required key before submission:

```bash
python3 -c "import sys,yaml; d=yaml.safe_load(open('manifest.yaml')); \
  assert {'crs','bounding_box','resolution_meters'} <= d['spatial_scope'].keys()" \
  && echo "manifest keys OK"
```

### 2. Validate the manifest against a strict JSON Schema

Schema validation is the cheapest gate and must run first — in a pre-commit hook and again in CI — so structural drift never reaches the policy engine. Field semantics here stay synchronised with [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/), so a manifest that validates also indexes cleanly into the catalog.

```bash
python3 -c "import json,yaml,jsonschema; \
  jsonschema.validate(yaml.safe_load(open('manifest.yaml')), json.load(open('spatial_scope.schema.json')))" \
  && echo "schema valid"
```

Idempotency requirement: treat the manifest as a declarative state file. Re-submitting an identical payload must return `200 OK` without mutating lineage graphs or triggering a redundant reprojection job. Submission scripts therefore key on the manifest content hash, not on a wall-clock timestamp.

### 3. Enforce containment with an OPA/Rego policy

The registry evaluates the manifest against a Rego policy before committing any metadata to the catalog. The policy enforces strict containment — preventing extent bleed into adjacent domains and rejecting non-conforming CRS definitions — and is version-controlled alongside the infrastructure code it gates.

<svg viewBox="-11.7 -11.7 534.48 291.4" role="img" aria-labelledby="scope-layers-t scope-layers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="scope-layers-t">Where each scoping rule is enforced, and why the order cannot be rearranged</title><desc id="scope-layers-d">Four enforcement layers stacked from the bottom up in evaluation order. JSON Schema validates the manifest structure and needs nothing else. The Rego containment policy checks the declared extent against the domain perimeter and needs the domain definition. Jurisdictional policy checks residency and resolution limits and needs policy data. Registry overlap sits at the top and needs every other registered product, which is why it cannot be evaluated earlier and why it is the layer most often missing from an implementation.</desc><rect x="-11.7" y="-11.7" width="534.48" height="291.4" fill="var(--c-bg)"/><rect x="0" y="0" width="400" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-danger)" font-weight="700">Registry overlap</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">no two products claim one region</text><line x1="408" y1="29" x2="426" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="32.5" font-size="9.6" fill="var(--c-text-soft)">needs the registry</text><rect x="0" y="70" width="400" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">Jurisdictional policy</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">residency, resolution ceiling</text><line x1="408" y1="99" x2="426" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="102.5" font-size="9.6" fill="var(--c-text-soft)">needs policy data</text><rect x="0" y="140" width="400" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">Containment (Rego)</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">extent inside the perimeter</text><line x1="408" y1="169" x2="426" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="172.5" font-size="9.6" fill="var(--c-text-soft)">needs the domain</text><rect x="0" y="210" width="400" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="16" y="236" font-size="12.8" fill="var(--c-text-soft)" font-weight="700">JSON Schema</text><text x="16" y="253" font-size="9.2" fill="var(--c-text-soft)">manifest structure, strict</text><line x1="408" y1="239" x2="426" y2="239" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="432" y="242.5" font-size="9.6" fill="var(--c-text-soft)">needs nothing</text></svg>


```rego
package spatial_scoping

import rego.v1

default allow = false

allow if {
  input.spatial_scope.crs == "EPSG:32633"
  bbox := input.spatial_scope.bounding_box
  bbox[0] >= 10.0
  bbox[1] >= 45.0
  bbox[2] <= 13.0
  bbox[3] <= 47.0
  input.spatial_scope.resolution_meters <= 2.0
}
```

Evaluate the policy with no side effects by running OPA statelessly with explicit input binding:

```bash
opa eval \
  -i manifest.yaml \
  -d policy.rego \
  "data.spatial_scoping.allow" \
  --format pretty \
  --strict
```

For advanced Rego syntax and CI/CD integration patterns, reference the official [Open Policy Agent Documentation](https://www.openpolicyagent.org/docs/latest/policy-reference/). This layer operationalises [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) by treating spatial boundaries as immutable product features rather than mutable metadata annotations.

### 4. Gate publication at the registry ingestion edge

Wire schema validation and policy evaluation into the ingestion endpoint so a failing manifest is rejected at publication time rather than reconciled after the fact. The combined gate returns `409 Conflict` on any violation and emits a structured log line the runbook below consumes.

<svg viewBox="-1.7 -11.7 687.62 292.9" role="img" aria-labelledby="scope-idem-t scope-idem-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="scope-idem-t">What makes a repeated manifest submission safe to retry</title><desc id="scope-idem-d">A domain submits a manifest carrying an idempotency key derived from its content. The registry looks the key up, finds no prior submission, evaluates the policy gates, and records the admission against the key. When the same submission is retried after a network timeout, the key is identical, the registry finds the recorded admission, and returns the original result without re-evaluating policy or writing a second registry entry. The retry is therefore free and cannot produce a duplicate product, which is what allows the submitting pipeline to retry blindly.</desc><defs><marker id="scope-idem-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="scope-idem-a-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-violet)"/></marker><marker id="scope-idem-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="scope-idem-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-1.7" y="-11.7" width="687.62" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="208.07" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="114.04" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Domain</text><line x1="114.04" y1="44" x2="114.04" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="238.07" y="0" width="208.07" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="342.11" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Registry edge</text><line x1="342.11" y1="44" x2="342.11" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="466.15" y="0" width="208.07" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="570.18" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Policy engine</text><line x1="570.18" y1="44" x2="570.18" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="118.04" y1="62" x2="338.11" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#scope-idem-a-brand)"/><text x="228.07" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">submit + idempotency key</text><line x1="346.11" y1="102" x2="566.18" y2="102" stroke="var(--c-violet)" stroke-width="1.7" fill="none" marker-end="url(#scope-idem-a-accent)"/><text x="456.15" y="94" font-size="9.4" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">evaluate gates</text><line x1="566.18" y1="142" x2="346.11" y2="142" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#scope-idem-a-ok)"/><text x="456.15" y="134" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">admitted</text><line x1="118.04" y1="182" x2="338.11" y2="182" stroke="var(--c-amber)" stroke-width="1.7" fill="none" marker-end="url(#scope-idem-a-warn)"/><text x="228.07" y="174" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">RETRY after timeout</text><line x1="338.11" y1="222" x2="118.04" y2="222" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#scope-idem-a-ok)"/><text x="228.07" y="214" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">same key → original result, no re-evaluation</text></svg>


```bash
opa eval -i manifest.yaml -d policy.rego "data.spatial_scoping.allow" --format raw \
  | grep -q true \
  && curl -sf -X PUT "$REGISTRY_ENDPOINT/products" --data-binary @manifest.yaml \
  || { echo "policy denied — not publishing"; exit 1; }
```

## Configuration Reference

| Field | Type | Required | Constraint / Notes |
|-------|------|----------|--------------------|
| `product_id` | string | yes | Stable identity; a major CRS or resolution change requires a **new** id, not an in-place patch |
| `domain_owner` | string | yes | Must match an authorised domain in the boundary registry |
| `spatial_scope.crs` | string | yes | EPSG identifier in the domain allowlist (e.g. `EPSG:32633`); rejected if absent |
| `spatial_scope.bounding_box` | `[minx,miny,maxx,maxy]` | yes | Coordinate order and units must match the declared CRS; must lie within the domain extent |
| `spatial_scope.resolution_meters` | number | yes | Upper bound enforced by policy; finer resolutions may carry residency constraints |
| `spatial_scope.temporal_cadence` | ISO 8601 duration | no | Refresh interval, e.g. `P1Y`; feeds product freshness SLAs |
| `spatial_scope.allowed_formats` | string[] | yes | Subset of `GeoParquet`, `Cloud-Optimized GeoTIFF`; ingest rejects other encodings |

## Common Failure Modes & Fixes

**Symptom: `409 Conflict` on manifest submission.** Root cause: a `spatial_scope` value disagrees with the physical asset header — most often CRS or bounding box. Fix: extract the violation from the structured ingestion log with a deterministic `jq` filter, then correct the manifest to match the asset.

```bash
jq -r 'select(.status == 409) | {timestamp: .ts, product: .product_id, violation: .policy_failures}' \
  ingestion-pipeline.log
```

A typical violation payload:

```json
{
  "timestamp": "2024-05-12T14:22:01Z",
  "product_id": "urban-canopy-coverage-v2",
  "policy_failures": ["spatial_scope.crs_mismatch", "spatial_scope.bbox_extent_exceeded"]
}
```

**Symptom: policy rejects on `crs_mismatch` though the manifest looks correct.** Root cause: legacy shapefiles and rasters are frequently auto-projected to WGS84 (`EPSG:4326`) during `ogr2ogr` or `rioxarray` ingest without the manifest being updated. Fix: trace the lineage to the reprojection step and verify the physical header before trusting the manifest.

```bash
gdalinfo input.tif | grep "Coordinate System"
```

Consult the [GDAL Warp Documentation](https://gdal.org/programs/gdalwarp.html) for deterministic reprojection flags (`-s_srs`, `-t_srs`, `-r bilinear`) that guarantee idempotent raster alignment, then re-declare `crs` to the post-warp value.

**Symptom: `bbox_extent_exceeded` on coordinates that visually fall inside the domain.** Root cause: decimal degrees are being evaluated against meter-based thresholds, or the coordinate order is transposed. Fix: normalise all inputs to the declared CRS before evaluation and confirm `[minx, miny, maxx, maxy]` ordering.

**Symptom: pipeline timeout during a raster-vector join after admission.** Root cause: resolution or CRS misalignment that passed structural checks but not physical alignment. Fix: re-run ingestion with explicit `-t_srs` and `-te` (target extent) flags so the join operands share a CRS and grid.

**Symptom: cross-domain extent bleed detected in production.** Root cause: a domain extent was widened without a boundary renegotiation. Fix: freeze affected downstream consumer pipelines, run a formal impact assessment, and treat the change as a new product version. The escalation path below assigns each tier an owner.

| Severity | Symptom | Resolution path | Owner |
|----------|---------|-----------------|-------|
| L1 | `409 Conflict` on submission | Correct `spatial_scope` to match physical headers | Data Steward |
| L2 | Pipeline timeout on raster-vector join | Re-run ingest with explicit `-t_srs` / `-te`; verify resolution | Platform Engineer |
| L3 | Cross-domain extent bleed in production | Renegotiate domain boundary; freeze consumer pipelines | Domain Architect |

## FAQ

### Why enforce scoping at ingestion instead of in a downstream catalog check?

A centralized catalog validates *after* an asset is already published, which creates reconciliation debt and lets a non-conforming product be read before anyone notices. Evaluating the JSON Schema and Rego policy at the ingestion edge makes the boundary an admission gate: a manifest that violates its CRS, extent, or resolution declaration never becomes visible, so there is no drift to reconcile later.

### How do I change a product's CRS or resolution without breaking consumers?

Do not patch the existing `product_id` in place. A major CRS or resolution change is a contract break, so mint a new product id and let the old version deprecate through [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/). Version bumps within the same id must preserve a backward-compatible spatial envelope and pass a downstream join-compatibility check before promotion.

### What makes the submission idempotent?

The manifest is treated as declarative state and keyed on its content hash. Re-submitting an identical payload returns `200 OK` without mutating lineage or triggering a reprojection, and OPA is run statelessly with explicit input binding so policy evaluation has no side effects. Retries therefore collapse to the same result instead of accumulating duplicate jobs.

### My manifest passes schema validation but the policy still denies it — why?

Schema validation only proves the manifest is structurally well-formed. The Rego policy enforces semantic containment: the CRS must be in the domain allowlist, the bounding box must sit inside the domain extent, and the resolution must clear its ceiling. Run `opa eval ... --explain=full` to trace exactly which rule failed.

### Where do jurisdictional limits like sub-metre imagery attach?

To the `resolution_meters` field. A restricted product cannot be admitted at a resolution finer than policy allows regardless of consumer role, so the resolution gate doubles as a residency and export control evaluated in the same policy path that enforces extent.

### Can a manifest be validated in isolation, or does it need the rest of the registry?

It needs the registry, and this is the most common gap in a scoping implementation. Schema validation and containment policy both operate on a single manifest, and both will happily approve an extent that overlaps a neighbouring domain's declared coverage. An overlap is not a cosmetic problem: because the extent is what resolves ownership, two domains claiming the same region make routing non-deterministic — which one answers depends on evaluation order, and the answer can change between deployments. Add a registry-wide overlap check as a distinct gate after the per-manifest ones, treat any intersection with another product's declared extent as a rejection rather than a warning, and return the conflicting product identifier in the error so the submitter knows who to talk to.

## Related

- Up to the parent reference: [Scoping Rules for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/scoping-rules-for-spatial-products/) — the gate specification this implementation detail belongs to
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) — defines the extent each scoping rule enforces
- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — the index admitted manifests are written into
- [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) — the state machine a scoped product advances through

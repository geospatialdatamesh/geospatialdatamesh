# Hybrid Topologies for Authoritative Registers

Some spatial datasets cannot be federated, and pretending otherwise is how a mesh transition acquires a legal problem. A cadastre, a national address file, an official flood map — these frequently carry a statutory requirement that exactly one custodian holds exactly one copy with one audit trail. The workable answer is not to exempt them from the mesh but to keep the register central and expose it as one domain's product like any other. This guide builds that hybrid: a single-custodian register with a mesh-conformant output port, versioned contract and published SLO. It is the exception case named in [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | PostGIS ≥ 3.3, the platform CLI, an audit log store | The register's write path stays unchanged |
| Constraint | A stated single-custodian obligation | Hybrid is for statutory cases, not preference |
| Register | An existing authoritative store with its own write controls | The mesh does not take over writes |
| Access roles | Register custodian retains write; mesh grants read | The split is the whole design |
| Environment | `REGISTER_DSN`, `PRODUCT` | Exported before running |

## Step-by-Step Implementation

### 1. Draw the line between the register and the product

The register is the authoritative store and its write path is untouched. The product is a read-only, contracted projection of it that the mesh routes to.

```yaml
# register-product.yaml — the register exposed as one domain's product.
apiVersion: mesh.geospatial/v1
kind: SpatialProduct
metadata:
  domain: cadastre
  name: parcels_authoritative
  owner: team-land-registry           # the statutory custodian, unchanged
spec:
  storage:
    class: external                   # the mesh does NOT provision this store
    connection: "register://land-registry/parcels"
    crs: "EPSG:4326"
  write_path: custodian_only          # the mesh never writes here
  ports:
    - type: features                  # read-only projection
    - type: snapshot
      format: geoparquet
      cadence: P1D
  slo:
    availability: 0.9995
    latency_p95_ms: 400
    freshness: P1D
  access:
    principals: ["*/read"]            # broad read, no write principal exists
    spatialScope: extent
  audit:
    retention: P30Y                   # the register's obligation, not the platform's
    fields: [caller, extent, version, timestamp]
```

<svg viewBox="-11.7 -11.7 600.86 291.4" role="img" aria-labelledby="hyb-split-t hyb-split-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="hyb-split-t">Where the register ends and the mesh product begins</title><desc id="hyb-split-d">Four layers read bottom to top. The register internal store and its statutory write path are untouched by the mesh. A published view projects only the contract columns, which is what lets the register evolve internally without breaking consumers. The mesh read port exposes that view as an ordinary product with a contract and an SLO. Routing and policy treat it exactly like any other product. The annotations record what each layer must not do, with the write path the one that carries the statutory obligation.</desc><rect x="-11.7" y="-11.7" width="600.86" height="291.4" fill="var(--c-bg)"/><rect x="0" y="0" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-green-text)" font-weight="700">Routing &amp; policy</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">ordinary path, no special case</text><line x1="438" y1="29" x2="456" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="32.5" font-size="9.6" fill="var(--c-text-soft)">an exception here spreads</text><rect x="0" y="70" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">Mesh read port</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">contract + SLO</text><line x1="438" y1="99" x2="456" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="102.5" font-size="9.6" fill="var(--c-text-soft)">read-only, always</text><rect x="0" y="140" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">Published view</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">contract columns only</text><line x1="438" y1="169" x2="456" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="172.5" font-size="9.6" fill="var(--c-text-soft)">no internal columns</text><rect x="0" y="210" width="430" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="16" y="236" font-size="12.8" fill="var(--c-danger)" font-weight="700">Register store</text><text x="16" y="253" font-size="9.2" fill="var(--c-text-soft)">custodian write path</text><line x1="438" y1="239" x2="456" y2="239" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="462" y="242.5" font-size="9.6" fill="var(--c-text-soft)">the mesh never writes</text></svg>


**Verify** the mesh holds no write capability against the register — the single most important assertion in the design:

```bash
mesh-platform describe --product "$PRODUCT" | jq '.write_principals'
# expected: []  — an empty write principal set, enforced rather than documented.
psql "$REGISTER_DSN" -c "\du mesh_reader" | grep -q 'Cannot login\|NOSUPERUSER'
```

### 2. Project the register into a contracted read port

The projection is where the register's internal schema stops and the published contract begins, which is what lets the register evolve internally without breaking consumers.

```sql
-- published_view.sql — the contract surface, not the register's internals.
CREATE OR REPLACE VIEW published.parcels_authoritative AS
SELECT
    r.parcel_uid                                   AS parcel_ref,
    -- The register stores in a national grid; the contract publishes EPSG:4326.
    ST_Transform(r.geom, 4326)                     AS geom,
    r.owner_reference,
    r.tenure_type,
    r.registered_on,
    -- Internal columns deliberately absent: workflow state, staff annotations,
    -- pending-application flags. The boundary is what makes the register evolvable.
    r.register_version                             AS source_version
FROM registry_internal.parcels r
WHERE r.status = 'registered';       -- pending applications are not authoritative

-- Read-only, and grants are explicit rather than inherited.
REVOKE ALL ON published.parcels_authoritative FROM PUBLIC;
GRANT SELECT ON published.parcels_authoritative TO mesh_reader;
```

**Verify** that no internal column leaked into the published view, which is the failure that couples every consumer to the register's workflow:

```bash
psql "$REGISTER_DSN" -c "\d+ published.parcels_authoritative" \
  | awk '/^ /{print $1}' | grep -E 'workflow|pending|staff|internal' \
  && echo "LEAK: internal column exposed" || echo "projection is clean"
```

### 3. Route to it exactly like any other domain product

The routing plane must not special-case the register, or the hybrid becomes an exception that every future change has to remember.

```bash
# Register the coverage so the routing plane resolves it normally.
mesh-platform register --manifest register-product.yaml
mesh-platform check-overlap --product "$PRODUCT"

# A consumer request goes through the ordinary path: identity, contract, residency,
# domain resolution, SLA tier, quota. Nothing about the register is special here.
curl -sS -H "x-spatial-domain: cadastre" \
     -H "x-spatial-crs: EPSG:4326" \
     "https://api.internal/collections/parcels_authoritative/items?bbox=-1,50,1,52&limit=5" \
  | jq '.features | length'
```

<svg viewBox="-11.7 -12 537.34 224.9" role="img" aria-labelledby="hyb-request-t hyb-request-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="hyb-request-t">A request to the register takes the ordinary routing path</title><desc id="hyb-request-d">A consumer request for register data passes the same gates as any other product: identity, contract, residency, domain resolution, and quota. It reaches the published read-only view rather than the register internal store. Nothing in the path special-cases the register, which is the point — an exception in routing survives every refactor and is forgotten by whoever inherits it. The rail records what a bespoke integration bypasses: every one of those gates, and the audit record they produce.</desc><defs><marker id="hyb-request-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="hyb-request-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="537.34" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="130.36" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="65.18" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Ordinary gates</text><text x="65.18" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">identity · contract · quota</text><rect x="192.22" y="0" width="118.82" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="251.63" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Published view</text><text x="251.63" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">contract columns</text><rect x="375.08" y="0" width="138.55" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="444.36" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Register store</text><text x="444.36" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">read-only, custodian-owned</text><line x1="134.36" y1="33" x2="188.22" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#hyb-request-a-muted)"/><text x="161.29" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">admitted</text><line x1="315.04" y1="33" x2="371.08" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#hyb-request-a-muted)"/><text x="343.06" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">projected</text><line x1="65.18" y1="66" x2="65.18" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="71.18" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">bespoke integration</text><line x1="65.18" y1="168" x2="353.17" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#hyb-request-a-warn)"/><rect x="359.17" y="135" width="154.47" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="436.4" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Bypasses every gate</text><text x="436.4" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">and the audit record too</text></svg>


### 4. Preserve the register's audit obligation through the mesh

A statutory register usually has to record who read what. The mesh's access telemetry becomes that record rather than a second, competing one.

```python
# audit_bridge.py — mesh access records satisfying the register's obligation.
def audit_record(request) -> dict:
    """Every field the register's obligation requires, sourced from the mesh's own
    zero-trust layer. One record, not two systems that will eventually disagree."""
    return {
        "caller": request.authenticated_identity,   # from mTLS, not self-asserted
        "extent_wkt": request.bbox_wkt,             # WHAT was read, not merely that
        "product_version": request.resolved_version,
        "timestamp": request.received_at,
        "response_feature_count": request.response_count,
        "register_source_version": request.upstream_version,
    }
```

<svg viewBox="-11 -11.7 484.22 267.7" role="img" aria-labelledby="hyb-obligations-t hyb-obligations-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="hyb-obligations-t">Which obligations stay with the custodian and which the mesh can carry</title><desc id="hyb-obligations-d">Five obligations against who holds each in a hybrid. Write authority and single-copy custody stay entirely with the register custodian. The audit trail can be carried by the mesh access telemetry, which records caller, extent and version in one place rather than two systems that will disagree. Access control moves to the mesh policy layer. Availability becomes a published SLO the custodian commits to. The pattern is that custody stays and the interface moves.</desc><rect x="-11" y="-11.7" width="484.22" height="267.7" fill="var(--c-bg)"/><rect x="127.4" y="0" width="167.06" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="210.93" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Held by</text><rect x="294.46" y="0" width="167.06" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="377.99" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Note</text><text x="115.4" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Write authority</text><line x1="0" y1="85" x2="461.52" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="177.9" y="55" width="66.06" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="210.93" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">custodian</text><text x="377.99" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">statutory, unchanged</text><text x="115.4" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Single-copy custody</text><line x1="0" y1="125" x2="461.52" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="177.9" y="95" width="66.06" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="210.93" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">custodian</text><text x="377.99" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">no domain may copy it</text><text x="115.4" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Audit trail</text><line x1="0" y1="165" x2="461.52" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="163.77" y="135" width="94.31" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="210.93" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">mesh telemetry</text><text x="377.99" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one record, not two</text><text x="115.4" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Access control</text><line x1="0" y1="205" x2="461.52" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="171.87" y="175" width="78.11" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="210.93" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">mesh policy</text><text x="377.99" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">per identity and extent</text><text x="115.4" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Availability SLO</text><line x1="0" y1="245" x2="461.52" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="210.93" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">custodian, published</text><text x="377.99" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">consumers can design around it</text></svg>


**Verify** the extent is captured — an audit record naming the caller and the endpoint but not the region read cannot answer the question an audit asks:

```bash
curl -sS "$AUDIT_API/records?product=$PRODUCT&limit=1" \
  | jq 'keys, (.[0] | has("extent_wkt"))'
```

## Configuration Reference

| Element | Value | Rationale |
| --- | --- | --- |
| `storage.class` | `external` | The mesh does not provision or own the register |
| `write_path` | `custodian_only` | Statutory obligation; enforced, not documented |
| Published view | Contract columns only | Lets the register evolve internally |
| Pending records | Excluded | Only registered entries are authoritative |
| Routing | Ordinary path | An exception in routing becomes an exception everywhere |
| Audit retention | The register's, not the platform's | The obligation follows the data |
| Audit fields | Include the extent | "Who read what" needs the region |

## Common Failure Modes & Fixes

**A consumer breaks when the register refactors internally.**
Root cause: the published view exposes internal columns. Fix: the view is the contract surface — publish the contract's columns and nothing else, however convenient the extra ones look.

**Two versions of the register's data exist in the mesh.**
Root cause: a domain cached or copied the register locally for performance. Fix: this is precisely what a single-custodian obligation forbids; if latency is the problem, the answer is a read replica the custodian owns, not a copy another domain owns.

**Routing special-cases the register.**
Root cause: it was onboarded before it had a manifest. Fix: register it properly; a special case in routing survives every refactor and is forgotten by whoever inherits it.

**The audit record cannot answer which parcels a caller saw.**
Root cause: only the endpoint and caller were logged. Fix: capture the requested extent and the response count; the URL is aggregated away long before the audit is asked.

**Pending applications appear in published results.**
Root cause: the view omits the status filter. Fix: filter to registered entries; a pending application is not authoritative and publishing it can have legal consequence.

## FAQ

### Is a hybrid an admission that the mesh does not work?

No — it is the mesh's ownership model applied honestly to a constraint. The mesh's claim is that domains own their products end to end and expose them through contracts; a statutory register has an owner, a product, a contract, an SLO and an audit trail, so it satisfies every one of those. What it does not do is decompose internally, and nothing in the model requires that. The genuine failure would be exempting it from contracts and routing so that consumers reach it by a private path nobody governs.

### Can the register's data be joined against mesh products?

Yes, through the ordinary federated query path, and this is one of the strongest arguments for the hybrid. Because the register is exposed as a normal product with a declared extent and CRS, a flood-risk join against it works exactly like any other cross-domain join — with pushdown, budgets and per-side provenance. A register accessed by a bespoke integration gets none of that, and every consumer builds their own.

### What if the custodian will not expose a read port at all?

Then the constraint is organisational rather than statutory, and it is worth separating the two before designing around it. A genuine legal obligation almost always concerns custody, write authority and audit — not read access, which registers typically already provide through some channel. Where the reluctance is about load or misuse, the mesh's rate limiting, quota and access policy address it more precisely than a closed door, and the audit bridge gives the custodian better visibility than they had before.

### Does the register need to meet an SLO like other products?

It should publish one, and the number should reflect what it actually delivers rather than what the mesh would like. A register with a 99.9% availability and a 400 ms p95 is a fine product; consumers can design around it once it is stated. What causes trouble is an unstated SLO, because consumers then assume the platform default and build accordingly — and the first outage is a surprise on both sides.

### Does the hybrid make the register a single point of failure for the mesh?

It makes it a single point of failure for products that depend on it, which was already true before the mesh existed. What the hybrid changes is that the dependency is now visible: the register is a named product with a published SLO and its consumers are enumerable from access telemetry, so the blast radius of an outage can be stated rather than guessed. That visibility is what lets consumers decide whether to cache a read-only projection for resilience, and lets the custodian size their availability commitment against what actually depends on it.

## Related

- [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/) — the parent topic and when centralization is right
- [Migrating from Monolithic GIS to Data Mesh](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/migrating-from-monolithic-gis-to-data-mesh/) — the migration this pattern sits inside
- [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) — the identity layer the audit bridge draws on

# STAC vs ISO 19115 for Mesh Catalogs

The two metadata standards are not alternatives so much as answers to different questions: one describes an artifact well enough for a machine to fetch it, the other describes a dataset well enough for an institution to be accountable for it. A federated mesh needs both, and choosing one exclusively produces either a catalog nobody can query programmatically or one no regulator will accept. This guide sets out what each covers, where they overlap, and how to publish one authoritative record that satisfies both. It is a format decision within [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/), inside [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | `python3` ≥ 3.11, `pystac`, `xmllint`, the catalog API | Both formats validate mechanically |
| CRS convention | Extents normalized to `EPSG:4326` for indexing | Both standards expect geographic bounds |
| Source of truth | The product manifest | Both records are generated, never hand-edited |
| Access roles | `gis-data-steward` (institutional fields), `domain-owner` (technical) | The split follows the standards |
| Environment | `CATALOG_API`, `PRODUCT` | Exported before running |

## Step-by-Step Implementation

### 1. Understand what each standard is actually for

| Concern | STAC | ISO 19115 |
| --- | --- | --- |
| Unit described | An asset — a scene, a tile set, a file | A dataset or series |
| Primary reader | A machine fetching data | An institution or regulator |
| Spatial extent | GeoJSON geometry + bbox | `EX_GeographicBoundingBox` |
| Temporal | `datetime` or an interval | `EX_TemporalExtent` |
| Asset links | First-class `assets` with roles and media types | `MD_DigitalTransferOptions`, weaker |
| Lineage | Via extensions | `LI_Lineage`, first-class and detailed |
| Custodianship | Not modelled | `CI_ResponsibleParty`, required |
| Constraints | Not modelled | `MD_LegalConstraints`, first-class |
| Query | STAC API, spatial and temporal | CSW, richer text and thesaurus search |
| Extensibility | Extensions, widely used | Profiles, heavyweight |

The pattern is clear enough to act on: STAC answers *where is the data and how do I fetch it*; ISO answers *who is responsible for it, how was it produced, and what may I do with it*.

<svg viewBox="-11 -11.7 419.06 307.7" role="img" aria-labelledby="std-split-t std-split-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="std-split-t">What each standard models as first-class, and what it has no place for</title><desc id="std-split-d">Six concerns against how each standard handles them. STAC models asset links with roles and media types as first-class and has no model for custodianship or legal constraints. ISO 19115 models lineage, responsible party and constraints as first-class and handles asset links weakly. Spatial and temporal extent are first-class in both. The pattern is that STAC answers where the data is and how to fetch it, while ISO answers who is responsible for it and what may be done with it.</desc><rect x="-11" y="-11.7" width="419.06" height="307.7" fill="var(--c-bg)"/><rect x="132.36" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="198.36" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">STAC</text><rect x="264.36" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="330.36" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">ISO 19115</text><text x="120.36" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Asset links</text><line x1="0" y1="85" x2="396.36" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="163.98" y="55" width="68.76" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="198.36" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">first-class</text><rect x="309.43" y="55" width="41.85" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="330.36" y="69.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">weak</text><text x="120.36" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Spatial extent</text><line x1="0" y1="125" x2="396.36" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="163.98" y="95" width="68.76" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="198.36" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">first-class</text><rect x="295.98" y="95" width="68.76" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="330.36" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">first-class</text><text x="120.36" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Lineage detail</text><line x1="0" y1="165" x2="396.36" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="156.4" y="135" width="83.93" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="198.36" y="149.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">via extension</text><rect x="295.98" y="135" width="68.76" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="330.36" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">first-class</text><text x="120.36" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Responsible party</text><line x1="0" y1="205" x2="396.36" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="157.54" y="175" width="81.64" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="198.36" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">not modelled</text><rect x="301.28" y="175" width="58.16" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="330.36" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">required</text><text x="120.36" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Legal constraints</text><line x1="0" y1="245" x2="396.36" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="157.54" y="215" width="81.64" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="198.36" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">not modelled</text><rect x="295.98" y="215" width="68.76" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="330.36" y="229.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">first-class</text><text x="120.36" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Programmatic search</text><line x1="0" y1="285" x2="396.36" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="164.45" y="255" width="67.82" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="198.36" y="269.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">STAC API</text><text x="330.36" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">CSW</text></svg>


### 2. Generate both from the manifest, never author either by hand

```python
# catalog_records.py — one source of truth, two published representations.
import json


def stac_item(manifest: dict, artifact: dict) -> dict:
    """The machine-facing record. Assets carry roles and media types so a client
    can pick the right one without a human reading the description."""
    m, s = manifest["metadata"], manifest["spec"]
    return {
        "stac_version": "1.0.0",
        "type": "Feature",
        "id": f"{m['domain']}-{m['name']}-{artifact['version']}",
        "collection": f"{m['domain']}-{m['name']}",
        "geometry": artifact["coverage_geojson"],
        "bbox": artifact["bbox_4326"],
        "properties": {
            "datetime": artifact["materialized_at"],
            "proj:code": s["storage"]["crs"],
            "gsd": artifact.get("resolution_m"),
            # Quality travels with the record, so fitness is visible at discovery.
            "mesh:positional_accuracy_rmse_m": artifact["quality"].get("rmse_m"),
            "mesh:geometry_validity_rate": artifact["quality"].get("validity_rate"),
        },
        "assets": {
            "tiles": {"href": artifact["tiles_url"], "type": "application/vnd.mapbox-vector-tile",
                      "roles": ["data", "visual"]},
            "snapshot": {"href": artifact["snapshot_url"], "type": "application/vnd.apache.parquet",
                         "roles": ["data"]},
        },
        "links": [{"rel": "license", "href": artifact["license_url"]}],
    }


def iso_fields(manifest: dict, artifact: dict) -> dict:
    """The institution-facing record. Everything here has an accountable party."""
    return {
        "fileIdentifier": f"{manifest['metadata']['domain']}.{manifest['metadata']['name']}",
        "responsibleParty": {"organisation": manifest["metadata"]["owner"], "role": "custodian"},
        "lineage": {
            "statement": artifact["lineage_statement"],
            "processStep": [
                {"description": f"reprojected {artifact['source_crs']} -> "
                                f"{manifest['spec']['storage']['crs']}",
                 "rationale": artifact["transformation_pipeline"]},
                {"description": "topology validated", "rationale": "ST_IsValid, blocking gate"},
            ],
        },
        "legalConstraints": artifact["constraints"],
        "spatialResolution": artifact.get("resolution_m"),
        "referenceSystem": manifest["spec"]["storage"]["crs"],
    }
```

**Verify** both records validate and agree on the facts they share:

```bash
python3 -c "
import json, catalog_records, pystac
item = pystac.Item.from_dict(json.load(open('/tmp/stac_item.json')))
item.validate(); print('STAC valid')"
xmllint --noout --schema gmd.xsd /tmp/iso_record.xml && echo "ISO valid"

# The shared facts must match: extent, CRS, resolution.
diff <(jq -c '.bbox' /tmp/stac_item.json) <(xmllint --xpath '//gmd:EX_GeographicBoundingBox' /tmp/iso_record.xml)
```

### 3. Publish one and derive the other

Publishing both as independently maintained records guarantees they diverge. Pick the one your primary consumers query and derive the other on demand.

```bash
# STAC is the served record for a mesh whose consumers are machines; the ISO record
# is generated on request for institutional reporting, from the same manifest.
curl -sS -X PUT "$CATALOG_API/products/$PRODUCT/stac" \
  -H 'content-type: application/geo+json' --data-binary @/tmp/stac_item.json

curl -sS "$CATALOG_API/products/$PRODUCT/iso19115" -H 'accept: application/xml' \
  | xmllint --format - | head -20
```

<svg viewBox="-11.7 -12 527.46 224.9" role="img" aria-labelledby="std-generate-t std-generate-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="std-generate-t">One manifest, two representations, and the divergence that generation prevents</title><desc id="std-generate-d">The product manifest is the single source of truth. A generator emits the STAC item, which is the served record because services query it, and generates the ISO record on demand for institutional reporting. Both derive from the same fields, so they cannot disagree about extent, CRS or resolution. The rail records the alternative: two independently authored records, which diverge within two releases and leave nobody able to say which is correct.</desc><defs><marker id="std-generate-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="std-generate-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="527.46" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="132.2" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="66.1" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Product manifest</text><text x="66.1" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">source of truth</text><rect x="198.34" y="0" width="123.28" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="259.98" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">STAC item</text><text x="259.98" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">served, machine-facing</text><rect x="387.76" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="2"/><text x="445.76" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">ISO record</text><text x="445.76" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">on demand</text><line x1="136.2" y1="33" x2="194.34" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#std-generate-a-muted)"/><text x="165.27" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">generated</text><line x1="325.62" y1="33" x2="383.76" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#std-generate-a-muted)"/><text x="354.69" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">generated</text><line x1="66.1" y1="66" x2="66.1" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="72.1" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">authored independently</text><line x1="66.1" y1="168" x2="314.28" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#std-generate-a-warn)"/><rect x="320.28" y="135" width="183.48" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="412.02" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Two records that disagree</text><text x="412.02" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">within two releases</text></svg>


### 4. Wire discovery to the standard consumers actually use

```bash
# STAC API search: spatial, temporal, and quality-aware in one query.
curl -sS -X POST "$CATALOG_API/search" -H 'content-type: application/json' -d '{
  "bbox": [-1, 50, 1, 52],
  "datetime": "2026-01-01T00:00:00Z/..",
  "query": {"mesh:positional_accuracy_rmse_m": {"lt": 2.0}},
  "limit": 20
}' | jq -r '.features[] | "\(.id)  rmse=\(.properties["mesh:positional_accuracy_rmse_m"])m"'
```

<svg viewBox="-1.7 -11.7 485.85 252.9" role="img" aria-labelledby="std-discovery-t std-discovery-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="std-discovery-t">Fitness-aware discovery in one query, because quality is mirrored into the record</title><desc id="std-discovery-d">A consumer issues one STAC API search combining a bounding box, a time interval and a maximum positional accuracy. The catalog matches the spatial and temporal filters and applies the accuracy property, returning only products fit for the consumer purpose. The final exchange records the alternative when quality lives in a separate endpoint: the consumer retrieves candidates, fetches quality for each, and filters client-side — several round trips for what should be one query.</desc><defs><marker id="std-discovery-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="std-discovery-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="std-discovery-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker><marker id="std-discovery-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="485.85" height="252.9" fill="var(--c-bg)"/><rect x="10" y="0" width="140.82" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="80.41" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Consumer</text><line x1="80.41" y1="44" x2="80.41" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="170.82" y="0" width="140.82" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="241.22" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">STAC API</text><line x1="241.22" y1="44" x2="241.22" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="331.63" y="0" width="140.82" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="402.04" y="24" font-size="11.2" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Quality endpoint</text><line x1="402.04" y1="44" x2="402.04" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="84.41" y1="62" x2="237.22" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#std-discovery-a-brand)"/><text x="160.82" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">bbox + datetime + rmse &lt; 2.0</text><line x1="237.22" y1="102" x2="84.41" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#std-discovery-a-ok)"/><text x="160.82" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">fit products only</text><line x1="84.41" y1="142" x2="237.22" y2="142" stroke="var(--c-amber)" stroke-width="1.7" fill="none" marker-end="url(#std-discovery-a-warn)"/><text x="160.82" y="134" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">without mirroring: candidates</text><line x1="84.41" y1="182" x2="398.04" y2="182" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#std-discovery-a-bad)"/><text x="241.22" y="174" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">fetch quality per candidate</text><text x="241.22" y="196" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">N round trips</text></svg>


## Configuration Reference

| Decision | Choose STAC when | Choose ISO when |
| --- | --- | --- |
| Primary consumer | Services and pipelines | Institutions and regulators |
| Discovery pattern | Spatial/temporal search | Thesaurus and text search |
| Lineage depth | A statement suffices | Process steps are required |
| Custodianship | Implicit in domain ownership | Must be a named responsible party |
| Constraints | Handled by access policy | Must be in the metadata record |
| Extension effort | Low — extensions are routine | High — profiles are heavyweight |
| Recommendation | Serve STAC | Generate ISO on demand |

## Common Failure Modes & Fixes

**The two records disagree about the extent.**
Root cause: both hand-maintained. Fix: generate both from the manifest; a record authored twice will diverge, invariably within two releases.

**ISO validation fails on a required responsible party.**
Root cause: the mesh models ownership as a domain rather than a named organisation, which ISO does not accept. Fix: map the owning team to an organisation identity in the generator; the mapping belongs in the domain registration, not in each record.

**STAC search returns nothing despite matching data.**
Root cause: the item's geometry is in a projected CRS. STAC requires `EPSG:4326` for `geometry` and `bbox` regardless of the asset's own CRS. Fix: normalize at generation; keep the native CRS in `proj:code`.

**Quality metrics are absent from discovery.**
Root cause: they live in a separate quality endpoint, so a consumer cannot filter on fitness while searching. Fix: mirror the key indicators into STAC properties under a namespaced prefix, as above.

**An ISO record is required and takes a week to produce.**
Root cause: it is being authored rather than generated. Fix: generation from the manifest turns a week into a request; the fields ISO needs and the mesh does not — custodian, constraints, lineage statement — belong in the manifest so they exist before they are asked for.

## FAQ

### Can a mesh get away with STAC alone?

For technical consumers, comfortably. For an estate with regulatory obligations, no — and the gap is not cosmetic. ISO models custodianship, legal constraints and detailed lineage as first-class required elements precisely because those are what an institution is accountable for, and STAC has no equivalent because it was designed for a different job. The workable position is that STAC is the served record because it is what services query, and the ISO record is generated on demand from the same manifest whenever an institutional obligation calls for it.

### Which should the routing plane read?

Neither, directly. The routing plane resolves ownership from the product registry's declared coverage, which is a smaller and more tightly controlled thing than either catalog record — it needs an extent, a layer, and a domain, evaluated cheaply on every request. Catalog records are for discovery by humans and by consumers choosing a product; making routing depend on a full metadata document puts a large parse on the hot path for no benefit.

### How do the quality indicators fit?

Under a namespaced STAC property prefix, mirrored from the product's quality block. The value of putting them there rather than leaving them in a separate endpoint is that discovery becomes fitness-aware: a consumer can search for products covering their extent *with accuracy better than two metres* in one query, instead of retrieving candidates and then fetching quality for each. ISO carries the same information in its data-quality section, generated from the same source.

### Does adopting both double the maintenance?

Only if both are authored. Generated from one manifest, the marginal cost of the second representation is the generator itself, which is written once and then produces records that cannot disagree. The genuine cost is that the manifest must carry the union of both standards' required fields — custodian, constraints, lineage statement — which is a handful of extra fields at domain registration and is worth having regardless.

### How do the two standards handle a product with many versions?

Differently, and the difference is worth planning around. STAC models an item per artifact within a collection, so a versioned product maps naturally onto a collection whose items are its materializations — discovery by extent and time works without any extension. ISO models a dataset or a series, and version history sits inside the record rather than as separate records, which suits an institutional view of "this dataset, its lineage and its custodian" and suits programmatic version selection badly. Serving STAC for discovery and generating ISO per published version keeps both honest.

### Should the catalog record link back to the charter?

Yes, and it is the cheapest usability improvement available. A consumer discovering a product through a spatial search has found something that matches their extent and their accuracy requirement, and still does not know whether it is *for* their use case — which is exactly what the charter's purpose and exclusions answer. A link from the catalog record to the charter turns a discovery result into a decision, and it costs one field.

## Related

- [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/) — the parent topic and the extent-precision rules
- [Best Practices for Spatial Metadata Catalogs](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/best-practices-for-spatial-metadata-catalogs/) — the ingestion gate both records are generated behind
- [Spatial Data Quality and Validation Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-data-quality-and-validation-standards/) — the indicators mirrored into discovery

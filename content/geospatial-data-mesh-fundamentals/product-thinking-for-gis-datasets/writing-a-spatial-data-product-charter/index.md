# Writing a Spatial Data Product Charter

A charter is the one-page answer to "what is this product, who is it for, and what does it promise" — written before the first pipeline runs, because every later decision refers back to it. Without one, a spatial dataset accumulates consumers it was never designed for, an SLO chosen by whoever set up the alert, and a resolution nobody can justify. This guide writes a charter that is short enough to be read and specific enough to settle arguments, and shows how each clause turns into something enforced. It gives the product model in [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) a concrete artifact, within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | A text editor and the registry API | The charter is versioned with the product |
| Inputs | At least one named consumer with a stated need | A product with no named consumer is a dataset |
| Measurements | Baseline availability, latency and freshness | Set SLOs from observation, not aspiration |
| Access roles | `domain-owner` authors; consumers review | A charter written without consumers will be wrong |
| Environment | `CATALOG_API`, `PRODUCT` | Exported before running |

## Step-by-Step Implementation

### 1. Write the charter itself

One page, seven clauses. Anything longer stops being read, which makes it stop being true.

```yaml
# charter.yaml — the whole thing. Versioned alongside the contract.
product: cadastral/parcels
owner: team-cadastral
status: Production

purpose: >
  The authoritative geometry and ownership reference for land parcels within the
  national extent, for services that must know where a parcel boundary is and who
  holds it. It is NOT a planning-constraint layer and NOT a valuation source.

consumers:
  - name: logistics/router
    need: "parcel boundaries to 2 m, refreshed within a week"
    access: tiles
  - name: planning/reporting
    need: "ownership attributes, point-in-time reproducible"
    access: snapshot
  - name: public/portal
    need: "boundaries for display only"
    access: tiles

not_for:
  - "Sub-metre engineering survey — use the survey-grade product"
  - "Historic ownership research beyond the 7-year retention"

promises:
  crs: "EPSG:4326"
  resolution: "positional accuracy RMSE < 2.0 m against control:national-geodetic-2024"
  cadence: P90D
  availability: 0.999
  latency_p95_ms: 300
  retention: P7Y

boundaries:
  extent: "national"
  authoritative_for: ["parcel geometry", "ownership reference"]
  defers_to:
    - product: "hydrology/flood_extents"
      for: "flood risk"

review: P180D
```

<svg viewBox="-11.7 -11.7 587.98 501.4" role="img" aria-labelledby="charter-clauses-t charter-clauses-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="charter-clauses-t">Seven clauses, and what each one settles</title><desc id="charter-clauses-d">Seven charter clauses read bottom to top with the argument each one settles. Status governs how tightly the SLO is enforced. Review cadence keeps the charter true. Boundaries settle which product is authoritative for a question. Promises become enforced SLOs and published measurements. Exclusions prevent the misuse that generates most support load. Consumers make the product a product rather than a dataset. Purpose answers, in one sentence, whether a consumer should be using it at all.</desc><rect x="-11.7" y="-11.7" width="587.98" height="501.4" fill="var(--c-bg)"/><rect x="0" y="0" width="420" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-text-soft)" font-weight="700">status</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">lifecycle state</text><line x1="428" y1="29" x2="446" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="32.5" font-size="9.6" fill="var(--c-text-soft)">how tightly the SLO binds</text><rect x="0" y="70" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">review</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">every 180 days</text><line x1="428" y1="99" x2="446" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="102.5" font-size="9.6" fill="var(--c-text-soft)">keeps it true</text><rect x="0" y="140" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">boundaries</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">authoritative for · defers to</text><line x1="428" y1="169" x2="446" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="172.5" font-size="9.6" fill="var(--c-text-soft)">who owns the question</text><rect x="0" y="210" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="16" y="236" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">promises</text><text x="16" y="253" font-size="9.2" fill="var(--c-text-soft)">CRS · accuracy · cadence · SLO</text><line x1="428" y1="239" x2="446" y2="239" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="242.5" font-size="9.6" fill="var(--c-text-soft)">become enforced targets</text><rect x="0" y="280" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="16" y="306" font-size="12.8" fill="var(--c-amber-text)" font-weight="700">not_for</text><text x="16" y="323" font-size="9.2" fill="var(--c-text-soft)">named exclusions</text><line x1="428" y1="309" x2="446" y2="309" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="312.5" font-size="9.6" fill="var(--c-text-soft)">prevents most misuse</text><rect x="0" y="350" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="16" y="376" font-size="12.8" fill="var(--c-green-text)" font-weight="700">consumers</text><text x="16" y="393" font-size="9.2" fill="var(--c-text-soft)">named, with needs</text><line x1="428" y1="379" x2="446" y2="379" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="382.5" font-size="9.6" fill="var(--c-text-soft)">a dataset without them</text><rect x="0" y="420" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="16" y="446" font-size="12.8" fill="var(--c-green-text)" font-weight="700">purpose</text><text x="16" y="463" font-size="9.2" fill="var(--c-text-soft)">one sentence</text><line x1="428" y1="449" x2="446" y2="449" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="452.5" font-size="9.6" fill="var(--c-text-soft)">should I use this at all</text></svg>


**Verify** every promise is measurable — a clause nobody can check is a sentiment:

```bash
python3 - <<'PY'
import yaml
c = yaml.safe_load(open("charter.yaml"))
measurable = {"crs", "resolution", "cadence", "availability", "latency_p95_ms", "retention"}
missing = measurable - set(c["promises"])
print("unmeasurable or missing promises:", missing or "none")
PY
```

### 2. Turn each promise into something enforced

A charter that is not wired to enforcement decays into documentation within two releases.

| Charter clause | Enforced by | Where |
| --- | --- | --- |
| `crs` | Blocking quality gate | Publish path |
| `resolution` | Accuracy measurement against the control set | Publish path, advisory |
| `cadence` | Freshness monitoring | Prometheus alert |
| `availability` | SLO burn-rate rules | Prometheus alert |
| `latency_p95_ms` | Latency SLI | Prometheus alert |
| `retention` | Storage lifecycle policy | Object store rules |
| `not_for` | Nothing automated | Review conversation |

<svg viewBox="-11 -11.7 425.07 307.7" role="img" aria-labelledby="charter-enforcement-t charter-enforcement-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="charter-enforcement-t">Which promises are enforced, and which rely on a conversation</title><desc id="charter-enforcement-d">Six promise clauses against what enforces each and where. CRS is enforced by the blocking quality gate on the publish path. Resolution is measured against a control set and published rather than gated. Cadence, availability and latency all become Prometheus alerts. Retention becomes an object-store lifecycle rule. Exclusions have no automated enforcement at all and rely on the review conversation, which is precisely why they belong in a document a human reads.</desc><rect x="-11" y="-11.7" width="425.07" height="307.7" fill="var(--c-bg)"/><rect x="129.6" y="0" width="136.39" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="197.8" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Enforced by</text><rect x="265.99" y="0" width="136.39" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="334.18" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Where</text><text x="117.6" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">crs</text><line x1="0" y1="85" x2="402.37" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="197.8" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">blocking quality gate</text><text x="334.18" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">publish path</text><text x="117.6" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">resolution</text><line x1="0" y1="125" x2="402.37" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="197.8" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">control-set measurement</text><text x="334.18" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">publish, advisory</text><text x="117.6" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">cadence</text><line x1="0" y1="165" x2="402.37" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="197.8" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">freshness alert</text><text x="334.18" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">Prometheus</text><text x="117.6" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">availability · latency</text><line x1="0" y1="205" x2="402.37" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="197.8" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">burn-rate rules</text><text x="334.18" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">Prometheus</text><text x="117.6" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">retention</text><line x1="0" y1="245" x2="402.37" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="197.8" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">lifecycle policy</text><text x="334.18" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">object store</text><text x="117.6" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">not_for</text><line x1="0" y1="285" x2="402.37" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="143.78" y="255" width="108.03" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.4"/><text x="197.8" y="269.5" font-size="9.8" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">nothing automated</text><text x="334.18" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">the review</text></svg>


```bash
# Generate the SLO registration from the charter rather than hand-writing it, so
# the two cannot disagree.
python3 - <<'PY' | curl -sS -X PUT "$CATALOG_API/products/$PRODUCT/slo" \
                        -H 'content-type: application/json' -d @-
import json, yaml
c = yaml.safe_load(open("charter.yaml"))["promises"]
print(json.dumps({
    "availability": c["availability"],
    "latency_p95_ms": c["latency_p95_ms"],
    "freshness": c["cadence"],
}))
PY
```

### 3. Review it against reality on a schedule

```bash
# The review compares each promise against its measured value over the period.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=avg_over_time(product:availability:ratio{product="'"$PRODUCT"'"}[180d])' \
  | jq -r '"availability measured: \(.data.result[0].value[1])"'
curl -sS "$CATALOG_API/products/$PRODUCT" \
  | jq -r '"accuracy measured: \(.quality.positional_accuracy.rmse_m) m"'
```

**Verify** the promises are neither routinely breached nor never binding — both mean the number is wrong:

<svg viewBox="-8 -32.54 627.12 186.14" role="img" aria-labelledby="charter-slo-t charter-slo-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="charter-slo-t">Reading the review: an SLO that constrains nothing was set too loosely</title><desc id="charter-slo-d">Error budget consumed over 180 days for four products, as a percentage, against the 40 percent that indicates a target set at roughly the right level. A product consuming 2 percent has an SLO that has never constrained anything and was set below what it already delivered. One at 38 percent is well calibrated. One at 71 is tight but workable. One at 104 has been breaching, which means the target is beyond what the architecture can deliver. Both extremes are findings; only the middle needs no action.</desc><rect x="-8" y="-32.54" width="627.12" height="186.14" fill="var(--c-bg)"/><text x="48.66" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">product A</text><rect x="60.66" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="60.66" y="0" width="6.67" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="470.66" y="14.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">2%</text><text x="510.47" y="14.5" font-size="9" fill="var(--c-text-soft)">constrains nothing</text><text x="48.66" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">product B</text><rect x="60.66" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="60.66" y="38" width="126.67" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="470.66" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">38%</text><text x="48.66" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">product C</text><rect x="60.66" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="60.66" y="76" width="236.67" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="470.66" y="90.5" font-size="10" fill="var(--c-green-text)" font-weight="700">71%</text><text x="510.47" y="90.5" font-size="9" fill="var(--c-text-soft)">tight but workable</text><text x="48.66" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">product D</text><rect x="60.66" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="60.66" y="114" width="346.67" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="470.66" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">104%</text><text x="510.47" y="128.5" font-size="9" fill="var(--c-text-soft)">beyond the architecture</text><line x1="193.99" y1="-10" x2="193.99" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="193.99" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">well calibrated</text></svg>


```bash
# A promise met 100% of the time for 180 days was probably set too loosely.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=1 - avg_over_time(product:error_budget_consumed{product="'"$PRODUCT"'"}[180d])' \
  | jq -r '"error budget unused: \(.data.result[0].value[1])"'
```

### 4. Publish it where consumers look

```bash
curl -sS -X PUT "$CATALOG_API/products/$PRODUCT/charter" \
  -H 'content-type: application/yaml' --data-binary @charter.yaml
curl -sS "$CATALOG_API/products/$PRODUCT" | jq '.charter.purpose, .charter.not_for'
```

## Configuration Reference

| Clause | Required | Purpose |
| --- | --- | --- |
| `purpose` | Yes | What this is, in one sentence a consumer can act on |
| `consumers` | Yes, ≥ 1 named | A product with no named consumer is a dataset |
| `not_for` | Yes | Prevents the misuse that generates most support load |
| `promises` | Yes, all measurable | Each maps to an enforcement point |
| `boundaries.authoritative_for` | Yes | What this product is the source of truth for |
| `boundaries.defers_to` | Where applicable | Prevents two products claiming one question |
| `review` | Yes | A charter never reviewed is a charter never true |
| `status` | Yes | Lifecycle state, which governs SLO enforcement |

## Common Failure Modes & Fixes

**The charter is written and never read again.**
Root cause: nothing refers to it. Fix: generate the SLO registration from it, surface `purpose` and `not_for` in the catalog entry, and review on the stated cadence.

**Every promise is met perfectly for a year.**
Root cause: the promises were set below what the product already delivered, so they constrain nothing. Fix: set SLOs from measured baselines with genuine headroom, not from whatever the product happens to do.

**Consumers use the product for something in `not_for`.**
Root cause: the alternative named there does not exist or is worse. Fix: `not_for` only works when it points somewhere; an exclusion with no destination is ignored.

**The consumer list is stale.**
Root cause: it was written once from memory. Fix: reconcile it against access telemetry at each review; a caller absent from the charter is either a consumer nobody planned for or a dependency nobody knows about.

**Two products both claim to be authoritative for the same thing.**
Root cause: neither charter has a `defers_to`. Fix: the review is where this surfaces; the resolution is an ownership decision, and writing it down is what stops it recurring.

## FAQ

### Is a charter not just the contract with extra words?

They serve different readers and different moments. The contract is machine-readable and answers "what will this return, in what shape" — it is consumed by validators and consumer tests. The charter is human-readable and answers "should I be using this at all", which no schema can express: purpose, exclusions, what the product is authoritative for and what it defers to. A consumer reads the charter once when choosing, and their code reads the contract on every request. Neither substitutes for the other, and the charter is the one that prevents the misuse that contracts cannot detect.

### How long should it be?

One page, and the constraint is the point. A three-page charter is a design document, and design documents are read at authoring time and never again — at which point the clauses that would have settled a later argument are buried where nobody looks. Seven clauses covering purpose, consumers, exclusions, promises, boundaries, review cadence and status is enough to settle most disputes about a product, and short enough that reviewing it every six months is a twenty-minute conversation rather than a project.

### Who signs off on the charter?

The owning domain authors it and the named consumers review it, which is a genuine review rather than a formality — a consumer whose stated need does not appear in the promises has learned something important before they build on it. A central governance body should not sign off, because a charter is a statement of what one domain commits to, and requiring central approval reintroduces the queue federation exists to remove. Where two charters conflict — both claiming authority for the same question — that is the case governance should arbitrate.

### What happens to the charter when the product is deprecated?

It stays published and its `status` changes, because a consumer discovering the product during its sunset needs to know both what it was for and that it is going away. The charter is also where the successor is named, which makes it the natural place a consumer looks after seeing a deprecation header. Deleting it at retirement removes the record of what the product was authoritative for, which is exactly what someone reproducing an old analysis needs.

### How does the charter relate to the product's SLO?

The charter states the promises and the SLO enforces a subset of them. Availability, latency and freshness map directly onto monitored objectives; accuracy maps onto a published measurement rather than a paging alert; purpose and exclusions map onto nothing automated at all. Generating the SLO registration from the charter, rather than maintaining both, is what stops the two drifting — and the clauses with no enforcement point are exactly the ones worth reviewing in conversation, because nothing else will surface them.

### What if consumers disagree with the promises?

That disagreement is the most valuable output of the review, and it is far cheaper before the product is built than after. A consumer whose stated need does not appear in the promises has learned that this product is not for them, which saves both sides a migration later. Where the need is reasonable and the producer cannot meet it, the honest outcomes are a second product, a different owner, or an explicit entry in `not_for` — all of which are better than a promise made to end the conversation.

## Related

- [Product Thinking for GIS Datasets](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/) — the parent topic and the output-port model
- [Defining SLAs for Spatial Data Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/defining-slas-for-spatial-data-products/) — turning the promises clause into enforced targets
- [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/) — the machine-readable counterpart

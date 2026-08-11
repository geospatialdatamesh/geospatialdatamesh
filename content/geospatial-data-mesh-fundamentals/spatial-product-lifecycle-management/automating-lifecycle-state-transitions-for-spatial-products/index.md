# Automating Lifecycle State Transitions for Spatial Products

Manual promotion of a spatial product from experiment to production is where governance quietly breaks: a tile set reaches consumers before it meets its SLA, or a deprecated layer disappears without notice. This page automates the Experimental → Production → Deprecated → Archived path using catalog metadata, policy checks, and CI, with guards that block a transition until its preconditions hold. It operationalizes [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) inside [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), and every transition is evaluated against the product's [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/). The state lives in one field — `lifecycle_stage` — and only a guarded, idempotent transition may change it.

Encoding the lifecycle as a state machine with explicit guards turns governance from a review meeting into a policy decision a machine can make and audit. The diagram below shows the four states and the guard that gates each edge.

*Figure — A guarded lifecycle state machine advancing a spatial product from Experimental to Archived.*

<svg viewBox="4 86 842 170" role="img" aria-labelledby="lc-title lc-desc" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="lc-title">Spatial product lifecycle state machine with transition guards</title>
  <desc id="lc-desc">Four states run left to right: Experimental (unstable, no SLA), Production (SLA enforced), Deprecated (read-only, consumer notice), and Archived (cold storage). An arrow from Experimental to Production is guarded by SLA met; an arrow from Production to Deprecated is guarded by consumer notice sent; an arrow from Deprecated to Archived is guarded by a 90-day sunset elapsed. Each transition is evaluated by an OPA policy and applied in CI.</desc>
  <defs>
    <marker id="lc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="4" y="86" width="842" height="170" fill="var(--c-bg)"/>
  <!-- guard labels above the arrows -->
  <g text-anchor="middle" fill="var(--c-text-soft)">
    <text x="205" y="112" font-size="11" font-weight="600" text-anchor="middle">SLA met</text>
    <text x="425" y="112" font-size="11" font-weight="600" text-anchor="middle">notice sent</text>
    <text x="645" y="112" font-size="11" font-weight="600" text-anchor="middle">sunset elapsed</text>
  </g>
  <!-- transition arrows -->
  <g fill="none" stroke="currentColor" stroke-width="1.7">
    <line x1="170" y1="162" x2="238" y2="162" marker-end="url(#lc-arrow)"/>
    <line x1="390" y1="162" x2="458" y2="162" marker-end="url(#lc-arrow)"/>
    <line x1="610" y1="162" x2="678" y2="162" marker-end="url(#lc-arrow)"/>
  </g>
  <!-- states -->
  <g text-anchor="middle">
    <rect x="20" y="132" width="150" height="62" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="95" y="160" font-size="13" font-weight="700" fill="currentColor" text-anchor="middle">Experimental</text>
    <text x="95" y="180" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">unstable · no SLA</text>
    <rect x="240" y="132" width="150" height="62" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/>
    <text x="315" y="160" font-size="13" font-weight="700" fill="currentColor" text-anchor="middle">Production</text>
    <text x="315" y="180" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">SLA enforced</text>
    <rect x="460" y="132" width="150" height="62" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="535" y="160" font-size="13" font-weight="700" fill="currentColor" text-anchor="middle">Deprecated</text>
    <text x="535" y="180" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">read-only · notice</text>
    <rect x="680" y="132" width="150" height="62" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.6"/>
    <text x="755" y="160" font-size="13" font-weight="700" fill="currentColor" text-anchor="middle">Archived</text>
    <text x="755" y="180" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">cold storage</text>
  </g>
  <text x="440" y="238" text-anchor="middle" font-size="11.5" fill="var(--c-text-soft)">each edge: guard evaluated by opa eval, applied in CI, written back to catalog lifecycle_stage</text>
</svg>

## Prerequisites

| Requirement | Version / assumption | Notes |
|-------------|----------------------|-------|
| `opa` (CLI) | >= 0.60 | `opa eval` evaluates the transition guard as policy-as-code |
| Catalog API | STAC-compatible, writable | Holds `lifecycle_stage` and transition history per product |
| CI runner | GitHub Actions / GitLab CI | Applies transitions on merge; zero-trust default deny on manual edits |
| `jq`, `curl` | any | Read current state and post the new state atomically |
| CRS assumption | Lifecycle is CRS-agnostic; the SLA guard reads accuracy in the product's declared CRS (`EPSG:4326`) | Guard reuses the product's SLA contract |
| Role | `lifecycle-bot` (CI identity, catalog write) | No human writes `lifecycle_stage` directly |
| Env | `PRODUCT_ID`, `CATALOG_API`, `TARGET_STAGE` | Drives the transition script |

## Step-by-Step Implementation

### 1. Model the transition as a policy guard

Write the guard as Rego so the same rule runs locally, in CI, and at the catalog. The policy is deny-by-default and only allows a transition when its precondition holds — zero-trust applied to lifecycle changes:

```rego
package spatial.lifecycle.transition

import rego.v1

default allow := false

# Experimental -> Production requires a met SLA and a released contract
allow if {
    input.from == "experimental"
    input.to == "production"
    input.sla.availability >= 0.999
    input.sla.freshness_ok == true
    input.contract.version_released == true
}

# Production -> Deprecated requires a consumer notice on record
allow if {
    input.from == "production"
    input.to == "deprecated"
    input.notice.sent_at != ""
}

# Deprecated -> Archived requires the sunset window to have elapsed
allow if {
    input.from == "deprecated"
    input.to == "archived"
    input.sunset.days_elapsed >= 90
}
```

### 2. Evaluate the guard for a proposed transition

Build the decision input from the catalog and SLA metrics, then let `opa eval` render the allow/deny. This is the gate that keeps a product out of production before its SLA is met:

<svg viewBox="-11.7 -12 833.18 224.9" role="img" aria-labelledby="lc-guard-t lc-guard-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="lc-guard-t">The preconditions a transition guard evaluates, and which one blocks retirement</title><desc id="lc-guard-d">A proposed transition is checked against four preconditions: the transition is legal for the current state, the CI gates for the target state have passed, a named successor version exists where the target requires one, and the set of active callers of this version is empty. Only when all four hold does the catalog record the new state. Each precondition drops onto a rail ending in an unchanged state, because a transition is atomic — a failure leaves the product exactly where it was rather than in an intermediate state no rule describes.</desc><defs><marker id="lc-guard-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="lc-guard-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="833.18" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="125.05" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="62.52" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Legal transition</text><text x="62.52" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">for current state</text><rect x="171.05" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="229.05" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">CI gates</text><text x="229.05" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">target-state checks</text><rect x="340.93" y="0" width="136.05" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="408.95" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Successor named</text><text x="408.95" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">where required</text><rect x="528.67" y="0" width="118.77" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="588.05" y="31" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Callers = 0</text><text x="588.05" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">from access telemetry</text><rect x="693.44" y="0" width="116.04" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="751.46" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">State recorded</text><text x="751.46" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">atomic catalog write</text><line x1="129.05" y1="33" x2="167.05" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#lc-guard-a-muted)"/><text x="148.05" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">legal</text><line x1="291.05" y1="33" x2="336.93" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#lc-guard-a-muted)"/><text x="313.99" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">passed</text><line x1="480.98" y1="33" x2="524.67" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#lc-guard-a-muted)"/><text x="502.82" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">named</text><line x1="651.44" y1="33" x2="689.44" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#lc-guard-a-muted)"/><text x="670.44" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">quiet</text><line x1="62.52" y1="66" x2="62.52" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="68.52" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">illegal hop</text><line x1="408.95" y1="66" x2="408.95" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="414.95" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no successor</text><line x1="588.05" y1="66" x2="588.05" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="594.05" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">still in use</text><line x1="62.52" y1="168" x2="653.48" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#lc-guard-a-warn)"/><rect x="659.48" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="734.48" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">State unchanged</text><text x="734.48" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">no intermediate state exists</text></svg>


```bash
cat > input.json <<'JSON'
{
  "from": "experimental", "to": "production",
  "sla": {"availability": 0.9992, "freshness_ok": true},
  "contract": {"version_released": true},
  "notice": {"sent_at": ""},
  "sunset": {"days_elapsed": 0}
}
JSON

opa eval -i input.json -d transition.rego \
  'data.spatial.lifecycle.transition.allow' --format raw
# expect: true
```

### 3. Write a guarded, idempotent transition script

The script reads the current stage, evaluates the guard, and only writes when the guard passes and the state is not already the target — re-running it never double-applies or skips the guard:

```bash
#!/usr/bin/env bash
set -euo pipefail
CURRENT=$(curl -sf "${CATALOG_API}/products/${PRODUCT_ID}" | jq -r '.properties.lifecycle_stage')

# Idempotency: no-op if already at target
if [ "$CURRENT" = "$TARGET_STAGE" ]; then
  echo "NOOP: ${PRODUCT_ID} already ${TARGET_STAGE}"; exit 0
fi

DECISION=$(opa eval -i input.json -d transition.rego \
  'data.spatial.lifecycle.transition.allow' --format raw)
if [ "$DECISION" != "true" ]; then
  echo "GUARD_DENIED: ${CURRENT} -> ${TARGET_STAGE}"; exit 1
fi

# Atomic state write with an idempotency key on the from/to pair
curl -sf -X PATCH "${CATALOG_API}/products/${PRODUCT_ID}" \
  -H "Idempotency-Key: ${PRODUCT_ID}:${CURRENT}->${TARGET_STAGE}" \
  -H "Content-Type: application/json" \
  -d "{\"properties\":{\"lifecycle_stage\":\"${TARGET_STAGE}\"}}"
echo "TRANSITION_OK: ${CURRENT} -> ${TARGET_STAGE}"
```

Verify the catalog reflects the new state:

```bash
curl -sf "${CATALOG_API}/products/${PRODUCT_ID}" | jq -r '.properties.lifecycle_stage'
# expect: production
```

### 4. Wire the transition into CI

Run the guarded script on merge so a stage change is a reviewed, audited pull request rather than a console edit. The version bump that accompanies a promotion follows [Versioning Spatial Data Contracts with SemVer](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/):

<svg viewBox="-8 -32.54 622.9 224.14" role="img" aria-labelledby="lc-callers-t lc-callers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="lc-callers-t">Reading a deprecation from caller volume rather than from an announcement</title><desc id="lc-callers-d">Weekly call volume against a deprecated version across a sunset window, in thousands of requests. Week one carries 412 thousand calls, week four 288, week eight 96, week twelve 31, and week sixteen 4. The dashed line marks the threshold below which retirement is considered, but the decision is made on the caller count reaching zero rather than on volume alone — a single remaining integration issuing four thousand calls a week is still an integration that breaks on sunset day. The curve is the progress signal a mailing list cannot provide.</desc><rect x="-8" y="-32.54" width="622.9" height="224.14" fill="var(--c-bg)"/><text x="97.43" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">week 1 · deprecated</text><rect x="109.43" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="109.43" y="0" width="366.22" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="519.43" y="14.5" font-size="10" fill="var(--c-danger)" font-weight="700">412k</text><text x="97.43" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">week 4 · header live</text><rect x="109.43" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="109.43" y="38" width="256" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="519.43" y="52.5" font-size="10" fill="var(--c-danger)" font-weight="700">288k</text><text x="97.43" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">week 8 · review</text><rect x="109.43" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="109.43" y="76" width="85.33" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="519.43" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">96k</text><text x="97.43" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">week 12 · throttled</text><rect x="109.43" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="109.43" y="114" width="27.56" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="519.43" y="128.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">31k</text><text x="97.43" y="166.5" font-size="10.4" fill="currentColor" text-anchor="end">week 16 · sunset</text><rect x="109.43" y="152" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="109.43" y="152" width="3.56" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="519.43" y="166.5" font-size="10" fill="var(--c-green-text)" font-weight="700">4k</text><text x="555.75" y="166.5" font-size="9" fill="var(--c-text-soft)">1 caller left</text><line x1="127.21" y1="-10" x2="127.21" y2="180" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="127.21" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">review threshold</text></svg>


```yaml
# .github/workflows/lifecycle.yml
name: lifecycle-transition
on:
  pull_request:
    paths: ["products/**/lifecycle.json"]
jobs:
  transition:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Evaluate guard and apply
        env:
          CATALOG_API: ${{ secrets.CATALOG_API }}
          PRODUCT_ID: ${{ vars.PRODUCT_ID }}
          TARGET_STAGE: ${{ vars.TARGET_STAGE }}
        run: |
          opa eval -i input.json -d transition.rego \
            'data.spatial.lifecycle.transition.allow' --fail-defined --format raw
          ./transition.sh
```

## Configuration Reference

| Field | Location | Required | Example |
|-------|----------|----------|---------|
| `lifecycle_stage` | catalog product properties | Yes | `experimental` \| `production` \| `deprecated` \| `archived` |
| `sla.availability` | guard input | Yes (→ production) | `0.999` |
| `contract.version_released` | guard input | Yes (→ production) | `true` |
| `notice.sent_at` | guard input | Yes (→ deprecated) | ISO-8601 timestamp |
| `sunset.days_elapsed` | guard input | Yes (→ archived) | `90` |
| `Idempotency-Key` | PATCH header | Yes | `product:from->to` |
| `TARGET_STAGE` | CI variable | Yes | `production` |

## Common Failure Modes & Fixes

**Symptom:** a product reaches `production` while its availability SLO is still failing.
**Root cause:** the guard input was built from a stale metrics snapshot, so `sla.availability` reflected a passing window that has since regressed.
**Fix:** compute the guard input from a live query at transition time and add `for:`-style dwell so a momentary pass cannot promote; re-run `opa eval` immediately before the PATCH.

**Symptom:** the CI job flips the stage back and forth on every run.
**Root cause:** the script writes unconditionally instead of no-oping when already at the target, so a re-run re-applies the transition.
**Fix:** keep the idempotency guard from step 3 that exits early when `CURRENT == TARGET_STAGE`, and use the `Idempotency-Key` so the catalog rejects a duplicate apply.

**Symptom:** consumers were surprised by a deprecation.
**Root cause:** the Production → Deprecated transition ran without `notice.sent_at`, because the guard input defaulted the field to a non-empty placeholder.
**Fix:** treat an empty or placeholder `sent_at` as deny in the Rego rule, and require the notice webhook to stamp a real timestamp before the guard can pass.

**Symptom:** `opa eval` returns `true` for a transition that should be blocked.
**Root cause:** the input `from`/`to` pair did not match any rule, and a stray `default allow := true` elsewhere leaked through.
**Fix:** keep a single `default allow := false` and run `opa eval --fail-defined` in CI so an undefined decision fails the job rather than silently allowing.

## FAQ

### Why keep lifecycle state in the catalog instead of in Git alone?

Git records intent; the catalog records the state consumers actually resolve against. Storing `lifecycle_stage` in the catalog means a consumer's discovery query sees the live stage, while the CI pull request provides the reviewed, auditable trail of how it got there. The two are kept in sync by the guarded transition, never edited independently.

### Can a product skip a state — go straight from Experimental to Deprecated?

No path in the state machine allows it, and that is deliberate. A product that never reached Production has no consumers to notify and should simply be deleted from the experimental namespace. Restricting transitions to defined edges prevents nonsensical states and keeps the audit trail linear.

### What happens to in-flight consumers when a product moves to Deprecated?

Deprecated is read-only, not gone: the product keeps serving so pinned consumers do not break, but no new versions are published and the consumer notice starts the 90-day sunset clock. Only after `sunset.days_elapsed >= 90` does the guard permit the move to Archived, where the data goes to cold storage.

### How do I roll a transition back if a promotion was wrong?

Run the script with `TARGET_STAGE` set to the previous stage; the same guard evaluates the reverse edge, and the idempotency key on the reversed `from->to` pair makes the rollback safe to retry. Because every transition is a catalog write with a key, the lineage of stage changes is fully reconstructable for audit.

### How does the transition job know whether anyone is still using the version it is about to retire?

From access telemetry, not from a record of who was notified. Every request to an output port carries a caller identity from the zero-trust layer, so the set of active consumers of a specific version is a query over the last N days rather than an estimate — and that query belongs in the transition guard as a hard precondition. A move to `Archived` with a non-empty caller set should fail the guard and report the callers, so retirement cannot proceed on the assumption that an announcement was read. The same query, run continuously through the deprecation window, is the progress signal that tells you whether the sunset date is realistic while there is still time to change it.

### Should a failed transition leave the product in its old state or an intermediate one?

Its old state, always. A transition is a single guarded step with no partial outcome: either every precondition passed and the catalog now records the new state, or nothing changed and the product remains exactly where it was. Introducing an intermediate `promoting` or `deprecating` state to represent a transition in flight is tempting and creates a class of failure with no owner — a product stuck mid-transition that neither the old rules nor the new ones describe, and that no guard is written to move. Keep the state machine's states meaningful to consumers, keep transitions atomic, and let a failed transition be an ordinary retry rather than a recovery procedure.

## Related

- [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) — the parent concern this automation implements.
- [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/) — the contract the guard reads its preconditions from.
- [Versioning Spatial Data Contracts with SemVer](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/) — the version bump that accompanies a promotion.
- [Defining SLAs for Spatial Data Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/product-thinking-for-gis-datasets/defining-slas-for-spatial-data-products/) — the SLA the Experimental → Production guard checks.
- [Data Mesh vs Traditional GIS Architecture](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-mesh-vs-traditional-gis-architecture/) — where policy-as-code replaces the governance review meeting.

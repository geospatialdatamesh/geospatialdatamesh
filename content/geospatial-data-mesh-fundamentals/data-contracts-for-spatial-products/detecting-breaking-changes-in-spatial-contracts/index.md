# Detecting Breaking Changes in Spatial Contracts

The most expensive contract changes are the ones that look additive. A field renamed and re-added, a CRS swapped for an equivalent-looking one, an extent narrowed at the edges — each reads as a small diff and breaks a working consumer. This guide computes the structural diff between two contract versions, classifies it against a consumer-driven compatibility rule rather than a judgement call, and fails a release whose declared version does not match what the diff shows. It automates the classification step in [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), extending [Versioning Spatial Data Contracts with SemVer](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | `python3` ≥ 3.11, `jq`, the contract registry API | The diff runs in CI, not by eye |
| Contracts | Machine-readable JSON, one per version, immutable | A prose contract cannot be diffed |
| Registry | Previous version retrievable by identifier | The comparison baseline |
| Access roles | `domain-owner` proposes; CI enforces | Classification is not a judgement call |
| Environment | `CONTRACT_API`, `PRODUCT`, `CANDIDATE` | Exported before running |

## Step-by-Step Implementation

### 1. Diff the two contracts structurally

```python
# contract_diff.py — a structural diff over the clauses that can break a consumer.
import json


def index_attributes(contract: dict) -> dict:
    return {a["name"]: a for a in contract.get("attributes", [])}


def diff(old: dict, new: dict) -> list[dict]:
    """Every difference that can affect a conforming consumer, as a typed change.
    Cosmetic differences — description text, ordering — are deliberately ignored."""
    changes = []
    o_attrs, n_attrs = index_attributes(old), index_attributes(new)

    for name in n_attrs.keys() - o_attrs.keys():
        changes.append({"kind": "attribute_added", "name": name,
                        "required": n_attrs[name].get("required", False)})
    for name in o_attrs.keys() - n_attrs.keys():
        changes.append({"kind": "attribute_removed", "name": name})
    for name in o_attrs.keys() & n_attrs.keys():
        o, n = o_attrs[name], n_attrs[name]
        if o.get("type") != n.get("type"):
            changes.append({"kind": "attribute_type_changed", "name": name,
                            "from": o.get("type"), "to": n.get("type")})
        if not o.get("required", False) and n.get("required", False):
            changes.append({"kind": "attribute_became_required", "name": name})

    for field in ("crs", "geometry_type", "coordinate_precision"):
        if old.get(field) != new.get(field):
            changes.append({"kind": f"{field}_changed",
                            "from": old.get(field), "to": new.get(field)})

    o_ext, n_ext = old.get("extent"), new.get("extent")
    if o_ext != n_ext:
        # Narrowing removes coverage a consumer may be querying; widening does not.
        changes.append({"kind": "extent_narrowed" if _narrows(o_ext, n_ext)
                        else "extent_widened", "from": o_ext, "to": n_ext})
    return changes


def _narrows(old_bbox, new_bbox) -> bool:
    """True when the new extent fails to contain the old one on any side."""
    if not old_bbox or not new_bbox:
        return True
    return (new_bbox[0] > old_bbox[0] or new_bbox[1] > old_bbox[1]
            or new_bbox[2] < old_bbox[2] or new_bbox[3] < old_bbox[3])
```

**Verify** the diff is symmetric-aware — a rename must appear as a removal plus an addition, not as a benign pair:

```bash
python3 -c "
import contract_diff, json
old = {'attributes': [{'name': 'owner_ref', 'type': 'string'}], 'crs': 'EPSG:4326'}
new = {'attributes': [{'name': 'owner_reference', 'type': 'string'}], 'crs': 'EPSG:4326'}
print(json.dumps(contract_diff.diff(old, new), indent=2))"
# Both an attribute_removed and an attribute_added — which classifies as MAJOR.
```

### 2. Classify from the diff, not from intent

```python
# classify.py — the rule is: if any conforming consumer can break, it is MAJOR.
MAJOR = {
    "attribute_removed", "attribute_type_changed", "attribute_became_required",
    "crs_changed", "geometry_type_changed", "extent_narrowed",
    "coordinate_precision_changed",
}
MINOR = {"attribute_added", "extent_widened"}


def classify(changes: list[dict]) -> str:
    kinds = {c["kind"] for c in changes}
    if kinds & MAJOR:
        return "MAJOR"
    # An added REQUIRED attribute breaks writers even though addition is usually minor.
    if any(c["kind"] == "attribute_added" and c.get("required") for c in changes):
        return "MAJOR"
    if kinds & MINOR:
        return "MINOR"
    return "PATCH"


def justify(changes: list[dict]) -> list[str]:
    """Human-readable reasons, so a MAJOR classification is arguable with evidence."""
    return [f"{c['kind']}: {c.get('name') or f'{c.get(chr(39)+chr(39))}'}" if False
            else f"{c['kind']}" + (f" ({c['name']})" if "name" in c else
                                   f" ({c.get('from')} -> {c.get('to')})")
            for c in changes]
```

<svg viewBox="-11 -11.7 426.84 227.7" role="img" aria-labelledby="bc-lookalikes-t bc-lookalikes-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="bc-lookalikes-t">Four changes that look small in a diff and break a consumer</title><desc id="bc-lookalikes-d">Four changes against how they appear in a pull request and what they actually do. A field renamed and re-added reads as two lines and removes a field every reader depends on. An equivalent-looking CRS swap reads as a one-word change and alters every coordinate declared axis order. A precision reduction reads as a number and changes what equality means. An extent narrowed at the edges reads as four numbers and turns working queries into empty results. All four classify as major from the diff alone.</desc><rect x="-11" y="-11.7" width="426.84" height="227.7" fill="var(--c-bg)"/><rect x="120" y="0" width="142.07" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="191.04" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Looks like</text><rect x="262.07" y="0" width="142.07" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="333.11" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Actually</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">rename a field</text><line x1="0" y1="85" x2="404.14" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.04" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">two lines</text><text x="333.11" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">readers lose a field</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">CRS 4326 → CRS84</text><line x1="0" y1="125" x2="404.14" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.04" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one word</text><text x="333.11" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">axis order changes</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">precision 8 → 6</text><line x1="0" y1="165" x2="404.14" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.04" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a number</text><text x="333.11" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">equality changes meaning</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">narrow the extent</text><line x1="0" y1="205" x2="404.14" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="191.04" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">four numbers</text><text x="333.11" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">queries return empty</text></svg>


### 3. Fail the release when the declared bump disagrees

```python
# gate.py — CI refuses a version that understates its own diff.
import sys


def gate(declared: str, previous: str, changes: list[dict]) -> None:
    required = classify(changes)
    order = {"PATCH": 0, "MINOR": 1, "MAJOR": 2}
    actual = bump_kind(previous, declared)     # from the two version strings
    if order[actual] < order[required]:
        print(f"BLOCKED: declared {actual}, diff requires {required}", file=sys.stderr)
        for reason in justify(changes):
            print(f"  - {reason}", file=sys.stderr)
        raise SystemExit(1)
    print(f"{actual} bump is consistent with the diff ({required} required)")
```

<svg viewBox="-11.7 -12 717.1 224.9" role="img" aria-labelledby="bc-gate-t bc-gate-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="bc-gate-t">Diff, classify, compare against the declared bump, block if understated</title><desc id="bc-gate-d">A candidate contract is diffed structurally against the current version, the diff is classified by a fixed rule, and the required classification is compared against the bump the author declared. A declared bump equal to or above the requirement proceeds; one below it blocks the release with every contributing change named. The rail records what the gate replaces: a human reviewer, who catches what they think to look for and reliably misses the changes that look small.</desc><defs><marker id="bc-gate-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="bc-gate-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="717.1" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Structural diff</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">clause by clause</text><rect x="175.36" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="233.36" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Classify</text><text x="233.36" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">fixed rule</text><rect x="349.93" y="0" width="137.77" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="418.81" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Compare declared</text><text x="418.81" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">against required</text><rect x="557.22" y="0" width="136.18" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="625.31" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Release proceeds</text><text x="625.31" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">bump is honest</text><line x1="120" y1="33" x2="171.36" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#bc-gate-a-muted)"/><text x="145.68" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">changes</text><line x1="295.36" y1="33" x2="345.93" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#bc-gate-a-muted)"/><text x="320.64" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">required</text><line x1="491.7" y1="33" x2="553.22" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#bc-gate-a-muted)"/><text x="522.46" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">consistent</text><line x1="418.81" y1="66" x2="418.81" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="424.81" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">declared below required</text><line x1="418.81" y1="168" x2="514.92" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#bc-gate-a-warn)"/><rect x="520.92" y="135" width="172.49" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="607.16" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Blocked, reasons listed</text><text x="607.16" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">not left to a reviewer</text></svg>


**Verify** the gate blocks an understated bump, which is the case it exists for:

```bash
curl -sS "$CONTRACT_API/products/$PRODUCT/versions/latest" > /tmp/old.json
python3 gate.py --old /tmp/old.json --new "$CANDIDATE" --declared v1.3.0
# A CRS change declared as MINOR must exit 1 and name the clause.
```

### 4. Publish the diff alongside the version

A consumer facing a `MAJOR` bump needs the list of what changed, not the instruction to migrate.

<svg viewBox="-8 -32.54 671.96 186.14" role="img" aria-labelledby="bc-when-t bc-when-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="bc-when-t">When a breaking change is caught, and what it costs at each point</title><desc id="bc-when-d">Four points at which a breaking change can be discovered, and the relative cost of each, against a one-unit baseline. Caught by the diff in CI it costs one unit — the author edits the change. Caught by a consumer contract test before promotion it costs about four. Caught in a consumer staging environment it costs around 30. Caught by a consumer in production it costs roughly 240 and is discovered by someone acting on wrong data. The gate exists to move the discovery leftward.</desc><rect x="-8" y="-32.54" width="671.96" height="186.14" fill="var(--c-bg)"/><text x="113.55" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">diff in CI</text><rect x="125.55" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="125.55" y="0" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="535.55" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">1×</text><text x="113.55" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">consumer contract test</text><rect x="125.55" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="125.55" y="38" width="5.71" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="535.55" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">4×</text><text x="113.55" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">consumer's staging</text><rect x="125.55" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="125.55" y="76" width="42.86" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="535.55" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">30×</text><text x="113.55" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">consumer production</text><rect x="125.55" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="125.55" y="114" width="342.86" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="535.55" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">240×</text><text x="571.87" y="128.5" font-size="9" fill="var(--c-text-soft)">found by wrong data</text><line x1="126.98" y1="-10" x2="126.98" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="126.98" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">baseline</text></svg>


```bash
python3 contract_diff.py /tmp/old.json "$CANDIDATE" \
  | jq '{from: env.PREVIOUS, to: env.DECLARED, changes: .}' \
  | curl -sS -X PUT "$CONTRACT_API/products/$PRODUCT/versions/$DECLARED/diff" \
         -H 'content-type: application/json' -d @-
```

## Configuration Reference

| Change kind | Classification | Why |
| --- | --- | --- |
| `attribute_added` (optional) | `MINOR` | No conforming consumer reads it yet |
| `attribute_added` (required) | `MAJOR` | Writers now fail validation |
| `attribute_removed` | `MAJOR` | Readers lose a field |
| `attribute_type_changed` | `MAJOR` | Parsers break |
| `attribute_became_required` | `MAJOR` | Writers break |
| `crs_changed` | `MAJOR` | Every coordinate changes meaning |
| `geometry_type_changed` | `MAJOR` | Spatial predicates change behaviour |
| `coordinate_precision_changed` | `MAJOR` | Equality comparisons change |
| `extent_widened` | `MINOR` | Additive coverage |
| `extent_narrowed` | `MAJOR` | Working queries return empty |

## Common Failure Modes & Fixes

**A rename classifies as two unrelated changes.**
Root cause: correct, and deliberately so. A structural diff cannot know a rename was intended, and treating it as benign would let a field vanish under a `MINOR` bump. Fix: none needed — the `MAJOR` classification is right.

**An "equivalent" CRS change is flagged.**
Root cause: also correct. `EPSG:4326` and `CRS84` differ in declared axis order, and consumers that trusted one will misread the other. Fix: accept the `MAJOR`, or leave the CRS alone.

**A precision reduction passes as `PATCH`.**
Root cause: `coordinate_precision` absent from the contract, so the diff cannot see it. Fix: make it a required contract field; an unstated precision is a clause consumers depend on and nobody wrote down.

**The gate blocks a change everyone agrees is safe.**
Root cause: usually a genuinely additive change to a field no consumer uses — which the diff cannot know. Fix: consumer-driven contract tests, which can demonstrate that no registered consumer breaks; that evidence, not an assertion, is what should override the classification.

**The diff is empty and consumers still broke.**
Root cause: a behaviour change outside the contract — feature ordering, empty-result semantics, response size limits. Fix: add the negative clauses to the contract so they are diffable; a behaviour nobody declared is a behaviour nobody can version.

## FAQ

### Why not let the author declare the bump and review it?

Because review catches what a reviewer thinks to look for, and the changes that hurt are the ones that look small. A CRS swap between two codes that both mean "WGS 84 lat/lon" reads as a no-op in a pull request and changes every coordinate's declared axis order. A structural diff has no intuition to fool: it compares clauses and applies a fixed rule. Human review remains valuable for whether the change is *desirable*; it is unreliable for whether the change is *breaking*.

### Should the classification ever be overridden?

Only with evidence, and the evidence is a consumer contract test. If every registered consumer's test passes against the candidate, the practical claim that nothing breaks is demonstrated rather than asserted, and downgrading the bump is defensible. Overriding on the grounds that a change "should be fine" reintroduces exactly the judgement the gate replaced, and the first time it is wrong it is wrong for a consumer who had no warning.

### How does this interact with the compound version identifier?

The identifier carries the CRS and resolution inline precisely because they are `MAJOR`-triggering clauses, so a change to either produces a visibly different identifier rather than a silent mutation. The diff still classifies them, because the identifier records what changed and the classification decides what consumers are owed — a migration window, a published diff, a parallel-running predecessor. The two mechanisms are complementary: one makes the change visible, the other makes it survivable.

### What about changes to the SLO rather than the schema?

Treat a loosened SLO as `MAJOR` and a tightened one as `MINOR`, on the same reasoning. A consumer who designed their own availability target around a product's `99.95%` commitment is broken by a move to `99.9%` just as surely as by a removed field, and the change is far less visible. Including the SLO clauses in the diff costs nothing and closes a gap most contract tooling leaves open.

### Where should the diff run — in CI or at registration?

Both, for different reasons. Running it in CI gives the author feedback while the change is still cheap to alter, which is where most misclassifications are caught. Running it again at registration makes it a gate the registry enforces rather than a check a pipeline could be configured around, which matters because the consequence of an understated bump lands on consumers rather than on the producing team. The two use the same code and the same rule, so the second run is nearly free and closes the gap where a repository's CI configuration diverges from what the platform assumes.

## Related

- [Data Contracts for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/) — the parent topic and what belongs in a contract
- [Versioning Spatial Data Contracts with SemVer](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/versioning-spatial-data-contracts-with-semver/) — the promotion path this gate sits in
- [Deprecating a Spatial Data Product Safely](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/deprecating-a-spatial-data-product-safely/) — what a `MAJOR` bump obliges the producer to do

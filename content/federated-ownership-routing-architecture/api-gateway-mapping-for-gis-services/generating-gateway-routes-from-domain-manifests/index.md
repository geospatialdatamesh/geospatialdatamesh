# Generating Gateway Routes from Domain Manifests

A hand-maintained gateway configuration accumulates routes whose purpose is forgotten and overlaps whose precedence is accidental, until adding a domain becomes a change-management exercise. Generating the table from domain manifests removes both problems at once: precedence becomes explicit, overlaps become compile errors, and a new domain becomes routable by registering rather than by editing a shared file. This guide builds that compiler, including the checks that make a bad table fail a build instead of a request. It implements the generation discipline in [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | `python3` ≥ 3.11, the gateway CLI, CI | The compile step gates the deploy |
| Manifests | One per product, in the registry | The only input; nothing is hand-added |
| Routing key | The `x-spatial-domain` header, set at the edge | Client-supplied keys are rewritten first |
| Access roles | CI applies; nobody edits the generated table | An editable generated file will be edited |
| Environment | `REGISTRY_API`, `GATEWAY_ENV` | Exported before running |

## Step-by-Step Implementation

### 1. Compile manifests into routes with explicit precedence

```python
# compile_routes.py — manifests in, gateway table out. Deterministic.
import hashlib
import json


def routes_for(manifest: dict) -> list[dict]:
    """One route per declared port. Precedence is derived from match specificity,
    so it cannot depend on the order manifests happen to be read in."""
    m, s = manifest["metadata"], manifest["spec"]
    out = []
    for port in s["ports"]:
        match = {
            "header:x-spatial-domain": m["domain"],
            "path_prefix": f"/{m['domain']}/{m['name']}",
            "port_type": port["type"],
        }
        if port.get("matrixSet"):
            match["header:x-spatial-matrixset"] = port["matrixSet"]
        if s["storage"].get("crs"):
            match["header:x-spatial-crs"] = s["storage"]["crs"]
        out.append({
            "id": f"{m['domain']}.{m['name']}.{port['type']}",
            "match": match,
            # More match conditions = more specific = higher precedence. Explicit,
            # total, and independent of file order.
            "priority": len(match) * 100,
            "backend": f"{m['domain']}-{m['name']}-{port['type']}.svc",
            "sla_tier": s.get("slo", {}).get("availability", 0.999),
            "owner": m["owner"],
        })
    return out


def compile_table(manifests: list[dict]) -> dict:
    routes = [r for m in manifests for r in routes_for(m)]
    routes.sort(key=lambda r: (-r["priority"], r["id"]))   # deterministic ordering
    digest = hashlib.sha256(
        json.dumps(routes, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()[:16]
    return {"version": digest, "routes": routes}
```

<svg viewBox="-11.7 -12 662.47 224.9" role="img" aria-labelledby="gen-pipeline-t gen-pipeline-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="gen-pipeline-t">Manifests in, table out — and the two checks that fail the build</title><desc id="gen-pipeline-d">Registry manifests are collected, compiled into routes with precedence derived from match specificity, checked for ambiguity and for unreachable backends, and emitted as a table deployed as a full replacement. Two checks drop onto a rail ending in a build failure that names both owning teams. Because the compile is deterministic and the deploy is a full replacement, applying the same registry state twice changes nothing and rolling back is a rebuild from a previous state rather than a hand-crafted undo.</desc><defs><marker id="gen-pipeline-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="gen-pipeline-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="662.47" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">Manifests</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">from the registry</text><rect x="180.04" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="238.04" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Compile</text><text x="238.04" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">priority = specificity</text><rect x="345.74" y="0" width="125.12" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="408.3" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Checks</text><text x="408.3" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">ambiguity · reachability</text><rect x="517.17" y="0" width="121.6" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="577.97" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Table deployed</text><text x="577.97" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">full replacement</text><line x1="120" y1="33" x2="176.04" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#gen-pipeline-a-muted)"/><text x="148.02" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">collected</text><line x1="300.04" y1="33" x2="341.74" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#gen-pipeline-a-muted)"/><text x="320.89" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">routes</text><line x1="474.86" y1="33" x2="513.17" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#gen-pipeline-a-muted)"/><text x="494.02" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">clean</text><line x1="408.3" y1="66" x2="408.3" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="414.3" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">two owners named</text><line x1="408.3" y1="168" x2="482.77" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#gen-pipeline-a-warn)"/><rect x="488.77" y="135" width="150" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="563.77" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Build fails</text><text x="563.77" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">never a runtime coin flip</text></svg>


**Verify** the compile is deterministic — the same manifests must always produce the same table digest, or the drift signal is worthless:

```bash
python3 compile_routes.py --registry "$REGISTRY_API" | jq -r .version
python3 compile_routes.py --registry "$REGISTRY_API" | jq -r .version
# The two digests must match.
```

### 2. Fail the build on an ambiguous or unreachable route

```python
# checks.py — the two failures that must never reach production.
def check_no_ambiguity(routes: list[dict]) -> list[str]:
    """Two routes that can match one request without a defined ordering between
    them make dispatch depend on evaluation order rather than on ownership."""
    errors = []
    for i, a in enumerate(routes):
        for b in routes[i + 1:]:
            if a["priority"] != b["priority"]:
                continue                      # precedence resolves it
            shared = set(a["match"].items()) & set(b["match"].items())
            if len(shared) == len(a["match"]) == len(b["match"]):
                errors.append(
                    f"ambiguous: {a['id']} ({a['owner']}) and {b['id']} ({b['owner']}) "
                    f"match identically at priority {a['priority']}")
    return errors


def check_backends_exist(routes: list[dict], resolve) -> list[str]:
    """A route to a service that does not exist is a 503 waiting for a consumer."""
    return [f"unreachable: {r['id']} -> {r['backend']}"
            for r in routes if not resolve(r["backend"])]
```

**Verify** both checks bite, using a deliberately broken manifest:

```bash
python3 compile_routes.py --registry "$REGISTRY_API" --extra-manifest /tmp/conflicting.yaml \
  2>&1 | grep -E '^(ambiguous|unreachable):'
echo "exit=$?"    # non-zero — the build fails and names both owners
```

### 3. Review the generated diff, not the manifest patch

The reviewable artifact is what changes about routing, which a manifest diff does not show.

<svg viewBox="-11 -11.7 574.21 227.7" role="img" aria-labelledby="gen-review-t gen-review-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="gen-review-t">What a reviewer sees, depending on which artifact they are shown</title><desc id="gen-review-d">Three review artifacts compared on what each reveals. A manifest patch shows the text that changed and hides which requests move. The generated table shows every route and buries the change among hundreds of unchanged ones. The route diff shows exactly which routes were added, removed or re-prioritised, which is the only form in which a rule that accidentally captures a neighbour extent is visible. The last row records the failure the diff prevents: a change approved because its effect was not in the artifact reviewed.</desc><rect x="-11" y="-11.7" width="574.21" height="227.7" fill="var(--c-bg)"/><rect x="155.51" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="221.51" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Manifest patch</text><rect x="287.51" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="353.51" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Whole table</text><rect x="419.51" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="485.51" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Route diff</text><text x="143.51" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Shows text changed</text><line x1="0" y1="85" x2="551.51" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="203.44" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="221.51" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="353.51" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">buried</text><text x="485.51" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">n/a</text><text x="143.51" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Shows requests moved</text><line x1="0" y1="125" x2="551.51" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="206.3" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="221.51" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="338.3" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="353.51" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="467.44" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="485.51" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="143.51" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Reveals a captured extent</text><line x1="0" y1="165" x2="551.51" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="206.3" y="135" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="221.51" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="353.51" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">hard</text><rect x="457.1" y="135" width="56.81" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="485.51" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">obvious</text><text x="143.51" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Size to review</text><line x1="0" y1="205" x2="551.51" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="221.51" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">small</text><rect x="299.76" y="175" width="107.51" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="353.51" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">hundreds of routes</text><text x="485.51" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a few lines</text></svg>


```bash
# What this change does to the table, in terms a reviewer can evaluate.
python3 compile_routes.py --registry "$REGISTRY_API" --ref main > /tmp/before.json
python3 compile_routes.py --registry "$REGISTRY_API" --ref HEAD > /tmp/after.json

python3 - <<'PY'
import json
before = {r["id"]: r for r in json.load(open("/tmp/before.json"))["routes"]}
after  = {r["id"]: r for r in json.load(open("/tmp/after.json"))["routes"]}
for rid in sorted(after.keys() - before.keys()):   print(f"+ {rid} -> {after[rid]['backend']}")
for rid in sorted(before.keys() - after.keys()):   print(f"- {rid}")
for rid in sorted(before.keys() & after.keys()):
    if before[rid] != after[rid]:
        print(f"~ {rid}: priority {before[rid]['priority']} -> {after[rid]['priority']}")
PY
```

### 4. Deploy as a full replacement, never a patch

```bash
# Idempotent by construction: applying the same table twice changes nothing, and
# rolling back is a rebuild from a previous registry state rather than an undo.
gateway-cli apply --table /tmp/after.json --env "$GATEWAY_ENV" --replace

# Confirm the live table's digest matches what was compiled.
gateway-cli describe --env "$GATEWAY_ENV" | jq -r .table_version
jq -r .version /tmp/after.json
```

<svg viewBox="-15 -61.38 748 148.07" role="img" aria-labelledby="gen-rollback-t gen-rollback-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="gen-rollback-t">Rollback under generation: rebuild from a prior registry state</title><desc id="gen-rollback-d">Five stages of a rollback. A bad route reaches production and is noticed. The registry is reverted to its previous state rather than the table being edited. The table is recompiled from that state, producing the same digest it had before. It is deployed as a full replacement, and the live digest is compared against the compiled one to confirm. Nothing in this sequence requires anyone to remember what changed, which is the property a hand-edited table cannot offer.</desc><defs><marker id="gen-rollback-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker></defs><rect x="-15" y="-61.38" width="748" height="148.07" fill="var(--c-bg)"/><line x1="0" y1="0" x2="718" y2="0" stroke="var(--c-text-soft)" stroke-width="2" fill="none" marker-end="url(#gen-rollback-a-muted)"/><circle cx="70" cy="0" r="7" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="0"/><line x1="70" y1="-8" x2="70" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="70" y="-30" font-size="11.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">bad route live</text><text x="70" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">noticed</text><circle cx="210" cy="0" r="7" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="0"/><line x1="210" y1="8" x2="210" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="210" y="40" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">revert registry</text><text x="210" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">not the table</text><circle cx="350" cy="0" r="7" fill="var(--c-azure)" stroke="var(--c-azure)" stroke-width="0"/><line x1="350" y1="-8" x2="350" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="350" y="-30" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">recompile</text><text x="350" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">same digest as before</text><circle cx="490" cy="0" r="7" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="0"/><line x1="490" y1="8" x2="490" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="490" y="40" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">deploy --replace</text><text x="490" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">atomic</text><circle cx="630" cy="0" r="7" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="0"/><line x1="630" y1="-8" x2="630" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="630" y="-30" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">digests match</text><text x="630" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">confirmed</text><text x="350" y="74" font-size="9.6" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">No step requires remembering what changed — the registry state is the record</text></svg>


## Configuration Reference

| Element | Value | Effect |
| --- | --- | --- |
| Input | Registry manifests only | Nothing is hand-added |
| Precedence | `len(match) * 100` | Specificity, not file order |
| Ambiguity | Compile failure, both owners named | Never a runtime coin flip |
| Backend check | Compile failure | A route with no backend is a `503` in waiting |
| Table digest | SHA-256 of the sorted routes | Drift detection and rollback identity |
| Deploy mode | `--replace` | Full replacement is idempotent; a patch is not |
| Rollback | Rebuild from a prior registry ref | No hand-crafted undo |

## Common Failure Modes & Fixes

**The digest changes on every compile with no manifest change.**
Root cause: a non-deterministic input — a timestamp, an unsorted dictionary, a set iteration. Fix: sort everything before hashing; without determinism the digest cannot detect drift.

**Two domains conflict and the build passes.**
Root cause: their match conditions differ by one inert field, so the priorities differ and the ambiguity check does not fire — yet both still match a real request. Fix: check for *overlapping* match sets, not identical ones, whenever priorities are close.

**A generated route is edited by hand in an incident.**
Root cause: entirely understandable and it will happen. Fix: make the next compile overwrite it and alert on the divergence, so the fix is captured in a manifest rather than living in the gateway until someone rebuilds.

**Reviewers approve a change that moves traffic unexpectedly.**
Root cause: the review artifact was the manifest patch. Fix: the route diff above; a rule intended to add a domain that captures a neighbour's extent shows up as routes moving, which the patch does not reveal.

**Deploy succeeds and old routes persist.**
Root cause: applying as a patch rather than a replacement. Fix: `--replace`; incremental application is how orphaned routes accumulate.

## FAQ

### Why derive precedence from specificity rather than declaring it?

Because a declared priority is a number someone has to choose, and choosing it correctly requires knowing every other route — which is exactly the global knowledge the generation step has and a manifest author does not. Deriving it from match specificity gives the intuitive behaviour for free: a route matching on domain, CRS and matrix set beats one matching on domain alone, which is what anyone would expect. Where two routes genuinely tie, that is an ambiguity worth failing the build over rather than resolving with an arbitrary tiebreak.

### Should the gateway table live in version control?

The manifests should; the table should not. Committing a generated artifact invites someone to edit it, and the moment that happens the generation step stops being the source of truth. Keeping the digest in the deployment record gives the same auditability — any live table traces to a registry state and therefore to the manifests that produced it — without creating a file whose relationship to its inputs is a convention rather than a guarantee.

### How does this handle a domain with an unusual routing need?

Through a manifest field rather than a hand-written route. A domain needing an extra match condition, a non-standard path, or a specific timeout declares it in the manifest, and the compiler emits the corresponding route. If the compiler cannot express it, that is a signal the platform's routing model needs extending — and extending it in one place is far better than one domain having a bespoke route that every future refactor has to remember.

### What happens during the window between compile and deploy?

Nothing, because the compile is read-only and produces an artifact. The deploy is the only mutating step, it is a full replacement, and it is atomic at the gateway. A compile that fails deploys nothing; a deploy that fails leaves the previous table live. That property is what makes it safe to compile on every pull request, which is what turns routing conflicts into build failures rather than production incidents.

### Can a domain see the routes generated for it?

It should, and exposing them removes a common source of confusion. A domain engineer looking at a manifest cannot easily predict which routes it produces, and a routing question that requires reading the compiler is a question that becomes a support ticket. Publishing the generated routes per product in the catalog — the match conditions, the derived priority, the backend — lets a domain confirm that what they declared is what will be matched, before they discover otherwise from a `404`. It also makes the ownership column in the table useful: any route in production traces to a manifest and therefore to a team, which is exactly what an on-call engineer needs at three in the morning.

## Related

- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — the parent topic and the generation rationale
- [Mapping API Gateways to Distributed GIS Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/mapping-api-gateways-to-distributed-gis-endpoints/) — the route table's runtime behaviour
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — the precedence and default rules this enforces

# SPIFFE Workload Identity for Spatial Services

Mutual TLS proves that two workloads share a certificate authority; it does not, on its own, say who they are in terms a spatial policy can reason about. SPIFFE closes that gap by giving every workload a structured, verifiable identity that a policy can match on — and, more importantly for a geospatial estate, one that can carry the spatial scope a workload is entitled to. This guide issues those identities, binds them to domains, and writes the policy that refuses a correctly-authenticated caller asking outside its region. It implements the authentication and scope layers of [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and it complements [Enforcing mTLS Between Spatial Domains](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/enforcing-mtls-between-spatial-domains/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | SPIRE server and agents, `spire-server` CLI, OPA ≥ 0.60 | Identity issuance is separate from policy |
| Mesh | Sidecars able to consume SVIDs | mTLS must already be `STRICT` |
| Naming | A trust domain per estate, paths per domain and workload | The path is what policy matches on |
| Scope data | Each workload's permitted extent, in `EPSG:4326` | Scope is data, not code |
| Access roles | `platform-engineer` registers; `domain-owner` approves scope | Scope grants are governed |
| Environment | `TRUST_DOMAIN`, `SPIRE_SERVER` | Exported before running |

## Step-by-Step Implementation

### 1. Design the identity namespace before issuing anything

The SPIFFE ID is what every policy will match on for years, so its shape matters more than the issuance mechanics.

```
# spiffe://<trust domain>/<estate role>/<domain>/<workload>
spiffe://mesh.internal/domain/cadastre/tile-renderer
spiffe://mesh.internal/domain/cadastre/pipeline-worker
spiffe://mesh.internal/domain/logistics/router
spiffe://mesh.internal/platform/catalog
spiffe://mesh.internal/platform/gateway
```

<svg viewBox="-11.7 -11.7 563.02 291.4" role="img" aria-labelledby="spiffe-ns-t spiffe-ns-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="spiffe-ns-t">The identity namespace, and the grants each level makes expressible</title><desc id="spiffe-ns-d">Four levels of the SPIFFE path read bottom to top. The trust domain names the estate. The estate role separates domain workloads from platform components, so a grant to domain workloads cannot reach the gateway. The domain segment lets a policy grant every workload in one domain by prefix without enumerating them. The workload segment identifies the specific service. The annotations record what each level buys, which is why the namespace shape is worth settling before any registration exists.</desc><rect x="-11.7" y="-11.7" width="563.02" height="291.4" fill="var(--c-bg)"/><rect x="0" y="0" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-green-text)" font-weight="700">workload</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">tile-renderer</text><line x1="428" y1="29" x2="446" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="32.5" font-size="9.6" fill="var(--c-text-soft)">the specific service</text><rect x="0" y="70" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-teal-text)" font-weight="700">domain</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">cadastre</text><line x1="428" y1="99" x2="446" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="102.5" font-size="9.6" fill="var(--c-text-soft)">prefix grants</text><rect x="0" y="140" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">estate role</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">domain | platform</text><line x1="428" y1="169" x2="446" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="172.5" font-size="9.6" fill="var(--c-text-soft)">keeps grants apart</text><rect x="0" y="210" width="420" height="58" rx="9" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="16" y="236" font-size="12.8" fill="var(--c-text-soft)" font-weight="700">trust domain</text><text x="16" y="253" font-size="9.2" fill="var(--c-text-soft)">mesh.internal</text><line x1="428" y1="239" x2="446" y2="239" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="242.5" font-size="9.6" fill="var(--c-text-soft)">the estate</text></svg>


Two properties are worth preserving deliberately. The domain appears as its own path segment, so a policy can grant "any workload in the cadastre domain" without enumerating workloads. And platform components live under a distinct prefix, so a policy that grants domain workloads something does not accidentally grant it to the gateway.

**Verify** the namespace supports the grants you expect to write, before it has any registrations in it:

```bash
# A prefix match should express "every cadastre workload" cleanly.
echo 'spiffe://mesh.internal/domain/cadastre/tile-renderer' \
  | grep -qE '^spiffe://mesh\.internal/domain/cadastre/' && echo "prefix grant works"
```

### 2. Register workloads with selectors, not with secrets

```bash
# Registration binds an identity to attestable properties of the workload — its
# service account and namespace — rather than to a credential someone must copy.
spire-server entry create \
  -spiffeID "spiffe://${TRUST_DOMAIN}/domain/cadastre/tile-renderer" \
  -parentID "spiffe://${TRUST_DOMAIN}/spire/agent/k8s_psat/cluster-a" \
  -selector "k8s:ns:cadastre" \
  -selector "k8s:sa:tile-renderer" \
  -selector "k8s:pod-label:app:tile-renderer" \
  -ttl 3600

spire-server entry show -spiffeID "spiffe://${TRUST_DOMAIN}/domain/cadastre/tile-renderer"
```

**Verify** the selectors are specific enough that a different workload in the same namespace cannot obtain the identity:

<svg viewBox="-11 -11.7 469.61 227.7" role="img" aria-labelledby="spiffe-selectors-t spiffe-selectors-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="spiffe-selectors-t">How specific the attestation selectors need to be</title><desc id="spiffe-selectors-d">Four selector combinations judged on whether a different workload in the same namespace could obtain the identity. Namespace alone lets any pod in that namespace attest successfully. Namespace plus service account is much tighter and still allows any pod using that account. Adding a pod label narrows it further. All three together are the recommended combination. The final row records the check that matters: a pod carrying the namespace and nothing else must fail attestation, and testing that is the only way to know.</desc><rect x="-11" y="-11.7" width="469.61" height="227.7" fill="var(--c-bg)"/><rect x="120" y="0" width="163.45" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="201.73" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Another pod could attest</text><rect x="283.45" y="0" width="163.45" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="365.18" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Verdict</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">namespace only</text><line x1="0" y1="85" x2="446.91" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="162.57" y="55" width="78.32" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="201.73" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">any pod in it</text><rect x="333.55" y="55" width="63.25" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="365.18" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">too broad</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">+ service account</text><line x1="0" y1="125" x2="446.91" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="201.73" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">any pod using it</text><text x="365.18" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">better</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">+ pod label</text><line x1="0" y1="165" x2="446.91" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="201.73" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">matching pods only</text><text x="365.18" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">better still</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">all three</text><line x1="0" y1="205" x2="446.91" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="153.38" y="175" width="96.7" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="201.73" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">effectively none</text><rect x="336.41" y="175" width="57.54" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="365.18" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">use this</text></svg>


```bash
# A pod with the namespace but not the service account must fail attestation.
kubectl -n cadastre run probe --image=curlimages/curl --serviceaccount=default \
  --rm -it --restart=Never -- \
  sh -c 'curl -s --unix-socket /run/spire/sockets/agent.sock http://localhost/svid || echo "denied"'
```

### 3. Attach spatial scope to the identity

This is the layer generic zero-trust guidance omits, and the one that matters most in a spatial estate.

```rego
# spatial_scope.rego — a correctly authenticated caller can still be out of scope.
package mesh.authz

import future.keywords.if
import future.keywords.in

default allow := false

# The scope registry is data, keyed by SPIFFE ID. Grants are reviewed, not coded.
scopes := data.spatial_scopes

allow if {
    # 1. Authentication: a verified SPIFFE ID, not a self-asserted header.
    input.caller.spiffe_id != ""
    input.caller.verified == true

    # 2. Authorization: default-deny, so an unlisted workload reaches nothing.
    some grant in scopes[input.caller.spiffe_id]
    grant.product == input.request.product
    input.request.action in grant.actions

    # 3. Spatial scope: the request extent must sit inside the granted extent.
    within_scope(input.request.bbox, grant.extent)
}

within_scope(request_bbox, granted) if {
    granted == "*"                                   # estate-wide grant, used sparingly
}

within_scope(request_bbox, granted) if {
    granted != "*"
    request_bbox[0] >= granted[0]
    request_bbox[1] >= granted[1]
    request_bbox[2] <= granted[2]
    request_bbox[3] <= granted[3]
}

# The denial reason is returned so a caller learns which layer refused them.
deny_reason := "unauthenticated" if not input.caller.verified
deny_reason := "no grant for product" if {
    input.caller.verified
    not scopes[input.caller.spiffe_id]
}
deny_reason := "extent outside granted scope" if {
    input.caller.verified
    scopes[input.caller.spiffe_id]
    not allow
}
```

<svg viewBox="-11.7 -12 676.71 224.9" role="img" aria-labelledby="spiffe-layers-t spiffe-layers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="spiffe-layers-t">Three checks a request passes, and the one that generic zero trust omits</title><desc id="spiffe-layers-d">A request is checked for a verified SPIFFE identity, then against a default-deny grant for the requested product and action, then for whether its extent sits inside the granted scope. Only a request passing all three is served. Each check drops onto a rail with its own denial reason, so a caller learns which layer refused them. The third check is the one generic zero-trust guidance omits, and its absence is what turns a region-scoped grant into estate-wide access.</desc><defs><marker id="spiffe-layers-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="spiffe-layers-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="676.71" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="126.77" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="63.39" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Verified identity</text><text x="63.39" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">SVID, not a header</text><rect x="183.24" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="241.24" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Grant exists</text><text x="241.24" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">default deny</text><rect x="354.42" y="0" width="122.53" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="415.69" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Extent in scope</text><text x="415.69" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">the omitted layer</text><rect x="537.01" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="595.01" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Served</text><text x="595.01" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">and audited</text><line x1="130.77" y1="33" x2="179.24" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#spiffe-layers-a-muted)"/><text x="155.01" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">verified</text><line x1="303.24" y1="33" x2="350.42" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#spiffe-layers-a-muted)"/><text x="326.83" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">granted</text><line x1="480.95" y1="33" x2="533.01" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#spiffe-layers-a-muted)"/><text x="506.98" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">in scope</text><line x1="63.39" y1="66" x2="63.39" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="69.39" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">unauthenticated</text><line x1="241.24" y1="66" x2="241.24" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="247.24" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">no grant for product</text><line x1="415.69" y1="66" x2="415.69" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="421.69" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">extent outside scope</text><line x1="63.39" y1="168" x2="478.1" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#spiffe-layers-a-warn)"/><rect x="484.1" y="135" width="168.91" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="568.56" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Denied, with the reason</text><text x="568.56" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">caller learns which layer</text></svg>


```json
{
  "spatial_scopes": {
    "spiffe://mesh.internal/domain/logistics/router": [
      {"product": "cadastre/parcels", "actions": ["read"],
       "extent": [-2.0, 49.5, 2.0, 53.0]}
    ],
    "spiffe://mesh.internal/platform/catalog": [
      {"product": "*", "actions": ["read_metadata"], "extent": "*"}
    ]
  }
}
```

**Verify** the scope check refuses a caller who passes authentication and authorization:

```bash
opa eval -d spatial_scope.rego -d scopes.json \
  -i <(echo '{"caller":{"spiffe_id":"spiffe://mesh.internal/domain/logistics/router","verified":true},
              "request":{"product":"cadastre/parcels","action":"read","bbox":[-8,45,8,58]}}') \
  'data.mesh.authz.allow'
# false — the requested extent reaches outside the granted region.
```

### 4. Log identity, extent and version together

```python
# audit.py — the record that answers the question an audit actually asks.
def audit(request, decision) -> dict:
    return {
        "spiffe_id": request.caller.spiffe_id,
        "verified": request.caller.verified,
        "product": request.product,
        "version": request.resolved_version,
        "extent_wkt": request.bbox_wkt,        # WHAT was read, not merely that
        "decision": "allow" if decision.allow else "deny",
        "deny_reason": decision.reason,
        "timestamp": request.received_at,
    }
```

## Configuration Reference

| Element | Value | Rationale |
| --- | --- | --- |
| Trust domain | One per estate | Cross-estate federation is a separate decision |
| ID path | `/domain/<domain>/<workload>` | Prefix grants without enumerating workloads |
| Platform prefix | `/platform/<component>` | Domain grants must not reach the gateway |
| SVID TTL | `3600s` | Short enough to bound a compromised credential |
| Selectors | Namespace + service account + label | Namespace alone is too broad |
| Scope | Data, keyed by SPIFFE ID | Grants are reviewed, not coded |
| Default | Deny | An unlisted workload reaches nothing |
| Audit fields | Identity, extent, version | Extent is the field usually missing |

## Common Failure Modes & Fixes

**A workload obtains an identity it should not have.**
Root cause: selectors too broad — usually namespace only, so any pod in that namespace attests successfully. Fix: add the service account and a pod label; test with a pod that has the namespace and nothing else.

**Policy passes and a caller reads outside its region.**
Root cause: the extent is not part of the policy input, so scope cannot be evaluated. Fix: the request extent must be a first-class field the gateway extracts, not a query parameter buried in a filter expression.

**Every caller is denied after enabling default-deny.**
Root cause: correct and expected — the scope registry is empty. Fix: populate grants before switching the default; run in a log-only mode first to enumerate who would have been denied.

**SVID rotation causes intermittent failures.**
Root cause: the workload caches the certificate beyond its TTL and does not reload. Fix: consume the SVID through the workload API and reload on rotation; a one-hour TTL with an application that reads at start-up fails hourly.

**The audit log cannot answer which parcels a caller saw.**
Root cause: the extent was not recorded. Fix: capture it at decision time; the URL is aggregated away long before anyone asks.

## FAQ

### Is SPIFFE necessary if mTLS is already `STRICT`?

`STRICT` mTLS establishes that a peer holds a certificate from the mesh CA, which is genuinely valuable and stops an unauthenticated workload connecting. What it does not give you is an identity structured enough to write policy against — a certificate's subject in a service mesh is typically the service account, which conflates workloads that should be distinguished and cannot express the domain a workload belongs to without string parsing. SPIFFE makes the identity a first-class, hierarchical, verifiable name, which is what turns "authenticated" into "authorized to do this, here".

### Why put spatial scope in policy data rather than in the identity?

Because scope changes and identity should not. A workload's SPIFFE ID is stable for its lifetime and is what audit records reference; its permitted extent changes when a team's operating region expands, a contract is signed, or a jurisdiction changes. Keeping scope as policy data keyed by identity means a scope change is a reviewed data update rather than a re-issuance, and it keeps the audit trail's identity references stable across those changes.

### How coarse should the granted extent be?

As coarse as the workload's genuine need and no coarser, expressed as a bounding box where possible for cheap evaluation. A logistics router operating in one country should be granted that country's envelope rather than the estate, and the review question at grant time is simply whether the requested extent matches the workload's stated purpose. Estate-wide grants should exist — the catalog needs one — and should be few enough that listing them is a short conversation.

### Does the extent check belong in the gateway or the domain?

The gateway, because it is the component that already knows the identity and the requested extent, and because a check performed once at the boundary cannot be bypassed by a path that reaches a domain another way. The domain should still refuse a request that arrives without a verified identity, as defence in depth — but duplicating the scope evaluation in every domain multiplies the places a grant change has to reach, which is how scope enforcement drifts.

### What happens when a workload legitimately needs a wider extent temporarily?

Grant it explicitly, with an expiry, and record the grant as its own auditable event. Temporary scope widening is a real need — a disaster response, a one-off national analysis — and the failure mode to avoid is a permanent widening applied under time pressure that nobody revisits. Because scope lives in policy data keyed by identity, a time-bounded grant is a data change with a `not_after` field rather than a re-issuance, and an expired grant simply stops matching. Logging the grant, its requester and its justification alongside the access records it enables is what makes the temporary widening defensible later.

## Related

- [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) — the parent topic and the three-layer model
- [Enforcing mTLS Between Spatial Domains](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/enforcing-mtls-between-spatial-domains/) — the transport layer this builds identity on
- [Federated Query and Cross-Domain Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/federated-query-and-cross-domain-spatial-joins/) — why a join composes entitlements rather than inheriting them

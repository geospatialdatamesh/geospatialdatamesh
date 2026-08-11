# Zero-Trust Security for Spatial Endpoints

Treating every tile request, feature query, and geocoding call as untrusted until a cryptographic workload identity and an explicit authorization policy say otherwise — never trusting the network the request arrived on. In a federated geospatial estate, the vector engine, raster tile server, and geocoding resolver each live in a different failure domain owned by a different team, and the flat internal network between them is exactly where lateral movement happens once a single token leaks. This page sits within the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) and reframes ingress security as a per-request identity decision rather than a perimeter firewall: mutual TLS proves *who* is calling, SPIFFE identities bind that proof to a specific domain workload, and an external authorization policy decides whether this caller may touch this OGC API endpoint at all. It builds directly on the edge contract described in [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) and shares its enforcement surface with the [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) validated one hop later.

*Figure — A caller presents a client certificate at the mTLS ingress; a SPIFFE identity is derived and passed to the authorization policy, which either forwards to the owning domain endpoint or returns a deny.*

<svg viewBox="0 0 760 430" role="img" aria-labelledby="zt-title zt-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:760px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="zt-title">Zero-trust request path for spatial endpoints</title>
  <desc id="zt-desc">A client workload presents a client certificate to the ingress, which terminates mutual TLS and verifies the peer certificate against the trust bundle. The verified SPIFFE identity is extracted and handed to an external authorization policy engine, which evaluates whether the caller may reach the requested OGC API tile or vector endpoint. On allow, the request is forwarded to the owning domain endpoint; on deny, the policy returns a 403 without ever contacting the backend.</desc>
  <defs>
    <marker id="zt-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="760" height="430" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="180" y1="90" x2="230" y2="90" marker-end="url(#zt-arrow)"/>
    <line x1="410" y1="90" x2="460" y2="90" marker-end="url(#zt-arrow)"/>
    <path d="M560 118 V180 H360 V214" marker-end="url(#zt-arrow)"/>
    <path d="M560 118 V320 H640 V340" marker-end="url(#zt-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- Client -->
    <rect x="20" y="60" width="160" height="60" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="100" y="86" font-size="13.5" font-weight="700" text-anchor="middle">Client workload</text>
    <text x="100" y="106" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">presents client cert</text>
    <!-- Ingress mTLS -->
    <rect x="230" y="52" width="180" height="76" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.8"/>
    <text x="320" y="78" font-size="13.5" font-weight="700" text-anchor="middle">Ingress mTLS</text>
    <text x="320" y="97" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">terminate + verify peer</text>
    <text x="320" y="115" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">against trust bundle</text>
    <!-- Authz policy -->
    <rect x="460" y="52" width="200" height="76" rx="10" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.8"/>
    <text x="560" y="78" font-size="13.5" font-weight="700" text-anchor="middle">Authorization policy</text>
    <text x="560" y="97" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">SPIFFE identity in</text>
    <text x="560" y="115" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">allow / deny out</text>
    <!-- Domain endpoint -->
    <rect x="260" y="214" width="200" height="76" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="360" y="240" font-size="13" font-weight="700" fill="var(--c-teal)" text-anchor="middle">Domain endpoint</text>
    <text x="360" y="260" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">OGC API tiles / vector</text>
    <text x="360" y="278" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">allow path</text>
    <!-- Deny -->
    <rect x="560" y="340" width="160" height="60" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="2"/>
    <text x="640" y="366" font-size="13" font-weight="700" fill="var(--c-amber-text)" text-anchor="middle">403 deny</text>
    <text x="640" y="386" font-size="11" fill="var(--c-text-soft)" text-anchor="middle">backend never contacted</text>
  </g>
</svg>

## Architectural Boundaries & Design Rationale

Zero trust for spatial endpoints rests on one inversion: the network is assumed hostile, so authority comes from a verifiable workload identity rather than from an IP range, a VPC boundary, or a shared secret baked into a sidecar. Each domain workload — the cadastral vector engine, the imagery mosaic service, the geocoding resolver — is issued a short-lived X.509 SVID (SPIFFE Verifiable Identity Document) whose trust domain and path encode exactly which service it is. A request from `spiffe://mesh.internal/ns/geocode/sa/resolver` is a first-class, cryptographically attested fact, not a claim in a header that any compromised pod could forge. This is what makes ownership enforceable at the wire: the same domain model that drives [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) is now the identity a policy engine evaluates before a single tile byte is served.

The boundary this closes is lateral traversal. In a flat mesh, a token stolen from a low-sensitivity geocoding consumer can be replayed against a cadastral feature store because the network path exists and nothing re-checks identity per hop. Zero trust breaks that by requiring mutual TLS on every internal edge and an explicit authorization decision at every endpoint, so a caller with a valid geocode identity but no cadastral entitlement is denied at the vector service itself — not merely at the perimeter it already crossed. Three enforcement layers stack to make this deterministic:

1. **Transport identity** — mTLS with peer-certificate verification against a rotating trust bundle; no plaintext internal hop is permitted.
2. **Workload identity** — the SPIFFE SVID is extracted from the verified peer certificate and becomes the authenticated principal.
3. **Authorization** — an external policy engine (OPA, or Envoy's native `AuthorizationPolicy`) evaluates principal, method, path, and spatial context before the backend is reached.

Because identity is verified independently at each edge, this layer composes cleanly with routing rather than replacing it. The gateway still resolves *which* domain owns a path; zero trust decides *whether this caller* may reach it. The finest-grained rule set — enforcing STRICT mTLS between individual domain workloads and requiring a valid identity in the authorization policy — is covered operationally in [Enforcing mTLS Between Spatial Domains](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/enforcing-mtls-between-spatial-domains/).

## Specification & Contract Reference

A zero-trust endpoint publishes an explicit contract: which identities may call it, over what transport, and what an authorization decision guarantees. The surface below is the minimum a spatial domain enforces before serving an OGC API request.

| Field / Control | Scope | Required | Constraint / Default |
| --- | --- | --- | --- |
| mTLS mode | Mesh peer policy | Yes | `STRICT`; plaintext peers rejected at transport |
| Peer trust bundle | Ingress + sidecar | Yes | Rotated ≤ 24h; verified against SPIFFE trust domain |
| SPIFFE SVID | Workload identity | Yes | `spiffe://<trust-domain>/ns/<domain>/sa/<service>` |
| SVID TTL | Identity lifetime | Yes | ≤ 1h; auto-rotated by SPIRE agent |
| `source.principals` | Authz rule | Yes | Exact SPIFFE ID or namespace glob; empty → deny |
| `operation.methods` | Authz rule | Yes | `GET` for tiles/features reads; writes scoped separately |
| `operation.paths` | Authz rule | Yes | `/collections/*`, `/tiles/*`, `/tileMatrixSets/*` |
| Default action | Authz policy | Yes | `DENY` (allow-list model; unmatched request → `403`) |
| `Idempotency-Key` | Header | Write ops | Replays return original result within TTL, unchanged auth outcome |

Two properties are non-negotiable. First, the policy is an **allow-list**: the absence of a matching rule is a deny, so a newly deployed endpoint is closed until an identity is explicitly granted access, never open by default. Second, authorization is **idempotent and side-effect-free** — evaluating the same principal, method, path, and spatial context yields the same decision every time, and a retried request (carrying the same `Idempotency-Key` for writes) is authorized identically without double-charging a downstream mutation. These mirror the versioned enforcement already applied by [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/): identity is checked at the same edge where the payload schema is, so a request that passes one gate meets the other in the same hop.

## Production Implementation

Zero trust is configured declaratively and shipped through GitOps so the identity and authorization posture is versioned alongside the routes it protects. The first manifest turns on STRICT mutual TLS for a domain namespace and pins an authorization policy that only admits the gateway and named sibling domains carrying a valid SPIFFE identity. Zero-trust is explicit here: the `DENY`-by-default `AuthorizationPolicy` means an unauthenticated or unlisted principal never reaches the tile server, and the STRICT `PeerAuthentication` guarantees the identity was cryptographically verified rather than asserted in a header.

```yaml
# Istio: require verified mTLS on every inbound edge of the cadastral domain,
# then allow ONLY named workload identities to reach its OGC API endpoints.
# Zero-trust: STRICT rejects any plaintext peer; the AuthorizationPolicy is an
# allow-list, so an unmatched principal falls through to an implicit 403 DENY.
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: cadastral-mtls-strict
  namespace: cadastral
spec:
  mtls:
    mode: STRICT            # no plaintext hop permitted into this domain
---
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: cadastral-endpoint-authz
  namespace: cadastral
spec:
  selector:
    matchLabels:
      app: wfs-feature-engine
  action: ALLOW            # default action for unmatched requests is DENY
  rules:
    - from:
        - source:
            principals:     # SPIFFE identities, derived from the verified cert
              - "cluster.local/ns/gateway/sa/geospatial-gateway"
              - "cluster.local/ns/routing/sa/cross-domain-router"
      to:
        - operation:
            methods: ["GET"]
            paths:
              - "/collections/*"     # OGC API Features
              - "/tiles/*"           # OGC API Tiles
              - "/tileMatrixSets/*"
```

<svg viewBox="-1.7 -11.7 552.61 292.9" role="img" aria-labelledby="zt-scope-t zt-scope-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="zt-scope-t">A call that authenticates and authorizes correctly and is still refused on extent</title><desc id="zt-scope-d">A logistics workload calls the cadastral domain. Mutual TLS establishes its identity, which the authorization policy recognises as permitted to read parcels. The policy then evaluates the request extent against the scope attached to that identity, finds the requested bounding box reaches outside the workload operating region, and refuses. The audit record captures identity, requested extent and product version together. The exchange is the point of the whole section: two of the three layers passed, and only the spatial-scope check stood between a correctly authenticated caller and the national cadastre.</desc><defs><marker id="zt-scope-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="zt-scope-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="zt-scope-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="552.61" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="117.3" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="68.65" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Logistics workload</text><line x1="68.65" y1="44" x2="68.65" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="147.3" y="0" width="117.3" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="205.95" y="24" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Sidecar (mTLS)</text><line x1="205.95" y1="44" x2="205.95" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="284.6" y="0" width="117.3" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="343.25" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Policy engine</text><line x1="343.25" y1="44" x2="343.25" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="421.9" y="0" width="117.3" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="480.56" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Cadastral domain</text><line x1="480.56" y1="44" x2="480.56" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="72.65" y1="62" x2="201.95" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#zt-scope-a-brand)"/><text x="137.3" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">request + client cert</text><line x1="209.95" y1="102" x2="339.25" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#zt-scope-a-ok)"/><text x="274.6" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">identity verified</text><line x1="347.25" y1="142" x2="339.25" y2="142" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#zt-scope-a-ok)"/><text x="343.25" y="134" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">may read parcels — yes</text><line x1="347.25" y1="182" x2="339.25" y2="182" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#zt-scope-a-bad)"/><text x="343.25" y="174" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">extent within scope — no</text><line x1="339.25" y1="222" x2="72.65" y2="222" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#zt-scope-a-bad)"/><text x="205.95" y="214" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">403, extent out of scope</text><text x="205.95" y="236" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">authenticated and authorized, still refused</text></svg>


The second layer handles decisions too rich for a static match — for example "this geocoding identity may read parcel features only when the requested `bbox` falls inside its licensed extent." That logic lives in a Rego policy evaluated by OPA, keeping the spatial authorization rules in one auditable, testable place. Idempotency again matters: `opa eval` is a pure function of its input document, so replaying the same decision request returns the same allow/deny without side effects.

```rego
# authz.rego — decide whether a SPIFFE identity may read a spatial collection
# within a bounded extent. Pure function: same input -> same decision (idempotent).
package spatial.authz

import rego.v1

default allow := false

# Allow reads when the caller's identity is entitled to the collection AND
# the requested bbox is fully contained by the identity's licensed extent.
allow if {
    input.method == "GET"
    some grant in data.entitlements[input.principal]
    grant.collection == input.collection
    bbox_within(input.bbox, grant.extent)
}

bbox_within(req, lic) if {
    req[0] >= lic[0]   # minx
    req[1] >= lic[1]   # miny
    req[2] <= lic[2]   # maxx
    req[3] <= lic[3]   # maxy
}
```

```bash
# Evaluate the policy for a concrete request. A denied caller returns false
# and the endpoint is never contacted. Bbox is in EPSG:4326 (lon/lat).
opa eval -d authz.rego -d entitlements.json \
  -i request.json 'data.spatial.authz.allow'
# request.json: {"principal":"cluster.local/ns/geocode/sa/resolver",
#   "method":"GET","collection":"parcels",
#   "bbox":[-1.2,52.6,-1.0,52.8]}   # -> "result": false  (no cadastral grant)
```

Both manifests are policy-as-code: they are reviewed, promoted through CI that runs `opa test` on the Rego and validates the Istio CRDs against a staging mesh, and rolled out only after the identity plane confirms every named principal resolves to a live SPIFFE SVID.

## Diagnostic Runbook

When a spatial call is rejected under zero trust, the failure is almost always identity, trust-bundle freshness, or an authorization rule — not the endpoint's business logic. Work the steps in order; each isolates one layer of the decision.

1. **Read the response code and flag.** A `403` with an Envoy `RBAC: access denied` log means the request authenticated but no authorization rule matched. A TLS handshake failure (no `403`, connection reset) means the request never reached the policy layer — jump to step 3.
2. **Confirm the caller's SPIFFE identity.** Extract the principal the sidecar actually saw; a request routed through an unexpected service account will carry the wrong SVID and fall through the allow-list to a deny.
3. **Verify mTLS mode on the edge.** Confirm the destination namespace is `STRICT` and the caller is injected into the mesh. A plaintext caller into a STRICT peer is rejected at transport before any authorization runs.
4. **Check trust-bundle freshness.** A handshake failure with `certificate signed by unknown authority` points to a stale or unrotated trust bundle; confirm the SPIRE agent rotated SVIDs within their TTL.
5. **Inspect the authorization rule set.** Dump the effective `AuthorizationPolicy` and confirm the caller's principal, HTTP method, and path prefix all match a single rule. A path outside `/collections/*` or `/tiles/*` is denied even for an entitled identity.
6. **Evaluate the Rego decision in isolation.** For extent-scoped denials, run `opa eval` with the exact request document; a `bbox` that exceeds the licensed extent returns `false` and is the intended, not erroneous, outcome.
7. **Correlate with the trace.** Tie the deny to its `trace_id` and confirm no retry masked it — a retried write must return the identical authorization outcome, never a second, differently-authorized attempt.

Zero trust degrades safely: a denied request is a fast, cheap `403` that never loads the backend, which is precisely why it must be distinguished from a genuine outage before paging on-call.

## SLA Targets & Performance Baselines

The identity and authorization plane must add bounded, predictable overhead so domain SLAs stay meaningful. The budgets below are what the zero-trust layer must hold.

| Metric | Target | Alert Threshold | Remediation Action |
| --- | --- | --- | --- |
| mTLS handshake success | `> 99.99%` | `< 99.9%` for 5m | Rotate trust bundle; check SPIRE agent health |
| SVID rotation freshness | `< 60m` age | `> 55m` without rotation | Restart SPIRE agent; verify workload attestation |
| Authorization decision latency | `< 3ms` p99 | `> 10ms` p99 for 5m | Pin OPA bundle in memory; profile policy evaluation |
| External-authz availability | `> 99.99%` | `< 99.95%` | Fail-closed to DENY; scale OPA replicas |
| Unauthorized (`403`) rate | `< 0.5%` baseline | `> 5%` sudden spike | Inspect for credential drift or a bad policy push |
| Policy sync drift | `< 5s` | `> 30s` | Reconcile GitOps; re-apply AuthorizationPolicy |

The authorization engine must **fail closed**: if the external policy service is unreachable, the endpoint denies rather than admits, so a control-plane outage can never silently downgrade a spatial domain to open access. Cache the compiled policy bundle in the sidecar to hold the latency budget without trading away that fail-closed guarantee.

## Authentication Is Not Authorization, and Spatial Scope Is Neither

Zero trust in a spatial estate has three distinct layers that are routinely collapsed into one, and collapsing them is how an estate ends up with strong cryptography and weak access control.

**Authentication** answers *who is calling*. Mutual TLS between domains establishes a cryptographic workload identity, which is a genuine improvement over a shared token — it cannot be replayed from outside the mesh and it cannot be stolen from a log. But it says nothing at all about what the caller may do. A `STRICT` mTLS posture with a permissive authorization policy means every workload in the mesh can reach every domain, mutually authenticated, which is a well-encrypted flat network.

**Authorization** answers *what this identity may do*. Which endpoints, which methods, which products. This is where the domain boundary becomes a trust boundary rather than merely a routing boundary, and it must be default-deny: a new workload should reach nothing until a policy names it. The most common misconfiguration in practice is an authorization policy that lists allowed principals but has no default-deny beneath it, so anything not matched is permitted.

**Spatial scope** answers *over which extent*. This is the layer generic zero-trust guidance does not have, and it is the one that matters most in a geospatial estate. A logistics service legitimately authorized to read the cadastral domain may be entitled to parcels within its operating region and not to the whole national cadastre. Expressing that requires the policy to evaluate the request's extent against a scope attached to the identity — which means the extent must be a first-class part of the request that policy can read, not a query parameter buried in a filter expression.

| Layer | Answers | Mechanism | Failure when omitted |
| --- | --- | --- | --- |
| Authentication | Who is calling | mTLS workload identity | Callers are unattributable |
| Authorization | What may they do | Default-deny policy on identity | An encrypted flat network |
| Spatial scope | Over which extent | Policy over the request extent | Region-scoped access becomes estate-wide |
| Audit | What did they do | Identity + extent + version, logged | No answer after an incident |

<svg viewBox="-11.7 -11.7 628.78 291.4" role="img" aria-labelledby="zt-layers-t zt-layers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="zt-layers-t">Three layers that must fail independently, and what each one alone leaves open</title><desc id="zt-layers-d">Four layers stacked from the bottom up. Authentication through mutual TLS establishes a workload identity; alone it produces an encrypted flat network. Authorization with a default-deny policy decides what that identity may do; alone it grants estate-wide access to whatever it permits. Spatial scope evaluates the request extent against a scope attached to the identity, which is the layer generic zero-trust guidance omits and the one that turns region-scoped access into estate-wide access when missing. Audit records identity, extent and version together, which is what makes the question asked after an incident answerable at all.</desc><rect x="-11.7" y="-11.7" width="628.78" height="291.4" fill="var(--c-bg)"/><rect x="0" y="0" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="16" y="26" font-size="12.8" fill="var(--c-violet-soft)" font-weight="700">Audit</text><text x="16" y="43" font-size="9.2" fill="var(--c-text-soft)">identity + extent + version, logged</text><line x1="428" y1="29" x2="446" y2="29" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="32.5" font-size="9.6" fill="var(--c-text-soft)">omit → no answer after an incident</text><rect x="0" y="70" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="16" y="96" font-size="12.8" fill="var(--c-danger)" font-weight="700">Spatial scope</text><text x="16" y="113" font-size="9.2" fill="var(--c-text-soft)">policy over the request extent</text><line x1="428" y1="99" x2="446" y2="99" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="102.5" font-size="9.6" fill="var(--c-text-soft)">omit → region becomes estate-wide</text><rect x="0" y="140" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="16" y="166" font-size="12.8" fill="var(--c-amber-text)" font-weight="700">Authorization</text><text x="16" y="183" font-size="9.2" fill="var(--c-text-soft)">default-deny on identity</text><line x1="428" y1="169" x2="446" y2="169" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="172.5" font-size="9.6" fill="var(--c-text-soft)">omit → encrypted flat network</text><rect x="0" y="210" width="420" height="58" rx="9" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="16" y="236" font-size="12.8" fill="var(--c-green-text)" font-weight="700">Authentication</text><text x="16" y="253" font-size="9.2" fill="var(--c-text-soft)">mTLS workload identity</text><line x1="428" y1="239" x2="446" y2="239" stroke="var(--c-text-soft)" stroke-width="1.3" fill="none" stroke-dasharray="3 3"/><text x="452" y="242.5" font-size="9.6" fill="var(--c-text-soft)">omit → callers unattributable</text></svg>


The audit row is not decoration. Because spatial data is frequently subject to jurisdictional constraints, the question asked after an incident is rarely "was this authenticated" and almost always "which identity read which extent, at which resolution, at what time". An access log that records the caller and the endpoint but not the requested extent cannot answer it, and no amount of retrospective analysis will recover the extent from a URL that has already been aggregated away.

Finally, **the three layers must fail independently**. A misconfigured authorization policy should not be recoverable by a caller who holds a valid certificate, and a scope violation should not be waivable by an operator with mesh-wide privileges without that waiver itself being logged as a distinct, attributable event.

## Governance & Compliance Notes

Every authorization decision is an auditable governance artifact. The mesh records the SPIFFE principal, method, path, spatial context, and allow/deny outcome in append-only, domain-partitioned streams, and injects W3C Trace-Context at ingress so each decision correlates with the downstream spatial-engine span. Because the policy is committed as code, a reviewer can diff exactly which identity was granted access to which collection and extent, and CI proves the change with `opa test` before it merges. This keeps the security posture aligned with the governed data products catalogued in [Metadata Cataloging for Raster/Vector](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/metadata-cataloging-for-rastervector/), so a consumer-visible endpoint maps to a documented, access-controlled product rather than an ambient network reachability.

Data-residency and least-privilege obligations are enforced at this layer, not documented and hoped for. Extent-scoped Rego rules bind a tenant's vector features to a permitted `bbox`, refusing any request whose spatial context falls outside the licensed region even when the caller's identity is otherwise valid. SVIDs are short-lived by design so a leaked credential expires within the hour, and the allow-list default means a newly onboarded domain is closed until an explicit grant is reviewed and merged. Together these give compliance a deterministic, replayable record: the same request, evaluated against the same committed policy version, always yields the same decision.

## Related

- Up to the parent: [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/)
- [Enforcing mTLS Between Spatial Domains](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/enforcing-mtls-between-spatial-domains/) — the operational procedure for STRICT mTLS between domain workloads
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — the edge contract this identity layer sits behind
- [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — payload validation enforced at the same edge as identity
- [Rate Limiting Spatial API Traffic](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/) — the quota control that pairs with identity at ingress

# Enforcing mTLS Between Spatial Domains

Turning on STRICT mutual TLS between the workloads that make up a federated geospatial estate, so a cross-domain tile or vector call can only succeed when the caller presents a valid, verifiable workload identity — and is refused at transport otherwise. This is the concrete operational procedure behind the [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) model within the broader [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/): you flip Istio's peer authentication to STRICT for each domain namespace, verify with `istioctl` that no plaintext path remains, and require the mTLS-derived principal in the `AuthorizationPolicy` so an unauthenticated caller can never reach a cadastral feature store. It assumes the domain boundaries you are locking down were already drawn per [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Service mesh | Istio `>= 1.20` with sidecar injection enabled | `istio-injection=enabled` on each domain namespace |
| CLI tooling | `istioctl` matching the control-plane version, `kubectl` | Version skew warns on `istioctl authn tls-check` |
| Identity plane | SPIFFE SVIDs issued by Istio citadel or SPIRE | X.509 SVID TTL ≤ 1h, auto-rotated |
| Namespaces | `cadastral`, `geocode`, `gateway` (one per domain) | Each workload runs under a dedicated service account |
| Access role | `mesh-security-admin` (RBAC) | Required to apply `PeerAuthentication` / `AuthorizationPolicy` |
| CRS contract | `EPSG:4326` for feature bbox, `EPSG:3857` for tile delivery | Unchanged by mTLS; validated downstream |
| Baseline mode | Mesh currently in `PERMISSIVE` mode | Migrate to STRICT without dropping in-flight calls |

## Step-by-Step Implementation

Migrate one domain at a time. Enabling STRICT globally before every workload has a sidecar and a valid SVID will hard-fail plaintext callers, so the sequence below tightens transport first, verifies, then requires identity in authorization. Each step ends with a verification command.

### 1. Confirm sidecar injection and current mTLS posture

Before changing anything, confirm every workload in the domain namespace carries an Istio proxy and see whether traffic is already mutually authenticated. A pod without a sidecar cannot present an SVID and will be locked out the moment STRICT is applied.

```bash
kubectl get pods -n cadastral \
  -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.containers[*].name}{"\n"}{end}'
# every pod must list an "istio-proxy" container
```

**Verify:** inspect the effective TLS settings the mesh reports for the workload.

```bash
istioctl x describe pod -n cadastral $(kubectl get pod -n cadastral \
  -l app=wfs-feature-engine -o jsonpath='{.items[0].metadata.name}')
# look for "mTLS: PERMISSIVE" in the current state before you tighten it
```

### 2. Apply STRICT PeerAuthentication to the domain namespace

Scope STRICT mutual TLS to the single domain namespace so the blast radius is one domain, not the mesh. STRICT rejects any plaintext peer at transport — the connection is reset before HTTP is parsed.

<svg viewBox="-11.7 -11.7 632.01 143.28" role="img" aria-labelledby="mtls-migration-t mtls-migration-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="mtls-migration-t">Migrating a namespace to STRICT without dropping in-flight traffic</title><desc id="mtls-migration-d">A namespace moves through three postures. It begins PERMISSIVE, accepting both plaintext and mutual TLS, which is where an un-migrated mesh sits. Sidecar injection is confirmed across every workload, and the telemetry is checked to show that all observed traffic is already mutually authenticated. Only then is STRICT applied, rejecting plaintext. The return path is the reason for the ordering: applying STRICT while any workload still lacks a sidecar breaks that workload immediately, and reverting to PERMISSIVE is the rollback.</desc><defs><marker id="mtls-migration-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="mtls-migration-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="mtls-migration-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-11.7" y="-11.7" width="632.01" height="143.28" fill="var(--c-bg)"/><rect x="0" y="0" width="107.39" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="53.7" y="25" font-size="12" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">PERMISSIVE</text><text x="53.7" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">plaintext + mTLS</text><rect x="219.17" y="0" width="128.12" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="283.23" y="25" font-size="12" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Injection verified</text><text x="283.23" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">every workload</text><rect x="504.61" y="0" width="104" height="56" rx="26" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.7"/><text x="556.61" y="25" font-size="12" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">STRICT</text><text x="556.61" y="42" font-size="8.8" fill="var(--c-text-soft)" text-anchor="middle">plaintext rejected</text><line x1="111.39" y1="28" x2="215.17" y2="28" stroke="var(--c-teal)" stroke-width="1.8" fill="none" marker-end="url(#mtls-migration-a-brand)"/><text x="163.28" y="19" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">sidecars confirmed</text><line x1="351.29" y1="28" x2="500.61" y2="28" stroke="var(--c-green)" stroke-width="1.8" fill="none" marker-end="url(#mtls-migration-a-ok)"/><text x="425.95" y="19" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">telemetry shows 100% mTLS</text><path d="M556.61 56 L556.61 106 L53.7 106 L53.7 61" fill="none" stroke="var(--c-danger)" stroke-width="1.5" marker-end="url(#mtls-migration-a-bad)" stroke-linejoin="round"/><text x="305.15" y="119" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">a workload without a sidecar breaks — revert to PERMISSIVE</text></svg>


```yaml
# strict-cadastral.yaml — require verified mTLS on every inbound edge of the
# cadastral domain. Namespaced, so other domains stay PERMISSIVE until migrated.
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: cadastral-mtls-strict
  namespace: cadastral
spec:
  mtls:
    mode: STRICT
```

```bash
kubectl apply -f strict-cadastral.yaml
```

**Verify:** confirm the policy is active and scoped to the intended namespace.

```bash
kubectl get peerauthentication -n cadastral
istioctl authn tls-check \
  $(kubectl get pod -n geocode -l app=resolver -o jsonpath='{.items[0].metadata.name}').geocode \
  wfs-feature-engine.cadastral.svc.cluster.local
# STATUS must read OK and SERVER must read STRICT for the cadastral destination
```

### 3. Require the mTLS identity in the AuthorizationPolicy

STRICT transport proves the *channel* is encrypted and the peer is verified; it does not by itself restrict *which* verified identity may call. Add an allow-list `AuthorizationPolicy` keyed on the SPIFFE principal so only the gateway and named sibling domains reach the endpoint. Unmatched requests fall through to an implicit `403 DENY`.

<svg viewBox="-11 -11.7 447.77 307.7" role="img" aria-labelledby="mtls-covers-t mtls-covers-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="mtls-covers-t">What STRICT mTLS covers, and the three things it does not</title><desc id="mtls-covers-d">Six threats against whether mutual TLS alone addresses them. It prevents an unauthenticated workload connecting, a plaintext downgrade, and traffic interception inside the mesh. It does not prevent an authenticated workload reading a domain it should not, a stolen but valid token being used from inside the mesh, or a correctly authorized caller requesting an extent outside its scope. The three it misses are precisely the ones authorization policy and spatial scope exist to cover, which is why encryption alone produces a well-encrypted flat network.</desc><rect x="-11" y="-11.7" width="447.77" height="307.7" fill="var(--c-bg)"/><rect x="153.08" y="0" width="135.99" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="221.08" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">mTLS alone</text><rect x="289.08" y="0" width="135.99" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="357.07" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Needs</text><text x="141.08" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Unauthenticated workload</text><line x1="0" y1="85" x2="425.07" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="188.05" y="55" width="66.06" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="221.08" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">prevented</text><text x="357.07" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="141.08" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Plaintext downgrade</text><line x1="0" y1="125" x2="425.07" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="188.05" y="95" width="66.06" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="221.08" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">prevented</text><text x="357.07" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="141.08" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">In-mesh interception</text><line x1="0" y1="165" x2="425.07" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="188.05" y="135" width="66.06" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="221.08" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">prevented</text><text x="357.07" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">—</text><text x="141.08" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Wrong domain read</text><line x1="0" y1="205" x2="425.07" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="179.12" y="175" width="83.93" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="221.08" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">not prevented</text><text x="357.07" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">default-deny policy</text><text x="141.08" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Stolen valid token</text><line x1="0" y1="245" x2="425.07" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="179.12" y="215" width="83.93" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="221.08" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">not prevented</text><text x="357.07" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">workload identity binding</text><text x="141.08" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Out-of-scope extent</text><line x1="0" y1="285" x2="425.07" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="179.12" y="255" width="83.93" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="221.08" y="269.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">not prevented</text><text x="357.07" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">spatial scope policy</text></svg>


```yaml
# authz-cadastral.yaml — only these workload identities, over verified mTLS,
# may GET the OGC API endpoints. Default action for a non-match is DENY.
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: cadastral-endpoint-authz
  namespace: cadastral
spec:
  selector:
    matchLabels:
      app: wfs-feature-engine
  action: ALLOW
  rules:
    - from:
        - source:
            principals:
              - "cluster.local/ns/gateway/sa/geospatial-gateway"
              - "cluster.local/ns/routing/sa/cross-domain-router"
      to:
        - operation:
            methods: ["GET"]
            paths: ["/collections/*", "/tiles/*", "/tileMatrixSets/*"]
```

```bash
kubectl apply -f authz-cadastral.yaml
```

**Verify:** an identity that is not on the allow-list must be denied even over valid mTLS.

```bash
kubectl exec -n analytics deploy/adhoc-client -c istio-proxy -- \
  curl -s -o /dev/null -w "%{http_code}\n" \
  http://wfs-feature-engine.cadastral:8080/collections/parcels/items
# expect 403 — verified mTLS, but principal not in the allow-list
```

### 4. Confirm an authorized cross-domain call still succeeds

Prove the policy admits legitimate traffic. A call from the cross-domain router's identity, over mTLS, to an allow-listed path must return `200`.

<svg viewBox="-1.7 -11.7 686.13 292.9" role="img" aria-labelledby="mtls-verify-t mtls-verify-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="mtls-verify-t">Proving a call was mutually authenticated rather than assumed to be</title><desc id="mtls-verify-d">An operator queries the sidecar telemetry for a specific connection and reads back the peer principal, the mutual TLS mode actually negotiated, and the certificate serial. A connection reporting a peer principal and mode MUTUAL is confirmed. A connection reporting no peer principal was served over plaintext under a PERMISSIVE policy, which is the case that looks identical from the application side and is why the posture is verified from telemetry rather than inferred from configuration.</desc><defs><marker id="mtls-verify-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="mtls-verify-a-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-violet)"/></marker><marker id="mtls-verify-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="mtls-verify-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="686.13" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="207.58" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="113.79" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Operator</text><line x1="113.79" y1="44" x2="113.79" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="237.58" y="0" width="207.58" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="341.36" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Sidecar telemetry</text><line x1="341.36" y1="44" x2="341.36" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="465.15" y="0" width="207.58" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="568.94" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Connection</text><line x1="568.94" y1="44" x2="568.94" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="117.79" y1="62" x2="337.36" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#mtls-verify-a-brand)"/><text x="227.58" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">query connection metadata</text><line x1="345.36" y1="102" x2="564.94" y2="102" stroke="var(--c-violet)" stroke-width="1.7" fill="none" marker-end="url(#mtls-verify-a-accent)"/><text x="455.15" y="94" font-size="9.4" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">read peer principal</text><line x1="564.94" y1="142" x2="345.36" y2="142" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#mtls-verify-a-ok)"/><text x="455.15" y="134" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">principal + mode MUTUAL</text><line x1="337.36" y1="182" x2="117.79" y2="182" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#mtls-verify-a-ok)"/><text x="227.58" y="174" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">confirmed, with certificate serial</text><line x1="337.36" y1="222" x2="117.79" y2="222" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#mtls-verify-a-bad)"/><text x="227.58" y="214" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no principal → plaintext under PERMISSIVE</text><text x="227.58" y="236" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">identical from the app side</text></svg>


```bash
kubectl exec -n routing deploy/cross-domain-router -c istio-proxy -- \
  curl -s -o /dev/null -w "%{http_code}\n" \
  "http://wfs-feature-engine.cadastral:8080/collections/parcels/items?bbox=-1.2,52.6,-1.0,52.8&crs=EPSG:4326"
# expect 200 — allow-listed principal, verified mTLS, permitted path
```

**Verify:** confirm the request was mutually authenticated end to end, not silently downgraded.

```bash
istioctl authn tls-check \
  $(kubectl get pod -n routing -l app=cross-domain-router -o jsonpath='{.items[0].metadata.name}').routing \
  wfs-feature-engine.cadastral.svc.cluster.local
# CLIENT and SERVER must both report STRICT / OK
```

## Configuration Reference

| Field | Scope | Required value | Effect |
|-------|-------|----------------|--------|
| `spec.mtls.mode` | `PeerAuthentication` | `STRICT` | Rejects plaintext peers at transport |
| `metadata.namespace` | `PeerAuthentication` | Domain namespace, e.g. `cadastral` | Scopes STRICT to one domain, bounding blast radius |
| `spec.action` | `AuthorizationPolicy` | `ALLOW` | Turns the rule set into an allow-list; non-match → DENY |
| `source.principals` | Authz rule | SPIFFE ID, e.g. `cluster.local/ns/gateway/sa/geospatial-gateway` | Only these identities pass |
| `operation.methods` | Authz rule | `["GET"]` | Restricts reads; writes granted separately |
| `operation.paths` | Authz rule | `/collections/*`, `/tiles/*`, `/tileMatrixSets/*` | OGC API surface exposed to the caller |
| `selector.matchLabels` | Authz rule | `app: wfs-feature-engine` | Binds the policy to the domain workload |

## Common Failure Modes & Fixes

**All cross-domain calls fail with connection reset immediately after applying STRICT.**
Root cause: a caller workload has no sidecar (not injected) or no valid SVID, so it cannot present a client certificate to the STRICT peer. Fix: confirm injection and restart the caller — `kubectl label ns <caller-ns> istio-injection=enabled --overwrite && kubectl rollout restart deploy/<caller> -n <caller-ns>`.

**`istioctl authn tls-check` reports `CONFLICT`.**
Root cause: a `DestinationRule` sets `tls.mode: DISABLE` (or `SIMPLE`) while `PeerAuthentication` requires STRICT, so client and server disagree on transport. Fix: align the client side — set the `DestinationRule` `trafficPolicy.tls.mode` to `ISTIO_MUTUAL` for that host.

**Authorized identity gets `403` on a path that should be allowed.**
Root cause: the requested path does not match any `operation.paths` glob (for example `/tileMatrixSets` without the trailing segment), so the allow-list does not match and the request is denied. Fix: dump the effective policy and align the path — `kubectl get authorizationpolicy -n cadastral -o yaml | grep -A3 paths`.

**STRICT applied but `tls-check` still shows PERMISSIVE for the destination.**
Root cause: a narrower workload-scoped `PeerAuthentication` (with a `selector`) is overriding the namespace-wide policy. Fix: list all peer policies in the namespace and remove or align the conflicting selector-scoped one — `kubectl get peerauthentication -n cadastral`.

**Health checks start failing after enabling STRICT.**
Root cause: kubelet liveness/readiness probes originate outside the mesh and cannot present an SVID, so STRICT resets them. Fix: exclude the probe port from mTLS or use Istio probe rewrite — annotate the pod with `sidecar.istio.io/rewriteAppHTTPProbers: "true"`.

## FAQ

### Does STRICT mTLS on its own stop a stolen token from reaching the cadastral domain?

No — that is why step 3 exists. STRICT guarantees the transport is encrypted and the peer identity is cryptographically verified, but a *valid* identity from an unrelated domain is still a valid peer at transport. The `AuthorizationPolicy` allow-list is what turns "verified caller" into "verified *and entitled* caller," denying any SPIFFE principal that is not explicitly granted the OGC API path.

### Why migrate namespace-by-namespace instead of enabling STRICT mesh-wide?

Enabling STRICT globally fails every plaintext caller at once — including any workload not yet injected with a sidecar or any external probe. Scoping `PeerAuthentication` to one domain namespace bounds the blast radius to a single domain, so you can verify with `istioctl authn tls-check` and roll back one namespace without touching the rest of the mesh.

### How do I confirm a call was actually mutually authenticated and not downgraded?

Run `istioctl authn tls-check <client-pod>.<ns> <server-fqdn>` and confirm both CLIENT and SERVER report STRICT with STATUS `OK`. A `curl` returning `200` proves reachability but not the transport mode; only the `tls-check` output (or the request's `X-Forwarded-Client-Cert` header at the destination) confirms mTLS end to end.

### What happens to in-flight requests during the switch to STRICT?

With the mesh starting in PERMISSIVE mode, existing mTLS connections keep working and only new plaintext connections are refused once STRICT applies, so already-injected workloads see no drop. The risk is exclusively workloads without a sidecar or a fresh SVID — which is why step 1 verifies injection before you tighten anything.

### Do these mTLS changes affect the CRS or bbox contract of the endpoint?

No. mTLS operates at the transport and identity layer; it does not touch the request payload. The `EPSG:4326` bbox validation and CRS normalization still happen in the endpoint's own contract enforcement downstream, exactly as before — mTLS only decides whether the connection is allowed to carry that payload at all.

## Related

- [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) — the parent model this procedure implements
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — the ingress edge that terminates mTLS before internal hops
- [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — payload validation applied once identity is verified
- [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/) — how the domains you are isolating were drawn
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — up one level to the routing architecture overview

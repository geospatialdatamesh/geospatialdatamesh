# Header-Based Routing for Spatial Domains

Header-based routing is the cheapest deterministic way to steer a spatial request to its owning domain without parsing the payload or trusting DNS. When each request advertises its domain, coordinate reference system, and tile matrix set in explicit headers, an Istio `VirtualService` can match those values and hand the request to exactly one backend — every time, for the same inputs. This operation lives under [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/), part of the [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/): it implements the synchronous steering leg with header `match` blocks and a guaranteed default route, so that a request missing its domain header never silently lands on the wrong owner. Once a domain is migrating, this same match surface pairs with [Weighted Traffic Shifting for Spatial Domain Migration](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/weighted-traffic-shifting-for-spatial-domain-migration/) to split a matched slice across old and new owners.

*Figure — A request's domain, CRS, and tile-matrix headers are matched in order; an unmatched request falls through to the default route rather than a guessed backend.*

<svg viewBox="0 0 700 360" role="img" aria-labelledby="hdr-title hdr-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:700px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="hdr-title">Header match order for spatial domain routing</title>
  <desc id="hdr-desc">An ingress request carrying x-spatial-domain, x-crs, and tile matrix set headers is evaluated against ordered match rules. If the domain header equals terrain, it routes to the terrain domain service. If it equals hydrology, it routes to the hydrology domain service. If no rule matches, the request falls through to a default route that returns a 404 with diagnostics rather than steering to an arbitrary backend.</desc>
  <defs>
    <marker id="hdr-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="700" height="360" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <line x1="150" y1="70" x2="150" y2="100" marker-end="url(#hdr-arrow)"/>
    <path d="M270 128 H470" marker-end="url(#hdr-arrow)"/>
    <line x1="150" y1="152" x2="150" y2="196" marker-end="url(#hdr-arrow)"/>
    <path d="M270 224 H470" marker-end="url(#hdr-arrow)"/>
    <line x1="150" y1="248" x2="150" y2="292" marker-end="url(#hdr-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <rect x="30" y="22" width="240" height="48" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="150" y="42" font-size="13" font-weight="600" text-anchor="middle">Ingress request</text>
    <text x="150" y="60" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">x-spatial-domain, x-crs</text>
    <rect x="30" y="100" width="240" height="52" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="150" y="123" font-size="12.5" font-weight="600" text-anchor="middle">Match 1: domain</text>
    <text x="150" y="141" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">exact = terrain</text>
    <rect x="470" y="104" width="200" height="48" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="570" y="124" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">terrain service</text>
    <text x="570" y="142" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">over mTLS</text>
    <rect x="30" y="196" width="240" height="52" rx="10" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.8"/>
    <text x="150" y="219" font-size="12.5" font-weight="600" text-anchor="middle">Match 2: domain</text>
    <text x="150" y="237" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">exact = hydrology</text>
    <rect x="470" y="200" width="200" height="48" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="2"/>
    <text x="570" y="220" font-size="12.5" font-weight="700" fill="var(--c-teal)" text-anchor="middle">hydrology service</text>
    <text x="570" y="238" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">over mTLS</text>
    <rect x="30" y="292" width="240" height="52" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="2"/>
    <text x="150" y="315" font-size="12.5" font-weight="700" fill="var(--c-danger)" text-anchor="middle">Default route</text>
    <text x="150" y="333" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">404 with diagnostics</text>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Constraint |
|-------------|--------------------|
| Service mesh | Istio 1.20+ with sidecar injection enabled on the spatial namespace |
| CLI tools | `istioctl` 1.20+, `kubectl`, `curl` 7.80+ (for `-H` header injection) |
| CRS assumption | Vector routes advertise `x-crs: EPSG:4326`; tiled raster routes may advertise `x-crs: EPSG:3857` with a matching tile matrix set |
| Header contract | `x-spatial-domain` (owning domain id), `x-crs` (CRS URN or EPSG code), `x-tile-matrix-set` (registered set name for tiled routes) |
| Access roles | `mesh-routing-admin` to apply `VirtualService`; `GIS Data Steward` to register a domain id in the routing catalog |
| Env vars | `MESH_HOST=spatial.mesh.enterprise.internal`, `GATEWAY=mesh-ingress-gateway` |

Header matching is a pure function of the request headers, so applying the same `VirtualService` twice yields the same routing table — the operation is idempotent and safe to re-apply from CI. Keep the header names lowercase; Istio compares HTTP/2 header keys case-insensitively but your catalog and diagnostics should be canonical.

## Step-by-Step Implementation

### 1. Route on the owning-domain header with an exact match

Bind the ingress gateway and add one `match` per registered domain. Order matters: Istio evaluates rules top-down and takes the first match, so the most specific rules come first and the default falls through last.

```yaml
# spatial-domain-routing.yaml — apply with: kubectl apply -f
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata:
  name: spatial-domain-router
  namespace: spatial
spec:
  hosts:
    - "spatial.mesh.enterprise.internal"
  gateways:
    - mesh-ingress-gateway
  http:
    - name: terrain-domain
      match:
        - headers:
            x-spatial-domain:
              exact: "terrain"          # owning domain id from the routing catalog
      route:
        - destination:
            host: terrain.spatial.svc.cluster.local
            port:
              number: 8080
```

Verify the matched route resolves to the terrain backend by injecting the header explicitly:

```bash
curl -sD - -o /dev/null \
  -H "x-spatial-domain: terrain" \
  "https://${MESH_HOST}/v1/features/collections" | grep -Ei "HTTP/|x-envoy-upstream"
```

### 2. Add CRS and tile-matrix-set constraints to the match

A domain can own several products at different CRS or tiling schemes. Combine header matches so a request for web-mercator tiles cannot land on the EPSG:4326 vector backend. All headers in one `match` block are ANDed.

<svg viewBox="-11.7 -12 690.83 224.9" role="img" aria-labelledby="hbr-match-t hbr-match-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="hbr-match-t">The four match conditions, evaluated as one exact rule rather than four fallbacks</title><desc id="hbr-match-d">A request is matched on the owning-domain header, then on the CRS it requests, then on the tile matrix set, then against the frozen versioned routing table. All four are conditions of a single exact match, so a request satisfying three of them does not partially route. Each condition drops onto a rail giving a distinct status: 400 for an absent header, 404 for an unknown domain, 406 for an unsupported CRS. The distinct statuses are what let a client tell a typo from a coverage gap.</desc><defs><marker id="hbr-match-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="hbr-match-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="690.83" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="131.28" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="65.64" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">x-spatial-domain</text><text x="65.64" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">exact match</text><rect x="191.83" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="249.83" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">x-spatial-crs</text><text x="249.83" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">published by domain</text><rect x="373.97" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="431.97" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">tile matrix set</text><text x="431.97" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">supported id</text><rect x="538.37" y="0" width="128.76" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="602.75" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Domain backend</text><text x="602.75" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">deterministic</text><line x1="135.28" y1="33" x2="187.83" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#hbr-match-a-muted)"/><text x="161.56" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">matched</text><line x1="311.83" y1="33" x2="369.97" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#hbr-match-a-muted)"/><text x="340.9" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">supported</text><line x1="493.97" y1="33" x2="534.37" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#hbr-match-a-muted)"/><text x="514.17" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">known</text><line x1="65.64" y1="66" x2="65.64" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="71.64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">400 / 404</text><line x1="249.83" y1="66" x2="249.83" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="255.83" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">406 unsupported</text><line x1="431.97" y1="66" x2="431.97" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="437.97" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">404 unknown set</text><line x1="65.64" y1="168" x2="509.71" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#hbr-match-a-warn)"/><rect x="515.71" y="135" width="151.42" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.9"/><text x="591.42" y="164" font-size="12.5" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Distinct diagnostics</text><text x="591.42" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">typo vs coverage gap</text></svg>


```yaml
    - name: terrain-tiles-3857
      match:
        - headers:
            x-spatial-domain:
              exact: "terrain"
            x-crs:
              exact: "EPSG:3857"
            x-tile-matrix-set:
              exact: "WebMercatorQuad"   # registered set name
      route:
        - destination:
            host: terrain-tiles.spatial.svc.cluster.local
            port:
              number: 8080
```

Confirm that only the fully-specified header triple reaches the tile backend, and that a CRS mismatch does not:

```bash
# Should hit the tile backend (200).
curl -so /dev/null -w "%{http_code}\n" \
  -H "x-spatial-domain: terrain" -H "x-crs: EPSG:3857" \
  -H "x-tile-matrix-set: WebMercatorQuad" \
  "https://${MESH_HOST}/v1/tiles/1/0/0"
```

### 3. Guarantee a deterministic default route

Never let an unmatched request pick a backend by accident. The final rule has no `match` block, so it catches everything that fell through and returns a structured `404` rather than steering to a default backend that does not own the data.

```yaml
    - name: default-no-domain
      route:
        - destination:
            host: routing-diagnostics.spatial.svc.cluster.local
            port:
              number: 8080
      headers:
        response:
          add:
            x-routing-outcome: "no-domain-match"   # diagnostic for the runbook
```

Verify that a request with no domain header falls through to diagnostics, not a real domain:

```bash
curl -sD - -o /dev/null \
  "https://${MESH_HOST}/v1/features/collections" \
  | grep -Ei "HTTP/|x-routing-outcome"
```

### 4. Freeze the routing table under version control

Apply the manifest through GitOps so the live boundary is reproducible, then use `istioctl` to prove the effective route order matches the committed file.

```bash
kubectl apply -f spatial-domain-routing.yaml
istioctl proxy-config routes deploy/istio-ingressgateway \
  --name http.8080 -o json | jq '.[].virtualHosts[].routes[].match.headers'
```

## Configuration Reference

| Field | Layer | Required | Purpose / Constraint |
|-------|-------|----------|----------------------|
| `hosts` | VirtualService | Yes | The mesh hostname the gateway serves; must match the ingress `Gateway` |
| `gateways` | VirtualService | Yes | Binds the route table to `mesh-ingress-gateway`; omit for mesh-internal only |
| `http[].match.headers.x-spatial-domain` | Match | Yes | Exact owning-domain id; the primary steering key |
| `http[].match.headers.x-crs` | Match | Tiled/multi-CRS | `EPSG:4326` for vector, `EPSG:3857` for web-mercator tiles |
| `http[].match.headers.x-tile-matrix-set` | Match | Tiled routes | Registered set name, e.g. `WebMercatorQuad`; blocks CRS/tiling mismatch |
| `route[].destination.host` | Route | Yes | Fully-qualified in-cluster service of the owning domain |
| Rule order | VirtualService | Yes | First-match wins; specific rules first, unmatched default last |
| Default rule | Route | Yes | The `match`-less final rule returning `404` with `x-routing-outcome` |

## Common Failure Modes & Fixes

- **Symptom:** every request lands on the first domain regardless of header. **Root cause:** the default (match-less) rule was placed above the specific rules, so it wins for everything. **Fix:** reorder so all `match` rules precede the default; re-apply and re-run the step 4 `istioctl proxy-config routes` check.
- **Symptom:** tile requests reach the vector backend and return `EPSG:4326` geometry. **Root cause:** the tile rule matched only `x-spatial-domain` and ignored `x-crs`/`x-tile-matrix-set`. **Fix:** add the CRS and tile-matrix headers to the same `match` block so all three are ANDed, per step 2.
- **Symptom:** header match never fires even with the correct `-H` value. **Root cause:** an upstream proxy stripped or lower-cased the header, or the rule used `prefix` where `exact` was intended. **Fix:** confirm propagation with `curl -sD -` and switch the match type to `exact`; register the header in the ingress allow-list.
- **Symptom:** unmatched requests hang instead of returning `404`. **Root cause:** no default rule exists, so Envoy has no route and holds the connection. **Fix:** append the `default-no-domain` rule from step 3 and re-apply.

<svg viewBox="-1.7 -11.7 566.56 252.9" role="img" aria-labelledby="hbr-spoof-t hbr-spoof-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="hbr-spoof-t">Why the routing header must be rewritten at the edge, not trusted from the client</title><desc id="hbr-spoof-d">A client sends a request carrying its own domain header. The edge does not trust it: it authenticates the caller, looks up the domains that identity is authorized for, and overwrites the header with the authorized value before any routing rule is evaluated. A client attempting to reach the cadastral domain by setting the header itself has that value discarded. Trusting the client-supplied header instead would make routing a client-controlled choice, which turns a routing key into an access-control bypass.</desc><defs><marker id="hbr-spoof-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker><marker id="hbr-spoof-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker></defs><rect x="-1.7" y="-11.7" width="566.56" height="252.9" fill="var(--c-bg)"/><rect x="10" y="0" width="167.72" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="93.86" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Client</text><line x1="93.86" y1="44" x2="93.86" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="197.72" y="0" width="167.72" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="281.58" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Edge</text><line x1="281.58" y1="44" x2="281.58" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="385.44" y="0" width="167.72" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="469.3" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Router</text><line x1="469.3" y1="44" x2="469.3" y2="230" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="97.86" y1="62" x2="277.58" y2="62" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#hbr-spoof-a-bad)"/><text x="187.72" y="54" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">x-spatial-domain: cadastral</text><text x="187.72" y="76" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">client-asserted</text><line x1="285.58" y1="102" x2="277.58" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#hbr-spoof-a-ok)"/><text x="281.58" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">authenticate, look up authorization</text><line x1="285.58" y1="142" x2="465.3" y2="142" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#hbr-spoof-a-ok)"/><text x="375.44" y="134" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">header overwritten: logistics</text><line x1="465.3" y1="182" x2="97.86" y2="182" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#hbr-spoof-a-ok)"/><text x="281.58" y="174" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">served from the authorized domain</text></svg>


## FAQ

### Why match on a header instead of the URL path or hostname?

Path and host encode the *product*, not the *owner*. A spatial product can migrate between owning domains without its public URL changing, and a single domain can serve many paths. Matching `x-spatial-domain` keeps ownership routing orthogonal to the API surface, which is exactly what makes a weighted migration possible without rewriting client URLs.

### Is header matching deterministic and idempotent?

Yes. Given the same request headers, Istio's first-match evaluation always selects the same route, and applying the same `VirtualService` produces the same table. That determinism is why this pattern is safe to drive from GitOps and safe to retry — no request is ever routed by chance.

### How do I stop a client from spoofing `x-spatial-domain` to reach another domain?

Header matching decides *where*, not *whether*. Pair it with contract and identity checks at the same edge so a forged domain header still fails policy — see [OPA vs Envoy WASM for Spatial Contract Validation](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/opa-vs-envoy-wasm-for-spatial-contract-validation/) for the validation leg. The `x-spatial-domain` value should be asserted against the JWT's spatial scope claims, not trusted blindly.

### What CRS header value should vector routes carry?

Vector exchange advertises `x-crs: EPSG:4326` (lon/lat). Reserve `EPSG:3857` for tiled raster and always pair it with `x-tile-matrix-set: WebMercatorQuad` so a mismatched CRS/tiling pair cannot match a route and instead falls through to the default `404`.

### What should the gateway do when the routing header is present but names an unknown domain?

Return a `404` that names the unknown value, and never fall back to a default. Falling back looks helpful and creates a specific, durable failure: a client with a typo in its domain header works perfectly against the default domain until the day the default stops being the right answer for it, at which point a working integration breaks with no change on either side and nothing in either party's logs to explain it. Naming the unknown value in the response costs one line and turns a latent coupling into an integration-time error. The same reasoning applies to an absent header — treat it as a client error rather than a request for the default.

### Does header-based routing survive a client that cannot set custom headers?

Yes, but through an explicit mapping rather than by relaxing the rule. Where a consumer genuinely cannot set headers — an off-the-shelf map client, a legacy integration — publish a distinct path or hostname per domain and have the gateway rewrite it into the canonical routing header at the edge, before any routing decision is evaluated. The routing table itself continues to match on the header alone, so there is exactly one routing mechanism and one place precedence is decided; the path form is a compatibility surface that normalizes into it. What fails is supporting both as first-class match conditions, because then two rules can match one request through different mechanisms and precedence becomes a question about the file rather than about the table.

## Related

- Up to the parent: [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — the steering layer this match surface implements
- [Weighted Traffic Shifting for Spatial Domain Migration](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/weighted-traffic-shifting-for-spatial-domain-migration/) — splits a matched slice across old and new owners during migration
- [OPA vs Envoy WASM for Spatial Contract Validation](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/opa-vs-envoy-wasm-for-spatial-contract-validation/) — the validation leg that stops a spoofed domain header
- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — the ingress contract a matched request clears first
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — the parent reference establishing decentralized routing ownership

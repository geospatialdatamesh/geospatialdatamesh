# OPA vs Envoy WASM for Spatial Contract Validation

Choosing where spatial contract validation runs — an Open Policy Agent sidecar over `ext_authz`, or an Envoy WASM filter compiled into the proxy — decides your per-request latency budget, how expressive your geometry checks can be, and how much operational surface you carry. Both enforce the same intent: a payload crossing a domain boundary must satisfy its schema, declare `EPSG:4326`, and stay within a geometry-precision tolerance. But they make opposite trade-offs, and picking wrong shows up as either p99 latency creep or a validator that cannot do the numeric work spatial data demands. This decision page sits under [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/), part of the federated routing architecture, and complements the format-level checks in [Enforcing Schema Contracts for GeoJSON and Shapefiles](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/enforcing-schema-contracts-for-geojson-and-shapefiles/); both approaches also serve the identity gate described in [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/).

*Figure — Criterion-by-criterion comparison of OPA/Rego and an Envoy WASM filter for validating spatial data contracts at a domain boundary.*

<svg viewBox="0 0 720 360" role="img" aria-labelledby="cmp-title cmp-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:720px;width:100%;height:auto;margin:1.5rem auto;display:block;font-family:var(--font-sans)">
  <title id="cmp-title">Comparison matrix: OPA/Rego versus Envoy WASM for spatial contract validation</title>
  <desc id="cmp-desc">A six-row comparison table. Latency: OPA adds an external ext_authz hop while WASM runs in-process, favouring WASM. Language: OPA uses declarative Rego while WASM uses compiled C++, Rust, Go or AssemblyScript, favouring OPA for policy simplicity. Hot-reload: OPA supports live bundle push while WASM needs rebuild and redeploy, favouring OPA. Data access: OPA can consult external documents while WASM is request-scoped, favouring OPA for richness. Geometry checks: OPA is limited to set and JSON logic while WASM can run full numeric compute, favouring WASM. Ops burden: OPA needs an extra sidecar service while WASM is mesh-native, favouring WASM.</desc>
  <rect x="0" y="0" width="720" height="360" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1">
    <rect x="20" y="20" width="680" height="46" rx="6" fill="var(--c-surface-2)" stroke-width="1.4"/>
    <rect x="20" y="66" width="680" height="46"/>
    <rect x="20" y="112" width="680" height="46"/>
    <rect x="20" y="158" width="680" height="46"/>
    <rect x="20" y="204" width="680" height="46"/>
    <rect x="20" y="250" width="680" height="46"/>
    <rect x="20" y="296" width="680" height="46"/>
    <line x1="220" y1="20" x2="220" y2="342"/>
    <line x1="460" y1="20" x2="460" y2="342"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <text x="120" y="49" font-size="12.5" font-weight="700" text-anchor="middle">Criterion</text>
    <text x="340" y="49" font-size="12.5" font-weight="700" text-anchor="middle">OPA / Rego</text>
    <text x="580" y="49" font-size="12.5" font-weight="700" text-anchor="middle">Envoy WASM</text>
    <text x="120" y="95" font-size="12" font-weight="600" text-anchor="middle">Latency</text>
    <text x="340" y="95" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">external ext_authz hop</text>
    <text x="580" y="95" font-size="11.5" font-weight="600" fill="var(--c-teal)" text-anchor="middle">in-process filter</text>
    <text x="120" y="141" font-size="12" font-weight="600" text-anchor="middle">Language</text>
    <text x="340" y="141" font-size="11.5" font-weight="600" fill="var(--c-teal)" text-anchor="middle">Rego (declarative)</text>
    <text x="580" y="141" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">C++ / Rust / Go / AS</text>
    <text x="120" y="187" font-size="12" font-weight="600" text-anchor="middle">Hot-reload</text>
    <text x="340" y="187" font-size="11.5" font-weight="600" fill="var(--c-teal)" text-anchor="middle">live bundle push</text>
    <text x="580" y="187" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">rebuild + redeploy</text>
    <text x="120" y="233" font-size="12" font-weight="600" text-anchor="middle">Data access</text>
    <text x="340" y="233" font-size="11.5" font-weight="600" fill="var(--c-teal)" text-anchor="middle">external documents</text>
    <text x="580" y="233" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">request-scoped only</text>
    <text x="120" y="279" font-size="12" font-weight="600" text-anchor="middle">Geometry checks</text>
    <text x="340" y="279" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">set / JSON logic</text>
    <text x="580" y="279" font-size="11.5" font-weight="600" fill="var(--c-teal)" text-anchor="middle">full numeric compute</text>
    <text x="120" y="325" font-size="12" font-weight="600" text-anchor="middle">Ops burden</text>
    <text x="340" y="325" font-size="11.5" fill="var(--c-text-soft)" text-anchor="middle">extra sidecar service</text>
    <text x="580" y="325" font-size="11.5" font-weight="600" fill="var(--c-teal)" text-anchor="middle">mesh-native, no dep</text>
  </g>
</svg>

## Prerequisites

| Requirement | Value / Constraint |
|-------------|--------------------|
| Proxy / mesh | Envoy 1.28+ (WASM ABI v0.2.1) or Istio 1.20+; OPA 0.60+ for the `ext_authz` path |
| CLI tools | `opa` (for `opa eval`/`opa test`), `istioctl`, `kubectl`, `curl`, a WASM toolchain (`tinygo` or `rustc` + `wasm32` target) |
| CRS assumption | Both validators enforce `x-crs: EPSG:4326` for vector; a geometry-precision tolerance of `1e-6` or `1e-7` decimal degrees |
| Contract inputs | JSON Schema for feature collections; a geometry-precision bound; the pinned schema version, e.g. `v1.2.0-crs:EPSG:4326-res:10m` |
| Access roles | `policy-author` to publish Rego bundles / WASM modules; `mesh-routing-admin` to bind the filter |
| Env vars | `OPA_BUNDLE_URL`, `WASM_MODULE_SHA`, `GEOM_PRECISION=1e-6` |

Both validators must be deterministic and idempotent: the same request yields the same allow/deny with no side effects, so retries under a routing retry storm never mutate state. Default-deny is the zero-trust baseline in either engine — a request that fails to parse is rejected, never admitted.

## Decision Reference

| If you need… | Choose | Why |
|--------------|--------|-----|
| Sub-millisecond validation on the hot path | Envoy WASM | Runs in-process; no extra network hop or sidecar round-trip |
| Real numeric geometry work (precision, bbox containment, vertex counts) | Envoy WASM | Compiled code does floating-point math Rego cannot express cleanly |
| Policy authored and reviewed by non-C++ engineers | OPA / Rego | Declarative rules, unit-testable with `opa test`, readable in review |
| Live policy changes without redeploying the proxy | OPA / Rego | Push a new signed bundle; no proxy rebuild or restart |
| Decisions that consult external data (tenant residency, revocation lists) | OPA / Rego | Bundles carry reference `data` documents into the decision |
| Minimal moving parts and no extra service to run | Envoy WASM | Mesh-native filter; nothing else to deploy, scale, or monitor |
| A pragmatic default for most spatial contracts | Both, layered | WASM for cheap structural/geometry checks at the edge; OPA for policy that needs external context |

The common production answer is layered: a WASM filter does the cheap, high-frequency structural and geometry-precision checks in-process, and rejects fast; OPA handles the lower-frequency, context-rich policy (residency, scope claims, revocation) where expressiveness and hot-reload matter more than the extra hop.

<svg viewBox="-104.29 -11.4 435.69 366.2" role="img" aria-labelledby="oew-fit-t oew-fit-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="oew-fit-t">Where each option sits against change frequency and per-request cost sensitivity</title><desc id="oew-fit-d">A two-axis map. The horizontal axis runs from rules that change rarely to rules tuned weekly; the vertical axis from cost-insensitive to hot-path cost-sensitive. A compiled WASM filter sits high and left: lowest per-request cost, but every change is a proxy configuration rollout. An OPA sidecar policy sits low and right: a bundle reload takes effect in seconds, at a slightly higher per-request cost. Running both sits high and right, paying two evaluation costs, and is justified only where a stable hot-path rule and a frequently-tuned rule genuinely coexist.</desc><rect x="-104.29" y="-11.4" width="435.69" height="366.2" fill="var(--c-bg)"/><rect x="0" y="0" width="320" height="320" rx="10" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1.4"/><line x1="160" y1="6" x2="160" y2="314" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="5 5"/><line x1="6" y1="160" x2="314" y2="160" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="5 5"/><text x="160" y="342" font-size="10" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">change frequency</text><text x="6" y="342" font-size="9.2" fill="var(--c-text-soft)">rules change rarely</text><text x="314" y="342" font-size="9.2" fill="var(--c-text-soft)" text-anchor="end">rules tuned weekly</text><text x="-14" y="314" font-size="9.2" fill="var(--c-text-soft)" text-anchor="end">cost-insensitive</text><text x="-14" y="12" font-size="9.2" fill="var(--c-text-soft)" text-anchor="end">hot-path sensitive</text><text x="-14" y="164" font-size="10" fill="var(--c-text-soft)" text-anchor="end" font-weight="650">per-request cost</text><rect x="20.22" y="44.6" width="87.57" height="26" rx="13" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.6"/><text x="64" y="61.6" font-size="10" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Envoy WASM</text><rect x="215.03" y="230.2" width="81.95" height="26" rx="13" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.6"/><text x="256" y="247.2" font-size="10" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">OPA sidecar</text><rect x="227.86" y="51" width="43.47" height="26" rx="13" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.6"/><text x="249.6" y="68" font-size="10" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Both</text></svg>


## Configuration Reference — OPA / Rego

The Rego module validates CRS and geometry precision and is testable offline with `opa eval` before it ever binds to the proxy.

```rego
package spatial.contract

import rego.v1

default allow := false

# Allow only EPSG:4326 vector payloads within the precision tolerance.
allow if {
    input.attributes.request.http.headers["x-crs"] == "EPSG:4326"
    prec := input.attributes.request.http.headers["x-geometry-precision"]
    prec in ["1e-6", "1e-7"]
    input.attributes.request.http.headers["x-schema-version"] == "v1.2.0-crs:EPSG:4326-res:10m"
}

# Structured diagnostic returned verbatim to the caller on denial.
violation contains msg if {
    not allow
    msg := sprintf("contract denied: crs=%v precision=%v", [
        input.attributes.request.http.headers["x-crs"],
        input.attributes.request.http.headers["x-geometry-precision"],
    ])
}
```

Test the decision without a running proxy, then publish it as a signed bundle:

```bash
# Evaluate the policy against a sample ext_authz input document.
opa eval -d spatial_contract.rego -i sample_input.json \
  'data.spatial.contract.allow' --format pretty
```

## Configuration Reference — Envoy WASM Filter

The WASM path compiles the same intent into a filter Envoy loads in-process. The `EnvoyFilter` sketch below pins the module by SHA-256 so a tampered binary is refused at load.

<svg viewBox="-8 -32.54 700.72 186.14" role="img" aria-labelledby="oew-latency-t oew-latency-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="oew-latency-t">Added per-request latency, against the change cost each option carries</title><desc id="oew-latency-d">Added p99 latency per request in milliseconds for four validation placements, against a 5 millisecond budget line. An in-process WASM filter adds about 0.4 milliseconds. An OPA sidecar over a local socket adds about 1.8. A remote OPA service adds about 12 and breaches the budget. No validation at all adds nothing and is included as the baseline the other three are paying for. The numbers matter less than their ordering: the difference between WASM and a local sidecar is small enough that policy reload speed usually decides, while a remote policy service is a different category.</desc><rect x="-8" y="-32.54" width="700.72" height="186.14" fill="var(--c-bg)"/><text x="102.63" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">no validation</text><rect x="114.63" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.63" y="0" width="3" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="524.63" y="14.5" font-size="10" fill="var(--c-danger)" font-weight="700">0 ms</text><text x="571.02" y="14.5" font-size="9" fill="var(--c-text-soft)">the baseline being paid for</text><text x="102.63" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">WASM, in-process</text><rect x="114.63" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.63" y="38" width="10.67" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="524.63" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.4 ms</text><text x="571.02" y="52.5" font-size="9" fill="var(--c-text-soft)">rollout to change</text><text x="102.63" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">OPA, local socket</text><rect x="114.63" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.63" y="76" width="48" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="524.63" y="90.5" font-size="10" fill="var(--c-green-text)" font-weight="700">1.8 ms</text><text x="571.02" y="90.5" font-size="9" fill="var(--c-text-soft)">bundle reload</text><text x="102.63" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">OPA, remote service</text><rect x="114.63" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="114.63" y="114" width="320" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="524.63" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">12 ms</text><text x="571.02" y="128.5" font-size="9" fill="var(--c-text-soft)">a network hop per request</text><line x1="247.97" y1="-10" x2="247.97" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="247.97" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">latency budget</text></svg>


```yaml
# spatial-contract-wasm.yaml — bind a WASM validator to the ingress listener
apiVersion: networking.istio.io/v1alpha3
kind: EnvoyFilter
metadata:
  name: spatial-contract-validator
  namespace: spatial
spec:
  configPatches:
    - applyTo: HTTP_FILTER
      match:
        context: GATEWAY
        listener:
          filterChain:
            filter: { name: envoy.filters.network.http_connection_manager }
      patch:
        operation: INSERT_BEFORE
        value:
          name: spatial.contract
          typed_config:
            "@type": type.googleapis.com/udpa.type.v1.TypedStruct
            type_url: type.googleapis.com/envoy.extensions.filters.http.wasm.v3.Wasm
            value:
              config:
                name: spatial_contract
                root_id: spatial_contract
                configuration:
                  "@type": type.googleapis.com/google.protobuf.StringValue
                  value: '{"crs":"EPSG:4326","precision":"1e-6"}'
                vm_config:
                  runtime: envoy.wasm.runtime.v8
                  code:
                    local: { filename: /etc/envoy/wasm/spatial_contract.wasm }
                  # Refuse to load a module whose hash does not match.
                  sha256: "${WASM_MODULE_SHA}"
```

Verify the filter is loaded and rejects a bad-CRS request in-process:

```bash
kubectl apply -f spatial-contract-wasm.yaml
curl -so /dev/null -w "%{http_code}\n" \
  -H "x-crs: EPSG:3857" -H "x-geometry-precision: 1e-6" \
  "https://spatial.mesh.enterprise.internal/v1/features/collections"   # expect 403
```

## Common Failure Modes & Fixes

- **Symptom:** p99 latency jumps ~3-8ms after enabling validation. **Root cause:** the OPA `ext_authz` hop is on the synchronous hot path for every request. **Fix:** move high-frequency structural/geometry checks to the WASM filter and reserve OPA for context-rich policy; or co-locate the OPA sidecar to cut the round-trip.
- **Symptom:** a geometry-precision rule is impossible to express in Rego without brittle string math. **Root cause:** Rego is set/JSON logic, not a numeric engine. **Fix:** implement precision, bbox-containment, and vertex-count checks in the WASM filter where floating-point compute is native; keep Rego for the allow/deny policy shape.
- **Symptom:** a policy change requires a proxy rebuild and rolling restart. **Root cause:** the logic lives in the compiled WASM module. **Fix:** for logic that changes often (residency lists, revocation), move it to an OPA bundle and push updates live; keep only stable structural checks in WASM.
- **Symptom:** WASM filter fails to load with a hash-mismatch error. **Root cause:** the deployed `.wasm` binary does not match the pinned `sha256`. **Fix:** rebuild, recompute the digest, update `WASM_MODULE_SHA`, and re-apply — never relax the pin, which is the zero-trust supply-chain guard.
- **Symptom:** both validators disagree on the same payload. **Root cause:** the Rego and WASM implementations drifted (different precision constant or schema version). **Fix:** derive both from one contract manifest and add a conformance test that replays the same fixtures through `opa eval` and the WASM module.

## FAQ

### Which is faster in practice for spatial contract checks?

Envoy WASM, by design. It runs inside the proxy with no extra network hop, so it typically adds well under a millisecond, whereas the OPA `ext_authz` pattern adds a synchronous round-trip to a separate process — a few milliseconds even when co-located. For a validation that fires on every request, that gap dominates the choice on latency-sensitive routes.

### Can Rego do real geometry math like bbox containment or vertex counts?

Not cleanly. Rego excels at declarative set and JSON logic — is this header present, does this value belong to an allowed set, does the schema version match. Floating-point geometry work (precision tolerance, containment, ring vertex counts) is awkward and brittle in Rego and belongs in a compiled WASM filter. Use OPA for the policy decision, WASM for the numeric checks.

### How do I change policy without redeploying the proxy?

Use OPA. Publish a new signed bundle to `OPA_BUNDLE_URL` and the sidecar hot-loads it — no proxy rebuild or restart. A WASM module, by contrast, is compiled into the filter, so any change means rebuild, re-pin the `sha256`, and roll the proxy. If your policy churns often, that alone argues for OPA.

### Do these replace the GeoJSON/Shapefile ingest checks?

No — they complement them. The format-level structural gate in [Enforcing Schema Contracts for GeoJSON and Shapefiles](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/enforcing-schema-contracts-for-geojson-and-shapefiles/) runs at ingest, while OPA or WASM validate the contract at the routing edge on every cross-domain hop. Identity and authorization for those hops are handled separately under [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/).

### Is it wrong to run both OPA and WASM?

No — layering both is the common production answer. A WASM filter rejects malformed structure and bad geometry precision fast and in-process; OPA evaluates the policy that needs external context and frequent change. Derive both from one contract manifest and add a conformance test so they never disagree.

### How do the two options differ when the policy itself has to change under load?

This is usually the deciding factor in practice, more than raw latency. An OPA policy is data that the sidecar reloads: pushing a corrected rule is a bundle update that takes effect within seconds, with no proxy restart and no connection churn. A WASM filter is code compiled into the proxy's configuration, so changing it is a configuration rollout with the usual rolling-restart and connection-draining behaviour. For a validation rule that is tuned as producers reveal new edge cases — which is most spatial contract rules in their first year — the reload path is worth more than the microseconds the compiled filter saves. Once a rule has stabilised and its cost is genuinely on the hot path, moving it into WASM is a targeted optimisation rather than an architectural choice.

## Related

- Up to the parent: [Schema Contracts for Vector Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) — the contract-first model both engines enforce
- [Enforcing Schema Contracts for GeoJSON and Shapefiles](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/enforcing-schema-contracts-for-geojson-and-shapefiles/) — the ingest-time structural gate these validators complement
- [Zero-Trust Security for Spatial Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/zero-trust-security-for-spatial-endpoints/) — the identity and mTLS layer alongside contract validation
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — the routing edge where these validators run on every hop
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — the parent reference establishing policy-as-code at domain boundaries

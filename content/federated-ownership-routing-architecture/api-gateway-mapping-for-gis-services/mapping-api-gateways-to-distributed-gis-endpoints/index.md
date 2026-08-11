# Mapping API gateways to distributed GIS endpoints

Routing failures in a federated geospatial estate almost never come from network partitioning — they come from misaligned ingress resolution, where a request lands on the wrong owning backend or fans out across domains that should never have been touched. This page is a focused operational procedure for wiring an Envoy ingress to bounded vector, raster, and geocoding endpoints using deterministic header-based routing, strict schema validation at the edge, and bounded circuit breakers. It sits under the [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) reference within the broader [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and it assumes the domain boundaries it routes to were already drawn according to [Spatial Domain Boundary Design](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-domain-boundary-design/). Get the mapping right and you eliminate cross-domain fan-out latency, enforce ownership boundaries, and hold predictable p99 response times under heavy spatial query loads.

<svg viewBox="0 0 720 470" role="img" aria-labelledby="gw-title gw-desc" xmlns="http://www.w3.org/2000/svg" style="max-width:720px;margin:1.5rem auto;font-family:var(--font-sans)">
  <title id="gw-title">Ingress routing topology for distributed GIS endpoints</title>
  <desc id="gw-desc">A client request carrying spatial headers and an idempotency key reaches a single Envoy ingress gateway on port 8080. The gateway evaluates the X-Spatial-Domain, X-Query-Weight, and X-Vector-Schema headers against its v3 route table, then dispatches to one of three bounded upstreams: the cadastral tile cluster for domain cadastral with a 2.5 second timeout, the async spatial worker cluster for heavy query weight with a 15 second timeout, and the standard geocode resolver. Each upstream edge passes through its own circuit breaker, shown as an open-switch glyph, with the cadastral cluster bounded at 500 connections and 300 pending, the async cluster at 200 connections and 100 pending, and the geocode resolver on a bounded pool.</desc>
  <defs>
    <marker id="gw-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="720" height="470" fill="var(--c-bg)"/>
  <g fill="none" stroke="currentColor" stroke-width="1.6">
    <path d="M190 235 H250" marker-end="url(#gw-arrow)"/>
    <path d="M420 235 L535 73" marker-end="url(#gw-arrow)"/>
    <path d="M420 235 H535" marker-end="url(#gw-arrow)"/>
    <path d="M420 235 L535 397" marker-end="url(#gw-arrow)"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <!-- Ingress request -->
    <rect x="20" y="180" width="170" height="110" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.4"/>
    <text x="105" y="208" font-size="13" font-weight="700" text-anchor="middle">Ingress request</text>
    <text x="105" y="230" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">+ spatial headers</text>
    <text x="105" y="248" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">+ Idempotency-Key</text>
    <text x="105" y="268" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">EPSG:4326 bbox</text>
    <!-- Envoy gateway -->
    <rect x="250" y="150" width="170" height="170" rx="12" fill="var(--c-surface-2)" stroke="currentColor" stroke-width="1.8"/>
    <text x="335" y="178" font-size="13.5" font-weight="700" text-anchor="middle">Envoy ingress</text>
    <text x="335" y="196" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">:8080 · v3 route table</text>
    <line x1="268" y1="210" x2="402" y2="210" stroke="currentColor" stroke-width="1" opacity="0.45"/>
    <text x="335" y="230" font-size="10.5" fill="var(--c-text-soft)" text-anchor="middle">evaluates headers</text>
    <text x="335" y="251" font-size="11" font-weight="600" font-family="var(--font-mono, monospace)" text-anchor="middle">X-Spatial-Domain</text>
    <text x="335" y="271" font-size="11" font-weight="600" font-family="var(--font-mono, monospace)" text-anchor="middle">X-Query-Weight</text>
    <text x="335" y="291" font-size="11" font-weight="600" font-family="var(--font-mono, monospace)" text-anchor="middle">X-Vector-Schema</text>
    <!-- Timeout labels -->
    <text x="528" y="62" font-size="10" text-anchor="end" fill="var(--c-text-soft)">2.5s</text>
    <text x="528" y="224" font-size="10" text-anchor="end" fill="var(--c-text-soft)">15.0s</text>
    <!-- Backend 1: cadastral tile cluster -->
    <rect x="535" y="36" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.8"/>
    <text x="620" y="62" font-size="12.5" font-weight="600" fill="var(--c-teal)" text-anchor="middle">Cadastral tile cluster</text>
    <text x="620" y="81" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">X-Spatial-Domain: cadastral</text>
    <text x="620" y="99" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">breaker 500 conn / 300 pend</text>
    <!-- Backend 2: async spatial worker cluster -->
    <rect x="535" y="198" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.8"/>
    <text x="620" y="224" font-size="12.5" font-weight="600" fill="var(--c-green-text)" text-anchor="middle">Async spatial worker</text>
    <text x="620" y="243" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">X-Query-Weight: heavy</text>
    <text x="620" y="261" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">breaker 200 conn / 100 pend</text>
    <!-- Backend 3: geocode resolver -->
    <rect x="535" y="360" width="170" height="74" rx="10" fill="var(--c-surface)" stroke="currentColor" stroke-width="1.6"/>
    <text x="620" y="386" font-size="12.5" font-weight="600" text-anchor="middle">Geocode resolver</text>
    <text x="620" y="405" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">/v1/geocode/ · standard</text>
    <text x="620" y="423" font-size="10" fill="var(--c-text-soft)" text-anchor="middle">breaker · bounded pool</text>
  </g>
  <!-- Circuit-breaker glyphs (open-switch) sitting on each upstream edge -->
  <g>
    <g>
      <rect x="466" y="142" width="24" height="22" rx="5" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.6"/>
      <circle cx="472" cy="156" r="1.8" fill="currentColor"/>
      <circle cx="484" cy="156" r="1.8" fill="currentColor"/>
      <line x1="472" y1="156" x2="483" y2="148" stroke="currentColor" stroke-width="1.6"/>
    </g>
    <g>
      <rect x="466" y="224" width="24" height="22" rx="5" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.6"/>
      <circle cx="472" cy="238" r="1.8" fill="currentColor"/>
      <circle cx="484" cy="238" r="1.8" fill="currentColor"/>
      <line x1="472" y1="238" x2="483" y2="230" stroke="currentColor" stroke-width="1.6"/>
    </g>
    <g>
      <rect x="466" y="306" width="24" height="22" rx="5" fill="var(--c-surface)" stroke="var(--c-amber)" stroke-width="1.6"/>
      <circle cx="472" cy="320" r="1.8" fill="currentColor"/>
      <circle cx="484" cy="320" r="1.8" fill="currentColor"/>
      <line x1="472" y1="320" x2="483" y2="312" stroke="currentColor" stroke-width="1.6"/>
    </g>
  </g>
  <text x="478" y="346" text-anchor="middle" font-size="9.5" fill="var(--c-text-soft)">circuit breakers</text>
</svg>

## Prerequisites

| Requirement | Value / Assumption | Notes |
|-------------|--------------------|-------|
| Gateway | Envoy `>= 1.27` (v3 xDS API) | Static bootstrap or control-plane-managed |
| Orchestration | `kubectl` against the `geospatial-mesh` namespace | Rolling restart + config dump access |
| Inspection tools | `curl`, `jq` | Reads the admin `:15000/config_dump` endpoint |
| CRS contract | `EPSG:4326` ingress normalization; `EPSG:3857` for tile delivery | `bbox` validated before dispatch |
| Routing headers | `X-Spatial-Domain`, `X-Vector-Schema`, `X-Query-Weight`, `Idempotency-Key` | Authoritative routing vector |
| Access role | `mesh-routing-admin` (RBAC) | Required to mutate route tables |
| Dedup store | Redis cluster reachable as `redis-idem.internal:6379` | TTL-bounded idempotency cache |

## Step-by-Step Implementation

Route resolution must decouple ingress evaluation from backend dispatch. Spatial context headers serve as the authoritative routing vector, and each step below is verifiable with a diagnostic command before you proceed to the next.

### 1. Define the deterministic route table

The following Envoy `RouteConfiguration` enforces header-based spatial routing, exact-match domain selection, and bounded circuit breakers. It is structured for Envoy v3 API compliance and idempotent deployment through a GitOps pipeline. Heavy payloads (`X-Query-Weight: heavy`) are split off to an asynchronous worker so they never contend with low-latency tile traffic — the same isolation principle described in [Async Execution for Heavy Spatial Queries](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/).

<svg viewBox="-11 -11.7 538.7 227.7" role="img" aria-labelledby="agwm-route-keys-t agwm-route-keys-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="agwm-route-keys-t">What each match key can and cannot express for a GIS endpoint</title><desc id="agwm-route-keys-d">Four candidate route match keys compared. A URL path can express the endpoint but not the CRS or tile matrix set, and changing it breaks every bookmarked client. A hostname per domain works but multiplies certificates and DNS records. A query parameter is expressive but is frequently stripped by caches and proxies, which makes routing depend on intermediaries. A request header carries domain, CRS and matrix set together, survives caching, and is the only key that lets one path serve many domains without ambiguity.</desc><rect x="-11" y="-11.7" width="538.7" height="227.7" fill="var(--c-bg)"/><rect x="120" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="186" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Expresses CRS</text><rect x="252" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="318" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Survives caches</text><rect x="384" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="450" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Verdict</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">URL path</text><line x1="0" y1="85" x2="516" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="170.79" y="55" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="186" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="299.93" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="318" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="450" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">endpoint only</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Hostname</text><line x1="0" y1="125" x2="516" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="170.79" y="95" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="186" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><rect x="299.93" y="95" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="318" y="109.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><text x="450" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">certificate sprawl</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Query parameter</text><line x1="0" y1="165" x2="516" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="167.93" y="135" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="186" y="149.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="275.36" y="135" width="85.28" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">often stripped</text><text x="450" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">depends on proxies</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Request header</text><line x1="0" y1="205" x2="516" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="167.93" y="175" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="186" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="299.93" y="175" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="318" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="404.82" y="175" width="90.37" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="450" y="189.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">the routing key</text></svg>


```yaml
static_resources:
  listeners:
  - name: gis_ingress
    address:
      socket_address:
        address: 0.0.0.0
        port_value: 8080
    filter_chains:
    - filters:
      - name: envoy.filters.network.http_connection_manager
        typed_config:
          "@type": type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager
          stat_prefix: gis_mesh
          access_log:
          - name: envoy.access_loggers.file
            typed_config:
              "@type": type.googleapis.com/envoy.extensions.access_loggers.file.v3.FileAccessLog
              path: /var/log/envoy/gis_access.log
              log_format:
                text_format: "[%START_TIME%] %REQ(:METHOD)% %REQ(X-ENVOY-ORIGINAL-PATH?:PATH)% %PROTOCOL% %RESPONSE_CODE% %RESPONSE_FLAGS% %UPSTREAM_HOST% %REQ(X-SPATIAL-DOMAIN)% %REQ(X-QUERY-WEIGHT)%\n"
          route_config:
            name: spatial_routing
            virtual_hosts:
            - name: tile_vector_domains
              domains: ["*"]
              routes:
              - match:
                  prefix: "/v1/tiles/"
                  headers:
                  - name: "X-Spatial-Domain"
                    string_match:
                      exact: "cadastral"
                route:
                  cluster: cadastral_tile_cluster
                  timeout: 2.5s
                  retry_policy:
                    retry_on: "5xx,reset,connect-failure"
                    num_retries: 1
              - match:
                  prefix: "/v1/geocode/"
                  headers:
                  - name: "X-Query-Weight"
                    string_match:
                      safe_regex:
                        regex: "^heavy$"
                route:
                  cluster: async_spatial_worker_cluster
                  timeout: 15.0s
                  retry_policy:
                    retry_on: "5xx"
                    num_retries: 0
  clusters:
  - name: cadastral_tile_cluster
    connect_timeout: 1.0s
    circuit_breakers:
      thresholds:
      - max_connections: 500
        max_pending_requests: 300
        max_requests: 800
        max_retries: 2
    load_assignment:
      cluster_name: cadastral_tile_cluster
      endpoints:
      - lb_endpoints:
        - endpoint:
            address:
              socket_address:
                address: cadastral-gis.internal
                port_value: 443
  - name: async_spatial_worker_cluster
    connect_timeout: 2.0s
    circuit_breakers:
      thresholds:
      - max_connections: 200
        max_pending_requests: 100
        max_requests: 400
        max_retries: 0
    load_assignment:
      cluster_name: async_spatial_worker_cluster
      endpoints:
      - lb_endpoints:
        - endpoint:
            address:
              socket_address:
                address: spatial-async-worker.internal
                port_value: 8443
```

Envoy v3 uses `string_match` with an `exact` or `safe_regex` sub-field for header matching, not the older top-level `exact_match` / `regex_match` fields — a config that still uses the legacy fields will silently fail to match and fall through to a `404`.

**Verify:** confirm the route table loaded exactly as committed before sending traffic.

```bash
curl -s localhost:15000/config_dump | \
  jq '.configs[] | select(.["@type"] | test("RouteConfiguration")) |
      .. | .routes? // empty'
```

### 2. Validate spatial contracts at the edge

Spatial payloads require strict contract enforcement before dispatch. Add a pre-routing validation filter that rejects malformed `X-Vector-Schema` headers against the OGC-aligned tile/vector specification, and normalizes the `bbox` to `EPSG:4326` so out-of-bounds requests are refused before they consume backend capacity. Edge validation here must agree with [Schema Contracts for Vector/Tile Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/schema-contracts-for-vectortile-data/) so a payload that passes the gateway never gets rejected again downstream. Reference the [OGC API - Tiles](https://ogcapi.ogc.org/) standard for tile matrix set identifiers and CRS validation.

**Verify:** an out-of-bounds request must be rejected at the gateway, not the backend.

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "X-Spatial-Domain: cadastral" \
  -H "X-Vector-Schema: ogc-tiles/v1.2.0-crs:EPSG:4326-res:10m" \
  "http://localhost:8080/v1/tiles/?bbox=999,999,1000,1000"   # expect 400
```

### 3. Enforce idempotent execution

Idempotency is enforced through the `Idempotency-Key` header, derived from a normalized spatial query hash — `SHA-256(bbox + crs + layer_id + timestamp_window)`. The gateway caches this key in the Redis cluster with a TTL matching the upstream query-execution window. A duplicate request inside the TTL returns the cached payload with `200 OK`, preventing redundant compute and upstream saturation. Heavy queries route to async workers with `num_retries: 0` so a slow upstream cannot trigger a retry storm — for the worker side of this contract, see [Optimizing Async Execution for Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/optimizing-async-execution-for-spatial-joins/).

<svg viewBox="-1.7 -11.7 422.48 292.9" role="img" aria-labelledby="agwm-idem-t agwm-idem-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="agwm-idem-t">How the gateway makes a retried write reach the backend exactly once</title><desc id="agwm-idem-d">A client sends a write carrying an idempotency key. The gateway records the key as in-flight, forwards the request, and the backend commits. The response is stored against the key before it is returned. When the client retries after a network failure that lost the first response, the gateway finds the recorded result and replays it without forwarding anything, so the backend commits once regardless of how many times the client asks. The final exchange notes the failure this prevents: without the recorded key, the retry reaches the backend as a second, indistinguishable write.</desc><defs><marker id="agwm-idem-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="agwm-idem-a-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-violet)"/></marker><marker id="agwm-idem-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="agwm-idem-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-1.7" y="-11.7" width="422.48" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="119.69" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="69.85" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Client</text><line x1="69.85" y1="44" x2="69.85" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="149.69" y="0" width="119.69" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="209.54" y="24" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Gateway</text><line x1="209.54" y1="44" x2="209.54" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="289.39" y="0" width="119.69" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="349.23" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Domain backend</text><line x1="349.23" y1="44" x2="349.23" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="73.85" y1="62" x2="205.54" y2="62" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#agwm-idem-a-brand)"/><text x="139.69" y="54" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">write + Idempotency-Key</text><line x1="213.54" y1="102" x2="345.23" y2="102" stroke="var(--c-violet)" stroke-width="1.7" fill="none" marker-end="url(#agwm-idem-a-accent)"/><text x="279.39" y="94" font-size="9.4" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">forwarded once</text><line x1="345.23" y1="142" x2="213.54" y2="142" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#agwm-idem-a-ok)"/><text x="279.39" y="134" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">committed</text><line x1="73.85" y1="182" x2="205.54" y2="182" stroke="var(--c-amber)" stroke-width="1.7" fill="none" marker-end="url(#agwm-idem-a-warn)"/><text x="139.69" y="174" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">RETRY, same key</text><text x="139.69" y="196" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">response was lost</text><line x1="205.54" y1="222" x2="73.85" y2="222" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#agwm-idem-a-ok)"/><text x="139.69" y="214" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">recorded result replayed</text></svg>


**Verify:** the same key replayed inside the TTL should hit cache, not the upstream.

```bash
KEY=$(printf '%s' "bbox=-1.2,52.6,-1.0,52.8|crs=EPSG:4326|layer=parcels|tw=2026-06-26T10" | sha256sum | cut -d' ' -f1)
for i in 1 2; do
  curl -s -D - -o /dev/null \
    -H "X-Spatial-Domain: cadastral" \
    -H "Idempotency-Key: $KEY" \
    "http://localhost:8080/v1/tiles/parcels" | grep -i 'x-cache'
done   # request 2 should report x-cache: HIT
```

### 4. Wire telemetry to circuit-breaker state

Gateway telemetry must capture routing decisions, circuit-breaker transitions, and upstream failures. Enable Envoy's `upstream_rq_timeout` and `cluster.circuit_breakers` metrics in Prometheus, then alert when `circuit_breaker_open` exceeds 3 consecutive windows or `p99_latency` breaches `2.2s` on tile endpoints.

**Verify:** confirm the breaker gauges are exported per cluster.

```bash
curl -s localhost:15000/stats/prometheus | \
  grep -E 'envoy_cluster_circuit_breakers_default_(cx|rq)_open'
```

### 5. Roll out and reconcile

When a control plane manages xDS, route changes propagate automatically; for static bootstrap configs, perform a rolling restart so no in-flight spatial query is dropped. Topology changes (new owning domains, moved endpoints) should arrive as event-driven signals through the [Domain Sync Protocols for Spatial Data](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/domain-sync-protocols-for-spatial-data/) rather than manual edits, so route tables and tenant entitlements move atomically.

```bash
kubectl rollout restart deploy/gis-ingress-gateway -n geospatial-mesh
kubectl rollout status  deploy/gis-ingress-gateway -n geospatial-mesh --timeout=120s
```

## Configuration Reference

| Field / Header | Scope | Required value | Effect |
|----------------|-------|----------------|--------|
| `X-Spatial-Domain` | Request header | Exact owning domain, e.g. `cadastral` | Selects the bounded upstream; case-sensitive exact match |
| `X-Vector-Schema` | Request header | `ogc-tiles/v1.2.0-crs:EPSG:4326-res:10m` | Edge schema validation; rejected if malformed |
| `X-Query-Weight` | Request header | `heavy` \| `standard` \| `degraded` | Diverts heavy payloads to async workers |
| `Idempotency-Key` | Request header | `SHA-256(bbox+crs+layer_id+timestamp_window)` | Redis-cached dedup within TTL |
| `route.timeout` | Tile route | `2.5s` | Per-request budget for synchronous tiles |
| `route.timeout` | Async route | `15.0s` | Budget for heavy geocode/worker dispatch |
| `retry_policy.num_retries` | Async route | `0` | Prevents retry storms on heavy compute |
| `circuit_breakers.max_connections` | `cadastral_tile_cluster` | `500` | Upper bound on concurrent upstream conns |
| `circuit_breakers.max_pending_requests` | `cadastral_tile_cluster` | `300` | Backpressure threshold before `UO` rejects |
| `connect_timeout` | Tile cluster | `1.0s` | Upstream TCP/TLS connect ceiling |

## Common Failure Modes & Fixes

Watch the exact `RESPONSE_FLAGS` token in `/var/log/envoy/gis_access.log` — it pins the failure to a specific layer.

**`RESPONSE_FLAGS=NR` — no route matched (request 404s despite a valid backend).**
Root cause: `X-Spatial-Domain` casing or value does not exactly match the `string_match.exact` value, or the config still uses the legacy `exact_match` field. Fix: align the header to the route table and re-dump the config — `curl -s localhost:15000/config_dump | jq '..|.string_match? // empty'`.

**`RESPONSE_FLAGS=UF` — upstream connection failure.**
Root cause: TLS handshake, health check, or DNS resolution failing for the owning host (e.g. `cadastral-gis.internal`). Fix: resolve and probe the endpoint directly — `getent hosts cadastral-gis.internal && curl -kv https://cadastral-gis.internal:443/healthz` — then correct that Envoy cluster's `socket_address`.

**`RESPONSE_FLAGS=UT` — upstream timeout (`> 2.5s`).**
Root cause: spatial query complexity, index fragmentation, or worker-thread exhaustion. Fix: reclassify the request with `X-Query-Weight: heavy` so it routes to `async_spatial_worker_cluster`; for genuinely heavy joins, follow the async materialization pattern instead of widening the synchronous timeout.

**`RESPONSE_FLAGS=UO` — circuit breaker open.**
Root cause: concurrent requests exceeded `max_connections` / `max_pending_requests`. Fix: scale the backend horizontally and shed load with a `Retry-After` header; only raise `max_pending_requests` (by ~20%) as a temporary measure while the upstream scales, never as a permanent ceiling bump.

**Idempotency-key collisions — distinct queries return a stale cached payload.**
Root cause: the `timestamp_window` component is too coarse, so two different queries hash to the same key. Fix: narrow the window granularity (e.g. 5-minute buckets) and confirm `bbox + crs + layer_id` are all included in the digest before the TTL is set.

When a domain misbehaves at scale, isolate it by injecting `X-Spatial-Domain: quarantine` to a shadow cluster, validate the upstream contract with a schema-registry diff, and — if the mesh partitions — reroute `/v1/geocode/` to a read-only cached replica using the [Fallback Chains for Geocoding Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/) pattern. Every routing change must pass pre-deployment validation against a staging mesh with synthetic spatial payloads, and every incident should close with a blameless review of header-contract drift and breaker-threshold calibration.

## FAQ

### Why use header-based routing instead of path-only routing for GIS endpoints?

Path prefixes (`/v1/tiles/`, `/v1/geocode/`) identify the *operation*, but a single operation can belong to multiple owning domains. The `X-Spatial-Domain` header carries ownership explicitly, so the gateway can route `cadastral` and `hydrography` tiles to different bounded backends without overlapping path tables. This prevents a misconfigured route from shadowing another domain's prefix and silently misdirecting traffic.

### How do I stop heavy spatial queries from starving low-latency tile traffic?

Tag heavy payloads with `X-Query-Weight: heavy` and route them to a dedicated `async_spatial_worker_cluster` with its own circuit-breaker thresholds and `num_retries: 0`. Because the heavy path has separate connection and pending-request budgets, a saturated join queue cannot exhaust the connection pool serving cadastral tiles.

### What timestamp window should the Idempotency-Key hash use?

Match the window to your upstream query-execution time and acceptable staleness — typically 1 to 5 minutes for tile reads. Too coarse a window causes distinct queries to collide on one key (stale payloads); too fine a window defeats deduplication because near-simultaneous retries hash to different keys. Always include `bbox`, `crs`, and `layer_id` alongside the window in the digest.

### My routes return 404 even though the backend is healthy — what is wrong?

The most common cause is an Envoy v3 config using the deprecated `exact_match` / `regex_match` header fields instead of `string_match.exact` / `string_match.safe_regex`. The legacy fields parse without error but never match, so every request falls through to the default `404`. Dump the live config and confirm each header matcher uses `string_match`.

### How are new endpoints added without manual route edits?

New owning domains and moved endpoints should arrive as event-driven topology signals through the domain sync layer, which updates the xDS route table atomically. With a control plane managing xDS, Envoy picks up the change without a restart; static bootstrap deployments require a rolling restart so in-flight queries drain cleanly.

## Related

- [API Gateway Mapping for GIS Services](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/api-gateway-mapping-for-gis-services/) — the parent reference for ingress-to-domain mapping.
- [Cross-Domain Routing Strategies](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/cross-domain-routing-strategies/) — how requests fan out once a domain is resolved.
- [Optimizing Async Execution for Spatial Joins](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/async-execution-for-heavy-spatial-queries/optimizing-async-execution-for-spatial-joins/) — the worker side of the heavy-query path.
- [Building Fallback Chains for Routing APIs](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/fallback-chains-for-geocoding-services/building-fallback-chains-for-routing-apis/) — degradation paths when an upstream domain is unavailable.
- [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/) — up one level to the routing architecture overview.

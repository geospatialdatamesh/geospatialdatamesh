# Provisioning Spatial Infrastructure with Terraform

Spatial infrastructure has one property that ordinary application infrastructure does not: a PostGIS instance without the right extensions, a bucket without the right lifecycle rules, or a worker image without the right PROJ grid package will provision successfully and then produce silently wrong coordinates. This guide provisions a domain's spatial stack declaratively, with the spatial-specific assertions that catch those cases at apply time rather than in a consumer's data. It is the infrastructure layer beneath [Self-Serve Platform Capabilities for Spatial Teams](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), and it is what the template in [Building a Golden Path Template for New Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/building-a-golden-path-template-for-new-domains/) runs on `make apply`.

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | `terraform` ≥ 1.7, `psql` ≥ 14, `projinfo` (PROJ ≥ 9) | `projinfo` verifies the grid package |
| PostGIS | ≥ 3.3 with `postgis`, `postgis_raster`, `postgis_topology` | Extensions are not installed by default |
| PROJ grids | The datum grid package the domain's transformation needs | Shipped in the image, never host-installed |
| State backend | Remote, locked, per domain | Two domains sharing state is a coordination bottleneck |
| Access roles | `domain-owner` applies; `platform-engineer` owns the module | Domains consume the module, not the resources |
| Environment | `TF_VAR_domain`, `TF_VAR_region`, `TF_VAR_storage_crs` | Residency comes from the region variable |

Per-domain state is not optional. Shared state means two domains applying concurrently block each other, which reintroduces exactly the coordination cost federation removed.

## Step-by-Step Implementation

### 1. Declare the domain's store with its extensions asserted

Provisioning a database is easy; provisioning one that is actually usable for spatial work requires the extensions, and their absence is not detectable until a query fails.

```hcl
# main.tf — one domain's spatial store, with the spatial prerequisites asserted.
variable "domain"      { type = string }
variable "region"      { type = string }
variable "storage_crs" { type = string, default = "EPSG:4326" }

resource "postgres_instance" "domain_store" {
  name              = "gis-${var.domain}"
  region            = var.region          # residency is an input, not a default
  engine_version    = "16"
  storage_gb        = 512
  backup_retention  = 30

  # Spatial workloads are memory- and IO-bound rather than CPU-bound; the shared
  # buffer and work_mem settings below are what make a GiST index actually resident.
  parameters = {
    shared_buffers            = "8GB"
    work_mem                  = "128MB"
    maintenance_work_mem      = "2GB"
    max_parallel_workers      = "8"
    random_page_cost          = "1.1"     # SSD-backed; the default assumes spinning disks
  }
}

resource "postgres_extension" "spatial" {
  for_each = toset(["postgis", "postgis_raster", "postgis_topology"])
  instance = postgres_instance.domain_store.id
  name     = each.value
}
```

<svg viewBox="-11 -11.7 542.9 267.7" role="img" aria-labelledby="tf-spatial-t tf-spatial-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tf-spatial-t">The spatial-specific settings a generic module leaves wrong</title><desc id="tf-spatial-d">Five settings against the generic default, the value spatial workloads need, and the symptom of leaving the default. Random page cost defaults to a value assuming spinning disks and suppresses GiST index use on SSD-backed storage. PostGIS extensions are not installed by default, so the first spatial query fails on an otherwise healthy instance. Work memory below 128 megabytes makes spatial joins spill to disk. An unpinned PROJ grid package makes coordinates depend on when the image was built. No residency assertion means a bucket can land outside a declared region.</desc><rect x="-11" y="-11.7" width="542.9" height="267.7" fill="var(--c-bg)"/><rect x="124.2" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="190.2" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Generic default</text><rect x="256.2" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="322.2" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Spatial value</text><rect x="388.2" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="454.2" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Symptom</text><text x="112.2" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">random_page_cost</text><line x1="0" y1="85" x2="520.2" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="190.2" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">4.0</text><text x="322.2" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">1.1</text><text x="454.2" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">index suppressed</text><text x="112.2" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">PostGIS extensions</text><line x1="0" y1="125" x2="520.2" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="164.65" y="95" width="51.1" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="190.2" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">absent</text><text x="322.2" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">installed</text><text x="454.2" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">first query fails</text><text x="112.2" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">work_mem</text><line x1="0" y1="165" x2="520.2" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="190.2" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">4MB</text><text x="322.2" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">128MB</text><text x="454.2" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">joins spill to disk</text><text x="112.2" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">PROJ grid package</text><line x1="0" y1="205" x2="520.2" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="158.94" y="175" width="62.53" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="190.2" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">unpinned</text><text x="322.2" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">versioned build arg</text><text x="454.2" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">coordinates vary</text><text x="112.2" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">residency assertion</text><line x1="0" y1="245" x2="520.2" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="169.27" y="215" width="41.85" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="190.2" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">none</text><text x="322.2" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">check block</text><text x="454.2" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">bucket outside region</text></svg>


**Verify** the extensions are present and the version supports the functions the quality gate uses:

```bash
psql -h "$(terraform output -raw store_host)" -c \
  "SELECT extname, extversion FROM pg_extension WHERE extname LIKE 'postgis%';"
psql -h "$(terraform output -raw store_host)" -c "SELECT PostGIS_Full_Version();" \
  | grep -q 'PROJ' && echo "PROJ is linked into PostGIS"
```

### 2. Pin the PROJ grid package into the worker image

This is the assertion that most infrastructure code omits and that most silently-wrong-coordinate incidents trace back to.

```hcl
# workers.tf — the pipeline image, with its datum grids pinned as a build input.
variable "proj_grid_package" {
  type        = string
  description = "Versioned datum grid package. Never resolved at runtime."
  # A floating tag here makes reprojection results depend on when the image was built.
  default     = "proj-grids:2024.2"
}

resource "container_image" "pipeline" {
  name = "gis-${var.domain}-pipeline"
  build_args = {
    PROJ_GRID_PACKAGE = var.proj_grid_package
    PROJ_VERSION      = "9.4.0"
  }
  # The build fails if the declared transformation cannot be resolved from the
  # packaged grids — catching at build time what would otherwise be a field offset.
  postbuild_check = "projinfo -s EPSG:32633 -t EPSG:4326 --grid-check known | grep -q 'available'"
}
```

<svg viewBox="-11.7 -12 516.95 224.9" role="img" aria-labelledby="tf-gridcheck-t tf-gridcheck-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tf-gridcheck-t">The post-build check that turns a field offset into a build failure</title><desc id="tf-gridcheck-d">The pipeline image is built with a pinned grid package and PROJ version. A post-build step resolves each transformation pair the estate declares and asserts the required grid is available rather than merely referenced. Only an image passing every pair is published. The rail records what the check replaces: without it, a missing grid causes PROJ to fall back to a parametric transformation at run time, producing coordinates metres out with nothing in the output indicating anything happened.</desc><defs><marker id="tf-gridcheck-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="tf-gridcheck-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="516.95" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="124.39" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="62.19" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Pinned package</text><text x="62.19" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">build argument</text><rect x="184.45" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="242.45" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">projinfo check</text><text x="242.45" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">every declared pair</text><rect x="364.49" y="0" width="128.76" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="428.87" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Image published</text><text x="428.87" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">grids resolved</text><line x1="128.39" y1="33" x2="180.45" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#tf-gridcheck-a-muted)"/><text x="154.42" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">baked in</text><line x1="304.45" y1="33" x2="360.49" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#tf-gridcheck-a-muted)"/><text x="332.47" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">available</text><line x1="242.45" y1="66" x2="242.45" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="248.45" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">grid not found</text><line x1="242.45" y1="168" x2="313.97" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#tf-gridcheck-a-warn)"/><rect x="319.97" y="135" width="173.28" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="406.61" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Build fails, not the field</text><text x="406.61" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">instead of a silent offset</text></svg>


**Verify** the packaged grids resolve the domain's declared transformation, inside the image rather than on your laptop:

```bash
docker run --rm "$(terraform output -raw pipeline_image)" \
  projinfo -s EPSG:32633 -t EPSG:4326 --grid-check known
# Every candidate transformation must report the grid as available, not "not found".
```

### 3. Provision object storage with lifecycle and residency

Spatial artifacts are large, tiered, and jurisdictionally constrained, and all three are storage-layer decisions.

```hcl
# storage.tf — artifact storage, with tiering and a residency assertion.
resource "object_bucket" "artifacts" {
  name     = "gis-${var.domain}-artifacts"
  region   = var.region
  versioning = true                       # immutable versions require it

  lifecycle_rule {
    id     = "tier-cold-rasters"
    prefix = "raster/"
    transition { days = 90, storage_class = "COLD" }
    # No expiration: a published version stays addressable for reproducibility.
  }

  lifecycle_rule {
    id     = "expire-intermediates"
    prefix = "intermediate/"
    expiration { days = 30 }              # result-persistence artifacts, not products
  }
}

# Residency is asserted, not assumed: a bucket outside the declared region is a breach.
check "residency" {
  assert {
    condition     = object_bucket.artifacts.region == var.region
    error_message = "artifact bucket region must equal the domain's declared residency"
  }
}
```

**Verify** the intermediate expiry actually applies, since a misprefixed rule silently retains everything:

```bash
aws s3api get-bucket-lifecycle-configuration \
  --bucket "$(terraform output -raw artifact_bucket)" \
  | jq '.Rules[] | {id: .ID, prefix: .Filter.Prefix, expiry: .Expiration.Days}'
```

### 4. Plan, apply, and prove the apply is idempotent

```bash
# Plan is read-only and always safe; a domain runs it freely.
terraform plan -detailed-exitcode
# exit 0 = no changes, 2 = changes pending, 1 = error

terraform apply -auto-approve

# The second apply must be a no-op. A non-empty plan on unchanged input means a
# resource is computing a value at apply time rather than declaring it.
terraform plan -detailed-exitcode && echo "provisioning is idempotent"
```


<svg viewBox="-11 -11.7 406.7 227.7" role="img" aria-labelledby="tf-state-t tf-state-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="tf-state-t">Per-domain state versus one shared workspace</title><desc id="tf-state-d">Four properties compared between Terraform state held per domain and a single shared workspace for the estate. Per-domain state lets domains apply concurrently, contains a broken state to one domain, and costs some duplication in the module call. Shared state serialises every apply behind one lock, lets one domain long apply stall every other, and lets one broken state block the estate. The duplication is mechanical; the blocking is organisational, which is what makes the trade one-sided.</desc><rect x="-11" y="-11.7" width="406.7" height="227.7" fill="var(--c-bg)"/><rect x="120" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="186" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Per domain</text><rect x="252" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="318" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Shared</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Concurrent applies</text><line x1="0" y1="85" x2="384" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="167.93" y="55" width="36.14" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="186" y="69.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">yes</text><rect x="284.3" y="55" width="67.41" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318" y="69.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">serialised</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">One slow apply</text><line x1="0" y1="125" x2="384" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">affects one domain</text><rect x="271.41" y="95" width="93.17" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318" y="109.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">stalls everyone</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Broken state</text><line x1="0" y1="165" x2="384" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">contained</text><rect x="267.1" y="135" width="101.79" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="318" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">blocks the estate</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Cost</text><line x1="0" y1="205" x2="384" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">duplication in the call</text><text x="318" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">none</text></svg>

## Configuration Reference

| Variable | Scope | Default | Effect |
| --- | --- | --- | --- |
| `domain` | Naming, isolation | none | Prefixes every resource; the isolation boundary |
| `region` | Residency | none | Store, bucket and workers all inherit it |
| `storage_crs` | Contract | `EPSG:4326` | Recorded on the store; the quality gate asserts it |
| `proj_grid_package` | Reprojection | Pinned version | A floating tag makes coordinates build-time dependent |
| `shared_buffers` | PostGIS | `8GB` | GiST indexes resident in memory |
| `work_mem` | PostGIS | `128MB` | Spatial joins spill to disk below this |
| `random_page_cost` | PostGIS | `1.1` | The default assumes spinning disks and suppresses index use |
| Intermediate expiry | Storage | `30 days` | Result-persistence artifacts, never products |
| Raster cold transition | Storage | `90 days` | Check retrieval latency against the product SLO first |

## Common Failure Modes & Fixes

**Queries that used an index in staging do a sequential scan in production.**
Root cause: `random_page_cost` left at the default of 4.0, which tells the planner that random IO is four times as expensive as sequential — true for spinning disks, badly wrong for SSD-backed storage, and enough to suppress GiST index use on large tables. Fix: set it to `1.1` as above and re-check the plan.

**Reprojection results differ between two workers.**
Root cause: the grid package is resolved at runtime rather than baked into the image, so workers built at different times hold different grids and PROJ selects different transformations. Fix: pin the package as a build argument and assert its presence in a post-build check.

**Terraform apply succeeds; the first spatial query fails.**
Root cause: the instance provisioned without the PostGIS extensions, which are not installed by default on most managed engines. Fix: the `postgres_extension` resources above, plus the verification query — a store without them is not a spatial store.

**The second apply is never a no-op.**
Root cause: a resource whose value is computed at apply time — a timestamp, a generated password, an unpinned image tag. Fix: pin it or move it to a data source; non-idempotent provisioning makes every re-run a change and destroys the drift signal.

**Cold-tiered rasters break a product's latency SLO.**
Root cause: a lifecycle transition applied without checking retrieval latency against the product's commitment. Fix: transition only products whose SLO tolerates first-byte latency in seconds, and record the tier in the catalog so consumers can see it.

## FAQ

### Why per-domain state rather than one workspace for the estate?

Because shared state serialises applies, and serialised applies are a coordination bottleneck with a queue. Two domains provisioning concurrently against one state file block each other on the lock, and a long apply by one domain stalls every other. Per-domain state removes that entirely, at the cost of some duplication in the module call — which is the right trade, because the duplication is mechanical and the blocking is organisational. It also means one domain's broken state cannot prevent another from deploying, which matters more than it sounds like it should.

### Should the module create the store, or should domains bring their own?

Both, and the escape hatch matters. The module should be the easy path and should produce a correctly configured store — extensions installed, planner tuned, residency asserted — because most domains have no reason to differ and every reason not to spend a week discovering `random_page_cost`. A domain with a genuine constraint, an existing instance or a specialised engine, should be able to register their store's connection details and skip provisioning entirely, provided the output port and contract are unchanged. What must not happen is the module being mandatory, because a domain that cannot decline it will work around it in ways nobody can see.

### How do I handle a datum grid package update?

As a version bump with a re-measurement, not as a routine dependency update. A new grid package can change coordinates by centimetres to metres, which means artifacts produced before and after are not interchangeable — so the package version is part of the pipeline version, bumping it invalidates the cache keys of everything downstream, and the affected partitions re-run deliberately. Where positional accuracy is published, it is re-measured against the control set afterwards, since the change may improve or degrade it and neither should be assumed.

### Does the region variable really cover residency?

It covers the infrastructure a domain provisions and nothing else. Edge caches, cross-region replicas, backup destinations and monitoring exports are all storage too, and each has its own region setting that a naive module leaves at a global default. The `check` block above asserts one bucket; a complete residency posture asserts every resource that holds data, and the honest position is that this needs a per-resource review rather than one variable that appears to cover it.

## Related

- [Self-Serve Platform Capabilities for Spatial Teams](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/) — the parent topic and the capability set
- [Building a Golden Path Template for New Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/building-a-golden-path-template-for-new-domains/) — the template that runs this on `make apply`
- [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) — why the grid package is pinned rather than installed

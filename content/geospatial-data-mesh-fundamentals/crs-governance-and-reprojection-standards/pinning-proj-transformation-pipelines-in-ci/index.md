# Pinning PROJ Transformation Pipelines in CI

PROJ chooses a datum transformation at runtime from the grid files present on the machine, which means the same `ogr2ogr` command on two workers can produce coordinates metres apart — deterministically, silently, and with both results perfectly valid. This guide removes the choice: pin the transformation explicitly, ship the grids as a versioned image dependency, and add the CI check that fails a build whose declared pipeline cannot be resolved. It enforces the reproducibility requirement in [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), and pairs with [Standardizing on EPSG:4326 Across Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/standardizing-on-epsg-4326-across-domains/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | PROJ ≥ 9.2 with `projinfo`, GDAL ≥ 3.6, `docker` | `projinfo --grid-check` reports availability |
| Grid package | A versioned archive of the datum grids the estate uses | Never `projsync` at runtime |
| CI | A pipeline that builds the image and runs the checks below | The check must gate, not report |
| Access roles | `platform-engineer` (image), `gis-data-steward` (approved transformations) | The registry is governed |
| Environment | `PROJ_GRID_PACKAGE`, `SOURCE_CRS`, `TARGET_CRS` | Exported before running |

## Step-by-Step Implementation

### 1. Enumerate the candidate transformations and their accuracy

Before pinning anything, see what PROJ would choose and what the alternatives cost.

```bash
# Every candidate transformation between two CRS, ordered by PROJ's own preference,
# with the accuracy of each and whether its grid is present on this machine.
projinfo -s "$SOURCE_CRS" -t "$TARGET_CRS" --spatial-test intersects --summary
projinfo -s "$SOURCE_CRS" -t "$TARGET_CRS" --grid-check known -o PROJ | head -40
```

<svg viewBox="-8 -32.54 665.27 186.14" role="img" aria-labelledby="proj-methods-t proj-methods-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="proj-methods-t">What PROJ falls back to, and what each fallback costs in metres</title><desc id="proj-methods-d">Four transformation outcomes for the same source-to-target pair, in metres of positional error, against a 0.2 metre survey tolerance. The pinned grid-based pipeline lands at 0.05 metres. A 7-parameter Helmert fallback, chosen when the grid is unavailable, lands at about 2. A 3-parameter fallback lands at about 6. An assumed null transformation, applied when no candidate is found and the datums are treated as equivalent, can be over 100 metres out — and every one of these outcomes produces perfectly valid geometry.</desc><rect x="-8" y="-32.54" width="665.27" height="186.14" fill="var(--c-bg)"/><text x="98.68" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">pinned grid pipeline</text><rect x="110.68" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.68" y="0" width="3" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="520.68" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">0.05 m</text><text x="98.68" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">7-param fallback</text><rect x="110.68" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.68" y="38" width="6.15" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="520.68" y="52.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">2 m</text><text x="98.68" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">3-param fallback</text><rect x="110.68" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.68" y="76" width="18.46" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="520.68" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">6 m</text><text x="98.68" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">assumed null</text><rect x="110.68" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="110.68" y="114" width="363.08" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="520.68" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">118 m</text><text x="567.07" y="128.5" font-size="9" fill="var(--c-text-soft)">no check detects it</text><line x1="111.3" y1="-10" x2="111.3" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="111.3" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">survey tolerance</text></svg>


**Verify** the difference between candidates is material rather than theoretical:

```bash
# The same point through the best grid-based pipeline and through a Helmert fallback.
echo "459200 6621500" | cs2cs -f "%.8f" \
  "EPSG:32633" "+proj=pipeline +step +inv +proj=utm +zone=33 +ellps=GRS80 \
   +step +proj=hgridshift +grids=national-grid-2024.gsb \
   +step +proj=unitconvert +xy_in=rad +xy_out=deg"
echo "459200 6621500" | cs2cs -f "%.8f" "EPSG:32633" "EPSG:4326"
# A difference in the fifth decimal is roughly a metre. That is the whole problem.
```

### 2. Bake the grids into the image and forbid runtime resolution

```dockerfile
# Dockerfile — grids are a build input, never fetched at run time.
FROM ghcr.io/osgeo/gdal:ubuntu-small-3.9.0

ARG PROJ_GRID_PACKAGE=proj-grids-2024.2.tar.gz
COPY ${PROJ_GRID_PACKAGE} /tmp/grids.tar.gz
RUN mkdir -p /usr/share/proj && tar -xzf /tmp/grids.tar.gz -C /usr/share/proj \
 && rm /tmp/grids.tar.gz

# PROJ will silently download missing grids over the network unless told not to.
# A pipeline whose grids arrive at run time is not reproducible.
ENV PROJ_NETWORK=OFF
ENV PROJ_DATA=/usr/share/proj

# Fail the build if a transformation the estate declares cannot be resolved from
# the packaged grids — catching at build time what would otherwise be a field offset.
ARG REQUIRED_TRANSFORMS="EPSG:32633>EPSG:4326 EPSG:27700>EPSG:4326"
RUN for t in ${REQUIRED_TRANSFORMS}; do \
      s="${t%%>*}"; d="${t##*>}"; \
      projinfo -s "$s" -t "$d" --grid-check known \
        | grep -q "Grid .* not found" && { echo "MISSING GRID: $s -> $d"; exit 1; } ; \
      echo "resolved: $s -> $d"; \
    done
```

**Verify** inside the image rather than on a developer machine, which is where the two diverge:

<svg viewBox="-11.7 -12 701.97 224.9" role="img" aria-labelledby="proj-pin-t proj-pin-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="proj-pin-t">Three things must be pinned together; any one alone leaves a path open</title><desc id="proj-pin-d">A reproducible reprojection requires the transformation pipeline stated explicitly at the call site, the grid package baked into the image as a versioned build argument, and network resolution disabled so PROJ cannot fetch a missing grid at run time. All three feed the warp that produces the canonical artifact. Each drops onto a rail describing what its omission alone still permits: PROJ choosing per machine, grids differing per host, and a grid arriving over the network at run time.</desc><defs><marker id="proj-pin-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker><marker id="proj-pin-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker></defs><rect x="-11.7" y="-12" width="701.97" height="224.9" fill="var(--c-bg)"/><rect x="0" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="58" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Explicit -ct</text><text x="58" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">pipeline stated</text><rect x="162" y="0" width="116" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-azure)" stroke-width="1.7"/><text x="220" y="31" font-size="12.5" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Baked grids</text><text x="220" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">versioned build arg</text><rect x="324" y="0" width="170.37" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="409.18" y="31" font-size="12.5" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">PROJ_NETWORK=OFF</text><text x="409.18" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">no runtime fetch</text><rect x="540.37" y="0" width="137.9" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="2"/><text x="609.32" y="31" font-size="12.5" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Reproducible warp</text><text x="609.32" y="48" font-size="9.2" fill="var(--c-text-soft)" text-anchor="middle">same result anywhere</text><line x1="120" y1="33" x2="158" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#proj-pin-a-muted)"/><text x="139" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">+</text><line x1="282" y1="33" x2="320" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#proj-pin-a-muted)"/><text x="301" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">+</text><line x1="498.37" y1="33" x2="536.37" y2="33" stroke="var(--c-text-soft)" stroke-width="1.8" fill="none" marker-end="url(#proj-pin-a-muted)"/><text x="517.37" y="24" font-size="9.4" fill="var(--c-text-soft)" text-anchor="middle" font-weight="700">→</text><line x1="58" y1="66" x2="58" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="64" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">PROJ chooses per machine</text><line x1="220" y1="66" x2="220" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="226" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">grids differ per host</text><line x1="409.18" y1="66" x2="409.18" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none"/><text x="415.18" y="100" font-size="9.2" fill="var(--c-amber-text)" font-weight="700">grid fetched at run time</text><line x1="58" y1="168" x2="502.04" y2="168" stroke="var(--c-amber)" stroke-width="1.5" fill="none" marker-end="url(#proj-pin-a-warn)"/><rect x="508.04" y="135" width="170.23" height="66" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.9"/><text x="593.15" y="164" font-size="12.5" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Silent metre-scale drift</text><text x="593.15" y="181" font-size="8.6" fill="var(--c-text-soft)" text-anchor="middle">valid geometry, wrong place</text></svg>


```bash
docker build -t gis-pipeline:test --build-arg PROJ_GRID_PACKAGE=proj-grids-2024.2.tar.gz .
docker run --rm gis-pipeline:test projinfo -s EPSG:32633 -t EPSG:4326 --grid-check known \
  | grep -c 'available'
```

### 3. Pin the pipeline at the call site

`-s_srs`/`-t_srs` describe endpoints and leave the route to PROJ. `-ct` states the route.

```bash
ogr2ogr -f PostgreSQL "PG:${PG_DSN}" "$SOURCE_URI" \
  -s_srs "EPSG:32633" -t_srs "EPSG:4326" \
  -ct "+proj=pipeline \
       +step +inv +proj=utm +zone=33 +ellps=GRS80 \
       +step +proj=hgridshift +grids=national-grid-2024.gsb \
       +step +proj=unitconvert +xy_in=rad +xy_out=deg" \
  -lco GEOMETRY_NAME=geom -lco SPATIAL_INDEX=GIST -nlt PROMOTE_TO_MULTI
```

**Verify** with a control point whose `EPSG:4326` position is independently known — the only check that distinguishes a wrong-but-valid reprojection:

```bash
psql -c "SELECT ST_AsText(ST_SnapToGrid(geom, 0.0000001)) FROM staging WHERE ref_code='CTRL-0001';"
```

### 4. Record the provenance on every artifact

```python
# reprojection_provenance.py — what has to travel with the artifact for a
# positional claim to be defensible later.
import subprocess


def provenance(source_crs: str, target_crs: str, pipeline: str) -> dict:
    proj_version = subprocess.run(["projinfo", "--version"], capture_output=True,
                                  text=True).stdout.strip()
    grid_pkg = subprocess.run(["cat", "/usr/share/proj/PACKAGE_VERSION"],
                              capture_output=True, text=True).stdout.strip()
    return {
        "source_crs": source_crs,
        "target_crs": target_crs,
        "transformation_pipeline": pipeline,   # the exact +proj=pipeline string
        "proj_version": proj_version,
        "grid_package": grid_pkg,
        "network_resolution": "disabled",
    }
```

<svg viewBox="-11 -11.7 428.98 307.7" role="img" aria-labelledby="proj-record-t proj-record-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="proj-record-t">What has to be recorded for a positional claim to be defensible later</title><desc id="proj-record-d">Six provenance fields against whether they can be reconstructed after the fact. The source CRS as declared and the target CRS are usually recoverable from the manifest. The transformation pipeline actually applied, the grid package version and the PROJ version are all resolved at run time and cannot be reconstructed once the run is gone. Whether network resolution was enabled is likewise unrecoverable. Every one is available at pipeline runtime and costs nothing to persist.</desc><rect x="-11" y="-11.7" width="428.98" height="307.7" fill="var(--c-bg)"/><rect x="142.28" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-amber)" stroke-width="1.7"/><text x="208.28" y="23" font-size="11.6" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">Recoverable later</text><rect x="274.28" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="340.28" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Cost to record</text><text x="130.28" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">declared source CRS</text><line x1="0" y1="85" x2="406.28" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="208.28" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">from the manifest</text><text x="340.28" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">none</text><text x="130.28" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">target CRS</text><line x1="0" y1="125" x2="406.28" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="208.28" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">from the manifest</text><text x="340.28" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">none</text><text x="130.28" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">transformation pipeline</text><line x1="0" y1="165" x2="406.28" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="193.07" y="135" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="208.28" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="340.28" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one string</text><text x="130.28" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">grid package version</text><line x1="0" y1="205" x2="406.28" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="193.07" y="175" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="208.28" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="340.28" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one string</text><text x="130.28" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">PROJ version</text><line x1="0" y1="245" x2="406.28" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="193.07" y="215" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="208.28" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="340.28" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one string</text><text x="130.28" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">network resolution</text><line x1="0" y1="285" x2="406.28" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="193.07" y="255" width="30.43" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="208.28" y="269.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">no</text><text x="340.28" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">one flag</text></svg>


## Configuration Reference

| Setting | Value | Effect | Omission |
| --- | --- | --- | --- |
| `PROJ_NETWORK` | `OFF` | Forbids runtime grid download | Results depend on network state |
| `PROJ_DATA` | `/usr/share/proj` | Where the baked grids live | PROJ falls back to a partial default set |
| `-ct` | Explicit `+proj=pipeline` | Pins the route, not just the endpoints | PROJ chooses per machine |
| Grid package version | Pinned build arg | Reproducibility across rebuilds | A rebuild silently changes coordinates |
| `REQUIRED_TRANSFORMS` | Estate's declared pairs | Build fails on a missing grid | A field offset instead |
| Provenance record | On every artifact | Defensible positional claims | Unreconstructable afterwards |

## Common Failure Modes & Fixes

**Two workers produce coordinates differing by a metre.**
Root cause: unpinned transformation plus differing grid availability. Fix: `-ct` plus baked grids plus `PROJ_NETWORK=OFF`; all three, since any one alone leaves a path open.

**The build passes and production still picks a Helmert fallback.**
Root cause: the grid is present but the pipeline string references it by a name PROJ resolves differently, so the pipeline silently falls back. Fix: `projinfo --grid-check known` reports availability per candidate; assert on it rather than on the file existing.

**Coordinates change after a routine base-image update.**
Root cause: the base image shipped a different PROJ version whose transformation preferences differ. Fix: pin the base image digest and treat a PROJ upgrade as a pipeline-version bump with re-measurement.

**`PROJ_NETWORK=OFF` breaks a transformation that used to work.**
Root cause: it was working by downloading a grid at run time. Fix: this is the check succeeding — add the grid to the package rather than re-enabling the network.

**Provenance is recorded and the pipeline string is a variable name.**
Root cause: recording the reference rather than the resolved value. Fix: record the expanded pipeline; a reference resolves differently in a different environment, which is the failure being guarded against.

## FAQ

### Is a pinned pipeline really better than letting PROJ choose the best one?

Yes, because "best" is evaluated against what is installed rather than against what is correct. PROJ's selection is genuinely good when every candidate grid is present — it will prefer the most accurate available transformation — but that qualifier is the problem: a worker missing one grid silently gets the next-best route, and nothing in the output says so. Pinning converts a silent degradation into a loud failure, which is the trade worth making for anything whose coordinates carry consequence.

### How often should the grid package be updated?

Rarely, and never casually. A new grid release can shift coordinates by centimetres to metres, so updating it is a pipeline-version bump: cache keys invalidate, affected partitions re-run, and published positional accuracy is re-measured against the control set afterwards. That is appropriate work when a national agency issues a corrected grid, and disproportionate as a routine dependency bump. Treat the package like a schema, not like a library.

### What about transformations where no grid exists?

Use the best published parametric transformation, record which one, and publish the resulting accuracy honestly. A 7-parameter Helmert at two to three metres is entirely adequate for many products and unacceptable for cadastral work, and the difference is a decision the consumer should be able to make from the metadata. What must not happen is a null transformation applied by default because no grid was found — that is the largest error available and the hardest to detect.

### Does this apply to raster reprojection as well?

Identically. `gdalwarp` accepts `-ct` and honours the same environment variables, and a warped raster carries no more evidence of its transformation than a vector layer does. The one addition worth making for raster is recording the resampling algorithm alongside the pipeline, since nearest-neighbour and cubic resampling produce visibly different results from the same transformation and neither is inferable from the output.

### Should the pipeline string live in the manifest or in the code?

In the manifest, because it is a property of the product rather than of the program that happens to process it. Two pipelines processing the same source must apply the same transformation, and a string embedded in one of them cannot be enforced across the other. Keeping it in the manifest also makes it reviewable by the data steward who owns the approved-transformation registry, rather than by whoever reviews the pipeline code — and those are different people with different expertise.

### How do you detect that a transformation was wrong after the fact?

By the control-point check, which is the only method that works. A wrong-but-valid reprojection produces geometry that passes every validity, topology and schema check, so nothing except comparison against an independently-known position will reveal it. That is why the accuracy measurement against a control set is not merely a quality indicator but the estate's only defence against a silent transformation error — and why a product with no accuracy measurement has no way of knowing whether its coordinates mean what its manifest says.

## Related

- [CRS Governance and Reprojection Standards](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/) — the parent topic and the datum-shift discussion
- [Standardizing on EPSG:4326 Across Domains](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/crs-governance-and-reprojection-standards/standardizing-on-epsg-4326-across-domains/) — the canonical storage CRS this reprojects into
- [Provisioning Spatial Infrastructure with Terraform](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/self-serve-platform-capabilities-for-spatial-teams/provisioning-spatial-infrastructure-with-terraform/) — where the grid package is pinned as an image dependency

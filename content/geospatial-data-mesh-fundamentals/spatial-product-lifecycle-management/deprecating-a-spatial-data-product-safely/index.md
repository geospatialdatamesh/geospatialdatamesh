# Deprecating a Spatial Data Product Safely

Most deprecations overrun because nobody knew who the consumers were. An announcement goes out, a sunset date is set, and on the date half the callers are still calling — because the consumer list came from a wiki rather than from telemetry, and the window came from a template rather than from the slowest affected release cycle. This guide runs a deprecation that lands: identify callers from access records, derive the window from their cadence, enforce in graduated stages, and retire only when the caller set is empty. It implements the deprecation discipline in [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) within [Geospatial Data Mesh Fundamentals](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/), and it is the transition automated in [Automating Lifecycle State Transitions](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/automating-lifecycle-state-transitions-for-spatial-products/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | Platform CLI, Prometheus, `jq` | Progress is a metric, not a status report |
| Identity | Every request carries an authenticated caller | Anonymous traffic cannot be migrated |
| Successor | A named successor version with a published diff | "Migrate to v2" is not actionable |
| Telemetry window | ≥ 90 days | A monthly consumer is invisible in 30 |
| Access roles | `domain-owner` initiates; the guard enforces | Retirement is gated, not scheduled |
| Environment | `PRODUCT`, `VERSION`, `SUCCESSOR` | Exported before running |

## Step-by-Step Implementation

### 1. Identify the callers from telemetry

```bash
# Every identity that called this version in 90 days, with volume and last-seen.
curl -sS "$PROM/api/v1/query" --data-urlencode \
  'query=sum by (caller) (increase(product_requests_total{product="'"$PRODUCT"'",version="'"$VERSION"'"}[90d]))' \
  | jq -r '.data.result[] | "\(.metric.caller)\t\(.value[1]|tonumber|floor)"' \
  | sort -k2 -rn | tee /tmp/callers.tsv
```

**Verify** the window is long enough by comparing caller counts at three windows — a set that keeps growing means slower consumers exist:

```bash
for d in 30 90 180; do
  printf '%3dd: ' "$d"
  curl -sS "$PROM/api/v1/query" --data-urlencode \
    "query=count(count by (caller) (increase(product_requests_total{product=\"$PRODUCT\",version=\"$VERSION\"}[${d}d])))" \
    | jq -r '.data.result[0].value[1]'
done
```

### 2. Derive the window from the slowest affected consumer

```python
# window.py — a sunset date the affected teams can actually meet.
CADENCE_DAYS = {          # published by each consuming team, not guessed
    "logistics/router": 7,
    "planning/reporting": 90,
    "public/portal": 14,
}
CYCLES_REQUIRED = 2       # one to plan, one to ship


def sunset_days(callers: list[str]) -> tuple[int, str]:
    """Two release cycles of the slowest affected consumer. Publishing the
    derivation is what makes the date credible rather than negotiable."""
    known = {c: CADENCE_DAYS[c] for c in callers if c in CADENCE_DAYS}
    if not known:
        return 90, "no cadence published for any caller; defaulting to 90 days"
    slowest, days = max(known.items(), key=lambda kv: kv[1])
    return days * CYCLES_REQUIRED, f"{CYCLES_REQUIRED} cycles of {slowest} ({days}d)"
```

<svg viewBox="-8 -32.54 684.37 186.14" role="img" aria-labelledby="dep-window-t dep-window-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="dep-window-t">Deriving the window from consumer cadence rather than from a template</title><desc id="dep-window-d">Four candidate sunset windows in days, against the 180 days that two release cycles of the slowest affected consumer actually requires. A 30-day window is unmeetable for a consumer shipping quarterly under change control. The 90-day template default is still short. The derived 180-day window is meetable and therefore holdable. A 365-day window is achievable and leaves the producer maintaining two versions far longer than necessary. The derived figure is usually longer than the template and, unlike it, is met.</desc><rect x="-8" y="-32.54" width="684.37" height="186.14" fill="var(--c-bg)"/><text x="103.46" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">30 (arbitrary)</text><rect x="115.46" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.46" y="0" width="28.57" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="525.46" y="14.5" font-size="10" fill="var(--c-danger)" font-weight="700">30 d</text><text x="564.75" y="14.5" font-size="9" fill="var(--c-text-soft)">unmeetable</text><text x="103.46" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">90 (template default)</text><rect x="115.46" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.46" y="38" width="85.71" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="525.46" y="52.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">90 d</text><text x="564.75" y="52.5" font-size="9" fill="var(--c-text-soft)">still short</text><text x="103.46" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">180 (derived)</text><rect x="115.46" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.46" y="76" width="171.43" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="525.46" y="90.5" font-size="10" fill="var(--c-green-text)" font-weight="700">180 d</text><text x="564.75" y="90.5" font-size="9" fill="var(--c-text-soft)">meetable, holdable</text><text x="103.46" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">365</text><rect x="115.46" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="115.46" y="114" width="347.62" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="525.46" y="128.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">365 d</text><text x="564.75" y="128.5" font-size="9" fill="var(--c-text-soft)">two versions maintained</text><line x1="286.89" y1="-10" x2="286.89" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="286.89" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">2 cycles of the slowest</text></svg>


### 3. Enforce in graduated stages

A hard cutover concentrates all the risk into one moment. Each stage below is announced, reversible, and impossible to ignore in turn.

```python
# stages.py — escalating enforcement across the window.
def stage_for(day: int, window: int) -> dict:
    """Header first, so a consumer reading their own logs finds out unprompted.
    Throttling next, which is impossible to ignore and breaks nothing. Errors last."""
    if day < 7:
        return {"header": True, "throttle": None, "error": False}
    if day < window * 0.6:
        return {"header": True, "throttle": None, "error": False}
    if day < window:
        # Deliberate, well-labelled throttling: latency, never failure.
        return {"header": True, "throttle": {"delay_ms": 2000}, "error": False}
    return {"header": True, "throttle": None, "error": True}


def response_headers(version: str, successor: str, sunset_iso: str) -> dict:
    return {
        "Deprecation": "true",
        "Sunset": sunset_iso,                       # RFC 8594
        "Link": f'</products/{successor}>; rel="successor-version"',
        "X-Spatial-Deprecated-Version": version,
    }
```

<svg viewBox="-15 -61.38 748 148.07" role="img" aria-labelledby="dep-stages-t dep-stages-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="dep-stages-t">Graduated enforcement spreads the risk across the window</title><desc id="dep-stages-d">Five stages across a derived deprecation window. From day zero every response carries a deprecation header, a sunset date and a link to the named successor, so a consumer reading its own logs finds out unprompted. At about thirty percent of the window, per-caller volume is reviewed against the deadline and the window extended if the slowest consumer cannot make it. From about sixty percent the old version is deliberately and visibly throttled, which is impossible to ignore and breaks nothing. Only after the window does it return an error, and only with an empty caller set.</desc><defs><marker id="dep-stages-a-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-text-soft)"/></marker></defs><rect x="-15" y="-61.38" width="748" height="148.07" fill="var(--c-bg)"/><line x1="0" y1="0" x2="718" y2="0" stroke="var(--c-text-soft)" stroke-width="2" fill="none" marker-end="url(#dep-stages-a-muted)"/><circle cx="70" cy="0" r="7" fill="var(--c-teal)" stroke="var(--c-teal)" stroke-width="0"/><line x1="70" y1="-8" x2="70" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="70" y="-30" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">day 0 · headers</text><text x="70" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">Deprecation · Sunset · Link</text><circle cx="210" cy="0" r="7" fill="var(--c-azure)" stroke="var(--c-azure)" stroke-width="0"/><line x1="210" y1="8" x2="210" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="210" y="40" font-size="11.2" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">30% · review</text><text x="210" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">callers vs deadline</text><circle cx="350" cy="0" r="7" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="0"/><line x1="350" y1="-8" x2="350" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="350" y="-30" font-size="11.2" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">60% · throttle</text><text x="350" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">2s delay, no failures</text><circle cx="490" cy="0" r="7" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="0"/><line x1="490" y1="8" x2="490" y2="22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="490" y="40" font-size="11.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">window ends</text><text x="490" y="55" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">errors begin</text><circle cx="630" cy="0" r="7" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="0"/><line x1="630" y1="-8" x2="630" y2="-22" stroke="var(--c-text-soft)" stroke-width="1.2" fill="none"/><text x="630" y="-30" font-size="11.2" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">retire</text><text x="630" y="-44" font-size="9" fill="var(--c-text-soft)" text-anchor="middle">guard: callers = 0</text><text x="350" y="74" font-size="9.6" fill="var(--c-text-soft)" text-anchor="middle" font-weight="650">The window is two release cycles of the slowest affected consumer, and it is published</text></svg>


**Verify** the header reaches consumers before the throttle stage begins:

```bash
curl -sS -o /dev/null -D - "https://api.internal/products/$PRODUCT/$VERSION/items?limit=1" \
  | grep -iE '^(deprecation|sunset|link):'
```

### 4. Track progress and retire on an empty caller set

```bash
# The progress signal: call volume per caller against the deadline.
watch -n 3600 'curl -sS "$PROM/api/v1/query" --data-urlencode \
  "query=sum by (caller) (rate(product_requests_total{product=\"'"$PRODUCT"'\",version=\"'"$VERSION"'\"}[24h]))" \
  | jq -r ".data.result[] | \"\(.metric.caller) \(.value[1])\""'

# Retirement is a guarded transition: the guard fails while any caller remains.
mesh-platform transition --product "$PRODUCT" --version "$VERSION" --to Archived
# BLOCKED: 1 caller in the last 7 days: planning/reporting
```

## Configuration Reference

| Element | Value | Rationale |
| --- | --- | --- |
| Telemetry window | `90d` minimum | A monthly consumer is invisible in 30 days |
| Sunset window | 2 cycles of the slowest caller | A window nobody can meet is not a deadline |
| `Deprecation` header | From day 0 | Consumers reading their logs find out unprompted |
| `Sunset` header | RFC 8594 date | Machine-readable; tooling can alert on it |
| `Link` successor | Required | "Migrate to v2" without a target is not actionable |
| Throttle stage | From ~60% of the window | Impossible to ignore, breaks nothing |
| Error stage | After the window | Only with an empty caller set |
| Retirement gate | Caller set empty over 7 days | A date is not a precondition |


<svg viewBox="-11 -11.7 406.7 307.7" role="img" aria-labelledby="dep-weak-t dep-weak-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="dep-weak-t">The weak form of each deprecation element, and the form that works</title><desc id="dep-weak-d">Six elements of a deprecation compared between the form that overruns and the form that lands. Consumers identified by announcement become consumers identified by a query over caller identity. A fixed window becomes one derived from the slowest consumer cadence. A migration target of use the new version becomes a named successor with a published diff. No progress signal becomes per-consumer volume against the deadline. A hard cutover becomes escalating enforcement. A date-based retirement becomes a guard on an empty caller set.</desc><rect x="-11" y="-11.7" width="406.7" height="307.7" fill="var(--c-bg)"/><rect x="120" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-danger)" stroke-width="1.7"/><text x="186" y="23" font-size="11.6" fill="var(--c-danger)" text-anchor="middle" font-weight="700">Overruns</text><rect x="252" y="0" width="132" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-green)" stroke-width="1.7"/><text x="318" y="23" font-size="11.6" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">Lands</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Consumers</text><line x1="0" y1="85" x2="384" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">an announcement</text><text x="318" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a telemetry query</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Window</text><line x1="0" y1="125" x2="384" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">fixed 90 days</text><text x="318" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">derived from cadence</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Target</text><line x1="0" y1="165" x2="384" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="157.23" y="135" width="57.54" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="186" y="149.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">&quot;use v2&quot;</text><text x="318" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">named successor + diff</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Progress</text><line x1="0" y1="205" x2="384" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="158.68" y="175" width="54.63" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="186" y="189.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">nothing</text><text x="318" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">volume vs deadline</text><text x="108" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Enforcement</text><line x1="0" y1="245" x2="384" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">hard cutover</text><text x="318" y="229.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">header → throttle → error</text><text x="108" y="269.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Retirement</text><line x1="0" y1="285" x2="384" y2="285" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="186" y="269.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a date</text><rect x="262.17" y="255" width="111.66" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-green)" stroke-width="1.4"/><text x="318" y="269.5" font-size="9.8" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">an empty caller set</text></svg>

## Common Failure Modes & Fixes

**The sunset date passes with callers still active.**
Root cause: the window came from a template rather than from consumer cadence, or progress was never visible. Fix: derive and publish the window; publish per-caller volume against the deadline where both sides see it.

**A consumer appears on the last day, having never been seen.**
Root cause: a telemetry window shorter than their cadence. Fix: 90 days minimum, and check the 180-day set before the error stage.

**Throttling breaks a consumer.**
Root cause: added latency exceeding a client timeout, which turns a warning into an outage. Fix: keep the added delay well inside typical client timeouts — two seconds is noticeable and safe; twenty is a failure.

**Consumers ignore the deprecation header.**
Root cause: nothing consumes it. Fix: this is why the throttle stage exists; also worth adding a platform-side alert that fires for any consumer calling a version with a `Sunset` header inside 30 days.

**Retirement blocks indefinitely on one caller.**
Root cause: the deprecation is working; a consumer genuinely cannot move. Fix: this is a conversation, not a technical problem — and it is happening before the outage rather than during it, which is the entire purpose.

## FAQ

### Why not just set a date and hold it?

Because a date held against a consumer who cannot meet it produces either a breach or an extension, and the extension teaches everyone that sunset dates are negotiable — which makes the next deprecation harder. Deriving the window from the slowest affected consumer's actual release cadence, and publishing that derivation, produces a date that is defensible and therefore holdable. It is usually longer than the template would have given, and it is met.

### What if a consumer will not migrate?

Then the deprecation surfaces a real dependency that needs a decision, which is far better than discovering it at cutover. The options are genuine: extend for that consumer specifically, help them migrate, or accept the breakage with their agreement. What the gated retirement prevents is the fourth option — breaking them by accident, on a date, because a guard was a calendar entry rather than a precondition.

### Should the successor's diff really be mandatory?

Yes, because it is the difference between a request and a work item. "Migrate to v2" cannot be estimated, prioritised, or scheduled; "v2 renames `parcel_id` to `parcel_ref`, adds a required `survey_date`, and changes the storage CRS from `EPSG:32633` to `EPSG:4326`" can be. Where the contract diff is generated automatically at release, publishing it costs nothing and is the single cheapest thing a producer can do to make a deprecation land on time.

### Does throttling count as breaking the contract?

It is a deliberate, announced degradation within a declared deprecation, which is why it belongs in the contract's deprecation clause rather than being invented at the time. A contract that states what happens during deprecation — headers from day one, latency from a stated point, errors after the sunset — makes every stage something the consumer agreed to in advance. A throttle applied without that clause is a surprise, however well-intentioned.

### What about consumers who are not services — an analyst with a saved query?

They are the hardest case and the reason the deprecation header alone is insufficient. An interactive consumer does not read response headers and does not appear as a stable service identity, so telemetry shows an identity that may be a shared gateway or a notebook environment. The workable approach is to treat those callers as one named consumer with a human owner, contact that owner directly, and rely on the throttle stage to reach anyone the contact missed — a two-second delay is noticed by a person in a way a header never is.

### Should a deprecated version keep receiving data updates?

Yes, for the duration of the window, and stopping is a common mistake. A deprecated version that stops updating becomes stale while consumers are still legitimately using it, which converts an orderly migration into a data-quality incident affecting exactly the people who have not moved yet. The lifecycle state should reduce the cadence if the cost is material, and it should never freeze the data outright before the sunset — a product that is still serving is still a product.

## Related

- [Spatial Product Lifecycle Management](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/) — the parent topic and the lifecycle states
- [Automating Lifecycle State Transitions for Spatial Products](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/spatial-product-lifecycle-management/automating-lifecycle-state-transitions-for-spatial-products/) — the guard that enforces the empty caller set
- [Detecting Breaking Changes in Spatial Contracts](https://www.geospatialdatamesh.org/geospatial-data-mesh-fundamentals/data-contracts-for-spatial-products/detecting-breaking-changes-in-spatial-contracts/) — the diff a successor must publish

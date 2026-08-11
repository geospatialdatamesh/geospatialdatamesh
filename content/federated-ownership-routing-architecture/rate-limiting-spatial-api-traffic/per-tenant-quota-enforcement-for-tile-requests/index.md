# Per-Tenant Quota Enforcement for Tile Requests

A rate limit protects capacity over seconds; a quota protects it over a month, and the two need different mechanisms. A tenant within their per-second limit can still consume a quarter of a domain's annual serving budget in a week, and nothing in a token bucket will notice. This guide adds the second layer: a cost-weighted monthly quota per tenant, enforced per resolved domain, with the response headers that let a tenant pace themselves instead of discovering the ceiling by hitting it. It extends the cost-weighted limits in [Rate Limiting Spatial API Traffic](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/) within [Federated Ownership & Routing Architecture](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/), and consumes the same weighting as [Token Bucket Limits for OGC API Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/token-bucket-limits-for-ogc-api-endpoints/).

## Prerequisites

| Requirement | Value / Assumption | Notes |
| --- | --- | --- |
| Tools | Redis ≥ 7 (or an equivalent counter store), the gateway extension point | Quota state must be shared, not per replica |
| Identity | An authenticated tenant on every request | An anonymous request cannot be quota'd |
| Weighting | The published cost function by zoom and extent | Quota in requests is quota in nothing |
| Ordering | Quota applied after domain resolution | Otherwise one domain's burst spends another's budget |
| Environment | `REDIS_URL`, `QUOTA_PERIOD` | Exported before running |


<svg viewBox="-11 -11.7 417.24 267.7" role="img" aria-labelledby="quota-vs-rate-t quota-vs-rate-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="quota-vs-rate-t">A rate limit and a quota protect different things over different horizons</title><desc id="quota-vs-rate-d">Five properties compared between a per-second rate limit and a monthly quota. The rate limit protects instantaneous capacity over seconds, is held in a token bucket, and refuses with a retry-after measured in seconds. The quota protects a budget over a calendar month, is held in a shared counter, and refuses with a retry-after measured to the period reset. The final row is the reason both exist: a tenant steadily inside their rate limit can still be the largest line on a domain bill, and no per-second mechanism can see it.</desc><rect x="-11" y="-11.7" width="417.24" height="267.7" fill="var(--c-bg)"/><rect x="120" y="0" width="137.27" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-teal)" stroke-width="1.7"/><text x="188.63" y="23" font-size="11.6" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">Rate limit</text><rect x="257.27" y="0" width="137.27" height="38" rx="8" fill="var(--c-surface-2)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="325.9" y="23" font-size="11.6" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Quota</text><text x="108" y="69.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Protects</text><line x1="0" y1="85" x2="394.54" y2="85" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="188.63" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">instantaneous capacity</text><text x="325.9" y="69.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a period budget</text><text x="108" y="109.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Horizon</text><line x1="0" y1="125" x2="394.54" y2="125" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="188.63" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">seconds</text><text x="325.9" y="109.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">a calendar month</text><text x="108" y="149.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">State</text><line x1="0" y1="165" x2="394.54" y2="165" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="188.63" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">token bucket</text><text x="325.9" y="149.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">shared counter</text><text x="108" y="189.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Retry-After</text><line x1="0" y1="205" x2="394.54" y2="205" stroke="var(--c-border)" stroke-width="1" fill="none"/><text x="188.63" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">seconds</text><text x="325.9" y="189.5" font-size="9.8" fill="var(--c-text-soft)" text-anchor="middle" font-weight="500">to the period reset</text><text x="108" y="229.5" font-size="10.4" fill="currentColor" text-anchor="end" font-weight="650">Blind to</text><line x1="0" y1="245" x2="394.54" y2="245" stroke="var(--c-border)" stroke-width="1" fill="none"/><rect x="118.57" y="215" width="140.12" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="188.63" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">steady over-consumption</text><rect x="299.99" y="215" width="51.83" height="21" rx="10" fill="var(--c-surface)" stroke="var(--c-danger)" stroke-width="1.4"/><text x="325.9" y="229.5" font-size="9.8" fill="var(--c-danger)" text-anchor="middle" font-weight="700">a burst</text></svg>

## Step-by-Step Implementation

### 1. Count in cost units, not requests

```python
# quota.py — a monthly, cost-weighted counter per tenant per domain.
import time

ZOOM_WEIGHT = {18: 1, 16: 2, 14: 4, 12: 8, 10: 16, 8: 28, 6: 40, 3: 64}


def tile_cost(z: int) -> int:
    """Cost tracks the area a tile covers, and therefore the features the renderer
    must consider. Counting requests instead lets one tenant consume a continent's
    worth of rendering while another consumes a street corner, both 'within limit'."""
    for zoom in sorted(ZOOM_WEIGHT, reverse=True):
        if z >= zoom:
            return ZOOM_WEIGHT[zoom]
    return ZOOM_WEIGHT[3]


def period_key(tenant: str, domain: str, now: float | None = None) -> str:
    """Keyed by calendar period, so the quota resets predictably rather than on a
    rolling window a tenant cannot reason about."""
    t = time.gmtime(now or time.time())
    return f"quota:{tenant}:{domain}:{t.tm_year}-{t.tm_mon:02d}"
```

**Verify** the weighting matches the published cost function, or tenants budget against one number and are charged another:

```bash
python3 -c "
import quota
for z in (18, 14, 10, 6, 3):
    print(f'z{z:>2}: {quota.tile_cost(z)} units')"
```

### 2. Charge atomically, so concurrent requests cannot overdraw

```lua
-- charge.lua — atomic check-and-increment. Executed server-side in Redis so a
-- burst of concurrent requests cannot each read the same under-limit value.
-- KEYS[1] = period key, ARGV[1] = cost, ARGV[2] = limit, ARGV[3] = ttl seconds
local used = tonumber(redis.call('GET', KEYS[1]) or '0')
local cost = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])

if used + cost > limit then
  return {0, used, limit}          -- refused; nothing charged
end

local now = redis.call('INCRBY', KEYS[1], cost)
if used == 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[3]))
end
return {1, now, limit}
```

```python
# enforce.py — the gateway hook.
def enforce_quota(redis, tenant: str, domain: str, z: int, limits: dict) -> dict:
    cost = tile_cost(z)
    key = period_key(tenant, domain)
    allowed, used, limit = redis.evalsha(
        CHARGE_SHA, 1, key, cost, limits[tenant][domain], seconds_until_period_end()
    )
    return {"allowed": bool(allowed), "used": used, "limit": limit, "cost": cost}
```

<svg viewBox="-1.7 -11.7 688.22 292.9" role="img" aria-labelledby="quota-atomic-t quota-atomic-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="quota-atomic-t">Why the charge has to be atomic under concurrency</title><desc id="quota-atomic-d">Two concurrent requests arrive with 99 of a 100-unit quota already consumed. With a non-atomic read-then-write, both read 99, both find one unit of headroom, and both charge — leaving the counter at 101 and the quota overdrawn. With the check and increment executed as one server-side script, the first request charges to 100 and the second finds no headroom and is refused. The difference only appears under concurrency, which is why it is tested with parallel load rather than by inspection.</desc><defs><marker id="quota-atomic-a-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-green)"/></marker><marker id="quota-atomic-a-brand" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-teal)"/></marker><marker id="quota-atomic-a-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-amber)"/></marker><marker id="quota-atomic-a-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--c-danger)"/></marker></defs><rect x="-1.7" y="-11.7" width="688.22" height="292.9" fill="var(--c-bg)"/><rect x="10" y="0" width="208.27" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="114.14" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Request A</text><line x1="114.14" y1="44" x2="114.14" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="238.27" y="0" width="208.27" height="40" rx="8" fill="var(--c-surface-2)" stroke="var(--c-text-soft)" stroke-width="1.7"/><text x="342.41" y="24" font-size="11.2" fill="currentColor" text-anchor="middle" font-weight="700">Request B</text><line x1="342.41" y1="44" x2="342.41" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><rect x="466.55" y="0" width="208.27" height="40" rx="8" fill="var(--c-surface)" stroke="var(--c-violet)" stroke-width="1.7"/><text x="570.68" y="24" font-size="11.2" fill="var(--c-violet-soft)" text-anchor="middle" font-weight="700">Counter store</text><line x1="570.68" y1="44" x2="570.68" y2="270" stroke="var(--c-border)" stroke-width="1.2" fill="none" stroke-dasharray="4 5"/><line x1="118.14" y1="62" x2="566.68" y2="62" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#quota-atomic-a-ok)"/><text x="342.41" y="54" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">atomic check+incr</text><line x1="566.68" y1="102" x2="118.14" y2="102" stroke="var(--c-green)" stroke-width="1.7" fill="none" marker-end="url(#quota-atomic-a-ok)"/><text x="342.41" y="94" font-size="9.4" fill="var(--c-green-text)" text-anchor="middle" font-weight="700">allowed, now 100</text><line x1="346.41" y1="142" x2="566.68" y2="142" stroke="var(--c-teal)" stroke-width="1.7" fill="none" marker-end="url(#quota-atomic-a-brand)"/><text x="456.55" y="134" font-size="9.4" fill="var(--c-teal-text)" text-anchor="middle" font-weight="700">atomic check+incr</text><line x1="566.68" y1="182" x2="346.41" y2="182" stroke="var(--c-amber)" stroke-width="1.7" fill="none" marker-end="url(#quota-atomic-a-warn)"/><text x="456.55" y="174" font-size="9.4" fill="var(--c-amber-text)" text-anchor="middle" font-weight="700">refused, no headroom</text><line x1="346.41" y1="222" x2="566.68" y2="222" stroke="var(--c-danger)" stroke-width="1.7" fill="none" marker-end="url(#quota-atomic-a-bad)"/><text x="456.55" y="214" font-size="9.4" fill="var(--c-danger)" text-anchor="middle" font-weight="700">non-atomic: both read 99, both charge → 101</text></svg>


**Verify** atomicity under concurrency — the check that a naive read-then-write implementation fails:

```bash
# 200 concurrent requests against a limit of 100 units at 1 unit each.
redis-cli SET "quota:test:cadastre:2026-08" 0 >/dev/null
seq 200 | xargs -P 50 -I{} redis-cli --eval charge.lua "quota:test:cadastre:2026-08" , 1 100 3600 >/dev/null
redis-cli GET "quota:test:cadastre:2026-08"
# Must be exactly 100. Anything above means the charge is not atomic.
```

### 3. Report the balance on every response

A tenant who can see their consumption paces themselves; one who cannot will discover the ceiling by being refused.

```python
# headers.py — the tenant's view of their own budget.
def quota_headers(result: dict) -> dict:
    remaining = max(0, result["limit"] - result["used"])
    return {
        "X-Quota-Limit": str(result["limit"]),
        "X-Quota-Used": str(result["used"]),
        "X-Quota-Remaining": str(remaining),
        "X-Quota-Cost": str(result["cost"]),        # what THIS request cost
        "X-Quota-Reset": period_end_iso(),
    }


def refusal(result: dict) -> tuple[int, dict, dict]:
    """429 for a rate limit is retryable in seconds; a quota breach is not. Saying
    so explicitly stops clients retrying at a cadence that cannot succeed."""
    body = {
        "error": "quota_exhausted",
        "used": result["used"], "limit": result["limit"],
        "resets_at": period_end_iso(),
        "guidance": "This is a period quota, not a rate limit. Retrying will not "
                    "succeed before the reset. Consider a bulk snapshot port for "
                    "large-area coverage.",
    }
    return 429, {**quota_headers(result), "Retry-After": str(seconds_until_period_end())}, body
```

### 4. Alert before the wall, not at it

```yaml
# quota-alerts.yaml — a tenant approaching exhaustion is a conversation, not an incident.
groups:
  - name: tenant_quota
    rules:
      - record: tenant:quota_consumed_fraction
        expr: spatial_quota_used / spatial_quota_limit

      - alert: TenantQuotaBurnAhead
        # Consumed more than the fraction of the period elapsed, by a clear margin.
        expr: |
          tenant:quota_consumed_fraction
            > 1.3 * (time() - spatial_quota_period_start)
                  / (spatial_quota_period_end - spatial_quota_period_start)
        for: 1h
        labels: { severity: ticket }
        annotations:
          summary: "{{ $labels.tenant }} is ahead of quota pace on {{ $labels.domain }}"
          description: "Check their zoom distribution — flat coverage means a bulk extract."
```

<svg viewBox="-8 -32.54 585.24 186.14" role="img" aria-labelledby="quota-pace-t quota-pace-d" xmlns="http://www.w3.org/2000/svg" class="figure" style="display:block;margin:1.6rem auto;font-family:var(--font-sans)"><title id="quota-pace-t">Reading the burn-rate alert: consumption against elapsed period</title><desc id="quota-pace-d">Four tenants at day eighteen of a thirty-day period, showing the percentage of quota consumed against the sixty percent of the period that has elapsed, drawn as a dashed line. A tenant at 54 percent is pacing correctly. One at 62 is marginally ahead and not worth a conversation. One at 81 percent is well ahead and triggers the burn alert at 1.3 times elapsed. One at 97 will exhaust before the reset and should be contacted now rather than refused later.</desc><rect x="-8" y="-32.54" width="585.24" height="186.14" fill="var(--c-bg)"/><text x="42.94" y="14.5" font-size="10.4" fill="currentColor" text-anchor="end">tenant A</text><rect x="54.94" y="0" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="54.94" y="0" width="196.36" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="464.94" y="14.5" font-size="10" fill="var(--c-green-text)" font-weight="700">54%</text><text x="498.92" y="14.5" font-size="9" fill="var(--c-text-soft)">pacing correctly</text><text x="42.94" y="52.5" font-size="10.4" fill="currentColor" text-anchor="end">tenant B</text><rect x="54.94" y="38" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="54.94" y="38" width="225.45" height="22" rx="5" fill="var(--c-green)" stroke="var(--c-green)" stroke-width="1"/><text x="464.94" y="52.5" font-size="10" fill="var(--c-green-text)" font-weight="700">62%</text><text x="42.94" y="90.5" font-size="10.4" fill="currentColor" text-anchor="end">tenant C</text><rect x="54.94" y="76" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="54.94" y="76" width="294.55" height="22" rx="5" fill="var(--c-amber)" stroke="var(--c-amber)" stroke-width="1"/><text x="464.94" y="90.5" font-size="10" fill="var(--c-amber-text)" font-weight="700">81%</text><text x="498.92" y="90.5" font-size="9" fill="var(--c-text-soft)">burn alert fires</text><text x="42.94" y="128.5" font-size="10.4" fill="currentColor" text-anchor="end">tenant D</text><rect x="54.94" y="114" width="400" height="22" rx="5" fill="var(--c-surface-2)" stroke="var(--c-border)" stroke-width="1"/><rect x="54.94" y="114" width="352.73" height="22" rx="5" fill="var(--c-danger)" stroke="var(--c-danger)" stroke-width="1"/><text x="464.94" y="128.5" font-size="10" fill="var(--c-danger)" font-weight="700">97%</text><text x="498.92" y="128.5" font-size="9" fill="var(--c-text-soft)">contact now</text><line x1="273.12" y1="-10" x2="273.12" y2="142" stroke="var(--c-danger)" stroke-width="1.6" fill="none" stroke-dasharray="5 4"/><text x="273.12" y="-15" font-size="9.2" fill="var(--c-danger)" text-anchor="middle" font-weight="700">period elapsed</text></svg>


## Configuration Reference

| Parameter | Value | Effect |
| --- | --- | --- |
| Unit | Cost-weighted tokens | Requests-per-month is a limit on nothing |
| Period | Calendar month | Predictable reset a tenant can reason about |
| Scope | Per tenant, per resolved domain | One domain's burst cannot spend another's budget |
| Charge | Atomic Lua script | Read-then-write overdraws under concurrency |
| Refusal | `429` + `Retry-After` to period end | Distinguishes a quota from a rate limit |
| Headers | Limit, used, remaining, cost, reset | Lets a tenant pace itself |
| Burn alert | `1.3×` elapsed fraction | Warns before the wall |

## Common Failure Modes & Fixes

**A tenant overdraws under load.**
Root cause: check and increment in two round trips, so concurrent requests each see the same under-limit value. Fix: the atomic script above.

**Clients retry a quota refusal every second.**
Root cause: an undifferentiated `429` with a short `Retry-After`, which is correct for a burst limit and wrong for a period quota. Fix: set `Retry-After` to the period reset and say so in the body.

**Quota is exhausted by a single low-zoom request pattern.**
Root cause: correct — a zoom-3 tile costs 64 units for good reason. Fix: this is the weighting working; the tenant needs a bulk port for large-area coverage.

**One domain's burst exhausts a tenant's whole budget.**
Root cause: quota applied before domain resolution, so it is estate-wide. Fix: apply after resolution and key per domain, as with rate limiting.

**Quota state resets when a gateway replica restarts.**
Root cause: counters held in process memory. Fix: shared counter store; per-replica quota is roughly N times the intended limit and drifts with the replica count.

## FAQ

### Why a quota as well as a rate limit?

They protect different things over different horizons. A rate limit protects instantaneous capacity: it stops a burst from saturating renderers and degrading everyone's latency right now. A quota protects a budget: it stops a tenant from consuming a disproportionate share of a domain's serving cost over a month, which no per-second limit can see because the tenant is never bursting. A tenant steadily inside their rate limit can still be the largest line on a domain's bill, and the quota is the only mechanism that makes that visible before the invoice.

### Should exceeding quota block or throttle?

Block, with a clear explanation and a pointer to the right port. Throttling a quota breach keeps the tenant consuming budget they do not have while degrading their experience, which serves neither side. A clean refusal with the reset time and a suggestion — a bulk snapshot for large-area coverage, a higher tier if the need is genuine — turns the ceiling into a decision the tenant can act on. The exception is a tenant whose breach would cause real-world harm, where a temporary grant with a follow-up is better than a hard stop.

### How should quotas be set initially?

From measured baselines with headroom, never from a round number. Run the weighting against a month of historical traffic per tenant, set the quota at roughly twice observed consumption, and watch the burn-rate alert rather than the wall. A quota nobody approaches is not constraining anything and will not be noticed when it should be; one that is hit routinely was set below genuine need and generates support load instead of behaviour change.

### Does the quota apply to cached responses?

It should charge them, at a much lower weight. A cache hit costs the estate a lookup and egress rather than a render, so charging it the full tile weight over-penalises a well-behaved tenant with good locality. Charging it something rather than nothing keeps egress bounded and stops a tenant treating the cache as free bandwidth. Using the same cache/render split the cost attribution already records keeps the quota and the cost model consistent.

### How should a quota interact with a tenant's own SLA?

They have to be consistent, or one commitment silently voids the other. A tenant promised `99.9%` availability who exhausts their quota mid-month experiences a total outage from their perspective, and pointing at the quota afterwards is a poor conversation. The workable arrangement is that the quota is sized above what the SLA's traffic implies, with the burn-rate alert providing the warning, and that a quota breach on a tenant with an availability commitment triggers a conversation rather than an immediate hard stop. Where the two genuinely conflict, the quota is the number that should move — an SLA is a promise, and a quota is a budget control.

## Related

- [Rate Limiting Spatial API Traffic](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/) — the parent topic and the cost weighting
- [Token Bucket Limits for OGC API Endpoints](https://www.geospatialdatamesh.org/federated-ownership-routing-architecture/rate-limiting-spatial-api-traffic/token-bucket-limits-for-ogc-api-endpoints/) — the per-second layer this sits above
- [Attributing Tile Serving Cost to Consumers](https://www.geospatialdatamesh.org/spatial-pipeline-orchestration-observability/cost-observability-for-spatial-workloads/attributing-tile-serving-cost-to-consumers/) — where quota consumption meets real cost

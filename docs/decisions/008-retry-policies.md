# 008. Retry policies for portal requests

## Status

Accepted with the `portal-adapters` spec (requirement 8, change C26, and decision 6).

## Context

- A renter on a phone waits while the live driver reads a portal. When a portal is slow or busy, the saved snapshot should appear quickly.
- `pnpm snapshot:save` and `pnpm fixtures:record` run with no user waiting, and read pages that can be slow.
- Measured speeds: place reads took 132 to 362 ms, and the slowest useful searches about 10 seconds (V19, V42). A page deep into Detroit's blight tickets took 55 seconds (V42).
- Socrata documents HTTP 202 as "retry your request" and HTTP 429 as throttling (V4, V5). It does not document a `Retry-After` header.
- ArcGIS reports errors with HTTP 200 and an `error` object (V40). Its documentation does not describe throttling. Community posts report a 429 and an error with code 400 and `messageCode` `GWM_0026`, "Too many requests".
- RFC 9110 gives `Retry-After` as whole seconds or as an HTTP date in three formats, all of which a recipient must accept (V46).

## Decision

Two policies:

| Policy | Used by | Attempts | Backoff base | Backoff cap | Longest `Retry-After` | Timeout per attempt |
|---|---|---|---|---|---|---|
| Interactive | The live driver | 2 | 1 s | 1 s | 5 s | 15 s |
| Batch | `pnpm snapshot:save`, `pnpm fixtures:record` and `pnpm test:live` | 6 | 2 s | 60 s | 120 s | 120 s |

- A network error, a timeout, HTTP 202, 429, 500, 502, 503 and 504, and an ArcGIS error object with code 429, 500, 502, 503 or 504 are retried. Every other failure stops at once with a problem code.
- Between attempts, a `Retry-After` header within the policy's limit is waited for exactly, in seconds or until an HTTP date. One above the limit stops at once with `throttled`. Without the header, the wait is a random share of `min(cap, base × 2^(n−1))`.
- Only documented signals count as throttling: HTTP 429, and an ArcGIS error object whose code is 429 (decision 6). Undocumented codes, `GWM_0026` among them, follow the portal's ordinary error rules.
- Errors name the portal, the endpoint without its query string, the HTTP status and the portal's code. They never hold a response body, a row value, the search text, the query string or the app token.
- Property PA5 checks that attempts and waits never pass the policy's limits.

## Options considered

- **One policy for everything.** Rejected. A short timeout would fail Detroit's slow pages in batch runs, and a long one would keep a renter waiting.
- **Count `GWM_0026` as throttling (decision 6).** Rejected. It is not documented, so the kit does not rely on it.
- **Honour any `Retry-After`, however long.** Rejected. A user must not wait minutes, and a batch run must end.
- **No retries.** Rejected. A single 503 or 202 would send every user to the snapshot.

## Consequences

- With the interactive policy a user waits at most 35 seconds before the snapshot is shown: two attempts of 15 seconds and one wait of at most 5 seconds.
- Detroit's blight reads by parcel take longer than the interactive timeout, so the live driver serves Detroit's snapshot (decision record 005, decision 21).
- The batch policy's 120-second limit for `Retry-After` does not rest on the community reports.
- The live smoke test uses the batch policy, because it checks the portals' answers, not the live driver's waiting time.

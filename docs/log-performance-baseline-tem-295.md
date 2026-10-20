# TEM-295 — Log performance baseline

Captured on 2026-10-20 at 04:10:04 UTC. Reproduce from `mobile/` with the existing project dependencies available:

```sh
node scripts/benchmark-log-baseline.cjs
```

The script generates a deterministic 5,000-session fixture; it reads no user data and adds no dependencies. The fixed local reference time is 2026-10-18 12:00. Sessions are spread across 365 days, with 4,500 reps, 250 urges, and 250 resets.

## Method

Each operation received 50 warm-up calls, then 50 samples of 10 calls each, timed with `performance.now()`. The reported value for each sample is the mean of its 10 calls; p50 and p95 use nearest-rank over those 50 means. Garbage collection was not forced.

The measurements call the production Log helpers. The sort row is `getLoggableSessions` (hide short live runs plus newest-first sort); the filter row is `filterLogSessions(sessions, 'reps')` (and therefore includes that hide-and-sort preparation); the group row is `groupLogSessionsByDay(sessions, 'all', referenceNow)` (and includes filtering/sorting before grouping). Rows are end-to-end helper timings and are not additive.

## Environment and results

- Node v24.14.0; V8 13.6.233.17-node.41
- Windows_NT 10.0.26200 (win32/x64), AMD Ryzen 5 7500F, 12 logical CPUs
- Time zone: Asia/Manila
- Fixture outputs: 4,857 loggable sessions; 4,357 matching reps; 94 sessions in the seven-day window

| Log operation | p50 | p95 |
|---|---:|---:|
| Sort/preparation — `getLoggableSessions` | 0.587 ms | 0.669 ms |
| Reps filter — `filterLogSessions(..., 'reps')` | 0.646 ms | 0.706 ms |
| Seven-day grouping — `groupLogSessionsByDay(..., 'all', referenceNow)` | 4.667 ms | 5.177 ms |

## Conclusion

The isolated seven-day grouping p95 was 5.177 ms on this desktop. This result does not justify changing Log data flow or opening an optimization issue. It is not a mobile-device or rendered-screen measurement, so it should not be treated as proof of mobile frame performance.

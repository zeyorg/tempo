# Tempo repair program

## Purpose and status

This is the operating playbook for repairing the confirmed Tempo audit ledger without turning a large bug pass into one unsafe mega-change. It is a coordination document, not a substitute for the evidence ledger.

Authoritative audit evidence and the detailed repair board are now stored in this repository's main checkout:

- [Persistent bughunt ledger](./persistent-bughunt-2026-09-02.md)
- [Controlled repair board](../../tasks/todo-bughunt-2026-09-02.md)

The ledger currently contains confirmed items `F001` through `F147`. `S002` remains a suspicion, not implementation work. `D001` and `D002` are toolchain/dependency follow-ups, not product bugs.

Before any coding starts, re-check each packet's source evidence against the then-current `main`. The audit baseline is historical evidence, not permission to apply an obsolete fix.

## How to use goals

Yes: a Codex goal can be short and use this file as its playbook. Create **one goal per wave**, not one goal for all 147 findings and not one goal per individual finding.

A wave goal owns a sequence of small internal repair packets. Each packet is one focused branch and PR (or local ready-to-review branch until publishing is authorized). The lead completes and verifies one packet before starting the next packet that shares its risk area.

Do not create every wave at once. Finish and review a wave, update the board, then start the next one. This keeps a regression localized to a small set of changes.

### Required packet lifecycle

For every packet:

1. Start from current, clean `main` in a dedicated worktree. The root checkout currently has a pre-existing untracked `.impeccable/` directory; preserve it and do not use that checkout for repair work.
2. Reproduce or verify the ledger finding and confirm it still applies.
3. Reserve the finding IDs, exact production files, and exact test files before code is written.
4. Add a focused regression test or reliable repro where the platform permits it; implement only the packet's acceptance criteria.
5. Run the focused test, lint, full test suite, and the appropriate Expo web/native verification. A UI change needs a 375 x 812 Playwright proof; native-only behavior needs device/dev-build proof before closure.
6. Have a read-only reviewer check the acceptance criteria and a second read-only reviewer check regressions/risk.
7. Record evidence and the result in the repair board. Rebase the next packet on the accepted predecessor.

No packet may silently absorb unrelated cleanup, ledger candidates, design changes, or later-wave scope.

## Agent and model policy

Use a hierarchy, not a swarm of agents all editing shared code. The recommended **budget configuration** is `gpt-5.6-sol` at **medium reasoning** for the wave lead and the implementation work. It is appropriate because the plan has already reduced each action to a small, serialized packet with explicit evidence and verification gates.

| Role | Budget configuration | Responsibility |
| --- | --- | --- |
| Wave lead and current implementer | `gpt-5.6-sol`, medium reasoning | One agent performs the current reserved packet end-to-end, including its self-review checklist. |
| Critical-boundary reviewer | Fresh `gpt-5.6-sol`, medium reasoning, read-only | Checks the diff and evidence after W1-A0, W1-A5, and W1-B3 only. |

Use a higher-reasoning model only for a real impasse: conflicting storage migration evidence, a dangerous sync race that cannot be reproduced, an unexpected native failure, or a decision that changes the product contract. Do not spend high/xhigh reasoning merely to run the normal checklist.

### Subagent limits

For Wave 1, **do not deploy implementation subagents**. The lead is the sole code writer and processes W1-A0 through W1-B3 serially. This is both cheaper and safer because the packets share persistence, sync, authentication, and `AppRoot.tsx` risk.

Use one fresh read-only Sol-medium reviewer only at these boundaries:

- after W1-A0, before more persistence/sync changes;
- after W1-A5, before authentication work begins; and
- after W1-B3, before declaring Wave 1 complete.

The reviewer must not edit code. It checks the reservation, ledger acceptance criteria, diff, focused test, lint, full test result, and verification proof. If it finds a problem, the lead fixes it in the same packet before continuing.

Never run two code-writing agents concurrently on `AppRoot.tsx`, storage, sync mappers/types, active timer lifecycle/scoring, notification scheduling, `app.json`, or a shared test file. Multiple read-only investigation agents are safe, but should be avoided unless they answer a concrete blocked question.

## Reservation and integration gates

The lead must publish a reservation before each packet:

`Packet / ledger IDs / production files / test files / shared lock key / must-not-touch`

The following lock keys serialize all work that touches them:

| Lock key | Shared risk surface |
| --- | --- |
| A | persistence, migration, Supabase sync, sync types/mappers, `AppRoot.tsx` loading/saving |
| B | authentication, startup, deep links, error boundary, `AppRoot.tsx` |
| C | active rep, `TimerScreen`, return scoring, live activity, `AppRoot.tsx` |
| D | notifications and scheduled reps |
| E | categories, planning, onboarding |
| F | challenges, progression, analytics |
| G | history, exports, dates, charts |
| H | UI, accessibility, motion |
| I | sound, haptics, native configuration, `app.json` |
| J | paywall and pricing presentation |
| O | crash reporting / Sentry |
| P | multi-device active-rep transfer |

Only one code PR may touch any shared lock surface at a time. A PR that changes more than one lock key needs an explicit lead decision and must run serially.

## Wave sequence

The order below is intentionally dependency-first. Packets listed on one line are a single PR packet, not an instruction to make a giant PR.

### Wave 1 — foundation: persistence, sync, and authentication

**Run serially. No sidecar code-writing work for W1-A0.**

| Packet | Ledger findings | Lock |
| --- | --- | --- |
| W1-A0 | F034 | A |
| W1-A1 | F009, F036, F050 | A |
| W1-A2 | F010, F057, F078, F079 | A |
| W1-A3 | F024, F056 | A |
| W1-A4 | F028, F029, F083, F142 | A |
| W1-A5 | F020, F035, F047, F058, F143 | A |
| W1-B1 | F025, F132 | B |
| W1-B2 | F033, F133 | B |
| W1-B3 | F094, F095, F096, F097 | B |

Wave 1 is ready to begin once its lead creates a clean worktree from current `main`, revalidates the first packet, and reserves W1-A0. A Linear reauthentication failure does not block this local code-and-test work, but it does block creating or linking new Linear issues.

### Wave 2 — active reps and scoring

Run serially because the timer lifecycle and the visible score need one coherent contract.

**Budget execution rule:** use one `gpt-5.6-sol` agent at medium reasoning as the sole code writer. Do not run implementation subagents or parallel timer packets. Use a fresh read-only Sol-medium review after W2-C0, W2-C3, and W2-C7. Each reviewer checks the scoring contract, lifecycle/state persistence, regression tests, and the appropriate web/device evidence before the lead continues.

| Packet | Ledger findings | Lock |
| --- | --- | --- |
| W2-C0 | F003, F147 | C |
| W2-C1 | F032, F045, F046, F066 | C |
| W2-C2 | F038, F039, F040, F041, F042, F043, F044, F136 | C |
| W2-C3 | F030, F031, F053 | C |
| W2-C4 | F085, F086 | C |
| W2-C5 | F087, F089 | C |
| W2-C6 | F001, F037, F080, F144 — revalidate then repair if reproduced | C / I |
| W2-C7 | F002, F067 — revalidate then repair if reproduced | C / I |

Wave 2 may begin only from a fresh worktree based on the current merged `origin/main`. Revalidate W2-C0 before code: `F003` and `F147` share the rule that one meaningful return is sufficient, so live timer feedback and final scoring must agree.

### Wave 3 — scheduled reps and notifications

| Packet | Ledger findings | Lock |
| --- | --- | --- |
| W3-D1 | F004, F027, F051, F054, F055 | D |
| W3-D2 | F016, F052, F061, F062 | D |
| W3-D3 | F012, F013, F014, F071 | D |
| W3-D4 | F011, F063, F145 | D |
| W3-D5 | F005, F006, F111 | D |

### Wave 4 — categories/planning and progression

After Waves 1–3, these two lanes may run in parallel in separate worktrees, with one writer per lane and normal reservations.

**Lane E — categories, planning, onboarding**

| Packet | Ledger findings |
| --- | --- |
| W4-E1 | F017, F059, F064, F093 |
| W4-E2 | F081, F092, F102, F106 |
| W4-E3 | F125, F140, F141 |
| W4-E4 | F139 (deletion-only cleanup) |

**Lane F — progression and analytics**

| Packet | Ledger findings |
| --- | --- |
| W4-F1 | F018, F019, F023, F109, F110 |
| W4-F2 | F021, F098, F129, F130 |
| W4-F3 | F022, F065, F107, F137 |
| W4-F4 | F099, F103, F104 |

### Wave 5 — history/data and UI/accessibility

These can likewise run as two reserved lanes after Wave 4's dependencies are integrated.

**Lane G — history and data**: W5-G1 F007/F008/F126/F127/F128/F135; W5-G2 F112/F113/F116; W5-G3 F114/F115; W5-G4 F026/F077 (revalidate native behavior first).

**Lane H — UI/accessibility**: W5-H1 F015 (revalidate then repair); W5-H2 F048/F049/F076; W5-H3 F060/F069/F070/F072/F073/F074; W5-H4 F068/F084/F117/F118; W5-H5 F075/F088/F105/F108.

### Wave 6 — native/audio and paywall copy

These lanes can run in parallel only if `app.json` and shared UI files are reserved to one agent at a time.

- **Lane I:** W6-I1 F082/F091/F138; W6-I2 F090/F122/F123/F124; W6-I3 F119/F120/F121.
- **Lane J:** W6-J1 F100/F101.

### Separate initiatives — do not fold into the normal bug pass

| Initiative | Why separate | Conditions |
| --- | --- | --- |
| F131 — Sentry crash reporting | New production observability capability, privacy choices, native config, and external account setup | First restore Linear authentication. Use `@sentry/react-native`; collect crashes/nonfatal technical context only, with no session replay or user text. |
| F146 — active-rep transfer across devices | New cross-device state protocol, conflict UX, and two-device testing | Online transfer should be offered; fully offline overlap is allowed. On reconnect, retain both records and ask which should count. Run alone under lock P. |
| Editable escape-route library | Product feature beyond F102's narrow repair | F102 only adds typed onboarding “Other” and lets users delete presets. Build the library later: 5 active routes free, 20 paid. Do not enforce paid expansion until a trusted purchase entitlement provider exists; the current onboarding paywall choice is not an entitlement source. |
| F134 — Android notification channels | Deferred platform-specific work | Start only when Android becomes a current priority. |

## Short goal prompt for Wave 1

Use this as the whole goal prompt:

```text
Execute Wave 1 only from C:\Users\ZEY\Desktop\tempo\docs\tempo-repair-program\plan.md. Use gpt-5.6-sol at medium reasoning. You are the sole code-writing Wave 1 lead; do not deploy implementation subagents. Read the authoritative audit ledger and repair board named there. Preserve the root checkout's pre-existing .impeccable/ directory and start every child packet from clean, up-to-date main in its own worktree. Process W1-A0 through W1-B3 in order, one PR packet at a time. Before each packet reserve exact production and test files; do not allow overlap. Use a fresh, read-only Sol-medium review only after W1-A0, W1-A5, and W1-B3. Do not begin Wave 2, F131, F146, the custom-route initiative, Android work, unrelated refactors, or external publishing/merging without my explicit authorization. Report evidence, local branches/PR-ready changes, blockers, and board updates.
```

## Completion standard

A wave is complete only when every packet is either verified and recorded as done, deliberately rejected as no longer reproducible with evidence, or explicitly escalated for a user decision/external blocker. A passing build alone is not sufficient.

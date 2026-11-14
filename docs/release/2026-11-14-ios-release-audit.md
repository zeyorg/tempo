# Tempo iOS release audit tracker

**Created:** 2026-11-14
**Baseline:** `main` at `75b4f3f`; app code unchanged since `d1491b1`
**Candidate build:** none current. App Store version 1.0 has build 34 from 2026-10-21 attached.
**Scope:** current source, git state, attached build provenance, release gates.
**Boundary:** review only. No deploy, build, submit, purchase, credential, or provider setting change was made.

This is the working audit tracker. `docs/release/ios-release-gate-map.md` remains the TEM-333 gate map. This document records the 2026-11-14 audit findings and the actions that close them.

## How to use this document

- `[ ]` means open. `[x]` means verified or explicitly accepted. `[-]` means not applicable.
- Every item has an ID. Say "tick P1-04" or "close REL-01" and I will update it after checking the evidence.
- Do not tick a blocker because code changed. Tick it after the named verification passes.
- Add the date and commit or build number when you close an item.
- Keep waived items visible. A waiver is a decision, not a fix.

## Status summary

| Level | Open | Closed | Notes |
|---|---:|---:|---|
| P0 release blockers | 4 | 3 | REL-01 and its three build checks remain |
| P1 high | 5 | 9 | nine fixed, five open |
| P2 backlog | 11 | 1 | P2-06 fixed |
| Owner gates | 7 | 1 | O-07 decided |
| Waived or accepted | 0 | 4 | recorded decisions |

Counts are as of 2026-11-14 after the first fix pass. The P0 count includes `REL-01a`, `REL-01b`, and `REL-01c` under `REL-01`.

## Next up

1. Close `REL-01a`, `REL-01b`, and `REL-01c` by building, inspecting, and attaching the candidate. Code checks are green; this is the next external action.
2. Close `DB-01` by running the pgTAP suites against a disposable database.
3. Work the remaining P1 items: `AUTH-02`, `A11Y-01`, `DATA-01`, `SEC-01`.

## Candidate snapshot

| Item | State |
|---|---|
| App Store version | 1.0, `PREPARE_FOR_SUBMISSION`, manual release |
| Attached build | 34, uploaded 2026-11-12, `preReleaseVersion` 0.1.0 |
| EAS build 34 | production profile, created 2026-10-21 02:47Z, no git commit recorded |
| EAS submission | 2026-11-12 13:54Z to 14:13Z, submitted build 34 |
| Current `main` | `75b4f3f`, 2026-11-13 |
| App code baseline | `d1491b1`, 2026-11-13, unchanged by `75b4f3f` |
| Commits after build 34 | 45 app commits, including 5 native or config files |
| Current production builds | newest is 38, all created 2026-10-21 |
| Only Nov 12 build | development profile 38, not submittable |
| Production OTA | one update, about 4 months old |
| Tests at baseline | 2648 pass, 0 fail; lint, test typecheck, audit, dependency check clean |

## P0 release blockers

- [ ] **REL-01 Build a fresh production candidate from current source and attach it to version 1.0**
  - Why: the attached build 34 is from 2026-10-21 and predates the Nov 8 to Nov 13 fixes. EAS records no git commit for it.
  - Evidence: ASC build 34 `preReleaseVersion` 0.1.0; EAS build 34 created 2026-10-21; submission uploaded build 34 on 2026-11-12.
  - [ ] REL-01a: production EAS build from `main` finishes and records its commit and build number.
  - [ ] REL-01b: archive inspection confirms the privacy manifest, Live Activity extension, Xcode 26 or later, iOS 26 SDK, and export answer.
  - [ ] REL-01c: build is attached to version 1.0 and the attachment reads back correctly.

- [x] **REL-02 Align the marketing version with App Store Connect**
  - Why: `app.json` declares `0.1.0`; App Store Connect holds version `1.0`; build 34 is `0.1.0`.
  - Evidence: `mobile/app.json:5`, ASC version record 1.0.
  - Done when: `app.json` is `1.0` or the ASC version is changed to `0.1.0`, and the next build matches the version record.

- [x] **TIM-01 Use the native tap time for warm Live Activity pause, urge, and resume**
  - Why: `TimerScreen.tsx:786` consumes `{ action, atMs }` but passes only `.action`. `startPause` at `TimerScreen.tsx:1034` stamps `Date.now()`, and the wall-clock effect at `TimerScreen.tsx:349` banks the interval up to the foreground moment.
  - Repro: start a 25 minute rep, lock at 5:00, tap Pause at 6:00, unlock at 26:00. The rep saves about 26:00 instead of 6:00. Resume undercounts the minutes after the tap.
  - Done when: a regression test proves pause and resume use `atMs`, and the saved duration and pause start match the tap time.

- [x] **TIM-02 Clear the stale pause start after a cold Resume**
  - Why: `activeRepPersistence.ts:418` returns the old `pauseStart` when a native Resume changes the state to running. `TimerScreen.tsx:187` seeds it, and `finish()` at `TimerScreen.tsx:944` appends a valid pause.
  - Repro: pause, force-quit, tap Resume on the lock screen, relaunch, finish. A Clean rep becomes a rep with a valid pause and stops counting as clean at `trainingMetrics.ts:51`.
  - Done when: `resolveResumedTimerState` returns `null` for `pauseStart` when the resumed state is running, the test at `activeRepPersistence.test.ts:342` is corrected, and a regression test covers finish after cold resume.

## P1 high priority

- [x] **PUR-01 Do not show "billed today" when trial eligibility is unknown**
  - `revenueCat.ts:247` catches an eligibility failure and marks every plan ineligible. `paywall.ts:143` then says "Billed today at $X." StoreKit can still start the trial.
  - Done when: the paywall shows an unknown-eligibility state or blocks purchase until eligibility is known, with a test at `revenueCatBilling.test.ts:401`.

- [x] **PUR-02 Cancel a trial reminder when a refresh reports the trial is cancelled**
  - `AppRoot.tsx:550` syncs only renewing trials. The `willRenew === false` branch at `trialReminder.ts:144` is reached only from the RevenueCat listener at `AppRoot.tsx:2362`.
  - Done when: a refresh with a cancelled trial cancels the reminder, or a device test proves the listener always fires.

- [x] **AUTH-01 Make Apple account deletion work on Android and web**
  - `AppRoot.tsx:2993` calls the iOS-only reauth; `auth.ts:492` fails off iOS. Apple accounts exist on those platforms through the OAuth fallback.
  - Done when: off iOS, deletion either skips the Apple code and lets the server delete, or shows a supported path.

- [x] **STO-01 Preserve a readable legacy active rep before clearing it**
  - `AppRoot.tsx:1745` clears a `legacy-unknown` snapshot. `activeRep.ts:170` returns early for a null target, and `writeActiveRep(null)` at `activeRep.ts:234` removes the key without archiving readable bytes.
  - Done when: the clear path writes a verified archive copy first, with a test for a signed-out upgrade.

- [x] **STO-02 Complete active-rep cleanup after a sign-out crash**
  - `AppRoot.tsx:2875` writes the reset marker before `AppRoot.tsx:2887` clears the rep. A kill between the steps leaves the rep resumable under a null cache, or removes it without a copy.
  - Done when: launch recovery for a pending sign-out clears or archives the rep before any resume, with a crash-window test.

- [x] **DEL-01 Do not claim "Nothing was deleted" after a partial PostHog deletion**
  - `delete-account/handler.ts:218` can delete earlier batches and then return `not_deleted`; `auth.ts:261` says "Nothing was deleted."
  - Done when: the message distinguishes "account kept, some analytics data removed" from "no data removed."

- [ ] **AUTH-02 Use universal links or an HTTPS callback for auth links**
  - `auth.ts:51` uses `tempo://reset-password` and `tempo://auth/callback`; `app.json` has no associated domains. Another app can register the scheme and receive the token hash.
  - Done when: the auth links use an app-controlled HTTPS domain with an AASA file, or the risk is explicitly accepted.

- [x] **FB-01 Keep Featurebase in v1**
  - `featurebase.ts:8` enables a public, unmoderated board. The iOS path opens it in SFSafariViewController at `FeaturebaseBoardScreen.tsx:70`. App Store Connect declares `userGeneratedContent: false` and 12+ with a 13+ override.
  - Owner decision 2026-11-14: keep the board in v1. The owner reviewed the UGC and age-rating risk and accepted it. Revisit only if App Review raises it.

- [x] **PERM-01 Remove unused permission strings**
  - `app.json:28` and `app.json:29` add motion and photo strings. `app.json:63` passes a microphone string to `expo-audio`, which writes `NSMicrophoneUsageDescription`.
  - Done when: the motion and photo keys are removed and `microphonePermission` is `false`.

- [x] **CI-01 Add a test gate before OTA publishing**
  - `.github/workflows/eas-update-main.yml:34` runs `npm ci` and `eas update` for development and preview with no tests.
  - Done when: lint, test, test typecheck, and applicable E2E run before `eas update`.

- [ ] **DB-01 Run the pgTAP RLS and entitlement suites on current migrations**
  - `supabase/README.md:153` says the suites are manual. Migrations changed on 2026-11-09.
  - Done when: the suites pass against a disposable database and the result is recorded here.

- [ ] **A11Y-01 Fix contrast for sage and muted text**
  - `sage` is 3.76:1 on `paper`; `#867f78` is 3.54:1. Both are used at 10 to 12 px in Dashboard, Analytics, Log, and the tab bar.
  - Done when: the colors reach 4.5:1 at those sizes or the text is enlarged and rechecked.

- [ ] **DATA-01 Align the two Clean definitions**
  - `trainingMetrics.ts:150` allows Clean with no urge and no escape route. `isCleanRep` at `trainingMetrics.ts:51` also requires zero valid pauses.
  - Done when: Rate, personal bests, and achievements use one rule, or the difference is documented in the UI.

- [ ] **SEC-01 Confirm the Live Activity scheduler secret was rotated**
  - The 2026-11-09 migration header says the old secret was exposed in `cron.job` and must be rotated after applying.
  - Done when: the secret is rotated through the approved operator process and the job still succeeds. Do not rotate during this audit.

## P2 backlog

- [ ] **P2-01** Single native action slot at `LiveActivity.swift:63` collapses pause then resume while the app is dead.
- [ ] **P2-02** Add a `stoppedHandler` or restart path to `HapticEngine.swift:9` so haptics recover after an audio interruption.
- [ ] **P2-03** Review the `DeviceLockState.swift:33` passcode heuristic against face-down locking.
- [ ] **P2-04** Change `runtimeVersion` from `appVersion` to `fingerprint`, or bump it on native changes; configure OTA code signing.
- [ ] **P2-05** Remove `expo-dev-client` from production builds at `app.json:51`.
- [x] **P2-06** Removed the ignored `buildNumber: "17"` at `app.json:25`.
- [ ] **P2-07** Remove or wire `applyDailyReminderReconciliation` at `AppRoot.tsx:1990`; only tests call it.
- [ ] **P2-08** Document the hardcoded production APNs environment at `pushTokens.ts:26`.
- [ ] **P2-09** Confirm the iOS 16.2 to 16.x lock-screen button gap at `TempoWidgetExtension.swift:272`.
- [ ] **P2-10** Pin `react-native-purchases` instead of using a caret range.
- [ ] **P2-11** Create or verify the preview EAS environment so preview and beta builds receive the RevenueCat key.
- [ ] **P2-12** Add an archive inspection check for the Hermes and expo-file-system privacy manifests after the first new production build.

## Owner gates

- [ ] **O-01** Paid Apps Agreement signed and current.
- [ ] **O-02** DSA trader status and EU availability flags resolved.
- [ ] **O-03** Tax and banking complete.
- [ ] **O-04** App Privacy label updated with Purchase History where required.
- [ ] **O-05** Sandbox purchase, cancel, restore, and trial eligibility checked on the new build. Waived earlier; keep as a recorded risk until checked.
- [ ] **O-06** Device matrix checked on the new build. Waived earlier; keep as a recorded risk until checked.
- [x] **O-07** Featurebase stays in v1; the owner accepted the UGC and age-rating risk on 2026-11-14.
- [ ] **O-08** Record the final go/no-go after every applicable gate is closed or explicitly accepted.

## Waived or accepted

- [x] **W-01** A new iOS build and iOS device matrix for verification were waived by the owner on 2026-11-13. This does not make build 34 a valid submission artifact.
- [x] **W-02** The sandbox purchase check was accepted as a risk. Recheck on the new build if the waiver changes.
- [x] **W-03** Separate legal counsel was waived; the owner approved the legal approach on 2026-11-09.
- [x] **W-04** Google sign-in is no longer in current source. The older Google device check is not applicable.

## Work log

- 2026-11-14: first fix pass on branch `claude/release-audit-fixes-20261114` (uncommitted). Closed `REL-02`, `TIM-01`, `TIM-02`, `PUR-01`, `PUR-02`, `AUTH-01`, `STO-01`, `STO-02`, `DEL-01`, `PERM-01`, `CI-01`, and `P2-06`. Full unit suite: 2663 passed, 0 failed. `npm run lint` and `npm run typecheck:tests` exit 0. The production build and archive inspection are not run.
- 2026-11-14: owner decided to keep Featurebase in v1 and accept the UGC and age-rating risk (`FB-01`, `O-07`).

## Evidence log

| Date | Check | Result |
|---|---|---|
| 2026-11-14 | `npm run lint` | exit 0 |
| 2026-11-14 | `npm test` | 2663 passed, 0 failed |
| 2026-11-14 | `npm run typecheck:tests` | exit 0 |
| 2026-11-14 | `npm audit` | 0 vulnerabilities |
| 2026-11-14 | `npx expo install --check` | dependencies up to date |
| 2026-11-14 | Playwright E2E | 94 passed, 1 skipped, from TEM-332 on the same app code; not rerun |
| 2026-11-14 | ASC and EAS reads | read-only; build 34 attached, uploaded 2026-11-12 |
| not run | iOS build and archive | no current production build |
| not run | Device matrix and sandbox purchase | owner waived for verification |
| not run | Current pgTAP suites | manual, needs a disposable database |

## Decision log

- 2026-11-13: owner waived a new iOS build and iOS device matrix for candidate verification.
- 2026-11-08: paid launch confirmed; RevenueCat remains the entitlement source of truth; no server cutover.
- 2026-11-09: owner approved the legal approach without separate counsel.
- 2026-11-14: audit baseline recorded; no code or release settings changed.

## Change log

- 2026-11-14: initial audit tracker created.

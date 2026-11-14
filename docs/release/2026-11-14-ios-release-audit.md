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
| P0 release blockers | 0 | 7 | build 40 attached and verified |
| P1 high | 2 | 12 | twelve fixed, two open |
| P2 backlog | 5 | 11 | eleven fixed, five open |
| Owner gates | 7 | 1 | O-07 decided |
| Waived or accepted | 0 | 4 | recorded decisions |

Counts are as of 2026-11-14 after the first fix pass. The P0 count includes `REL-01a`, `REL-01b`, and `REL-01c` under `REL-01`.

## Next up

1. Build the final production candidate from the second-pass commit, inspect the archive, and attach it to version 1.0.
2. Close `AUTH-02` (universal links, needs hosting) and `SEC-01` (scheduler secret rotation) if they remain in scope for 1.0.
3. Decide whether `P2-05`, `P2-11`, `P2-14`, `P2-15`, and `P2-16` are accepted for 1.0 or deferred.

## Recommended 1.0 disposition for the remaining items

- `AUTH-02`: defer the universal-link migration to 1.1. It needs an AASA file on `focustempo.app` and a Supabase redirect change. For 1.0, the custom scheme remains and the risk is accepted by the owner or explicitly reopened.
- `SEC-01`: owner action. Confirm the Live Activity scheduler secret was rotated after the 2026-11-09 migration; do not ship a known exposed secret.
- `P2-05` and `P2-15`: accept for 1.0. The dev-client menu is not user-visible in a release build, and `NSAllowsLocalNetworking` is a narrow ATS exception. A conditional `app.config.js` is a build-risk refactor, not a release blocker.
- `P2-11`: internal preview only; not part of the App Store production build.
- `P2-14`: post-launch hardening. Fingerprint gating prevents cross-binary OTA; code signing needs the private key in EAS credentials.
- `P2-16`: post-launch. `profiles.client_edit_clocks` is written through PostgREST; bounding it needs a trigger or API change. The main sync RPCs are already bounded.

## Candidate snapshot

| Item | State |
|---|---|
| App Store version | 1.0, `WAITING_FOR_REVIEW`, manual release |
| Attached build | 42 (`dec79f4a-a488-409f-9e42-c33498b245ed`), EAS `a01ab25b-e6d4-4667-98af-86402e1de915`, commit `d0fde7a`, `VALID`, attached 2026-11-14 |
| Review submission | `d5b82c5b-c6bb-4af8-aec7-f48a26302212`, `WAITING_FOR_REVIEW`, submitted 2026-11-14T09:19:38Z |
| Subscriptions in submission | Annual, monthly, and weekly versions plus group version `6afb7bff-e448-43ee-8bac-1eb8157d9dfa`, all `WAITING_FOR_REVIEW` |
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

- [x] **REL-01 Build a fresh production candidate from current source and attach it to version 1.0**
  - Why: the attached build 34 is from 2026-10-21 and predates the Nov 8 to Nov 13 fixes. EAS records no git commit for it.
  - Evidence: ASC build 34 `preReleaseVersion` 0.1.0; EAS build 34 created 2026-10-21; submission uploaded build 34 on 2026-11-12.
  - [x] REL-01a: production EAS build 40 from `fa5dd90` finished. App 1.0, build 40, fingerprint runtime `87ea2518be138fe62ed7b0ee531573587c37fc41`.
  - [x] REL-01b: build 40 archive passed. App 1.0/40, widget 1.0/40, SDK 26.5.0, host minimum iOS 16.4, widget minimum 16.2, privacy manifests present in the app, Hermes, expo-file-system, RevenueCat, and related bundles, encryption false, and no usage-description keys at all.
  - [x] REL-01c: build 40 is uploaded and attached to version 1.0. Read-back: version 1.0, `PREPARE_FOR_SUBMISSION`, manual release, build 40 (`5ad0081a-928e-43c5-8364-eb4fd85787db`), `VALID`, uploaded 2026-11-13T22:37:11-08:00.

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
  - Closed: motion and photo keys removed, `microphonePermission` is `false`, and `expo-secure-store` now sets `faceIDPermission` to `false` because the app never calls SecureStore with biometric authentication.

- [x] **CI-01 Add a test gate before OTA publishing**
  - `.github/workflows/eas-update-main.yml:34` runs `npm ci` and `eas update` for development and preview with no tests.
  - Done when: lint, test, test typecheck, and applicable E2E run before `eas update`.

- [x] **DB-01 Run the pgTAP RLS and entitlement suites on current migrations**
  - `supabase/README.md:153` says the suites are manual. Migrations changed on 2026-11-09.
  - Done when: the suites pass against a disposable database and the result is recorded here.

- [x] **A11Y-01 Fix contrast for sage and muted text**
  - `sage` is 3.76:1 on `paper`; `#867f78` is 3.54:1. Both are used at 10 to 12 px in Dashboard, Analytics, Log, and the tab bar.
  - Done when: the colors reach 4.5:1 at those sizes or the text is enlarged and rechecked.
  - Closed: `sage-deep` is 5.90:1, `ink-soft-strong` is 4.92:1, `clay-deep` is 5.93:1, and `rust-deep` is 6.88:1 on paper; clay and rust text also clear 4.5:1 on their tinted pills. All small text uses these variants across Dashboard, Analytics, Log, Onboarding, Recovery, Rate, Plan, Timer, Settings, calendar, timeline, paywall, Focus Tank, level, achievement, and celebration surfaces. Fills, borders, icons, placeholders, and large display text keep `sage`, `clay`, `rust`, and `#867f78`.
  - Remaining native follow-up: the iOS tab bar is 84 pt with Dynamic Type. Its label scaling and hit areas are Swift-side, so they were not changed here.

- [x] **DATA-01 Align the two Clean definitions**
  - `trainingMetrics.ts:150` allows Clean with no urge and no escape route. `isCleanRep` at `trainingMetrics.ts:51` also requires zero valid pauses.
  - Done when: Rate, personal bests, and achievements use one rule, or the difference is documented in the UI.

- [ ] **SEC-01 Confirm the Live Activity scheduler secret was rotated**
  - The 2026-11-09 migration header says the old secret was exposed in `cron.job` and must be rotated after applying.
  - Done when: the secret is rotated through the approved operator process and the job still succeeds. Do not rotate during this audit.

## P2 backlog

- [x] **P2-01** `LiveActivity.swift` now stores an ordered, bounded queue of pending taps with activity IDs and timestamps. Pause then Resume is preserved. The JS call sites still consume one action per foreground, so a queued Resume after a cold relaunch applies on the next foreground rather than immediately.
- [x] **P2-02** `HapticEngine.swift` now has a `stoppedHandler` with a bounded restart (3 attempts, 0.25 s delay) and a fresh budget per `play()`. Device verification remains.
- [x] **P2-03** `DeviceLockState.swift` seeds the locked flag on launch and rechecks protected-data availability on background. The passcode-less limit is documented; no public API closes it.
- [x] **P2-04** `runtimeVersion` now uses `fingerprint`, so an OTA update cannot reach a binary with different native code. OTA code signing is still unconfigured and moves to `P2-14`.
- [ ] **P2-05** Remove `expo-dev-client` from production builds at `app.json:51`.
- [x] **P2-06** Removed the ignored `buildNumber: "17"` at `app.json:25`.
- [x] **P2-07** Removed the dead `applyDailyReminderReconciliation` callback and its dead tests. The full `applyReminderReconciliation` path remains.
- [x] **P2-08** The production APNs environment at `pushTokens.ts:26` is correct for App Store and Ad Hoc builds. Only a local Xcode-signed sandbox run differs, and the comment says so.
- [x] **P2-09** Confirmed intentional. Interactive lock-screen buttons require iOS 17 `Button(intent:)`; 16.2 to 16.x shows no dead controls, and the gate is commented.
- [x] **P2-10** Pinned `react-native-purchases` to `10.15.0`; the package and lockfile root no longer use a caret range.
- [ ] **P2-11** Create or verify the preview EAS environment so preview and beta builds receive the RevenueCat key.
- [x] **P2-12** Build 39 contains the app, Hermes, and expo-file-system privacy manifests, plus the RevenueCat bundles. Recheck on the final build.
- [x] **P2-13** The migration history now replays from an empty database. The platform `rls_auto_enable()` revoke is guarded, `drop table if exists` covers the removed beta-grant migration, and a new migration bounds session, planned-rep, category, and tombstone client clocks to `now() + 5 minutes`. All 34 migrations applied from empty; pgTAP 108/108 passed.
- [ ] **P2-14** Configure OTA update code signing. The public certificate is tracked at `mobile/certs/tempo-updates.pem`, but the private key is not in the repo and `updates` has no `codeSigningCertificate` or `codeSigningMetadata`. Fingerprint gating now prevents cross-binary updates; signing is still unconfigured.
- [ ] **P2-15** Scope `NSAllowsLocalNetworking` to development builds. It is needed for LAN development but ships in the production Info.plist. A conditional `app.config.js` is the smallest safe fix, but it adds build-config risk, so it was not changed in this pass.
- [ ] **P2-16** Bound `profiles.client_edit_clocks` as well. It is written directly through PostgREST, not through an RPC, so the new clock ceiling does not cover it. A table check cannot call `now()`, so this needs a separate trigger or API change.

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

- 2026-11-14: first fix pass on branch `claude/release-audit-fixes-20261114`, committed as `c767c0a`. Closed `REL-02`, `TIM-01`, `TIM-02`, `PUR-01`, `PUR-02`, `AUTH-01`, `STO-01`, `STO-02`, `DEL-01`, `PERM-01`, `CI-01`, and `P2-06`. Full unit suite: 2663 passed, 0 failed. `npm run lint` and `npm run typecheck:tests` exit 0. Production build 39 started from `c767c0a`; archive inspection is pending.
- 2026-11-14: owner decided to keep Featurebase in v1 and accept the UGC and age-rating risk (`FB-01`, `O-07`).
- 2026-11-14: local pgTAP suites passed 108/108 against a disposable migrated database: entitlements 33, snapshot order 29, planned reps 46. A fresh empty-database replay needs the two shims noted in `P2-13`.
- 2026-11-14: production build 39 from `c767c0a` finished. App 1.0/39, widget 1.0/39, SDK 26.5.0, minimum iOS 16.4 host and 16.2 widget, privacy manifests present in the app, Hermes, and expo-file-system bundles, no microphone/motion/photo keys. Archive inspection passed for `c767c0a`; a final build is pending after the second code pass.
- 2026-11-14: UI backlog pass on `claude/release-audit-fixes-20261114`: onboarding paywall choice, trial-confirmation duplicate fine print, upgrade-plan status reset, `A11Y-01` small-text contrast including clay and rust, and 44 pt Settings back and time-adjuster targets. Focused tests pass; `npm run lint` exit 0.
- 2026-11-14: migration replay and clock bounds: 34 migrations apply from empty, pgTAP 108/108, and a +1 day client clock is clamped for sessions, planned reps, categories, and tombstones. `profiles.client_edit_clocks` remains unbounded and is tracked as `P2-16`.
- 2026-11-14: second code pass complete and committed as `fa5dd90`. Full unit suite 2674 passed, 0 failed; lint and test typecheck exit 0. Production build 40 finished from `fa5dd90` and passed archive inspection: app 1.0/40, widget 1.0/40, SDK 26.5.0, privacy manifests present, no usage-description keys.
- 2026-11-14: build 40 uploaded to App Store Connect through EAS Submit, processed to `VALID`, and attached to version 1.0. Read-back confirms version 1.0 is `PREPARE_FOR_SUBMISSION`, manual release, with build 40 attached. The release candidate is ready; App Review submission is not made.
- 2026-11-14: Featurebase board entry disclosure updated and committed as `6151d92`; the public-board, no-account, and unmoderated disclosure now sits before the Continue button while the longer terms remain expandable. Full suite 2674 passed, lint and test typecheck exit 0. Build 41 started to replace build 40.
- 2026-11-14: build 41 (`88cc1ae8-fb50-499c-988f-ca0b21fdfad5`) uploaded, processed to `VALID`, and attached to version 1.0; read-back confirms build 41, `VALID`, manual release. The first review submission attempt was rejected: App Store Connect requires an `IPAD_13_PROFILE` screenshot set because the binary declared iPad support. The app has no tablet layout, so the owner chose iPhone-only. `supportsTablet` set to `false` in `d0fde7a`; lint and 2674 tests pass. Build 42 is the new candidate.
- 2026-11-14: subscription review items must use `subscriptionVersion` relationships, not `subscription`. Versions: annual `142d7e64-c26a-4a03-bbd1-cd8c65b63012`, monthly `9a37fdd2-2979-4906-9d85-e0a1dc0482c9`, weekly `0089789d-d848-4691-8c69-10cf3d21b022`, all `PREPARE_FOR_SUBMISSION`.
- 2026-11-14: build 42 (EAS `a01ab25b-e6d4-4667-98af-86402e1de915`) uploaded, processed to `VALID` (`dec79f4a-a488-409f-9e42-c33498b245ed`), and attached to version 1.0. The `IPAD_13_PROFILE` requirement cleared, confirming the binary is now iPhone-only.
- 2026-11-14: submitted for App Review as submission `d5b82c5b-c6bb-4af8-aec7-f48a26302212` at 09:19:38Z. State `WAITING_FOR_REVIEW`. Items: app version 1.0 with build 42, subscription group version `6afb7bff-e448-43ee-8bac-1eb8157d9dfa`, and the annual, monthly, and weekly subscription versions. All are `WAITING_FOR_REVIEW`. Release is manual, so approval lands in `PENDING_DEVELOPER_RELEASE`.

## Evidence log

| Date | Check | Result |
|---|---|---|
| 2026-11-14 | `npm run lint` | exit 0 |
| 2026-11-14 | `npm test` | 2674 passed, 0 failed |
| 2026-11-14 | `npm run typecheck:tests` | exit 0 |
| 2026-11-14 | `npm audit` | 0 vulnerabilities |
| 2026-11-14 | `npx expo install --check` | dependencies up to date |
| 2026-11-14 | Playwright E2E | 94 passed, 1 skipped, from TEM-332 on the same app code; not rerun |
| 2026-11-14 | ASC and EAS reads | read-only; build 34 attached, uploaded 2026-11-12 |
| 2026-11-14 | Build 40 archive | app 1.0/40, widget 1.0/40, SDK 26.5.0, privacy manifests present, no usage-description keys |
| 2026-11-14 | Build 40 upload and attachment | `VALID`; attached to version 1.0; read-back confirmed build 40 |
| not run | Device matrix and sandbox purchase | owner waived for verification |
| 2026-11-14 | Local pgTAP suites | 108 passed, 0 failed: entitlements 33, snapshot order 29, planned reps 46 |

## Decision log

- 2026-11-13: owner waived a new iOS build and iOS device matrix for candidate verification.
- 2026-11-08: paid launch confirmed; RevenueCat remains the entitlement source of truth; no server cutover.
- 2026-11-09: owner approved the legal approach without separate counsel.
- 2026-11-14: audit baseline recorded; no code or release settings changed.

## Change log

- 2026-11-14: initial audit tracker created.

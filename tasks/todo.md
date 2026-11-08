# TEM-335 local-data continuation

## Current verification queue (2026-11-06)

- [x] Re-run all rate-tag modes: tag, serial and safety pass; the forced boundary case remains red and its ordinary reachability is not established.
- [x] Verify the sign-out pending-write gate and retry with the real in-memory persistence barrier; the full suite reports 2113 passed, 0 failed, exit 0. This is not native or cross-runtime evidence.
- [ ] Assess the current rep-save and preserved-copy changes with independent read-only reviews; act on any concrete, reproducible findings before claiming completion.
- [ ] Resolve or accurately document the remaining boundary and recovery limits without weakening the forced-boundary assertions or enabling deletion.

## Current continuation

Dialog implementation sequence from independent review: first prove notification/operation ordering and stale actions with a simulated lifecycle; then replace all old-copy alerts, confirmations and notices with one existing-style Modal while retaining exact reviewed bytes and confirmation copy. Track busy operations synchronously, coalesce notifications until settlement, and use distinct review, auth and adopted-owner generations. Cover initial auth resolution, auth-only and cache-only A-to-B-to-A, Add-generated notifications, failures and confirmations. The dialog cannot cancel already-dispatched storage operations or prove cross-runtime atomicity. Do not filter foreign copies or add deletion paths.

- [ ] Replace the native-alert copy review with the approved single app-controlled dialog. Reuse `buildLegacyCopyReview` and the existing house modal/button; cover confirmation, mismatch and errors without overlapping dialogs.
- [ ] Bind review and in-flight Add authority to synchronous owner-transition generations, including both `useCloudSync` adoption assignments and AppRoot hydration, sign-in and sign-out assignments. Test A-to-B-to-A using actual transition callbacks, not only directly flipped refs. Generation guards cannot revoke dispatched writes; preserve existing storage checks and separately test those limits.
- [ ] Coalesce copy notifications while a dialog or operation is active, wait for the operation to settle, invalidate stale actions, then list copies again. Test Add's own notification, retries, multiple notifications and every confirmation path.

- [x] Read the goal contract and refresh linked Linear issues; preserve the dirty worktree and current safety boundaries.
- [ ] Trace unreadable active-rep callers and prove a verified-copy design with failure and owner-bound tests before integrating it.
- [ ] Investigate the rate-tag boundary failure and advance safe TEM-324 work without weakening assertions.
- [ ] Implement the approved copy-review rearm only with tests for owner changes, notifications and in-flight operations; retain copies.
- [ ] Run focused and full checks, independently review changes, and record remaining approval and verification gates.

Scope: continue TEM-324, TEM-325, TEM-326 and TEM-331 in the existing authorized worktree. Preserve existing edits and all copies. Account deletion and destructive recovery remain disabled; purchases, legal work, remote writes, installs, commits and devices are excluded. The owner subsequently permitted subagents; use read-only independent review where useful.

- [x] Fetch all four current issues and trace the actual callers before prioritizing synthetic failures.
- [x] TEM-324: inventory state/snapshot/owner writers and reproduce all four harness modes; record the distinction between forced boundaries and actual callbacks. Full authority cutover remains open.
- [ ] TEM-324: repair demonstrated safe local-data defects with focused regression-first tests; retain retries, pending-save locks and owner checks.
- [ ] TEM-325: verify support-only recovery, retained-copy behavior and availability. Record removed synthetic regressions as superseded by the user's test audit, not repaired storage guarantees. Retain archives pending approved policy.
- [ ] TEM-326: verify stable per-copy review, unreadable deferral, confirmations, save-before-publication, current owner/copy checks and retry preservation; repair demonstrated gaps.
- [ ] TEM-331: verify disabled deletion and fail-closed unknown outcomes. Repair safe local-only gaps without enabling deletion or touching providers; document dependent server/support/device gates.
- [x] Verify the scoped repairs with targeted regressions, full mobile suite, lint, app/test typechecks, final diff and independent review. All four issue-level completion gates remain open as recorded below.

## Current acceptance reconciliation

TEM-324 is partial: rep retry/locking exists, but adoption/cross-runtime and full writer coordination are unproven. The optional harness bindings are repaired: tag/serial/safety pass; forced boundary remains red with no verified matching-owner caller path. Same-owner stale adoption during cleanup is repaired for the tested interleaving.

TEM-325 is contained, not implemented as a safe destructive reset. No production caller reaches clearLocalUserStateForRecovery. Earlier issue demands for unchanged synthetic tests were superseded locally by the user's explicit test-by-test rewrite/removal authorization; do not equate the green suite with those historical guarantees.

TEM-326 is partial: per-copy UI and confirmed Add exist. Main prompt callbacks, source-copy identity and marking verification have been repaired; cross-runtime and durable interruption rules remain open. TEM-324 remains an integration dependency for broad concurrent-write guarantees.

TEM-331 remains disabled and depends on TEM-325/TEM-329 plus authoritative server outcome and support gates. No external or device operations are approved.

## Review

Implemented and verified a scoped repair pass. Full suite: 1922 passed, 0 failed; lint/app typecheck and test typecheck pass. Fixed stale copy callbacks and source identity, primary mark verification, distinct replacement rollback, reset/tombstone resurrection, and same-owner stale adoption during cleanup. Independent final review found no new must-fix regression in these repairs. The optional tag/serial/safety modes pass; forced boundary still fails and remains unconfirmed as an app journey. Broader transactional ownership, cross-runtime/restart guarantees and deletion/recovery contracts remain open. See tasks/tem335-local-data-status.md for every criterion and remaining next checks.

---

# TEM-201 Visuals & Imagery Checklist

## Review findings repair (current)

- 2026-11-03 writer investigation: inspected app code indicates same-origin web tabs share storage with separate JS queues; no app-defined native headless writer for the relevant keys was found, which does not prove native cross-runtime safety. AsyncStorage offers no public atomic compare-and-delete. In scratch/recovery-coordinated-prototype-20261103 a real saveUserState call from the recovery callback deadlocked; the attempted coordinated fix and web fail-closed guard were not implemented. Full scratch suite reported 1,885 passed, 8 failed; app and test typechecks passed (subagent reports). Do not integrate. Next: design a two-phase reservation and conditional clear across all participating writers, with explicit web cross-tab/fail-closed semantics and restart tests; preserve existing support-only containment.

- 2026-11-03 recovery continuation: user approved conditional timer cleanup subject to copy testing and review. No fix implemented: isolated tests reproduced deletion preparation overtaking cleanup, callback reentry deadlock, replacement timer removal, and newer primary removal. Design investigation identifies recovery reservation, a rep-queue conditional clear, and coordinated state writes as needed. Separate get/remove operations do not prove safety against an independent runtime; the synthetic direct-map interleaving is not proof of production reachability. See scratch/recovery-reason-4f70116a/baseline.log and scratch/recovery-conditional-20261103; scratch may expire. Next: establish actual runtime writer boundaries and a supported atomic or cross-runtime coordination mechanism before implementing; preserve data and do not enable recovery or deletion based on this prototype.

- 2026-11-03 scratch continuation: sign-in synthetic interleaving reproduces account B cache overwritten during A's pending write (`scratch/signin-cleanup-c3d3ccbcc7`); the fixture injects the switch and does not prove UI reachability. Add guard prototype does not address owner changes during saves or concurrent edits (`scratch/add-old-ec9125d7`); do not integrate. Recovery prototype (`scratch/recovery-coord-f12ef62e`) removes a queue deadlock by moving a callback but still clears a replacement rep and can remove a newer primary after archiving it; do not integrate. Conditional rep clear requires separate approval for the real recovery callback contract. These are test-copy findings, not fixes or device evidence. Scratch files may expire.

- [ ] Reproduce and repair account adoption failure and concurrent-save/copy review issues without losing user data. Status 2026-11-03: copy review fixed, with the narrowed replacement rule and its tests passing. Sign-in still writes the new account cache before cleanup and adopts after a failed cleanup (AppRoot.tsx handleSignedIn). The scratch reorder candidate is unsafe: an account switch during the save adopts account A while B is live, a different-owner edit made during cleanup is lost, and six other tests break. Blocked on the owner-fence design.
- [ ] Investigate recovery coordination against actual writer boundaries; preserve callback contract and stop repeating failed approaches. Status 2026-11-03: the scratch conditional-clear candidate preserves a replacement rep but requires a recovery callback contract change, which needs approval. The scratch Add candidate lets an old owner's pending write reach disk after an owner change. Not production-ready.
- [x] Reproduce and repair reminder scheduling failure reporting and trial reminder generation interference; no purchases or provider actions. Status 2026-11-03: fixed. Reminder and trial tests pass in the full run.
- [ ] Independently review changes, run full tests, lint and test typecheck, and record failures and device limits. Status 2026-11-03: full suite 1,885 passed, 6 failed of 1,891. The six are the four known failures and two intentional red sign-in tests in tests/signInCleanupFailureAdoption.test.ts. Lint and test typecheck exit 0. Device behavior not checked.
- Decision needed: approve a shared owner-fence design before more production patches, preferably inside TEM-335. Nothing is committed or pushed.

## Release shared-cause repair

- [ ] Trace all state writers and identity boundaries; distinguish shared causes from independent faults.
- [ ] Test a materially different owner-bound ordered mutation design against the real rep-save reproduction, including failures and account changes.
- [ ] Test a distinct recovery coordination design against replacement, bypass, availability and interruption cases.
- [ ] Independently review feasible designs, implement a safe first production slice with regression tests if evidence supports it, and record limitations.
- [ ] Run focused and applicable full checks; update the release ledger and tracker with actual results.

Review: In progress. Existing recovery containment does not repair the underlying storage races. Preserve all existing work and device data.

## Release recovery and save safety continuation

- [x] Recheck recovery writer boundaries, existing failures and dirty-file ownership; define a bounded, testable safety invariant.
- [x] Reproduce recovery risk and implement the explicitly approved support-only UI containment, without claiming a storage fix.
- [x] Run focused regression and adverse ordering checks, then independently review data-preservation and account-boundary consequences.
- [x] Reassess rep-save, reminder, rating and auth work; record unsafe or previously failed approaches and next steps.
- [x] Run applicable full checks and record actual results and unresolved native/external gates in the release ledger.

Review: Temporary reset UI containment implemented and independently reviewed; mounted scratch probe passed with mocked native controls. Full test suite: 1,755 passed, 3 failed. Lint, test typecheck and diff check passed. Underlying recovery races, rep-save tag loss, reminders, rating and auth remain open; no safe further narrow candidate was established in this pass. Preserve existing work and backups; do not enable deletion or perform real account or device actions. See `tasks/active-release-goal-ledger.md` for evidence and next steps.

## Policy release continuation

- [ ] Trace RevenueCat deletion identity, retries and ordering; test a safe implementation without disturbing existing work.
- [ ] Send approved provider questions and verify each receipt; record failed or uncertain submissions.
- [ ] Reconcile and apply approved App Store privacy changes when authenticated, without submitting the app.
- [ ] Research remaining legal questions, reconcile the drafts, and verify final changes. Defer builds and device tests.

## Account deletion recovery-copy cleanup

- [x] Reproduce a recovery copy for the deleted account surviving successful deletion; preserve unrelated and unknown-owner copies.
- [x] Implement owner-scoped cleanup including durable retry, without altering the existing unrelated storage changes.
- [x] Run regression, full tests and type checks; reconcile the privacy tracker with the verified behavior.

Review: RED reproduced the owned-copy retention; final `npm test` reported 1,580 passed, 0 failed. App and test TypeScript checks passed. Recovery copies with unknown ownership remain; a failure to record server confirmation cannot safely authorize a later cleanup. iPhone and released-build behavior are unverified.

## Account deletion subscription warning

- [x] Add a clear Apple billing warning and subscription management option to the existing deletion confirmations without blocking immediate deletion.
- [x] Test cancellation, management, and explicit confirmation, and run relevant checks. Preserve unrelated working changes.
- [x] Record verification and any device testing limits below.

Review: `npm test` passed 1,576 tests; `npm run lint` and `npm run typecheck:tests` passed. Native alerts and Apple's subscription link still require iPhone verification; no iOS device or simulator was available. No live account was deleted.

## Acceptance Checklist

- [x] TEM-212: Add one shared Focus Tank capacity fill helper in `focusTankBreakdown.ts` that returns tier + color for 60/30 thresholds.
- [x] TEM-212: Route DashboardScreen, RecoveryScreen, and FocusTankSheet through the shared helper.
- [x] TEM-212: Prove 59%, 60%, 29%, 30%, and 0% boundaries still return the existing colors.
- [x] TEM-213: Trigger LevelUpCelebration through the dev fast path and record/inspect the full 375x812 sequence.
- [x] TEM-213: Trim only if bloom, burst, rise, or pulse rings read as excessive; preserve reduced-motion behavior.
- [x] TEM-214: Trigger RepCompleteCelebration and LevelUpCelebration; verify text contrast during fade-in, hold, and fade-out.
- [x] TEM-214: Adjust only backdrop opacity ramp if any moving frame dips below readable contrast.

## Verification

- [x] `npm run lint`
- [x] `npm test`
- [x] Playwright/video proof for level-up visual density and celebration contrast.

## Liquid Glass Floating Nav (Phase B)

- [x] Add the iOS 26+ inline native SwiftUI navigation view with Liquid Glass and native accessibility.
- [x] Add the guarded React Native bridge and use it from `AppRoot` without changing navigation or fallback behavior.
- [x] Add a focused platform-selection test and verify web fallback in the browser.
- [x] Run local native-discovery/prebuild checks, lint, tests, and open a draft PR with physical-device steps.
- [ ] Complete EAS native compilation and iOS 26 physical-device verification after provisioning is configured.

## Liquid Glass Navigation Revision

- [x] Replace the tinted custom selection with SwiftUI's shared Liquid Glass selection effect.
- [x] Restore Tempo's existing Home, Reps, Reset, and You icon geometry in the native view.
- [x] Place the iOS-native bar as a bottom overlay so content continues beneath the glass and the safe area has no empty band.
- [x] Verify the unchanged React Native fallback at 375×812.
- [ ] Compile the revised iOS native module in EAS and verify it on an iOS 26 device.

## On-device Liquid Glass Correction

- [x] Give every selected tab a unique glass identity and animate the native state change.
- [x] Replace the muddy clear-on-glass selection with a lightly tinted regular glass lens.
- [x] Move the bar closer to the screen edge while retaining home-indicator clearance.
- [ ] Compile and verify the correction in a new preview build.

## Native System Tabs Replacement

- [x] Replace the custom SwiftUI glass overlay with React Navigation Native Bottom Tabs.
- [x] Keep Tempo state in `AppRoot` and synchronize native tab selection with programmatic navigation.
- [x] Preserve the existing pager and bottom navigation outside iOS.
- [x] Remove the obsolete custom `FloatingNavBar` native module and bridge.
- [x] Compile the real iOS 26 `UITabBarController` preview build.
- [ ] Verify the system tab appearance and navigation flows on the provisioned iPhone.

## Native Bar With Directional Pager

- [x] Restore Tempo's original horizontal pager on iOS.
- [x] Replace `UITabBarController` with a standalone native `UITabBar` that only controls selection.
- [x] Keep matching outline and filled Home geometry in the native bar.
- [x] Remove the React Navigation native-tabs dependencies and obsolete image assets.
- [x] Pass TypeScript, unit tests, Expo Doctor, and web tab verification.
- [ ] Compile and verify on iPhone in the user's next grouped preview build.

## Review

- `expo-doctor`, TypeScript, unit tests, and the 375×812 Playwright web fallback pass.
- The native bar no longer owns screen navigation; Tempo's pager owns directional screen movement on every platform.
- Native compilation and iOS 26 device verification are intentionally deferred to the user's next grouped preview build.

## Codebase Review 2026-07-20

- [x] Confirm every review finding against the current call path and add focused regression coverage.
- [x] Fix notification trigger shapes and isolate reminder cancellation from idle nudges.
- [x] Fix Log, Recovery, Timer, auth, onboarding, planning, settings, dashboard, and analytics findings.
- [x] Remove dead reward and push-permission state/routes; keep AppRoot updaters pure.
- [x] Run TypeScript/lint, unit tests, Expo Doctor/build smoke, and 375x812 browser QA.
- [x] Debug and repair any newly exposed in-scope failures, then re-run the full verification matrix.

### Review

- All actionable findings in `docs/codebase-review-2026-07-20.md` are fixed with focused regression coverage.
- Final integrated verification passed: `npm test`, `npm run lint`, `git diff --check`, and `npx expo export --platform web`.
- Expo Doctor passed 20/20 checks after aligning all SDK 57 package versions with `npx expo install --fix`.
- Completed a 375x812 live browser journey through onboarding, first rep, urge surf, return, paywall/downsell, dashboard, Log, Recovery, and You with no runtime errors.
- Independent combined-diff QA found no additional actionable defects.
- Android device-lock-state implementation and physical native notification verification remain deferred until the corresponding native release/device work.

## Agreed Bug Repairs (2026-08-11)

### Best-practice hardening follow-up

- [x] Prevent foreground reconciliation from overwriting edits made while its pull is in flight; serialize overlapping foreground reconciliations.
- [x] Enforce the category name limit consistently in UI, client validation, RPC behavior, and database constraints.
- [x] Acquire batch-upsert row locks in deterministic order and cover deadlock-safe retry behavior.
- [x] Sweep every orphaned Live Activity when a stale rep is reviewed or discarded.
- [x] Tighten the pre-existing Live Activity cleanup-function grants and re-run live Supabase advisors.
- [x] Resolve the full-suite paywall mismatch without altering the protected paywall implementation unless current product truth requires it.
- [x] Triage current production dependency advisories against the installed Expo/React Native compatibility matrix; apply only compatible remediations.
- [x] Run targeted red/green tests, full tests, TypeScript lint, `git diff --check`, 375x812 browser verification, and live Supabase probes.

### Cross-device sync integrity

- [x] Add semantic edit timestamps to sessions with legacy fallback and stamp all create/edit paths.
- [x] Replace local-wins session merging with deterministic newest-edit-wins behavior.
- [x] Add a local-only Supabase migration and typed RPC for conditional session upserts.
- [x] Add category ordering, edit timestamps, and deletion tombstones with deterministic merging.
- [x] Keep tombstones in synced state while exposing only active categories to app UI.
- [x] Pull and merge before foreground pushes.
- [x] Prove red-green coverage for session/category merge, mapping, RPC behavior, and foreground ordering.

### Stale-rep recovery

- [x] Replace silent stale discard with a persistent review-or-discard prompt.
- [x] Compute suggested duration only from reliably persisted timer time.
- [x] Support recovery editing for name, duration, target, category, outcome, urges, and reflection.
- [x] Save recovered reps as manual history and clean up orphaned Live Activities on save/discard.
- [x] Verify logic, persistence, full-field editing, and the 375x812 web UI; physical-device cold relaunch remains pending.

### Frequency-aware consistency

- [x] Normalize training frequency to 1-7 with a fallback of 3.
- [x] Accept `{ targetDays, now }` in the consistency API.
- [x] Always show current-week goal progress on Dashboard; keep multi-week run secondary.
- [x] Preserve prior completed-week runs until the current week reaches its target.
- [x] Verify local calendar, DST/month boundaries, manual inclusion, and sub-60 exclusion.

### Final verification

- [x] Run targeted tests, `npm run lint`, `npm test`, and `git diff --check` for each branch.
- [x] Record the pre-existing paywall test mismatch without changing paywall code.
- [x] Do not apply the Supabase migration live without explicit approval.
- [x] Do not implement TEM-274.

### Review

- Cross-device sync integrity is implemented in its isolated worktree. Targeted regression tests, TypeScript lint, and `git diff --check` pass.
- The full test runner has one pre-existing failure in `paywallFunnel.test.ts`; this repair does not modify paywall code.
- The migration is intentionally unapplied. A local PostgreSQL apply check is also pending because another Supabase project already owns port 54322; SQL contract tests currently cover the migration shape.
- Session hard-delete reconciliation remains explicitly out of scope; edit conflict correctness and category tombstones are covered.
- Stale-rep recovery passes logic/scoring/source regression coverage and a 375x812 Playwright journey that reloads the unresolved prompt before entering the full editor. Prompt and editor screenshots are saved under `mobile/test-results/` (ignored build evidence).
- The browser journey also edits and saves name, actual duration, target, category, Returned outcome, urge count, and reflection, then verifies the persisted manual session and cleared recovery snapshot.
- Physical-device cold-relaunch verification remains pending because it requires the user's Expo Go/dev-client device session.
- Frequency-aware consistency now uses the normalized weekly preference everywhere it is surfaced. Targeted tests, TypeScript lint, and `git diff --check` pass; the full runner still has only the unchanged paywall baseline failure.
- The sync migration is applied to live Supabase. Live schema/grant checks pass, authenticated transactional probes reject stale session writes and category resurrection, and all probe rows roll back cleanly.
- Supabase's four migration-created RLS performance warnings were resolved with planner-safe auth init plans. Remaining advisor warnings predate this repair and concern Live Activity cleanup grants, leaked-password protection, and unused Live Activity indexes.
- The hardening follow-up closes the foreground reconciliation race, advances edit clocks past observed future timestamps, adds one bounded deadlock retry, enforces the 80-character category boundary from UI through PostgreSQL, and sweeps orphaned Live Activities on both stale-rep choices.
- The hardened migration `20260811103000_harden_sync_lww` is applied and recorded live. All six constraints are validated, both batch RPCs use deterministic lock order, and the security-definer prune function is executable only by Postgres. Supabase's performance advisor is now clean.
- Production dependencies are aligned to Expo SDK 57. Expo Doctor passes 20/20, the web production export succeeds, and compatible `npm audit fix` remediation reduced production findings to the Metro `image-size` advisory chain. npm's only remaining proposal is an unsafe downgrade to Expo 53, so it was not applied.
- The full unit/regression suite, TypeScript lint, `git diff --check`, and the 375x812 category-boundary Playwright flow pass. The stale-recovery native ActivityKit cold-relaunch path still needs a physical iPhone; it is not represented as device-verified.
- Supabase leaked-password screening remains unavailable because the provider restricts it to Pro plans; the attempted configuration change was rejected without altering Auth settings.
- The beta Premium unlock now fails closed by default, is enabled only by explicit internal development/preview EAS profile metadata, and is explicitly disabled in the production profile. No billing behavior is implied or simulated in production.

## TEM-283 Live Activity Embedding

### Acceptance checklist

- [x] Add a credential-free Xcode fixture test asserting the host dependency and the Embed App Extensions phase under PlugIns.
- [x] Assert the widget bundle identifier derives from the host and effective widget Info.plist version/build values match the host.
- [x] Make the extension dependency and embed phase explicit in the Expo plugin without changing Live Activity behavior.
- [x] Fail clearly when a legacy generated project already contains duplicate widget targets.
- [x] Do not create or edit a native iOS directory in the worktree.
- [x] Run the focused plugin test, full mobile tests, lint, and diff checks.

### Review

- The fixture test runs the actual Expo Xcode mod on a fresh project, then removes the host dependency, restores the legacy copy-phase name, and stales the widget plist. Re-running the mod repairs those links, refreshes the plist, and keeps exactly one widget target; a second fixture with legacy duplicates fails fast with clean-prebuild guidance.
- The version regression fixture uses the locked Expo 57.0.12 template defaults (`1.0` / `1`), applies Expo's version setters to derive host Info.plist values, and resolves widget plist placeholders for both version fields. The added assertion failed before the fix (`1.0` vs `0.1.0`) and passes after.
- The widget target uses `IOSConfig.Version.getVersion/getBuildNumber(config)` instead of mirroring stale host Xcode settings. Expo's `xcodeproj` mod runs before its host Info.plist version mods, so these getters supply the same app-config values those mods later write.
- With `cli.appVersionSource: remote`, current EAS build tools update version fields in each credentialed target's Info.plist; managed target resolution includes configured `appExtensions`, so the registered widget is included before archive.
- `xcode` is an explicit mobile dev dependency because both the plugin and fixture import it directly.
- `npm test`: 771 passed, 0 failed on the issue branch; 772 passed, 0 failed after integrating TEM-282. `npm run lint` and `git diff --check` pass.
- The worktree has no `mobile/ios` directory. Expo skips iOS prebuild on this Windows host; the fixture check needs no signing credentials. Signed archive validation remains TEM-300.
- Existing generated projects already containing duplicate widget targets require `npx expo prebuild --clean`; the plugin does not attempt risky PBX graph deletion/migration.

## Native Duration Picker Transplant (2026-08-11)

- [x] Add failing regression coverage for hours/minutes picker logic, native iOS wheels, cross-platform fallback, and current-screen integration.
- [x] Implement shared duration picker state and a cancellable safe-area-aware sheet.
- [x] Replace numeric custom-duration sheets in Plan Rep, first-run Home, and scheduled-rep Settings without disturbing Reset duration entry.
- [x] Standardize long duration labels as `1h`, `1h 15m`, and `45m` across affected planning/progression surfaces.
- [x] Run targeted tests, full tests, lint, Expo checks, iOS/web exports, and 375x812 Playwright verification.
- [x] Review the final diff against current `main`; exclude stale worktree changes and document remaining physical-device validation.

### Review

- The stale picker worktree was not merged wholesale. Only the duration-picker capability was transplanted onto current `main`, preserving newer sync, recovery, paywall, and progression behavior.
- iOS uses labelled SwiftUI wheel pickers. Android and web use the Expo-compatible native picker package with explicit Hours and Minutes accessibility labels.
- Playwright covers Plan Rep cancel/confirm, first-rep full-screen overlay bounds, and scheduled-rep cancel/confirm at 375x812. Physical iPhone wheel, VoiceOver, and nested-sheet behavior remain device-validation items.


## TEM-282 — UserDefaults privacy-manifest reason

### Acceptance checklist

- [x] Declare only UserDefaults reason CA92.1 through `expo.ios.privacyManifests`.
- [x] Add a repeatable mobile config test that fails if the entry is missing or changed.
- [x] Verify first-party UserDefaults access is app-only and no App Group is used; preserve the search evidence for the PR.
- [x] Do not edit or create generated iOS project files.

### Verification and review

- [x] Run the focused config test, full mobile tests, lint, and Expo public-config evaluation.
- [x] Review the final diff and record exact verification results.

### Evidence

- The test failed as expected before the manifest was added (`actual: undefined`); afterward, `npm test` reported 771 passed, 0 failed on the issue branch.
- `npm run lint` passed; `npx expo config --type public --json` emitted the exact CA92.1 declaration.
- First-party UserDefaults use is confined to `LiveActivity.swift` (three writes at lines 64–66 and a read/clear at lines 214–220). The intent runs in the app process; no App Group entitlement or generated `mobile/ios` directory exists.
- Apple's required-reason documentation describes CA92.1 as app-only UserDefaults access.

## TEM-284 — Encryption export declaration

### Acceptance checklist

- [x] Inventory first-party cryptography, relevant direct dependencies, and backend/sign-in HTTPS/TLS with source paths in `docs/export-compliance-encryption.md`.
- [x] Check Apple/Expo guidance and confirm the existing `ITSAppUsesNonExemptEncryption` value; leave it unchanged because no non-exempt encryption was found.
- [x] Link the final inventory from TEM-313 in verified Linear comment `6c128054-3830-489b-83dd-700dc8338f2f`.
- [x] Run baseline `npm test` (770 passed); after integrating TEM-282/TEM-283, verify the combined suite, `npm run lint`, resolved Expo config assertion (`false`), and `git diff --check`.

### Review

- After integrating TEM-282/TEM-283, `npm test` reported 772 passed, 0 failed; lint passed; public config confirmed encryption=false and the widget version/build at 0.1.0/17; `git diff --check` passed with no generated `mobile/ios` directory.
- The source/dependency inventory supports keeping `ITSAppUsesNonExemptEncryption: false`: used crypto is platform Keychain/TLS and SHA-256 auth challenges; Expo Crypto's AES-GCM capability is backed by CryptoKit but unused by app source.
- No non-exempt cryptography was found, so no follow-up issue is indicated. The generated `mobile/ios` directory and an IPA were absent; this does not claim archive-level verification.
- The TEM-313 evidence comment links the published branch document and was read back successfully.

## TEM-288–TEM-291 Timer, Notifications, and Live Activity

### Acceptance checklist

- [x] Reconfirm the existing branch, worktree, base SHA, and dirty/untracked starting state; preserve all existing issue changes and the untracked bridge test.
- [x] Read repository guidance, workflow, lessons, and retrieve all four current Linear descriptions/acceptance criteria; issue priorities remain Medium/P2.
- [x] TEM-288: Serialize idle-nudge ownership, cancellation, and replacement across effect generations; keep the previous ID on cancellation failure and compute due time after async waits.
- [x] TEM-288: Add integrated fake-scheduler regressions for finish/discard/unmount, late schedule resolution, future/past deadline, repeated corrections, overlapping generations, pause/resume, correction during cancel/schedule, and failed cancellation.
- [x] TEM-289: Exercise foreground and cold-resume leave → return → delayed “Log it” production path with controlled time/AppState/Alert callbacks; verify the 1,740-second result, actual departure pause, duplicate-tap idempotency, quick response, and progress persistence boundary.
- [x] TEM-290: Rebase virtual start from the latest timer refs before draining matching buffered tokens; test actual startup/registration behavior for early, duplicate, unknown, ended, paused→running, cleanup, null/rejected, and overlapping start cases.
- [x] TEM-291: Exercise the actual TimerScreen startup behavior for restored paused, urge, and running states using a fake native bridge, asserting initial pause state and elapsed.
- [x] Run focused regressions, full mobile tests, TypeScript lint, diff hygiene, and final diff review; record native compilation and hardware limitations separately.
- [x] Preserve boundaries: no Linear updates, commit, push, PR, merge, OTA publish, credential changes, new dependencies/infrastructure, or paid remote build without separate approval.

### Review

- Review found lifecycle/integration gaps after the earlier 779/779 run. Added the production-used idle-nudge coordinator and TimerView behavioral coverage for serialization, cancellation failure, finish/discard, deadlines, corrections, and pause/resume.
- Added actual TimerView coverage for the foreground/cold-resume Log it flow (1,740 focused seconds, departure timestamp, exactly-once correction, quick-response floor), buffered-token deadline rebasing, and restored paused/urge/running Live Activity startup inputs.
- Final automated verification: `npm test` — 792 passed, 0 failed; `npm run lint` (`tsc --noEmit`) — exit 0; `git diff --check` — clean. `npm exec expo export -- --platform ios --output-dir C:/Users/ZEY/AppData/Local/hermes/cache/scratch/tempo-ios-export` also bundled the iOS JavaScript successfully.
- EAS build `048bcce9-e321-40ca-8adf-8f210a1f970d` previously compiled the native Swift change; no new remote build was started. The export validates JS bundling, not native compilation or runtime. Physical iOS first-frame/device behavior remains deferred as requested.


## TEM-285 / TEM-287 / TEM-307 — Local account and active-rep recovery

### Plan and acceptance checklist

- [x] TEM-285: Bind active-rep snapshots to their account owner; retain local-only and same-account resume.
- [x] TEM-285: Clear snapshot, Live Activity, and pending server row after successful sign-out, deletion, or adopting a different account; retain snapshot/session when sign-out or deletion fails.
- [x] TEM-285: Prove owner mismatch never resumes running, paused, urge, or rate snapshots after relaunch.
- [x] TEM-287: Preserve missing-key, current, and legacy state loading; quarantine malformed/unsupported raw data without overwriting it.
- [x] TEM-287: Present and test an explicit user-initiated recovery action; prevent empty-state auto-save before recovery.
- [x] TEM-307 (after TEM-285): Retry failed snapshot writes/clears with bounded backoff, surface a recoverable notice, preserve write order, and prevent completed-rep resurrection after a failed clear.
- [x] Run focused tests, `npm test`, `npm run lint`, and final diff/status review; do not install dependencies, update Linear, commit, push, or create a PR.

### Review

- [x] TEM-285: make account exit abort if the active-rep snapshot cannot be cleared; restore the exact snapshot and Live Activity row if sign-out/deletion fails.
- [x] TEM-285: cover nullable legacy push rows and prove cross-account cleanup remains limited to this device/activity capability.
- [x] TEM-285: replace/extend source-slice assertions with lifecycle behavior checks where practical; fix the stale AppRoot memo assertion.
- [x] TEM-287: quarantine raw malformed/unsupported state before allowing an explicit reset; ensure normal persistence cannot overwrite it before user choice.
- [x] TEM-287: route unreadable hydration into the existing ErrorBoundary retry/reset flow and test that the persistence barrier remains closed until recovery.
- [x] TEM-307: implement bounded retry/recoverable notice and verify write ordering plus failed-clear/relaunch behavior.
- [x] Review follow-up: revalidate the authenticated owner after awaited account cleanup in `useCloudSync` and `handleSignedIn`; cover auth changes during the wait.
- [x] Review follow-up: assign in-memory rep ownership at every rep start and fail closed when owner is unknown; cover the pending-reconciliation case.
- [x] Review follow-up: validate malformed nested user-state containers so invalid data is quarantined before any write; preserve original raw data in tests.
- [x] Review follow-up: cancel prepared account-reset markers before any awaited active-rep rollback on sign-out/deletion failures.
- [x] Review follow-up: validate recognized nested preference fields and scheduled-rep records; quarantine malformed values without replacing the raw payload.
- [x] Review follow-up: reset the active-rep resume attempt guard when startup storage loading fails.
- [x] Run focused tests, full mobile tests, lint, diff check, and final self-review; report any environment-only failures separately.
- [x] Obtain a fresh independent read-only review after the reset-marker and nested-state follow-up fixes; address its remaining account-identity and startup-retry findings.
- [x] Review follow-up: bind sign-out/deletion and Live Activity preflight/rollback to the initiating owner; abort before the remote account action if ownership changes.
- [x] Review follow-up: retry startup active-rep loading once automatically and again on foreground after transient failures, without an unbounded retry loop.
- [x] Obtain a fresh independent read-only review after the account-identity and startup-retry fixes; address its three latest findings below.
- Current automated verification after the latest fixes: `npm test` — 862 passed, 0 failed; `npm run lint` (`tsc --noEmit`) — passed; cached Deno check for the Edge Function/shared guard — passed; `git diff --check` — clean.

## Latest review follow-ups

- [x] Defer auth deep-link callbacks until an account boundary ends; cover callbacks arriving during sign-out/deletion.
- [x] Block new rep starts during active-rep owner preflight, and read the current screen after the awaited snapshot load.
- [x] Quarantine scheduled-rep weekdays unless they are integer values from 0 through 6; preserve raw storage in tests.
- [x] Rerun complete verification after callback and action-guard changes.
- [x] Obtain a final independent read-only review of the latest diff; address its findings below.

## Latest final-review findings

- [x] Carry the identity of a callback-established session through verification failures and safely roll it back after any active account boundary.
- [x] Check sign-in attempt freshness and current session identity before rollback can sign out.
- [x] Guard recovery review/discard and rate save/discard continuations against account-owner changes.
- [x] Guard Ritual's direct start callback during the owner preflight lock.
- [x] Run the full verification suite after these fixes.
- [x] Obtain a final read-only review of these fixes; record its two new P2 findings below.

## Follow-up review findings

- [x] Invalidate recovery/rating actions immediately when the authenticated session owner differs from the rep/cache owner, before account adoption starts.
- [x] Bind account-change Live Activity rollback to a server-signed capability for the initiating authenticated user and exact deactivated row version.
- [x] Add regression tests for both findings, then rerun the full verification suite.
- [x] Obtain a fresh independent read-only review of these follow-up fixes; preserve the additional same-owner no-snapshot finding below.

## Final review follow-up

- [x] Preserve a matching in-memory rep when the same account has no persisted snapshot; cover missing/mismatched owners and recovery state.
- [x] Rerun the full verification suite after this final data-loss fix: 862 tests, lint, cached Deno check, and diff check passed.
- [x] Obtain a fresh independent read-only review of the latest diff; resolve its findings below.

## Final-review findings (second pass)

- [x] Allow same-device local rep actions on an unresolved legacy cache only while signed out and ownership/generation remain unchanged.
- [x] Revalidate the live owner before account-boundary snapshot deletion and restore its snapshot if the initiating owner returns during an awaited clear.
- [x] Recheck the live identity before startup rep recovery; defer and schedule one bounded retry if auth changed while loading.
- [x] Quarantine malformed nested session pause/parked-thought data without overwriting the raw cache.
- [x] Quarantine scheduled reps with non-integer/out-of-range hour or minute values.
- [x] Run focused tests and full verification: `npm test` — 871 passed, 0 failed; `npm run lint`, cached Deno check, and `git diff --check origin/main` passed.
- [x] Obtain a fresh independent read-only review after fixing these findings; resolve both P2 findings below.

## Final-review findings (third pass)

- [x] Owner-scope every snapshot rollback, including storage-clear rejection and failed sign-out/deletion rollback; test cache/auth/live-owner agreement.
- [x] Allow account-boundary push-row rollback after the current account changes by signing a short-lived capability for the affected row owner and exact version; keep the row update owner-scoped.
- [x] Run focused and full verification after these fixes: `npm test` — 873 passed, 0 failed; `npm run lint`, cached Deno check, and `git diff --check origin/main` passed.
- [x] Obtain a final independent read-only review after these fixes; resolve its four P2 findings below.

## Final-review findings (fourth pass)

- [x] Route failed sign-out snapshot rollback through the owner-checked account-exit helper.
- [x] Recheck live/cache ownership inside the serialized active-rep rollback write, after earlier writes settle.
- [x] Block new rep starts until auth identity is resolved and cache ownership matches; preserve safe signed-out local-only starts.
- [x] Exclude nullable-owner Live Activity rows from deactivation updates so the endpoint cannot mutate then fail to mint rollback capability.
- [x] Add focused regression coverage for sign-out rollback, queued writes, unresolved rep-start ownership, and nullable-owner rows.
- [x] Rerun full mobile tests, TypeScript lint, cached Deno check, and diff check.
- [x] Obtain a fresh independent read-only review after these fixes; resolve its three P2 findings below.

### Fourth-pass verification

- `npm test`: 875 passed, 0 failed.
- `npm run lint` (`tsc --noEmit`): passed.
- Cached Deno check for the account-boundary Edge Function and shared guard: passed.
- `git diff --check origin/main`: clean.
- Live Supabase and physical-device checks remain pending.

## Fifth-pass review findings

- [x] Give new signed-out reps on a legacy cache an explicit local-only owner while keeping old ambiguous snapshots non-resumable.
- [x] Select the newest same-owner queued snapshot for account-exit rollback; serialize reads with earlier and later writes.
- [x] Arm Tomorrow-task intent only after an accepted rep start and clear it with pending setup at an account boundary.
- [x] Add focused ownership, storage-queue, rollback-selection, and Tomorrow-task regression coverage.
- [x] Rerun complete mobile tests and lint after these fixes.
- [x] Obtain a fresh independent read-only review of the latest diff; resolve its two P2 findings below.

### Fifth-pass verification

- `npm test`: 880 passed, 0 failed.
- `npm run lint` (`tsc --noEmit`): passed.
- `deno check --cached-only supabase/functions/_shared/liveActivityGuards.ts`: passed.
- Edge Function Deno typecheck is blocked because the cached Supabase edge-runtime type declaration requires `npm:openai@^4.52.5`, which is unavailable locally; no dependency was installed.
- `git diff --check origin/main`: clean.

## Sixth-pass review findings

- [x] Allow rollback of the explicit legacy-local snapshot only when its legacy cache remains signed out; use the same guard in the actual account-exit writer.
- [x] Keep auth identity unresolved when the startup `getUser()` lookup reports an error; allow the cached `INITIAL_SESSION` owner to decide start eligibility.
- [x] Add regression tests for legacy-local rollback during account-adoption supersession and the failed-lookup/cached-session interleaving.
- [x] Rerun the full mobile test suite, lint, and diff checks.
- [ ] Obtain a fresh independent read-only review of the latest diff.

### Sixth-pass verification

- `npm test`: 885 passed, 0 failed.
- `npm run lint` (`tsc --noEmit`): passed.
- `git diff --check origin/main`: clean.
- Edge Function Deno typecheck, live Supabase checks, and physical-device behavior remain unverified; see the prior Deno dependency limitation above.

## Session-read error review follow-up

- [x] Treat `getSession()` errors as failed identity checks instead of signed-out results; preserve fail-closed active-rep/account-boundary behavior.
- [x] Surface debounced cloud owner-check failures as sync errors; keep non-blocking Live Activity push updates from rejecting on an unverified owner.
- [x] Add regression tests for errored session reads, unresolved account cleanup, cloud-sync status, and Live Activity account cleanup.
- [x] Rerun full mobile tests, TypeScript lint, and diff hygiene.
- [x] Obtain a fresh independent read-only review of the latest diff.

### Session-read error follow-up verification

- `npm test`: 890 passed, 0 failed.
- `npm run lint` (`tsc --noEmit`): passed.
- `git diff --check origin/main`: clean.
- Edge Function Deno typecheck, live Supabase checks, and physical-device behavior remain unverified; no dependency was installed.

## Seventh-pass review follow-up

- [x] Commit sign-in/cloud account adoption only inside the successful account-boundary cleanup path; keep owner verification before destructive cleanup and remove fallible post-cleanup owner checks.
- [x] Add deferred-cleanup, stale-owner, cleanup-failure, and call-site wiring regressions.
- [x] Run full mobile tests, TypeScript lint, and diff hygiene.
- [x] Obtain a fresh independent read-only review of this follow-up; address the owner-verification callback finding below.

### Seventh-pass verification

- `npm test`: 894 passed, 0 failed.
- `npm run lint` (`tsc --noEmit`): passed.
- `git diff --check origin/main`: clean.
- Edge Function typecheck, live Supabase checks, and physical-device behavior remain unverified; no dependency was installed.

## Eighth-pass review follow-up

- [x] Run account ownership verification only after boundary cleanup releases its lock; preserve atomic state adoption inside the cleanup callback.
- [x] Add regression coverage for both initial and foreground reconciliation callback ordering.
- [x] Run full mobile tests, TypeScript lint, and diff hygiene.
- [x] Obtain a fresh independent read-only review of this follow-up; address the stale `getUser()` result finding below.

### Eighth-pass verification

- `npm test`: 895 passed, 0 failed.
- `npm run lint` (`tsc --noEmit`): passed.
- `git diff --check origin/main`: passed in the full verification chain.

## Ninth-pass review follow-up

- [x] Reject account-verification lookup results if the auth session version or account boundary changes while `getUser()` is pending.
- [x] Add a deferred stale-lookup regression and verify AppRoot checks the current owner before setting account state.
- [x] Run full mobile tests, TypeScript lint, and diff hygiene.
- [x] Obtain a fresh independent read-only review of this follow-up; it reported no actionable findings.

### Ninth-pass and follow-up verification

- Fresh rerun: `npm test` — 897 passed, 0 failed; `npm run lint` (`tsc --noEmit`) — passed; `git diff --check origin/main` — clean.
- `expo export --platform web --output-dir C:/Users/ZEY/AppData/Local/hermes/cache/scratch/tempo-web-export-17738-5022` — passed; Metro bundled 3,781 modules.
- Manual race-path review confirmed `handleOwnershipVerified` captures the auth-session version before `getUser()` and checks lookup errors, current owner, session version, and account-boundary state before updating account UI state.
- Independent review reported no findings. It noted that the delayed-`getUser()` test checks the helper/source wiring rather than running the race through a mounted auth flow; runtime auth-event ordering remains an integration-test gap.
- After approval to fetch Deno dependencies into the global cache, `deno check --no-config --no-lock --node-modules-dir=none --cached-only supabase/functions/deactivate-live-activity-push/index.ts` passed; the helper is included in that entrypoint graph and no project lockfile or `node_modules` changes were made.
- A broader `deno check --all` reached third-party `@supabase/auth-js@2.118.0` declarations but failed on 29 missing WebAuthn DOM type names there; the default Edge Function entrypoint check passes.

- A one-off Deno handler harness passed 9 request/rollback checks against the actual endpoint module with a mocked Supabase client.
- `supabase functions serve` smoke-tested the actual handler in a temporary isolated Supabase stack on ports 55421/55422: GET returned 405 and unauthenticated POST returned 401. No database mutation or live project access occurred.
- Stopped only the temporary `tempo-supabase-isolated` stack with `--no-backup`; verified its containers were gone and ports 55421/55422 closed while the pre-existing Supabase stack remained running.
- Later on the isolated stack, sign-in and RLS were exercised with disposable users (see the 2026-10-19 section below). The mounted account-switch race and physical iPhone ActivityKit checks remain untested; no iOS device was connected (Maestro found none; Android emulator and Chromium were disconnected).

## Local verification without phone or live project (2026-10-19)
- Web bundle built against the isolated local API: local URL present; live host and anon key absent.
- Playwright at 375x812 on the local stack: TEM-287 unreadable-state quarantine and explicit reset pass; TEM-307 failed-save Retry notice and persisted rep pass; new-account sign-in shows the signed-in email on the You tab pass.
- RLS red/green on `live_activity_push_tokens`: with RLS disabled, 4 of 23 checks fail; after restore 23/23 pass and RLS is confirmed enabled.
- Not verified: cross-account rep isolation in the browser. Web does not persist sessions and React Native Web's `Alert` is a no-op, so sign-out cannot run on web. Needs Expo Go, an emulator, or a device.
- Finding (pre-existing on main, not this branch; Linear TEM-315): live catalog shows `authenticated` has INSERT on every profile column the app writes but no UPDATE on `profiles.id`. The sign-in profile upsert is the likely failure point, and `performPush` stops before any session push. Cloud data stops at 2026-07-04. Confirmed by a local test (bundle note below). (Corrects an earlier note: migration `20260702021929` re-grants column-level insert and update, it does not revoke them entirely.)
- Finding (decision needed): on web, an owned active rep is removed at a signed-out boot, so it cannot return after a reload. Native behavior not verified.
- Profile upsert fix bundled in this worktree (uncommitted; not applied to live; Linear TEM-315): migration `20261019120000_profiles_update_id_grant.sql` grants UPDATE on `profiles.id` to `authenticated`, with a static test in `profileIdUpdateGrantMigration.test.ts`.
- Local isolated stack: before the migration, the sign-in profile save returned 403 `permission denied for table profiles`. After it, all 7 checks in the local profile check script pass: own save, session push, cross-account write and id change refused, signed-out refused, grant present.
- Local web app sign-in after the migration: no "Sync needs attention", no push errors, no REST 4xx responses, and the test account's profile row was written.
- `npm test`: 898 passed, 0 failed. `npm run lint` passed.
- Not done: applying the migration to live (needs approval), committing, and moving session pushes off the profile save (follow-up).

## TEM-296 / TEM-310 / TEM-311 — Test infrastructure

### Acceptance checklist

- [x] Read `AGENTS.md`, `CLAUDE.md`, `docs/agent-workflow.md`, and all three Linear issue descriptions and relations.
- [x] Create an isolated worktree from verified `origin/main` (`e7771400ce85632066ded998db59e9b90b55ddc8`).
- [x] At initial worktree creation, dependencies were absent; after owner approval, `npm ci` ran once from the lockfile. This continuation verified the existing installation and did not reinstall.
- [x] Current preflight: `typescript@6.0.3`, `@playwright/test@1.61.1`, and `expo@57.0.12` are present in `mobile/node_modules`.
- [x] Obtain owner approval for isolated-worktree `npm ci`; the install was lockfile-based and did not change `package.json` or `package-lock.json`.
- [x] TEM-296: `npm run lint` exited 0; `npm test` reported 794 passed, 0 failed, 794 total (exit 0).
- [x] TEM-310: Add one documented command to start Expo web and run all seven existing Playwright specs at 375×812; record each result and update release validation docs. `npm run test:e2e` passed all 12 tests across the seven specs.
- [x] TEM-311: Add a separate test TypeScript config/script, keep the main config unchanged except necessary references, and include it in release validation. The check runs but exits 2 with 126 diagnostics across 21 test files after rebasing; follow-up TEM-314 tracks these errors.

### Planned touchpoints

- `mobile/package.json`: add the E2E and test type-check scripts only.
- `mobile/tests/playwright.config.ts` and the existing verify specs: centralize Expo web startup, fixed base URL/viewport, and spec discovery.
- `mobile/tsconfig.tests.json`: type-check the full tests folder without changing the app config.
- `docs/agent-workflow.md`: document the release-validation command set.

### Verification

- [x] TEM-296 preflight: `npm ci` added 737 packages; TypeScript lint passed; all 794 unit tests passed. Manifest/lockfile diff is empty.
- [x] Run test type-check and all seven Playwright specs after implementing TEM-310/TEM-311; record exact outcomes below.
- [x] At the initial review, only requested test-infrastructure/docs/checklist files were changed in the worktree; `package-lock.json` and `mobile/tsconfig.json` were unchanged; `git diff --check` was clean; shared `main` was clean and two commits ahead of `origin/main`; TEM-296/310/311 statuses were Todo/Backlog/Backlog. No commit, PR, or status change had been made at that point.

### Preflight review

- `npm ci` reported 42 dependency advisories (5 moderate, 36 high, 1 critical); no audit fix or dependency changes were made.
- `npm run lint`: `tsc --noEmit`, exit 0.
- `npm test`: `794 passed, 0 failed, 794 total`, exit 0. Node emitted a `punycode` deprecation warning.
- No unit-test failures; no follow-up issue was needed for TEM-296.
- Continuation preflight: no reinstall; `npm run lint` exited 0 and `npm test` again reported 794 passed, 0 failed, 794 total (exit 0; Node emitted the same `punycode` deprecation warning).
- `npm run test:e2e`: 12 passed, 0 failed. Per spec: `verify-beta-paywall.spec.ts` 1/1; `verify-category-boundary.spec.ts` 1/1; `verify-stale-recovery.spec.ts` 1/1; `verify-duration-picker.spec.ts` 3/3; `verify-w4e3.spec.ts` 2/2; `verify-w4e2-seeded.spec.ts` 3/3; `verify-w4e2-onboarding-other-label.spec.ts` 1/1.
- Initial pre-rebase `npm run typecheck:tests`: exit 2 with 70 diagnostics across 17 test files; TEM-314 records that baseline. The latest post-rebase run exits 2 with 126 diagnostics across 21 files. No unrelated test typing was changed to mask the errors.

### Merge-readiness review

- First review pass found that Playwright browser binaries are not downloaded by `npm ci`; documented `npx playwright install chromium` after `npm ci` from `mobile/`.
- Second review pass found fixed port 8195 could collide across worktrees, contrary to `AGENTS.md`'s unique-port guidance. Changed the default to 8109 (`8099 + TEM-310 % 100`) and added validated `PLAYWRIGHT_PORT` override used by both Expo and Playwright.
- After those fixes, a fresh three-agent review was attempted but timed out. Completed a direct review of the full current diff; no further actionable findings.
- Pre-rebase verification: lint exit 0; unit tests 794/794; E2E 12/12 on default port 8109 and 12/12 on override port 8110; invalid port input was rejected before test startup; `git diff --check` clean.
- The Playwright browser is already cached on this machine, so a clean-cache browser installation plus E2E run was not exercised; the setup step is documented.
- The local `main` sync has been pushed to `origin/main` at `2aa4d2c`, and the EAS development/preview update workflow succeeded. The test-infrastructure commit is rebased onto that main; only the append-only `tasks/todo.md` conflict needed resolution, preserving both histories. The feature has not yet been merged into local `main` or pushed; no PR or Linear status change has been made.

### Post-rebase verification

- Updated the stale-recovery browser fixture with `ownerId: null`, matching its signed-out local cache; the newer main intentionally rejects ownerless legacy snapshots. Focused test and full E2E suite pass.
- `npm run lint`: passed. `npm test`: 902 passed, 0 failed.
- `npm run test:e2e`: 12 passed, 0 failed.
- `npm run typecheck:tests`: exit 2 with 126 diagnostics across 21 test files; TEM-314 remains the separate follow-up. No unrelated test typing was changed.
- `git diff --check main...HEAD`: clean.

## TEM-295 — Reproducible Log performance baseline

### Acceptance checklist

- [x] Add a deterministic generated fixture with at least 5,000 synthetic sessions and no real user data.
- [x] Measure the production Log sort, filter, and seven-day grouping functions; record runtime/environment and p50/p95.
- [x] Keep the baseline reproducible with a minimal script and instructions; do not optimize or change Log data flow.
- [x] Keep existing Log tests green.

### Review

- Benchmark output and reproduction steps are recorded in `docs/log-performance-baseline-tem-295.md`; fixture is 5,000 generated sessions.
- Captured p50/p95: sort/preparation 0.587/0.669 ms; Reps filter 0.646/0.706 ms; seven-day grouping 4.667/5.177 ms.
- `npm test`: 902 passed, 0 failed; all Log filtering, sorting, grouping, and LogScreen regression tests passed. `node --check scripts/benchmark-log-baseline.cjs` and `git diff --check` passed.
- No Log data-flow or dependency files changed. The desktop-only result does not justify an optimization issue; mobile-device performance remains unmeasured.

## TEM-293 — 44pt touch targets

### Plan
- [x] Confirm native `hitSlop` support and `MotionPressable` prop forwarding; keep existing visible bounds and a11y labels/roles.
- [x] Extend the style test for the edit control and both week arrows; add only hit-area props needed for 44×44 targets.
- [x] Run focused/full checks and Playwright CLI at 375×812, save a screenshot, and review scope.

### Review
- Review pass found the original symmetric edit slop overlapped the optional status badge below; it now uses 12pt top / 4pt bottom / 8pt sides for an unobstructed 44×44 target on its 28pt frame, without changing layout. Each 36pt Analytics arrow uses 4pt vertical and 8pt outward horizontal slop, producing separated 44×44 targets across the existing 4pt gap.
- Verification passed: focused style tests 5/5, full mobile tests 796/796, `npm run lint` (`tsc --noEmit`), and Playwright CLI 1/1 at 375×812. Playwright opened/closed the scheduled-rep editor and navigated previous then next week; final screenshots are saved as `C:/Users/ZEY/AppData/Local/hermes/cache/scratch/tem-293-final-dashboard-375x812.png` and `C:/Users/ZEY/AppData/Local/hermes/cache/scratch/tem-293-final-analytics-375x812.png`. Visual comparison with baseline showed no control/layout shift; Dashboard seed content differs, and both web captures retain the same pre-existing fallback rendering artifacts.
- Native `Pressable`/`MotionPressable` accept and forward `hitSlop`; React Native Web's Pressable does not implement it, so Playwright verified layout and ordinary control actions, not native edge taps. Physical iOS/Android edge taps remain unverified; no EAS build was started.

### Merge-gate E2E setup follow-up

- [x] Reproduced the beta-paywall and F-106 visibility failures with the worktree's junctioned dependencies; both also failed in a clean `origin/main` archive using the same junction setup.
- [x] Isolated the setup issue: the worktree's `mobile/node_modules` junction was the difference from the configured local main checkout. Replaced it with a physical copy of the already-installed dependency tree using `robocopy` (no package install); changing `.env` alone did not fix the failures.
- [x] Verified the two previously failing cases: 2/2 passed after the physical copy. Full `npm run test:e2e`: 12/12; `npm test`: 904/904; `npm run lint`: passed. The focused TEM-293 Playwright flow also passed 1/1. `typecheck:tests` still has 126 identical diagnostics on main and the branch (existing TEM-314 follow-up).
- [x] Final diff review and fast-forward eligibility check passed; local merge is the next step, with push/PR/Linear changes out of scope.

## TEM-181 Trial Reminder Review Follow-up

### Plan

- [x] Reproduce the owner-read failure and account-switch cancellation race with focused regression tests.
- [x] Serialize reminder ownership reads, cancellations, owner writes, and scheduling; cancel conservatively if ownership storage is unreadable.
- [x] Add coverage for cancellation failure, stale notification removal when replacement scheduling fails, and account-boundary wiring.
- [x] Guard subscription scheduling until any pending cancellation retry is cleared.
- [x] Return whether foreground cleanup succeeded and refresh the authenticated owner's entitlement only after success.
- [x] Test failed cleanup, successful retry followed by scheduling, account-boundary wiring, and current-owner guards.
- [x] Run full tests, lint, test typecheck, and diff hygiene.
- [x] Obtain a fresh read-only review before pushing the updated branch or refreshing PR #163 (GPT reviewer: no actionable findings; verdict merge).

### Verification

- Latest combined parent-run `npm test`: 1393 passed, 0 failed.
- `npm run lint`: passed (`tsc --noEmit`).
- `npm run typecheck:tests`: passed.
- `git diff --check`: passed.
- Three retry/rebuild checks failed against the prior implementation, then passed after the fix.
- The last independent review found a P2: after pending cancellation succeeds, AppRoot did not refresh the current owner's subscription. Successful foreground retries now trigger a guarded entitlement refresh, which schedules only if that owner still has a renewing trial.
- Risk: if OS cancellation continues failing, the new account's reminder remains delayed until a later successful retry.
- Native-device notification behavior remains unverified.
- Previous review's two P2 findings and P3 fallback are fixed locally and regression-tested. Parent independently re-ran the combined suite and TypeScript checks.
- [x] Refresh current-owner trial state on later foregrounds even after a transient RevenueCat read failed with no pending cancellation marker.
- [x] Revalidate notice owner/generation after async storage boundaries and before display.
- [x] Base missing-expiry fallback on the valid store purchase timestamp.
- [x] Independently verify combined changes (1393 tests, lint, test typecheck, diff hygiene).
- [x] Fresh independent GPT review completed: no actionable findings; verdict merge. No commits, pushes, PR updates, deployment, or scheduling performed during remediation.

## Owner follow-up — dependency safety, emergency analytics, legal drafts, worktree cleanup

### Scope and plan
- [x] Verify main against GitHub (`ca57014`), preserve dirty root notes, and reuse the isolated SDK 57 candidate (`81a85af`).
- [x] Read the recorded minimum-age decision: 16+, pending counsel confirmation and publishing (`tasks/goal-questions.md`, authoritative decision section).
- [x] Pin only the vulnerable transitive `shell-quote`; verify lockfile scope, audit totals, unit tests, lint, test typecheck, and Expo web E2E. SDK compatibility was checked and still reports 15 broader patch recommendations (recorded below, not passed).
- [x] Trace emergency urge surfs through in-app focus statistics; add regression tests and minimally fix confirmed leaks. Preserve saved records and existing recovery behavior; do not change the separate analytics-vendor workstream.
- [x] Compare `tempo (1)` policy/terms source and hosted pages with the app docs and unpublished drafts; prepare only local review material, not a legal publication.
- [x] Snapshot and verify TEM-276 hard-off and regression-fixes before removing their worktrees. Keep branches, bundles, tracked patches, and untracked notes.
- [x] Repair root dependencies without changing its manifest, lockfile, notes, or branch; recheck state afterward.
- [x] Review combined changes, update the device script if needed, and report real verification plus owner-only gates.

### Boundaries
- Owner approved the narrow dependency fix and two remaining worktree archives. No new push, PR, merge, policy publication, EAS build, purge deployment/schedule, or live account deletion is authorized here.
- Recorded emergency-surf storage value `completed` is not proof of a counted Clean rep: assess the consumers and filters.
- Context7 is quota-blocked; use official documentation plus the installed pinned implementation, and label that fallback.

### Review and verification
- Baseline root after `npm ci`: 1445 tests passed, 0 failed; lint and test typecheck exit 0; Playwright CLI 42/42 passed on port 8183, one worker. Root status and manifest hashes remained unchanged immediately after reinstall.
- Narrow dependency pin: only `node_modules/shell-quote` changed in the existing candidate lockfile (1.9.0 → 1.12.0); exact override added. Audit: all 21 → 20 (critical 1 → 0, high 14, moderate 6); production 19 (0 critical, 13 high, 6 moderate). These are npm package findings, not proof of phone exploitability.
- Online Expo SDK checker still fails: main baseline has 19 outdated package recommendations, candidate has 15. Offline check reports up-to-date but explicitly warns validation is unreliable; do not use that as the gate. Broader SDK 57 patch alignment is outside the approved single-package fix and remains unperformed.
- Archive backups verified before removal: branch bundles plus tracked/staged patches, 66 untracked regression files and SHA-256 manifests. Both dependency junctions were detached non-recursively and shared target entry counts were unchanged. Exactly two approved worktrees removed; their branches and two kept TEM-276 worktrees remain.
- Legal read-only evidence: local `tempo (1)` website source and both actual hosted URLs still use 13+; prior 16+ decision is only a draft direction pending owner/legal review/publication. Local pre-launch checklist now records source locations, proposed retention wording, and the publication gate. Website source and served policies unchanged.
- Final parent-run candidate checks: `npm test` 1449 passed, 0 failed (baseline 1445 + four added tests); lint and test typecheck exit 0. Full Playwright CLI suite 43/43 passed at 375×812 on port 8185, one worker (baseline 42 + the new emergency-analytics spec).
- Parent browser regression validation: fixed two harness issues before treating results as evidence (seed-once guard preserves the injected surf through reload; zero-height hour bars are checked by exact accessible labels rather than visibility). Old production code then failed with “1 rep · 1 return · 2 urges” and changed the likely route to Other. All five fixed source files were restored and hash-verified. Fixed test passed three consecutive reruns after screenshot timing was settled.
- In-app analytics: removed emergency additions from Home/You urge counts, return-trend attempts/returns, urge route/hour/category aggregates, and Today route summaries. Completed surf history/storage, existing surf badges, and actual training-load/recovery code unchanged. Source review found no new in-scope logic defect.
- Screenshots viewed: Home shows 1 rep / 1 return / 1 urge and Phone route after adding a saved surf; You shows 1 Today / 1 handled. Images kept in scratch `tempo-followup/`.
- Final audit remained 20 findings (0 critical, 14 high, 6 moderate). No blanket `npm audit fix` was applied. The SDK checker remains a known broader patch-alignment gate, not a passing check.
- Root manifest hashes remain unchanged. Root gained ten unrelated untracked design-audit files during this run; leave them untouched rather than cleaning/resetting user work. Website checkout still has no tracked changes.
- Device script updated, not run: `C:/Users/ZEY/Desktop/Tempo-device-test-script.md`. Parent verified 117 main step headings exactly match 117 summary rows, plus five optional checks, with all 122 Result lines blank. Fixed the unreachable mid-timer Settings/delete flow, requires a verified disposable account on a dedicated test device for deletion, does not instruct iCloud identity changes, and makes live feedback submission optional/owner-approved. Added the emergency analytics/history check and candidate/native-build prerequisites. Previous script retained in the durable worktree archive.
- No new commits, staging, pushes, PRs, merges, remote builds, policy publications, deployments, or live deletions were performed. Final local changes remain uncommitted in `claude/npm-audit-sdk57`; main does not contain them yet.
- Owner gates: approval for broader SDK 57 patch alignment before the next native build; final 16+ age confirmation/legal review/publication; an approved native build and owner-run device checks. Existing TEM-181/TEM-322 holds and beta-unlock decision remain unchanged.

## SDK 57 patch alignment — owner approved

- Owner approved aligning the remaining Expo-recommended patch versions. This does not authorize a new SDK major, a cloud build, staging/committing/pushing, or publication.
- [x] Snapshot the existing candidate manifests and preserve all preceding uncommitted analytics/legal/test work.
- [x] Run the installed Expo CLI's SDK-aware fix with npm; keep SDK 57 and the exact fixed `shell-quote` override.
- [x] Verify installation hooks/patch-package, review the manifest/lockfile delta, and re-run the online SDK compatibility check and audit.
- [x] Run unit tests, lint, test typecheck, and the full browser suite on the aligned candidate.
- [x] Record results and the remaining native-build/device gates.

### Verified alignment results
- `EXPO_NO_DOTENV=1 npx expo install --fix --npm` installed exactly 15 SDK-57-compatible direct package updates; Expo remains `~57.0.31` and React Native is `0.86.3`. The existing `shell-quote: 1.12.0` override and all other direct dependencies/dev dependencies are unchanged from the pre-alignment candidate.
- Normal npm `postinstall` ran: patch-package successfully applied `react-native-svg@15.15.4`.
- Online `expo install --check`: exit 0, “Dependencies are up to date”. Cached expo-doctor 1.20.4: 21/21 checks passed, exit 0 (no new tool install).
- Fresh parent-run `npm test`: 1449 passed, 0 failed. `npm run lint` and `npm run typecheck:tests`: exit 0. Full Playwright suite: 43/43 passed at 375×812, port 8185, one worker.
- Audit unchanged: all 20 findings = 0 critical, 14 high, 6 moderate; production 19 = 0 critical, 13 high, 6 moderate. No blanket audit fix was used.
- Reviewed manifest delta: exactly the 15 recommended packages changed. Lockfile has 41 changed/removed package entries including transitive resolution. Existing application/test source hashes preserved; the browser suite refreshed two ignored screenshot artifacts only. `git diff --check` passed.
- Logs, manifest snapshots, source hash snapshot and version delta: `C:/Users/ZEY/AppData/Local/hermes/cache/scratch/sdk57-align/`.
- This supersedes the prior SDK-alignment approval/checker blocker. Native dependency patches still require a new approved development/store build; OTA does not deliver native changes. No native build/physical-device check, commit, push, PR, merge, policy publication, or deployment was performed. Changes remain local and uncommitted on `claude/npm-audit-sdk57`.

## Publish approved candidate to main

Owner authorized committing and pushing to main if verification is good. Preserve unrelated root notes and both parked worktrees; keep native-build/device, policy-publication and purge holds.
- [x] Verify current GitHub main, required branch controls and automatic-update workflow/audience.
- [x] Fresh unit/lint/test-typecheck/SDK/browser checks; independent read-only review and scoped secret scan.
- [ ] Commit only scoped candidate files, publish and verify the branch, then merge the exact tested/reviewed head through a PR.
- [ ] Verify GitHub main and triggered development/preview OTA results; fast-forward the root checkout without disturbing user files.

Main currently auto-publishes OTA to `development` and `preview` only. It does not build a new binary, publish production/beta channels, deploy Supabase functions, schedule purges, or publish website policies. Existing native builds still need replacement to receive native dependency patches.

## Finish remaining code fixes and publish/merge — owner approval 2026-10-27

Owner explicitly requested putting the complete fix batch into a PR and merging if good. This supersedes earlier no-commit/push/merge holds **for this feature branch and PR only**. Continue the existing isolated branch and preserve its approved uncommitted work; do not reset/stash root notes or parked worktrees. No Linear edit, hosted migration/function deployment, credential provisioning, native/cloud build, production/beta publication, legal publication or purge is authorized. Main merge automatically publishes OTA to development and preview only, as inspected in `.github/workflows/eas-update-main.yml`.

- [x] Billing lane: reconcile ordinary subscription lifecycle events, including an expiry while another subscription remains active; replace isolate-local timestamps with database-allocated snapshot revisions and restricted atomic RPC/grants. Added local migration `20261027071829_revenuecat_snapshot_order.sql` and actual PostgreSQL regressions; not applied remotely. Normalized integrated sources match the lane.
- [x] Auth lane: apply exact configured OAuth-return route validation before code exchange, reusing existing constraints and preserving legitimate supported redirects including the exact runtime Expo Go return route. Regression tests pass; normalized integrated sources match the lane.
- [x] Integrate final lane outputs without losing the earlier reviewed fixes; independently review the security/ordering/migration changes and fix confirmed defects only. Final billing and auth merge-gate reviews both **APPROVED / no findings**; reports in scratch `publication/review-final-billing.md` and `review-final-auth.md`. Reviewed lane contents match the integrated, tested source.
- [ ] Parent full unit/lint/test-typecheck, exact Deno entrypoint, PostgreSQL grants/ordering, Expo web E2E, scoped secret/diff checks and clean merge-tree preflight against freshly fetched main. Read actual results before publication.
- [ ] Commit explicit in-scope paths, push guarded feature branch, verify exact remote SHA, and create a PR following the repository template. Reference issues without closing incomplete owner-gated issues. Verify stored PR body/head/base/full file list.
- [ ] Check applicable GitHub controls and exact-head checks/reviews, merge the reviewed/tested head only if good, then verify MERGED, main SHA and merged/tested tree equality. Do not bypass protections or treat absent CI as green.
- [ ] Verify development/preview OTA for the exact merge SHA, preserve unrelated root work, and report the PR plus actual results and remaining hosted/device gates. No production/beta/native release claim.

Preflight: fetched origin successfully; main is `de39ee289df63f933da855ae9c4a52863712fea8`; no open PRs. Main branch reports `protected=false`, legacy GraphQL protection count is zero, and the rules endpoint is unavailable for this private repository's plan (403 upgrade requirement, not treated as a passing check). Viewer permission is ADMIN. Last three EAS Update Main runs succeeded; only development/preview channels are configured. Recheck immediately before merge.

Pinned prior app-control/rating/dependency/test-runner slice `de39ee2..3aaf6a7` received independent **APPROVED / no findings**. Report: scratch `tempo-reconcile-20261027/publication/review-existing-app.md`. This is source review only and does not approve subsequent billing/auth edits or establish a device/store check.

Final integrated parent run before publication: **1,554 unit tests / 0 failures**, lint and test typecheck exit 0, exact cached Deno entrypoint exit 0, and **43/43 Playwright tests** on port 8218. Parent replayed both migrations and both SQL suites against an isolated cached Postgres 15 fixture (`--network none`): **62 pgTAP assertions / 0 failures**, Docker exit 0. Full-PR credential-pattern scan with positive control: **37 files / 0 matches**; diff check clean; no PR deletions. These supersede the earlier 1,543-test checkpoint below. All independent reviews now approve; commit/PR/merge verification remains pending at this pre-commit checkpoint. Evidence: scratch `tempo-reconcile-20261027/publication/checks/`. Publication completion belongs in the PR/runtime handoff, not a second main commit solely to tick future boxes.

## Approved transfer/refund reconciliation and email-link hardening — 2026-10-27

Owner approved the explained recommendations for transfers (1), refunds (3), and safer email links (5). Base: published feature branch `3aaf6a7`; this is continuing that branch, not a restart from main. Scope is implementation, local verification and decision reconciliation. No deploy, hosted migration, credential provisioning, main merge, cloud build, policy publication, tracker edits or physical-device claims. iOS release only; do not reopen Android gates.

- [x] Read current provider contracts and sanitize a read-only Auth configuration check; do not read credential files or print template contents/tokens. Hosted email confirmation is enabled and six redirects are allowlisted; templates use ConfirmationURL. No email was sent and no settings changed. Context7 quota was exhausted, so current official RevenueCat/Supabase documentation was used as fallback.
- [x] Billing lane `claude/revenuecat-reconcile-20261027`: replace transfer/refund guesses with current RevenueCat subscriber-state reconciliation; test API errors, production/sandbox isolation, account binding, destination/source handling and ordering. No app cutover. Final customer-binding, optional/embedded pagination, valid inactive-state and promotional-boundary fixes integrated; normalized lane/integration contents match.
- [x] Auth lane `claude/auth-code-links-20261027`: reject fragment session tokens on email confirmation/reset routes, preserve verified PKCE/token_hash flows, and remove credential-bearing URL logs. Tests first; live emails remain owner-only. Integrated the additional malformed OAuth-URL parse catch and regression; normalized source/test contents match the final isolated lane. Final combined verification remains below.
- [x] Independently review the bounded change and fix confirmed in-scope issues; do not expand into speculative test/comment review loops. Both read-only reviews returned actionable changes; all six findings were addressed and their runtime regressions pass in the parent run. Parent checked the final source against each finding; no second external approval is implied.
- [x] Integrate the tested lanes, run full tests/lint/test-typecheck/Deno/browser as applicable, and check SQL/runtime gates separately. Final parent: 1,543 unit tests / 0 failures; lint, test typecheck and exact Deno entrypoint check exit 0; 43/43 browser tests. SQL migration/RLS fixtures unchanged, not rerun; no hosted/native claims.
- [x] Record approved decisions as resolved (not questions), new secret names without values, and the precise deployment/device/provider gates still open. Owner answers, decision packet and owner runbook reconciled. Main remains de39ee2; root untracked notes remain present; no parked worktree was written. No commit/push/deploy/provider configuration or tracker write in this follow-up.

### Review / verification for this follow-up

- Initial combined implementation: parent `npm test` passed **1,528/1,528**, lint and test typecheck exited 0, cached Deno checks for handler/reader exited 0, and the full 375x812 Playwright suite passed **43/43** on unique port 8216. Logs: scratch `tempo-reconcile-20261027/combined/`. This is the **pre-review-fix** run, not final verification.
- Independent reviews requested changes: billing customer binding, optional final-page handling, bounded embedded pagination, valid inactive entitlement handling and exclusion of promotional subscriptions; auth malformed OAuth callback parsing. All were fixed in the isolated lanes, integrated, and checked in the final parent run. No new feature/product/client cutover is included.
- **Final combined verification:** `npm test` **1,543 passed, 0 failed, 1,543 total**; `npm run lint`, `npm run typecheck:tests`, and `deno check --no-config --no-lock --node-modules-dir=none --cached-only supabase/functions/revenuecat-webhook/index.ts` all exit **0**; full Playwright **43 passed** on unique port **8217**. Exact entrypoint checking supersedes the earlier inherited-project cache issue; no package install or stub was used to make it pass. Logs: scratch `tempo-reconcile-20261027/final/`.
- Parent `git diff --check` passed and scoped credential-pattern scanning (positive control passed) matched **0 of 11 changed/new files** before this final documentation reconciliation. Manifest, lockfile, `AppRoot.tsx`, SDK bridge, migrations and SQL fixtures are unchanged from `3aaf6a7`. Root main freshly read as `de39ee289df63f933da855ae9c4a52863712fea8` with its existing untracked notes preserved.
- **Still open:** protected RevenueCat v2 key/project/webhook setup, explicitly approved hosted migration/function deployment and hosted verification, iPhone confirmation/email-change/reset/OAuth checks, and live subscription/transfer/refund response verification. Grace without a finite future provider expiry stays retryable/no-write; never synthesize access duration. Cross-isolate equal-millisecond ordering and ordinary event-derived overlapping-product expiry remain pre-cutover limitations. Existing Apple/legal/build/purge/beta holds are unchanged. These are not requests to re-approve decisions 1/3/5.

## 2026-10-27 autonomous local follow-up — earlier completed plan

Base: main `de39ee289df63f933da855ae9c4a52863712fea8` (PR #168). Latest owner request: do all safe work using subagents and prepare decisions. This plan supersedes older pending-publication checkboxes. No new push/PR/main merge, remote write, policy publication, cloud build, purge deployment/run/schedule or credential handling is authorized in this batch. Local verification and local commits are the deliverable; root and parked worktrees remain untouched.

### Lanes / overlap
- Auth: `claude/followup-auth-20261027`, port 8191. Owns AppRoot, Settings account controls, Supabase callback classification and their regressions. Preserve caller authorization and account-boundary semantics.
- Billing backend: `claude/followup-billing-20261027`. Owns new local-only RevenueCat webhook/schema/fixtures and tests. Do not change AppRoot/client entitlement behavior or beta grants; deployment and identity/transfer/beta policy gates remain explicit.
- Paywall/rating: `claude/followup-paywall-20261027`, port 8192. Audit current CTA against TEM-153 first; fix only confirmed compatible gaps. Own shared paywall/rating helpers and tests, not Settings/AppRoot; confirm recorded store ID before wiring and leave physical/public-listing verification pending.
- Dependencies: `claude/followup-deps-20261027`, port 8193 if needed. Audit exact lockfile; only evidence-backed compatible patch fixes that preserve online SDK 57 validation. Own manifest/lockfile and dependency report, not application code.
- Decisions researcher: scratch-only output; reconcile release/legal/Featurebase/build/purge decisions and proposed tracker updates without editing kept drafts, website checkout, or external state.
- Integration: `claude/followup-ready-20261027`, port 8194. Parent-owned plan, reviewed local changes and final decision packet; no writer overlap.

### Checklist
- [x] Pin current base; inspect ignored worktree root and available disk; snapshot root status; create isolated lane worktrees without touching parked work.
- [x] Baseline and execute auth/control/link fixes with RED/GREEN regression tests. Done locally on the integration branch (no-email controls, verified-ownership gating, auth-callback code-only route, typed-callback and memo tests). Android device behavior remains open.
- [x] Implement and exercise local-only webhook/schema preparation with replay/order/auth/expiry tests; leave client cutover and beta policy blocked. Done locally (isolated pgTAP 33/33, Deno check, unit tests). Not deployed or connected to RevenueCat; owner decisions 7 to 10 in the packet.
- [x] Audit/finish safe CTA and rating-link work; distinguish obsolete criteria, unpublished listing constraints and actual gaps. Done: CTA copy left as audited; Rate row iOS-only with failure alert and wiring test; App Store listing and device check remain (packet decision 13).
- [x] Triage all current dependency advisories and apply only safe compatible fixes, if any. Done: safe patch updates applied; 8 high entries remain from two advisories with no compatible fix (node-forge, zod); triage doc and audit evidence committed.
- [x] Reconcile stale release docs and prepare one evidence-backed decision packet, including exact next commands/approvals and proposed tracker updates. Done: packet refreshed with owner decisions 7 to 13; runbook and tracker reconciliation drafts are in the worktree.
- [x] Independent spec review, then quality/security review; fix and re-review valid findings. Four review rounds completed; every must-fix item is committed. Remaining items are owner decisions, device checks, or minor test-wording notes.
- [x] Parent-run full verification on the combined candidate; verify source/test inclusion and root/parked-worktree preservation; deliver decision packet and precise remaining gates. Done at 7401596: 1,507 unit tests, lint, typecheck, Deno, 43/43 browser, Expo Doctor 21/21. Root main unchanged at de39ee2; parked worktrees untouched. Nothing pushed, no PRs, no Linear changes.

### Dispositions / holds
- TEM-286: account-access code eligible; purge deployment/dry-run/live scheduling still held. No live deletion.
- TEM-305: server-only local preparation eligible; no remote provisioning, app cutover or beta-access policy changes.
- TEM-153/TEM-199: eligible for current-code audit and safe fixes; public Store listing and real-device behavior cannot be invented.
- TEM-299/TEM-273/TEM-313: draft/reconciliation/checklist preparation only; final age, counsel, website/App Store publication and console fields remain owner decisions.
- TEM-181 Day-5 banner, beta-unlock/grants, TEM-274 calendar, and separately managed analytics-vendor work remain parked. Do not reopen those decisions.
- TEM-322 Apple agreements/tax/banking, TEM-281 legal sign-off, TEM-297 sandbox purchases and TEM-312 device matrix are owner/external gates; prepare steps, do not claim execution.
- TEM-316 needs a reachable sign-out-during-rep flow before treating its old report as actionable; do not change timer behavior solely for the stale ticket.
- TEM-130 social proof requires a real public rating; no invented proof or placeholder statistic.

## TEM-305 — Dormant server beta-grant infrastructure (local only)

### Plan
- [x] Add one account-bound grant table and extend the existing invoker-safe effective-entitlement view with subscription OR valid grant semantics; owner/non-anon reads, service-role-only writes/revocation, no client grant endpoint or seeded cohort.
- [x] Add pgTAP coverage for table/view grants, owner isolation, anonymous and missing-claim denial, grant expiry/revocation, and subscription/grant OR behavior.
- [x] Add the authenticated client reader with strict owner/shape/expiry validation and typed unknown/error versus inactive results; do not wire it into AppRoot or change UI/EAS authority.
- [x] Add runtime reader tests first (RED), then implementation (GREEN); retain webhook and snapshot-order regression coverage.
- [x] Verify the migration against a cached local PostgreSQL container with `--network none`; update generated types only from that verified local schema.
- [x] Update `mobile/supabase/README.md` with local-only status and client-cutover gates; run isolated offline `npm ci`, tests, typecheck, and diff checks.

### Boundaries
- No cohort selection or grant rows beyond transaction-rolled-back synthetic test fixtures; no public grant endpoint.
- No AppRoot/UI/EAS changes or client-authority cutover while subscriber seeding, beta cohort/duration, and RevenueCat grace response remain unverified.
- No remote Supabase reads/writes, migrations, secrets, dependency changes, tracker edits, commit, stage, push, PR, or merge.

### Review / verification
- Offline scratch `npm ci --offline --no-audit --no-fund`: 767 packages installed; patched `react-native-svg@15.15.4` applied. Dependencies are physical under `C:/Users/ZEY/AppData/Local/hermes/cache/scratch/tempo-finish/premium-impl/deps`; no `.env` was copied or created.
- `npm test`: 1,563 passed, 0 failed. Focused entitlement reader tests: 7 passed, 0 failed. Test/typecheck logs are under scratch `tempo-finish/premium-impl/logs/`.
- Cached local PostgreSQL used `--network none`. Entitlement pgTAP: 60/60; snapshot-order pgTAP regression: 29/29. Both fixtures end in `ROLLBACK`; no grant rows persist.
- TypeScript: full app-source check via the isolated scratch config and the focused reader/test check both exited 0 with no diagnostics. The scratch config maps only local physical dependencies; no repo config was changed.
- Generated view row type matches local `information_schema` output (7 columns, timestamp/uuid/bigint types and nullable view fields). Migration and `current_user_entitlements` remain local and undeployed.
- `git diff --check` is clean. No `AppRoot`, UI, `eas.json`, live provider, tracker, or remote Supabase state was changed or read. Current client authority remains untouched; no grant endpoint/cohort/rows were added.
- Cutover still requires server credential provisioning, production subscriber reconciliation, approved beta UUID cohort/duration/revocation policy (and local-only tester binding), and verification of the live RevenueCat grace response.

### Future-dated grant activation follow-up

- [x] Cover active subscriptions beside future finite and permanent grants, preserving the finite subscription expiry.
- [x] Add pgTAP regressions for future finite and permanent grants with active finite/permanent positive controls.
- [x] Run the new checks against the current migration and confirm the expected RED failures.
- [x] Add `granted_at <= statement_timestamp()` to every grant-activation aggregate and confirm GREEN.
- [x] Rerun local PostgreSQL suites, mobile unit tests, lint, and diff hygiene; record exact results.

#### Verification

- RED against the original grant migration: pgTAP plans 64 + 29; assertions 47 (future finite) and 49 (future permanent) failed because each returned active. The existing finite/permanent positive controls passed; fixture rows were present in the authenticated view.
- GREEN after the predicate fix: 64/64 entitlement assertions and 29/29 snapshot-order assertions passed (93 total). The local PostgreSQL 15 container used `--network none` and `--rm`; test fixtures roll back.
- `npm test`: 1,563 passed, 0 failed. `npm run lint` and `npm run typecheck:tests` exited 0.
- No hosted Supabase reads/writes, client cutover, AppRoot/UI/config changes, or beta-policy changes were made.

#### Active subscription beside future grants

- The pgTAP fixtures now first prove both future grants inactive, then add active `user_entitlements` rows for those owners at `to_timestamp(4102444800)`. The future finite grant expires one day later, and its fixture plus the future permanent grant's null expiry are asserted explicitly.
- Restored-migration GREEN: entitlement suite 70/70 and snapshot-order suite 29/29 (99/99 total). The scratch mutation removed only `granted_at <= statement_timestamp()` from `permanent_grant_active`; assertion 54 (access remains active) passed while assertion 55 (subscription expiry) failed with NULL instead of `2100-01-01 00:00:00+00`. Restoring the migration copy matched the worktree source before GREEN.
- The future-finite expiry assertion covers the later-expiry boundary; no separate finite-predicate mutation result is claimed.
- Mobile checks: `npm test` 1,563 passed, 0 failed; `npm run lint` and `npm run typecheck:tests` exited 0.
- Logs: `C:/Users/ZEY/AppData/Local/hermes/cache/scratch/tempo-finish/grant-combined-regression/{mutation-red.log,green.log,npm-test.log,npm-lint.log,npm-typecheck-tests.log}`.

## TEM-274 — Cross-account recurring reminder privacy

### Checklist
- [x] Add behavioral coverage for unresolved/mismatched owners, verified same-owner and explicit local-only scheduling, legacy-unknown privacy, OS-await races, A-B-A generations, and cancellation retry.
- [x] Gate the entire daily/recurring/one-off reminder set on verified ownership; revalidate account generations and withdraw superseded requests.
- [x] Preserve the separate trial reminder and signed-out local-only behavior.
- [x] Run RED/GREEN, unit tests, lint, test typecheck, diff check, and Expo web E2E.

### Review
- RED: `npm test` failed 3/1675; unresolved identity and cache A/account B cases scheduled all 22 daily requests plus a private recurring request.
- GREEN: `npm test` — 1680 passed; lint and test typecheck passed; `git diff --check` clean; Playwright E2E — 62 passed, 1 skipped on port 8177.

## P1 retained-cache plan transaction safety

- [x] Read the prior findings, reproduce the existing failing test, and execute all seven callback/barrier probes before any production edit.
- [x] Inspect plan persistence, barrier draining, explicit adoption and rollback, both cloud adoption paths, account resets, and retry scheduling.
- [ ] Establish and validate a shared cache-incarnation and transaction-completion contract before modifying production.
- [ ] Implement compensation that precedes queued flush acknowledgment and remains retryable without holding the editor pending.
- [ ] Validate both cloud effects and queued React state updates, retained-cache auth changes, actual replacement, rollback, and reset priority.
- [ ] Prove the P1 regression and all existing tests pass.
- [x] Preserve the seven behavioral probes as durable project tests and rerun lint, test typecheck, full unit tests, and diff hygiene.

### Review

- Baseline full unit run reproduced 1822 passed, 1 failed, 1823 total. The focused original file reproduced 12 passed, 1 failed, 13 total. The seven scratch probes reproduced 3 passed and 4 failed.
- No production change is validated by these results alone. An auth-generation guard incorrectly revokes retained-cache repair, but removing it does not fix flush ordering or distinguish a replacement cache later owned by the same account.
- Existing blocked-repair tests require a failed save to settle while repair remains pending. Moving compensation into an awaited storage callback without separate caller and durability outcomes can violate that behavior. Existing generation-only replacement fixtures also need an explicit cache-replacement signal, without weakening their cross-account assertions.
- Both cloud adoption paths and same-owner reconciliation currently need shared transaction validation. The callback harness replaces React scheduling and reconciliation responses, so it cannot establish those paths or mounted effect ordering. A missing renderer is not proof that browser validation is impossible.
- Successful sign-out's pending-edit policy remains undecided and unchanged. No installation, remote write, commit, reset, stash, or phone-server change was performed.

### Final validation and blocker

- Added seven tests to `mobile/tests/persistenceBoundaryAuthority.test.ts` without changing its original thirteen tests. The full suite rose by exactly seven, to 1830 tests. Final result: 1825 passed, 5 failed. The original failure and four promoted regression failures remain visible, not skipped or weakened.
- Failing regressions cover retained-cache A-to-B-to-A auth observations, rejected sign-out with an in-flight plan write, pending repair across failed sign-in, and a flush that starts before compensation completes. In the flush case, final merged bytes passed; the failure establishes premature acknowledgment, not independently proven final corruption.
- Passing controls cover actual A-to-B replacement, replacement waiting on an already-running repair, and priority reset followed by same-owner cache reuse. These controls do not prove every adoption or rollback path safe.
- Final `npm run lint`, `npm run typecheck:tests`, and `git diff --check` exited 0. Both edited project files have matching CR and LF counts. SHA-256 comparisons confirmed `AppRoot.tsx`, `persistenceBarrier.ts`, and `useCloudSync.ts` remained byte-identical to this task's initial snapshot, including all preexisting work.
- Production implementation is blocked on an unvalidated transaction contract, not on the sign-out product decision. No candidate production fix was applied. The needed proof must distinguish the editor's failed-save result from durable transaction completion, keep failed compensation retryable ahead of flushes, and invalidate old-cache repairs on actual replacement without revoking retained-cache repair.
- Required missing validation includes failed compensation followed by retry, entering a boundary during compensation, same-owner actual replacement before a stale continuation resumes, adoption rollback with monotonic incarnation, real initial/foreground cloud adoption effects, current authorization checks after waiting, and mounted React scheduling. No browser or native lifecycle validation was run. `react-test-renderer` and `jsdom` do not resolve locally; `react-dom/client` and Playwright do. A browser-based mounted harness remains an available approach, not a completed check.
- Complete final unit output is at `C:/Users/ZEY/AppData/Local/hermes/profiles/developer/cache/terminal-output/out-1793961843-38328-4b00.log`. The named scratch suite logs contain only captured head/tail output and must not be treated as complete logs.

## TEM-274 Reps calendar review-fix continuation (2026-11-07)

- [x] Reconcile the candidate against all five outstanding review findings and preserve the prior candidate fixes.
- [x] Fix Home's next recurring occurrence selection after today's occurrence is completed; add a regression.
- [x] Give recurring templates a safe effective start date for historical projections without inventing past occurrences or unsafe migration.
- [x] Carry the recurring template escape route through the real start flow; add a regression.
- [x] Restore next-local-week training-frequency effective dates, preserve epoch-zero baseline and same-week edits, and handle DST.
- [x] Resolve consistency and calendar commitment targets from the same effective weekly history; remove or justify unused migration code.
- [x] Complete preference persistence/sync caller trace and add relevant regressions without changing unrelated storage semantics.
- [x] Run focused regressions, lint, test typecheck, full unit tests, Expo web E2E, and diff hygiene.
- [x] Conduct independent Standards and Spec reviews of the final diff; fix actionable findings and rerun affected checks.
- [x] Record final verification, reviewed SHA, and unverified device/hosted gates.

### Review

- Merged `origin/main` (TEM-324, PR #173) into the candidate and resolved the three AppRoot/test conflicts by keeping TEM-324's canonical owner-adoption machinery.
- Restored the plan-save pending wait and the retained-failure flush in `handleSignedIn`, and added the pending wait to `commitCloudOwnerChange`; `persistenceBoundaryAuthority` now models the prepared-commit callback and archive dependency.
- Home looks one full week ahead (today + 7), so completing today's weekly occurrence still surfaces next week's.
- New series persist `startsOnDayKey`; legacy series without one only project from today, so no history is invented and no migration is written.
- Recurring start setup now carries the template's saved escape route.
- Training-frequency changes again take effect next local Monday with DST-safe arithmetic; display and streak evaluate the same effective target; unused `migratePendingTrainingFrequency` removed.
- Unit suite: 2462 passed, 0 failed. `npm run lint`, `npm run typecheck:tests`, `git diff --check` clean. Full Expo web E2E on the merged commit: 96 passed, 4 gated skips; focused reps/training E2E after the cleanup commit: 28 passed, 1 skip.
- Independent Standards and Spec review at f4e28fc found: commitment card used the pending target, Settings said "this week", weekday edits still back-projected misses, and series edits erased saved escape routes. All four were fixed; the targeted re-review confirmed them end-to-end and raised two coverage gaps, which are now pinned by tests.
- Cleanup pass deduplicated the scheduled-rep intensity scale across both editors and removed the dead `getCommitmentHitsLastFourWeeks` duplicate. The remaining series escape-route authoring UI is an open product decision, and the inherited branch-wide diff cannot be reduced without discarding the candidate.
- Still unverified: native device flows, real notification delivery, hosted multi-device sync, hosted Supabase migration.

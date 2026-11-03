# Round 2 autonomous run: finish the TEM-297 batch follow-on

This file is the source of truth for the run. If the run pauses, the user resumes with `/goal resume`. On resume, re-read this file, `tasks/round2-plan.md`, and `tasks/goal-questions.md`, then continue from the first unchecked unblocked item in the Aim queue. Do not redo checked items.

Written 2026-10-23 from the owner's answers. Facts marked "verified" were checked in git or code that day. Re-check anything else before relying on it.

## Aim (reset 2026-10-24: read this first)

**Aim.** Finish every unblocked item in the queue below so each issue is ready: committed locally on its branch, lint, typecheck and tests green, both review axes done with dispositions, and UI checked with Maestro where the platform can faithfully represent the behavior. iOS-native behavior must be verified on iOS; Android checks count only for behavior demonstrably shared with iOS and never substitute for iOS-native validation. Playwright is for behavior tests only. "Ready" never means pushed, merged, PR'd, deployed, or verified on a physical device.

**Complete when.** Every queue item is ready, or recorded as blocked with its reason, and every item in section 5 is still listed as blocked with its owner decision. Blocked items never pause the run: record them in `tasks/goal-questions.md`, then continue with the queue.

**Decided 2026-10-24** (recorded in `tasks/goal-questions.md`; do not re-ask): real analytics stays off until the deletion gate exists (R2-Q18); the safety caps stand (R2-Q37); the live PostHog check and the 502 fix are parked (R2-Q38); current behavior stands (R2-Q39); TEM-321 stays discovery-only with its route hidden (R2-Q41); Settings-only opt-in, consent flag off (R2-Q43); recovered-Returned edits accepted as a known risk (R2-Q46); TEM-320 (old Q18, owner delegated, option b, mismatch cases only): a Returned rep with no recorded return shows "Finished without a recorded return" instead of "No return recorded", and one whose recorded return is under the minimum shows "Finished · back on task X min" instead of "needs Y min"; a Returned rep at or over the minimum keeps "Back on task X min · needs Y min" (B5), scoring unchanged; TEM-275 F5 read-only check allowed, no inserts; TEM-301 excluded from this run.

**Status snapshot** (2026-10-24; re-check heads before acting):

| Issue | Worktree (`.worktrees/claude/`) | HEAD | State and what is left |
|---|---|---|---|
| TEM-276 | `TEM-276-posthog-baseline` | `9786a4b` | Q35–Q37 committed locally; `delete-account` v7 live; live check parked; consent flag off. Left: E6 `feedback_sent` producer (after TEM-275 F2); whole-branch review after Q37. |
| TEM-289 | `TEM-289-log-it-integration` | `be77225` | Spec `deleg_45fdce8e` and final Standards re-review `deleg_d1c4a4de` passed. The at-or-over test now proves a new update-helper call occurs after Log it. Local-only test commit `be77225` contains the two tracked test files; the diagnostic spec remains excluded. Fresh checks: suite 1089/1089, lint/typecheck, diff check; caption Playwright 3/3 is from its prior run. Left: five Android/Maestro scenarios; no production changes. |
| TEM-318 | `TEM-318-clean-needs-no-urge-or-route` | `b14bfc3` | Stored-Returned test-only case explicitly proves a meaningful original return becomes non-meaningful after edit while preserving outcome/status. First review `deleg_3f943c82` findings fixed; fresh Spec/Standards re-review `deleg_94ab1cb2` passed with no must/should findings. Parent checks: suite 968/968, lint/typecheck and diff check pass. Local-only commit `b14bfc3` created; no production change. Left: owner confirmation of R2-Q47/Q49 and VoiceOver/TalkBack device check. |
| TEM-320 | `TEM-320-comeback-line-on-tem318` (new worktree) | `e73a81b` | 15 commits on `3865ac2`; B5 narrowed to option (b). Lint/typecheck, suite 992/992, Playwright 4/4, and a direct 200,000-session differential against exact `da8961c` copy and `3865ac2` scoring baselines pass with zero diffs/contradictions. The later piped rerun failed internally and is not counted. Both reviews in `deleg_f949804b` completed; Spec marked B5 partial because the earlier status snapshot was stale, now corrected here. Left: device checks. |
| TEM-292 | `TEM-292-voiceover-finish-sheet` | `8d5ac5d` | Clean; QA done. Left: issue-specific review; VoiceOver is the owner's. |
| TEM-294 | `TEM-294-dynamic-type-return-rate` | `656563d` | Clean. Left: round-2 QA and review; Q13 layout after the owner's device check. |
| TEM-275 | `TEM-275-review-and-feedback` | `7a34a8c` | F1 (`46ee080`) and the feedback form (`7a34a8c`) committed. Left: verify F2, then F3, F4, F5; check the base against TEM-276 `9786a4b`. |
| TEM-321 | none | n/a | Discovery only; gated (R2-Q41). |
| Drafts | `TEM-276-privacy-draft` | `4b9fe76` | Not reviewed in this pass. Left: G1–G2, docs only. |

**Unblocked queue** (up to ten lanes; one writer per worktree; dependencies in brackets):
1. TEM-289: run lint, typecheck:tests and tests; run section 7 self-QA and both reviews on the seven files; commit locally; build the branch locally (no EAS) and run Maestro flows on `emulator-5554`. If the build cannot finish, list emulator QA as pending with the reason.
2. TEM-318: confirm the reviews cover `8d735c0`; fix only verified must-fix or should-fix items; record R2-Q46 as accepted.
3. TEM-292: issue-specific review axis; fix only verified bugs.
4. TEM-294: round-2 QA and review; Android font-scale check with Maestro where possible; fix only verified bugs.
5. TEM-275: confirm the base; re-integrate onto TEM-276 `9786a4b` if behind; verify F2; finish F3 and F4 (tests; Maestro for UI); run F5 read-only with no inserts; record the output.
6. TEM-320 [after 2]: re-integrate onto the final TEM-318 head; apply the Q18 mapping (B5), test first; differential check; checks; both reviews.
7. TEM-276 E6 [after 5]: `feedback_sent` producer from the static allowlist, RED test first; then a whole-branch review after Q37.
8. Drafts G1–G2 [independent]: docs on `claude/TEM-276-privacy-draft` only; no publishing; flag for counsel.
9. After each item: update `tasks/round2-plan.md` with exact counts, commit hashes, and review dispositions.

Blocked items are in section 5. On resume, start at the first unchecked queue item whose dependencies are done.

## 0. Limits (assume all of these)
- PostHog account exists (owner, 2026-10-24). The PostHog MCP connector was not connected on 2026-10-24: the owner connected it by OAuth on 2026-10-24. Scope-gated tools (scout, vision, MCP registry) stay hidden until the owner reauthorizes it. All PostHog work follows section 0a. Tests mock all transport. Do not run `scripts/real-sdk-check.cjs` or any other harness that sends events unless section 0a approves it.
- Featurebase OAuth was completed by the owner on 2026-10-24. Read-only workspace discovery is recorded in section 0c; TEM-321 is back in scope subject to its issue-specific gates.
- Do not assume a device is available. Check for an already-running simulator/emulator; run automated checks if available. Physical phone/watch checks stay with the owner. Never report any check as passed unless it ran.
- No pushes, PRs, merges, Linear changes, App Store Connect, RevenueCat, Apple, EAS builds or submissions, or edge-function deploys.
- Do not change git config (including `core.hooksPath`), the root checkout, the TEM-297 worktree, `docs/design-audit/`, or any `.env` file. Never read or print secret values.
- Local commits only. Never stage anything under `tasks/`.

## 0a. PostHog policy (owner, 2026-10-24)
The owner has a PostHog account. The PostHog MCP connector is connected (2026-10-24). If calls fail with CONNECTION_REQUIRED, reconnect it with manage_connections (`posthog_mcp`). The wizard is available: `npx -y @posthog/wizard@latest`.
- Allowed without another question: read-only checks through the PostHog MCP (projects, settings, event and property lists, flags, insights, docs); the wizard in an isolated snapshot (below); SDK and code changes in the repo under the existing consent gate; the mapping migration written and verified locally; Context7 for PostHog docs; tests with mocked transport.
- Needs the owner's approval, recorded in `tasks/goal-questions.md` before the action: sending any real event to the project; changing project settings (region, IP discard, GeoIP, retention, session replay, autocapture, surveys, console capture, flags that reach users, alerts, members, billing); creating a personal API key or any secret; setting Supabase secrets; applying the mapping migration live; turning on the consent flag; deploying `delete-account`.
- Never: delete events, persons, or other data, including PostHog deletion endpoints; invite members; change billing; pass `--confirm` to a destructive PostHog tool unless the owner approved that exact action; print, paste, or commit a key. Keys stay out of chat, logs, and the repo. The public project key may go in `mobile/.env` (never committed).
- Login: the owner logs in through the browser. Do not handle passwords or one-time codes. Relay only the URL the wizard prints.
- Data: EU host only (`https://eu.i.posthog.com`). IP discard on. GeoIP off. Replay, autocapture, surveys, and console capture stay off. Exception capture stays within TEM-276 E8. The consent gate and `defaultOptIn: false` stay. The existing "Default project" is US Cloud (`api_host` us.i.posthog.com), with IP discard off and console and performance capture on (checked read-only on 2026-10-24). Never send Tempo data to it.
- Wizard: run only in a snapshot made from tracked files (`git archive`; no `.env`, no `node_modules`), never in a worktree or the root checkout. Use `--no-telemetry`. Assume it sends the snapshot's code to its service, so the snapshot holds tracked source only. Review every changed file. Port only what the consent gate and allowlists allow, through a reviewed commit. Do not run it against the existing US Default project: it would attach Tempo's code to a US project. Run it only after the EU project exists and the owner approves the AI step (R2-Q34).

## 0b. Resumed run decisions (owner, 2026-10-24)
Where this section conflicts with sections 0, 0a, 3, 5, or 6, it overrides them only for the specifically approved actions below.

Done:
- EU project settings (Default project, id 318308): autocapture, console logs, performance capture, web vitals, and heatmaps off. IP discard stays on, replay stays off. Re-application/read-back is being verified in this resumed turn.
- Mapping migration `20261023205459_posthog_identity_mappings.sql` applied to the Tempo Supabase project (`spzhyejksfcwwzhxldjr`) in one transaction via `supabase db query --linked` from a scratch workdir. Not via `db push`: remote history has drift (remote-only `20261023141801`, which the TEM-276 folder does not have). Read-back: table present, RLS on, one insert policy, `authenticated` INSERT only. History still lacks `20261023205459`; reconciling history needs owner approval before a future `db push`.

Approved (status 2026-10-24: the first two bullets are done; the third stays off, see Aim):
- Store the PostHog personal API key supplied by the owner only as Supabase secret `POSTHOG_PERSONAL_API_KEY` in project `spzhyejksfcwwzhxldjr`, with `POSTHOG_PROJECT_ID=318308` for the approved EU PostHog project. The key value must not be copied into repo files, task notes, or logs (R2-Q40); storage is pending verification.
- Deploy `delete-account` after the R2-Q37 race fix is committed and tested. The key is not needed for deployment. If an opted-in user has mapping rows and the key is absent, the function will fail closed and keep the Auth account; it will not silently delete only half the data.
- Turn on `ANALYTICS_CONSENT_UI_ENABLED` in the local code after R2-Q36 and R2-Q37 plus tests/review, and after the owner dispositions R2-Q43 (first-run onboarding funnel; see `tasks/goal-questions.md`). This does not publish the app or send events. Keep `defaultOptIn: false`; the user must still opt in. Once stored, the personal key removes the key-availability risk for account deletion, but no other gate is relaxed.

Recommendations accepted:
- Keep EU. The allowed host does not change.
- R2-Q35: commit the local types regeneration after lint, typecheck, and tests pass.
- R2-Q36: add one plain sentence to signed-in consent copy saying the server keeps a row linking the analytics ID to the account for deletion. Design skills are loaded.
- R2-Q37: option (a). Re-check mappings after the PostHog step and loop until none remain. Tests first.
- R2-Q38: live deletion test with a throwaway identity is approved. Run only after the key is securely stored in Supabase, the race fix is verified, and `delete-account` is deployed; never use real user data.

Deferred (owner):
- R2-Q38 PostHog deletion check (live test): deferred by the owner on 2026-10-24 for now. The conditions are met (key stored, race fix verified, function deployed); the deferral is the owner's choice. Status: `delete-account` version 7 is deployed; the live test returned 502 at the PostHog step (fail closed); cleanup verified; production has 0 mapping rows, so no real account is affected. Consent stays off (R2-Q43). Resume only when the owner says so; throwaway identity only.
- DPA. The owner cannot reach the browser.
- Wizard: not run. Its agent step needs separate AI approval. `warehouse` is not used.

TEM-276 order (one writer at a time in its worktree): identity-write move `317f3c9` (parent verification pending), types commit, consent sentence, race fix, deploy `delete-account`, consent flag last.

Still in force: no pushes, PRs, merges, or Linear changes; no PostHog events or deletion calls; no key printed, pasted, or committed; no `npm run db:types`. Do not release the local consent-flag change.

## 0c. Featurebase continuation (owner, 2026-10-24)
This section plus section 4 H reopens TEM-321. It supersedes older "no Featurebase organization/account/no calls/TEM-321 excluded" statements in `tasks/goal-questions.md` and the earlier `tasks/round2-plan.md` classification; preserve those as dated history until reconciled on resume. The authorization here is limited to OAuth/read-only discovery; code-only preparation follows section 4 H. This does not waive TEM-321's owner, privacy, age, audience, moderation, or plan gates, or change the prior Q6 decision that ideas belong on a public board while private feedback stays in Supabase.
- Verified: `hermes mcp test featurebase` passed. Read-only calls identify the connected brand as `Tempo` (ID `6adc1ec822e5bf74dc4342b8`) and an existing `Feature Request` board (ID `6adc1ec822e5bf74dc4341b2`). The board reports `postDefaults.visibility=public`; that does not establish the board's overall access mode. Guest controls, moderation, portal slug, and categories were not returned. Current Free-plan moderation availability remains unverified.
- No Featurebase posts, comments, contacts, or support records were read, and no workspace writes were made.
- Current local `featurebase` MCP policy exposes only `featurebase_whoami`, `feedback_boards_list`, `feedback_boards_retrieve`, and `search_docs`; trust is `untrusted`, with delete-like tools excluded. Keep this allowlist narrow; do not broaden it without a task-specific need.
- Continue read-only discovery and code-only work that does not depend on missing owner inputs. Do not guess the portal URL, access mode, board categories, status workflow, seed Requests, guest settings, or moderation plan. Do not expose an app route or enable production use before the exact HTTPS portal URL and TEM-321 privacy/age/launch gates are satisfied.
- No account creation is needed. Do not accept vendor terms, purchase a plan, contact the vendor, alter portal settings or content, enable guest submissions/comments, enable Featurebase-to-PostHog sync, add SSO/JWT/API keys, or send Tempo identity/session data without the specific approvals and gates in TEM-321. Keep TEM-275 private feedback separate.
- On resume, add the current Featurebase state to `tasks/round2-plan.md` and record any unresolved owner decisions in `tasks/goal-questions.md`; preserve existing dated history and never stage anything under `tasks/`.

## 1. Decisions: never wait
- Never pause for an answer. Never use clarify. A decision does not block the run.
- For each new decision: add it to `tasks/goal-questions.md` in the format of section 2, apply the default (section 3, or the question itself), mark it "applied default", and continue.
- Do not re-ask anything in section 3.
- Only the owner-only items in section 5 are blocked. List them as pending and skip them.

## 2. Question format
```
## R2-Q<n>: <title> [applied default | owner decided | open]
- Problem: what is wrong or missing, in plain words.
- Question: what needs deciding.
- Options: (a) ... (b) ...
- Recommendation: ...
- Applied meanwhile: what the code does now.
- Skipped: what was not done.
```

## 3. Decisions

Owner decided (2026-10-23). Do not re-ask:
- Run rules: local commits. Live writes to Supabase are allowed for this run, and the CLI may be used (section 6). PostHog follows section 0a (updated 2026-10-24: the account now exists).
- Scope: as much progress as possible on the remaining batch issues (section 4).
- Analytics only after opt-in (consent is the legal basis).
- PostHog data deletion: automatic, through a Supabase function calling PostHog's API, once a key exists. Code now, deploy later.
- Naming: "random analytics ID", never "anonymous". Explicit screen-name events are allowed. Automatic screen capture stays off.
- A route-only rep that reaches full target defaults to Escaped (Clean blocked).
- Clearing an escape route re-allows Clean but does not auto-select it, the same as urge removal.
- Review prompt: ask after the first Clean rep of 60 seconds or more, not after any rep. No "Enjoying Tempo?" gate. System prompt only. Keep the 2-second delay after the celebration, the 120-day cooldown, and one ask per app version. Never during onboarding. The private feedback form is always reachable in Settings.
- Minimum age 16 (Terms, privacy, store answers; counsel confirms).
- "Not really" feedback is stored in the private Supabase table `not_really_feedback` (live).
- TEM-289 Log it: the prompt states the exact focus time that comes off. "Count the urge but keep the time" is not adopted.
- Comeback minutes round down (4:59 shows 4.9).
- Linear, already authorized: TEM-314 and TEM-317 Done; TEM-51 Canceled.

Applied defaults (the owner did not answer, or asked for context; the owner may veto):
- 3, private feedback form: signed-in users only. Signed-out users see "Sign in to send feedback" and a mail link to support@focustempo.app (the address already printed in the public privacy policy).
- 7, TEM-321 Featurebase: active but gated; read-only discovery and code-only preparation are in scope under sections 0c and 4 H. OAuth and `postDefaults.visibility=public` do not establish board access or approve a public app surface; do not enable submissions/comments before moderation and age/privacy/owner gates are resolved.
- 8, TEM-320 wording: keep the built copy. For recovered reps (the app closed mid-rep), show "Back on task X min (estimated) · needs Y min".
- 10, emergency urge surf: not a rep, and never Clean, Escaped, or Returned. It stays out of rep counts, personal bests, and the Log's outcome filters (verified). Analytics: one feature event, `urge_surf_completed`, with no route name. Stored value unchanged.
- 12, TEM-289 copy: drop "so you're back under your target". Keep the amount.
- Q19, verify-rate-discard failure (already on base): report only.
- TEM-289 side issues ("Not now" logs nothing; only the first leave prompts): record only.
- TEM-294 text-size cap, TEM-294 title wrap at the largest size, TEM-292 pager reachability, TEM-292 Android back: record only.

## 4. Scope

Priority: bugs in built code, then approved features, then PostHog code, then drafts.

Historical heads (verified by git on 2026-10-23; each worktree was clean). The Aim section holds the current snapshot:

| Issue | Branch | Worktree under `.worktrees/claude/` | HEAD | Base |
|---|---|---|---|---|
| TEM-318 | claude/TEM-318-clean-needs-no-urge-or-route | TEM-318-clean-needs-no-urge-or-route | c34c93c | main e22fc87 |
| TEM-289 | claude/TEM-289-log-it-shows-away-time | TEM-289-log-it-shows-away-time | eb1b1c8 | main e22fc87 |
| TEM-320 | claude/TEM-320-comeback-length-rate-line | TEM-320-comeback-length-rate-line | da2c9c9 | main e22fc87 |
| TEM-292 | claude/TEM-292-voiceover-finish-sheet | TEM-292-voiceover-finish-sheet | 8d5ac5d | main e22fc87 |
| TEM-294 | claude/TEM-294-dynamic-type-return-rate | TEM-294-dynamic-type-return-rate | 656563d | main e22fc87 |
| TEM-276 | claude/TEM-276-posthog-baseline | TEM-276-posthog-baseline | 06317b2 | main e22fc87 |
| TEM-276 drafts | claude/TEM-276-privacy-draft | TEM-276-privacy-draft | 3e11ba8 | main e22fc87 |
| TEM-275 table | claude/TEM-275-feedback-table | TEM-275-feedback-table | d75acb8 | main e22fc87 |

Check each base with `git merge-base` before branching. PR #159 (base c0d0ac1) belongs to the owner: do not change it.

Lanes: up to ten subagents at once (owner, 2026-10-24: use many where faster or better). One writer per worktree. Ports 8111, 8112, 8113 (never 8099 or 8109). Preserve the listed starting worktrees; create a new worktree for any stacked integration branch.
- Lane A: TEM-318 (A1–A4), then TEM-320 (B1–B4).
- Lane B: TEM-276 (E1–E10), then TEM-275 (F1–F6) on a new branch `claude/TEM-275-review-and-feedback` made from the finished TEM-276 branch, with `d75acb8` cherry-picked in.
- Lane C: QA TEM-292 first (C1–C2); then TEM-289 (D1–D5) on a new branch from the verified TEM-292 head, cherry-picking the in-scope TEM-289 commits in original order; then the drafts (G1–G2) on `claude/TEM-276-privacy-draft`.
- After the lanes: QA and review TEM-294 (C1–C2), then a whole-branch review of every branch you changed.

For TEM-320, create a new branch from the verified TEM-318 head and cherry-pick the in-scope TEM-320 commits in original order. This checks the overlapping Rate code in the combined state without rewriting either existing branch. Record cherry-pick conflicts and their resolution.

Overlaps: TEM-318 and TEM-320 both change `RateSessionScreen.tsx` and `trainingMetrics.ts`, so run them in sequence and record the merge risk. TEM-276 and TEM-275 both touch `AppRoot.tsx` and Settings, so they share Lane B. TEM-289 and TEM-292 both touch `TimerScreen.tsx` on different branches; record the merge risk. TEM-289 must not touch `AppRoot.tsx`.

### A. TEM-318 (Clean rule)
- A1. Decision 11: clearing an escape route makes Clean allowed but not auto-selected. RED test first. The owner's own Clean tap still selects Clean.
- A2. Decision 10: add tests that a surf is never counted as a rep, a Clean, a personal best, or a match for the Log's Clean, Returned, or Escaped filters (`isCountableFocusRep`, `personalBests.ts`, `logFilters.ts` `matchesOutcomeFilter`). Do not change the stored value.
- A3. Stats: add a test that legacy Clean reps with urges stay in the Clean total (history unchanged) and are left out of "Longest clean rep" (`personalBests.ts` lines 21–28). Report it. Do not change it.
- A4. Re-run lint, typecheck:tests, npm test, and `tests/verify-tem318-clean-rule.spec.ts` at 375x812. The earlier "9 passed" was a subagent's report. Re-run it.

### B. TEM-320 (comeback line)
- B1. Recovered reps (decision 8): "Back on task X min (estimated) · needs Y min". RED test first. Copy change: load the design skills first (section 7, step 2).
- B2. Confirm the built wording by test in `getRateComebackLine` (`trainingMetrics.ts`): "Finished without a recorded return", "Finished · back on task X min", "Back on task X min · needs Y min", "No return recorded".
- B3. Re-run `tests/verify-tem320-comeback-line.spec.ts` at 375x812.
- B4. Scoring must not change. Keep or add the equivalence check.
- B5. Old Q18, decided 2026-10-24 (owner delegated the choice; option b, mismatch cases only). Only a Returned rep whose line would contradict its saved outcome changes: with no recorded return it reads "Finished without a recorded return" (not "No return recorded"); with a recorded return under the minimum it reads "Finished · back on task X min" (not "needs Y min"). A Returned rep at or over the minimum keeps "Back on task X min · needs Y min", so acceptance criterion 1 holds there. The first two acceptance criteria are overridden for Returned reps under the minimum or with no return only; the third wins. Built wording only; scoring, saved outcomes, and timer logic are unchanged. The mapping is already built and pinned, so no new behaviour is added. The 200,000-session differential check (scratch script outside the repo) must show zero scoring, status, or outcome diffs, zero Rate-line diffs for reps at or over the minimum, and zero Returned lines that say "No return recorded" or "needs" with a return under the minimum.

### C. TEM-292 and TEM-294 (built; device checks pending)
- C1. No feature work. QA and review them on their current heads. Fix real bugs only.
- C2. Re-run checks and the specs: `verify-had-to-go-caption.spec.ts` (TEM-292); `verify-w4e3.spec.ts` and `verify-analytics-preview-layout.spec.ts` (TEM-294).

### D. TEM-289 (Log it and away time)
- D1. Decision 12: remove "so you're back under your target" from the crossed copy (`sessionHelpers.ts`, the function that builds the leave prompt message; the crossed branch is around line 76). Keep the amount. RED test first.
- D2. Verify the wiring first. eb1b1c8 changed `TimerScreen.tsx` (13 lines), `sessionHelpers.ts`, and two test files, and imports `liveActivityAfterCorrection` into `TimerScreen.tsx`. Check every call site. If the wiring is incomplete, finish it: after Log it, (a) if the corrected rep is under target, reset `targetReached` and re-arm the server push the same way pause and resume do (find that code in `TimerScreen.tsx`); (b) if the rep is still at or over target, keep the push cancelled; (c) update the widget after every correction. Use existing functions only.
- D3. Tests first for each new behavior. Mutation-check the helper and the wiring: break it, see a failing test, restore byte-for-byte.
- D4. Invariant check (section 8) against main.
- D5. Device checks pending (section 5).

### E. TEM-276 (PostHog code, no account)
Starting point: `06317b2` adds the consent-gated client, constants, a 673-line test file, and 9 added lines in AppRoot. There is no consent UI and no onboarding or feature events yet. Verify this first.
- E1. Baseline on the branch: lint, typecheck:tests, npm test, with exact counts. If `node_modules` is missing, run `npm ci < /dev/null` and record the exit code.
- E2. Verify: with no key, no client is created. Before opt-in, nothing is sent (mocked transport). `defaultOptIn` is false. Dev builds are disabled (match the SDK option the branch uses).
- E3. Consent screen, built but switched off by a constant (`ANALYTICS_CONSENT_UI_ENABLED = false`). Copy names PostHog, says what is sent, and says how to turn it off. Calm and plain. Load design skills first. Revoke retries the stored "denied" write, with a test.
- E4. Re-apply the stored consent after every `reset()`. Call `reset()` on sign-out, account deletion, account switch, and server-side session loss (SIGNED_OUT with no in-app sign-out). Test each.
- E5. Screen events from one hook, static route names only. The AppRoot change is limited to the hook call.
- E6. Onboarding events: `onboarding_started`, `onboarding_step_viewed`, `onboarding_step_completed`, `onboarding_completed`, `onboarding_exited`, with static step names. Feature events from a static allowlist of IDs (for example `rep_started`, `rep_saved`, `urge_surf_completed`, `log_entry_edited`, `feedback_sent`, `analytics_consent_changed`). Never send escape-route values, goals, notes, names, emails, account IDs, or free text. Applied privacy default R2-Q10: send no PostHog events for signed-out or anonymous sessions until a safe deletion path for those IDs exists; for signed-in users, persist the private mapping before initializing or sending events.
- E7. Test the init options: session replay, autocapture, feature flags, surveys, console capture, and GeoIP-related options are off.
- E8. JS exceptions only, with `before_send` stripping messages. Test it.
- E9. Replace "anonymous" with "random analytics ID" in code, comments, test names, and copy (grep the branch).
- E10. Deletion, code only. Add a private mapping table (one row per permanent user and random analytics ID; support multiple devices) with RLS allowing only a real non-anonymous signed-in user to insert their own mapping, and no app-role read, update, or delete. Use a unique `(user_id, analytics_id)` key. Add the consent-gated app-side mapping write and tests; if the mapping cannot be persisted, keep analytics disabled. In the existing `delete-account` Supabase function, look up every mapped analytics ID and delete its PostHog data before deleting the Auth user; if there is no mapping, skip PostHog. If a mapped ID exists but the PostHog secret is missing or the delete call fails, do not delete the Auth user; return a retry-safe error and retain mappings. Auth-user deletion then cascades the mapping rows. Test ordering, no-mapping, missing-secret, API failure, success, and caller recovery with mocked fetch. No live PostHog calls outside section 0a. Keep Apple Sign In/revocation behavior unchanged. Consult current PostHog documentation via Context7 before implementing SDK/API details. Write the migration and verify it locally; do not apply it or deploy the function. The personal key is a server secret only, never in the repo.

### F. TEM-275 (feedback form and review trigger)
Branch `claude/TEM-275-review-and-feedback` from the finished TEM-276 branch. Cherry-pick `d75acb8`.
- F1. Review trigger (approved): replace the current first-rep trigger with "first Clean rep of 60 s or more". Clean means the saved outcome is Clean under the TEM-318 rule. Exclude emergency surfs, Recovery, and manual entries (applied default; personal bests exclude the same). Not during onboarding (`userState.onboardingComplete`). Keep the 2 s delay, the 120-day cooldown (`rating.ts`), and one ask per app version (a new optional preference field; old data stays valid). Put the decision in a pure helper under `shared/lib`. RED tests first. Find the current trigger near the rating code in AppRoot (around lines 2160–2175 in the TEM-318 worktree) and `shouldRequestAppStoreRating`.
- F2. Feedback form in Settings (find the screen with Sign out and Delete account). A textbox: trim; reject empty; limit 1000 characters (the table rule). Insert only `user_id`, `body`, `app_version`, `platform` into `not_really_feedback`. No `.select()` after the insert. Show success, and a calm retry message on failure.
- F3. Signed-out users: "Sign in to send feedback" and a mail link to support@focustempo.app.
- F4. Tests: validation, payload shape, error path, signed-out path. Playwright at 375x812 for the Settings entry. If the page needs a live session, record that check as pending.
- F5. Read-only live check: the live `not_really_feedback` policies match the migration (use the CLI or a read-only query; check `supabase <cmd> --help` first). Record the output. Insert no test rows.
- F6. Design skills before any UI change. Copy: calm and plain, no shaming, no new colours.

### G. Drafts (branch `claude/TEM-276-privacy-draft`; docs only; no publishing)
- G1. Terms: minimum age 16 (`docs/legal/terms-of-service.md`, currently 13+ near line 16). Change only the age statements that conflict. Mark for counsel review.
- G2. Privacy policy: age 16+; PostHog (EU Cloud, Frankfurt, opt-in, random analytics ID, screens, onboarding steps, feature events, sanitized error reports, no replay, no GeoIP); the feedback table; deletion (server-side, once a key exists); remove "anonymous". Record the conflict with the live line 31 (TEM-280) as a question.

### H. TEM-321 (Featurebase product-ideas board; reopened, gated)
- H1. Before code work, re-read TEM-321 and comments read-only and save the full issue snapshot to `tasks/round2-spec/TEM-321.md`. No Linear writes.
- H2. Continue read-only discovery and code-only work that needs none of the missing owner inputs. Do not invent the HTTPS portal URL, access mode, categories, status workflow, or seed Requests; record unresolved gates in `tasks/goal-questions.md` and keep the app route unavailable until they are satisfied.
- H3. Production enablement requires the issue's age/audience and privacy/legal gates, an owner-provided portal URL and board configuration, and verified Request moderation before any guest submissions. Keep Featurebase comments and guest submissions off unless separately approved; do not alter existing guest voting or access settings without the matching decision.
- H4. No account creation is needed. Do not accept terms, buy a plan, contact the vendor, write or publish board content, enable Featurebase-to-PostHog sync, add SSO/JWT/API keys, or send Tempo identity/session data without the specific approval and issue gates.
- H5. At this edit, the root `main` checkout is dirty and one commit behind `origin/main`. Re-check before coding; do not edit the root checkout, and use only a clean isolated worktree with a verified permissible base.

### I. Excluded, with reasons
- TEM-297 and PR #159: the owner's RevenueCat work. Not touched.
- TEM-301: Apple credentials and Apple Sign In/revocation behavior. No Apple-related deletion behavior changes; analytics cleanup is scoped to E10.
- TEM-278, TEM-305, TEM-153: RevenueCat or the monetization decision.
- TEM-299 store answers: App Store Connect; also blocked by TEM-280 and TEM-281.
- TEM-312: needs an EAS development build and an owner device run.
- TEM-313, TEM-273, TEM-322, TEM-199: App Store Connect or Apple.
- TEM-181: blocked by TEM-297.
- TEM-286, TEM-316, TEM-274: outside this batch.
- TEM-130: needs a real App Store rating.
- TEM-280 and TEM-281: owner decisions and counsel. Code parts are in E and G.
- TEM-298: overlaps TEM-276. Record the overlap; do not build it separately.

At the start, re-list open Linear issues (read-only). Classify any new one and record it. Do not implement it.

## 5. Blocked items (excluded from completion; owner decisions)
- Device checks:
  - TEM-289: (1) left at 24:00, back at 27:00, Log it right away; (2) the same with the phone locked (widget at 25:00); (3) back at 21:40 with 5 min away, Log it at 25:10 (expect 25:00 focus: 0:10 comes off, because the target floor applies per Q11); (4) still over target after Log it (corrected overtime); (5) force-quit during the prompt, then reopen.
  - TEM-292 and TEM-318: VoiceOver and TalkBack. TEM-294: Dynamic Type at the largest size, then the Q13 layout decision (owner). TEM-320: optional.
- PostHog: live deletion check and the 502 fix parked (R2-Q38). Consent flag stays false (R2-Q43). Real analytics stays off until the cross-device deletion gate is designed and approved (R2-Q18). The PostHog key pasted in chat is not confirmed revoked. DPA deferred. Migration history drift deferred (R2-Q44).
- Featurebase/TEM-321: OAuth and read-only discovery are complete (section 0c). Remaining owner gates: exact HTTPS portal URL, access mode and participation controls, board categories/status workflow/seed Requests, Request moderation and plan availability, age eligibility, and privacy/legal sign-off. No workspace writes or production app enablement yet.
- Supabase: enable leaked-password protection (dashboard).
- Git: unset `core.hooksPath` (it points to a missing folder).
- Counsel: confirm the minimum age of 16 (Philippines, EU). Publish the privacy policy and terms.
- App Store Connect: age rating 16+; privacy answers.
- Linear: rewrite TEM-275; status changes; close duplicates (TEM-276, TEM-298, TEM-280).
- PRs and merges: the owner decides. Record merge risks in the final reply.
- TEM-301 (Apple token revocation): excluded from this run (owner, 2026-10-24); needs Apple credentials later.
- Privacy policy: `docs/legal/privacy-policy.md:31` and `:65` must change before the SDK ships. Owner and counsel publish; drafts are in scope (section 4 G).

## 6. Live-write policy (decision 1)
- Supabase: the CLI is allowed. Check `supabase <cmd> --help` first. Use `SUPABASE_ACCESS_TOKEN` from the environment; never print it or pass it as an argument. Read-only checks are always allowed.
- New migrations: write and verify locally. Apply live only if a feature needs it now and the change is additive (new table, column, or policy; no drops, no data rewrites). Read it back after applying. Record the commands and output.
- Destructive changes, loosened RLS, and data deletes: never this run. Record a question.
- No test rows in live tables. No test accounts. No edge-function deploys.
- PostHog: section 0a. Featurebase: owner-authorized OAuth read-only discovery only, as scoped in section 0c; no workspace writes, portal changes, terms acceptance, plan purchases, or production enablement until the TEM-321 gates and exact action approvals are satisfied.

## 7. Loop for every code item
1. Read the issue (Linear, read-only) and its comments. Turn the acceptance criteria into a checklist in `tasks/round2-plan.md`. Save the issue text to `tasks/round2-spec/<ISSUE>.md` (untracked) for the review step.
2. UI or copy change: load impeccable, design-taste-frontend, ui-ux-pro-max, mobile-app-ui-design, and mobile-ios-design. Motion: also the motion skills named in AGENTS.md that are installed. Navigation or native: also react-native-architecture.
   For Supabase schema, auth, RLS, or Edge Function changes, load `supabase` and `security-review`; follow their current-docs, RLS, CLI, and Edge Function verification requirements. For PostHog SDK/API changes, use Context7/current docs before coding. Do not use real PostHog transport.
3. RED: write failing tests first (test-driven-development skill). Confirm each fails for the expected reason.
4. GREEN: the smallest change, in the existing style. Prefer native props and existing helpers.
5. Checks in `mobile/`: `npm run lint`, `npm run typecheck:tests`, `npm test`. UI visual checks: Android emulator plus Maestro (owner correction: Playwright is not accurate for UI). Playwright is for behavior tests only: `PLAYWRIGHT_PORT=<lane port> npx playwright test --config=tests/playwright.config.ts tests/<spec>` at 375x812. The config does not reuse a running server, so do not start Expo on the same port. If an emulator build or Maestro run cannot finish, list it as pending with the reason. Compare failures to the pinned base; classify confirmed pre-existing failures separately and still require all changed-scope checks to pass.
6. Self-QA: find bugs in your own change before review. Probe: exactly 60 s and a 0 target; very long reps; negative or missing fields; legacy rows without new fields; recovered reps; edited reps; day-boundary times; back, cancel, and double-tap; offline; signed-out and signed-in; large text; empty and error states; page and console errors during Playwright runs. For each new guard: break it, confirm a test fails, restore byte-for-byte. Each bug gets a RED test, then a fix. For exploratory checks of the Expo web preview, load the dogfood skill.
7. Code review: run the `code-review` skill on `git diff <base>...<branch>` (base from section 4; for a stacked branch, its stack base). It runs two independent parallel reviews: Standards and Spec. Give it `tasks/round2-spec/<ISSUE>.md`, the pinned base, and the applicable standards sources. Confirm the base resolves and the diff is non-empty; run the deletion audit when files/exports/routes are removed. Read both reports. Sort findings into must fix, should fix, and safe. Load `receiving-code-review` and verify each finding against the actual code before acting. Fix in-scope must-fix and should-fix items. Send out-of-scope findings to the questions file.
8. Re-run the checks and repeat self-QA plus both code-review axes after every fix. Continue until automated checks pass and no valid in-scope must-fix or should-fix finding remains. If the goal turn budget pauses the work, record the exact remaining loop state; do not call the branch sound or complete.
9. Commit with a conventional message and the ticket number (for example `fix(rate): ... (TEM-318)`). Verify with `git log -1`. Scan the diff for secrets (keys, tokens, `.env` values). Stage named files only.
10. Record in `tasks/round2-plan.md`: issue, branch, base, commit, changed files, check results with exact counts, QA findings fixed, review findings fixed, device checks pending.

### Subagent execution (`delegate_task`)
- **Default to parallel lanes:** When two or more substantive tasks can proceed independently and parallel work can shorten wall-clock time or improve coverage, dispatch separate lanes concurrently rather than handling them serially in the parent. For code review, always run separate read-only Spec and Standards lanes in parallel; add focused security, concurrency, native/platform, or test-fidelity lanes when those risks materially apply. Do not create duplicate lanes without distinct scopes.
- **Boundaries:** Use up to ten concurrent lanes. Keep shared-file edits serial and use one writer per worktree. For gated work, prefer read-only discovery that stays inside the gate. Do not authorize external or paid agents or actions outside this run's scope.
- **Before dispatch:** Give every lane a specific task, base/head/worktree, allowed files and operations, side-effect limits, acceptance evidence, return format, and runtime cap. Reviewers are read-only and return an explicit verdict or no-finding with evidence-backed file:line references; writers report changed files, exact checks/counts, and commit. Record batch/lane IDs and status in `tasks/round2-plan.md`.
- **Collect and recover:** After a handoff or delay, call `delegate_task(action=list)`; a lane leaving the live list is not a result. Treat missing, empty, interrupted, timed-out, or unknown reports as missing evidence, never as “no findings.” Re-dispatch only unusable lanes with a focused prompt and carry forward partial evidence; after a provider/API failure, try another available model/provider when appropriate. Continue independent work while lanes run; do not poll transcripts to wait.
- **Integrate:** The parent independently verifies substantive findings and test/commit claims, resolves conflicts, and records each lane's execution status, result, and disposition in `tasks/round2-plan.md`. Re-run relevant checks after fixes. Child reports are evidence leads, not proof; the parent owns integration and completion. Record new questions in `tasks/goal-questions.md` and apply the goal's defaults without pausing.

## 8. Invariants (keep the widget and Live Activity from regressing)
- Do not change `mobile/modules/**`, `mobile/plugins/**`, `mobile/supabase/functions/send-live-activity-push/**`, `mobile/supabase/functions/register-live-activity-push/**`, or `mobile/supabase/functions/_shared/liveActivityGuards.ts`. If a change seems necessary, record a question and skip that part.
- `mobile/src/modules/liveActivity.ts`: change only for a tested call-site fix, and explain it in the record.
- `mobile/src/app/AppRoot.tsx`: no changes for TEM-289. Other changes are limited to the wiring each issue names.
- At each commit, run `git diff --name-only <base>...HEAD` and check these paths; record the result.
- Stats must agree with the Clean rule for new reps; the tests pin it.

## 9. Start, stop, resume
- Pre-flight, in order: (1) confirm the heads in the Aim snapshot and record any that moved; (2) confirm each worktree you will change has no uncommitted tracked changes. If it has some, inspect them and record them. Do not discard them. Commit only a finished, tested change for an in-scope issue; (3) read AGENTS.md, docs/agent-workflow.md, and tasks/lessons.md if it exists; (4) read `mobile/supabase/functions/delete-account/index.ts`, `mobile/src/supabase/auth.ts`, and the delete-account caller in `AppRoot.tsx`; define the narrow analytics cleanup addition and preserve existing Apple Sign In/revocation behavior; (5) re-list open Linear issues (read-only) and classify them; (6) run baseline checks on each branch you will change, with exact counts; (7) confirm ports 8111–8113 have no listeners before use. Record all of it in `tasks/round2-plan.md`.
- Create worktrees only for new branches: `git worktree add -b <branch> .worktrees/claude/<name> <base>`. Never delete a worktree or branch. Never reset, rebase, or pull main.
- Stop when every item is done with checks green and the loop closed, or blocked only by section 5 items (recorded). Do not claim completion while a planned check has not run. Load verification-before-completion before the final reply.
- If the turn budget pauses the run, the user resumes with `/goal resume`.

## 10. Final reply (the judge reads only this; make it self-contained)
- Aim check: each completion criterion in the Aim section, met or not, with evidence.
- Base SHAs; branches with final HEADs; worktrees created.
- A table of completed items: issue, branch, commit(s), changed files, checks (lint, typecheck:tests, npm test counts, Playwright result), QA findings fixed, review findings fixed, device checks pending.
- Not done, with reasons (section 4 I and section 5).
- Every question added this run, copied in full from `tasks/goal-questions.md`.
- Linear updates you would make (for the owner).
- Merge risks.
- Not touched: pushes, PRs, merges, Linear, PostHog (except section 0a), Featurebase workspace writes/portal settings/production enablement (read-only OAuth discovery is in section 0c), App Store Connect, RevenueCat, Apple, EAS, edge-function deploys, secrets, git config, the root checkout, the TEM-297 worktree, `docs/design-audit/`.

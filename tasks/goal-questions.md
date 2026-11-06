# TEM-297 batch: questions

Base at launch: claude/TEM-297-revenuecat-sdk at c0d0ac1 (PR #159 head). The run appends each question here as: issue, why it matters, options, recommendation, what was skipped.

## [Retired — use recommended policy default] Q1. TEM-301 (chain with TEM-286): deletion blocks on Apple failures
- Issue: TEM-301 (excluded this run; needs Apple credentials).
- Why it matters: mobile/supabase/functions/delete-account/index.ts returns before deleteUser on every Apple failure path. No authorizationCode gives 400 apple_reauth_required. Missing signing config gives 503 not_configured. A token exchange or id_token failure gives 502 apple_revocation_failed. A subject mismatch gives 403 apple_account_mismatch. A revoke failure gives 502 apple_revocation_failed. TEM-301 requires deletion to complete when the code or token is missing and when revocation fails. TN3194, quoted in TEM-301, says deletion must still be fulfilled without a token.
- Options: (a) complete deletion when the code is missing or revocation fails, log the stage, and keep the 403 mismatch block so the user signs in again; (b) keep blocking and change TEM-301's acceptance criteria; (c) complete deletion for every Apple failure, including mismatch.
- Recommendation: (a).
- Skipped: any change to deletion behavior. The goal forbids it this run, and TEM-301 is excluded.

## [Decided 2026-10-23 — building as TEM-318] Q2. TEM-318: when a rep can be saved as Clean
- Why it matters: decides which reps can be saved as Clean. It changes the Clean total, personal bests, Deep Cut, and clean achievements.
- Decided by owner (2026-10-23):
  - A named escape route blocks Clean, the same as an urge (Q2.1).
  - The check is live. Removing the route (or a recovered-rep urge) makes Clean available again.
  - Only block Clean. No "Remove an urge" control for timer reps (Q2.2).
  - Saved reps keep their stored outcome and counts (Q2.3).
  - The rule applies on Rate and in Reps → Edit (Q2.4).
  - When Clean is blocked: greyed out, with the hint "Clean needs no urges or escape routes." (Q2.5).
- Build choice for your check: a route-only rep (no urge) now defaults to Escaped instead of Clean, because Returned needs a real return. If Clean was picked and then a route is named, the pick moves to Escaped (or Returned if there was a real return). Removing the route brings back the Clean default, unless another outcome was picked.
- Please confirm: a route-only rep that reaches its full target also defaults to Escaped. Keeping the Clean default while greying out Clean would show a default that cannot be saved, so I don't recommend that.
- Status: built on local branch claude/TEM-318-clean-needs-no-urge-or-route (not pushed; HEAD 404f13f). Owner approved decisions 1 and 2 on 2026-10-23: recovered reps keep their saved outcome (Clean allowed, not auto-selected); a save-time guard refuses Clean on reps with an urge or escape route, except reps already saved as Clean (history unchanged). Guard being built (deleg_936aa01e). Linear status unchanged (Backlog). Device check of the greyed-out Clean is still needed.

## [Resolved by scope — no extra surfaces] Q3. TEM-320: wording and the optional extra surfaces
- Why it matters: the acceptance criteria fix the rate-screen text ("Back on task X min · needs Y min", "No return recorded"). Open questions in the issue remain: exact wording, a line on the leave screen, and needed time at plan selection.
- Options: show the line on the leave screen too (yes/no); show the needed time at plan selection too (yes/no).
- Recommendation: rate screen only, as the criteria say. Timer: keep the existing line and make the text larger, with no second countdown (my default; confirm on device).
- Skipped: the leave-screen line and the plan-picker line.

## [Retired pending flow validation — no normal sign-out route found] Q4. TEM-316: offline sign-out and the server push row
- Why it matters: sign-out is refused offline during a rep with a Live Activity, because the server push row must be turned off first. The first acceptance criterion is an open decision.
- Options: (a) sign out locally and queue the push-row deactivation until the device is online; (b) sign out locally and let the server row expire; (c) keep refusing offline.
- Recommendation: (a), with a regression test that the old account gets no updates after sign-out.
- Skipped: all code. Not eligible until decided.
- User asked how sign-out could be reached during a rep. Source check: the Sign out button is in AnalyticsScreen.tsx:811-825; AppRoot.tsx:2433 limits the bottom navigation to dashboard/log/profile/recovery, and its tab wrappers are disabled while screen is timer (:3259-3269). I found no normal in-app route to the Sign out button during a rep. Validate whether the issue describes a reachable user flow before treating this as a product decision.

## [Retired — use conservative recovery default] Q5. TEM-286: policy for unverified and anonymous accounts
- Why it matters: Delete Account shows only for verified accounts with an email. An unverified sign-up has no session, so it cannot reach deletion. The issue says the owner chooses the policy first.
- Options: (a) recovery path: resend verification from sign-in; (b) cleanup after a retention window (needs an approved retention policy); (c) documented policy only.
- Recommendation: (a) plus a documented policy, with no automatic deletion without an approved retention policy. The owner should confirm whether anonymous sign-in is enabled in production; I cannot check production auth settings.
- Skipped: all code.

## Q6. TEM-275: where "Not really" feedback is saved
- Why it matters: the issue leaves the destination open ("TBD; a Supabase table is the likely default"). A new table is a production schema change. Negative feedback is private, so it needs a private place.
- Featurebase correction (2026-10-23): I said Featurebase is public-only. That was wrong. Featurebase can run a private portal, but every visitor must log in (SSO, or invites by email domain or email). TEM-321 keeps v1 public because a private portal means linking Tempo accounts to Featurebase, which needs its own privacy design.
- Why Featurebase still does not fit this path: an in-app form could only send into a private board through an API key or SSO, which TEM-321 forbids in v1. Public boards also show text to other users once published, and even held text is still sent to Featurebase.
- Options: (a) a private Supabase table, deleted with the account (needs your approval; a production schema change); (b) your support inbox, support@focustempo.app, opened through the user's mail app (no build and no storage, but not the in-app form TEM-275 asks for); (c) a second vendor's private board (more vendor and privacy work).
- Lanes (Featurebase question, 2026-10-23): feature requests and ideas go to the public Featurebase board (TEM-321). Private feedback goes to the private destination chosen here. Bugs use TestFlight's feedback channel, which App Store Connect already provides (TEM-276).
- Decided 2026-10-23: option (a), a private Supabase table. Approved by you.
- Proposed design (default unless you object): one table for "Not really" feedback. Stores the text, the time, app version and platform. Linked to the account, so deleting the account deletes its feedback. Only the owner can read it; the app can only insert the user's own rows. Kept until you delete it or the account is deleted. Keep Featurebase for public ideas only (TEM-321).
- Not checked: other vendors' current plans and prices.
- Disclosure note: Apple's optional-disclosure exception for feedback forms has strict conditions. Treat the form as disclosed until counsel says otherwise.
- Skipped: no table created, no migration applied, no code. Open: can feedback be sent without an account? Tempo also works without one, and feedback from those users could not be tied to them for deletion. Recommendation: signed-in users only; others use the support email.

## [Research running — decision after the research] Q7. TEM-298, TEM-276, TEM-280: PostHog settings
- Problem: PostHog has many settings, and the privacy text, App Store answers and code must all match. The owner wants a researched base stack, not guesses.
- Status (2026-10-23): a subagent is researching PostHog's defaults, best practice, Chris Raroque's guide and Week 1 retention. It writes tasks/posthog-research.md. Not decided yet.
- The seven choices I listed earlier were my drafts, not research. Do not treat them as decisions.
- Already decided in TEM-280 (2026-10-17): PostHog ships in v1; opt-in by default; anonymous only (no account IDs or emails); IP discarded at project level; screen capture off; no session replay in v1; no goals, notes or escape-route values in events.
- Still open for the owner: project region, signing the DPA, legal basis or consent wording, retention and deletion mapping, and the policy and App Store disclosures.
- Overlap: TEM-276's dashboards, source-map uploads and native crash work go beyond v1. Close TEM-276 as a duplicate once the baseline is agreed.
- Skipped: PostHog project, keys, events, package install, policy edits, Linear edits.

## [Deferred by owner — dedicated session requested] Q8. TEM-274: planned-rep calendar
- Owner decision: leave this parked. The owner wants a dedicated session focused on fixing this feature.
- Skipped: planning and implementation until that session.

## [Closed — obsolete, done 2026-10-23] Q9. TEM-51: dashboard streak chip
- The Home screen has no streak chip. The streak is still computed elsewhere (lifetime longest streak, weekly consistency).
- Done: Linear status set to Canceled, with a comment saying why. Reopen or write a new issue against the current Home screen if a streak should come back.

## [No decision now — blocked by TEM-297] Q10. TEM-181: partly built on base
- Why it matters: commit 233e0a5 (Day-5 reminder: trialReminder.ts and tests) is on base. The rest of the criteria (Day 0 banner, Day 5 in-app copy with price, Day 7 entitlement branches, mid-trial cancel banner, downgrade paywall once) are not on base. They depend on TEM-297, which is excluded.
- Options: keep open as a whole, or split the entitlement-independent parts into a new issue.
- Recommendation: keep open. Split out the Day 0 banner and Day 5 copy only if you want them before TEM-297 lands.
- Skipped: all code (blocked).

## Q11. TEM-289: what "Log it" should do with time away
- What the app does now: when you come back from leaving the app during a rep, it asks "If an urge pulled you away, log the return," with Not now / Log it. Log it removes the away time from the rep's clock and records an urge. Not now changes nothing, so the away time still counts. The prompt shows no minutes, and its copy "No effect on this rep either way" is wrong about the clock.
- Phone turned off: the leave is only recorded when the device is not locked (TimerScreen.tsx:696, deviceLockState.ts). So a locked or off phone should not raise the prompt, on builds where the lock check works. Not tested on a device.
- Your idea (log counts as an urge, but keep the time): I don't recommend it. Away minutes would count toward the goal, so the timer could say the target is reached while you were off-app. The urge would also sit inside focus time.
- Recommendation: keep the two answers. "Log it" = an urge pulled me away (remove the time and record the urge). "Not now" = not an urge (time counts, which covers work checks on your phone). Change the copy to say what Log it does, and show the minutes before you tap it.
- After TEM-318: logging an urge also makes the rep not Clean. A rep you returned from still counts as Returned, which is a success.
- Decided 2026-10-23: approved, on the condition that the prompt clearly says how much focus time comes off, for the automatic prompt and for a manual urge. Checked in code: the amount is not always the full away time. Nothing comes off if the target was already reached before leaving. Focus time stays at the target if the away time would pass it. Build in progress on claude/TEM-289-log-it-shows-away-time (copy and a read-only helper only). Keep separate from the already-merged timing fix (PR #150).

## [Choice implemented — device check pending] Q12. TEM-292: the dismiss scrim behind the finish-early sheet may stay focusable
- Issue: TEM-292 (committed as 0414821).
- Why it matters: the sheet's backdrop is an unlabeled Pressable inside the overlay. VoiceOver may still be able to focus it while the sheet is open. Acceptance criterion 1 covers background timer controls; the scrim is part of the overlay, so it is not explicitly covered.
- Options: (a) hide the scrim from assistive tech (accessibilityElementsHidden on it), since Keep going is already the accessible close path; (b) give the scrim a label such as "Close" and leave it focusable; (c) leave it as is.
- Recommendation: (a), confirmed on a device.
- Skipped: none for the scrim after cc2517f. The scrim change was applied (see status below). Owner can revert.
- Status: applied in cc2517f: accessible={false} on the tap-only scrim, per the review's should-fix (Keep going remains the labeled dismiss). Device check should confirm VoiceOver skips the scrim.


## [Device check only — not an owner choice yet] Q13. TEM-294: layout if the largest text size breaks the title
- Issue: TEM-294 (committed as cd952dc).
- Why it matters: at the largest Dynamic Type size, the percentage may take most of the row. The title "Return rate" may then break mid-word. This is an estimate; the device check is pending.
- Options: (a) stack the percentage below the title at large sizes (layout change, not implemented); (b) cap the percentage with maxFontSizeMultiplier (may not stop the title break); (c) accept the result.
- Recommendation: decide after the device check. If the title breaks, choose (a).
- Skipped: any layout change now, because the device check has not run.
- Reviewer evidence (review of cd952dc, read-only): at AX5 the percentage scales to about 3.57x on iOS (RCTUtils.mm:383) and has no flexShrink, so on a 320pt iPhone the title and the percentage may overlap. These are estimates; widths were not measured. The smallest fix is `maxFontSizeMultiplier={2}` on that Text, a native prop that AC1 allows. This is an owner decision because it limits the user's text-size setting, so I did not implement it. The device check (AX5 on 320pt and 375pt iPhones, at 0%, 45%, and 100%) is required before AC2 can be signed off. docs/tempo-app-store-code-readiness-checklist.md:115 requires that check. Round 12 review (read-only, deleg_bf86510e): React Native multiplies a fixed lineHeight by the font-size multiplier when allowFontScaling is on (iOS RCTAttributedTextUtils.mm:229-232; Android TextAttributes.kt:81-84), so the fixed line box does not clip the percentage. The remaining risk is width: the percentage has no flexShrink, and "58%" has no spaces, so at the largest size on a narrow screen it can overflow or wrap inside the number. Only the device screenshot settles it.

## [Possible follow-up only — confirm on device] Q14. TEM-294: the title "Return rate" may break mid-word on base too
- Issue: out of scope for TEM-294 (observed in review of cd952dc).
- Why it matters: the title in the same card (AnalyticsScreen.tsx:1294) also scales without a cap, and the reviewer estimates it may break mid-word at AX5 on base as well. TEM-294's criteria do not cover the title.
- Options: (a) open a separate ticket for the title; (b) fold the title into TEM-294 (changes its scope).
- Recommendation: (a), so TEM-294 keeps its scope.
- Skipped: any change to the title.

## [Device check only — not an owner choice yet] Q15. TEM-292: can VoiceOver reach the dashboard pager under the timer?
- Issue: TEM-292 (committed as 0414821 and cc2517f).
- Why it matters: AppRoot keeps the four dashboard tabs mounted in a pager (AppRoot.tsx:3423-3437). Non-tab screens, including the timer, overlay that pager with absoluteFill (AppRoot.tsx:3443), and the timer's ScreenTransition is box-none (ScreenTransition.tsx:40). pointerEvents="none" on the inactive tabs stops touches, not VoiceOver. The sheet's accessibilityViewIsModal hides the overlay's own siblings (ViewAccessibility.d.ts:297); the pager is outside the timer screen, so it is not covered. Acceptance criterion 1 names background timer controls only. The device check decides whether dashboard controls are reachable.
- Options: (a) accept, and verify on a device; (b) if reachable, hide the pager from assistive tech while a rep is active (an AppRoot.tsx change, which this run does not make); (c) present the sheet with an RN Modal (a structure change).
- Recommendation: device check first. If VoiceOver reaches dashboard controls, open a separate issue for (b).
- Skipped: any AppRoot change. Criterion 1 does not name the pager, and the goal serializes AppRoot work.

## [Resolved — use the rendered-tree test] Q16. TEM-292: does acceptance criterion 3 ("a static test") mean a source-level test?
- Issue: TEM-292 (commits 0414821, cc2517f, c9362fe, deea662).
- Why it matters: criterion 3 says a static test confirms the chosen native accessibility property is set. The issue's test plan says 'Static test for the accessibility property.' Its wording is the owner's to confirm. Read as a source-level check, it is not covered: the only source-regex test checks reduced-motion timing. The current tests read the rendered tree instead, which checks the values the app passes to native: accessibilityViewIsModal on the sheet, accessibilityElementsHidden on the two wrappers, and accessible=false on the scrim.
- Options: (a) accept the rendered-tree test as the static test; (b) also add a source-level regex test.
- Recommendation: (a). A source regex checks the text, not the value that reaches the native view.
- Skipped: adding a source-level regex test.

## [Out of scope — possible follow-up, not a current decision] Q17. TEM-292: Android back with the finish-early sheet open
- Issue: out of scope for TEM-292 (found in the round-3 review of c9362fe).
- Why it matters: mobile/src has no BackHandler (git grep at c9362fe finds none). Android hardware back while the sheet is open is not handled by the sheet. The overlay predates this branch, so the gap is not new, but Android users often close overlays with the back gesture.
- Options: (a) a follow-up issue: close the sheet on Android back, a small TimerScreen change with a test; (b) leave as is.
- Recommendation: (a), as its own issue, since the TEM-292 criteria do not name back handling.
- Skipped: any change to back handling.

## [owner delegated 2026-10-24; decided: option (b) mapping] Q18. TEM-320: the Rate line can disagree with a rep that saves as Returned
- Issue: TEM-320 (committed as 8c8e6ce).
- Why it matters: AppRoot's onFinish sets outcome 'returned' on any rep that had an urge and was finished deliberately (target hit or "I'm done early"), with no recorded return required. The Rate screen starts with the Returned chip selected. The new line reads "No return recorded" because no urge has a recorded return. The issue's criterion says both numbers 'cannot disagree', so on this rep the line and the saved outcome do.
- Options: (a) keep the line factual ("No return recorded") and accept the mismatch; (b) use different wording for this case, such as "Finished without a recorded return", which needs owner approval; (c) make only a recorded return that meets the minimum count as Returned. That takes three changes: drop the reached-target route in hasMeaningfulReturn (trainingMetrics.ts:102-103; cells A1 and B1), drop the wall-clock fallback for urges with no recorded return in getUrgeComebackSeconds (trainingMetrics.ts:70; cells A2 and B2), and drop the deliberate-finish preset in AppRoot onFinish, which saves Returned without requiring a recorded return. Each one changes saved outcomes or the timer's banked indicator, so TEM-320 excludes them. Family B needs the same choice: (a) accept, (b) wording, or (c) the changes above.
- Measured (parent, scratch check, 200,000 random sessions): the line disagrees with the saved Returned outcome in four cells, in two families. Family A, the line says "No return recorded": (A1) the rep reached its target with an urge and no recorded return, 20,646 cases; (A2) the urge has no recorded return, but the span from the urge to the end of the rep meets the minimum (scoring's wall-clock fallback), 7,100 cases. Family B, the line says "Back on task X min · needs Y min" with X under Y: (B1) the rep reached its target and its recorded return is under the minimum, 12,396 cases; (B2) the recorded return is under the minimum and an unrecorded urge meets the wall-clock fallback, 3,847 cases. The Rate line and the timer's return indicator count only recorded returns (trainingMetrics.ts:75; TimerScreen.tsx:1191-1200; base logic unchanged). Scoring also counts an urge with no recorded return through its wall-clock span (trainingMetrics.ts:70 and :108; base scoring trainingMetrics.ts:81-90). So scoring and the timer can disagree too: in B2 the timer shows the comeback not banked while the saved outcome is Returned. That timer gap exists on base; this branch does not change it. Acceptance criterion (c) reads: 'Both numbers come from the same functions that scoring and the timer use, so they cannot disagree.' The first clause is met: X and Y call the same helpers. The second clause is not met in the four cells above. The disagreement stays open until the owner chooses wording or a scoring rule.
- Recommendation: (b), with wording the owner approves. Scoring stays unchanged.
- Skipped: any change to the outcome rule, scoring, or timer logic in this run.
- Owner decided 2026-10-24: the owner said 'use whatever you think is best' for this item, which replaces my earlier reading of 'Ok keep'. Decision: option (b), applied to both families. Returned reps with no recorded return show 'Finished without a recorded return' (already an applied run decision in the TEM-320 spec, line 64). Returned reps whose recorded return is under the minimum show 'Finished · back on task X min' instead of 'needs Y min' (families B1 and B2). Why: it is the only option that meets the 'cannot disagree' rule without changing scoring or outcomes, and the owner had already approved this copy direction. Scoring, saved outcomes, and timer logic are unchanged. The issue's first two acceptance criteria are overridden for Returned reps only; the third wins. Known and not changed: in B2 the timer's bank indicator and scoring's wall-clock fallback can disagree (pre-existing on base; separate follow-up if wanted).
- User response: agrees with clarifying the displayed copy and leaving scoring/outcomes unchanged. The assistant may use "Finished without a recorded return" as the copy; no scoring change.

## [Known pre-existing test failure — separate follow-up, not a decision] Q19. verify-rate-discard.spec.ts: one test already fails before TEM-320
- Issue: none. Found while verifying TEM-320.
- Why it matters: 'Rate offers Discard rep only for a rep with no urge, and it leaves no saved rep behind' (tests/verify-rate-discard.spec.ts:54) fails at deea662 and at 8c8e6ce with the same error. The Discard rep button is found, but Playwright never sees it as visible, enabled, and stable after 'Keep rep' closes the confirm sheet, so the test times out after 30 s. RateSessionScreen.tsx and the spec are identical between c0d0ac1 and deea662. The file's other test passes. The cause is not known: it could be a real layout or animation problem on the Rate screen, or a spec timing problem.
- Options: (a) a separate issue to investigate and fix the app or the spec; (b) mark the test as known-failing until then.
- Recommendation: (a). Do not fold it into TEM-320.
- Skipped: any change to the Rate screen or the spec in this run.

## [Not a product decision — leave unrelated folder untouched] Q20. Root checkout: untracked docs/design-audit/ appeared during the run
- Issue: none (repo hygiene). Found while checking root status after TEM-320.
- Why it matters: the root checkout must stay as found. Its status matched the snapshot at 15:40, and it now also shows ?? docs/design-audit/. That folder holds an onboarding and paywall design audit (9 screenshots, about 1.7 MB), AUDIT.md (dated 2026-10-23, repo main @ e22fc87), and tools/measure-contrast.ps1. Files were written 15:39 to 15:48. No transcript from this batch's delegations mentions it. The transcripts that mention audit tools belong to other delegation runs with unrelated goals (deleg_194045a7, deleg_74489cce, deleg_9f6d3afb, deleg_5ce467a0). The batch did not create or modify it, and it was not deleted.
- Options: (a) keep it as a design-audit record; (b) move it out of the root checkout; (c) delete it.
- Recommendation: decide after checking which session produced it. Do not delete it without that check.
- Skipped: moving or deleting it in this run. Another process owns it, and this run must leave the root as found.

## [Resolved by default — label recovered value as estimated] Q21. TEM-320: the Rate line shows a comeback length for recovered reps that was inferred, not recorded
- Issue: TEM-320 (commits 8c8e6ce to 1b03b0e), found in the Round 12 whole-branch review (deleg_bf86510e).
- Why it matters: for a recovered rep (the app was closed mid-rep), RateSessionScreen.tsx:127-132 builds the return from the recovered urge (buildRecoveredReturnPauses), not from a return the user recorded. The Rate line shows X from that inferred return, "Back on task X min · needs Y min", as if it were measured. Before TEM-320 no comeback length was shown, so this text is new.
- Options: (a) keep as is; (b) label X on recovered reps as an estimate (copy change, needs owner approval); (c) show "No return recorded" for recovered reps instead (changes the criterion's line rule for those reps).
- Recommendation: (b), with wording the owner approves. Scoring stays unchanged.
- Skipped: any change to the line or to recovered-rep scoring in this run.

## [Resolved — keep current truncation] Q22. TEM-320: does 'to one decimal place' mean truncate or round for X?
- Issue: TEM-320 (commit 8c8e6ce; the rounding comment is at trainingMetrics.ts:84).
- Why it matters: the criterion says X is 'the longest comeback in the rep, to one decimal place.' The code floors to a tenth of a minute (trainingMetrics.ts:85). A 299-second return therefore reads 4.9. Rounding would read 5.0, and the line would say 'needs 5 min' while scoring fails the 4.98-minute return. Truncation keeps the line from reading as met before scoring is.
- Options: (a) keep truncation (current behavior); (b) round to the nearest tenth, which shows 5.0 for 299 seconds.
- Recommendation: (a), since the criterion asks that the two numbers not disagree. The owner should confirm.
- Skipped: any change to the rounding in this run.
- Plain version: the line rounds down, so 4 min 59 s shows 4.9, not 5.0. Rounding would show 5.0 for a return that scoring still treats as too short.
- Decided 2026-10-23: keep rounding down, no change.
- Status (2026-10-23): only on the TEM-320 branch (25f0a98). TEM-320 is deferred, so main is unchanged.

## Archived owner decision queue (superseded by the authoritative round-2 decisions below)
The bullets that were here are stale. Use the round-2 section at the end of this file and `tasks/round2-goal.md`; do not treat the old questions as open blockers.

## Retired / non-decision notes
- Q1 default: complete Tempo deletion when Apple authorization/revocation fails, but still block an Apple identity mismatch. Implementation remains excluded from this batch.
- Q3 default: Rate screen plus the existing timer only.
- Q4: do not ask for a policy decision unless a reachable sign-out-during-rep flow is identified; current source inspection found no normal route.
- Q5 default: offer verification recovery; do not auto-delete without an approved retention policy. Production anonymous sign-in status remains unknown.
- Q10 remains blocked by TEM-297; no split is requested now.
- Q12 is implemented; VoiceOver device verification remains pending.
- Q13–Q15 are device checks or a possible follow-up, not present owner decisions.
- Q16 uses the rendered-tree test; no source-text test is needed.
- Q17 is a possible separate Android follow-up, not part of TEM-292.
- Q18 wording: "Finished without a recorded return"; keep scoring/outcomes unchanged, per user approval.
- Q19 remains a known test failure to investigate separately.
- Q20 remains untouched until the unrelated folder's owner is known.
- Q21 default: label the recovered return value as an estimate; leave scoring unchanged.
- Q22 default: keep truncation, so 4:59 displays as 4.9 rather than 5.0. This remains the TEM-320 branch's behavior; no rounding change was made.






## [Decided 2026-10-23] Review prompt trigger (TEM-275 sentiment gate dropped)
- Owner approved ("Ok for the review timing thing"). Ask after the first Clean rep of 60 seconds or more, not after any rep.
- No "Enjoying Tempo?" gate. System prompt only. Private feedback form always reachable in Settings (TEM-275 option b).
- Keep: 2-second delay after the celebration, 120-day cooldown, one ask per app version. Never during onboarding.
- Withdrawn: the earlier "3rd Clean rep" suggestion. No source supports the number 3.
- Evidence: no controlled timing test with published conversion for the native prompt. The 13.5% figure is from a fake prompt copying the iOS dialog. Do not use it as a benchmark.
- Build: not started; in the next run's scope. No Linear issue is created by the run.

## [Historical report — current status and remaining work are superseded by the authoritative round-2 decisions below] Batch deleg_936aa01e
- TEM-318 save-time guard: c34c93c. Subagent reports 956 passed. Device check pending.
  Open: (a) emergency urge surf still stores Clean with one urge and one route; (b) clearing an escape route still re-selects Clean.
  Restore and sync paths copy stored outcomes as-is. Covered by decision 2 (history unchanged).
- TEM-289 STRICT item 2: eb1b1c8 on top of 05fe939. Subagent reports 954 passed. Four device checks pending.
  Open: the copy "so you're back under your target" can be false after a late tap.
  Not fixed: a server push already in flight can land after a correction (needs a server change).
- TEM-276 PostHog foundation: 06317b2. Subagent reports 985 passed; real-SDK check 26/26; iOS export exit 0. No consent screen.
  Not built: onboarding-step and feature-use events (track() has no callers), server-side deletion, consent screen.
  Open: cold-start Application Installed/Opened events are dropped by consent timing.

## Round 2 decisions and verified state (2026-10-23; authoritative)
- Scope: make as much progress as possible on unfinished batch issues. No need to wait for the owner.
- Live writes to Supabase and PostHog are allowed in principle, but no PostHog account/key or Featurebase organization is available now. The goal makes no calls to either service and does not wait for an account. Featurebase/TEM-321 is excluded.
- Consent is the legal basis. Only opt-in analytics; use the phrase "random analytics ID", not "anonymous". Explicit screen-name events are allowed; automatic capture/replay stays off.
- PostHog account deletion cleanup is approved as automatic through a Supabase function. Code, tests, and local migration only this run; no deploy. The round-2 goal uses a private per-user-to-random-ID mapping for every opted-in device. Applied failure default: if a mapped ID exists but PostHog deletion fails, preserve the mapping and do not delete the Auth user, so the owner can retry. This avoids losing the only ID needed to delete PostHog data.
- TEM-275: the private `not_really_feedback` table was explicitly approved and its migration was applied live. Goal defaults to signed-in-only submissions; signed-out users get a sign-in message and a mail link to the support address already shown in the privacy policy. No live test inserts.
- Review ask is approved after the first Clean rep of 60 seconds or more, not after any rep; system prompt only; keep the 2-second celebration delay, 120-day cooldown, one ask per app version; never during onboarding. Private feedback remains in Settings.
- Minimum age 16; counsel confirmation and publishing remain owner work.
- TEM-289: show exactly how much focus time comes off; remove the inaccurate phrase "so you're back under your target" while keeping the amount.
- TEM-320: keep the built copy and scoring; recovered reps show "(estimated)"; comeback minutes truncate (4:59 displays 4.9).
- TEM-318: a route-only rep reaching target is Escaped. Clearing an escape route allows Clean but does not auto-select it.
- Emergency urge surf: not a rep and excluded from Clean, rep counts, personal bests, and Log outcome filters. Existing storage value is `completed`; preserve it. Analytics event `urge_surf_completed` may be built, but this run never sends it to PostHog.
- TEM-314 and TEM-317 are Done in Linear; TEM-51 is Canceled. No more Linear changes in this run.
- Verified branch heads, all worktrees clean at check: TEM-318 c34c93c; TEM-289 eb1b1c8; TEM-320 da2c9c9; TEM-292 8d5ac5d; TEM-294 656563d; TEM-276 06317b2; privacy drafts 3e11ba8; TEM-275 migration d75acb8. All listed branches have merge-base `e22fc87` (`main`). Recheck before changing anything. Previous suite counts were worker reports and are unverified; rerun them. No lanes have started.

## Round-2 questions raised while writing the goal (defaults applied; not blockers)
### R2-Q1 [applied default]: signed-out feedback destination
- Problem: signed-out users cannot submit to the private account-linked table.
- Question: what can they do instead?
- Options: (a) show a support mail link; (b) hide the feedback entry.
- Recommendation / applied meanwhile: (a), `mailto:support@focustempo.app`, since this address is already published in the privacy policy. The user can later veto it.
- Skipped: anonymous feedback storage.

### R2-Q2 [applied default]: table name
- Problem: `not_really_feedback` is narrower than a general feedback textbox.
- Question: rename the existing table?
- Options: (a) keep the existing schema; (b) create a rename migration.
- Recommendation / applied meanwhile: (a), no migration for a naming-only improvement.
- Skipped: table rename.

### R2-Q3 [applied default]: manual entries and review asks
- Problem: manual entries differ from a completed focus rep.
- Question: can a manual entry trigger the system review prompt?
- Options: (a) yes; (b) no.
- Recommendation / applied meanwhile: (b), consistent with manual entries being excluded from personal bests.
- Skipped: prompting after manual entries.

### R2-Q4 [applied default]: delete analytics IDs across devices
- Problem: an installation can have its own random analytics ID, so deleting one saved ID could miss another device's data.
- Question: how should deletion find all IDs for an account?
- Options: (a) store a private row for each opted-in device ID per user; (b) delete only the current device's ID.
- Recommendation / applied meanwhile: (a), with account-ID-based rows inaccessible to app roles and IDs deleted before Auth deletion.
- Skipped: assuming a single device ID per user.

### R2-Q5 [applied default]: surf storage value
- Problem: the surf is stored as `completed`, the same value Clean uses.
- Question: migrate old surf rows to a distinct stored outcome?
- Options: (a) preserve the stored value and enforce exclusions in shared counting/filter logic; (b) migrate the storage model.
- Recommendation / applied meanwhile: (a), and pin the exclusions with tests.
- Skipped: a history/data migration.

### R2-Q6 [applied default]: legacy Clean totals
- Problem: old Clean reps with urges count in the Clean total but not in "Longest clean rep".
- Question: rewrite old history or retain its existing interpretation?
- Options: (a) preserve history; (b) recalculate legacy stats.
- Recommendation / applied meanwhile: (a), tested and reported; do not alter history.
- Skipped: historical recalculation.

### R2-Q7 [applied default]: TEM-289 adjacent behavior
- Problem: "Not now" logs nothing, and only the first app leave prompts.
- Question: expand TEM-289 to change those separate behaviors?
- Options: (a) include them; (b) keep scope to the approved away-time correction.
- Recommendation / applied meanwhile: (b), avoid scope creep; record adjacent issues only.
- Skipped: changes to Not now or repeat prompts.

### R2-Q8 [applied default]: TEM-298 overlap
- Problem: TEM-298 overlaps the TEM-276 PostHog baseline.
- Question: build it separately?
- Options: (a) separate implementation; (b) record overlap and avoid duplicate work.
- Recommendation / applied meanwhile: (b).
- Skipped: duplicate TEM-298 work.

### R2-Q9 [applied default]: PostHog deletion failure
- Problem: deleting the Auth user before analytics cleanup succeeds can erase the mapping needed to retry deletion.
- Question: what should happen if the PostHog delete request fails?
- Options: (a) preserve the account/mapping and return a retryable error; (b) delete the account and leave analytics cleanup unresolved.
- Recommendation / applied meanwhile: (a), for privacy and retry safety; this is code-only and mocked in tests, with no PostHog calls or deploys.
- Skipped: best-effort deletion that loses the mapping.

### R2-Q10 [applied default]: analytics for signed-out users
- Problem: account deletion can only remove analytics IDs the server has mapped to that account; signed-out/anonymous sessions have no such mapping.
- Question: should PostHog track those sessions before a deletion path exists?
- Options: (a) track with no account mapping; (b) disable analytics for signed-out/anonymous sessions for now.
- Recommendation / applied meanwhile: (b), because it avoids collecting opted-in analytics that cannot be removed through the approved account-deletion flow. For signed-in users, persist the mapping before sending events.
- Skipped: PostHog events for signed-out or anonymous sessions.

## R2-Q11 [applied default]: TEM-276 consent control location
- Problem: the consent control must remain easy to find so a person can revoke it later, but the acceptance criteria do not name a screen.
- Question: add it to the existing Settings data section or create a new Settings route?
- Options: (a) use an existing Settings section; (b) add a dedicated route.
- Recommendation: (a), using the existing Settings layout and control.
- Applied meanwhile: the gated consent control lives under Settings → Your data; the constant stays false.
- Skipped: a new route or navigation entry.

## R2-Q12 [applied default]: TEM-276 revoke-write retry budget
- Problem: if AsyncStorage fails to save `denied`, a later launch could restore an earlier grant.
- Question: how should a failed revoke write be retried?
- Options: (a) retry once immediately, then surface an error; (b) retry indefinitely in the background.
- Recommendation: (a), a bounded retry that avoids hidden unending work.
- Applied meanwhile: revoke disables capture immediately, retries one failed `denied` write, and surfaces a UI error if the retry also fails.
- Skipped: an unbounded background retry.

## R2-Q13 [applied default]: TEM-276 consent-change telemetry
- Problem: the event allowlist needs a way to record opt-in without collecting telemetry after someone withdraws consent.
- Question: should `analytics_consent_changed` be captured for revocation too?
- Options: (a) capture a `granted` event only after successful opt-in; (b) emit a `denied` event immediately before disabling capture.
- Recommendation: (a), so a withdrawal stops PostHog capture immediately and does not send one last event.
- Applied meanwhile: allowlist only the static `choice: 'granted'` value and emit it after successful opt-in; no event is sent for revoke.
- Skipped: PostHog telemetry about denied/revoked consent.

## R2-Q14 [applied default]: TEM-276 PostHog deletion is asynchronous
- Problem: the PostHog bulk-delete API returns 202 when it accepts a deletion job; event and person deletion finish asynchronously, so queue acceptance is not proof of completion.
- Question: must the Supabase Auth user remain until PostHog reports completion, or is a complete, error-free accepted job sufficient before Auth deletion?
- Options: (a) treat the documented queue acceptance as successful handoff and let PostHog finish deleting; (b) add durable per-account deletion-job state and delay Auth deletion until the provider status endpoint confirms completion.
- Recommendation: (a) for this code-only scope: a durable accepted request contains the mapped distinct IDs, and delaying account deletion requires a separate resumable workflow. Validate the provider's complete response shape and treat missing/malformed/error responses as failure.
- Applied meanwhile: call PostHog before Auth deletion; require the documented acknowledgement fields and an empty `deletion_errors` list. Record that data removal completes asynchronously.
- Skipped: a new background/polling workflow and any PostHog live call.

## R2-Q15 [applied default]: TEM-276 onboarding exit event meaning
- Problem: selecting the free option completes onboarding, but the current flow emits both `onboarding_exited` and `onboarding_completed` for that same action.
- Question: should a normal free completion also count as an onboarding exit?
- Options: (a) keep completion and interruption distinct; (b) emit both for the free choice.
- Recommendation: (a), so the funnel does not count a successful completion as an exit.
- Applied meanwhile: emit `onboarding_exited` only when the app backgrounds during active onboarding, with the last static step; free choice emits completion only.
- Skipped: an exit event for the completed free-choice flow.

## R2-Q16 [applied default]: TEM-276 exception type privacy
- Problem: JavaScript `Error.name` is an arbitrary string, so keeping any exception type could send user-provided text despite removing the message.
- Question: should unknown/custom exception types pass through, or map to a fixed safe type?
- Options: (a) allow only standard JavaScript error type names and map others to `Error`; (b) accept any type string.
- Recommendation: (a), because exception grouping does not justify transmitting unreviewed strings.
- Applied meanwhile: keep a static set of standard error type names; unknown types become `Error`.
- Skipped: custom exception names and their additional grouping detail.

## R2-Q17 [applied default]: TEM-276 onboarding sample metadata
- Problem: the guided onboarding sample is a scripted 30-second warm-up with no session mode, while `rep_started` is designed for real session modes.
- Question: how should the sample be represented without claiming that the user selected or trained in a mode?
- Options: (a) assign a mode such as `Light`; (b) emit only its static source and coarse duration bucket, and keep the sample out of unsourced urge/return metrics.
- Recommendation: (b), because inventing a mode or mixing tutorial transitions into real rep/return metrics would make the data misleading.
- Applied meanwhile: allow `onboarding_sample` as a static `rep_started` source; emit it only when the user starts the tutorial, with the `<60s` bucket and no `mode`.
- Skipped: assigning a training mode or emitting real-rep urge/return events for the tutorial.

## R2-Q18 [owner decided; gate not designed]: TEM-276 deletion and stale sessions on other devices
- Problem: current Supabase documentation says deleting an Auth user does not invalidate already-issued access JWTs until expiry, while PostHog bulk deletion removes events captured before the request. Another device could therefore keep sending from its already-mapped random analytics ID after the account-deletion request; cascading the mapping rows can remove the IDs needed for a later cleanup.
- Question: what cross-device revocation or server-side deletion gate must be in place before real analytics collection is enabled?
- Options: (a) keep real collection disabled until a server-side revocation/deletion gate is designed; (b) accept the window until existing JWTs expire and rely on the current mapped-ID cleanup.
- Recommendation: (a), because (b) cannot guarantee that post-delete events will not recreate analytics data. This needs a separate owner-approved design; do not change Apple Sign In or add an unapproved auth architecture change in TEM-276.
- Owner decided 2026-10-24 (reply: Ok for 3): option (a). Real collection stays off until a server-side revocation or deletion gate is designed and approved separately.
- Review (`deleg_7d14b626`, baseline `9786a4b`) confirmed no code-only solution can close the race: stale clients send directly through the SDK, the deletion sweep is not a capture gate, and `ANALYTICS_CONSENT_UI_ENABLED=false` still lets stored grants restore the client.
- Applied in isolated, uncommitted candidate worktree `claude/TEM-276-posthog-hard-off` (base `9786a4b`): added independent false-by-default `ANALYTICS_COLLECTION_ENABLED`, blocking new SDK client creation and event filtering. The regression verifies that a saved grant creates no client, mapping write, or custom/screen/exception capture. Lint/typecheck and 1,050/1,050 tests pass; a default-on mutation makes the guard test fail.
- Limit: this candidate is not integrated and only stops the current code from initializing/capturing. It cannot block older binaries, existing SDK queues, or post-delete direct captures; no device or provider state was checked.
- Skipped: a cross-device revocation/tombstone mechanism and any Apple auth behavior change.

## R2-Q23: TEM-275 review trigger for users who already have a qualifying rep [applied default]
- Problem: the approved trigger is the first Clean rep of 60 seconds or more. A user who already has such a rep before this change is never asked again.
- Question: should those users be asked once after this change?
- Options: (a) first qualifying Clean rep only (matches the original first-rep trigger); (b) ask once per app version after any qualifying Clean rep.
- Recommendation: (a), because it follows the approved wording. (b) adds an ask cycle the owner did not request.
- Applied meanwhile: first-only rule, implemented in 46ee080.
- Skipped: a re-ask trigger. The owner may veto.

## R2-Q24 [applied default]: TEM-320 recovered-rep comeback length is inferred
- Problem: for a rep recovered after the app closed mid-rep, the Rate line's comeback length X comes from the recovered urge, not from a return the user recorded. X is capped at the time from the urge to the end of the rep and at the minimum return time Y. A recovered Returned rep can therefore read "5.0 min (estimated) · needs 5". The "(estimated)" label marks the value, but the number is inferred. Recovered snapshots can also carry recorded returns, so the label may cover a measured value.
- Question: keep "(estimated)" on every recovered rep, or treat recovered reps with a recorded return differently?
- Options: (a) keep the owner-decided label on all recovered reps; (b) label only reps without a recorded return; (c) hide X on recovered reps.
- Recommendation: (a), because decision 8 names recovered reps literally. Revisit after device QA of recovered reps.
- Applied meanwhile: (a). No copy or scoring change.
- Skipped: changing recovered-rep scoring or copy beyond the label.

## R2-Q25 [applied default]: TEM-320 Escaped rep whose return meets the minimum
- Problem: a rep saved as Escaped whose return meets the minimum reads "Back on task 6.0 min · needs 5 min". That implies a qualifying return while the saved outcome is Escaped. It is the Q18 disagreement in the other direction.
- Question: should the Rate line change for Escaped reps?
- Options: (a) keep the line factual and the outcome as the user chose it; (b) add different wording for Escaped reps; (c) change the outcome rules (scoring; out of scope).
- Recommendation: (a). The outcome is the user's choice, and scoring stays unchanged.
- Applied meanwhile: (a).
- Skipped: any copy or outcome change.

## R2-Q26 [applied default]: TEM-320 no-target plans show a 1.5-minute return minimum
- Problem: a plan with no target shows "needs 1.5 min". The existing return minimum is 90 seconds when the target is zero.
- Question: should a no-target plan show a different requirement?
- Options: (a) keep the existing 90-second minimum; (b) hide the requirement for no-target plans.
- Recommendation: (a), because scoring uses the same minimum.
- Applied meanwhile: (a).
- Skipped: any scoring change.

## R2-Q27 [applied default]: TEM-289 branch changed the away-time deduction rule
- Problem: commits `f009c0a`, `abd0fd5`, and `da48598` changed `describeAwayDeduction` and `resolveLeaveMirrorCorrection` so that all away time comes off. The target floor and "nothing comes off if the target was reached before leaving" are gone, so a rep that crosses its target while away can drop back under target. Main (`8d5ac5d`, `subtractAwayTimeFromElapsed`) keeps both rules. The round-two spec excludes changing the deducted amount, and Q11 approved main's rule. PRODUCT.md says a Returned rep must not be demoted merely because it contained an urge. Two independent reviews confirmed this (2026-10-24); the parent confirmed it in the code.
- Question: restore main's deduction rule?
- Options: (a) restore main's rule, keeping the snapshot anchoring and the copy changes; (b) keep all-away-time deduction as a new product rule.
- Recommendation: (a). Option (b) needs an owner decision that is not recorded anywhere in `tasks/`.
- Applied meanwhile: (a). A fix task restores main's rule and its tests on top of `70cf28e`.
- Skipped: the all-away-time rule.

## R2-Q28 [applied default]: TEM-289 prompt amount when the target floor applies
- Problem: under main's rule the amount removed depends on the focus clock at the tap. A quick reply near the target removes less than the full away time, so a prompt that names the full away time can be wrong. The Spec reviewer raised the same edge.
- Question: what wording should the prompt use when the floor can apply?
- Options: (a) say "up to X comes off", where X is the away time; (b) name the full away time and accept the edge; (c) compute the amount at return, which is a rule change.
- Recommendation: (a), because it stays accurate in every case and keeps the amount shown.
- Applied meanwhile: (a), in the fix task. The owner may approve different wording.
- Skipped: option (c).

## R2-Q30 [applied default]: TEM-292, TEM-289, and TEM-294 sit on PR #159's commits
- Problem: the TEM-292 branch `claude/TEM-292-voiceover-finish-sheet` stacks on `c0d0ac1` (the PR #159 head, the TEM-297 RevenueCat branch, 9 commits above main). `e22fc87...HEAD` for TEM-292 is 69 files; its own change is 3 files (+148/-6). TEM-289 and TEM-294 also contain `c0d0ac1`. A PR from these branches to main would ship PR #159's work. Verified by the parent on 2026-10-24. TEM-320 does not contain `c0d0ac1`.
- Question: what PR structure should the owner use?
- Options: (a) merge PR #159 first, then rebase these branches onto main; (b) build a clean chain from main by cherry-pick (TEM-292, then TEM-289 on it, then TEM-294), leaving the original branches untouched; (c) open stacked PRs in dependency order.
- Recommendation: (b) if PR #159 may stay open for a long time; (a) if it is about to merge. No PRs in this run either way.
- Applied meanwhile: no re-stack, no rebase, no PRs. Recorded as a PR-stage blocker.
- Skipped: any rebase or force-push (owner rules).

## R2-Q31 [applied default]: TEM-292 reduced-motion test uses a source regex
- Problem: the AC4 test (`mobile/tests/timerScreenLifecycleIntegration.test.ts` around lines 982-986) is a source regex. The TEM-292 snapshot and the Q16 record say no source-level regex. The harness forces reduce-motion on (around line 272), so the non-reduced branch is never exercised.
- Question: keep the regex as a recorded exception, or convert it to a rendered-prop test?
- Options: (a) keep it and record an exception; (b) convert it to a rendered-prop test with reduce-motion off.
- Recommendation: (b), because the rendered-tree approach is already the accepted static test (Q16).
- Applied meanwhile: (a). C1 says fix real bugs only, and this is a test-quality gap, not a bug.
- Skipped: converting it now.

## R2-Q32 [applied default]: TEM-320 return status may truncate on Android
- Problem: `adjustsFontSizeToFit` is typed iOS-only in React Native 0.86.2 (`TextProps.js:112-114`), so Android does not shrink the Timer's return status text. Long text at larger font sizes may truncate. Not verified on a device.
- Question: on Android, is truncation acceptable, or should the status wrap to two lines?
- Options: (a) accept truncation and document it; (b) allow two lines; (c) shorten the copy.
- Recommendation: check on an Android device first (owner work; no device tooling here), then choose.
- Applied meanwhile: (a), with a comment saying so (the TEM-320 comment cleanup, item 2).
- Skipped: device-specific layout changes.

## R2-Q33 [applied default]: local migration chain cannot apply on a fresh local stack
- Problem: TEM-276's must-fix requires the PostHog mapping types to be regenerated from the migrations, not hand-edited. The local `supabase start` stopped at `20260702021929_security_remediation_controls.sql` because the local stack lacks the platform function `public.rls_auto_enable()` (the migration revokes execute on it). The migration also changes policies and two tables, so skipping it could change the generated types. The remote regeneration script (`npm run db:types`) targets the remote project and is excluded.
- Question: how should the types be regenerated when the local chain cannot apply as-is?
- Options: (a) a scratch-only no-op stub for the platform function, created before that migration and dropped before generation, then diff against the committed types; (b) skip the failing migration (rejected: it changes policies and tables); (c) keep the hand-added types and record the breach as open (fallback if (a) fails).
- Recommendation: (a), verified by diff. A matching table block means the hand edit was accurate.
- Applied meanwhile: (a). The migration files are not edited and no statement is skipped.
- Skipped: remote regeneration (an external service), and any edit to the migrations.

## R2-Q34 [applied default]: PostHog wizard: approve AI data processing?
- Problem: the PostHog wizard (v2.88.0, per its published README) sends source files to Anthropic or OpenAI, routed through PostHog's AI gateway, to integrate PostHog. An interactive run waits for the owner's AI data-processing approval before any agent work. The Tempo repo already has a consent-gated PostHog client (TEM-276), so any agent changes would need reconciling anyway. The wizard was started on 2026-10-24 in an isolated snapshot (`scratch/posthog-wizard-snapshot`, from `6e28844`, no `.env`, no `node_modules`) with `--no-telemetry`. It is paused at its intro menu. No login, no approval, no agent work has run.
- Question: approve the agent step (source files to the AI providers via PostHog) for the snapshot, or skip it?
- Options: (a) approve; the wizard integrates in the snapshot, and every change is reviewed before porting; (b) skip the agent step; wire PostHog by hand under the TEM-276 design, and use the wizard only for read-only diagnostics if the owner approves those.
- Recommendation: (b). The app already has the SDK and the consent gate, and the agent adds a third-party processing path for source code plus more changes to reconcile.
- Applied meanwhile: (b). No approval is given. On 2026-10-24 the wizard was stopped (its OAuth would attach to the US Default project, the wrong region for Tempo). It runs only after the EU project exists and the owner approves the AI step.
- Skipped: the agent step, the OAuth login, and any remote PostHog change until the owner answers.






## R2-Q35 [owner decided]: TEM-276 regenerated types
- Problem: `mobile/src/supabase/types.gen.ts` hand-adds the `posthog_identity_mappings` block despite the generated-file rule. Local regeneration from the migration chain differs in 32 structural items; remote regeneration is not allowed.
- Owner decision: option (a), commit the local regenerated types after lint, typecheck, and tests pass. Keep the project's convenience aliases and the committed PostgREST version metadata because the scratch generator output omitted them when PostgREST was unavailable.
- Applied meanwhile: local regenerated types were parent-reviewed and committed as `17660e4` after lint, test typecheck, 1041/1041 tests, and `git diff --check` passed. TEM-275's hand-added feedback table type remains to be reconciled on its own integration branch.
- Skipped: remote `npm run db:types`.

## R2-Q36 [owner decided]: consent copy and the account link
- Problem: the signed-in consent copy does not disclose that the server stores a row linking the random analytics ID to the account for deletion.
- Owner decision: add the recommended plain sentence and keep the existing copy otherwise.
- Applied: the signed-in sentence is in `SettingsScreen.tsx` with a regression assertion (RED 1040 passed / 1 failed; GREEN 1041/1041). It is committed locally on the TEM-276 branch. The consent flag stays false until R2-Q37 and R2-Q43 are dispositioned.

## R2-Q37 [owner decided]: delete-account race
- Problem: a mapping inserted during the PostHog cleanup can otherwise be missed before the Auth user is deleted.
- Owner decision: option (a), re-check mappings after the PostHog step and loop until none remain; accept the small final check-to-delete window.
- Owner confirmed 2026-10-24 (reply: Yes for 6): the safety defaults stand (five listing passes; 1000-page cap).
- Applied meanwhile: RED tests first, then the handler change. Safety default applied: at most five listing passes that find unsent IDs (the first listing included); past that, return 503 and keep the Auth user (fail closed, retry-safe). Each listing pages until an empty page (a server row cap cannot truncate it) and keeps each ID once. Review rounds: round 1 `deleg_eb5e55b0`, round 2 `deleg_146f70b5`; findings fixed in commit `9786a4b`. Each listing is also capped at 1000 pages (fail closed, 500). Owner to confirm or change the five-pass and 1000-page safety defaults. No live deploy.

## R2-Q38 [owner decided — execution parked 2026-10-24]: test analytics deletion
- Problem: deletion of anonymous events (zero-person responses) is unverified. A live test needs a throwaway identity in the EU project and the server-side personal API key.
 - Also verify: a retry after partial deletion re-sends already-deleted IDs. If PostHog returns `deletion_errors` or non-2xx for them, every retry returns 502 and the account stays. Unverified; the live test must run a second deletion on the same IDs.
- Owner decision: approve the live test using a throwaway identity; never use real user data.
- Applied meanwhile: the key is stored and `delete-account` v7 is deployed. The live test ran once on 2026-10-24: the function returned 502 at the PostHog step and failed closed. Owner decision 5 (2026-10-24): park the live re-run and the 502 fix until the owner runs the curl and asks to continue. No live PostHog calls meanwhile.
- Skipped: live event creation and deletion until the key exists.

## R2-Q39 [applied default]: TEM-318 S2: Escaped after the last route is cleared
- Problem: on a rep with no urge, clearing the last route leaves Escaped selected (`RateSessionScreen.tsx:162-167`), which saves Poor focus and High distraction. The spec only says "not auto-selected".
- Question: should Escaped clear too?
- Applied default: keep current behaviour.
- Not objected to on 2026-10-24; current behavior stands.

## R2-Q40 [owner decided]: store the PostHog personal API key
- Problem: `delete-account` needs the PostHog API key and EU project ID in server-side environment; the key must not be stored in the repo, task files, or logs.
- Owner decision: store the supplied key only as Supabase secret `POSTHOG_PERSONAL_API_KEY` in project `spzhyejksfcwwzhxldjr`; use `POSTHOG_PROJECT_ID=318308`. The supplied value is intentionally not recorded.
- Applied meanwhile: names checked with `supabase secrets list` (names only). `POSTHOG_PROJECT_ID` is `318308`. `POSTHOG_PERSONAL_API_KEY` is present after the owner stored it; its value cannot be verified from here. The owner must confirm that the key pasted in chat on 2026-10-24 is revoked. The agent did not use it and does not accept or store keys from chat.
- Skipped: local/repo `.env` storage and any additional PostHog API use beyond the approved deletion flow.

## R2-Q41: TEM-321 Featurebase rollout gates [owner decided]
- Problem: OAuth and read-only inventory confirm an existing Tempo workspace and Feature Request board, but do not establish the portal URL/access mode, guest controls, moderation settings, or whether the Free plan supports required moderation. The issue also requires age, audience, privacy, vendor-plan, and legal gates before production use.
- Question: What exact portal, access/participation settings, moderation plan, and notice/legal approvals should govern the Tempo integration?
- Options: (a) keep the app route hidden and make no workspace changes until all required owner gates and the exact HTTPS portal URL are confirmed; (b) after those gates, use the public ideas board with guest voting, submissions only after moderation and notice are verified, comments off; (c) do not ship the Featurebase integration.
- Recommendation: apply (a) now; consider (b) only after the owner and legal gates pass. Preserve the earlier Q6 decision that public product ideas and private TEM-275 feedback remain separate.
- Owner decided 2026-10-24 (reply: Yes for 7): option (a). Route hidden; discovery only until the owner gates and the exact HTTPS portal URL are confirmed.
- Applied meanwhile: read-only metadata discovery only; no portal changes or app route. `postDefaults.visibility=public` is not proof of portal access mode. Record missing owner inputs and continue independent local work.
- Skipped: portal configuration, user submissions/comments/voting changes, content seeding, plan purchase, terms acceptance, and production exposure.

## R2-Q42: TEM-289 stale-push window and uncertain client abort [recorded for later]
- Problem: per-activity client serialization orders completed SDK requests, but the scheduled sender can observe an already-committed stale row before a queued correction/cancellation finishes. The installed PostgREST client sets `AbortSignal` on `fetch` and converts fetch rejection into a client error; it provides no server-side transaction-cancellation acknowledgement. A transport failure can therefore leave the server-side outcome uncertain. The deadline aborts only before the first database request starts; once started, the queue remains held until the SDK promise settles. A stalled write can therefore hold later mutations for a prolonged period (callers are fire-and-forget, so the UI stays responsive). The post-upsert conditional cancel now gets a fresh bounded deadline for its owner preflight; a timed-out preflight releases the queue without mutating under unverified ownership. The queue still waits if that cleanup's database request has started and never settles. The concurrency review found React Native iOS's default URLSession resource timeout is seven days, not a useful app-level deadline; other platform bounds were not established.
- Question: Is this conservative client queue and its residual sender/transport/liveness risk acceptable within TEM-289, or should a server-side generation fence be opened as separate scope?
- Recommendation: keep the sender function untouched as required by section 8; accept the conservative in-scope behavior for this batch, and revisit only if the owner explicitly reopens server-side work.
- Applied meanwhile: serialize client mutations, abort preflight before any write starts, and test an in-flight upsert plus expected-owner/current-owner/device lookup timeouts; no server function or live push path changed.
- Skipped: server-side fencing and live push testing.

## R2-Q43 [owner decided]: first-run onboarding funnel versus consent timing
- Problem: onboarding sends `onboarding_started`, step, and completion events before a new user can reach Settings, and AppRoot keeps incomplete users in onboarding (`AppRoot.tsx:1984-1986`). The only consent control is in Settings (`SettingsScreen.tsx:802-835`). `track()` returns false until consent, identity mapping, and the client are all ready (`posthog.ts:350-358`), so opting in later cannot recover those first-run events.
- Question: keep Settings-only, fail-closed opt-in and accept consented-user-only onboarding data, or approve a consent choice during onboarding with its own disclosure review?
- Recommendation: keep the current model, and never buffer pre-consent events. Any onboarding consent step needs separate approval.
- Owner decided 2026-10-24 (reply: Ok for 2): keep the current model. `ANALYTICS_CONSENT_UI_ENABLED` stays false.
- Applied meanwhile: no pre-consent tracking or replay. `ANALYTICS_CONSENT_UI_ENABLED` stays false until the owner dispositions this question.
- Skipped: an onboarding consent step and any pre-consent event buffer.

## R2-Q44 [decided 2026-10-25: keep `supabase db push` off]: Supabase migration history drift
- Problem: the TEM-276 mapping migration `20261023205459_posthog_identity_mappings.sql` is applied to the live project but missing from remote migration history. Remote history has `20261023141801`, which the TEM-276 folder lacks. A later `supabase db push` could fail or replay migrations.
- Question: may the owner approve one named history reconciliation, with its exact command reviewed after `supabase migration list --linked`?
- Options: (a) approve one named reconciliation after reviewing its output; (b) leave history as is and never run `db push` until the owner decides; (c) pull the remote-only migration into the repo first, then reconcile.
- Recommendation: (b) now; decide (a) with the exact command when a deploy is scheduled.
- Applied meanwhile: no `db push`, no `migration repair`, no history change. The live table read-back from earlier (RLS on, one insert policy, `authenticated` INSERT only) stands.
- Owner deferred 2026-10-24: leave as is; the owner will raise it later.

## R2-Q45 [owner approved; executed]: deploy `delete-account` and run the R2-Q38 live test
- Problem: `POSTHOG_PERSONAL_API_KEY` now exists in project `spzhyejksfcwwzhxldjr` (names checked 2026-10-24). Only a deployed function can read it, so the owner-approved live test (R2-Q38) cannot run until `delete-account` is deployed.
- Question: approve (1) deploying `delete-account` to project `spzhyejksfcwwzhxldjr`, and (2) the R2-Q38 live test: one throwaway Auth user, mappings and events in EU project 318308 only, deletion called twice on the same IDs, then cleanup.
- Options: (a) approve both; (b) approve the deploy only; (c) hold both.
- Recommendation: (a). Consent is off, so the code path writes no mappings for real users; the production row count is unchecked.
- Owner approved the deploy on 2026-10-24. Deployed `delete-account` version 7 (ACTIVE, `verify_jwt=true`). Live test (throwaway user, zero-person ID): setup passed; `delete-account` returned 502 at the PostHog step, failing closed. Cleanup verified: 0 throwaway users and 0 mapping rows in production. Likely cause, unconfirmed: PostHog's documented success example includes `deletion_errors: [{}]`, and the handler rejects any non-empty `deletion_errors` array. Owner action requested: one `curl` against the EU endpoint with the owner's key, sharing only the status and body. Redeploying a fix needs owner approval. `ANALYTICS_CONSENT_UI_ENABLED` stays false (R2-Q43).

## R2-Q46 [owner decided: accepted known risk]: TEM-318 recovered-rep edits can revalidate a Returned outcome
- Problem: on a recovered rep (the app closed mid-rep), editing its urge or duration can revalidate the saved Returned outcome, so it can change to Escaped. The TEM-318 review rated this P3 and outside acceptance criteria A1-A4 (`mobile/src/screens/RateSessionScreen.tsx`, TEM-318 worktree).
- Question: keep the current behavior, or make a recovered Returned stay Returned after edits?
- Options: (a) accept it and record it as a known risk; (b) freeze a recovered Returned on edit (a behavior change that needs its own tests and review).
- Recommendation: (a). Revisit after the owner's device checks.
- Owner decided 2026-10-24 (reply: Ok for 4 recommended): option (a).
- Applied meanwhile: current behavior; no code change.
- Skipped: option (b).


## R2-Q47 [default applied; owner to confirm]: TEM-318 legacy Clean reps keep Clean on edit
- Problem: a rep that reads Clean under the old duration rule, with no stored outcome, keeps Clean when edited in Log. `mobile/src/screens/LogScreen.tsx:337` keeps Clean enabled for any rep that already reads Clean, and `mobile/src/shared/lib/repEditor.ts:57` exempts such reps from the guard, so the save stores outcome `completed`. This also covers a legacy rep that has an escape route. The owner's wording covers "reps already saved as Clean (history unchanged)" (line 23 above). A derived rep has no stored outcome, and `tasks/round2-spec/TEM-318.md:6` says "Do not change stored fields". Both TEM-318 reviews flagged it (deleg_d93bab24).
- Question: accept the exemption for legacy reps that read Clean, or narrow it to reps whose stored outcome is `completed`?
- Recommendation (applied: accept): keep the exemption. Narrowing turns a shortened legacy Clean into Escaped or Returned on edit (the 3bc92ce bug). That changes counts and breaks "history unchanged" and A3. The residual is that such a rep can be re-saved as Clean and its stored outcome is written.
- Status: default applied; no code change for this item in commit `9e946f7`. The owner can narrow it later, and that change needs a counts review.


## R2-Q48 [no change made; owner to confirm]: TEM-292 reduced-motion focus timing
- Problem: the finish-early sheet moves focus after fixed 280 ms (open) and 130 ms (close) delays (`mobile/src/screens/TimerScreen.tsx:238`). These delays apply even under reduce motion, while the sheet itself goes instant (`:1689-1690`). The QA review rated this a judgment call against TEM-292 criterion 4 ("reduced-motion behavior is unchanged"), not a bug.
- Question: keep the delays under reduce motion, or make focus immediate when reduce motion is on?
- Recommendation: keep as is. The delays are not motion, and criterion 4 asks that reduced-motion behavior be unchanged. Changing them would also change the TEM-292 head that TEM-289 stacks on.
- Status: no change made.


## R2-Q49 [default applied; owner to confirm]: TEM-318 refused Clean and the Finish grant
- Problem: the Standards review of 9e946f7 found that the refused-Clean fallback I added there (`refusedCleanOutcome(savedSession)` on Rate saves) dropped the stored Returned that the Finish preset writes for a finished rep with an urge (`mobile/src/app/AppRoot.tsx:2969`). The code documents that grant as intended (`AppRoot.tsx:2963-2967`). Effect: a Reset finished with an urge and a short return saved as Escaped instead of Returned. The reviewer's premise that this path was unreachable was wrong for Resets.
- Question: should a stored Returned survive a refused Clean (the Finish grant), or must every saved Returned have a real return?
- Default applied: a refused Clean keeps a stored outcome that is not Clean; it takes the real-return rule only when none is stored (`refusedCleanFallback`, `mobile/src/shared/lib/trainingMetrics.ts`). This keeps the 3bc92ce behaviour for stored outcomes and fixes the unset-outcome bug. The Finish preset is the only writer of a stored Returned on an active rep (the surf celebration value is not stored). Same-commit fix: the Log-edit fallback is computed on the edited rep, not the pre-edit rep.
- Accepted risk: a stored Returned that a later edit makes non-meaningful stays Returned (same class as R2-Q46).
- Status: default applied; owner to confirm or narrow.

## R2-Q50 [owner confirmed option (a) 2026-10-26; counsel review still needed before real collection]: TEM-280 identity rule and TEM-276 deletion mapping
- Problem: TEM-280 says PostHog analytics uses no account IDs or emails. R2-Q36 and TEM-276 E10 describe a private Supabase row linking a signed-in account to a random analytics ID for deletion. That mapping is not sent to PostHog, but the privacy draft flags whether the earlier rule also prohibits this server-side link.
- Question: Does TEM-280 prohibit only direct identifiers in PostHog events, or any server-side account-to-analytics-ID mapping?
- Options: (a) Keep the deletion-only Supabase mapping and disclose it separately; keep account IDs/emails out of PostHog. (b) Prohibit the mapping, redesign deletion, and revise consent/policy before enabling analytics.
- Recommendation: (a), because the mapping supports deletion without sending account IDs/emails to PostHog; owner and counsel should confirm the distinction.
- Applied meanwhile: preserve the current mapping design and keep both the consent UI and the independent collection switch off in the local candidate. The candidate does not start its SDK for saved consent; this does not resolve owner/counsel confirmation or older-build risks. No provider settings or policy publication changed.
- Skipped: publishing, changing the mapping, changing project settings, and sending events.

## R2-Q51 [recorded for follow-up]: account-boundary push cleanup versus queued registration
- Problem: the new per-activity queue covers ordinary registration and cancellation, but the sign-out direct update and account-change Edge Function deactivation/rollback helpers remain outside it. An already-started registration can therefore commit after one of those pre-existing deactivations and re-arm the old row. `git diff c0d0ac1 -- mobile/src/supabase/pushTokens.ts mobile/src/app/AppRoot.tsx` confirms those account-boundary helpers/callers were unchanged by this integration; this is not introduced by the queue patch. TEM-289's round-two scope excludes `AppRoot.tsx` and server-function changes.
- Question: Should account-boundary deactivation and rollback be moved into the per-activity queue under a separate scope, or left as the existing behavior for this batch?
- Recommendation: defer to a dedicated follow-up rather than broaden TEM-289/account-boundary work here; do not claim that the new queue serializes sign-out/account-change writes.
- Applied meanwhile: compared current diff to base and recorded the race; no account-boundary or server code changed.
- Skipped: touching AppRoot, server functions, and account-boundary rollback sequencing.

## R2-Q52 [recorded for follow-up]: TEM-320 multi-urge comeback length may cross a later urge
- Problem: `getUrgeComebackSeconds` measures each recorded return through the rep's final `durationSeconds`. The test case with returns at 90 and 330 seconds, another urge at 300 seconds, and rep end at 600 seconds reports 510 seconds (8.5 minutes) for the first return. If a later urge ends the earlier focus interval, the uninterrupted intervals are 210 and 270 seconds, so the longest is 270 seconds (4.5 minutes).
- Question: should a comeback end at the next urge, or continue to be measured through the end of the rep?
- Constraint: TEM-320 says no scoring change and requires the Rate line, scoring, and timer to use the same helpers. Capping only the Rate line would violate that shared-helper acceptance; changing the shared helper would change scoring.
- Recommendation: keep the current metric in TEM-320 and get a separate owner decision before redefining multi-urge comeback length.
- Applied meanwhile: no code change; retain the current shared-helper behavior and test.
- Skipped: changes to the shared metric, scoring, or timer.

## R2-Q53 [security gate before enablement]: TEM-321 native WebView session isolation
- Problem: in pinned `react-native-webview@13.16.1`, Android enables DOM storage by default and its `incognito` handler clears cookies/cache/history/form data but not WebStorage. DOM storage can persist across WebView visits, so `incognito={true}` is not proof of session isolation. The Expo Web system-browser path also reuses normal browser state. The exact portal URL is still unknown, so its storage behavior cannot be verified.
- Question: before enabling, should Tempo implement and verify origin-scoped Android storage cleanup or another isolated profile, explicitly accept normal browser-session reuse under a changed system-browser design, or not ship Featurebase?
- Recommendation: keep the route hard-off; do not describe incognito or a system-browser handoff as session isolation. Require an owner-approved design and same-device account-switch verification; avoid global `WebStorage.deleteAllData()`.
- Applied meanwhile: the feature flag remains false and the configured portal URL remains blank; no device/portal check or external operation was performed.
- Skipped: native storage changes, enabling the route, changing the spec to an external browser, or claiming storage isolation.

## R2-Q54 [owner decision before external TestFlight]: TEM-276 Privacy Policy URL
- Problem: the Privacy Policy and Terms drafts say they must remain unpublished until legal review and owner approval, while the pre-launch checklist requires a Privacy Policy URL before adding external TestFlight testers. The earlier blanket "Not blockers for TestFlight" wording did not distinguish internal from external testing.
- Question: which exact, accurate, already-published Privacy Policy URL/version should external TestFlight testers receive while these drafts remain unpublished? If no suitable public policy exists, should external tester distribution remain blocked until one is approved and published?
- Recommendation: do not publish these drafts or change App Store Connect. Use an existing public policy only after the owner confirms it is accurate for the beta; otherwise keep external testers blocked. This does not block internal TestFlight by itself.
- Applied meanwhile: the checklist now distinguishes internal and external TestFlight and preserves the publication gate; no URL was changed and no external action was taken.
- Skipped: selecting a URL, publishing a document, or changing App Store Connect.

## R2-Q55 [security gate before enablement]: TEM-321 Android frame-origin enforcement
- Problem: the pinned Android `TopShouldStartLoadWithRequestEvent.kt` hardcodes `isTopFrame=true` and documents that `shouldOverrideUrlLoading` is not raised for inner frames. Therefore the JS callback and helper cannot guarantee that off-origin HTTPS subframes are blocked; `originWhitelist={['*']}` does not supply that missing subresource interception.
- Question: should Tempo add native Android subresource filtering and verify it on device, revise the policy after an owner/legal decision to permit external embedded frames, or not ship the Featurebase integration?
- Recommendation: keep the route hard-off until a platform-specific origin boundary is implemented and verified against the owner-provided portal URL. Do not claim helper tests prove Android frame enforcement.
- Applied meanwhile: the JS helper now blocks external navigation when frame metadata is missing. This is only a fail-closed fallback and does not fix Android's native inner-frame behavior.
- Skipped: native WebView implementation, portal changes, and device verification.

## R2-Q56 [default recommended; resolve during local integration]: TEM-292 startup intro while finish-early sheet is open
- Problem: the integration branch renders the startup intro only while `!finishEarlyVisible` and has a regression asserting the intro is absent under the open sheet. The TEM-292 follow-up instead keeps that same intro rendered and hides it using `accessibilityElementsHidden` / Android `importantForAccessibility="no-hide-descendants"`; its test requires the intro to remain present. These expectations apply to the same UI state and cannot both pass unchanged.
- Question: should the intro remain unmounted while the sheet is open, or remain rendered and be hidden only from assistive technology?
- Recommendation: preserve the integration branch's existing unmount behavior, which also removes the intro from the accessibility tree and avoids changing the overlay layering. Keep TEM-292's modal focus and background-control isolation coverage; adapt the conflicting follow-up assertion to verify the intro is absent while open. Choose the rendered-but-hidden alternative only if an owner-approved visual/native check confirms it does not cover or disrupt the sheet.
- Applied meanwhile: no code or merge change; the conflict is recorded for the isolated candidate. The original source worktrees remain untouched.
- Skipped: silently claiming both tests are compatible, weakening modal/background accessibility coverage, or treating a web check as iOS VoiceOver validation.
- Applied 2026-10-25 (candidate `4f6c382`): kept the unmount behavior from the Phase 1 base; the intro test keeps its Phase 1 name and asserts absence while the sheet is open and restoration after dismissal. The follow-up's hidden-props mechanism is not in the candidate. Owner check only if the rendered-but-hidden alternative is wanted.

## R2-Q57 [decided (b) 2026-10-26; implemented in 490b142, 1631801 and a11d55b, not pushed]
- Problem: finished and left reps carry an end time, so the wall-clock fallback in `getUrgeComebackSeconds` counts an urge with no recorded return as back on task until the end of the rep. Rate then defaults to Returned when that span reaches the minimum. The "Had to go" leave choice saves Escaped (E2E `verify-had-to-go-caption.spec.ts` passes). This was already true at the TEM-318 head and in TEM-320. Phase 1 set the end time from the edited duration on every Rate session; `eb54962` narrowed that to recovered reps and dropped the trimmed live-rep case, which `69f618a` restores. Untrimmed live reps are unchanged.
- Question: should an urge with no recorded return default to Escaped on finished or left reps, keeping the wall-clock fallback only for legacy and recovered reps?
- Recommendation: yes, default to Escaped. This changes saved outcomes for new reps, and TEM-320 says scoring must not change, so it needs the owner's decision first.
- Applied meanwhile: none. Candidate behavior is unchanged.
- Skipped: any scoring change.

## R2-Q58 [confirm]: recovered reps score a remembered urge as an estimated Returned
- Problem: a recovered rep (app closed mid-rep) keeps wall-clock scoring, so adding a remembered urge selects Returned, labeled as estimated. Phase 1's unit tests (`rateSessionRecoveredOutcome.test.ts`) pin this. A Phase 1 E2E expectation of Escaped conflicted with them.
- Question: is an estimated Returned acceptable for recovered reps?
- Recommendation: keep it. The Rate line says "Finished without a recorded return" when nothing was recorded.
- Applied meanwhile: the E2E expectation now matches the Phase 1 unit tests.
- Skipped: any scoring change.

## R2-Q59 [confirm]: entitlement merge rule in production
- Problem: TEM-297 (`5655872`, Apple-first RevenueCat, already in Phase 1) changed `mergeState`. In production a fresh device's local free onboarding choice overrides a remote annual choice. In beta the account premium unlock is kept. The TEM-275 branch's older tests expected the remote paid choice to win.
- Question: confirm that production should let a fresh local free choice override the remote onboarding choice.
- Recommendation: keep Phase 1's rule, since RevenueCat is the entitlement authority in production. Check with a second signed-in device before release.
- Applied meanwhile: Phase 1 behavior kept; the superseded TEM-275 assertions were not restored.
- Skipped: changing the merge.

## R2-Q60 [ops]: commit hooks directory is missing
- Problem: `git config core.hooksPath` points at `C:/Users/ZEY/Downloads/tempo/.git/hooks`, which does not exist. Commits in the candidate ran no hook checks; lint and tests were run manually before each commit.
- Question: should the shared hooks path be fixed or unset?
- Recommendation: fix or unset it in a separate ops step. It is shared config and was not changed here.
- Skipped: editing git config.

## Owner decisions 2026-10-25 (owner approved all recommendations)
- R2-Q42: accept the conservative client-queue behavior for this batch. Revisit only if server-side work is reopened.
- R2-Q44: keep `supabase db push` off. Revisit with an exact, reviewed reconciliation command when a deploy is scheduled.
- R2-Q47: keep the legacy-Clean edit exemption (history unchanged). Owner-confirmed.
- R2-Q48: keep the reduced-motion focus delays as they are. Owner-confirmed.
- R2-Q49: keep the refused-Clean rule, so a stored Returned survives. Accepted risk: a later edit that makes its return non-meaningful leaves the outcome Returned, as with R2-Q46. Owner-confirmed.
- R2-Q50: option (a). Keep the deletion-only Supabase mapping, disclose it separately, and keep account IDs and emails out of PostHog. Counsel must still confirm before real collection is enabled.
- R2-Q51: separate follow-up, outside this batch. Do not claim that sign-out and account-change writes are serialized.
- R2-Q52: keep the current comeback metric. Any change needs a separate owner decision.
- R2-Q53: keep the Featurebase route hidden. Before enabling: an owner-approved isolation design and a same-device account-switch test on iOS.
- R2-Q54: keep external TestFlight testers blocked until a Privacy Policy URL is approved and published. Internal TestFlight is not blocked by this.
- R2-Q55: not an iOS release blocker. It is an Android release gate: fix before any Android release or Android Featurebase enablement.
- R2-Q57: keep current behavior, recorded as a known risk alongside R2-Q46.
- R2-Q58: answered by R2-Q24 (owner decision 8). Keep the "(estimated)" Returned.
- R2-Q59: keep Phase 1's entitlement merge rule. Check on a second signed-in device before release.
- R2-Q60: done 2026-10-25. `core.hooksPath` was unset in the root repo's `.git/config`. The old value was `C:\Users\ZEY\Downloads\tempo\.git\hooks`, a folder that does not exist.
  - Correction: the effective path is now the global `C:/Users/ZEY/.codex/git-hooks` (set in `C:/Users/ZEY/.gitconfig`). Its pre-commit hook blocks commits that add high-signal secrets, and its pre-push hook runs checks before pushes.
  - My earlier note that unsetting "turns nothing on" was wrong. I checked only the repo's own hooks folder, not the global setting.
  - Rollback: `git -C C:/Users/ZEY/Desktop/tempo config core.hooksPath 'C:\Users\ZEY\Downloads\tempo\.git\hooks'`.

- Update 2026-10-25 (owner asked for a refresher): the 2026-10-25 decision list records "R2-Q57 keep current behavior, record as known risk", but this body recommends Escaped. Both can't stand. Current behavior: a finished or left rep's wall-clock span counts an unrecorded urge as back on task until the rep's end, so Rate defaults to Returned when that span reaches the minimum. Options: (a) keep current and record the inflated return count as a known risk; (b) default such reps to Escaped and keep the wall-clock fallback only for recovered and legacy reps. (b) changes saved outcomes for new reps and needs TEM-320's scoring rule relaxed or re-baselined. Agent view: (b), because AGENTS.md says the product counts the return, not clock time. Decision needed: pick (a) or (b).

## R2-Q61 [items 1-3, 5, 6 done; item 4 code-fixed 2026-10-26 (8726f7d), live check not run]: delete-account and privacy hardening before analytics is enabled
- Source: final review `deleg_cc31459d` (privacy and security lane). Collection is off, so no PostHog mapping rows exist and none of these paths run in the current build. All must close before R2-Q18 is enabled.
- Items:
  1. `mobile/supabase/functions/delete-account/handler.ts:145-149`: the PostHog config check runs after the one-shot Apple code is spent (`:118`). A missing `POSTHOG_*` secret then costs the user a new Apple sign-in. Fix: when mapping rows exist, check PostHog config before the Apple step, without changing the R2-Q37 listing rules.
  2. `handler.ts:153`: no timeout on the PostHog fetch. Use `AbortSignal.timeout`, as `_shared/appleSignInRevocation.ts:102` does.
  3. `handler.ts:98`: no HTTP method check. Return 405 for non-POST.
  4. `handler.ts:55-72`: a 502 is returned unless `events_queued_for_deletion` and `recordings_queued_for_deletion` are `true`. Confirm the live semantics with a throwaway account before enabling. Owner action.
  5. PostHog project: confirm that IP addresses are discarded. The client sets only `disableGeoip` (`mobile/src/shared/lib/posthog.ts:71`). Owner action.
  6. `delete-account/index.ts:1-8`: header comment describes the old flow. Doc only.
- Not fixed in this batch: `handler.ts` and its tests sit inside the R2-Q38 owner-parked boundary.
- Question for owner: may items 1, 2, 3, and 6 be unparked now, as code-only changes with RED tests first and no live calls? Items 4 and 5 stay owner actions either way.
- Recommendation: yes for 1, 2, 3, and 6.

## R2-Q62 [done 2026-10-25: PR #159 pushed and squash-merged to main at 2c07eb8]: how to publish the integrated candidate
- State: candidate `claude/integration-tem297-ready` at `bca0e67` contains `origin/main` (`cabb95e`, PR #158) and PR #159's head `c0d0ac1` (draft, `claude/TEM-297-revenuecat-sdk`). A merge into `main` is a clean fast-forward (`git merge-tree` exit 0, result tree `d5124a4`). No files are deleted from `main`. The TEM-283 LiveActivity widget fix on `main` is intact.
- Option A (recommended): push the candidate to `claude/TEM-297-revenuecat-sdk` as a fast-forward. PR #159 stays draft, and its title and body need updating because its scope is now larger. Pushing a feature branch triggers no workflow.
- Option B: open a new draft PR from `claude/integration-tem297-ready`, and close #159 later as superseded.
- Merging to `main` is a separate step. `.github/workflows/eas-update-main.yml` runs on every push to `main` and publishes an EAS Update (`--auto`) to the `development` and `preview` channels. Runtime policy is `appVersion` 0.1.0, so the update reaches every 0.1.0 build on those channels.
- Effects of that update: the candidate removes Google sign-in entirely (`SignInScreen`, `SignUpScreen`, `authShared`, `auth.ts`, the native SDK and its plugin and Podfile patches). `main` still has all of it. The candidate also adds `react-native-purchases`, `react-native-webview`, and `posthog-react-native` native SDKs, which older builds lack. Their imports are dynamic, which suggests graceful failure, but this is untested on an old build.
- Questions: (1) Is removing Google sign-in intended (TEM-297, "Apple-first accounts")? (2) Approve Option A. Say whether the merge to `main` should wait for a new native build or a runtime version bump.
- Executed 2026-10-25 on the owner's explicit go-ahead: pushed `bca0e67` to `claude/TEM-297-revenuecat-sdk` (fast-forward from `c0d0ac1`). PR #159 was retitled, its body rewritten, marked ready, and squash-merged. Merge commit `2c07eb8` is on `main`; its tree equals `bca0e67`. The branch was kept.
- Publish run `40201481355` (triggered by the merge) succeeded: preview update group `4c8e374b-c8a5-4cbd-8d38-a7be87d44242`, development update group `ee13e959-c726-4ba8-8ed1-a73a0589fb1c`. Both runtime 0.1.0, android and ios.
- Owner decisions: the Google sign-in removal is intentional, and the over-the-air publish on merge is accepted.

## R2-Q63 [done 2026-10-25: history repaired to applied for 20261023205459]: identity-mapping migration drift
- State (read-only, 2026-10-25, project ref `spzhyejksfcwwzhxldjr`): `posthog_identity_mappings` exists live with 0 rows, RLS on, one insert policy, and grants that match `20261023205459_posthog_identity_mappings.sql`. Its version is not in remote history, so `supabase migration list` shows it local-only. Do not run `db push`: it would try to re-create the table.
- Earlier hypothesis that the table was missing was wrong.
- Planned fix after approval: `supabase migration repair --status applied 20261023205459 --linked --project-ref spzhyejksfcwwzhxldjr`, then re-check `migration list`.
- Question: approve the history-only repair?

## R2-Q64 [done 2026-10-25: 20261025040131 applied via migration up]: apply the feedback nonblank constraint
- State: `20261025040131_feedback_body_nonblank.sql` is local-only. Live `not_really_feedback` has 0 rows and 0 blank bodies, so it applies cleanly. The app already rejects blank text; this adds database-side defense only.
- Planned after R2-Q63: `supabase migration up --linked --project-ref spzhyejksfcwwzhxldjr`. Do not use `--include-all` or `db push`. Read back the constraint and the history.
- Question: approve? Low urgency.

## R2-Q65 [done 2026-10-25: delete-account v8 deployed; see R2-Q61 for the v9 fix]: the live delete-account predates Apple revocation
- State: the live function (v7, deployed 2026-10-24) has no Apple token revocation and ignores `authorizationCode`. The app on `main` already sends that code for Apple accounts. HEAD's handler revokes first. The four revocation secrets are set (names only): `APPLE_SIGNIN_PRIVATE_KEY`, `APPLE_SIGNIN_KEY_ID`, `APPLE_TEAM_ID`, `APPLE_CLIENT_ID`. Values not checked.
- Effect: deleting an Apple account in production does not revoke its Sign in with Apple token. Apple's Sign in with Apple guidance expects that revocation.
- PR #159's body said the deploy was done. That was wrong.
- Question: approve deploying HEAD's `delete-account`, followed by a throwaway Apple-account deletion test run by the owner?

## R2-Q66 [done 2026-10-25: PR #159 body corrected and kept accurate]: PR #159 body correction and owner-only items
- The body says "delete-account deploy: done" and lists the feedback table as not applied. Corrected text: `C:/Users/ZEY/AppData/Local/hermes/cache/scratch/pr159-correction.md`. Not applied to the merged PR.
- Owner-only: enable leaked-password protection (advisor WARN `auth_leaked_password_protection`). Confirm the PostHog personal key pasted in chat was revoked. `POSTHOG_PERSONAL_API_KEY` is set as a Supabase secret; if it is that key, rotate both.
- Question: approve the PR body correction?

## Checkpoint 2026-10-25 (Supabase and remaining read-only checks)
- Old-binary OTA: only internal `preview` and `development` builds received it. Store builds (`production`, `beta`) did not. Code paths degrade: RevenueCat falls back to unavailable on import failure; PostHog is never loaded while collection is off; WebView only loads on the hidden Featurebase screen. Not tested on a real old build.
- Candidate clean at `bca0e67`. Removed the untracked `supabase/` CLI-cache folder my checks had created at the worktree root.
- Still open in code (R2-Q61, inside the R2-Q38 boundary): the PostHog config check runs after the Apple code is spent (`handler.ts` 118 vs 145), no fetch timeout on the PostHog call (153), and no method check. Analytics is off, so there is no live exposure yet.

## Checkpoint 2026-10-25 (owner go: fix everything that can be fixed)
- R2-Q63 done. `supabase migration repair 20261023205459 --status applied --linked --project-ref ...` returned `applied`. Before the repair, the live constraints, the insert policy's `with_check`, RLS, and grants matched the migration. PUBLIC has no privileges. `authenticated` has INSERT only. `service_role` has full privileges (Supabase default; the migration explicitly grants only SELECT).
- R2-Q64 done. `supabase migration up --linked --project-ref ...` applied `20261025040131` after a guard (only that version was pending). The live constraint `not_really_feedback_body_nonblank_check` is present. Its regex was checked in SQL (blank rejected, text accepted). Feedback rows: 0.
- History: both versions applied, with no local-only or remote-only entries. The CLI used its usual temporary login role; no password was supplied.
- Advisors after the fixes: one WARN, `auth_leaked_password_protection` (owner-only dashboard toggle).
- R2-Q66 done. PR #159 body corrected (state MERGED). The delete-account line says NOT done, and the Supabase bullet reflects the fixes above.
- R2-Q65 HELD (not deployed). Of the 12 most recent EAS builds, seven are store builds (2026-08-20 to 2026-10-21): `9511a5b16`, `d5543cfa2`, `473ecc57f`, `9198ae44e`, `84a404f51`, `996047b94`, `d2b17b488`. All seven call `functions.invoke('delete-account')` with no body and no reauth step. HEAD's handler returns 400 `apple_reauth_required` for Apple-linked accounts without a code, so deploying now would break Apple-account deletion on those builds. The merge's OTA went only to development and preview. Options:
  (a) Deploy now. Apple-account deletion fails on those store builds until they are replaced.
  (b) Deploy after the next store/TestFlight build carries the reauth code. Recommended. Needs approval for the EAS build.
  (c) Publish an OTA to the store channel first. Needs approval.
  (d) Change the handler so codeless requests skip revocation. This reopens the gap for those builds and needs the R2-Q38 park lifted.
  Rollback copy of the live v7 source: `C:/Users/ZEY/AppData/Local/hermes/backups/delete-account-v7-2026-10-25/`.
- Not done: leaked-password toggle and PostHog key revocation (owner-only); R2-Q61 handler hardening (inside the R2-Q38 park).

## Update 2026-10-25 (owner: "just deploy delete account as long as it will work for future builds")
- R2-Q65 DONE. Deployed `delete-account` only (no `--prune`, no `--no-verify-jwt`). Result: version 8, ACTIVE, verify_jwt true. Other functions unchanged: send-live-activity-push v15, register-live-activity-push v7, deactivate-live-activity-push v4.
- Verified: the deployed `index.ts`, `handler.ts`, and `_shared/appleSignInRevocation.ts` match HEAD `bca0e67` in content. The uploaded copy has CRLF line endings from the Windows checkout; the repo blobs are LF. Harmless for TypeScript. The handler and shared module pass `deno check`. The unit suite passes (1316/1316). An unauthenticated POST returns 401 from the gateway. The client sends `{ authorizationCode }` and the handler reads it, so the request format matches future builds.
- Not verified by me: a real Apple code exchange and revocation. I cannot read the Apple secret values.
- Accepted consequence: builds that send no Apple code (the seven store builds) get 400 `apple_reauth_required` for Apple-linked accounts until they are replaced. Email-only accounts are unaffected.
- Owner test (required): delete a throwaway Apple account on a development or preview build (they receive the OTA). On failure, the function log line `delete-account: Apple revocation stopped at <stage>` names the stage. `reauth` or `config` points to the request or the secrets. `exchange`, `id_token`, `subject`, or `revoke` points to Apple, a wrong `APPLE_CLIENT_ID` (should be the iOS bundle ID for native sign-in), or the signing key.
- Rollback if needed: redeploy the v7 source saved at `C:/Users/ZEY/AppData/Local/hermes/backups/delete-account-v7-2026-10-25/`.
- PR #159 body updated to match (state MERGED).


## Update 2026-10-25 (owner: "im not sure for tem 278 you decide", "for bundle id you decide too", "approve for tem 275", "run that stat check against eu", "close all gaps possible")
- TEM-278 (agent decisions under the owner's delegation; recorded here, not written to Linear):
  - Launch model, products, prices, 7-day intro offer, `tempo_premium`, and restore policy: kept as recorded 2026-10-23. The code matches the entitlement key (`mobile/src/modules/revenueCat.ts:71,75,81`).
  - Premium unlocks: the premium analytics views (trends and per-category breakdowns, gated by `isPremiumUser` in `mobile/src/screens/AnalyticsScreen.tsx`). The owner should confirm this against the paywall copy; I did not check the copy.
  - RevenueCat region: not visible from the code or my tools. Owner confirms it in the RevenueCat dashboard.
  - Beta testers keep Premium free: still open. It needs the server-side grant in TEM-305, so it is a launch gap.
- Bundle ID decision: keep `com.tempo.focustrainer` (`mobile/app.json`). It matches the store builds and the Apple client ID list in Supabase. Do not create a separate beta ID. Beta and production share it, and production has the beta unlock off. The owner should confirm the App Store Connect app record uses this ID; I cannot check App Store Connect.
- TEM-275 F5 (approved and run, read-only, no inserts) on `not_really_feedback` in project `spzhyejksfcwwzhxldjr`: RLS on. Insert policy `not_really_feedback_insert_own` requires the caller's uid and `is_anonymous` false. App roles have INSERT on four columns only. No anon grants. 0 rows.
- PostHog stat check (EU project 318308, read-only): API host `eu.i.posthog.com`; `anonymize_ips` true; `autocapture_opt_out` true; session recording, console logs, performance, web vitals, heatmaps, and dead-click capture all off; `ingested_event` false. Not in the response: a separate GeoIP toggle, and exception autocapture (unset). Owner check if those matter.
- `POSTHOG_PROJECT_ID` (Supabase secret) matches project 318308 by digest comparison. No value printed.
- PostHog key pasted in chat (2026-10-24): owner revokes it in PostHog. I cannot verify revocation. The owner says the stored Supabase key is different.
- Supabase leaked-password protection: Supabase's password-security doc says it is available on the Pro plan and above. The project is on the free plan, so it cannot be enabled. Options: upgrade, or accept the risk and document it. Email sign-up is enabled (`external_email_enabled` true); Apple is the primary sign-in path.
- Auth redirects: `tempo://auth/callback` and `tempo://reset-password` are on `uri_allow_list`, and match the app constants in `mobile/src/supabase/auth.ts`. `site_url` stays `http://localhost:3000`, the fallback only. Changing it is a remote PATCH and needs approval.
- Gaps the PR body still listed as missing already have tests: network-failure purchase (`mobile/tests/revenueCatBilling.test.ts:214`) and account-switch Premium clearing (`:224`). The PR body list is out of date.
- R2-Q61 (owner: "can you fix q61"): items 1, 2, and 3 are fixed in commit `849dfcd` with red-first tests (1,321 passing; Deno check passed). Deployed as delete-account v9 (ACTIVE, verify_jwt true; unauthenticated POST returns 401). The CLI now downloads transpiled JS, so the deployed copy was checked by code markers and call order, not byte for byte. Production runs `849dfcd` (identical tree to PR #160 head `5778287`). PR #160 is a draft against `main` (https://github.com/zeyorg/tempo/pull/160); it brings `main` in line once merged. No CI checks ran on that branch; local checks are the gate. Item 5 is answered by the project setting `anonymize_ips: true`. Item 6 is a doc-only note and unchanged. Item 4 remains a decision: PostHog's source (PostHog/posthog commit d584522, feature-flagged) sets `events_queued_for_deletion = delete_events and persons > 0`, so a mapped ID with no PostHog person returns 502 and blocks deletion. Options: (a) treat no-person as complete (a privacy call: unidentified events may remain), or (b) keep the block and add a fallback. Not changed. Only the handler and its tests changed; the TEM-276 worktree is untouched. The owner's request to fix Q61 is treated as lifting the handler part of R2-Q38 for these items only.

## Decisions and status 2026-10-26 (owner follow-up)
- TEM-301 (owner: a) verification: red before the change (2 failing), green after (unit 1323/1323, typecheck, lint, deno check exit 0). Commit 8726f7d.
- TEM-301 (owner: a): an Apple step that cannot run no longer blocks deletion. That covers a missing code, an Apple exchange failure, and a revoke failure. The stage is logged; the code never is. A broken Apple setup still returns 503 so the fault is seen; owner to confirm that choice. Commit 8726f7d on claude/TEM-301-apple-fail-open (not pushed, no PR). The live Apple test is still owner-run.
- R2-Q61 item 4 (owner: fix now, no live PostHog check yet): a reply with no person profile is accepted. Unidentified events can remain in PostHog. Shortcut comment in handler.ts. Owner must accept that residual before analytics is enabled. Live check not run.
- R2-Q61 item 6: index.ts header rewritten (8726f7d).
- R2-Q57 (owner: b): commits 490b142 (rule), 1631801 (edit path: check only a new Returned pick) and a11d55b (finish-early sheet copy) on claude/TEM-318-urge-default-escaped (not pushed). Copy decision for the owner to confirm: the sheet now says "You had an urge with no return recorded. Logs as Escaped." when no return was recorded.
  - Open: analytics still use the old rule (progressTrend returns, urgeInsights returns, achievements). A saved Escaped rep with an unrecorded urge can still count as a return there. Changing that changes the comeback metric (R2-Q52): owner decision.
  - Open: Rate and Edit no longer accept Returned without a recorded return, and there is no manual override. Say if you want one.
  - Open: the live timer's leave prompt still uses the old rule (TimerScreen deriveLiveRepOutcome call).
- R2-Q50 (owner: "I confirm"): option (a) confirmed. Counsel review is still needed before real collection. This is not counsel approval.
- R2-Q18 gate: not designed. Analytics collection stays off. The cross-device gate needs its own design, because it changes how events reach PostHog.
- Playwright on 1631801 (own dependencies): 34 of 34 pass. The earlier 28/32 run on 490b142 served the candidate's app bundle through a node_modules junction, so it is not evidence; superseded.
- Not done: no push, no PR, no deploy (delete-account v9 is live; 8726f7d changes it), no Linear writes, no PostHog or Supabase calls.

## Decisions and status 2026-10-26 (later: owner approved 1, 2, 4; update Linear)
- Item 1 (TEM-301 deploy): done. `delete-account` v10 is live from `8726f7d`. Checks: ACTIVE, JWT on, unauthenticated request 401, deployed copy has the skip log line and the PostHog changes. Draft PR #161 (Refs TEM-301). Not merged, so main is behind live until it merges.
- Item 2 (finish-sheet wording): approved, commit a11d55b.
- Item 3 (analytics rule): NOT approved, still open. Progress trend and urge insights still count an urge with no recorded return as a return; achievements still use the old rule. Options: A match Rate; B leave as is.
- Item 4 (manual Returned override on Rate): done in f41a0a3 on `claude/TEM-318-urge-default-escaped`. Draft PR #162 (Refs TEM-318). Edit still does not accept the override (not decided).
- Linear: TEM-301 moved to In Review with a status comment. TEM-318 comment added; status unchanged (In Review).
- Open: TEM-301 still lists TEM-286 as a blocker (Todo; owner policy decision). TEM-320 one-off scoring check not re-run. Live Apple test not run.

## Decisions and status 2026-10-26 (latest: A, Edit override, merges, TEM-301 Done)
- Item 3, option A (analytics follow the saved outcome): done in 9690499. Progress trend, urge insights and the Return rep achievement count a rep only when saved as Returned. Past numbers change for reps saved Escaped with an urge.
- Returned override in Edit: done in 9690499. The refusal alert is removed.
- PR #162 (TEM-318) merged, squash 18da478. Tree matches the tested tree. EAS Update run 40269876140: success.
- PR #161 (TEM-301) is NOT merged. Owner: wait for TEM-286. TEM-286 is still Todo and needs the owner's policy decision for unverified email accounts.
- TEM-301 marked Done in Linear per owner (2026-10-26). Code is live (delete-account v10); the live Apple test is not run.
- TEM-320 re-baselined (one-off, 200,000 synthetic sessions): 52,273 Rate defaults change Returned to Escaped; 0 gain a return; all changes involve an unrecorded urge. Real share depends on user data.
- Open: merged issues still In Review (TEM-275, 289, 292, 294, 318, 320). Owner decides whether they move to Done. TEM-297 needs the TEM-322 sandbox test. TEM-181 not built.
- Open: main is behind live until PR #161 merges. Do not deploy delete-account from main.
- Open: live Apple test (owner); live PostHog deletion check (not run); device checks (not merge gates).

## Decisions and status 2026-10-26 (rundown batch 2)
- Item 1, levels 5-9: owner "build a gate". Free users stop at level 4. Built on claude/level-gate-free-cap (local, not pushed; report pending).
- Item 2, Day 5 in-app banner: OPEN. Owner asked for context (not built).
- Item 3, live timer return indicator: approved (Rate return rule). Built on claude/live-timer-return-rule (local; report pending).
- Item 4, TEM-286 unverified accounts: approved (30-day rule; policy sentence is a draft for counsel, not published). Built on claude/TEM-286-unverified-accounts (local; purge defaults to dry run; not deployed). PR #161 stays held until TEM-286 merges.
- Item 5, Supabase site URL: allowlist checked read-only (app schemes present; site_url still http://localhost:3000). Change needs a separate go.
- Item 6, gates before analytics: deferred. Analytics stays off.
- Item 7, TEM-298: closed in Linear as Duplicate of TEM-275 (criteria mapped to tests; gap: no test pins resetAnalyticsIdentity on account deletion).
- Item 8, TEM-294 Q13 percentage cap: OPEN. Owner asked for context (not applied).
- Item 9, applied defaults R2-Q23, R2-Q27, R2-Q32, R2-Q34: OPEN. Owner asked for context.
- Item 10, Linear Done: TEM-275, TEM-289, TEM-292, TEM-294, TEM-318, TEM-320 (2026-10-26).
- Item 11, age-16 and App Store Connect items: deferred.
- Item 12, root checkout and stashes kept. Merged, superseded and PR-merged branches and clean worktrees are being removed; branches with unmerged commits are kept.
- Trial messaging (TEM-181): approved push copy (price and date). Built on claude/TEM-181-trial-messages (local; report pending). Downgrade paywall rejected, not built. Day 5 in-app banner not built (item 2 open).
- Item 12 cleanup result (2026-10-26): removed 18 worktrees whose work was merged, squash-merged or superseded. Five junction links to the root mobile/node_modules were unlinked one by one, and the root still has 484 entries. About 94 merged or superseded remote branches were deleted, then 40 more on a second pass (no failures). Kept for owner decision: 14 remote and 18 local branches with unmerged work and no open PR; 19 worktrees with unmerged or dirty work (TEM-276 owner-parked; TEM-297 has 3 dirty files; regression-fixes has 426 dirty files outside the repo); PR #161 branch (held).
- Owner approval 2026-10-26 ("Also merge delete the leftovers"): PR #161 (TEM-301) squash-merged as dabf359 on main. Live delete-account v10 code matches main for the function files. TEM-286 (fb176f5, local) merges cleanly onto dabf359. Leftover cleanup: 14 unmerged remote branches and the merged TEM-301 remote branch deleted; 27 local branches deleted (18 unmerged, 8 worktree-held, TEM-301); 9 clean worktrees removed, including one dangling node_modules junction. Backup: AppData/Local/hermes/backups/leftover-branches-2026-10-26.bundle (40 refs, verified). Kept: 4 worktrees with uncommitted work (TEM-275-review, TEM-289-integration, TEM-318-clean, integration-tem297) and the owner keep list (TEM-276 x3, TEM-297, TEM-321, regression-fixes). GitHub now has only main; level-gate, TEM-286 and TEM-181 branches are local, not pushed.

## Applied picks 2026-10-26 (owner: "that you can do", items not already decided)
- Level gate, Plan copy at the Free cap: "Free tier tops out at Level 4." (`stamina.isMaxLvl && !premium`). Premium at Level 9 keeps the warm-up line. Local commit `34bf7b5` on `claude/level-gate-free-cap`. Unit 1347/1347; lint and typecheck pass; browser check added to `verify-level-gate.spec.ts`. Not pushed.
- Trial reminder, `claude/TEM-181-trial-messages` (local): kept through sign-out and deletion; only an account switch cancels it (`a75da0b`). The price includes its billing period (`596b385`, reuses `getPlanPriceLabel`). Unit 1361/1361; lint and typecheck pass. Not pushed.
- Live timer: no code change. Empty worktree and branch `claude/live-timer-return-rule` removed (no unique commits).
- Restored locally from the 2026-10-26 bundle (no push): `claude/bug-hunt-fixes`, `claude/dev-tools`, `claude/regression-push-owner`, `claude/sdk56-upgrade`, `codex/reacticx-v2-tempo-auth`.
- TEM-318 worktree: removed the untracked `supabase/.temp` CLI cache.
- Legacy accounts (read-only count, production): `auth.users` has 254 rows; 252 are anonymous and none has an email. Not deleted. Origin unknown; owner to confirm whether these are test installs. TEM-286 excludes them from the purge.
- Not applied: return-rate text cap (TEST-294 Q13). `round2-plan.md` says no size cap before the owner's device check.
- Recorded as launch blockers, not fixed: Apple sign-in gaps (iOS account with no email cannot sign out or delete; web and Android cannot delete Apple accounts); beta unlock counts any non-free choice as Premium (remove before launch).
- Kept as decided defaults: R2-Q27, R2-Q32, R2-Q34; Dashboard paywall surface; TEM-276 parked.
- Done after the owner go: Supabase `site_url` is `tempo://auth-callback`; pushed three draft branches and opened PRs #163 (TEM-181), #164 (TEM-323), #165 (TEM-286); TEM-318 decisions/criteria were updated; TEM-323 exists in Linear. Still pending: TEM-181 and TEM-286 Linear status comments, and the post-review PR-body updates.
- Not built: Day 5 in-app banner (new UI; design approval still open).
- Day 0, Day 7, and mid-trial cancel banner copy: owner-approved as written; built on `claude/TEM-181-trial-messages` (PR #163), pending review fixes/verification.
- TEM-286 choices (exclude anonymous and no-email accounts; test-only tsconfig change): accepted; draft PR #165 is open. Purge remains undeployed and unscheduled; code review found blockers being fixed before any deployment.

## Owner replies 2026-10-26 (after the status report)
- Item 1 (Plan copy at the free cap): kept as "Free tier tops out at Level 4." Built on the level-gate branch.
- Item 2 (trial reminder): owner decision is to keep it through sign-out and deletion, and cancel on account switch and trial cancellation. Review found the sign-out-then-switch case misses cancellation; fix is in progress on the TEM-181 branch.
- Item 3 (252 anonymous accounts): owner confirmed they are test installs. No cleanup requested; nothing deleted.
- Item 4: approved Linear updates, the Supabase site URL change to `tempo://auth-callback`, and pushing the three build branches with review. Site URL is changed; code-path audit found a fallback `auth-callback` URL without a `type` parameter is silently ignored. App sign-in calls use explicit redirects. PRs #163–#165 are open as drafts; reviews/fixes in progress. Level-gate Linear ticket TEM-323 exists.
- Item 5 (purge): approved to wait. Not deployed or scheduled.
- PostHog: owner says it is handled separately. Do not repeat it in status reports.

## Owner replies 2026-10-26 (later)
- Scheduler secret: explained. It is the live-activity push secret, which migration 20260721070749 copies into the cron job text. Rotation still has no go.
- Day 5 banner promises Levels 5–9 as Premium: accepted. TEM-323 (level gate, PR #164) must merge before release.
- Device checks: owner cannot run them now. They are not merge gates, but they stay open before release: TEM-289 iPhone scenarios; VoiceOver (TEM-292, TEM-318); AX5 Dynamic Type (TEM-294); signed-in feedback form (TEM-275); native iOS WebView (TEM-321); Android text (R2-Q32); live Apple test on a throwaway account (TEM-301); sandbox trial path (TEM-181, needs TEM-322).

## Post-review code fixes 2026-10-26 (local; fresh parent verification)
- TEM-181 PR #163 branch HEAD `f9b8cac`: reminder owner tracking, cancellation retry, active-trial restore/reschedule, store-expiry timing, safe RevenueCat customer-info logging, stronger Day 7 ordering test. Parent reran `npm test` (1375 passed, 0 failed), lint and typecheck:tests (exit 0). No push yet; fresh read-only review running.
- TEM-323 PR #164 branch HEAD `f0d2b3b`: Home paywall purchase/restore wiring; actual Level 9 max semantics; tab-switch cleanup; Focus Tank and Re-earn cap; accessible labels; non-vacuous browser check; entitlement refresh. Parent reran `npm test` (1354 passed, 0 failed), lint and typecheck:tests (exit 0), level-gate Playwright (8 passed). No push yet; fresh read-only review running.
- TEM-286 PR #165 branch HEAD `e3b0ce6`: real GoTrue list/by-ID shape, email-identity age, fail-closed missing data, cross-page 100-account cap. Parent reran `npm test` (1368 passed, 0 failed), lint/typecheck:tests and Deno check (exit 0). Purge remains undeployed/unscheduled; fresh read-only review running.
- GitHub checks on the existing draft heads returned "no checks reported"; not a CI pass. The remotes still point at the pre-fix PR heads; update only after review verdicts and fresh local verification.

## Decisions 2026-10-26 (after the 7-item review)
- Item 1, Linear: updated. TEM-323 → Done (comment: purchase path still waits on TEM-297 sandbox checks). TEM-286 → In Progress (comment: merged dark; held). TEM-181 → In Progress (partial; Day 5 in-app banner open). TEM-181 comment to follow the copy-fix PR.
- Item 2, TEM-286 deployment: held by owner. Nothing deployed or scheduled.
- Item 3, Day 5 push copy: owner approved "If you keep your trial, you'll be charged [price] on [date]. Cancel anytime in Apple settings." Built as draft PR #167 (branch `claude/TEM-181-reminder-copy`, head `8122fac`). Tests 1445 passed, 0 failed; lint and typecheck:tests exit 0. Merged to main as `ca57014` (squash). Device notification check not run.
- Item 6, beta unlock: owner approved the reco. Release-gate rule added to `docs/tempo-app-store-code-readiness-checklist.md` as PR #166, merged to main as `66c193c`. No change to eas.json, the beta unlock, or App Store Connect.
- Item 7, worktrees: removed the TEM-181, level-gate, and TEM-286 worktrees and their local branches. Deleted their remote branches. Trees verified equal to main before removal.
- Item 4, same-Apple-ID account switch: owner decided keep as is (cancel the trial reminder on account switch). Known gap recorded; no code change.
- Item 5, scheduler secret: owner decided keep as is. No rotation and no Vault move. Owner believes no one else has repo access. GitHub lists 4 collaborators: zeydev, zeydevalt, altzeydev (admin) and filmshrrd-creator (not admin). To confirm; rotate before adding any collaborator.
- filmshrrd-creator: owner confirmed this access is OK (2026-10-26).
- Beta unlock: deferred. Owner will decide right before release.
- TEM-181: left as is by owner. TEM-322: still blocked, not started.
- Root checkout: moved to origin/main (`ca57014`). The 414 local changes (including 87 untracked files) are saved in `stash@{0}` "root-checkout backup 2026-10-26". Nothing deleted. The `tasks/` files were copied back into the folder.
- Worktrees: none removed. All 10 have unmerged commits or uncommitted files. TEM-289 and TEM-318 may be superseded; owner to decide.
- npm audit (origin/main lockfile): 22 issues in shipped packages (1 critical, 15 high, 6 moderate). Not fixed; awaiting owner go.
- "Ok for the rest": replacement-reminder delay kept (no change). TEM-286 read-then-delete gap accepted for the first live run.


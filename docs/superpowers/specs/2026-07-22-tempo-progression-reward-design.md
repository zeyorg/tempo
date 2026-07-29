# Tempo Progression and Reward System — Working Design

## Status

Draft. This document captures the code-backed audit, current recommendation, and open product decisions. It is not yet approved for implementation.

## Summary

Tempo already has a substantial progression system: nine stamina levels, duration-based trained range, segmented level progress, Focus Tank capacity, challenges, weekly rhythm, personal records, achievements, and six attention skills. The main issue is not a lack of gamification. The systems are fragmented, some user-facing explanations contradict the actual rules, and most qualifying reps receive weak progression feedback while rare level-ups trigger a long chain of competing celebrations.

The recommended direction is to keep **trained focus duration** as the primary progression axis. Levels certify the duration a user has trained consistently; Clean and Returned qualifying reps both advance the level. Challenges and weekly rhythm provide quicker rewards, while skills and records remain secondary evidence of development. Tempo should not add XP, coins, a literal brain map, or another progression currency unless this simpler system proves insufficient after testing.

The onboarding decision is now explicit: keep the leveling hook in onboarding — it's the app's real wedge — but correct its overclaiming sentence to match the real qualifying rule. Explain the full mechanics contextually through a one-time ring coachmark, `Starter rep` / `Level rep` labels in Plan, the tapped progression sheet, and the post-rep receipt.

## Product Position

Tempo should feel **calm, honest, and quietly athletic**. Progress must be concrete enough to motivate serious users without turning the app into a noisy productivity game.

Primary progression question:

> How long can I reliably train, and what rep will extend that range?

Secondary questions:

- What short-term challenge am I practicing?
- Am I maintaining a training rhythm?
- Which attention skills and personal records are improving?

## Current System

### Stamina ladder

`mobile/src/shared/lib/stamina.ts` derives the level by replaying saved sessions. Level is not stored separately.

| Level | Name | Current target | Reps required |
|---|---|---:|---:|
| 1 | Starter | 15m | 2 |
| 2 | Warm-up | 20m | 3 |
| 3 | Builder | 30m | 3 |
| 4 | Steady | 45m | 4 |
| 5 | Focused | 60m | 5 |
| 6 | Deep Work | 75m | 5 |
| 7 | Expert | 90m | 6 |
| 8 | Elite | 120m | 7 |
| 9 | Peak | 150m | Max |

A stamina rep currently counts only when it is:

- Live and non-manual.
- Deep.
- Not Recovery.
- Planned at or above the current target duration.
- Actually completed at or above the current target duration.
- Classified Clean or Returned. Both earn one full level-progress segment.

Quality for holding a level is evaluated separately over a rolling six-attempt window: Clean scores 1, Returned scores 0.5, and Escaped scores 0. A sustained score below 3 can soften the level by one.

### Current progression surfaces

- Home: large segmented stamina ring, current duration, level label, Focus Tank, next-rep action, and one active challenge.
- Ring sheet: full nine-level Stamina Ladder.
- Plan: duration chips containing warm-up anchors, trained durations, the next duration, and arbitrary custom durations.
- Rep completion: Clean, Returned, Logged, Reset, and challenge celebrations.
- Level-up: normal rep celebration, full-screen level glow, then a level milestone sheet.
- You: level summary, records, achievements, challenges, and the premium skill path.

### Current secondary systems

- Challenges: `3-day starter`, `Return Trio`, and `Deep Cut`.
- Skills: Awareness, Delay, Return, Friction, Endurance, and Recovery.
- Personal records: trained range, longest first urge, longest Clean rep, and best comeback day.
- Achievement records: First Catch, Returned Once, Range Unlock, and related milestones.

## Confirmed Problems

### 1. Onboarding overpromises

Current onboarding copy in `OnboardingScreen.tsx` says:

> Every rep you finish, or come back to, levels you up. Higher levels unlock longer reps.

This is not the actual rule. Short, Light, Shallow, Recovery, manual, and below-target reps do not advance stamina.

**Reversed from the original draft:** leveling stays in onboarding. The code comment directly above this line (`// Leveling hook: ties the rep just done to the payoff.`) shows this is a deliberate hook, not an accident — leveling up trained focus is the app's real wedge, and onboarding is the right place to plant that promise. Removing it would cut the payoff that makes someone want a second session. The actual bug is narrower: the sentence overclaims by saying *any* finished-or-returned rep levels you up, when only a real focused session at your trained length does.

**Exact change:** in `OnboardingScreen.tsx` (~line 1833), replace:

> Every rep you finish, or come back to, levels you up. Higher levels unlock longer reps.

with:

> A training rep you finish, or come back to, levels you up.

Two-word swap (`Every rep` → `A training rep`) removes the overclaim without adding a mechanics explanation. Do not expand this further with Deep/duration qualification language — that stays out of onboarding per Section D.

### 2. The recommended first rep may not move the level ring

Home defaults the first real rep to 5 minutes and offers 3m, 5m, 10m, and 15m. Level 1 requires two qualifying 15-minute Deep reps. A new user can therefore complete exactly what Tempo recommends and return to a ring that remains at 0/2.

**Resolved:** make 15m the default recommended first rep instead of 5m. Level 1's 15m target stays as-is. Lowering the Level 1 target to 5m or 10m was considered and rejected — that would certify a trivial duration and still requires touching the ladder; changing the default is the smaller, more honest fix. The completion-risk concern (a new user bailing mid-session) is softened by the fact that Tempo already treats incomplete/non-qualifying sessions non-punitively (see Recovery's `Reset saved` pattern) rather than as a dead end — so defaulting to the duration that actually earns credit is worth the small added risk of a longer first sit.

### 3. Home is range-heavy but action-light

The ring currently shows:

> LEVEL 2 · WARM-UP  
> 20  
> MIN TARGET  
> 1/3 reps toward 30m

The duration is appropriately prominent, but the qualifying action and next payoff are visually quiet. The screen then repeats duration in the next-rep row and Start Rep button.

**Confirmed in `DashboardScreen.tsx`:** a `Next rep` row (~line 477) and a `Start Rep` / `Start {label} rep` button (~line 232-234) both exist below the ring. Given the ring itself checked out as already well-hierarchized (Section B), this problem is smaller in practice than it reads — it's a minor redundancy between two existing rows, not a missing-action problem. Low priority; fold into Section B's copy pass rather than treating as separate work.

### 4. Intermediate progression feedback is weak

After a qualifying non-level-up rep, the celebration may show only a small uppercase line:

> +1 rep toward Level 3 · 30m

The segmented ring does not visibly fill during that celebration. Most reps therefore lack a satisfying progression beat even though the underlying system advanced.

### 5. Reward language conflicts

One level-up may be described as:

- `New range unlocked` in personal-best detection.
- `Stamina up` in the full-screen celebration.
- `Focus Tank grew` in the milestone sheet.

The main event—establishing a new trained range—loses clarity.

### 6. “Unlocked” does not match duration access

The Plan screen already exposes the next ladder duration before it is earned, and custom durations can be set from 1–180 minutes. Leveling does not literally unlock access. It establishes or certifies a longer trained range.

### 7. Some progression feedback can be inaccurate

`AppRoot.tsx` can create the `+1 rep toward Level...` label from planned target and outcome without checking the actual-duration condition used by `getStaminaTracking`. The UI should derive progress from the same shared result as the ring, not repeat an incomplete version of the rule.

### 8. The milestone sheet contains incorrect or ambiguous copy

**Confirmed in `LevelUpSheet.tsx`:**
- Line 69: header always reads `Focus Tank grew`, unconditionally — no check against Focus Tank's Level 6 cap.
- Line 103: label reads `min reps` (should be a duration/range word).
- Line 138-140: `Your Focus Tank capacity just grew.` — also unconditional, same cap issue.

Both need a `payload.nextLevel <= 6` guard, not just a wording change.

### 9. Challenge completion is mislabeled and the lifecycle dead-ends

Challenge completion currently displays:

> Challenge unlocked  
> NEW BADGE

The challenge was completed, not unlocked. Completed challenges are persisted but not meaningfully displayed. The automatic challenge-seeding effect also requires both active and completed challenge lists to be empty, so it does not naturally advance to the next eligible challenge after the first one finishes.

### 10. The reward chain is too long

One saved rep can trigger:

1. Normal rep celebration.
2. Challenge celebration.
3. Notification primer.
4. Level-up glow.
5. Level milestone sheet.
6. App Store rating prompt.

A challenge can delay a level-up behind two separate 3.2-second celebrations. The most important reward may arrive late and partially spoiled by the earlier `New range unlocked` personal-best card.

**Correction after reading `AppRoot.tsx` (~lines 697-769):** the six-step chain isn't uniform on every rep — verify per-item before implementing:
- Challenge celebration is deliberately queued to play *after* the rep celebration dismisses (there's a comment explaining an earlier timer-based approach broke the challenge's entrance animation). This part of the chain is real and confirmed.
- Level-up is a separate queued state (`setLevelUp`), shown via `LevelUpCelebration` then `LevelUpSheet`. Also confirmed real.
- The notification primer and App Store rating prompt are **not** triggered on every level-up — both are gated behind `isFirstQualifyingRep`, a one-time flag for a user's very first qualifying rep ever (see comments referencing TEM-111 and TEM-132). Since Level 1 requires 2 completions, a level-up cannot mathematically coincide with `isFirstQualifyingRep` — so the specific complaint "notification primer delays a level-up" likely doesn't occur via this path in practice today.
- What *can* still stack on one rep: challenge completion + personal best + level-up. That's a 3-4 item pileup, not 6, and it's the part actually worth reordering per Section J.
- The rating-prompt-timing complaint in Section J stays valid on its own terms: it currently fires right on `isFirstQualifyingRep` (the user's very first real win), which is arguably too early regardless of level-up interaction — Section J's recommendation to wait longer is still worth doing.

## Goals

- Make current level, trained range, progress, and next reward understandable at a glance.
- Preserve duration growth as the primary progression axis.
- Give every meaningful rep one visible, truthful reward.
- Reward Returned reps at least as clearly as Clean reps.
- Preserve low-friction starter reps without pretending they advance stamina.
- Make level-up the highest-priority reward when several milestones occur together.
- Keep the experience calm, minimal, accessible, and non-shaming.
- Reuse existing data and mechanics before adding new progression models.

## Non-Goals

- XP, coins, gems, energy currencies, or leaderboards.
- Literal brain-region unlocking.
- Social competition.
- Locking users out of longer timers.
- Making challenges mandatory for leveling.
- Replacing the return loop with duration-only productivity scoring.
- Redesigning the entire You/Analytics screen as part of the first progression pass.

## Proposed Design

### A. Primary model: trained range

Use one consistent progression sentence throughout Tempo:

> Complete Deep reps at your trained range. Clean and Returned both count. Fill the ring to establish a longer range.

Recommended terminology:

- `Trained range` instead of `min target` when describing the level already established.
- `Range expanded` or `new range established` instead of `new length unlocked`.
- `Level rep` for a planned rep that can advance the current level.
- `Starter rep` or `warm-up rep` for useful work that does not advance stamina.

### B. Home ring: wording only, not a redesign

Checked against `StaminaRing.tsx`: the ring already puts the trained duration front and center — it's the single largest element on screen today, with the level name small above it and progress small below it. This section is not a layout change. It's two label swaps:

- `MIN TARGET` → `MIN RANGE`.
- `1/3 reps toward 30m` → `1/3 · NEXT 30M` (shorter, same information).

Everything else on the ring — size hierarchy, segment layout, the tap-to-expand behavior — stays exactly as it is today.

### C. Level progression sheet

The sheet should explain what the compact ring omits.

Recommended current-level card:

> **YOU ARE HERE**  
> **Level 2 · Warm-up**  
> 20-minute trained range  
>  
> **1 of 3 complete**  
> Complete two more Deep reps of at least 20 minutes. Clean and Returned both count.  
>  
> **NEXT**  
> Level 3 · Builder · 30 minutes

Recommended ladder language:

- Past levels: `Established`, not `Completed`.
- Future level example: `Train 30m × 3 → establish a 45m range`.
- Keep Focus Tank explanation at the bottom as a secondary benefit.
- Keep demotion/softening education available, but do not lead the sheet with threatening quality language.

### D. First-session hook

**Reversed from the original draft:** keep the leveling hook in onboarding — it's the app's real wedge and an intentional part of the current flow (`// Leveling hook: ties the rep just done to the payoff.`). Do not give a fake level, add starter XP, or teach the full stamina qualification matrix (Deep-only, Recovery excluded, target-duration gate, etc.) — that's still too much detail for this moment and belongs in the tapped ring sheet (Section C) instead. Just correct the one overclaiming sentence, per Problem #1's exact-change note:

> A training rep you finish, or come back to, levels you up.

Progression disclosure sequence:

1. **Onboarding:** the corrected one-line hook above — what the wedge is, kept honest.
2. **First Home view:** a one-time coachmark anchored to the ring: `At-range Deep reps fill this ring. Clean and Returned both count.`
3. **Plan:** label whether the selected duration is a `Starter rep` or `Level rep` and state its effect in one line.
4. **Tapped ring:** show the exact current requirement and ladder mechanics.
5. **Rep complete:** show what changed, if anything.

First-rep duration treatment:

- 15m default: `Level rep`.
- 3m/5m/10m still offered: `Starter rep`.
- Supporting copy: `15m is your Level 1 rep. Shorter reps still build your rhythm and challenges.`

After a first shorter rep (if the user picks one instead of the default), show immediate existing progress such as:

> **3-day starter · 1/3**  
> First training day logged.

After a qualifying 15-minute Deep rep (the default path), level progress takes priority:

> **LEVEL 1 PROGRESS · 1/2**  
> One more 15m Deep rep establishes your 20m range.

The guided onboarding return remains the emotional first reward. Progression begins when the user reaches the real training surfaces.

### E. Motivation architecture: one action, one visible consequence

Tempo should feel rewarding because the user's real training leaves evidence, not because the app emits more effects. Use four loops with different time horizons:

| Horizon | User question | Tempo response |
| --- | --- | --- |
| Every rep | `Did that matter?` | One compact receipt showing the most important thing that changed. |
| This week | `What should I do next?` | One active Training Drill and a forgiving weekly rhythm. |
| Over time | `Am I getting stronger?` | Trained range, level ring, records, and range history. |
| Premium depth | `What should I train now?` | Training Profile, weekly review, and personalized drills. |

The loops must stay separate. A 5-minute starter rep can build rhythm and challenge progress without falsely filling the stamina ring. A qualifying rep can fill the ring without also needing XP, coins, or a streak requirement.

### F. First-use reward sequence

The first ten minutes should contain a real win before the user understands the whole system:

1. The guided urge-and-return exercise proves the core behavior and gives the emotional win.
2. Home recommends the 15m `Level rep` by default; shorter starter reps remain available.
3. Completing the default rep advances both the ring and `3-day starter · 1/3` / weekly rhythm at once.
4. Completing a qualifying rep visibly fills a ring segment.
5. The completion screen names only the highest-value consequence, then returns the user to a Home state that visibly preserves it.

This is an honest version of endowed progress: the user begins with a completed guided return and a starter challenge already available, but Tempo never fabricates stamina progress.

### G. Plan screen

**Confirmed in `PlanSessionScreen.tsx`:** it already imports and uses `getDurationLadder`, `snapToLadder`, and `getStaminaTracking` from `stamina.ts` (line 8) — the chip durations are already built from the same shared ladder logic this section requires, so no new calculation layer is needed. What's genuinely missing is the labeling text itself (`Warm-up` / `Trained` / `Next range` / `Newly established`) — none of that role language exists on the chips today. This section is net-new UI text on top of existing, correct data, not a data-layer fix.

Make duration choices disclose their progression role without locking access.

Suggested chip roles:

- Short anchors: `Warm-up`.
- Current target: `Trained`.
- Next ladder duration: `Next range`.
- Recently earned current target: `Newly established`, not `newly unlocked`.

Dynamic supporting copy below the duration/effort controls:

> This 20m Deep rep advances Level 2 if completed Clean or Returned.

Or:

> This is a warm-up rep. Your trained range stays at 20m.

The wording must derive from the same shared qualification logic as `getStaminaTracking`.

### H. Rep-complete reward receipt

**Grounded in current code:** `RepCompleteCelebration.tsx` already renders a `CelebrationStats` receipt with up to four lines — `durationLabel`, `urgesHandledLabel`, `todayCountLabel`, `staminaLabel` (lines 21-26, 195-249). This is not a new component. The fix is narrower and lives entirely in `staminaLabel`:

- It currently contains the word "unlocked" and is styled red when it does (line 216-224, 245) — replace that string with honest range-progress language (see Section A terminology) and drop the red/warning-style coloring tied to the word "unlocked" specifically.
- It's derived separately from the ring's own calculation (this is Problem #7's `AppRoot.tsx` bug) — it must call the same `getStaminaTracking` result the ring uses, not recompute progress from planned target/outcome independently.
- Give `staminaLabel` more visual weight than the other three stat lines when it represents level progress (the segment-fill animation from Section H below), since today it's styled identically to `durationLabel`/`urgesHandledLabel`/`todayCountLabel` even though it's the most important line when present.

Keep the current primary outcome language:

- Clean: `Rep complete`.
- Returned: `The comeback is the rep`.
- Recovery: `Reset saved`.

Add one compact `What this rep changed` receipt. Select only the highest-value one or two changes.

Qualifying progress example:

> **RANGE PROGRESS**  
> ● ● ○  
> **2 of 3 complete**  
> One more 20m Deep rep → Level 3 · 30m

The newly earned segment should fill during the celebration with one restrained haptic. Do not add confetti or a second currency.

Non-level examples:

- `3-day starter · 1/3`.
- `Weekly rhythm · 1/4`.
- `Return record · 2 today`.
- A genuine personal best.

If nothing advanced, show the honest outcome and saved rep without manufacturing progress.

### I. Level-up reward

**Grounded in current code:** `LevelUpCelebration.tsx` currently shows the kicker `Stamina up` (line 353) and subtitle `{newTarget} min target · new length unlocked` / `{newTarget} min target · longest rep ever` (lines 285-287). This is one of the three conflicting phrases in Problem #5 — the other two (`New range unlocked` in personal-best detection, `Focus Tank grew` in the milestone sheet) live in other components for the *same* event. Exact changes:

- `LevelUpCelebration.tsx` line 353: `Stamina up` → `Range expanded` (`Peak reached` at max level stays as-is).
- `LevelUpCelebration.tsx` lines 285-287: `{newTarget} min target · new length unlocked` → `{newTarget} min range · trained range grew`.
- Whatever component renders `New range unlocked` for personal-best detection must not fire in the same flow as this celebration when a level-up is already queued (see Section I's existing note on removing the duplicate personal-best spoiler).
- The milestone sheet's `Focus Tank grew` line must become conditional on `payload.nextLevel <= 6` (Problem #8) — Focus Tank capacity caps there.

Make range expansion the single primary event.

Full-screen celebration:

> **RANGE EXPANDED**  
> **LEVEL 3 · BUILDER**  
> **30 MINUTES**  
> Your trained range grew from 20m.

Follow-up sheet:

> **New range established**  
> 20m → 30m  
> Next: complete three 30m Deep reps  
> Clean and Returned both count.

Focus Tank becomes conditional secondary copy:

> Focus Tank capacity increases tomorrow.

Do not display that line after the capacity cap. Remove the range personal-best preview from the normal rep celebration when a dedicated level-up is queued.

### J. Reward priority and sequencing

Recommended priority:

1. Level-up.
2. Personal best.
3. Qualifying level segment.
4. Challenge completion.
5. Weekly rhythm or other supporting progress.

When a rep earns multiple rewards:

- Show the highest-priority celebration first.
- Put secondary rewards into the same final receipt or milestone sheet.
- Example: `Also completed: Return Trio`.
- Do not chain another full-screen celebration for each reward.

Notification and rating prompts:

- Do not place the notification primer between a rep and its level-up.
- Show notification setup after returning to Home or at another calm moment.
- Do not request an App Store rating after the first qualifying rep. Wait until the user has repeated the value loop several times, such as multiple qualifying reps or returns.

### K. Challenge lifecycle

**Grounded in current code — this is a precise, locatable bug, not a vague gap:**

1. `AppRoot.tsx` lines 560-569: the auto-seed effect only fires when `noActive && noCompleted` are both true (`userState.activeChallenges.length === 0` AND `userState.completedChallenges.length === 0`). The moment a user finishes their first challenge, `completedChallenges` is no longer empty, so this condition can never be true again — no challenge is ever auto-suggested after the first one. **Fix:** change the condition to fire whenever there is no *active* challenge, regardless of completed history: `if (userState.onboardingComplete && noActive) { const suggestion = getSuggestedChallenge(userState); ... }`. `getSuggestedChallenge` (in `challenges.ts`, lines 106-122) already correctly excludes both active and completed IDs from its suggestion — it was never the broken part; the broken part is that the effect that calls it stops running.
2. `RepCompleteCelebration.tsx` line 33: the `challenge` outcome's `HEADLINE` entry reads `{ title: 'Challenge unlocked', eyebrow: 'NEW BADGE', ... }`. **Fix:** `title: 'Challenge complete'`, drop `NEW BADGE` (nothing was unlocked or badged — replace with something like the challenge's own completion line, e.g. `eyebrow: 'TRAINING MILESTONE'`).
3. Completed challenges are persisted in `userState.completedChallenges` already but have no dedicated display surface under You — needs a new `Training milestones` list reading that existing array. No new data model required.

Change completion copy to:

> **CHALLENGE COMPLETE**  
> **3-day starter**  
> Three training days logged.

When no challenge is active, evaluate the next eligible incomplete challenge even if completed challenges already exist. Keep at most one primary active challenge on Home.

Potential sequence using current definitions:

1. `3-day starter` for forming rhythm.
2. `Return Trio` after the user has encountered an urge.
3. `Deep Cut` after sufficient training history.

Show completed challenges under You as `Training milestones`, using the already-persisted `completedChallenges` data.

Challenges remain optional training drills and never gate trained range.

### L. Skills and records

Keep Awareness, Delay, Return, Friction, Endurance, and Recovery secondary. Present them as a `Training Profile`, not anatomical brain regions.

They answer how attention is developing; the range level answers how long the user can reliably train. Do not add independent skill levels to Home in the first progression pass.

### M. Premium progression that still feels like Tempo

Premium should add interpretation, personalization, and permanence—not a second economy.

Recommended premium concepts, in priority order:

1. **Weekly Training Review:** one meaningful pattern, one record, and one recommended next drill. Example: `You returned 4 of 6 times after a phone urge. Try Return Trio next.`
2. **Adaptive Training Drills:** recommend one short challenge from observed behavior, such as `Phone Return`, `Late Start`, or `First Urge Delay`. Recommendations must be explainable and based on enough real data.
3. **Training Profile:** the existing Awareness, Delay, Return, Friction, Endurance, and Recovery model, presented as a quiet profile rather than six competing levels on Home.
4. **Training Logbook:** a durable range timeline, personal records, completed drills, and meaningful milestones. This gives past effort a collectible quality without coins or loot.
5. **Training Cycles:** optional monthly sets of three or four drills with a restrained completion seal. Never expire core progress or punish a missed cycle.

Possible later cosmetic layer: subtle ring finishes or milestone seals earned by real achievements. This should remain optional, visually restrained, and never become the reason to complete a rep.

## Alternatives Considered

### XP-based leveling

Rejected for now. XP would reward more actions but obscure the direct connection between focused duration and progression. It adds another number without solving the current visibility problem.

### Literal brain map

Rejected as the primary progression model. It risks questionable neuroscience, a more juvenile tone, and significant visual/system complexity. The existing six skills can provide the same conceptual depth inside the Training Profile.

### Challenges as level gates

Rejected. It makes level advancement harder to explain and can force behavior unrelated to trained duration.

### Locking longer timers

Rejected. Tempo should preserve user autonomy. The app can distinguish trained, next, and custom ranges without prohibiting longer work.

### Enlarging the level number above all else

Still possible but not recommended. It produces a stronger game identity at the cost of weakening the duration-based product promise.

## Research Notes

- Apple’s progress guidance favors determinate, accurate progress and succinct contextual descriptions. Applying that guidance to a persistent level ring is an inference, but it supports keeping Home numerical and stable while moving mechanics into the tapped sheet.
- Duolingo reported a 3.3% increase in Day 14 retention after separating an easy streak action from daily-goal progress. The relevant lesson is architectural: Tempo’s low-friction rhythm and harder trained-range progress should remain separate.
- Finch starts users with a few small goals; completing them provides energy and leads to a first adventure. Tempo should copy the rapid visible consequence, not the pet or currencies: the first real rep should advance an existing starter challenge or the ring.
- Forest turns each focus session into a durable object in a growing collection. The Tempo equivalent should be a training logbook of real reps, range history, records, and completed drills—not decorative XP.
- The endowed-progress effect found higher persistence when a goal was framed as already begun. Tempo can use this ethically by counting the guided return as a genuine first training event and immediately presenting the starter challenge, while keeping stamina progress truthful.
- Research grounded in Self-Determination Theory suggests game elements work best when they support autonomy, competence, and relatedness. For Tempo, autonomy means custom durations remain available; competence means exact feedback and adaptive difficulty; relatedness can remain optional rather than forcing social competition.

References:

- https://developer.apple.com/design/human-interface-guidelines/progress-indicators
- https://blog.duolingo.com/improving-the-streak/
- https://help.finchcare.com/hc/en-us/articles/42149821015693-New-User-Guide
- https://help.finchcare.com/hc/en-us/articles/37779940291213-Creating-and-Completing-Goals
- https://www.forestapp.cc/en/
- https://faculty.wharton.upenn.edu/wp-content/uploads/2012/04/PSC.pdf
- https://link.springer.com/article/10.1007/s11423-023-10337-7
- https://support.apple.com/en-lamr/guide/watch/apd3bf6d85a6/watchos

## Rollout Shape

This is a product sequence, not yet an implementation plan.

### Phase 1: truth and hierarchy

- Correct the overclaiming onboarding sentence; keep the leveling hook itself.
- Default the recommended first rep to 15m.
- Add the one-time ring explanation and contextual `Starter rep` / `Level rep` treatment.
- Swap two ring labels (`MIN TARGET` → `MIN RANGE`, shorten the progress line).
- Rewrite the level sheet around trained range and explicit qualifying reps.
- Replace false `unlock` language.
- Fix `min reps`, conditional Focus Tank growth, and inaccurate `+1` progress derivation.

### Phase 2: rewarding every meaningful rep

- Add the animated progress receipt to rep completion.
- Make the first real rep advance the existing starter challenge/rhythm visibly.
- Consolidate level-up copy and remove the duplicate range personal-best spoiler.
- Reorder combined rewards by importance.

### Phase 3: challenge continuity

- Automatically select the next eligible challenge.
- Correct challenge-completion language.
- Surface completed challenges as Training milestones.

### Phase 4: evaluate before adding systems

- Test whether users can answer: current level, trained range, qualifying action, progress count, and next reward.
- Measure first-rep completion, second-rep return, progression-sheet opens, qualifying-rep frequency, and level completion.
- Only consider additional gamification if comprehension and repeat behavior remain weak after the core system is coherent.

## Verification Requirements

- New user at zero sessions.
- First 5m starter rep.
- First qualifying 15m Deep Clean rep.
- First qualifying Returned rep.
- Nonqualifying short/Shallow rep.
- Normal `+1` progress without level-up.
- Rep that levels up.
- Rep that completes a challenge and levels up simultaneously.
- Level 6→7 where Focus Tank no longer increases.
- Max-level state.
- Recently softened/demoted state.
- Reduced-motion behavior.
- 375×812 and larger native layouts.
- VoiceOver labels for the ring, progress receipt, duration roles, and sheets.

## Open Questions

1. Confirm the compact range-first Home ring or choose level-first/progress-first.
2. ~~Decide whether the first-run duration should remain 5m by default or recommend 15m more strongly as the first Level rep.~~ Resolved: default to 15m (see Problem #2).
3. Decide how explicitly Home should label nonqualifying starter/warm-up reps.
4. Decide whether the rolling demotion rule should remain, become more visible, or be revisited separately.
5. Decide the exact threshold for notification and App Store rating prompts.
6. Decide whether completed challenges belong directly in You or inside a dedicated Training milestones sheet.
7. Decide whether the premium direction should prioritize Weekly Training Review or the Training Logbook after the core progression repair.

## Current Decision

Recommended, not approved:

- Preserve the existing duration-based stamina model initially.
- Default the recommended first rep to 15m (Level 1's target) instead of 5m; shorter durations remain available.
- Keep the leveling hook in onboarding, but correct the overclaiming sentence to match the real qualifying rule.
- Make `trained range` the shared language across Home, Plan, celebrations, and You.
- Use the compact range-first Home ring.
- Make progress after every qualifying rep visible and rewarding.
- Use one active Training Drill and weekly rhythm for immediate starter rewards.
- Consolidate and reprioritize the reward chain.
- Keep the skill system secondary and use interpretation, personalization, and permanence as the premium layer.

Human review is required before implementation planning.

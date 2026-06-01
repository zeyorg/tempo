# Tempo Repair Changes

This document lists the changes made in the repaired clone:

`C:\Users\ZEY\Downloads\tempo\mobile-tempo-repair`

The original app in `mobile/` was preserved.

## Clone And Package

- Created a separate cloned app directory: `mobile-tempo-repair`.
- Copied the mobile app source, assets, tests, and package files into the clone.
- Excluded generated/dependency folders during the clone step, then ran `npm install` in the clone.
- Renamed the clone package from `tempo-mobile` to `tempo-mobile-repair`.
- Updated `package-lock.json` to match the cloned package name.

## Product Direction

- Re-centered the app around the FixPlan loop:
  - Start rep.
  - Predict escape route.
  - Protect the rep.
  - Catch urge.
  - Delay.
  - Return.
  - Learn pattern.
- Kept Tempo as a focus relapse training app, not a blocker.
- Preserved product vocabulary:
  - Rep
  - Urge
  - Escape route
  - Return
  - Reset
- Added more explicit “The comeback is the rep” copy in returned moments.

## Design Direction

- Referenced the `/impeccable` product UI guidance.
- Restored the home page stamina circle as the central visual anchor after overcorrecting it away.
- Reduced, but did not remove, secondary systems on the dashboard.
- Made the next-rep/reset coaching card more compact so the ring remains the strongest visual element.
- Changed recovery/reset CTA color to sage so it feels supportive instead of punitive.
- Moved noisy analytics systems behind disclosure where appropriate.

## New Files

- `src/shared/constants/friction.ts`
  - Added route-specific friction actions.
  - Added helper functions for friction actions by route and label lookup.
- `src/shared/lib/weeklyPrescription.ts`
  - Added weekly coaching prescription logic.
  - Computes top route, first urge timing, recommended duration, best return cue, and friction recommendation.
- `src/shared/lib/logFilters.ts`
  - Added shared log filtering for Reps, Urges, Resets, and All.
- `RepairChanges.md`
  - This change log.

## Type And State Changes

Updated `src/shared/types.ts`:

- Added `FrictionActionKind`.
- Added `FrictionAction`.
- Added `SessionFrictionAction`.
- Added `returnIntent` to `PauseBlock`.
- Added session fields:
  - `protectedRep`
  - `frictionActions`
  - `parkingLot`
  - `returnIntent`
- Added preference fields:
  - `preferredRepLength`
  - `reminderTime`
  - `defaultFrictionActionIds`
- Expanded `TomorrowsTask` with:
  - `predictedEscapeRoute`
  - `frictionActionId`

## App Coordinator Changes

Updated `src/app/AppRoot.tsx`:

- Wired friction actions into session creation.
- Wired protected rep state into session creation.
- Passed predicted route into the Protect this rep flow.
- Saved friction actions and protected rep flag when starting a protected rep.
- Passed parking lot entries from timer to rate session.
- Passed return intent from timer to rate session.
- Passed timer-provided outcome into rate session.
- Saved tomorrow’s planned route and friction action.
- Restored dashboard coordination after flow changes.

## Dashboard Changes

Updated `src/screens/DashboardScreen.tsx`:

- Added a next-rep/reset coaching card.
- Added first 3 reps training arc copy:
  - Rep 1: baseline 10-minute rep.
  - Rep 2: predict escape route.
  - Rep 3: use “I want to escape.”
- Added likely escape route to the next action.
- Added returns to the daily summary.
- Changed “Plan session” to “Plan protected rep.”
- Changed “Close Day” to “Set tomorrow.”
- Temporarily removed too much visual design, then restored the stamina circle as the central dashboard element.
- Kept the Focus Tank explanation demoted.
- Removed the challenge card from first paint.
- Kept reset suggestion calmer and less punitive.

## Onboarding Changes

Updated `src/screens/OnboardingScreen.tsx`:

- Reframed the first screen around:
  - “Train the moment you want to escape.”
  - “The comeback is the rep.”
- Made onboarding more action-oriented.
- Changed the final CTA to “Start first 10m rep.”
- Kept route selection as part of first setup.

## Plan Session Changes

Updated `src/screens/PlanSessionScreen.tsx`:

- Moved likely escape route prediction into the main setup flow.
- Added a route-specific “Protect this rep” preview.
- Shows route-specific friction preview items before starting.
- Kept advanced options behind disclosure.

## Protect This Rep Changes

Updated `src/screens/RitualScreen.tsx`:

- Reworked the generic pre-rep ritual into “Protect this rep.”
- Shows route-specific friction actions when an escape route is predicted.
- Supports friction action types:
  - Check
  - Write
  - Choose
- Saves selected friction actions into session data.
- Adds “Start protected rep.”
- Adds “Start anyway.”
- Tracks whether a rep was protected.
- Fixed generic protection copy and behavior so one checked item is enough when the screen says one action is enough.

## Timer Changes

Updated `src/screens/TimerScreen.tsx`:

- Kept “I want to escape” as the most important timer control.
- Added “Park thought” during a rep.
- Saves parking lot thoughts into session data.
- Changed urge surf completion to show:
  - Return to task
  - I escaped
- Added return intent prompt on return.
- Saves return intent into pause/session data.
- Reduced prominence of mid-rep duration editing.
- Updated urge completion copy to include “The comeback is the rep.”

## Rate Session Changes

Updated `src/screens/RateSessionScreen.tsx`:

- Replaced binary Completed/Incomplete outcome with:
  - Clean rep
  - Returned after urge
  - Escaped / broke
- Maps visible outcomes internally:
  - Clean rep -> `completed`
  - Returned after urge -> `returned`
  - Escaped / broke -> `failed`
- Added returned-session celebration copy.
- Added “What helped?” prompt for returned sessions.
- Added route prompt for returned and escaped sessions.
- Added next friction action prompt for escaped sessions.
- Shows parking lot entries in the save flow.
- Keeps tags and reflection optional.

## Analytics Changes

Updated `src/screens/AnalyticsScreen.tsx`:

- Added weekly prescription card.
- Added top route, focus fuse, protected reps, and next friction action to the top analytics section.
- Kept return rate as a primary analytics signal.
- Moved records, active challenge, badges, and heatmap behind “Show full breakdown.”
- Updated empty analytics copy to emphasize “The comeback is the rep.”

## Log Changes

Updated `src/screens/LogScreen.tsx`:

- Added filters:
  - Reps
  - Urges
  - Resets
  - All
- Emergency urges are now visible through Urges and All filters.
- Changed log framing to “Reps, urges, and resets in one story.”
- Shared filtering logic moved into `src/shared/lib/logFilters.ts`.

## Recovery Changes

Updated `src/screens/RecoveryScreen.tsx`:

- Reframed recovery as support for the next rep.
- Added copy:
  - “Reset before the next rep.”
  - “You are not quitting. You are lowering pressure so the next rep can happen.”
- Added next smallest rep options:
  - Start 5m
  - Start 10m
- Kept reset logging.

## Shutdown / Tomorrow Planning Changes

Updated `src/screens/ShutdownScreen.tsx`:

- Renamed the flow toward “Tomorrow’s first rep.”
- Captures:
  - Tomorrow’s first task
  - Likely escape route
  - First friction action
  - Open loops
- Saves planned route and friction action with the tomorrow task.

## Settings Changes

Updated `src/screens/SettingsScreen.tsx`:

- Added a Training setup section.
- Added preferred rep length selection.
- Added default friction checklist preview.
- Kept default escape route selection.
- Selecting a default route updates the friction checklist preview.

## Shared Logic Changes

Updated `src/shared/lib/recommendation.ts`:

- Added first-week duration behavior.
- Uses 10 minutes for the first baseline rep.
- Adds predicted escape route defaults from recent route or preference.

Updated `src/shared/lib/trainingMetrics.ts`:

- Added protected rep detection.
- Added protected reps metric.
- Changed explicit `returned` outcome to be honored as returned.
- Kept recovery and failed classifications.

Updated `src/shared/components/RepCompleteCelebration.tsx`:

- Changed returned celebration headline to:
  - “The comeback is the rep”

## Tests

Updated `tests/sharedLogic.test.ts`:

- Added coverage for explicit returned outcome logic.
- Added coverage for friction action persistence.
- Added coverage for protected rep analytics.
- Added coverage for weekly prescription logic.
- Added coverage for log filters and emergency urge visibility.

Existing tests still cover:

- Personal bests.
- Streaks.
- Stamina.
- Review disclosure.
- Recovery recommendation behavior.

## Verification

Commands run from `mobile-tempo-repair/`:

- `npm install`
- `npm run lint`
- `npm test`

Latest results:

- `npm run lint`: passed.
- `npm test`: passed, 22 tests.
- Chrome localhost smoke test: app served at `http://localhost:8099`.

## Chrome Walkthrough Findings

Tested in Chrome against `http://localhost:8099`.

Confirmed working:

- Dashboard loads.
- Plan protected rep opens.
- Route prediction works.
- Route-specific friction preview appears.
- Protect this rep flow appears.
- Protected rep can start.
- Timer starts.
- Urge surf opens.
- Urge surf completion shows Return / Escaped choices.
- Returning resumes timer.
- Rate session shows Clean / Returned / Escaped.
- Log filters work.
- Emergency urge appears in Urges filter.
- Stats top section shows weekly prescription.
- Settings training setup preview works.
- Tomorrow-first-rep flow saves.

Issues found and fixed during Chrome walkthrough:

- Dashboard became too stripped down after an overcorrection.
  - Fixed by restoring the stamina circle as the home anchor.
- Recovery CTA looked too severe.
  - Fixed by using sage styling.
- Analytics had too much challenge/badge/heatmap noise above disclosure.
  - Fixed by moving those sections behind full breakdown.
- Generic protection screen required all checks despite saying one action was enough.
  - Fixed by allowing one check.
- Explicit Returned outcome could be overridden on short reps.
  - Fixed by honoring `outcome: 'returned'`.

## Known Remaining Notes

- Web preview seeds demo data, so a totally clean first-install onboarding run is hard to verify in Chrome without altering dev seeding behavior.
- The app still contains legacy systems such as stamina, challenges, badges, and level progression, but the repaired clone demotes them instead of deleting them.
- Expo web reported patch-version compatibility warnings:
  - `expo@54.0.34`, expected `~54.0.35`
  - `expo-font@14.0.11`, expected `~14.0.12`
- `npm install` reported dependency audit issues from the dependency tree.

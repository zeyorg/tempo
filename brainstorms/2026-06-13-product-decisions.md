# Tempo Product Decisions: Brainstorm / Discovery Notes
Date: 2026-06-13 · Goal: Resolve 9 pending UX/product decisions from daily log feedback

## Summary / key decisions
- Sub-60s warning: show inline warning on "Done Early" tap, not a separate screen
- Pause/background: unified 30-min grace period, return dialog on re-open
- StaminaRing inner ring: static full sage green, no data connection
- Urge surf: keep 30-second countdown, timer PAUSES during urge surf, resumes on "Back to work"
- Return bank threshold: flat 3 minutes
- Focus Tank tap: keep current FocusTankSheet bottom sheet — no separate nav screen
- Nav structure: 4-tab (HOME · REPS · RESET · YOU), gear icon ⚙ on YOU screen → Settings
- Challenges: 3-day starter (beginner) · Return Trio (consistency) · Deep Cut 45-min (mastery) — drop Phone Free
- Timer screen ring: replace breathing orb with progress ring (fills toward target, ring does the breathing); urge surf keeps its pulsing clay circle unchanged
- Training load bar tap: switch to REPS tab with that day's filter pre-applied

## Open flags (pending input)
- None — all questions resolved

## Bug fixed this session
- FocusTankSheet blank on native: ScrollView `flex-1` gets 0 height inside maxHeight container on React Native (Yoga limitation). Fixed by replacing `className="flex-1"` with `style={{ maxHeight: windowHeight * 0.55 }}` using `useWindowDimensions`.

---

## Q&A log

### Q0 — Sub-60s warning placement
- Asked: Where should the sub-60s warning appear?
- Captured: Show warning inline when user taps "Done Early" and elapsed < 60s. Not a separate screen or persistent live indicator. Just a friction nudge at the moment of action.
- Flags: none

### Q1 — Sub-60s warning copy / behavior
- Asked: What does the warning say and what are the options?
- Captured: Warning appears below the "Done Early" button when elapsed < 60s. Copy TBD but conveys "this rep is too short to count." User can still end anyway. No hard block.
- Flags: Final copy TBD

### Q2 — Pause timer: cumulative vs per-event + background grace policy
- Asked: Should pause time be cumulative or reset per pause event? What happens when user backgrounds the app?
- Captured:
  - Pause limit: 1 hour total (cumulative across the rep)
  - Background: unified 30-minute grace period (same threshold whether user paused or just backgrounded)
  - On re-open after background: show return dialog ("Did you make it back?") — not auto-resume
  - Users backgrounding mid-rep is treated the same as leaving — no hidden auto-end surprises
  - Established app pattern research confirmed: most focus apps use a grace window + explicit return prompt
  - Tempo should communicate limits somewhere (onboarding or in-app) so users aren't surprised
- Flags: Exact onboarding copy for background behavior TBD

### Q3 — Timer ring visual (StaminaRing inner ring)
- Asked: What should the inner sage green ring on the dashboard StaminaRing show?
- Captured:
  - Current: inner ring drains based on Focus Tank capacity remaining (capacityRemaining prop)
  - Decision: make it static — full circle, sage green (#5c8567), opacity 0.85, always full
  - Remove the capacityRemaining data connection entirely
  - Reason: user rarely sees the dashboard while a rep is active, so live depletion is invisible anyway; static ring looks better and is less confusing
  - Color change on depletion: left open — may revisit
- Flags: Color-shift-on-depletion idea not closed, may revisit later

### Q4 — Urge surf: timer behavior + countdown duration
- Asked: Does the main timer keep running during urge surf? Should it pause? What duration for the countdown?
- Captured:
  - Countdown stays at 30 seconds — gives user a tangible, winnable goal ("just hold out for 30 seconds")
  - Clinical best practice is 2–5 min for full urge surfing, but 30s works as a gamified focus mechanic
  - Main timer PAUSES during urge surf — durationSeconds = pure focus time only, no inflation
  - Flow: tap "I feel an urge" → timer pauses → 30s countdown runs → tap "Back to work" → timer resumes from where it left off
  - If 30s expires without tapping: timer auto-resumes, urge surf win celebrated
  - If user backgrounds during urge surf: 30-min grace period takes over (same as any background event)
- Flags: none

### Q5 — Training Load bar tap: navigation destination
- Asked: Should tapping the Focus Tank / Training Load bar in the dashboard navigate somewhere (e.g. a full analytics screen), or keep the current FocusTankSheet bottom sheet?
- Captured: Keep the current FocusTankSheet bottom sheet. It gives the right depth (session list + per-rep point breakdown) without fragmenting the user into a separate screen. A dedicated analytics screen only makes sense once there's a multi-day story (trend lines, weekly breakdowns) — we don't have that yet.
- Bug note: "blank Focus Tank" investigated — was correct behavior (daily reset). Sessions seeded on a previous day appear blank the next day; seeding today shows 2 rows correctly.
- Flags: none

### Q6 — Stats + Profile merge / nav structure — DONE
- Asked: Should Stats and Profile/Settings be merged or kept separate?
- Captured:
  - 4-tab bottom nav: HOME · REPS · RESET · YOU
  - YOU screen = unified stats + profile (streak, stamina level, rep history summary)
  - Gear icon ⚙ top-right of YOU screen → pushes to Settings screen
  - Settings does NOT get its own tab (matches Instagram, Spotify, Strava pattern)
- Flags: none

### Q7 — Challenges redesign — DONE
- Asked: Should challenges be reworked to accommodate more advanced users without bloating the count?
- Captured:
  - Keep 3 challenge slots, structured as beginner / consistency / mastery tiers
  - Each challenge should teach a core Tempo mechanic, not just fill a checklist
  - Specific challenges TBD (may iterate later), but structure is decided
  - Suggested replacements (see below) — user open to better ideas
- **DECIDED challenges:**
  - **Beginner**: 3-day starter — keep as-is (one rep/day for 3 days)
  - **Consistency**: Return Trio — keep (return after an urge 3 times in a week; teaches core return loop)
  - **Mastery**: "Deep Cut" — complete one rep of 45+ min without escape (replaces Phone Free)
- Rationale for dropping Phone Free: gates on `deskCleared` ritual data most users never set; not self-contained
- Flags: Exact copy for Deep Cut TBD

### Q8 — Add-time focus tank math — DONE (bug fixed)
- Asked: Does adding/subtracting time mid-rep mess up Focus Tank calculations?
- Captured:
  - Focus Tank load is always correct — `calculateSessionLoad` uses `durationSeconds` (actual elapsed), never `targetDurationMinutes`
  - The bug: `targetMinutes` local state in TimerView was never passed back through `onFinish` / `onLeaveEarly`, so saved session always had the *original* planned target
  - Impact: if user subtracted time (e.g. 15→13 min) and finished past the adjusted target, `didReachTarget` would incorrectly say they missed it
  - Fix: added `targetDurationMinutes` param to `onFinish` and `onLeaveEarly` signatures; AppRoot now writes the live target into the saved session
- Files changed: `TimerScreen.tsx` (signature + call sites), `AppRoot.tsx` (handlers)
- Flags: none

### Q11 — AnalyticsScreen bar tap → filtered reps by day — DONE
- Asked: When a user taps a training load bar in the stats area, what happens?
- Captured:
  - Tap a bar → switch to REPS tab with that day's filter pre-applied
  - No modal/sheet — full tab switch so nav stays predictable
  - LogScreen already has `dayView` offset state; needs to accept an initial offset as a prop
  - Bars are currently plain `View`s — need to become `MotionPressable` with an `onPress` that navigates + passes the day offset
  - Implementation: pass a `initialDayView` prop to `LogView`, wire bar tap to call a nav callback with the date offset
- Flags: none

### Q10 — Timer screen ring — DONE
- Asked: Should the timer screen show a progress ring instead of the breathing orb?
- Captured:
  - **Main timer state**: replace the breathing orb (300px ambient circle) with a progress ring that fills clockwise as elapsed approaches target. The ring itself handles the ambient animation (slow opacity/stroke breathing) — one element does both jobs, less visual noise.
  - **Urge surf state**: keep the existing pulsing clay circle with the 30s countdown — no changes there.
  - When there is no target (open-ended rep): ring behavior TBD — likely show an indeterminate slow pulse on the ring itself.
- Flags: Ring color, stroke width, and over-target behavior TBD at implementation time

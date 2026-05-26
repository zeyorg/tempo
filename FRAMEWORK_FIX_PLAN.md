# Tempo — Framework Fix Plan

A targeted plan to address every issue from the 5-step framework evaluation. Each fix lists **what**, **where** (file paths), and **how** (concrete change).

---

## 1. Core Function — Tighten CTA Hierarchy

**Issue:** "Start Rep" competes visually with "Plan Rep", "Reset", "Close Day" on the dashboard. The primary action is diluted.

### Fix 1.1 — Make "Start Rep" the dominant CTA
- **File:** `mobile/src/screens/DashboardScreen.tsx`
- **Change:** Promote "Start Rep" to a large primary button (full-width, orange, ~64px tall, larger font). Demote "Plan Rep" to a small text link directly underneath ("or customize this rep →").
- **Move** "Reset" and "Close Day" out of the primary action row. Place them in a secondary row below the snapshot, styled as outline/ghost buttons.

### Fix 1.2 — Hide dev controls in production
- **File:** `mobile/src/screens/DashboardScreen.tsx`
- **Change:** "Seed" and "Clear" should only render when `__DEV__` is true (they likely already are — verify and tighten).

---

## 2. Core Loop — Add the Reward Moment

**Issue:** The rep-completion experience is silent and flat. No animation, no sound, no satisfying payoff.

### Fix 2.1 — Build a `RepCompleteCelebration` component
- **New file:** `mobile/src/shared/components/RepCompleteCelebration.tsx`
- **Behavior:** Full-screen overlay shown for ~2 seconds after `SAVE REP` is tapped on the Rate screen. Contents:
  - Big check icon that scales in with a spring animation (Reanimated)
  - Outcome text: "Rep complete" / "You returned" / "Logged"
  - Three stat lines fading in sequentially: duration, urges handled, today's count
  - Tap-to-dismiss, auto-dismiss on timer
- **Library:** Use existing `react-native-reanimated` already in the project.

### Fix 2.2 — Wire haptics on every meaningful tap
- **Files:** `TimerScreen.tsx`, `RateSessionScreen.tsx`, `EmergencyUrgeScreen.tsx`
- **Change:** Call `Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)` on:
  - Rep save
  - Successful return after urge
  - 30-second urge timer completion
- Use `Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)` on Start Rep.
- Wrap calls in try/catch — haptics fail silently on web.

### Fix 2.3 — Add a sound on rep completion
- **New asset:** `mobile/assets/sounds/rep-complete.mp3` (short chime, ~400ms)
- **New file:** `mobile/src/shared/lib/sounds.ts` — small wrapper around `expo-av` Audio
- **Wire:** Play on save in `RateSessionScreen.tsx`.
- **Add:** Settings toggle for sound on/off (store in `UserState.preferences.soundEnabled`).

### Fix 2.4 — Reward the urge surf itself
- **File:** `mobile/src/screens/TimerScreen.tsx`
- **Change:** When the 30-second urge countdown completes and the user taps "Return To Focus", show a brief inline animation (e.g., the "I Want To Escape" button morphing back to a green pulse) plus a haptic tick. This rewards the *moment of return* — currently the hardest psychological action gets the weakest feedback.

---

## 3. Accessory Features — Connect or Cut

**Issue:** Skill Path and Training Insight read as passive reports. Shutdown ritual goes nowhere.

### Fix 3.1 — Make Skill Path actionable
- **File:** `mobile/src/screens/AnalyticsScreen.tsx` and `mobile/src/shared/lib/achievements.ts`
- **Change:** Each skill stage should display **one specific next action** the user can take to advance it. Example: stage "Friction" → "Predict your escape route on your next rep to advance."
- **Add:** Tapping a stage opens a modal explaining what counts and showing progress as fraction (e.g., "2/3 reps with predicted route").

### Fix 3.2 — Surface Training Insight on the Dashboard
- **File:** `mobile/src/screens/DashboardScreen.tsx`
- **Change:** Pull the single most actionable insight ("Strongest skill", "Main route") into a small card on the Dashboard, with a "View full pattern →" link to Analytics. Keep the full insight panel in Analytics for depth.

### Fix 3.3 — Close the Shutdown → Tomorrow loop
- **Files:** `mobile/src/screens/ShutdownScreen.tsx`, `mobile/src/screens/DashboardScreen.tsx`, `mobile/src/shared/types.ts`
- **Change:**
  - On Shutdown save, persist tomorrow's task to `UserState.tomorrowsTask` (new field).
  - On Dashboard, if `tomorrowsTask` exists AND today's date > shutdown date, render a "Yesterday you committed to: {task}" card at the top with a one-tap "Start this rep" button that pre-fills the Plan screen goal.
  - Clear `tomorrowsTask` after the user starts a rep with it (or after 24h grace).

---

## 4. Surface Area — Reduce from 10 to 7 Screens

**Issue:** 10 screens, dense dashboard. Framework cap is 5–7.

### Fix 4.1 — Merge Plan into Timer (saves 1 screen)
- **Delete:** `mobile/src/screens/PlanSessionScreen.tsx` (or repurpose as a modal)
- **Change:** Tapping "Start Rep" on the Dashboard goes directly to the Timer with sensible defaults (last-used type/mode/duration, current trained range). The Timer screen gains a small "Customize ▾" disclosure row at the top that expands inline to reveal the type/mode/duration/escape-route pickers — without navigating away.
- **Result:** "Start Rep" becomes a one-tap action. Power users still get full control inline.

### Fix 4.2 — Merge Emergency Urge into a Dashboard FAB (saves 1 screen)
- **Delete:** `mobile/src/screens/EmergencyUrgeScreen.tsx` as a separate screen
- **Change:** Add a small floating "⚡ Urge" button (bottom-right, above the tab bar) on every shell screen. Tapping it opens a compact bottom-sheet with the route picker + 30s countdown — no full-screen navigation.

### Fix 4.3 — Merge Recovery into the Reset tab using disclosure (saves 1 screen)
- **Already a tab** — keep it. But cut its internal density: collapse the "Recent Resets" list behind a "View history" link, and reduce duration options from 5 to 3 (5m, 15m, 30m).

### Fix 4.4 — Decompress the Dashboard
- **File:** `mobile/src/screens/DashboardScreen.tsx`
- **Change order, top to bottom:**
  1. Hero: "Start Rep" CTA + recommended duration as a single line ("Start a 15m focus rep")
  2. One-line training signal (the coach message)
  3. Today snapshot: 3 stats max (Reps today, Urges handled, Streak)
  4. Yesterday's commitment card (if present, see Fix 3.3)
  5. Secondary actions row: Plan / Reset / Close Day (small buttons)
- **Remove from Dashboard:** Daily Capacity bar (move to Analytics), Trained Range/Next Target tiles (move to Analytics), Skill Path teasers.

### Final screen count: 7
1. Onboarding (one-time)
2. Dashboard
3. Timer (with inline plan)
4. Rate
5. Log (Reps tab)
6. Reset (Recovery tab)
7. Analytics (Profile tab)
+ Shutdown as a modal, Emergency Urge as a bottom-sheet.

---

## 5. Retention Hook — Build the Pull-Back Mechanisms

**Issue:** Streak buried, no notifications, no challenge, shutdown→tomorrow not closed.

### Fix 5.1 — Surface streak on Dashboard with visual progress
- **File:** `mobile/src/screens/DashboardScreen.tsx`
- **Change:** Add a streak pill at the top: "🔥 3-day streak — log a rep to extend." If no rep logged today, the flame is dim; once a rep saves, it pulses bright (use Reanimated spring).
- **Add:** Show "best streak" inline when current matches or beats it.

### Fix 5.2 — Add push notifications
- **New file:** `mobile/src/shared/lib/notifications.ts`
- **Library:** `expo-notifications` (add to `package.json`)
- **Schedule:**
  - Morning nudge (9am): "Start your first rep — your trained range is {range}."
  - Afternoon check (3pm): only if 0 reps logged today.
  - Pre-bed nudge (9pm): "Close today before sleep — what's tomorrow's first task?"
- **Permission:** Request after the user completes their 3rd rep (don't ask cold).
- **Settings:** Add a notifications panel to Analytics (or settings modal).

### Fix 5.3 — Add a 3-day challenge mechanic
- **New file:** `mobile/src/shared/lib/challenges.ts`
- **New type:** `Challenge { id, name, target, progress, startDate, endDate }`
- **Examples:**
  - "3-day starter": Log one rep per day for 3 days.
  - "Return Trio": Return after an urge 3 times this week.
  - "Phone Free": Complete 5 reps with phone face-down ritual on.
- **UI:** New card on Dashboard showing the active challenge with a progress bar. Tap to see all available challenges.
- **Reward:** Completing a challenge unlocks a badge AND triggers a celebration overlay (reuse Fix 2.1 component).

### Fix 5.4 — Make the "1 more to unlock" hook explicit
- **File:** `mobile/src/screens/DashboardScreen.tsx`
- **Change:** When the user is within 2 reps of unlocking full analytics (currently buried in the snapshot as "1 more to full"), promote it to a banner: "1 rep away from your full pattern map. Start now →" with a direct CTA.
- **Same pattern** for skill stages and badges that are 1 step away — show "almost there" prompts.

### Fix 5.5 — Weekly recap notification
- **File:** `mobile/src/shared/lib/notifications.ts`
- **Schedule:** Sunday evening: "This week: {n} reps, {urges} urges handled. Your strongest skill: {skill}." Tapping opens Analytics.

---

## Implementation Order (suggested)

**Phase 1 — Reward Loop (highest leverage, lowest risk):** 2.1, 2.2, 2.3, 2.4, 5.1
**Phase 2 — Surface Reduction:** 4.4, 4.1, 4.2, 4.3, 1.1, 1.2
**Phase 3 — Connect Accessories:** 3.3, 3.2, 3.1
**Phase 4 — Retention:** 5.4, 5.3, 5.2, 5.5

---

## Verification Checklist

After each phase, run from `mobile/`:
```
npm run lint
npm test
npx expo start --web
```

Manually verify:
- [ ] Save a rep → see celebration + feel haptic + hear sound
- [ ] Dashboard shows ≤5 sections, Start Rep is the obvious primary action
- [ ] Tomorrow's task surfaces on next-day Dashboard
- [ ] Streak pill animates on rep save
- [ ] Skill stage modal explains the next action
- [ ] Notifications fire at scheduled times (test with shortened intervals in dev)
- [ ] Challenge progress increments correctly on relevant rep types
- [ ] Total screen count in `mobile/src/screens/` is 7 (modals don't count)

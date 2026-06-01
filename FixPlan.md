# Tempo Product Repair Plan

## 0. Revised Thesis

Tempo is not a blocker. Tempo is not a Pomodoro timer. Tempo is not a general productivity planner.

Tempo is a **focus relapse training app**.

The product's strongest behavior loop is:

1. Start a small, honest work rep.
2. Predict the escape route.
3. Notice the urge when it appears.
4. Delay action for 30 seconds.
5. Return to the task.
6. Learn the pattern over time.

That is the wedge. Everything else should serve that loop or be demoted.

The current app already has pieces of this: escape routes, urge surf, return tracking, focus fuse, recovery, streaks, challenges, analytics. The problem is that the app has **too many systems around the loop** and **not enough support inside the hardest moment**.

The fix is not "add full blocking." The fix is:

**Add lightweight friction aids that support internal urge training without turning Tempo into a blocker.**

## 1. Core Concept

### What Works

The "rep" metaphor works when it means:

- A short, deliberate focus attempt.
- Something you can repeat.
- Something that can fail without becoming identity-level failure.
- Something that gets stronger through training.

The "urge" concept is the real product insight. Most focus apps pretend distraction is an external enemy. Tempo treats distraction as a trainable internal event. That is much more interesting.

The "escape route" concept also works. Naming "Phone," "YouTube," "Task switching," "Anxiety," or "Fatigue" before the session creates a useful prediction.

The "return" is the most important success state. A user who gets distracted, notices it, delays, and returns has done something more valuable than a user who merely sat through a clean timer.

### What Does Not Work Yet

Tempo currently feels like several products stacked together:

- Pomodoro timer.
- Habit tracker.
- Fitness game.
- Recovery app.
- Analytics dashboard.
- End-of-day planner.
- Urge journal.

The metaphor gets crowded:

- Rep
- Urge
- Escape route
- Focus Tank
- Stamina
- Level
- Skill path
- Challenge
- Reset
- Shutdown
- Focus fuse
- Return rate

Some of these are good, but all together they create vocabulary overload.

### Fix

Make this the central promise:

> Train the moment you want to quit.

Everything else becomes secondary.

### Features To Add Or Change

#### 1. Make "Return" a first-class outcome

Current issue:
The `RateSessionScreen` lets users choose "Completed" or "Incomplete," but the app's best concept is "Returned." That is hidden in inference logic.

Fix:
Add three visible outcomes:

- Clean rep
- Returned after urge
- Broke / escaped

How to implement:
In `mobile/src/screens/RateSessionScreen.tsx`, replace the binary outcome picker with a three-option outcome selector.

Recommended labels:

- `Clean`
- `Returned`
- `Escaped`

Map them internally to:

- `completed`
- `returned`
- `failed`

This makes the product's core belief visible.

#### 2. Put "the comeback is the rep" everywhere

Use this as the core product line:

> The comeback is the rep.

Where it should appear:

- Empty Analytics state.
- Urge surf completion.
- Rate session screen after an urge.
- First onboarding screen.
- Rep completion celebration for returned sessions.

Current app already uses this idea in Analytics, but it should become the governing line.

#### 3. Reduce secondary game systems

Keep:

- Reps
- Urges
- Escape routes
- Returns
- Streak
- Focus fuse

Demote or hide:

- XP
- Skill path
- Challenge badges
- Stamina ladder language
- Abstract level progression

Do not remove all progression. Just make it less noisy.

Suggested hierarchy:

Primary:

- Today's rep
- Latest urge / return
- Focus fuse
- Main escape route

Secondary:

- Streak
- Trained range
- Weekly review

Tertiary:

- Badges
- Challenges
- Skill stages

## 2. Lightweight Friction Layer

### The Correct Critique

Tempo should not become a blocking app.

But Tempo currently relies on the user doing the right thing at the exact moment they are most likely to fail. That is not a strong behavior design.

The app says:

- Put your phone away.
- Close distracting apps.
- Remove escape routes.

But it does not help much beyond saying that.

Tempo needs **friction support**, not full blocking.

### Product Principle

Friction should be:

- Lightweight.
- Pre-rep.
- Route-specific.
- Optional but strongly encouraged.
- Philosophically aligned with training.
- Designed to make the escape slightly harder, not impossible.

The goal is not to cage the user. The goal is to make the pause long enough for awareness to catch up.

### Feature: Route-Based Friction Checklist

When the user picks a predicted escape route, Tempo should generate a specific prep checklist.

#### Phone

Checklist:

- Put phone across the room.
- Turn on Do Not Disturb.
- Put phone face down.
- Decide when you can check it after the rep.

Optional proof:

- "I moved it."
- "DND is on."
- "I know my next phone check time."

#### YouTube / Reddit / X

Checklist:

- Close feed tabs.
- Open only the work surface.
- Put distracting sites in a temporary browser folder or blocker if available.
- Write the exact first action.

Optional helper:

- Button: "Open work-only checklist."
- Button: "Copy blocker list."

#### Email / Messages

Checklist:

- Close inbox.
- Silence notifications.
- Write the next allowed check time.
- If something urgent appears, write it in the parking lot instead of switching.

#### Task Switching

Checklist:

- Write the exact first action.
- Open a parking lot note.
- Decide what "done enough" means for this rep.
- Hide unrelated windows.

#### Anxiety

Checklist:

- Shrink the rep goal.
- Define the smallest acceptable output.
- Use a 5- or 10-minute target.
- Start with the first physical action.

#### Fatigue

Checklist:

- Lower duration.
- Choose Light mode or Reset.
- Remove pressure to push.
- Decide whether this is training or recovery.

#### Zoning Out

Checklist:

- Make the task visible.
- Put the first action in one sentence.
- Use a shorter rep.
- Keep the screen or material in front of you.

### How To Implement

Create route-specific friction config.

Suggested file:
`mobile/src/shared/constants/friction.ts`

Shape:

```ts
export type FrictionAction = {
  id: string;
  label: string;
  description?: string;
  route: EscapeRoute;
  kind: 'check' | 'write' | 'choose';
};
```

Then define actions per route.

Add to session state:

```ts
frictionActions?: {
  id: string;
  completed: boolean;
  value?: string;
}[];
```

Update:

- `mobile/src/shared/types.ts`
- `mobile/src/screens/PlanSessionScreen.tsx`
- `mobile/src/screens/RitualScreen.tsx`
- `mobile/src/screens/TimerScreen.tsx`
- `mobile/src/screens/RateSessionScreen.tsx`
- `mobile/src/shared/lib/analytics.ts`
- `mobile/src/shared/lib/urgeInsights.ts`

Best UX placement:
Do not put all friction setup inside "More options." Once a predicted route exists, show a compact "Protect this rep" checklist before timer start.

## 3. Market Positioning

### Current Positioning Problem

If Tempo says "focus timer," it competes with Pomodoro apps.

If Tempo says "distraction blocker," it competes with Opal/Freedom and loses.

If Tempo says "productivity planner," it competes with Motion/Reclaim and loses.

If Tempo says "accountability," it competes with Focusmate and loses.

Tempo's market position should be:

> Tempo helps you train the moment you want to escape.

That is different.

### Competitive Map

#### Forest

Forest is simple, visual, and instantly understandable. Start timer, grow tree, do not leave.

Tempo beats Forest on:

- Reflection.
- Urge pattern detection.
- Recovery after distraction.
- More adult training language.

Forest beats Tempo on:

- Simplicity.
- Emotional reward.
- Visual metaphor.
- Mainstream appeal.

Fix:
Tempo needs an equally clear core loop. "Grow a tree" is obvious. "Train internal urge response through rep-based focus analytics" is not.

Tempo's simple loop should be:

> Start rep -> catch urge -> return -> see pattern.

#### Focusmate

Focusmate wins through real human accountability.

Tempo wins on:

- Private training.
- No scheduling friction.
- No video anxiety.
- Better solo reflection.

Focusmate wins on:

- Social pressure.
- Commitment.
- Calendar appointments.
- Higher likelihood of showing up.

Fix:
Tempo does not need full social coworking, but it could add lightweight accountability later:

- Shareable weekly proof card.
- Private accountability partner.
- "Send my rep plan to someone."
- "I returned after 2 urges today" share card.

#### BeReal-Style Accountability

BeReal wins because it creates a daily social ritual.

Tempo currently has no reciprocal social loop.

Fix:
Do not copy BeReal directly. But consider:

- Daily "show your first rep" check-in.
- Small closed circles.
- Proof-of-return cards.
- "Everyone logs one honest rep before noon."

Only add this after the solo loop is sharp.

#### Pomodoro Timers

Pomodoro apps win because they are fast.

Tempo wins because it gives meaning to discomfort.

Tempo loses because its start flow is heavier.

Fix:
Create two start modes:

- `Quick Rep`: one tap, uses last goal/template.
- `Planned Rep`: full setup.

Quick Rep should still include predicted escape route if known.

#### Opal / Freedom

They block. Tempo trains.

Tempo should not copy them.

But Tempo should support the environment with:

- Route checklist.
- OS Focus instructions.
- Optional blocker handoff.
- Browser/site reminder list.
- "Make escape 10 seconds harder" philosophy.

The goal is not full enforcement. The goal is enough friction to let the user notice.

#### Reclaim / Motion

They schedule work. Tempo trains staying with work.

Tempo loses if users ask:
"What should I work on?"

Fix:
Add light planning, not full scheduling:

- Session templates.
- Tomorrow's first rep.
- Repeat last successful setup.
- Calendar import later, not now.

## 4. Retention Risk

### Day 1 Risk

The first session is too concept-heavy.

A new user sees:

- Rep
- Focus Tank
- Stamina
- Escape route
- Ritual
- Reset
- Close Day
- Plan session
- Emergency urge

That is too much.

### Day 1 Fix

Build a first-run program.

#### Feature: First 3 Reps Program

Rep 1:

- "Start one 10-minute baseline rep."
- No analytics.
- No Focus Tank explanation.
- No challenge system.
- Only one goal: finish or notice one urge.

Rep 2:

- Introduce escape route prediction.
- Ask: "What will probably pull you out?"

Rep 3:

- Introduce urge surf.
- Teach: "If the urge appears, tap I want to escape."

After 3 reps:

- Unlock Stats.
- Show first pattern.

This turns onboarding into learning by doing.

### Day 7 Risk

By Day 7, the user needs evidence that Tempo knows them.

If the app still says generic things like "repeat the setup," users churn.

### Day 7 Fix

#### Feature: Weekly Pattern Review

Every 5-7 reps, show:

- Your most common escape route.
- Your average first urge minute.
- Your best return.
- One recommended friction action.
- One recommended rep duration.

Example:

> Your phone urge usually appears around minute 6. This week, protect minute 5 by moving your phone before the rep starts. Keep reps at 15 minutes until return rate is above 70%.

This is the moment Tempo becomes valuable.

### Day 30 Risk

At Day 30, the user has either built the habit or abandoned it. The app needs long-term progression that is not just numbers.

### Day 30 Fix

#### Feature: Training Phases

Replace or simplify skill stages into clearer phases:

1. Notice
2. Delay
3. Return
4. Protect
5. Extend

Each phase should have one behavior, one metric, and one next action.

Example:

Current phase: Return
Metric: 3 returns after urge
Next action: "After the next urge, return for at least 3 more minutes."

This is much clearer than generic achievements.

## 5. Missing Features, Reframed

### Actually Fatal

#### 1. No Lightweight Friction Aid

Not full blocking. But the app needs route-specific friction support.

Fix:
Add friction checklist and track which friction actions correlate with better returns.

#### 2. Return Is Not Visible Enough

The app says return matters, but the save flow still centers "completed/incomplete."

Fix:
Make `Returned` a visible outcome and celebration type.

#### 3. No First-Week Learning Arc

The app exposes too much too soon.

Fix:
Create a 3-rep onboarding progression and delay advanced analytics.

#### 4. No Strong Weekly Insight

Analytics exist, but they do not yet feel like a coach changing the user's next behavior.

Fix:
Add weekly review with one clear prescription.

### Painful

#### Session Templates

Users should not type or configure every time.

Add:

- Morning study rep.
- Writing rep.
- Coding rep.
- Admin rep.
- Recovery reset.
- Custom templates.

#### Better Scheduled Reps

Current scheduled reps are clunky.

Add:

- Native time picker.
- "Same time tomorrow."
- "Weekdays before noon."
- "After lunch."
- "Evening shutdown."

#### Parking Lot

Task switching is a major escape route. The timer needs a place to dump thoughts.

Add during timer:

- "Park thought"
- Quick text entry
- Saved to rep reflection

#### Better Emergency Urge Flow

Emergency urge is good but too isolated.

Add:

- "What were you about to open?"
- "What will you do instead for 30 seconds?"
- "Return to current task?" if a rep is active.

#### Better Recovery Logic

Recovery should not feel like a separate app.

Fix:
Recovery should be recommended as a training support:

> You are not quitting. You are lowering system pressure so the next rep can happen.

### Minor

- More polished edit session flow.
- More export formats.
- Widgets.
- More themes.
- More sound options.
- Richer charts.

## 6. UX Fixes By Screen

### Onboarding

Current issue:
Onboarding explains the metaphor, but it asks users to choose abstract training goals and escape route before they have context.

Fix:
Make onboarding action-based.

New onboarding flow:

1. "Tempo trains the moment you want to escape."
2. Pick likely escape route.
3. Start first 10-minute baseline rep.

Remove or delay:

- Broad focus area selection.
- Multiple value props.
- Heavy explanation.

### Dashboard

Current issue:
The dashboard tries to show everything.

Fix:
Make the dashboard answer one question:

> What is my next rep?

Suggested hierarchy:

Top:

- Tempo
- Today's one-line coaching signal

Center:

- Start Rep button
- Duration
- Predicted escape route

Below:

- Today: reps, returns, urges

Hidden/later:

- Focus Tank
- Challenge
- Stamina ring explanation
- Level sheet

Better primary CTA:

- `Start 15m Rep`
- Subcopy: `Likely escape: Phone`

Secondary:

- `Plan`
- `Reset`
- Emergency urge icon

### Plan Session

Current issue:
Too much configuration before work.

Fix:
Split into simple and advanced.

Default plan screen:

- Goal
- Duration
- Escape route

Advanced:

- Type
- Intensity
- Depth
- Manual log

Add:

- Suggested friction checklist after route selection.

### Ritual Screen

Current issue:
Mandatory ritual can become performative.

Fix:
Rename it to `Protect this rep`.

Instead of four generic checks, show route-specific checks.

Example for Phone:

- Phone moved away
- DND on
- Next phone check decided

Button:
`Start protected rep`

Allow:
`Start anyway`

But record whether the rep was protected.

### Timer Screen

What works:
The "I want to escape" button is excellent. Keep it.

Issues:
Pause and urge are different concepts, but users may not know which to pick.
`+1 min` and `-1 min` can encourage renegotiation.

Fix:
Make the bottom controls:

Primary:

- `I want to escape`

Secondary:

- `Pause`

Optional:

- `Park thought`

When target is reached:

- Show `Finish Rep`
- Show `Continue` as secondary

Avoid making mid-rep duration editing too prominent.

### Urge Surf

Current issue:
Strong foundation.

Fix:
After the 30 seconds, give two choices:

- `Return to task`
- `I escaped`

If they tap Return:
Ask:

- "What exact thing are you returning to?"

Then resume timer.

This reinforces the behavioral bridge.

### Rate Session

Current issue:
Too much reflection, and the most important outcome is hidden.

Fix:
First question:

> What happened?

Options:

- Clean rep
- Returned after urge
- Escaped / broke

Then:

If clean:

- Save quickly.

If returned:

- Ask what helped.
- Ask which route appeared.
- Save as major win.

If escaped:

- Ask route.
- Ask next friction action.

Tags and notes should remain optional.

### Recovery

Current issue:
Recovery feels adjacent.

Fix:
Tie it to next rep.

After recovery, ask:

> What is the next smallest rep?

Options:

- Start 5m
- Start 10m
- Save reset only

### Shutdown

Current issue:
Good feature, hidden.

Fix:
Connect it to tomorrow's first rep more strongly.

Rename:
`Set tomorrow's first rep`

Fields:

- Tomorrow's first task
- Likely escape route
- First friction action

Next morning dashboard:
`Start yesterday's planned rep`

### Analytics

Current issue:
Too much dashboarding.

Fix:
Make top analytics about the training loop:

1. Return rate
2. Focus fuse
3. Top escape route
4. Best friction action
5. Weekly prescription

Hide:

- Full breakdown
- Heatmap
- Badges
- Skill path

Those can stay below disclosure.

### Log

Current issue:
Rep log is decent, but emergency urges are separated from the user's story.

Fix:
Create filters:

- Reps
- Urges
- Resets
- All

Emergency urges should not be hidden entirely. They are part of the product's core behavior.

### Settings

Current issue:
Settings contains important behavior setup but feels administrative.

Fix:
Add a `Training setup` section:

- Default escape route
- Default friction checklist
- Training days
- Reminder time
- Preferred rep length

Make scheduled reps easier.

## 7. Product Voice And Branding

### Keep

- Rep
- Urge
- Escape route
- Return
- Reset

### Be Careful With

- Focus Tank
- Stamina
- Level
- Skill path
- Challenge

These are not bad, but they should not compete with the main thesis.

### Recommended Vocabulary System

Core:

- Rep: a focus attempt.
- Urge: the impulse to escape.
- Escape route: where the urge wants to take you.
- Return: coming back after the urge.
- Reset: recovery before another rep.

Metrics:

- Focus fuse: time before first urge.
- Return rate: how often you came back.
- Protected reps: reps where you used friction setup.

Avoid overusing:

- XP
- Stamina
- Level
- Tank

### Better Copy Examples

Instead of:
"Focus Tank grows with your trained range."

Use:
"Your daily range expands when clean reps become reliable."

Instead of:
"Start Reset."

Use:
"Reset before the next rep."

Instead of:
"Pattern saved."

Use:
"Now we know what pulled you."

Instead of:
"Completed / Incomplete."

Use:
"Clean / Returned / Escaped."

## 8. Feature Roadmap

### Phase 1: Clarify The Core Loop

Goal:
Make Tempo unmistakably about urge training.

Build:

- Three-outcome save flow: Clean / Returned / Escaped.
- Return-first celebration.
- Simplified dashboard.
- First 3 reps onboarding program.
- Rename core analytics around return/fuse/escape.

Do not build:

- Full blocker.
- Social.
- Calendar integration.
- More badges.

### Phase 2: Add Lightweight Friction

Goal:
Support the internal training loop without becoming Opal/Freedom.

Build:

- Route-specific friction checklists.
- Protected rep tracking.
- Friction effectiveness analytics.
- Parking lot during timer.
- Better predicted route defaults.

Important metric:
Do protected reps improve return rate?

If yes, Tempo has a real behavior-change engine.

### Phase 3: Weekly Coaching

Goal:
Turn data into action.

Build:

- Weekly review.
- One recommended duration.
- One route to focus on.
- One friction action.
- One skill phase.

Example weekly prescription:

> This week, your main escape route was YouTube. It appeared around minute 8. Keep reps at 15 minutes and close video tabs before starting. Your target is 2 returned reps.

### Phase 4: Commitment Layer

Goal:
Increase retention without copying blockers.

Possible features:

- Shareable proof cards.
- Private accountability partner.
- Daily first-rep check-in.
- Optional blocker handoff.
- Calendar import for planned reps.

Only build this after the solo loop is excellent.

## 9. Monetization

### As-Is

Not enough to charge subscription.

The app is thoughtful, but it currently lacks:

- Strong enforcement.
- Strong accountability.
- Strong planning integration.
- Strong weekly coaching.
- Strong proof that it changes behavior.

### What Could Be Free

- Basic reps.
- Urge surf.
- Local log.
- Basic stats.
- Basic reminders.

### What Could Be Paid

Only after Phase 2/3:

- Advanced pattern insights.
- Weekly coaching.
- Protected rep analytics.
- Custom friction plans.
- Accountability sharing.
- Cloud backup/sync.
- Advanced templates.
- Export/reporting.

### Best Monetization Position

Not:
> Pay to block distractions.

Instead:
> Pay to understand and train your distraction patterns.

Possible paid promise:

> Tempo shows exactly when, why, and where your focus breaks, then trains the comeback.

That is much more differentiated.

## 10. Final Verdict

Tempo's best product is not "a calmer Pomodoro."

Tempo's best product is:

> A training system for the moment attention tries to escape.

The current app has the ingredients, but it needs editing.

The biggest fixes are:

1. Make "return after urge" the visible core outcome.
2. Add lightweight route-specific friction, not full blocking.
3. Simplify the first-week experience around one behavior loop.
4. Turn analytics into weekly prescriptions.
5. Demote game systems until the behavior loop is obvious.

If Tempo does those things, it has a real wedge.

Not because it blocks better than Opal.

Because it trains something Opal does not: the user's ability to notice the escape impulse, delay it, and come back.

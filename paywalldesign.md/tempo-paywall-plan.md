# Tempo Paywall Redesign Plan

Research date: 2026-06-14

## Objective

Redesign the Tempo onboarding paywall so it feels like a premium extension of Tempo's focus-training system rather than a generic subscription screen.

The paywall should:

- Feel specific to Tempo's vocabulary: rep, urge, return, Focus Tank, streak, reset.
- Show enough value to justify the price without becoming wordy.
- Keep Annual and Monthly visible without scrolling.
- Reveal Weekly only through inline "View all plans" disclosure.
- Avoid fake claims, fake social proof, dark patterns, and AI-template aesthetics.
- Preserve App Store clarity: full plan price, billing period, restore, terms, privacy, and honest CTA behavior.

## Current State Summary

The current paywall already has several strong structural decisions:

- It is no longer shown as "Step 5" of onboarding.
- It has a close X in the top-right.
- It uses the Tempo logo and wordmark with a Premium label.
- It shows Annual and Monthly by default.
- It hides Weekly behind inline "View all plans."
- It emphasizes weekly equivalent while still showing full annual/monthly pricing.
- It keeps Restore purchases, Terms, and Privacy in the footer.
- It uses feature bullets instead of a long paragraph.

The remaining weakness is taste. The screen is functional but still reads like a clean generic paywall with Tempo words placed into it. The next pass should make the screen feel designed from Tempo's product model outward.

## Design Diagnosis

### What Works

1. The "Train the return." headline is strong.
   It is short, product-specific, and emotionally aligned with the app.

2. The two-plan default is right.
   Annual and Monthly are enough for the primary decision. Weekly should remain secondary.

3. The bullets are better than dense explanation.
   Users scan paywalls. A three-item value stack is a good fit.

4. The selected Annual row is readable.
   The hierarchy makes the annual plan easy to understand.

5. The close X reduces pressure.
   This supports trust and avoids the feeling of being trapped.

### What Feels Generic

1. The top chips are useful but plain.
   "Your pull" and "Training plan" communicate personalization, but visually they are just two bordered boxes.

2. The feature bullets are correct but not yet ownable.
   They could belong to many focus, habit, or productivity apps.

3. The Premium badge is serviceable, not distinctive.
   It marks status but does not feel designed as a Tempo lockup.

4. The pricing cards are clear but conventional.
   They are acceptable, but the annual row could feel more intentionally premium without becoming loud.

5. The screen has no product artifact.
   There is no tiny chart, meter, timeline, or visual echo of the dashboard. That is why it risks feeling template-like.

## Core Design Direction

### Concept

"Your training profile unlocks."

The paywall should feel like Tempo just generated a small premium training profile from onboarding:

- Your pull: Phone.
- Training cadence: 3x/week.
- Premium adds the tracking layer: return rate, urge patterns, scheduled reps.

The user should feel:

"This is not just a subscription. This is the part of Tempo that remembers my pattern and helps me train it."

### Tone

Calm, precise, grounded, coach-like.

Do:

- Use short labels.
- Use product nouns.
- Use honest pricing.
- Make the screen feel warm and native.

Avoid:

- Hype.
- Fake urgency.
- "Unlock your potential."
- "Join millions."
- Confetti premium energy.
- Overly therapeutic language.

## Proposed Layout

### Full Screen Anatomy

1. Top bar
   - Left: Tempo logo + Tempo wordmark + Premium label.
   - Right: faint close X.

2. Hero
   - Headline: "Train the return."
   - No body paragraph by default.

3. Training profile strip
   - A compact horizontal strip or two connected cells.
   - Cell 1: "Pull" / "Phone"
   - Cell 2: "Plan" / "3x a week"
   - Optional tiny icons: Target for pull, RotateCcw or Calendar for plan.

4. Premium capability stack
   - Three rows, icon left, text right.
   - Each row should feel like a dashboard capability, not a marketing bullet.

5. Plan selector
   - Annual selected by default.
   - Monthly visible.
   - Inline View all plans under Monthly.
   - Weekly appears in the same stack after disclosure.

6. Bottom CTA
   - Continue for now.
   - Later, when purchase flow is real: "Continue with Annual" or "Start annual plan."

7. Fine print and footer
   - Terms sentence reflects selected plan.
   - Restore purchases, Terms, Privacy.

## Detailed Component Plan

### 1. Tempo Premium Lockup

Current:
- Logo, Tempo wordmark, Premium pill.

Improve:
- Treat this as a single lockup with tighter alignment.
- Keep the Tempo wordmark from the dashboard.
- Make Premium a small capsule that feels like a label, not a sale sticker.

Recommended styling:

- Logo: 42-46px.
- Tempo text: display font, 24px.
- Premium chip: uppercase, 10-11px, letter spaced, ember text, soft ember background.
- Keep chip baseline aligned with Tempo text.

Do not:
- Use gradient text.
- Make Premium huge.
- Use a crown/sparkle unless the rest of Tempo adopts that icon language.

### 2. Hero Headline

Current:
- "Train the return."

Keep it.

Alternative tests:

- A: "Train the return."
- B: "See what pulls you back."
- C: "Make every comeback visible."

Recommendation:
- Keep A. It is the most Tempo-specific and least generic.

Typography:
- Use display bold.
- Slightly reduce if needed on smaller screens so plan cards remain visible.
- No supporting paragraph unless testing shows comprehension issues.

### 3. Training Profile Strip

Current:
- Two separate chips: "Your pull / Phone" and "Training plan / 3x a week."

Issue:
- Useful but generic.

Proposed:
- Convert to one low, connected "training profile" module.
- It can be a single rounded rectangle divided into two cells.

Content:

- Cell 1:
  - Label: "Pull"
  - Value: selected escape route, e.g. "Phone"

- Cell 2:
  - Label: "Cadence"
  - Value: "3x/week" or "Daily"

Why:
- It feels like Tempo generated a profile.
- It reduces visual clutter versus two independent cards.
- It makes the paywall feel earned by onboarding.

Visual:
- Border: rule.
- Background: paper-lift.
- Divider: thin rule.
- Icons: small, muted semantic icons.
- Values use sage/clay only semantically.

### 4. Premium Capability Stack

Current bullets:

- Return rate analytics: "See whether you come back faster week over week."
- Urge pattern tracking: "Spot the routes that pull you away most often."
- Scheduled reps: "Get reminded when it's time to train."

These are good, but can be sharper.

Recommended copy:

1. Return rate
   - "Track how often you come back after an urge."

2. Urge patterns
   - "See which routes pull you out most."

3. Scheduled reps
   - "Keep training on the days you chose."

Why this is better:
- Shorter.
- More product-specific.
- Less SaaS analytics-ish.
- Easier to scan.

Visual improvement:
- Keep icon-left rows.
- Make the icon container slightly more like dashboard UI.
- Consider adding a small right-side "Premium" dot or lock only if it does not clutter.

Do not:
- Use "Unlock" in every bullet.
- Add more than three bullets.
- Use a card grid.
- Add fake charts to every bullet.

### 5. Product Artifact

This is the biggest taste opportunity.

Problem:
- The paywall currently lacks a small visual artifact that makes it feel like Tempo.

Recommended artifact:
- A tiny "Return loop" preview above or beside the bullets.

Possible forms:

Option A: Mini return curve
- A small horizontal line with three points: Urge, Return, Logged.
- It visually explains "Tempo counts the comeback."
- It can sit above the feature stack as a quiet product preview.

Option B: Focus Tank mini meter
- A compact tank/meter with three segments and a tiny "after reset" cue.
- Strongly Tempo-specific, but may imply Focus Tank is the main premium feature.

Option C: Weekly training rhythm
- A 7-dot week row with selected training days highlighted.
- Connects directly to the user's selected cadence.
- Very compact and calm.

Recommendation:
- Use Option C first.
- It supports the selected training frequency, uses little space, and avoids making fake analytics claims.

Implementation idea:
- Under the headline/profile strip, show a tiny row:
  - Label: "This week's reps"
  - Seven small day dots.
  - Highlight 3, 5, or 7 based on selected cadence.
- Keep it extremely subtle.

Why it adds taste:
- It turns abstract premium into a product moment.
- It makes the screen feel designed for Tempo, not generated from a paywall template.

### 6. Plan Selector

Current:
- Annual selected by default.
- Monthly visible.
- Weekly hidden behind View all plans.
- Weekly equivalent emphasized.
- Full total shown below plan label.

Keep the structure.

Refinements:

Annual row:
- Keep warm selected fill.
- Keep border ember but avoid over-saturation.
- Make "Best value" a quieter badge.
- Consider "Best rhythm" only if it tests well, but "Best value" is clearer.

Monthly row:
- Keep neutral.
- Badge "Flexible" is fine, but can be removed if the row feels noisy.

Weekly row:
- Shown only after disclosure.
- Badge can be "Short test" or "Try it out."
- Keep as a secondary option, not visually equal to annual.

View all plans:
- Under Monthly.
- Inline only.
- Keep height at least 40-44px.
- Use a chevron.
- Once expanded, replace the button with Weekly.

Pricing hierarchy:
- Right side: weekly equivalent, large.
- Left side: plan name + total billing period.
- Keep exact full billing visible.

Compliance note:
- Annual must not only show "$0.77/week." It must also show "$39.99 per year."
- Monthly must show "$7.99 per month."
- Weekly must show "$2.99 per week."

### 7. CTA And Fine Print

Current:
- CTA: Continue.
- Fine print: selected plan terms + cancel anytime once subscriptions are live.

For current mock state:
- Keep "Continue" because purchase flow is not real.

When purchase is wired:
- Annual selected: "Continue with Annual"
- Monthly selected: "Continue with Monthly"
- Weekly selected: "Continue with Weekly"

Fine print:
- Current no-live-subscription wording is fine for development.
- Production should be exact:
  - "$39.99/year. Renews annually until canceled."
  - "$7.99/month. Renews monthly until canceled."
  - "$2.99/week. Renews weekly until canceled."

Avoid:
- "Start free trial" unless a real trial exists.
- "Free" anywhere if billing starts immediately.

### 8. Footer

Keep:
- Restore purchases.
- Terms.
- Privacy.

Refinements:
- Make each tappable eventually.
- Increase hit area without increasing visual weight.
- Keep them quiet but legible.

## Visual Style Plan

### Color

Use the existing Tempo palette:

- `paper` as the base.
- `paper-lift` for profile strip and plan rows.
- `ink` for primary text.
- `ink-mute` and `ink-faint` for secondary text.
- `ember` for selected state and CTA.
- `sage` for return/rhythm success.
- `clay` for urge/pull semantics.

Do not introduce a new premium purple, blue, or gold palette.

Reason:
- Those colors would instantly make the paywall feel like a generic subscription template.
- Tempo already has a distinct warm paper + ember system.

### Typography

Use display font only for:

- Tempo wordmark.
- Main headline.
- Price numerals.

Use system font for:

- Labels.
- Plan names.
- Feature text.
- Fine print.

Avoid:
- Display font in small labels.
- Too many weights.
- Negative letter spacing.

### Shape

Use:

- Rounded-lg to rounded-xl.
- Consistent border widths.
- No nested cards.
- No oversized pill spam.

Avoid:

- Large rounded bubbly cards everywhere.
- Floating glass panels.
- Heavy shadows.

## Copy System

### Preferred Copy

Headline:
- "Train the return."

Profile labels:
- "Pull"
- "Cadence"

Feature labels:
- "Return rate"
- "Urge patterns"
- "Scheduled reps"

Feature details:
- "Track how often you come back after an urge."
- "See which routes pull you out most."
- "Keep training on the days you chose."

Plan labels:
- "Annual plan"
- "Monthly plan"
- "Weekly plan"

Badges:
- "Best value"
- "Flexible"
- "Try it out"

CTA:
- Development: "Continue"
- Production: "Continue with Annual" / "Continue with Monthly" / "Continue with Weekly"

Footer:
- "Restore purchases"
- "Terms"
- "Privacy"

### Copy To Avoid

- "Unlock your full potential."
- "Become your best self."
- "Join millions."
- "Limited time."
- "Only today."
- "No brainer."
- "Insane value."
- "Supercharge productivity."

## Interaction Plan

### Default State

Visible:

- Header.
- X.
- Headline.
- Training profile.
- Three feature bullets.
- Annual plan.
- Monthly plan.
- View all plans.
- Continue.
- Fine print.
- Restore / Terms / Privacy.

Hidden:

- Weekly plan.

### Expanded Plan State

After tapping View all plans:

- Weekly row appears directly below Monthly.
- View all plans disappears.
- Selected plan state updates if user taps Weekly.
- Fine print updates to Weekly terms.
- Continue remains fixed in the lower CTA area.

No modal, sheet, overlay, or navigation.

### Close X

Action:
- Continue with free/limited access.

Visual:
- Low contrast but discoverable.
- 40x40 minimum touch target.

### Restore / Terms / Privacy

Current:
- Text only.

Future:
- Add press handlers.
- Hit target should be larger than visible text.

## Responsive Requirements

Target screens:

- 360x740 small phone.
- 390x844 modern iPhone.
- 430x932 larger phone.
- Web preview at localhost.

Default state requirements:

- Annual and Monthly visible without scrolling.
- View all plans visible without scrolling.
- Continue visible.
- No text overlap.
- No horizontal overflow.

Expanded state requirements:

- Weekly appears above Continue.
- Weekly row does not overlap CTA.
- If a very small viewport cannot fit everything, make the content area scroll while keeping CTA fixed. Do not hide pricing behind the CTA.

## Accessibility Requirements

- Plan rows use `accessibilityRole="button"`.
- Selected row uses `accessibilityState={{ selected: true }}`.
- View all plans has clear accessibility label.
- Close X has clear accessibility label.
- Text contrast stays AA where practical.
- Touch targets are at least 44px tall for primary interactions.
- Price text uses tabular numerals.

## Implementation Tasks

### Task 1: Reshape Top Identity And Profile

Goal:
- Make the top of the paywall feel like a Tempo training profile, not a generic premium header.

Files:
- `mobile/src/screens/OnboardingScreen.tsx`

Approach:
- Keep the logo + Tempo + Premium lockup.
- Replace the two separate profile chips with a connected profile strip.
- Use selected escape route and training frequency as profile data.

Acceptance criteria:
- Header remains aligned.
- X remains top-right.
- Profile data is visible and compact.
- No fake statistics are introduced.

Verify:
- Browser screenshot at 390x844.
- Check 360px width for wrapping.

### Task 2: Add A Tiny Tempo Product Artifact

Goal:
- Add one visual element that makes the paywall feel like Tempo.

Recommended artifact:
- Weekly training rhythm row based on selected cadence.

Files:
- `mobile/src/screens/OnboardingScreen.tsx`

Approach:
- Add a small component near the profile strip.
- Render seven dots.
- Highlight 3, 5, or 7 dots based on selected frequency.
- Keep it subtle.

Acceptance criteria:
- Artifact reinforces the user's selected cadence.
- It does not create scrolling in default state.
- It does not look like a decorative generic gradient or chart.

Verify:
- Browser screenshot default state.
- Check that Annual/Monthly/View all plans remain visible.

### Task 3: Distill Feature Bullets

Goal:
- Make bullets shorter and more Tempo-specific.

Files:
- `mobile/src/screens/OnboardingScreen.tsx`

Approach:
- Update `PAYWALL_FEATURES` copy.
- Keep three bullets.
- Keep icon-left row structure.

Acceptance criteria:
- Feature details are each one short sentence.
- Copy references return, urges, or training cadence.
- No generic "unlock productivity" language.

Verify:
- Visual scan.
- Text fits at 360px width.

### Task 4: Refine Plan Rows

Goal:
- Make the plan selector feel polished, native, and compliant.

Files:
- `mobile/src/screens/OnboardingScreen.tsx`

Approach:
- Keep Annual selected by default.
- Keep Monthly visible.
- Keep Weekly behind inline disclosure.
- Tune selected border/fill, badge weight, and price alignment.

Acceptance criteria:
- Full price and billing period are visible for every plan.
- Weekly equivalent remains visually prominent.
- Weekly is hidden by default.
- Weekly appears inline after disclosure.
- No separate plan menu exists.

Verify:
- Browser test before/after opening View all plans.
- Confirm selected plan changes fine print.

### Task 5: Clarify CTA And Legal Text

Goal:
- Keep CTA and fine print honest.

Files:
- `mobile/src/screens/OnboardingScreen.tsx`

Approach:
- Keep development CTA as Continue.
- Consider selected-plan CTA once purchase wiring exists.
- Keep selected plan term sentence below CTA.

Acceptance criteria:
- CTA text matches actual behavior.
- Fine print changes with selected plan.
- Restore, Terms, and Privacy remain visible.

Verify:
- Select Annual, Monthly, Weekly and inspect fine print.

### Task 6: Polish And Adapt

Goal:
- Remove remaining generic or cramped visual details.

Files:
- `mobile/src/screens/OnboardingScreen.tsx`

Approach:
- Run an `/impeccable polish Tempo paywall` style pass.
- Check spacing rhythm.
- Check icon sizing.
- Check selected state.
- Check small phone layout.

Acceptance criteria:
- The paywall feels calmer and more specific.
- No text overlaps.
- No horizontal overflow.
- Default state shows Annual, Monthly, View all plans, and Continue.
- Expanded state shows Weekly above Continue.

Verify:
- `npm run lint`
- `npm test`
- Browser verification at 360x740, 390x844, 430x932.

## Recommended Experiment Backlog

### Variant A: Baseline Taste Pass

Changes:
- Connected profile strip.
- Distilled bullets.
- Refined plan cards.
- Inline Weekly disclosure.

Why:
- Lowest risk and closest to current structure.

### Variant B: Rhythm Preview

Changes:
- Adds weekly rhythm artifact.
- Keeps everything else from A.

Why:
- Tests whether a small product artifact improves comprehension and taste.

### Variant C: Trial Timeline

Only after real trial support exists.

Changes:
- Adds "Today / Reminder / Billing" mini timeline.

Why:
- Useful for trust, but should not be faked before the billing model is real.

### Variant D: Annual-Only Default

Changes:
- Show Annual by default.
- Hide Monthly and Weekly behind View all plans.

Why:
- RevenueCat cites this as a successful pattern in some contexts, but the user already dislikes needing to scroll or hunt for Monthly. This should be a later A/B test, not the default direction.

## Final Recommended Direction

Build Variant A plus the smallest version of Variant B.

In plain language:

- Keep the paywall compact.
- Make the top feel like Tempo generated a training profile.
- Add one tiny cadence/rhythm visual.
- Keep the feature bullets short and product-specific.
- Keep Annual and Monthly visible.
- Keep Weekly hidden until inline disclosure.
- Keep the CTA honest and stable.

This gives Tempo more taste without adding noise. It should feel less like a generic paywall and more like the moment the app says: "Here is the training layer that makes your returns visible."

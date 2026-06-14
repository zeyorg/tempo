# Mobile Paywall References

Research date: 2026-06-14

This file is a reference board in text form. It links to screen libraries and paywall strategy sources, then records what each one suggests for Tempo. It avoids copying images into the repo; use the linked libraries as visual references.

## Primary Screen Libraries

### PaywallScreens by Superwall

Source: https://www.paywallscreens.com/

What it contains:
- A large public library of real-world mobile paywalls across app categories.
- Category filters such as Productivity, Health and Fitness, Education, Music, Finance, Utilities, and Lifestyle.
- High-revenue examples that are useful for layout pattern scanning, not literal copying.

Patterns to study:
- Compact premium header plus close control.
- Value stack above pricing.
- Pricing cards with one dominant selected plan.
- Secondary plans hidden behind a quieter disclosure.
- Small legal/restore row anchored near the bottom.

Tempo takeaways:
- Study Productivity, Health and Fitness, Education, and Lifestyle more than Games or Entertainment.
- Avoid screens that rely on loud discounts, fake urgency, noisy gradients, or huge social-proof blocks.
- Use this as a pattern library for spacing, pricing selector anatomy, and feature-list density.

### Adapty Paywall Library

Source: https://adapty.io/paywall-library/

What it contains:
- 10,000+ mobile paywall examples.
- Category browsing for pricing and subscription layouts.

Patterns to study:
- Trial-first paywalls with explicit billing explanation.
- Plan rows that keep full billing period visible.
- Clean feature comparison blocks.
- Screens where the CTA copy matches the actual billing action.

Tempo takeaways:
- Tempo should keep the full annual and monthly prices visible even while emphasizing the weekly equivalent.
- Do not make the weekly equivalent feel like the actual billing period for annual unless the annual total is equally clear.
- If Tempo adds a trial later, the paywall needs a clear trial timeline or exact post-trial billing sentence.

### Mobbin Subscription and Paywall Screens

Source: https://mobbin.com/explore/mobile/screens/subscription-paywall

Notable references surfaced by the library:
- Duolingo: badge/tile/select pricing patterns.
- TradingView: premium plan detail and selected pricing surfaces.
- Hinge and Bumble: subscription upgrades with benefit framing and social/product proof.
- Monzo: full-screen premium upgrade framing.
- ChatGPT: bottom-sheet subscription layout.
- Lensa: trial toggle and pricing selector patterns.
- YouTube Music: simple value + pricing + CTA.
- Universe and Quizlet: card/list pricing stacks.
- Stoic: trial summary pattern.

Patterns to study:
- Native selector mechanics: selected state, radio, badge, price, and period in one coherent row.
- Visual hierarchy that makes the plan choice obvious before the CTA.
- App-specific premium framing, not just generic "unlock all features."

Tempo takeaways:
- Duolingo/Quizlet style tiles can inspire plan selection but Tempo should be calmer and less gamified.
- ChatGPT-style bottom sheets are useful for contextual upgrades, but the user's current preference is inline disclosure, so do not use a sheet here.
- Stoic and YouTube Music are closer tonally: direct, quiet, and focused.

### Dribbble iOS Paywall Search

Source: https://dribbble.com/search/ios-paywall

Use carefully:
- Good for aesthetic scanning.
- Often too polished or unrealistic for production paywalls.
- Many designs overuse gradients, giant illustrations, or decorative cards.

Tempo takeaways:
- Use Dribbble only for typography, spacing, and premium-header inspiration.
- Do not copy decorative hero art or glossy subscription cards unless they support Tempo's actual product language.

## Strategy And Pattern Sources

### RevenueCat Essential Guide To Paywalls

Source: https://www.revenuecat.com/blog/growth/guide-to-mobile-paywalls-subscription-apps/

Key findings:
- Paywall changes can materially affect revenue, so design should be treated as an experimentation surface.
- Onboarding paywalls often convert well because motivation is high after setup.
- Plan and price display can matter more than the surrounding value framing.
- One cited successful test hid the monthly plan behind "View all plans" while showing yearly first.
- Good paywall work uses research, prioritization, experiments, and clear compliance.

Tempo takeaways:
- Showing Annual and Monthly by default, with Weekly hidden behind inline disclosure, is a reasonable conservative version of the "limited plan set" pattern.
- The plan display deserves more design attention than the top hero.
- Use the paywall as an experimentable screen, not a one-time design artifact.

### RevenueCat: Make Your Paywall Do More Than Sell

Source: https://www.revenuecat.com/blog/growth/paywalls-unexpected-uses/

Key findings:
- A paywall can educate, build trust, create emotional connection, guide behavior, reinforce progress, improve retention, or gather insights.
- It should not try to do all of those at once.
- For an onboarding paywall, onboarding has already done some education, so the paywall can stay focused.

Tempo takeaways:
- Tempo's paywall should primarily do two jobs: frame premium value and build trust through clarity.
- It should not try to explain the whole app again.
- The best emotional lever is not hype. It is the feeling that "my pattern is known, and this can help me train it."

### Superwall: Five Paywall Patterns

Source: https://superwall.com/blog/5-paywall-patterns-used-by-million-dollar-apps

Key findings:
- The value-stack pattern uses scannable benefit bullets with icons.
- Concrete benefits make the price feel easier to justify.
- Action-oriented benefit language is recommended.

Tempo takeaways:
- Keep feature bullets, but make them Tempo-specific and concrete.
- Avoid generic verbs like "Unlock" everywhere. Tempo's voice is more coach-like and less salesy.
- Icons should feel like product UI, not sticker decoration.

### Adapty: Ten Types Of Mobile App Paywalls

Source: https://adapty.io/blog/the-10-types-of-mobile-app-paywalls/

Key findings:
- "Landing page" paywalls can work when a product needs more explanation, but they trade compactness for more scrolling.
- Trial paywalls need transparent post-trial pricing.
- Timeline trial paywalls can reduce confusion by showing what happens and when.

Tempo takeaways:
- Do not turn this onboarding paywall into a long landing page right now. The user already disliked scrolling.
- If Tempo later adds trial logic, use a tiny timeline or clear one-sentence billing explanation.
- Keep all default critical decisions visible in the first viewport.

### Adapty: iOS Paywall Design Guide

Source: https://adapty.io/blog/how-to-design-ios-paywall/

Key findings:
- Subscription options should show full price, billing period, and trial details.
- Badges such as Best value or Recommended can guide decisions, but should be honest.
- CTA text should match the real action.
- Paywalls must be transparent about pricing and billing periods.

Tempo takeaways:
- Keep "$39.99 per year" directly under Annual even if "$0.77/week" is visually emphasized.
- Keep "$7.99 per month" directly under Monthly.
- Continue is acceptable only while there is no real purchase wiring. When purchase wiring exists, CTA copy should become more specific.

### Apphud Paywall Design Guide

Source: https://apphud.com/blog/design-high-converting-subscription-app-paywalls

Patterns to check:
- Plan-card hierarchy.
- Subscription trial communication.
- Paywall cannibalization and A/B test ideas.

Tempo takeaways:
- Use this as an experiment backlog source, not a style source.
- Avoid chasing short-term conversion at the expense of trust or refund risk.

## Screen Archetypes Worth Borrowing

### 1. Quiet Native Selector

Seen in:
- ChatGPT-style bottom sheet paywalls.
- YouTube Music direct subscription screens.
- Stoic trial summaries.

Useful for Tempo:
- Strong selected state.
- Minimal marketing surface.
- Full price and billing period visible.
- Bottom CTA feels native and stable.

Do not borrow:
- Bottom sheet structure for this screen, because current direction is inline and standalone.

### 2. Value Stack With Icons

Seen in:
- MyFitnessPal-style extensive premium lists.
- ChatOn-style short feature stacks.
- Many Superwall and PaywallScreens examples.

Useful for Tempo:
- Keep three features.
- Make the icons small, restrained, and semantic.
- Use bullets to show premium capability, not generic motivation.

Do not borrow:
- Long lists that force scrolling.
- Loud "UNLIMITED" style phrasing.

### 3. Personalized Setup Recap

Seen across:
- Onboarding paywalls that echo quiz answers or goals.
- Fitness, learning, and health apps that reflect the user's selected path.

Useful for Tempo:
- Show "Your pull: Phone" and "Plan: 3x/week" as compact training profile data.
- Make the paywall feel earned by the onboarding flow.

Do not borrow:
- Fake statistical claims such as "78% improve" unless Tempo has real data.

### 4. Plan Disclosure

Seen in:
- RevenueCat's documented successful layout tests.
- Common annual-first paywalls.

Useful for Tempo:
- Annual + Monthly default.
- Inline "View all plans" below Monthly.
- Weekly appears only after the disclosure.

Do not borrow:
- Hiding too much pricing.
- Making disclosure feel like a trick.

### 5. Trial Timeline

Seen in:
- Loora/PictureThis/Videoleap-style trial explanations.

Useful for Tempo later:
- If a trial exists, use a tiny three-step row: Today, reminder, billing date.

Do not borrow now:
- Trial UI before real trial behavior exists.

## Anti-References For Tempo

Avoid these common paywall tropes:

- Oversized gradient hero art.
- Fake reviews or star ratings.
- Fake "1 million users" claims.
- Overstuffed feature grids.
- Giant discount banners.
- Countdown timers.
- Hidden billing details.
- Decorative cards inside cards.
- Generic "Unlock your potential" copy.
- Overly dark "premium" mode that clashes with Tempo's warm paper system.
- Long landing-page paywalls inside onboarding.

## Reference Search Keywords For Future Work

- "productivity app paywall mobile"
- "education app subscription paywall"
- "focus app premium paywall"
- "habit tracker premium paywall"
- "fitness app annual monthly paywall"
- "mobile paywall value stack icons"
- "subscription paywall plan selector annual monthly weekly"
- "trial timeline paywall iOS"

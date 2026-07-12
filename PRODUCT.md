# Product

## Register

product

## Users

Tempo is for people who can name the work they want to do but regularly leave it when discomfort, boredom, uncertainty, fatigue, or an easier distraction appears. They use it in the moment they need to begin, during a live work block when an urge arrives, and afterwards when they want an honest picture of their attention training.

Their job is not to manufacture perfect concentration. It is to start a manageable block, notice the pull to leave, return when possible, and learn from the pattern without being shamed for it. The first useful outcome is a small, credible rep; the long-term outcome is a more reliable ability to come back to meaningful work.

## Product Purpose

Tempo is a mobile focus-training app. It treats work blocks as **reps**, interruptions as **urges**, and the deliberate act of coming back as a **return**. It uses the gym metaphor to make attention a trainable skill rather than a personality trait or a willpower score.

The product's central promise is: **an urge is not failure; leaving without returning is the event worth learning from.** A completed focus rep is classified as **Clean** (no urge), **Returned** (an urge was handled and the user came back), or **Escaped** (the user left and did not return). Returned is a success, not a consolation prize.

The core loop is:

1. **Plan a rep** — choose a concrete goal, duration, mode, category, and optional escape-route or ritual preparation. Quick Rep removes planning friction when starting matters more than configuration.
2. **Run the rep** — keep the timer focused on the current work; when the pull to leave appears, make `I want to escape` a first-class, non-judgmental action.
3. **Surf the urge** — pause, wait, name the route, and make returning the obvious next action. The urge surf is the product's defining interaction, not an error state.
4. **Log the result** — save the rep with an honest outcome and optional reflection. Reps under 60 seconds remain visible but do not count toward training totals.
5. **Learn and repeat** — use the Focus Tank, rep log, return-loop breakdown, categories, challenges, and personal records to recognize capacity and improve the next rep.

Recovery is part of training. A **Reset** gives a low-energy user a guided way to recover without pretending that recovery is a failed focus rep. Emergency urge logging also gives the user a way to notice a pull outside an active rep.

## Product Invariants

- Preserve the vocabulary **rep**, **urge**, **escape route**, **return**, **urge surf**, **reset**, **Focus Tank**, **Clean**, **Returned**, and **Escaped**. Do not substitute generic timer, distraction, productivity, or failure language where Tempo's terms carry meaning.
- Reward the return at least as clearly as uninterrupted focus. Never visually or verbally demote a Returned rep below a Clean rep simply because it contained an urge.
- Treat urge logging as an act of awareness, not a penalty. An urge action must remain available and calm during a rep.
- Keep outcomes honest. Clean means no urge; Returned requires a meaningful return after an urge; Escaped means the user left without returning. Do not infer a flattering outcome just to improve a metric.
- Keep the primary action close to starting or resuming a rep. Analytics, settings, and progression should clarify the next action rather than compete with it.
- Respect capacity. The Focus Tank explains daily load; it should guide pacing and recovery, never guilt the user into extending a rep.
- Preserve local-first continuity and account-safe syncing. A person should be able to train without an account, and signing in must never blend one person's local history with another's.

## Primary Product Surfaces

### Onboarding

Teach the loop through participation, not a feature tour: start a sample rep, encounter an urge, use the urge surf, return, and see why a Returned rep counts. Collect only the preferences that make the first real rep more likely, such as training intent, time, and escape-route preferences. Permission and paywall moments must not obscure the first proof of the loop.

### Home

Home answers: **What is the smallest useful rep I can do now?** It leads with starting, today’s credible progress, and current Focus Tank capacity. Challenges, streak/weekly consistency, scheduled reps, and emergency urge entry are supportive tools, not the dominant task.

### Plan, Ritual, and Timer

Planning makes the rep concrete; Ritual removes obvious friction before it begins. During the timer, elapsed time and the next safe choice matter more than configuration or analytics. Urge surf, return, pause, early finish, and escape must be understandable under stress. If a user leaves for legitimate life reasons, the app should preserve the distinction between a saved rep and an Escaped rep.

### Rate and Celebration

After a rep, save first and request only lightweight, optional reflection. Celebrate the behavior that happened: clean hold, return after an urge, recovery, or honest logging. Do not make completion celebratory while making return feel secondary.

### Reps

The log is the factual training record: duration, goal, category, outcome, urges, reflection, and day-level history. It supports honest review and filtered pattern finding; it is not a social feed or a leaderboard.

### You

Analytics turns history into a usable training signal. The Clean / Returned / Escaped split, escape routes, urge timing, Focus Tank history, category performance, weekly consistency, personal bests, and challenges should help the user decide what to try next. Do not show speculative predictions as facts or prioritize vanity totals over the return loop.

### Reset, Shutdown, and Settings

Reset supports recovery as an intentional practice. Shutdown helps the user leave work with a clear first task and fewer open loops. Settings give the user control over reminders, sound, training preferences, categories, rituals, escape routes, account, and data without fragmenting the core loop.

## Brand Personality

**Calm, honest, and quietly athletic.** Tempo should feel like a thoughtful training partner: present during discomfort, specific about progress, and never theatrical about productivity. Its confidence comes from clear feedback and useful language, not pressure, gamified noise, or exaggerated victory.

The emotional arc is grounded resolve: lower the barrier to beginning, create steadiness during an urge, acknowledge a return with real weight, and leave the user more willing to try again. The voice is concise, warm, and direct. It names difficulty plainly without clinical language or motivational slogans.

## Anti-references

- A generic Pomodoro timer whose only success metric is uninterrupted minutes.
- Shame-based habit apps that use broken streaks, red failure states, or loss-aversion pressure to force compliance.
- Hyper-gamified productivity products that turn every screen into points, badges, confetti, rankings, or a dashboard contest.
- Meditation or wellness apps that soften every action until a user cannot tell what to do next.
- Corporate analytics dashboards that bury a live focus decision under dense charts, filters, and status language.
- A subscription funnel that treats attention training as a commodity before the user has experienced the return loop.

## Design Principles

1. **Train the return, not perfection.** The most important product feedback teaches that coming back is a skill worth practicing.
2. **Make the next honest action obvious.** At any point, the user should be able to start, name an urge, return, save, recover, or stop without decoding the interface.
3. **Start small; earn depth.** Quick Rep and low-friction defaults should get a person into practice. Planning, ritual, reflection, and analytics deepen only when they add value.
4. **Use evidence to build self-knowledge.** Show concrete patterns from actual reps and actual escape routes. Explain what a signal means and connect it to a next experiment.
5. **Recovery protects consistency.** Low capacity calls for a reset, shorter rep, or honest stop—not an accusation or a hidden penalty.

## Accessibility & Inclusion

Tempo targets WCAG 2.1 AA for contrast, readable type, touch targets, labels, and state communication. It must work for people with attention-regulation differences, fatigue, anxiety, and reduced-motion preferences—the same conditions that can make a focus session difficult.

- Never rely on color alone for Clean, Returned, Escaped, Focus Tank state, or selection; pair color with explicit text and accessible state.
- Keep timer, outcome, and Focus Tank numerals legible and stable; use tabular numerals for changing time values.
- Respect reduced-motion preferences. Motion may clarify a start, return, transition, or completion, but it must not gate content or make an urge flow harder to use.
- Preserve native, familiar controls; supply meaningful accessibility roles and labels for all actions, especially the urge, return, emergency, destructive, and permission actions.
- Use plain, non-shaming copy. A user must be able to understand an outcome and choose the next step without needing to disclose a diagnosis, productivity level, or reason for struggling.

## Current Product Priorities

Future work should strengthen the visible return loop, Clean / Returned / Escaped clarity, return-first celebration, urge surf, analytics clarity, dashboard hierarchy, onboarding, and Quick Rep. Friction or "Protect this rep" interventions are on hold unless an explicitly scoped product decision reopens them.

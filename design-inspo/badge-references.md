# Badge / achievement icon art-style references

Gathered while discussing whether Tempo's achievement icons feel too generic
(plain Lucide outline icons in flat circles). Not for the challenges/premium
gating work in this PR — just design references for a possible follow-up.

## Lean toward (calm, duotone, fits Tempo's muted palette)

1. **Dmitri Litvinov — gym milestone badges** ("1 CLASS / 2 MONTHS / 2X WEEKS /
   10 INVITES" shield badges). Closest 1:1 match — flat with slight dimension,
   gym-context, not glossy. Start here.
   https://dribbble.com/search/fitness-badge-duotone
2. **Dmitri Litvinov — colorful circular reward icons** (same search results
   page). Playful but restrained color use.
3. **strangeicons — "sandow" Fitness & Wellness/Workout UI Icon Set** —
   duotone, includes running figure, heart-pulse, stopwatch, checkmark.
   https://dribbble.com/strangeicons
4. **strangeicons — "asklepios" Healthcare & Wellness UI Icon Set** (duotone +
   duoline variants), same studio.
5. **strangeicons — "turing" Smart Health Modular UI Icon Set** (Duoline
   style) — good for seeing weight/fill variation across one family.
6. **Dima Groshev (123done) — "Universal Icon Set | Duotone"** — broad
   general-purpose duotone system.
   https://dribbble.com/tags/duotone-icon
7. **Caraka — "Communication Icon Set"** — clean duotone, visible top-right
   tile on the duotone-icon tag page above.
8. **Hugeicons — "Energy icons"** — minimal duotone circle icon set.

## Avoid / contrast (too gamey — Duolingo-adjacent, not Tempo's tone)

9. **Aleksandar Savić (Almigor)** — glossy 3D gem/star hexagon badges.
   https://dribbble.com/tags/achievement-badges
10. **Ben Kókolas** — skeuomorphic medal/leaderboard badge sets, same page.

## Strategy references (not visual)

- **Mariana Bukvic — Nike Training App Badges** (portfolio case study):
  https://marianabukvic.co/Nike-Training-App-Badges
- **Trophy.so — Nike Run Club Gamification case study**: badges framed around
  "you vs. your past self," not competition — same instinct as Tempo's design
  doc. Also cites a 33.42% vs 20.46% Day-1 retention lift when a user unlocks
  one achievement immediately.
  https://trophy.so/blog/nike-run-club-gamification-case-study

## Where this came from

Currently every achievement/challenge/skill icon in the app is a stock Lucide
outline icon in a flat colored circle (see `ACHIEVEMENT_ICONS` in
`mobile/src/screens/AnalyticsScreen.tsx`) — one library, one treatment, reused
for everything. That sameness is the "vectorish/AI-ish" feel being discussed.
No code changes made from this discussion; purely reference material.

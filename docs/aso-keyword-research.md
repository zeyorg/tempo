# Tempo — ASO Keyword Research

*Compiled 2026-07-10. Pre-launch (no App Store Connect App ID yet, so no live Appfigures/App Store Connect rank data). Volume/Difficulty below are qualitative estimates from competitor research, not pulled from a live keyword tool — re-verify once the app has an App ID and Appfigures/App Store Connect access works.*

## Context recovered

Prior keyword work existed but was never finalized — found in Codex session logs (`Session Logs/Tempo App/2026-06-03`, `2026-06-06`, `2026-06-06_1200`), not in this repo. It landed on: `stop scrolling`, `doomscrolling`, `phone distraction`, `refocus timer`, `focus coach`, target popularity ≥40 / competitiveness ≤60. Appfigures MCP was never actually callable, so none of it was verified against live data. This doc extends and validates that shortlist with fresh competitor research.

## Brand collision — read this first

**"Tempo" collides hard with an established fitness app**: [Tempo: Home Workout & Fitness](https://apps.apple.com/us/app/tempo-home-workout-fitness/id1501671678) (AI-powered home gym, large install base) plus TempoFit and other Tempo-branded fitness apps. Branded search for "Tempo" alone will surface that app first, not this one. Implication: don't rely on the app name to carry keyword weight — the subtitle and keyword field have to do all the discovery work, and title copy should lean on descriptor words, not just the brand.

## Product positioning vs. the market

Three existing categories, and Tempo sits at their intersection but isn't fully any of them:

| Category | Who owns it | What they emphasize | Where Tempo differs |
|---|---|---|---|
| Screen-time / app blockers | Opal, One Sec, Jomo, AppBlock | Blocking, limits, screen time stats | Tempo doesn't block — it tracks the *return* after an urge |
| Focus/Pomodoro timers | Forest, Focus To-Do, TickTick, Habi | Timer sessions, streaks, task linkage | Tempo's timer is a "rep," tied to urge/return, not tasks |
| Urge-surfing / craving mindfulness | Crest, Neurture, Urge Surf | Riding out a craving with guided phases | Tempo gamifies the *outcome* (Clean/Returned/Escaped), not just the sit-with-it moment |

That gap is the ASO opportunity: nobody else is targeting "urge surf" + "focus rep" + "return streak" together. It's also the risk — none of those phrases alone has big volume, so pure blocker/timer keywords will always have more search traffic than Tempo's niche can win on competition-adjusted terms.

## Keyword table

Opportunity = Volume×0.4 + (100−Difficulty)×0.3 + Relevance×0.3, all fields 1–100 (estimated).

### Primary (title/subtitle candidates)

| Keyword | Vol | Diff | Rel | Opp | Notes |
|---|---|---|---|---|---|
| doomscrolling | 60 | 45 | 85 | 66 | High cultural search term, moderate competition (No Scroll, Scroll Counts, Scroll Less all compete) |
| refocus | 45 | 35 | 95 | 66 | Low competition, exact match to product verb |
| urge surf | 20 | 15 | 95 | 62 | Near-zero competition (only Crest/Urge Surf own it), low volume but Tempo can rank #1-2 easily |
| stop scrolling | 55 | 50 | 90 | 64 | Crowded niche but high relevance |
| focus timer | 80 | 75 | 70 | 60.5 | Big volume, brutal competition (Forest, Focus To-Do, TickTick) |

### Secondary (subtitle/keyword field)

| Keyword | Vol | Diff | Rel | Opp |
|---|---|---|---|---|
| screen time | 90 | 85 | 60 | 58.5 |
| distraction recovery | 15 | 20 | 90 | 57 |
| focus coach | 35 | 40 | 80 | 56 |
| phone addiction | 50 | 55 | 70 | 54.5 |
| mindful scrolling | 20 | 25 | 80 | 54.5 |
| dopamine detox | 65 | 60 | 55 | 54.5 |
| habit streak | 40 | 45 | 65 | 52 |

### Long-tail (keyword field fillers, easy to rank)

`refocus timer` · `distraction detox` · `phone discipline` · `focus rep` · `craving tracker` · `urge tracker` · `escape scrolling` · `digital self control` · `break phone habit` · `study urge`

### Aspirational (track, don't chase yet)

`focus app` · `productivity app` · `self control` · `screen time app` — huge volume, dominated by apps with thousands of reviews. Not worth spending title/subtitle real estate on pre-launch.

## Recommended metadata

```
Title (30 chars):     Tempo: Refocus, Stop Scrolling     [30/30]
Subtitle (30 chars):  Screen Time, Urge Surf, Streak      [30/30]
Keyword Field (100):  doomscrolling,distraction,phone addiction,focus coach,mindful,craving,impulse,habit tracker,detox   [97/100]
```

Rationale:
- Title carries `refocus` + `stop scrolling` (both primary, low-competition-for-relevance).
- Subtitle carries `screen time` (big volume, even a weak rank here is worth impressions) + `urge surf` + `streak` (near-uncontested).
- Keyword field fills with secondary/long-tail terms not already used in title/subtitle — Apple indexes each field separately, so repeating a word wastes characters.
- Don't put "app," "Tempo," "focus," or "timer" alone in the keyword field — "Tempo" is the app name (auto-indexed), "app"/category words are wasted, and "focus"/"timer" are already implied by competitor saturation better spent elsewhere.

## Next steps

1. Once an App Store Connect App ID exists, re-run this via Appfigures (or App Store Connect's own keyword traffic data) to replace the estimated Volume/Difficulty with real numbers.
2. A/B the title between the `doomscrolling`-led version above and a `refocus`-led version once there's enough install volume to test (see `ab-test-store-listing` skill).
3. Track weekly rank on the primary 5 once live — `urge surf` and `distraction recovery` should be fast, easy top-10 ranks that build indexing trust before going after `focus timer`/`screen time`.

# How to use these references when building the YOU screen (TEM-145)

Briefing for whoever implements the YOU screen — read before writing code. Pairs with [INDEX.md](./INDEX.md) (what each reference is) and is grounded in Tempo's real stats code, [AnalyticsScreen.tsx](../../../mobile/src/screens/AnalyticsScreen.tsx).

## Core principle: data is fixed, expression is free

The one rule that separates a real upgrade from AI slop:

- **Never invent _data_.** Every element must bind to a field that already exists (`urgeInsights.routeShares`, `stamina.completionsHit`, `progression.streak`…). No backing field → don't build it. (This is what kills "followers / league / buddies" slop copied from reference apps.)
- **Do reinvent _expression_.** Taking data that's currently a block of text or a thin bar and drawing it as a donut, radial, or richer chart is exactly what the references are for. Same data, better visual. This is encouraged, not slop.

So the references inform **how real data is drawn and how the screen looks** — not what data exists.

## Decisions locked (from Zey)

- **Ambition:** bold redesign. YOU may establish a fresher, more expressive visual language while staying inside paper/ink tokens.
- **Charting stack:** `react-native-svg` (already installed, v15.12.1) for rendering + add `d3-shape` (`d3-arc`/`d3-pie`) for path math. **No** victory-native / Skia (web-bundle + native risk). Animate via the existing Reanimated 4.1 using `SharedValue`s (worklet rule in CLAUDE.md).
- **Priority surfaces (all four):** urge breakdown, the hero, stamina/Focus Tank/level, training load + consistency.

## Per-surface redesign briefs

Each: real data → current expression → upgrade (with the reference that informs it) → the guardrail that keeps it honest.

### 1. Urge breakdown
- **Data:** `urgeInsights.routeShares` `[{route,count,share}]`, `categoryShares`, `hourBuckets[24] {hour,count}`, `routeOutcomes [{route,returned,total}]`, `peakHour`.
- **Now:** text rows + thin bars; a hand-built 24-bar hour histogram.
- **Upgrade:** donut/pie for route or category share (ref `20`); insight-card framing with a one-line subtitle (ref `29`); keep/enhance the hour histogram with a tap-to-read callout (ref `21`); `routeOutcomes` as a small diverging "salvaged vs escaped" bar.
- **Guardrail:** donut only when `totalUrges >= URGE_CONFIDENCE_THRESHOLD (5)` and ≥3 slices — otherwise keep the existing "pattern emerges around your 5th urge" state. Pair any donut with the ranked list (a donut alone hides exact counts).

### 2. The hero
- **Data:** `metrics.successfulReturns`, `urgeInsights.returnRate`, `attemptsCount` (gated by `MIN_RETURN_RATE_ATTEMPTS = 3`).
- **Now:** big number + icon + one prose sentence (`HeroSummary`).
- **Upgrade:** a thin progress **arc** showing return-rate % wrapped around the returns count; bolder big-number treatment (refs `30` narrative hero, `27` score+contributors).
- **Guardrail:** **do not** reuse the home screen's segmented rep-ring — the hero arc must read differently (continuous rate arc, not rep segments) or it duplicates home. Hero stays prose-led; the arc is supporting and only appears when `returnRateReady`.

### 3. Stamina / Focus Tank / level
- **Data:** `stamina.currentDurationTarget`, `reachTarget`, `completionsHit`, `completionsRequired`; `progression` (level, streak); Focus Tank via `focusTankBreakdown`.
- **Now:** a Card with target duration + a `ProgressBar`.
- **Upgrade:** an **arc/ring** toward the next target (`completionsHit / completionsRequired`); Focus Tank as a composite "score → rated contributors" layout (ref `27`); level progression as a stepped/segmented bar.
- **Guardrail:** ref `27` shows qualitative statuses (Good/Optimal) — only render statuses Tempo actually computes. Don't invent rating labels to fill the layout.

### 4. Training load + consistency
- **Data:** `getWeeklyLoadTrend` `[{date,load}]`; `getHeatmapCells` (the `ConsistencyHeatmap` already exists and works).
- **Now:** `WeeklyGraph` (View bars) + `ConsistencyHeatmap` (14-week grid).
- **Upgrade:** make weekly bars tappable → REPS tab with that day pre-filtered (**TEM-147**, refs `07`/`21` tap-callout); polish bar styling.
- **Guardrail:** the heatmap already exists — **enhance, don't rebuild**. The tap interaction is its own issue (TEM-147); wire to existing nav, don't reinvent navigation.

## Anti-slop guardrails (apply to everything)

1. **Data-first** — every number/label/slice binds to a real field. No field → no element.
2. **Respect existing confidence gates** — `MIN_RETURN_RATE_ATTEMPTS`, `URGE_CONFIDENCE_THRESHOLD`, `firstUrgeDataPoints`. Don't draw charts on empty/low data; show the existing "needs N more" states.
3. **Voice** — ≤1 explainer sentence per card; Tempo vocabulary (rep, urge, return, escape route, Focus Tank, streak). Copy the *length* of stoic's subtitles (ref `29`), not their words.
4. **Tokens only** — `paper`, `paper-lift`, `ink`, `ink-mute`, `ink-faint`, `rule`, `ember`, `sage`, `clay`, `rust` (+ the `ORANGE/TEAL/CLAY` constants already in the file). `fontVariant: ['tabular-nums']` on every clock/number. Never a reference's palette.
5. **Reuse components** — `Card`, `Screen`, `StatLabel`, `SectionLabel`, `AppText`, `ProgressBar`, `SnapshotCard`, `MotionPressable`. Extend; don't duplicate primitives.
6. **Keep progressive disclosure** — first paint = profile header + hero + streak + 3 snapshot cards. The ~9 diagnostic views stay behind "Show full breakdown."
7. **Don't duplicate the home ring** — the segmented rep-circle is home's signature; YOU uses different viz.

## Verification loop (proof, not plausibility)

1. Seed **real data**; run `npx expo start --web --port 8099` from `mobile/`; screenshot at **375×812**.
2. **Structure-diff vs references** — hierarchy matches, hero is prose+viz not a home-style ring, copy is one line. (Match structure, never copy content/palette.)
3. **Slop audit** — grep the diff for any number/label with no backing field; flag any caption >1 sentence; confirm only paper/ink tokens + `tabular-nums`.
4. **Empty / low-data states** render correctly (new user, <5 urges, 0 returns).
5. **Native** (CLAUDE.md) — `useSafeAreaInsets` for the gear/header; Reanimated worklets read `SharedValue`s, no stale closures; check web + Expo Go.
6. `npm run lint` + `npm test`; add tests for any new data wiring. Flag in the PR if it touches `AppRoot.tsx` / shared state / storage shape.

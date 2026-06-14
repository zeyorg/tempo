# TEM-136 YOU Screen — Design References

Curated references for the YOU screen — Tempo's merged **profile + stats + settings** surface. Grounded against Tempo's real stats implementation ([AnalyticsScreen.tsx](../../../mobile/src/screens/AnalyticsScreen.tsx)), which is a **dense behavioral-analytics surface**: narrative hero ("N returns after an urge" + prose), ranked escape-route/category lists, a 24-hour "when urges hit" histogram, weekly training-load bars, a 14-week consistency heatmap, progress-toward-target bars — most behind a "Show full breakdown" disclosure to keep first paint calm.

**20 kept references**, organized by which part of the screen they inform. Rejected candidates live in [`_discarded/`](./_discarded) (12 files — kept for the record, see bottom).

---

## ★ Best matches — narrative self-insight (stoic. + Apple Health)

stoic. is a mood/reflection app — the **closest domain to Tempo** in the whole set (self-insight, not fitness/finance) and rendered in a calm light palette near Tempo's paper/ink. Treat these as the primary blueprint.

| File | What it shows | Maps to |
|------|---------------|---------|
| `30-mobbin-stoic-narrative-hero-light.png` | Qualitative headline ("good mood.") + number + explanatory sentence + this-week-vs-last line + "General Insights" | **The narrative hero.** Tempo's "The comeback is the rep." / "N returns" + prose, done light. Better model than `22`. |
| `29-mobbin-stoic-behavioral-insight-cards.png` | Cards titled like insights — "Your top emotions", "What makes you shine", "What makes you down" — each with explainer subtitle + ranked breakdown | **Insight-card framing** for "Top escape route" / "What's pulling you" / "Once you escape". |
| `31-mobbin-stoic-distribution-mood-calendar.png` | Mood-distribution histogram (this vs prev month) + a light "Mood Calendar" of dots | **Distribution histogram** (≈ "When urges hit") **+ a calm light consistency calendar** — closest thing to Tempo's heatmap that fits the aesthetic. |
| `22-mobbin-apple-health-highlights-prose-insight.png` | "Highlights" hero with a full-sentence prose insight over a supporting stat/chart | **Prose-insight take on the narrative hero** — the Apple Health version of `30`'s headline-plus-sentence. Dethroned by stoic `30` on palette fit, but a kept reference for phrasing insights as plain sentences. |

## Overall YOU structure (profile + stats + gear merge)

| File | What it shows | Maps to |
|------|---------------|---------|
| `32-mobbin-yazio-profile-stats-merged-you.png` | Gear top-right + Me/Buddies tabs, identity card (avatar/name/inline stats), "My progress" narrative + bar, "My Goals" list | **The literal YOU blueprint** — profile + stats + settings-gear in one screen. |
| `25-mobbin-strava-you-progress-stacked-charts.png` | An actual "You / PROGRESS" tab: gear top-right, weekly chart, then "Monthly Fitness" section w/ prose subtitle | Stacking time-scale charts as labelled sections; real "You" tab analogue. |
| `08-mobbin-duolingo-profile-xp-level.png` | Profile: gear top-right, compact Statistics 2×2 grid (streak, XP, league) | Identity header + compact stat grid. |
| `01-mobbin-profile-collection.png` | Mobbin profile-page gallery (incl. TIDE "This Week's Focus", rank cards) | Browse board — range of real profile+stats headers. |

## Ranked breakdown lists (escape routes / categories / outcomes)

| File | What it shows | Maps to |
|------|---------------|---------|
| `20-mobbin-origin-category-breakdown-ranked.png` | Tabs + center-total donut + ranked rows (icon, label, %, value) | Near-1:1 with `routeShares` / `categoryShares`. |
| `24-mobbin-fitbit-ranked-stats-with-explainer.png` | Time-range tabs + ranked rows + **explanatory prose block** | "Once you escape" + its caption text. |
| `13-mobbin-habitify-usage-bar-rows.png` | Stat label + count/total + thin progress bar per row | Cleanest minimal version of the list-row component. |

## Composite score → rated contributors

| File | What it shows | Maps to |
|------|---------------|---------|
| `27-mobbin-ultrahuman-score-contributors-rated.png` | "84 Sleep Index" hero + "Contributors" grid where each sub-metric carries a status (Good/Optimal/Below Range) | Framing a composite metric (e.g. Focus Tank / Stamina) as rated sub-contributors. Dark, but the structure is the value. |

## Charts — weekly / training load / histogram (incl. tappable bars, TEM-147)

| File | What it shows | Maps to |
|------|---------------|---------|
| `07-mobbin-adidas-interactive-weekly-bars.png` | Weekly chart, day-axis, tap-to-select point callout | Training load + tap-day-→-REPS (TEM-147). |
| `21-mobbin-transit-histogram-bar-select.png` | Hourly/Daily/Weekly toggle, dense many-bar histogram, tap-bar callout | "When urges hit" (24 buckets) + bar selection. |
| `10-mobbin-nrc-activity-summary-filter-chart.png` | W/M/Y/All filter + summary stat row + bar chart + recent list | Training-load section skeleton (filter → summary → chart → list). |

## Density — packing many stats, legibly

| File | What it shows | Lesson |
|------|---------------|--------|
| `28-mobbin-macrofactor-stacked-weekly-goal-stats.png` | Light, dense: stacked multi-component weekly bars + goal card w/ 3-up big-number row | Composite weekly chart + summary stats, light & legible. |
| `26-mobbin-ultrahuman-mixed-density-grid.png` | Section labels + full-width hero card + 2-up secondary grid | Mix card sizes to fit many metrics without a monotonous list. |
| `15-mobbin-copilot-money-light-dashboard.png` | Light card feed, hero number, sectioned (To Review / Budgets / Upcoming) | On-palette dense sectioned dashboard. |
| `03-mobbin-apple-fitness-summary.png` | Dark scroll: card+ring → workout rows → Trends | Overall section skeleton (card → list → trends). |

## Browse board

| File | What it shows |
|------|---------------|
| `14-mobbin-progress-screens-collection.png` | Mobbin progress-screen gallery (Dashboard / Charts / Goal & Task) |

---

## Key takeaways (grounded in `AnalyticsScreen.tsx`)

1. **Narrative hero, not a gauge.** Lead with a qualitative line + number + sentence (stoic `30`, Apple Health `22`). The home screen already owns the ring — don't repeat it here.
2. **Insight-card framing.** Title diagnostic cards as plain-language insights with an explainer subtitle (stoic `29`, Fitbit `24`), not bare chart labels.
3. **One ranked-list component everywhere.** Escape routes, categories, outcomes are all label + count + % + bar (`20`, `24`, `13`).
4. **Histogram + tappable bars** for "When urges hit" and the TEM-147 day-tap (`21`, `07`).
5. **Composite → rated contributors** for Focus Tank / Stamina (`27`).
6. **Progressive disclosure** ("Show full breakdown") is Tempo's own load-bearing move — no reference shows it; preserve it deliberately.
7. **Density = sectioning + mixed card sizes** (`26`, `28`, `15`), not one uniform list.
8. **Consistency/heatmap gap:** stoic's "Mood Calendar" (`31`) is the closest *calm light* take. Tempo's true GitHub-style 14×7 intensity grid still has no exact reference — worth a dedicated look if it survives the redesign.

## Search method note (for next time)

Browse Mobbin's **curated screen-type galleries** and pick by fit — don't guess app names from memory (that surfaced onboarding/promo screens and wasted shots). The productive galleries were:
`explore/mobile/screens/charts`, `.../progress`, `.../my-account-profile`, `.../dashboard`. Reading each gallery's thumbnail grid (and the DOM `alt` text per thumbnail) to shortlist *before* opening screens is how the best finds here (stoic., MacroFactor, Yazio) surfaced.

## `_discarded/` (12) — why each was cut

Streak-as-hero (opposite of Tempo's intent): `04` Done, `05` Reddit. Dark ring-hero (wrong model; home owns the ring; fights paper): `09` Oura home, `11` Oura score, `12` WHOOP. Redundant/weaker: `02` Behance (vs `08`), `17` Origin net-worth (empty state), `23` Fitbit feed (vs `26`). Off-brand/low-signal: `06` Strava recap (celebratory, not persistent), `16` bless. (playful blobs). Mislabeled heatmaps that aren't intensity grids: `18` Timepage (dark calendar), `19` Future (binary streak calendar).

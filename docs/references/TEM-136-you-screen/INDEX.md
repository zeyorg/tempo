# TEM-136 YOU Screen — Design References

## Bucket 1: Element-Specific (YOU screen content)

Targeted at the actual YOU screen content — gear icon, stat grids, time-filtered charts, bar rows. Look at structure/layout, not the palette of any individual app.

| File                                              | App            | What it shows                                                                                         | YOU screen relevance                                           |
| ------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `02-mobbin-behance-profile-stats-gear.png`        | Behance        | Header with gear icon top-left, 2×2 stat grid (views, followers, etc.)                                | Gear icon placement + stat grid pattern                        |
| `03-mobbin-apple-fitness-summary.png`             | Apple Fitness  | Scrollable summary: Activity card + ring, Workouts list rows, Trends section                          | Overall section structure — Activity → History → Trends        |
| `07-mobbin-adidas-interactive-weekly-bars.png`    | adidas Running | Weekly stats screen, S/M/T/W/T/F/S axis, interactive line graph, distance + duration                  | Tappable weekly chart pattern, day-axis filter                 |
| `08-mobbin-duolingo-profile-xp-level.png`         | Duolingo       | Profile page: name/avatar, gear icon top-right, Stats 2×2 grid (Day streak, Total XP, League, Top 3)  | Gear icon top-right + compact stat grid with streak + XP       |
| `10-mobbin-nrc-activity-summary-filter-chart.png` | Nike Run Club  | Activity screen: W/M/Y/All filter tabs, period total + sub-stats row, bar chart, Recent Activity list | Time range filter pattern + stat summary → chart → list layout |
| `13-mobbin-habitify-usage-bar-rows.png`           | Habitify       | App Usage: stat label + count/total + period + horizontal progress bar per row                        | Horizontal bar row layout for rep history / Focus Tank rows    |

## Bucket 2: General Design Direction

Genuinely nice, well-resolved stats/profile screens — not tied to any specific YOU screen element. Here for overall feel: hierarchy, breathing room, how a hero metric anchors a screen, how cards and a metric feed coexist. Theme/palette is not the point — these are direction references.

| File                                        | App          | What it shows                                                                         | Why it's a good direction                                           |
| ------------------------------------------- | ------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `09-mobbin-oura-dark-home-cards.png`        | Oura         | Cards with embedded data viz, gear icon top-right, heart rate line chart card         | Clean card-feed rhythm, restrained data viz inside cards            |
| `11-mobbin-oura-dark-score-cards-gear.png`  | Oura Android | Homepage: arc gauge score (68/Fair) with contextual text below, gear icon, Sleep card | Hero score anchoring the screen + plain-language context line       |
| `12-mobbin-whoop-dark-score-ring-cards.png` | WHOOP        | Overview/Sleep/Recovery/Strain tabs, central ring with 4 metrics, content cards below | Strong hierarchy — one ring hero metric → tabbed detail → card feed |
| `15-mobbin-copilot-money-light-dashboard.png` | Copilot Money | Light card feed, gear top-left, hero "$1,592 left" number, tab pills, category ring row, sectioned feed | Light/clean card-feed flavor — warmer alternative to the dark refs above |
| `16-mobbin-bless-trends-bold-type.png` | bless. | Lowercase editorial "trends." title, big-number stat triplet (spent/saved/earned), playful organic category shapes | Bold-typographic + a little playful — big numbers as the design, minimal chrome |
| `17-mobbin-origin-net-worth-calm-light.png` | Origin | Gear top-right, "NET WORTH" label + big hero number, 1W/1M/3M/YTD/ALL filter pills, Assets/Liabilities tabs, lots of whitespace | Calm/restrained — hero number + time filter with generous breathing room |

## Overview/Browse Pages

| File                                        | What it shows                                                                 |
| ------------------------------------------- | ----------------------------------------------------------------------------- |
| `01-mobbin-profile-collection.png`          | Mobbin's profile page UI gallery — variety of real production profile layouts |
| `14-mobbin-progress-screens-collection.png` | Mobbin's progress screen gallery — Dashboard, Charts, Goal & Task patterns    |

## Low-priority / Notes

| File                                           | Note                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `04-mobbin-done-streak-progress.png`           | Streak counter UI — interesting pattern but streak should not be a hero element in YOU screen     |
| `05-mobbin-reddit-streak.png`                  | Reddit streak badge — same caveat as above                                                        |
| `06-mobbin-strava-monthly-recap-bar-chart.png` | Strava monthly recap — this is a celebratory recap, not a persistent stats surface; less relevant |

---

## Key Design Takeaways

1. **Card-feed rhythm** — WHOOP (`12`) and Oura (`09`, `11`) show how a single screen stacks a hero metric + a feed of cards without feeling cluttered. (Adapt to Tempo's paper/ink palette — these happen to be dark, but the layout is what matters.)
2. **Gear icon top-right** — Consistent across Behance (`02`), Duolingo (`08`), Oura (`09`, `11`). Confirms top-right placement.
3. **Stat summary → chart → list** — NRC (`10`) and Apple Fitness (`03`) both use this structure. Maps well to YOU screen: Level header → Focus Tank card → Rep history chart → Recent reps list.
4. **Time filter tabs (W/M/Y)** — NRC (`10`) and adidas (`07`) show the interactive period switcher above the chart.
5. **Horizontal bar rows** — Habitify (`13`) shows the cleanest version of stat-label + progress bar rows — good for Focus Tank breakdown or stamina progress.
6. **Hero metric anchors the screen** — Oura (`11`) and WHOOP (`12`) lead with one big number/ring + a plain-language context line, then taper into detail. Good model for Stamina Level or Focus Tank as the YOU screen's anchor.

# Tempo US App Store keyword research — 2026-11-11

Status: US name and subtitle chosen by the user on 2026-11-11; keyword field is a draft. No listing changes. US iOS research only. The source of truth for live metadata is App Store Connect; the last recorded metadata was `Tempo: Focus Trainer`, `Focus training for the return` and `deep work,adhd,procrastination,urge surfing,study timer,pomodoro,attention,discipline,self control` (ASC read reported 2026-11-09). Recheck before changes.

## Method and files

Followed vibe-aso phase 1: expand concepts and competitor terms, compare US Apple suggestions and AppDrift's popularity/difficulty estimates and returned results, filter by intent and plausibility, then compare distinct name/subtitle pairs. `candidates.txt` preserves the prior 90 unique candidates; `apple-suggestions.txt` records additional raw queries; `appdrift-scores.txt` holds saved results in format keyword | difficulty | popularity | first three returned apps (rating counts). Earlier results lack per-query timestamps; harvested November 10–11. Scores are vendor estimates, not Apple search volume, conversion, or rankings for Tempo. The previous agent described popularity as estimated from ratings; we have not independently verified the formula. Results and rating counts change. No exhaustive apps-using-term count is available. Apple suggestions can contain brand names and are neither a reliable popularity ranking nor proof that a phrase has meaningful traffic. Exact ranking cannot be inferred from text alone. The service returned HTTP 429 after a few new queries; many candidates remain unscored. The previous background process wrote to a temporary location, not this snapshot, so check that location for further results before continuing.

The candidate set includes overlapping variants and unrelated controls, not 90 independently evaluated opportunities. Competitors include focus timers Forest, Flora and Focus Keeper, and urge-surfing app Crest; blocker apps like Opal are adjacent but imply a feature Tempo lacks. Brain-game intent is a concern for attention training. It is inappropriate to promise results for ADHD or assume an app ranks merely because competitors have few ratings.

## Shortlist — judgment ranking, not measured combination performance

Name / subtitle are each at most 30 characters. Title-leading phrases and subtitle-leading phrases use the skill's preferred placement; the last row is a brand-first comparison. Rankings are qualitative: relevant intent, returned apps, score estimates, clarity, and tradeoffs. There is no score for a whole combination and no basis to claim these are globally optimal. `stop procrastination` 74/42 means popularity/difficulty, not observed downloads.

| # | Name | Subtitle | Main keyword (pop/diff) | Subtitle keyword (pop/diff) | Main tradeoff |
|---|---|---|---|---|---|
| 1 | Stop Procrastination: Tempo | Deep Work & Focus Training | stop procrastination 74/42 | deep work 51/44 | Strong problem and fit; very competitive-looking results despite score. |
| 2 | Beat Procrastination: Tempo | Deep Work & Focus Training | beat procrastination 66/46 | deep work 51/44 | Natural wording and good fit; lower estimated demand than #1. |
| 3 | Anti Procrastination: Tempo | Deep Work & Focus Training | anti procrastination 67/35 | deep work 51/44 | Higher estimated winnability; less natural title. |
| 4 | Train Focus: Tempo | Stop Procrastination | train focus 25/30 | stop procrastination 74/42 | Best direct statement of training, lower estimated demand. |
| 5 | Deep Work: Tempo | Stop Procrastination & Focus | deep work 51/44 | stop procrastination 74/42 | Clear use case; swaps priority versus #1. |
| 6 | Focus Coach: Tempo | Stop Procrastination | focus coach 31/48 | stop procrastination 74/42 | Coach may imply personalized guidance; check experience. |
| 7 | Focus Trainer: Tempo | Stop Procrastination | focus trainer 16/28 | stop procrastination 74/42 | Matches product; estimated demand lower, some brain games. |
| 8 | Focus Train: Tempo | Stop Procrastination | focus train 62/43 | stop procrastination 74/42 | Train can mean a railway or a competing app; less natural. |
| 9 | Stop Procrastinating: Tempo | Deep Work & Focus Training | stop procrastinating 76/44 | deep work 51/44 | Good plain language; close results include planners. |
| 10 | Tempo: Focus & Deep Work | Stop Procrastination | deep work 51/44 | stop procrastination 74/42 | Brand-first choice; impact of word order is not established here. |

Candidate #1 keyword field under the skill's complete-phrase rule: `urge surfing,impulse control,adhd timer,study timer,focus coach` (63 characters). These are distinct phrases and only hypotheses: urge surfing 32/28, impulse control 25/33, ADHD timer 70/46, study timer 77/66, focus coach 31/48. Overlapping words with name/subtitle are permitted by this skill when they form distinct searches. ADHD and study timer are crowded; the focus coach phrase could imply a stronger coaching feature than exists. Remaining capacity should not be filled with unvalidated fragments merely to reach 100. App indexing and position effects are not guaranteed, and even eligible combinations need ranking and conversion to drive installs.

## Corrections and next steps

The prior 100-character field used bare fragments (`anti`, `stop`, `study`, `coach`, `train`) and did not follow the skill's complete-phrase rule. Its claim that pending scores could only change the field was too confident: they can alter title and subtitle recommendations. Likewise, absence from autocomplete does not prove a phrase is rarely searched; the earlier assertion that “train focus” was not suggested was wrong: an exact US query returned it; lack of ratings does not establish easy ranking, and exact placement benefit was not verified. `train your focus` 60/38 is strikingly different from `train focus` 25/30; validate both with another source before acting. `deep work timer` 19/40 is weaker than its parent phrase 51/44. `attention span` 85/48 has strong brain-training intent and is a weak match despite its score.

Next: finish unscored candidates after rate limit resets; explore more suggestions and competitor titles; obtain independent Apple Ads or reputable ASO data for finalists; confirm feature match and check names/uniqueness in ASC; then seek user sign-off on main and subtitle keywords before metadata/localization. Research other markets separately, not by translation. Never claim the top ten are exhausted without further data.

## AppDrift-only comparison — 2026-11-11

The user chose AppDrift as the sole demand and difficulty source. This replaces the qualitative ordering above for keyword screening, but does not score whole name/subtitle combinations or establish a final name. Apply the same formula to all candidates after an explicit intent screen:

`screening score = AppDrift popularity × (100 − AppDrift difficulty) / 100`

This is the vibe-aso popularity × winnability heuristic, not an expected install count or a calibrated probability. Its multiplication and assumed linear scale are working choices; vendor scores may not be linear or comparable across phrases. No invented fit score: inspect relevance separately, including returned apps. Popularity and difficulty estimates are dated snapshots. The `procrastination app` phrase is included for screening but is awkward as a title and should not automatically become a title; Apple's indexing and title presentation require separate judgment. Focus training and train your focus can draw brain-game or speed-reading intent. ADHD searches may expect ADHD-specific tools. No new Apple Ads data is required under the user's chosen approach. Unscored keywords remain unranked.

| Keyword | Popularity | Difficulty | Screening score | Fit note |
|---|---:|---:|---:|---|
| procrastination app | 76 | 35 | 49.40 | Broad problem; awkward as a name |
| anti procrastination | 67 | 35 | 43.55 | Problem-aligned; phrasing less natural |
| stop procrastination | 74 | 42 | 42.92 | Strong problem alignment |
| stop procrastinating | 76 | 44 | 42.56 | Strong problem alignment |
| focus training | 78 | 49 | 39.78 | Fits concept; results include brain games |
| adhd timer | 70 | 46 | 37.80 | Timer fit; ADHD-specific expectations |
| train your focus | 60 | 38 | 37.20 | Strong positioning; check search intent |
| procrastination | 78 | 54 | 35.88 | Broad problem; higher difficulty |
| beat procrastination | 66 | 46 | 35.64 | Natural problem statement |
| focus train | 62 | 43 | 35.34 | Ambiguous train meaning and brands |
| deep work | 51 | 44 | 28.56 | Relevant use case |
| urge surfing | 32 | 28 | 23.04 | Directly matches feature |
| focus timer | 74 | 69 | 22.94 | Relevant feature; high difficulty |
| train focus | 25 | 30 | 17.50 | Direct concept; lower estimated demand |
| focus trainer | 16 | 28 | 11.52 | Direct concept; lower estimated demand |

The list is a selected comparison, not a ranking of all scored or unscored keywords. One input comes from the prior score batch and is not independently validated. Recompute when AppDrift data changes; flag terms with conflicting intent rather than automatically promoting them. Do not add main and subtitle scores to claim expected combined traffic, since keywords and searchers overlap.


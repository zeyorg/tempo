# International keyword research and availability — 2026-11-11

## Scope and method

Read the current name and subtitle drafts, query each phrase in a named AppDrift country storefront, and record popularity, difficulty and top results. `appdrift-market-results.jsonl` contains 20 fresh queries covering 10 locale/storefront pairs with timestamps and the first five returned apps. `appdrift-international-2026-11-11.txt` contains earlier exploratory samples. The API rate-limited the 21st fresh lookup (Italy, HTTP 429); the remaining countries and all non-US keyword-field phrases still need research. A 0 popularity is an estimate at or below the tool's useful measurement floor, not proof of zero searches. Popularity and difficulty are not installs, rank guarantees or precise estimates of market share. AppDrift did not give a reliable count of exact title/subtitle adopters in these records.

## Findings requiring follow-up

| Locale | Current draft | AppDrift pop/diff | Assessment |
|---|---|---|---|
| de-DE | Fokus trainieren / Aufschieben stoppen | 20/32 and 0/20 | Subtitle's demand is unknown at the floor; research alternate native phrases before choosing. |
| fr-FR | Entraînement focus / Stop à la procrastination | 67/51 and 44/34 | The name's top three results are brain-training games. Despite its score it fails a clean intent match; compare work-timer alternatives. |
| es-ES | Entrena tu enfoque / Deja de procrastinar | 36/34 and 0/24 | Title results skew to brain exercises and subtitle is at the floor. Compare alternatives. |
| pt-BR | Treino de foco / Pare de procrastinar | 51/44 and 9/29 | Title results are primarily Schulte/brain-training apps; subtitle has weak measured demand. Compare alternatives. |
| ja | 集中力トレーニング / 先延ばしをやめる | 62/49 and 45/37 | Name results are brain-training games; subtitle results better match the problem. Compare timer-oriented name alternatives. |
| en-GB | Focus Training / Stop Procrastination | 65/49 and 60/35 | Plausible terms; mixed training and timer intent. |
| en-AU | Focus Training / Stop Procrastination | 68/47 and 62/36 | Plausible terms; title results include eye/brain training. |
| en-CA | Train Your Focus / Stop Procrastination | 51/33 and 31/31 | Title scores better than sampled `focus training` (25/46), but brain-training intent appears in results. |
| es-MX | Entrena tu enfoque / Deja de procrastinar | 37/39 and 9/32 | Name results lean toward brain training; subtitle estimate is low. Compare alternatives. |
| fr-CA | Entraînement focus / Stop à la procrastination | 66/36 and 27/22 | Top results mix timer and learning apps; validate intended audience and local French wording. |

No localized keywords were changed on the strength of a single questionable result. A complete skill pass still needs 3–5 close competitor-derived candidates, alternative phrase scores and intent checks for each major market, then explicit unverified status where data remains unavailable. The draft field entries include translations, not proven local searches. Re-run `py -3 -B docs/research/aso-us-2026-11/research_appdrift.py` to resume the main-title/subtitle queue when the rate limit resets; it stops on the first 429 and writes each result immediately.

### Priority alternatives queue

The follow-up built `research_alternatives.py`, a resumable queue of candidate focus-timer, procrastination and deep-work phrases for Germany, France, Spain, Brazil and Japan. It prioritizes `deja de posponer` and `先延ばし防止`, drawn from AppDrift's recorded competitor titles, as well as timer-related alternatives. The earlier review of five returned apps per phrase reinforces that French, Spanish, Brazilian and Japanese title candidates often return brain games; the German sample mixes memory training and productivity. Do not treat ratings counts as demand.

After the rate-limit reset, 20 alternatives were checked and saved with timestamps and top results in `appdrift-alternatives.jsonl`; the next request returned HTTP 429. Three locale drafts were updated, not uploaded:

| Locale | Previous | Revised local draft | Evidence and limitation |
|---|---|---|---|
| pt-BR name | Treino de foco: Tempo | Temporizador Foco: Tempo | `temporizador foco` 65/40; top returned apps are focus timers. Previous title phrase 51/44 returned mainly brain games. |
| es-ES name | Entrena tu enfoque: Tempo | Temporizador Enfoque: Tempo | `temporizador enfoque` 44/35; results are focus or visual timers. Previous phrase 36/34 returned attention games. |
| es-ES subtitle | Deja de procrastinar | Deja de posponer | 22/38 rather than floor 0/24; three returned apps use this wording. Score is a proxy, not proof of traffic. |
| fr-FR name | Entraînement focus: Tempo | Minuteur Concentration: Tempo | `minuteur concentration` 66/55; results fit a focus timer better than the original brain games. Difficulty 55 is above the skill's rough new-app benchmark; Forest and Focus To-Do are established. |

The new timer-focused names change the emphasis of the local listings: Tempo trains focus through timed reps and is not merely an ordinary timer. These drafts need local-language quality review and name-availability checks. The Japan and Germany drafts remain unchanged: sampled timer alternatives have difficulty 56–65 and strong competitors, so their better intent comes with a significant winnability tradeoff. Brazil's subtitle also remains provisional: `procrastinação` scores 68/47, but includes broader mental-health and habit-app results. France's original subtitle remains 44/34. No scores establish actual ranking, conversion or download volume.

All 50 locales passed structural validation again after the changes. The report's earlier table preserves the previous drafts for comparison; the files hold the latest choices. Resume `py -3 -B docs/research/aso-us-2026-11/research_alternatives.py` after the next reset; do not rerun translation generators without inspecting them because they can overwrite these changes.

### Later follow-up: German and Japanese alternatives

After the next reset, the original 31-query alternatives queue was completed and 9 more terms were checked; the 41st request returned HTTP 429. All 40 responses, country, timestamp and first five returned apps are stored in `appdrift-alternatives.jsonl`.

- **Germany:** changed the local name from `Fokus trainieren: Tempo` (20/32) to `Konzentriert arbeiten: Tempo` (39/38). The latter's returned apps include focus timers, while the earlier search included memory and rhythm training. Changed the subtitle from `Aufschieben stoppen` (0/20, at the measurement floor) to `Prokrastination überwinden` (59/52). The new subtitle results include a procrastination app and habit apps; difficulty 52 is above the skill's rough target for a new app. Both changes are hypotheses, and the subtitle's high popularity is not proof of ranking.
- **Japan:** `作業タイマー` scored 76/58 and returned work/study timers, a closer intent than the current name's brain games, but difficulty is higher than the current `集中力トレーニング` (62/49). `作業に集中` scored 75/52 but its results include a video-call service and screen-control app. The Japanese name was left unchanged pending more fitting, winnable options; it remains an identified weakness, not an optimized choice.
- **France:** `minuteur travail` scored 65/51 versus the selected `minuteur concentration` 66/55; both returned major competitors. The four-point difficulty difference alone does not establish that changing the selected title would improve performance.
- **Brazil:** `vencer a procrastinação` scored 4/31, at or near the measurement floor; it does not resolve the provisional subtitle. `foco estudos` scored 70/49 but returned study-specific apps, so it may be less relevant to a general-purpose focus trainer.

Other locale keyword-field phrases remain incompletely researched. Scores are estimates, not direct search counts, and 429 does not establish an account-specific limit.

### Continued sweep: Italy, Netherlands, Korea and Taiwan

The Spanish `vencer procrastinación` alternative scored 1/20, at the floor, so the selected `Deja de posponer` remains preferable on current evidence. The next title/subtitle sweep recorded:

| Market | Current title phrase (pop/diff) | Current subtitle phrase (pop/diff) | Findings |
|---|---|---|---|
| Italy | `Allena il focus` 62/46 | `Smetti di procrastinare` 0/20 | Top title results are memory/brain games. Subtitle is at the floor. |
| Netherlands | `Focustraining` 68/45 | `Stop met uitstellen` 0/40 | Results include brain games; subtitle is at the floor. |
| Korea | `집중력 훈련` 61/51 | `미루는 습관 멈추기` 0/20 | Title results include brain games; subtitle is at the floor. |
| Taiwan | Title lookup invalid | `停止拖延` 11/28 | Title lookup included a full-width colon; re-query without punctuation. Subtitle estimate is low, not proof of zero demand. |
| Mainland China | Title lookup invalid | Unchecked | The first title lookup included a full-width colon. Re-query without it. |

AppDrift returned HTTP 503 for attempts to check Spain's and Brazil's updated title phrases. A subsequent audit found those requests were malformed: the old script removed `Tempo` from the beginning of `Temporizador` as well as the trailing brand. Those 503s do not reflect the real title phrases. Their earlier successful phrase scores remain in `appdrift-alternatives.jsonl`. `research_appdrift.py` now removes only the trailing brand and strips full-width colons. The two earlier Chinese title records that include a colon remain in the raw JSONL for provenance and must not be used as scores for the unpunctuated phrases. Isolated 503s are recorded separately; consecutive service errors or any 429 stop the queue.

After the next reset, 11 queued alternatives were scored. The Italian title was changed to `Timer Concentrazione: Tempo` (63 popularity / 53 difficulty), whose top results are concentration timers, from `Allena il focus: Tempo` (62/46), whose top results were brain games. The Dutch title was changed to `Concentratie Timer: Tempo` (51/50), from `Focustraining: Tempo` (68/45); timer results are a better intent match but the estimate is less favorable. Difficulty 53 is above the skill's rough new-app target, and neither change guarantees improved ranking or conversion. The Italian, Dutch and Korean procrastination alternatives checked scored at the measurement floor, so their subtitles remain provisional.

The corrected Chinese title queries returned `專注訓練` 68/53 in Taiwan and `专注训练` 69/50 in mainland China; the top results were physical fitness and/or brain-training apps. Timer alternatives `專注計時器` 67/60 and `专注计时器` 86/64 returned timers, but face higher estimated difficulty. Both Chinese drafts remain unchanged pending a better relevance/winnability tradeoff. Korea's `집중 타이머` 73/66 and `공부 타이머` 73/67 are also timer-oriented but difficult; the current Korean title remains provisional. These are not claims about actual search volume, ranking, market availability or linguistic quality.

`research_appdrift.py` now uses results from the alternative-query file to avoid spending the request allowance rechecking identical phrases. The two Chinese titles were rechecked correctly; the Hindi title and subtitle both returned HTTP 503 and remain unverified. Other locale fields and many candidate alternatives remain unresearched.

Indonesia's title `Latih Fokus` scored 36/36 and Saudi Arabia's `تدريب التركيز` scored 49/42; both returned mainly brain-training or puzzle apps, so intent needs attention despite moderate difficulty. Indonesia's subtitle returned HTTP 503, while Saudi Arabia's subtitle was blocked by HTTP 429. Timer and procrastination alternatives for these two markets have been added to `research_alternatives.py` and are unverified. To resume other markets without immediately repeating the two Hindi 503s in PowerShell, set `$env:APPDRIFT_SKIP_LOCALES='hi'` for that run; remove it later to retry the Hindi locale. Do not classify HTTP 503 or HTTP 429 as a zero-popularity keyword.

After another reset, Indonesia's `timer fokus` scored 55/52 and Saudi Arabia's `مؤقت التركيز` scored 66/53; their returned results are timer apps. The local titles were changed to `Timer Fokus: Tempo` and `مؤقت التركيز: Tempo` respectively. Both are above the skill's rough difficulty target for a new app, though closer in search intent than the prior brain-game-heavy terms. Indonesia's `berhenti menunda` returned HTTP 503; Saudi Arabia's `التغلب على التسويف` scored 0/20 at the measurement floor. Neither establishes subtitle demand.

The next title/subtitle sweep recorded Turkey (`Odak Eğitimi` 59/53 and `Ertelemeyi Bırak` 12/31), Poland (`Trening skupienia` 11/27 and `Przestań odkładać` 0/30), Sweden (`Fokusträning` 42/39), Norway (`Fokustrening` 0/20 and `Slutt å utsette` 0/30), Denmark (`Fokustræning` 0/20), Finland (`Keskity paremmin` 7/29 and `Lopeta vitkuttelu` 0/40), and Portugal (`Treino de foco` 59/37). Sweden's and Denmark's subtitles returned HTTP 503. Many title results skew toward brain training, and floor scores are not proof of zero searches. Alternatives for these markets are queued. A later HTTP 429 specified a 776-second retry window; no listing write was made.

After the next reset, five title drafts were revised using the following AppDrift popularity/difficulty estimates and intent checks: Sweden `Fokus Timer: Tempo` 57/49; Norway `Fokus Timer: Tempo` 55/50; Denmark `Fokus Timer: Tempo` 52/51; Finland `Keskittymisajastin: Tempo` 26/42; and Portugal `Temporizador Foco: Tempo` 43/37. Top results for these new searches are focus or Pomodoro timers; earlier titles returned brain training, unrelated results, or measurement-floor scores. These remain hypotheses and several terms approach or exceed difficulty 50. Poland's `zegar skupienia` 1/25 and `pokonaj prokrastynację` 0/40 did not yield proven replacement terms, and Turkey's `odak zamanlayıcı` 63/64 is highly competitive. Danish `overspringshandlinger` 34/25 and Turkish `erteleme` 61/42 are broad concepts, not evidence that a complete replacement subtitle is indexed or readable; retain the prior subtitles pending phrase research.

The title/subtitle sweep subsequently found Portuguese `Pare de procrastinar` 0/20; Thai `ฝึกสมาธิ` 74/60 and `เลิกผัดวันประกันพรุ่ง` 1/23; and Vietnamese `Luyện tập trung` 53/50. Thai title results include meditation and brain games, while Vietnamese results include memory training. The Vietnamese subtitle returned HTTP 503; the next request for Malaysia returned HTTP 429. Candidate timer alternatives for Thailand, Vietnam and Malaysia were added to the queue. User-visible localized copy remains a draft and needs local linguistic and intent review. Raw results and timestamps live in the JSONL files.

After the next reset, the Thai title was changed to `ตัวจับเวลาโฟกัส: Tempo`: `ตัวจับเวลาโฟกัส` scored 54/49 and returned focus timers, compared with the old title's meditation and brain-game results. The Malaysian title was changed to `Pemasa Fokus: Tempo`: 44/34, with focus-timer results, compared with 27/31 and brain games for the old `Latihan Fokus`. The Vietnamese title was changed to `Đồng hồ tập trung: Tempo`: 93/53, with the first two results focused on timers; a government app also appeared. The 93 is an unusually high vendor estimate, not a search count. The other checked Vietnamese phrase `hẹn giờ tập trung` was 50/58 and timer-oriented. These three title changes remain hypotheses; Thai and Vietnamese wording and all name availability require local review.

The title sweep continued with Ukrainian `Тренування фокусу` 40/37, Russian `Тренировка фокуса` 61/39, Greek `Εκπαίδευση εστίασης` 4/26, Hebrew `אימון ריכוז` 38/38, Czech `Trénink soustředění` 26/27, Hungarian `Fókusztréning` 0/20 and Romanian `Antrenament focus` 21/34. Most returned memory-training or brain-game apps, while Greek and Hungarian estimates are at or near the floor. Their corresponding subtitles mostly returned HTTP 503, except Russian `Хватит откладывать` 28/32, which returned alarm-clock apps. The next lookup was rate-limited (HTTP 429). Timer and procrastination alternatives have been queued for these countries; do not change their listings based on broad or wrong-intent results alone.

To move past previously recorded 503 phrases in the alternatives queue, set `$env:APPDRIFT_SKIP_503='1'` for one run after the rate limit resets; remove that setting later to retry them. Such skipped entries remain unverified, not zero-scored. The most recent structural validation passed for all 50 locales, but local keyword intent, translation fidelity and subscription details still need review.

The Spanish (Spain) and Arabic (Saudi Arabia) description drafts were spot-checked for the work-block concept, outcome labels, free download, optional subscription, translated 24-hour cancellation period, and preserved links. This is not a qualified native-language or legal review, and it does not establish fidelity of the remaining locales. The 50-locale structural validator was rerun with 0 errors and 0 warnings; it does not check language quality or demand.

## App Store Connect availability

On 2026-11-11, API reads of `/v1/apps/6789775308/appAvailabilityV2` and `/v2/appAvailabilities/6789775308/territoryAvailabilities?limit=200` returned 175 of 175 territory rows with `available: true`; `availableInNewTerritories` was true. All three subscription availability lists also returned 175 of 175 territories, with new territories enabled. All three subscription resources were in `MISSING_METADATA`. Apple returned `CANNOT_SELL` in all 175 app territory rows and `TRADER_STATUS_NOT_PROVIDED` in 27 rows; these are Apple's status values, and the app is unreleased. Selection is not proof that sales are enabled.

Subsequent ASC requests returned HTTP 401 `NOT_AUTHORIZED`, after earlier HTTP 200 reads. The client was using the maximum 20-minute token lifetime; reducing it to 10 minutes leaves room for clock skew, and a new app read returned HTTP 200. This is a likely explanation, not proof of the original 401 cause. No App Store data was changed.

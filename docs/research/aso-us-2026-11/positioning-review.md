# International title positioning review

Status: open. The owner questioned the overuse of focus-timer titles on 2026-11-11. Do not treat the timer-led drafts as approved or optimized merely because the timer results match better than brain-training games.

## Source decision

The chosen US draft is `Focus Training: Tempo` / `Stop Procrastination`: focus training is the primary title concept; stopping procrastination is the subtitle concept. Tempo uses a timer as part of a focus-training loop that tracks urges, escape routes and returns. The owner considers stopping procrastination important. Other locales should reflect local search intent, not automatically translate the US order or automatically promote a timer keyword.

## Method correction

The prior sweep searched many timer variants but often only one or two procrastination variants per country. Brain-game results for a translated focus-training phrase establish an intent concern; they do not establish that a timer-led name is the best alternative. The owner wants alternatives to be compared. Future batches must explicitly compare, in each target market:

1. Multiple natural problem phrases: stop, overcome, or help with procrastination and local synonyms.
2. Focus training/practice or improving the ability to focus; reject brain-game intent where results support that concern.
3. Focus/deep work and focus-timer phrases as relevant alternatives, checking whether timer searches imply blockers, study-only workflows or a basic timer.
4. AppDrift popularity, difficulty and returned competitors for each *exact* phrase, plus natural wording, length and honest product fit. Treat the score as a proxy, not predicted downloads or a promise of exact indexing.
5. Form and evaluate name/subtitle pairs, including problem-led names and training-led names. Do not add scores and call that an expected total: phrase demand overlaps and actual conversion is unknown. Mark uncertain or unscored candidates as unverified.

Preserve the approved US listing unless the owner changes it. The local files are working drafts; no App Store Connect upload has been authorized.

## Reconsider the timer-led local drafts

The timer-led names in fr-FR, es-ES, pt-BR, it, nl-NL, id, ar-SA, sv, no, da, fi, pt-PT, th, vi and ms require a balanced title/subtitle comparison. Some may ultimately be good, but their current selection was not compared against enough relevant local problem or training phrases. Do not automatically overwrite the existing drafts with equally unverified literal translations; clearly mark all choices pending research.

## Existing evidence that warrants follow-up

- Germany `prokrastination überwinden` 59 popularity / 52 difficulty is already used in the subtitle; the selected title `konzentriert arbeiten` is 39/38. Compare a natural problem-led title paired with focus training/work language, accounting for length and difficulty.
- Romania `procrastinare` 45/29 returned procrastination and productivity apps, whereas the current title `antrenament focus` 21/34 returned memory/brain games. This is a problem-led title candidate, not a measured complete listing or a final linguistic recommendation.
- Brazil `procrastinação` 68/47 has mixed habit and wellness results; `vencer a procrastinação` 4/31 is at the measurement floor. More local phrasings needed.
- France `procrastination` 71/51 has mixed focus and planner results; `stop à la procrastination` 44/34 is the current subtitle. Compare problem-led and practice-led combinations with the timer-led draft.
- Spain `deja de posponer` 22/38 is currently the subtitle; `procrastinación` 33/39 has mixed results. Compare additional natural phrases in both title and subtitle roles.

On 2026-11-11, 20 additional problem and focus-practice candidate ideas were appended to `research_alternatives.py`; they are hypotheses, not verified searches. Continue using the user's chosen AppDrift source and honor 429/503 limits. All results and prior alternatives remain in the adjacent JSONL files.

The first added comparisons produced `gegen prokrastination` Germany 32/35 (mixed coach/timer results), `vaincre la procrastination` France 0/27, `anti procrastinación` Spain 0/24, `先延ばしを克服` Japan 6/28, and `prokrastination hilfe` Germany 21/42 (ADHD-oriented results). The French and Spanish results are at the measurement floor; Japan is near it. These figures do not mean there are no searches, and do not settle the best title/subtitle pairs. Brazil's `superar procrastinação` returned HTTP 503 and is unverified. The next lookup returned HTTP 429. Continue the saved queue after the cooldown.

## Balanced pass after the next reset

AppDrift found Italy `procrastinazione` 65/44 (procrastination app and focus timers in the first three) and `timer concentrazione` 63/53. Subsequent `stop procrastinazione` scored 47/27 and returned three procrastination apps. The local draft was revised from `Timer Concentrazione: Tempo` / `Smetti di procrastinare` through `Procrastinazione: Tempo` / `Allena il focus` to `Stop Procrastinazione: Tempo` / `Allena il focus`. The chosen phrase has a lower popularity estimate than the broad noun but has clearer problem-solving intent and lower difficulty. `allena il focus` previously scored 62/46 but returned brain-game apps, so it is a positioning/intent tradeoff, not evidence of a winning combined listing. The concise title needs natural Italian review; no full-title conversion or rank was measured. The older subtitle returned a popularity estimate of zero.

For Japan, `先延ばしをやめる` was 45/37 with procrastination/focus app results, while `作業タイマー` was 76/58 with timer results. The local draft now leads with the problem: `先延ばしをやめる: Tempo` / `集中力トレーニング`. The subtitle phrase previously scored 62/49 but returned brain games; it is kept as an explicit product-positioning bet and needs comparison against more focus-practice alternatives. The listing pair itself has not been tested.

Additional results include `uitstelgedrag` Netherlands 46/43 (mixed blocker/coach/timer), `procrastinare` Romania 45/29, `prokrastination` Czechia 61/55 (established focus apps), and `прокрастинация` Russia 48/37 (mixed results). Do not automatically use a single keyword as a name: compare natural problem-led and training-led pairs and country intent, and preserve the owner-approved US pair. The raw records remain in `appdrift-alternatives.jsonl`.

Additional exact-phrase checks: Netherlands `stop uitstelgedrag` 0/20 is at the measurement floor; Japan `先延ばしを防ぐ` 15/33 is lower than the selected `先延ばしをやめる` 45/37 and returned task/ADHD tools. Two Romanian action phrases returned HTTP 503 and remain unverified. Error is not zero popularity.

The follow-up found Netherlands `minder uitstellen` 0/20 (floor) and France `anti procrastination` 71/58 (habit/planner and anti-procrastination results). France's result has stronger estimated popularity but greater competition than the existing `stop à la procrastination` 44/34; do not assume it wins or that the pair's traffic is additive. The next request hit HTTP 429 with a 746-second Retry-After. More problem- and focus-led alternatives are queued for Brazil, Germany, Japan, the Netherlands, Romania, France, Italy and Spain.

### Scheduled batch: balanced alternatives

This batch used 15 requests total; 12 returned scores and three returned HTTP 503. Brazil `anti procrastinação` scored 0/24 and `parar de procrastinar` 9/24; France `vaincre procrastination` scored 0/20; Germany `stop prokrastination` scored 9/28; Romania `anti procrastinare` scored 0/40. Low scores are at or near the tool's measurement floor, not proof of zero demand. Romanian `învinge procrastinarea` and `scapă de amânare`, and Spain `dejar de posponer`, returned HTTP 503 and remain unverified.

For work-focus alternatives, Germany `konzentriert bleiben` scored 39/46 and returned focus timers, versus the selected `konzentriert arbeiten` 39/38; no clear reason to change the draft. Romania `concentrare muncă` scored 37/32, with timer/planner results, alongside the previously measured problem term `procrastinare` 45/29. France `concentration travail` scored 69/49, with established focus timers, versus its current title phrase `minuteur concentration` 66/55; test a natural French problem-led/training-led pair before changing the title. Italy `concentrazione lavoro` scored 64/49, with timer and task apps; its chosen problem-led title and training subtitle remain provisional. Brazil `foco e disciplina` scored 53/46, with habit and screen-time apps; Japan `先延ばし 克服` 14/32 returned procrastination and habit apps. These are phrase-level estimates, not predicted combined listing performance. No local listing was changed in this batch.

`locale-keyword-progress.csv` is a conservative per-locale coverage snapshot generated by `build_market_progress.py`. It shows exact saved phrase matches, not intent or fluency approval; 49 international locales remain pending balanced alternatives and keyword-field review. Two separate Romanian action phrases still need a 503 retry. The selected US draft stays unchanged. Continue the scheduled research, expanding the queue beyond a single candidate list.

### Scheduled batch: existing hidden-field phrases

The next bounded batch made 15 requests: 13 successful estimates and two HTTP 503 errors. The exact localized keywords were taken from the current draft fields, not assumed to be common searches:

| Country | Existing phrase | AppDrift popularity / difficulty | Intent or limitation |
|---|---|---:|---|
| Brazil | `surfar impulsos` | 1 / 20 | At the measurement floor; returned habits and craving apps. |
| France | `surfer les envies` | 0 / 20 | At the floor; one habit-oriented result. |
| Italy | `gestire impulsi` | 0 / 20 | At the floor; result relates to OCD/overthinking. |
| Spain | `surfear impulsos` | unverified | HTTP 503, not a zero score. |
| Japan | `衝動をやり過ごす` | 7 / 29 | Results concern smoking and gambling cessation; may not match Tempo's work-focus intent. |
| Brazil | `temporizador distração` | 8 / 25 | Low estimate; returned focus timers. |
| France | `minuteur distraction` | 53 / 40 | Relevant focus-timer results, including established competitors. |
| Italy | `timer distrazioni` | 53 / 40 | Results include blocker and study apps, so feature expectations may vary. |
| Spain | `temporizador distracción` | 29 / 30 | Returned focus/visual timers. |
| Japan | `気散り防止タイマー` | unverified | HTTP 503, not a zero score. |
| Brazil | `sequência de foco` | 45 / 31 | Results include habit/streak products and a game; mixed intent. |
| France | `série de focus` | 54 / 42 | Study/streak apps; mixed use cases. |
| Italy | `iniziare attività` | 4 / 22 | At or near the floor; returned activity/planning apps. |
| Spain | `racha de enfoque` | 47 / 36 | Habit and screen-time apps, so intent is mixed. |
| Japan | `作業開始` | 35 / 36 | Returned time-tracking apps; related but not a direct measurement of focus-training intent. |

No fields were changed: low estimates do not establish no searches, and no better native-language phrase has yet been scored for the affected markets. Urge surfing is a signature feature but literal translations and addiction-oriented results may attract a different audience. Research naturally used alternatives and compare their returned apps before replacing the phrase. All score values are proxies; do not infer actual search volume, rank, or conversion. The raw five-app results and timestamps are in `appdrift-alternatives.jsonl`; errors are in `appdrift-research-errors.jsonl`. Use the 503 retry option later rather than permanently classifying those phrases as unsupported.

### Scheduled batch: impulse and work-focus alternatives

The batch made 15 requests: 14 returned scores and `resistere agli impulsi` in Italy returned HTTP 503 (unverified). No listing was changed. These are exact-phrase popularity/difficulty estimates; top apps are intent clues, not proof of search volume or conversion.

| Market | Impulse-related alternatives | Work-focus alternative | Intent check |
|---|---|---|---|
| Brazil | `controle de impulsos` 51/44; `resistir impulsos` 11/27 | `foco no trabalho` 45/37 | Impulse results are dominated by spending-control or addiction apps; work-focus results are timers. |
| France | `contrôle des impulsions` 60/47; `gestion des impulsions` 19/24 | `rester concentré au travail` 0/20 | Impulse results include a screen-time blocker and budget apps; work phrase is at the measurement floor. |
| Italy | `controllo impulsi` 23/26; `resistere agli impulsi` HTTP 503 | `concentrazione sul lavoro` 31/38 | First impulse phrase returns mainly addiction/sexual-content apps; work phrase has a timer and workplace-health result. |
| Spain | `control de impulsos` 55/35; `resistir impulsos` 11/25 | `concentrarse en el trabajo` 35/40 | Impulse searches return spending, health and recovery tools; work phrase has a timer and psychology result. |
| Japan | `衝動 コントロール` 10/27; `衝動を抑える` 0/30 | `集中力 維持` 25/34 | Impulse results include self-control locks and spending; the work-focus phrase includes timers alongside other methods. |

The old literal urge-surfing translations had several near-floor estimates and some recovery intent, but the higher-scored replacements here often target a different problem. Retain the provisional fields while looking for naturally used interruption/return or focus-training phrases that fit the user-approved concept list and Tempo's features. Do not infer a zero score from the Italian 503. `appdrift-alternatives.jsonl` holds all five returned apps and timestamps; `appdrift-research-errors.jsonl` records the 503. Future batches should continue other countries and retry service errors later rather than repeatedly spending the allowance on the same five markets.

### Scheduled batch: Romania, Slovakia and Croatia

This batch made six requests: three successful estimates and three HTTP 503 responses. `Nu mai amâna`, the current Romanian subtitle, scored 68 popularity / 74 difficulty but returned ChatGPT, Instagram and Google Gemini as its first three results. Those generic results and the high difficulty make it an unreliable fit despite the headline estimate. Compare with the previously saved Romanian `procrastinare` 45/29 and `concentrare muncă` 37/32, and research natural complete problem-led title/subtitle pairs before editing. The full Romanian action phrases `stop procrastinare`, `învinge procrastinarea` and `scapă de amânare` have all returned HTTP 503 and remain unverified.

The current Slovak title phrase `Tréning sústredenia` scored 0/20 and returned reading/brain-game apps; the Croatian `Trening fokusa` scored 0/20 and returned brain games. A zero estimate is at the tool's measurement floor, not proof of no demand. The Slovak and Croatian subtitle lookups and Slovenian title lookup returned HTTP 503; the queue stopped after the latter two consecutive errors. Those entries are unverified, not zero-scored or permanently unsupported. Research native problem-led, focus-practice and work phrases when the service permits. No locale draft changed in this batch; `appdrift-market-results.jsonl` and `appdrift-research-errors.jsonl` retain timestamps and raw results.

### Scheduled batch: Slovak and Croatian problem terms

The next batch made four requests before stopping on two consecutive HTTP 503 responses. Slovak `prokrastinácia` scored 3 popularity / 20 difficulty, with task, wellbeing and habit apps in the results. Croatian `prokrastinacija` scored 1/20, with habit and study/focus apps. Both popularity estimates are near the tool's measurement floor; they do not establish zero demand and do not justify choosing a title by themselves. Slovenian `odlašanje` and Slovak `proti prokrastinácii` returned HTTP 503 and remain unverified; record 503 separately from an actual score. Further work-focus and problem variants remain in `research_alternatives.py`. No listing draft was changed. The 49 international locales remain pending balanced keyword/intent and wording reviews, and the next scheduled batch may continue using the saved queue without treating failed phrases as permanently unsupported.

### Scheduled batch: remaining Slovak/Croatian alternatives and locale coverage

Nine requests yielded four scores and five HTTP 503 responses; both queues were stopped after the second consecutive 503 in their respective runs. Croatian `odgađanje` was 2/20, Slovak `sústredená práca` 0/40, and Croatian `fokusirani rad` 0/20. All three are at or near AppDrift's measurement floor, not proof of no traffic. Croatian `odgađanje` returned blocker, task and habit apps; Slovak `sústredená práca` returned one focus-work app and Croatian `fokusirani rad` one study app. None alone supports changing a full listing.

The current Catalan name phrase `Entrena el focus`, checked in Spain, was 45/40; its first five results included dog-training and brain-game apps, indicating a weak search-intent match. The Catalan subtitle and Bangladesh name returned HTTP 503. Slovenian `prokrastinacija`, `zbrano delo` and the current subtitle also returned HTTP 503. These are unverified, not zero or unsupported; retry later. Catalan is an Apple localization sampled in the Spanish storefront, not a distinct country. No draft changed; country/phrase alternatives and hidden-field research remain outstanding. Raw scores and service errors are in the corresponding JSONL files.

### Scheduled batch: Catalan alternatives

Two Catalan problem-led candidates in the Spanish storefront, `deixar de procrastinar` and `evitar la procrastinació`, both returned HTTP 503. The batch stopped at the consecutive-service-error guard; neither phrase has a popularity or difficulty score, and neither should be called unsupported or assigned zero demand. Their attempts are recorded in `appdrift-research-errors.jsonl`. The other queued Catalan focus/work candidates remain untested, and the localized draft was not changed. The previous batches returned usable results for other phrases, so these two failures alone do not establish a persistent whole-service block; continue the scheduled research on untested candidates and retry failed phrases later.

### Scheduled batch: Mexico, French Canada and Korea

Fifteen AppDrift requests yielded 14 scores and one HTTP 503. Scores below are popularity/difficulty estimates for the named storefront and exact phrase, not guaranteed ranking, demand or conversion. These are preliminary comparisons of potential pairs; natural language, competitor intent, and localization still require review.

| Market | Problem-led candidates | Focus/deep-work candidates | Interpretation |
|---|---|---|---|
| Mexico | `stop procrastinación` 38/30; `vencer procrastinación` 1/20; `dejar de posponer` HTTP 503 | `concentración trabajo` 63/38; `trabajo profundo` 48/26 | The first problem phrase includes a blocker and a procrastination app; the second is at the measurement floor. `trabajo profundo` results include house/carpet cleaning, so its score is not a clean work-focus signal. `dejar de posponer` remains unverified, not zero. The current Mexico pair remains unchanged pending review of natural Spanish wording and more comparable focus alternatives. |
| Canada / fr-CA | `arrêter de procrastiner` 51/41; `anti procrastination` 70/42; `procrastination` 67/45 | `concentration travail` 62/49; `travail profond` 49/40 | French and English app results are mixed in the Canada-wide storefront. The anti-procrastination results include habits, and `travail profond` includes work/mobility services. These scores should not be read as French-Canadian search volume. |
| South Korea | `미루기 방지` 39/42; `할 일 미루기` 41/39 | `집중력 높이기` 6/29; `집중 유지` 39/37; `딥워크` 64/52 | Problem phrases return task/planning apps; focus-maintenance results include a blocker. `딥워크` returns focus tools but difficulty exceeds the rough new-app benchmark. |

Two local subtitle drafts were changed, not uploaded: fr-CA from `Stop à la procrastination` (27/22) to `Arrêter de procrastiner` (51/41), a more natural French problem phrase with higher estimated popularity but also higher difficulty; ko from `미루는 습관 멈추기` (0/20, at the floor) to `미루기 방지` (39/42), a concise prevention phrase whose results skew to task-planning apps. Both still need local-language and conversion review; combining them with the existing names has not been measured. Neither keyword field nor the approved US listing changed. Raw five-app results and timestamps are in `appdrift-alternatives.jsonl`; the Mexico error is in `appdrift-research-errors.jsonl`.

### Scheduled batch: Catalan focus/work and remaining locales

Four requests were made. In the Spanish storefront, Catalan `treball concentrat` scored 0 popularity / 20 difficulty and returned a single focus-work app. `entrenar la concentració` scored 0/20 and returned brain-training apps. Both estimates are at the tool's measurement floor, not proof of zero searches; their results do not justify replacing the Catalan listing. The Bengali subtitle and Urdu title then returned consecutive HTTP 503 errors, which were recorded separately and remain unverified. No listing was changed. Continue other untested locales and revisit failed phrases later; multiple 503s on particular non-English phrases do not establish that an entire country or locale is unsupported. Raw scores and error attempts are in the JSONL records.

### Scheduled batch: existing deep-work keywords across markets

Fifteen requests produced 12 scores and three HTTP 503 responses; no listing draft changed. Pakistan's current Urdu subtitle `ٹال مٹول روکیں` scored 23 popularity / 32 difficulty but returned unrelated mail, shopping and sports apps among the first five, so its estimate is not evidence of a good intent match. Both Gujarati name/subtitle attempts in India and Germany's `Impulse aushalten` returned HTTP 503 and remain unverified.

| Country | Existing exact deep-work phrase | Popularity / difficulty | Top-result intent |
|---|---|---:|---|
| Germany | `Deep Work` | 80 / 45 | Notes and focus-work apps; mixed but relevant examples. |
| Netherlands | `diep werk` | 29 / 39 | Focus timers. |
| Turkey | `derin çalışma` | 34 / 37 | Focus timer and AI learning; mixed. |
| Sweden | `djuparbete` | 12 / 25 | Focus and sleep sounds, timer, relaxation; mixed. |
| Finland | `syvä työ` | 18 / 21 | Focus timer and cleaning games; mixed. |
| Portugal | `trabalho profundo` | 31 / 26 | Cleaning games as well as a focus timer; mixed/wrong intent risk. |
| Indonesia | `kerja mendalam` | 5 / 22 | Focus/study timers; near the tool's measurement floor. |
| Saudi Arabia | `العمل العميق` | 26 / 29 | Focus timer and cleaning games; mixed/wrong intent risk. |
| Canada | `deep work` | 16 / 36 | Deep-work apps in the top three. |
| Australia | `deep work` | 91 / 49 | Deep-work apps in the top three; unusually high estimate. |
| UK | `deep work` | 45 / 44 | Deep-work apps in the top three. |

AppDrift estimates are not directly observed search counts or conversions. The 91/16/45 gap for the same phrase in English-language storefronts warrants caution, not a claim that Australian traffic is a particular multiple of Canada's. Retain the draft fields while testing locally natural problem/focus alternatives; these results alone do not demonstrate better keywords. Continue the saved queues next run, including eventual retries of 503s; preserve the US selection. The progress CSV records exact matched phrases but does not assert language, intent or outcome validation.

### Scheduled batch: Kannada and queued alternatives, 2026-11-12

Four requests returned HTTP 503; none returned keyword estimates and no HTTP 429 was received. The current Kannada name `ಗಮನ ತರಬೇತಿ` and subtitle `ಮುಂದೂಡುವುದು ನಿಲ್ಲಿಸಿ` remain unverified. The other two attempts were malformed Turkish phrases (`ertelemeyi b?rak` and `odaklanmay? ??ren`) because the shell corrupted Unicode input. Their 503s apply only to those malformed strings and say nothing about the intended Turkish phrases. The candidate queue has been corrected to `ertelemeyi bırak` and `odaklanmayı öğren`; those valid phrases have not been queried. All four errors remain in the error log for an honest account of requests. Each script stopped after two consecutive 503s; no further requests were made in this batch. Added Turkish, Polish, Swedish, Indonesian and Malay problem/focus hypotheses for future comparison, subject to natural wording and intent review. No listing changed. The service failures do not establish that these locales are unsupported, and the existing international research remains incomplete.

### Scheduled batch: Turkey, Poland and Sweden, 2026-11-12

Eight requests produced six estimates and two consecutive HTTP 503s, where the batch stopped. No HTTP 429 occurred. Exact phrase estimates below are popularity/difficulty, and returned app titles are clues to intent, not traffic or conversion measurements.

| Market | Phrase | Estimate | Returned-app intent |
|---|---|---:|---|
| Turkey | `odaklanmayı öğren` | 0/20 | Two screen-lock / quiz apps; floor estimate does not prove no demand. |
| Turkey | `odaklanma egzersizi` | 23/35 | Mostly cognitive and brain exercises, with one focus app among the first five. |
| Poland | `trening koncentracji` | 66/51 | Concentration games and brain training dominate; the estimated difficulty is above the rough new-app guideline. |
| Poland | `skupienie w pracy` | 14/27 | Break and focus timer apps; potentially relevant but estimated popularity is lower than the training phrase. |
| Sweden | `sluta prokrastinera` | 6/63 | One procrastination app; near-floor estimate and high reported difficulty make the apparent precision uncertain. |
| Sweden | `träna koncentration` | 13/23 | Brain-training and memory games dominate. |

Swedish `fokusera på arbetet` and Indonesian `mengatasi penundaan` returned HTTP 503 and remain unverified, not zero demand. The new evidence does not establish a stronger natural title/subtitle pair: brain-game results limit focus-training intent, and timer results alone do not settle problem-led positioning. No listing was changed. The remaining queue, other locales, hidden fields and retries still need research; keep the schedule active. Raw estimates and errors are in the JSONL files.

### Scheduled batch: Indonesian focus terms and Malayalam, 2026-11-12

Five requests returned two estimates and three HTTP 503s; no HTTP 429 was received. Indonesian `melatih fokus` scored 17 popularity / 30 difficulty, and its first five results include memory, number and other games, suggesting a weak focus-work intent match. `fokus bekerja` scored 35/29 and returned task and focus-timer apps; it is a plausible work-focus candidate, but the top results alone do not validate a title/subtitle pair or prove conversions. The previously checked `kerja mendalam` was 5/22 with focus/study timer results, while the problem-led `mengatasi penundaan` remains unverified after HTTP 503. Scores are estimates for exact phrases, not traffic to add together.

Malay `atasi sikap bertangguh` and both current Malayalam listing phrases (`ശ്രദ്ധാ പരിശീലനം` and `നീട്ടിവയ്ക്കൽ നിർത്തൂ`) returned HTTP 503. None has an estimate from these requests; they are neither zero demand nor established as unsupported. The alternative queue was exhausted after three requests; the separate listing queue stopped after consecutive Malayalam 503s. No listing changed. Expand the alternative queue and retry failures later; other locales, field candidates and local wording still need comparison. Raw responses and errors are saved in their JSONL files.

### Scheduled batch: Indonesian problem alternatives, 2026-11-12

Two AppDrift requests were made. Indonesian `mengatasi kebiasaan menunda` and `berhenti menunda pekerjaan` each returned HTTP 503; the script stopped after consecutive service errors. No HTTP 429 occurred and neither phrase received a popularity or difficulty estimate. Their wording and intent remain unverified; these errors do not prove zero demand or an unsupported market. Added further Indonesian, Malay, Norwegian, Danish and Finnish problem, focus-practice and work-focus hypotheses to the saved queue for later checking. No listing was changed. Previous batches have obtained scores between service errors, so the research is incomplete rather than permanently blocked; continue respecting the service guard and retry errors later.

### Scheduled batch: Southeast Asia and Nordic alternatives, 2026-11-12

Ten requests returned seven estimates and three HTTP 503s; no HTTP 429 occurred. Estimates are popularity/difficulty for exact phrases, not measured traffic or conversion.

| Market | Phrase | Estimate | Returned-app intent |
|---|---|---:|---|
| Indonesia | `latihan konsentrasi` | 58/36 | Brain training and cognitive tests, a weak match for work-focus training. |
| Malaysia | `fokus bekerja` | 11/28 | Three focus-timer apps; related but not proof of a superior listing. |
| Norway | `trene konsentrasjon` | 8/21 | Brain-training and memory games. |
| Norway | `konsentrert arbeid` | 10/42 | One focus timer; the small result set limits interpretation. |
| Denmark | `træn koncentration` | 34/30 | Mostly brain-training and reflex apps. |
| Denmark | `fokuseret arbejde` | 33/32 | Focus timers; compare problem-led wording before choosing a pair. |
| Finland | `keskittynyt työ` | 0/30 | Two focus-timer apps; the floor estimate is not proof of no searches. |

Malay `mengatasi tabiat bertangguh`, Danish `stop med at udsætte`, and Finnish `keskittymisen harjoittelu` returned HTTP 503 and remain unverified. The alternative queue is exhausted for now, not the research objective: expand natural problem-led and hidden-field candidates and revisit service failures later. The results do not justify a listing change without balanced local wording and intent comparisons. No draft changed; the US choice remains intact. Raw results and errors are saved in JSONL.

### Scheduled batch: Marathi listing phrases, 2026-11-12

Two AppDrift requests returned HTTP 503 for the Marathi draft name phrase `लक्ष प्रशिक्षण` and subtitle `टाळाटाळ थांबवा`; the batch stopped on consecutive service errors. No HTTP 429 occurred. Neither phrase has a popularity or difficulty estimate from these attempts; their intent and natural wording remain unverified and the errors do not establish that Marathi is unsupported. Both failures are recorded in `appdrift-research-errors.jsonl`. Added Vietnamese, Thai, Portuguese and Dutch problem-led and focus-practice hypotheses to the alternative queue, subject to later local wording and intent checks. No listing was changed. Although several Indic listing phrases have failed, other markets yielded scores in the preceding batch, so the wider objective is not blocked by a persistent whole-service failure. Continue the schedule, including future retries.

### Scheduled batch: Vietnamese, Thai and Portuguese alternatives, 2026-11-12

Seven AppDrift requests yielded four estimates and three HTTP 503s, stopping on two consecutive 503s; no HTTP 429 occurred. Exact-phrase popularity/difficulty estimates and top apps are indicators, not measured traffic or conversion.

| Market | Phrase | Estimate | Intent evidence |
|---|---|---:|---|
| Vietnam | `chống trì hoãn` | 22/30 | One digital detox app and unrelated games among the first three; mixed intent. |
| Vietnam | `vượt qua trì hoãn` | 0/20 | One focus app; at the measurement floor, not proof of zero searches. |
| Vietnam | `rèn luyện tập trung` | 33/42 | Memory and concentration games lead, so brain-game intent is a concern. |
| Thailand | `ทำงานอย่างมีสมาธิ` | 0/20 | One focus timer; floor estimate and small result set limit conclusions. |

Thai `ฝึกสมาธิในการทำงาน` and Portuguese `deixar de procrastinar` and `combater procrastinação` returned HTTP 503. These phrases remain unverified, not zero demand or evidence of unsupported locales. Natural wording and problem-led alternatives require further review before changing drafts; the Dutch and remaining candidates are still queued. No listing changed. Raw scores, top apps and errors are in the JSONL files.

### Scheduled batch: Portuguese and Dutch candidates, 2026-11-12

Three AppDrift requests produced one estimate and two consecutive HTTP 503s, where the batch stopped; no HTTP 429 occurred. Portugal `melhorar concentração` scored 29 popularity / 32 difficulty. Its first results include concentration training, binaural beats and a game, so intent is mixed and the score does not establish that it is a better listing phrase. Portuguese problem-led candidates `deixar de procrastinar` and `combater procrastinação` returned 503 in the previous batch, preventing a balanced comparison. Dutch `uitstelgedrag aanpakken` and `beter concentreren` returned HTTP 503 in this batch and remain unverified, not zero demand or evidence of unsupported markets. The remaining Dutch work-focus candidate is queued. Natural local wording, intent and title/subtitle pairing need review before editing; no listing changed. Raw estimates and failures are recorded in JSONL.

### Scheduled batch: Dutch and Odia phrases, 2026-11-12

Three requests returned HTTP 503: Dutch `geconcentreerd werken` and the Odia draft name `ଧ୍ୟାନ ଅଭ୍ୟାସ` and subtitle `କାମ ଟାଳିବା ବନ୍ଦ`. No HTTP 429 occurred and none of these requests produced estimates. They remain unverified, not zero-demand or proven unsupported. The second script reset its consecutive-error counter after the first script exhausted its queue, so a third request was inadvertently made after two consecutive 503s across commands. Future runs must count consecutive 503s across the whole batch and stop after two, even when switching scripts. No listing changed. The wider service is not consistently blocked: preceding runs obtained estimates for other phrases, while these and earlier errors need later retries. Raw failures are saved in the error log.

### Scheduled batch: Punjabi listing phrases, 2026-11-12

Two requests returned HTTP 503 for the Punjabi draft name phrase `ਧਿਆਨ ਸਿਖਲਾਈ` and subtitle `ਟਾਲਮਟੋਲ ਰੋਕੋ`, and the batch stopped on the two consecutive errors. No HTTP 429 occurred. These phrases have no estimates from this batch and remain unverified; a 503 is neither zero demand nor proof that Punjabi is unsupported. No listing changed. Punjabi and other Indic drafts have service gaps; retry the exact phrases later and continue researching alternative markets. The previous Dutch/Odia batch also had no successful response, but the batch before it returned a Portuguese score and the prior Vietnam/Thailand batch returned four scores, so a persistent whole-service block is not yet established. Raw errors are saved in JSONL; balanced candidate and hidden-field research remains incomplete.

### Scheduled batch: problem and focus alternatives in four markets, 2026-11-12

Eleven requests produced eight estimates and three HTTP 503s, with no HTTP 429. Estimates are exact-phrase popularity/difficulty, not traffic or conversion; wording remains subject to local review.

| Market | Phrase | Estimate | Returned-app intent |
|---|---|---:|---|
| Italy | `smettere di procrastinare` | 0/20 | One procrastination app; floor estimate is not proof of zero searches. |
| Italy | `lavorare concentrati` | 64/50 | Focus timers and tasks, including established competitors. |
| Italy | `allenare la concentrazione` | 52/38 | Memory and brain games dominate. |
| Spain | `concentrarse trabajando` | 49/38 | Tasks and focus apps, with some mixed results. |
| Spain | `entrenar la concentración` | 51/48 | Memory and brain-training games dominate. |
| France | `travailler concentré` | 14/26 | Study music, sound and timers; mixed intent. |
| France | `entraîner sa concentration` | 0/20 | One timing app; floor estimate. |
| Germany | `konzentriert arbeiten lernen` | 39/38 | Focus-timer apps; same scores as previously measured `konzentriert arbeiten`, not evidence of a better full pair. |

Spanish `evitar procrastinar`, French `éviter de procrastiner` and German `aufschieben vermeiden` returned HTTP 503 and remain unverified. Italy's existing problem-led phrase `stop procrastinazione` was previously 47/27; the new work-focus result warrants further pair comparison but does not establish that the current draft should change. The stronger training estimates in Italy and Spain predominantly return brain games. No listing changed. Results and errors are retained in JSONL; the recent successful requests show that the whole service is not persistently blocked, although numerous phrase-specific gaps remain.

### Scheduled batch: Tamil listing phrases, 2026-11-12

Two requests returned HTTP 503 for the Tamil draft name phrase `கவனப் பயிற்சி` and subtitle `தள்ளிப்போடுவதை நிறுத்து`; the batch stopped after these consecutive errors. No HTTP 429 occurred. Both phrases remain unverified and must not be assigned zero demand or treated as unsupported on this basis. Raw errors are in `appdrift-research-errors.jsonl`. Several Indic listing phrases have failed, but the immediately preceding batch produced eight usable results in other markets, so the evidence does not establish a persistent whole-service block. No listing changed. Continue balanced market and hidden-field research, and retry failed phrases later.

### Scheduled batch: Telugu listing phrases, 2026-11-12

Two AppDrift requests returned HTTP 503 for the Telugu draft name phrase `ఏకాగ్రత శిక్షణ` and subtitle `వాయిదా వేయడం ఆపండి`, stopping the batch after consecutive errors. No HTTP 429 occurred. Both remain unverified; 503 is not zero demand and does not prove the locale unsupported. The raw errors are saved in JSONL. Indic-script listing queries have repeatedly failed across separate runs and represent a continuing service limitation, but these particular phrases have only one attempt and other-market queries recently succeeded. Schedule an eventual retry of exact phrases alongside continuing other work; do not classify these locales as permanently unsupported from first attempts. No listing changed.

### Scheduled batch: retries in Indonesia and Sweden, 2026-11-12

Two requests retried earlier failures: Indonesian `berhenti menunda` and Swedish `sluta skjuta upp` both returned HTTP 503, stopping the batch after consecutive errors. No HTTP 429 occurred. These exact phrases have now received five and three recorded 503 attempts respectively across multiple batches; neither has a usable estimate. This is a repeated phrase-level service limitation, not evidence of zero demand or proof that a whole locale is unsupported. Do not repeatedly consume batches retrying the same first failures: expand other unresolved market and hidden-field candidates and use targeted, spaced retries of failed phrases. Other markets returned eight valid scores two batches before these retries, so the overall research is not exclusively blocked by this failure. No listing changed; raw attempts are recorded in the error JSONL.

### Scheduled batch: existing hidden-field phrases, 2026-11-12

Fifteen requests returned 11 estimates and four HTTP 503s; no HTTP 429 occurred. These are exact-phrase popularity/difficulty estimates, not measured traffic or conversion. Existing phrases were checked to assess intent, not assumed to be common searches.

| Market | Phrase | Estimate | Top-result interpretation |
|---|---|---:|---|
| Korea | `작업 시작` | 22/35 | Dispatch and workplace safety apps plus a procrastination app; mixed. |
| Turkey | `işe başlama` | 39/31 | Unrelated or mixed results. |
| Netherlands | `taak starten` | 76/45 | YouTube, Instagram and Facebook lead; poor intent despite high score. |
| Sweden | `komma igång` | 12/47 | One result; small sample and ambiguous wording. |
| Korea | `작업 세션` | 25/30 | Focus timer, goal management and workplace software; mixed. |
| Turkey | `odak serisi` | 0/20 | Timer and habit apps; floor estimate, not proof of no demand. |
| Poland | `seria skupienia` | 1/20 | Study timer and routine apps; near floor. |
| Netherlands | `focusreeks` | 36/33 | Habit tracker and number puzzles; mixed intent. |
| Indonesia | `streak fokus` | 43/35 | Habit tracking and brain games; mixed intent. |
| Sweden | `fokusserie` | 22/25 | Sudoku, habit and focus apps; mixed intent. |
| Italy | `serie focus` | 77/59 | Player, streaming and browser apps; wrong or unclear intent and high difficulty. |

Polish `początek zadania`, Indonesian `memulai tugas`, and Finnish `tehtävän aloittaminen` and `keskittymisputki` returned HTTP 503 and remain unverified, not zero demand. Strong numerical scores for generic phrases with unrelated results do not justify keeping or replacing them by themselves. Look for natural product-relevant alternatives and compare them before changing the keyword fields. No listing changed. Raw top apps and errors are retained in JSONL; this batch shows the service is still returning useful data despite phrase-specific failures.

### Scheduled batch: alternatives to hidden-field phrases, 2026-11-12

Fifteen AppDrift requests yielded 12 estimates and three HTTP 503s; no HTTP 429 occurred. Scores are exact-phrase popularity/difficulty estimates, not traffic or conversion. These hypotheses need local wording review and comparison with the complete keyword field.

| Market | Candidate | Estimate | Returned-app intent |
|---|---|---:|---|
| Netherlands | `beginnen met werken` | 32/30 | Language-learning apps lead; weak intent. |
| Netherlands | `focus gewoonte` | 60/50 | Screen-time blockers and task planner; related but feature expectations differ. |
| Netherlands | `focus behouden` | 0/20 | One planner result; floor estimate. |
| Italy | `abitudine concentrazione` | 63/48 | Task planner, life coach and focus timer; mixed. |
| Italy | `iniziare a lavorare` | 37/54 | Driver, testing and time-calculation apps; weak intent. |
| Turkey | `odaklanma alışkanlığı` | 0/20 | One habit app; floor estimate. |
| Turkey | `işe odaklanma` | 47/41 | Focus and Pomodoro apps; promising work-focus intent. |
| Korea | `집중 습관` | 61/52 | App blocker, study timer and habit apps; mixed feature expectations. |
| Korea | `집중력 유지` | 36/31 | Study timer, blocker and unrelated results; mixed. |
| Korea | `일 시작하기` | 41/36 | Language, journal and habit apps; mixed. |
| Indonesia | `kebiasaan fokus` | 48/37 | Habit trackers and screen-time blocker; mixed. |
| Sweden | `behålla fokus` | 28/29 | App blocker, focused browsing and break timer; mixed. |

Italian `mantenere la concentrazione`, Turkish `dikkat dağılımını önleme` and Indonesian `menjaga fokus` returned HTTP 503, and remain unverified rather than zero demand. For Turkish, `işe odaklanma` has a clearer focus-work result set than existing `işe başlama` (39/31, mostly unrelated), but natural phrasing and the entire field still require review before replacing it. No listing changed. The floor scores do not prove zero searches; raw results and errors are saved in JSONL.

### Scheduled batch: Polish problem alternatives and Turkish field constraint, 2026-11-12

Two requests returned HTTP 503 for `walka z prokrastynacją` and `przestań prokrastynować` in Poland; the batch stopped after consecutive service errors. No HTTP 429 occurred. Neither has an estimate from these attempts, and both remain unverified rather than zero-demand. Further Polish, Hungarian, Czech and Romanian hypotheses have been queued for later checks. Separately, reviewing the Turkish field found that directly replacing `işe başlama` with the previously researched `işe odaklanma` would increase the field from 100 to 102 characters. The latter has a clearer focus-work result set, but cannot be inserted without selecting and justifying a further trim. No listing was changed. The service has produced scores in other recent batches; continue research and retry failures later. Raw errors are retained in JSONL.

### Scheduled batch: Polish, Hungarian and Czech alternatives, 2026-11-12

Five requests returned two estimates and three HTTP 503s; the last two failures were consecutive and stopped the batch. No HTTP 429 occurred. Poland `skupienie na pracy` scored 0 popularity / 20 difficulty, with one study-music app returned. Hungary `koncentráció fejlesztése` scored 0/20 with one app, Headzone. Both estimates are at AppDrift's measurement floor, not proof of zero searches; the small and indirect result sets provide weak intent evidence and do not establish better title pairs. Hungarian `halogatás leküzdése` and Czech `přestat prokrastinovat` and `proti odkládání` returned HTTP 503 and remain unverified. No listing was changed. Remaining Czech and Romanian work-focus and problem candidates are queued; natural language, hidden fields and later retries remain outstanding. Raw scores and failures are saved in JSONL.

### Scheduled batch: Czech work-focus and Romanian problem alternatives, 2026-11-12

Three AppDrift requests produced one estimate and two consecutive HTTP 503s; the batch stopped after the errors. No HTTP 429 occurred. Czech `soustředění při práci` scored 0 popularity / 20 difficulty and returned two Pomodoro timers. The score is at the measurement floor rather than proof of zero demand; two timer results do not establish a superior title pair, particularly while Czech problem-led alternatives remain unverified. Romanian `învinge amânarea` and `nu mai procrastina` returned HTTP 503 and remain unverified, not zero-demand. Multiple Romanian action phrases have now encountered errors, while previously measured `procrastinare` 45/29 and `concentrare muncă` 37/32 offer preliminary comparison only. No listing changed. Continue queued alternatives, hidden-field review and spaced retries; raw results and errors are recorded in JSONL.

### Scheduled batch: Romanian and Greek alternatives, 2026-11-12

Two requests returned HTTP 503: Romanian `antrenarea concentrării` and Greek `αντιμετώπιση αναβλητικότητας`. The batch stopped after these consecutive errors across two script invocations; no HTTP 429 occurred. Neither phrase has an estimate from these attempts; both remain unverified rather than zero-demand or unsupported. Additional Greek, Hungarian, Polish, Czech and Romanian work-focus and problem-led hypotheses were queued for future checks, subject to natural wording and intent review. No listing changed. Recent runs have returned some estimates between phrase-specific errors, so research remains incomplete rather than establishing a whole-service block. Raw errors are in JSONL.

### Scheduled batch: Greek, Hungarian, Polish and Czech candidates, 2026-11-12

Four requests yielded two estimates and two consecutive HTTP 503s, which stopped the batch; no HTTP 429 occurred. Greek `συγκέντρωση στην εργασία` scored 0 popularity / 20 difficulty and returned one study-music app. Hungarian `fókuszált munka` scored 0/40 and returned one focus timer. Both estimates are at the measurement floor, not proof of zero demand; the single returned apps are insufficient to establish stronger title pairs. Polish `prokrastynacja jak pokonać` and Czech `zlepšení soustředění` returned HTTP 503 and remain unverified. Natural wording, problem-led alternatives and hidden keyword-field comparisons still need review. No listing changed; raw scores and errors are saved in JSONL.

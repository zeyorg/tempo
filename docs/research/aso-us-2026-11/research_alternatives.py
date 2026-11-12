"""Query candidate phrases in five priority storefronts; stop on first 429."""
import datetime
import json
import os
from pathlib import Path
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
PATH = Path(__file__).parent / 'appdrift-alternatives.jsonl'
# Candidate ideas: not confirmed searches until checked; top results are inspected for intent.
CANDIDATES = [
 # From AppDrift's saved ranking results: localized titles of adjacent apps.
 ('es', 'deja de posponer'), ('jp', '先延ばし防止'), ('fr', 'minuteur concentration'),
 ('de', 'fokus timer'), ('br', 'timer concentração'),
 ('de', 'fokus timer'), ('fr', 'minuteur concentration'), ('es', 'temporizador concentración'),
 ('br', 'temporizador foco'), ('jp', '集中タイマー'),
 ('de', 'konzentration timer'), ('fr', 'timer concentration'), ('es', 'temporizador enfoque'),
 ('br', 'timer concentração'), ('jp', '集中力 タイマー'),
 ('de', 'prokrastination'), ('fr', 'procrastination'), ('es', 'procrastinación'),
 ('br', 'procrastinação'), ('jp', '先延ばし防止'),
 ('de', 'aufschieberitis'), ('fr', 'travail profond'), ('es', 'trabajo profundo'),
 ('br', 'trabalho profundo'), ('jp', '先延ばし'),
 ('de', 'fokus arbeit'), ('fr', 'minuteur travail'), ('es', 'timer estudio'),
 ('br', 'foco estudos'), ('jp', '勉強タイマー'),
 ('de', 'fokus training'), ('fr', 'focus travail'), ('es', 'temporizador productividad'),
 ('br', 'timer produtividade'), ('jp', '作業タイマー'),
 # Additional readable variants after the first comparison, prioritizing uncertain German and Japanese titles.
 ('de', 'fokussiert arbeiten'), ('jp', '集中 作業'), ('de', 'konzentriert arbeiten'),
 ('jp', '作業に集中'), ('de', 'fokus arbeit timer'), ('jp', '仕事 集中 タイマー'),
 ('br', 'vencer a procrastinação'), ('de', 'prokrastination überwinden'),
 ('fr', 'arrêter procrastination'), ('es', 'vencer procrastinación'),
 # Additional markets whose current title or subtitle has poor intent or a floor estimate.
 ('it', 'vincere la procrastinazione'), ('nl', 'stop met uitstellen'), ('kr', '미루기 극복하기'),
 ('it', 'timer concentrazione'), ('nl', 'concentratie timer'), ('kr', '집중 타이머'),
 ('it', 'timer produttività'), ('nl', 'focus timer'), ('kr', '공부 타이머'),
 ('tw', '專注計時器'), ('cn', '专注计时器'),
 ('id', 'timer fokus'), ('sa', 'مؤقت التركيز'), ('id', 'berhenti menunda'), ('sa', 'التغلب على التسويف'),
 # Recent markets: compare timer intent and procrastination language to floor-scored drafts.
 ('tr', 'odak zamanlayıcı'), ('pl', 'zegar skupienia'), ('se', 'fokus timer'),
 ('no', 'fokus timer'), ('dk', 'fokus timer'), ('fi', 'keskittymisajastin'),
 ('pt', 'temporizador foco'), ('tr', 'erteleme'), ('pl', 'pokonaj prokrastynację'),
 ('se', 'sluta skjuta upp'), ('no', 'prokrastinering'), ('dk', 'overspringshandlinger'),
 ('fi', 'ajanhallinta'), ('pt', 'procrastinação'),
 ('th', 'ตัวจับเวลาโฟกัส'), ('vn', 'hẹn giờ tập trung'), ('my', 'pemasa fokus'),
 ('th', 'ตัวจับเวลาทำงาน'), ('vn', 'đồng hồ tập trung'), ('my', 'berhenti bertangguh'),
 ('ua', 'таймер концентрації'), ('ru', 'таймер концентрации'), ('gr', 'χρονόμετρο εστίασης'),
 ('il', 'טיימר ריכוז'), ('cz', 'časovač soustředění'), ('hu', 'fókusz időzítő'),
 ('ro', 'cronometru concentrare'), ('ua', 'прокрастинація'), ('ru', 'прокрастинация'),
 ('gr', 'αναβλητικότητα'), ('il', 'דחיינות'), ('cz', 'prokrastinace'),
 ('hu', 'halogatás'), ('ro', 'procrastinare'),
 # Balanced positioning review: procrastination/problem language and focus practice,
 # not only timer descriptors. These are hypotheses until results are inspected.
 ('de', 'gegen prokrastination'), ('fr', 'vaincre la procrastination'),
 ('es', 'anti procrastinación'), ('br', 'superar procrastinação'), ('jp', '先延ばしを克服'),
 ('de', 'prokrastination hilfe'), ('fr', 'arrêter de procrastiner'),
 ('es', 'dejar de procrastinar'), ('br', 'acabar com a procrastinação'), ('jp', '先延ばしをやめる'),
 ('de', 'fokus verbessern'), ('fr', 'rester concentré'),
 ('es', 'mejorar concentración'), ('br', 'melhorar foco'), ('jp', '集中力を高める'),
 ('it', 'procrastinazione'), ('nl', 'uitstelgedrag'), ('kr', '미루는 습관'),
 ('pt', 'procrastinação'), ('tr', 'ertelemeyi yen'),
 ('ro', 'stop procrastinare'), ('nl', 'stop uitstelgedrag'), ('ro', 'scapă de procrastinare'),
 ('it', 'stop procrastinazione'), ('jp', '先延ばしを防ぐ'),
 ('nl', 'minder uitstellen'), ('ro', 'procrastinare'), ('fr', 'anti procrastination'),
 ('br', 'anti procrastinação'), ('de', 'konzentriert bleiben'), ('jp', '先延ばし 克服'),
 ('nl', 'focus verbeteren'), ('ro', 'concentrare muncă'), ('fr', 'concentration travail'),
 ('br', 'foco e disciplina'), ('it', 'concentrazione lavoro'), ('es', 'dejar de posponer'),
 # Problem-led phrases to compare with the training and work-focus candidates.
 ('br', 'parar de procrastinar'), ('fr', 'vaincre procrastination'),
 ('de', 'stop prokrastination'), ('ro', 'învinge procrastinarea'),
 ('ro', 'anti procrastinare'), ('ro', 'scapă de amânare'),
 # Exact, currently used hidden-field phrases; check demand and returned-app intent.
 ('br', 'surfar impulsos'), ('fr', 'surfer les envies'), ('it', 'gestire impulsi'),
 ('es', 'surfear impulsos'), ('jp', '衝動をやり過ごす'),
 ('br', 'temporizador distração'), ('fr', 'minuteur distraction'), ('it', 'timer distrazioni'),
 ('es', 'temporizador distracción'), ('jp', '気散り防止タイマー'),
 ('br', 'sequência de foco'), ('fr', 'série de focus'), ('it', 'iniziare attività'),
 ('es', 'racha de enfoque'), ('jp', '作業開始'),
 # Candidate alternatives to weak urge-surfing translations; hypotheses until checked.
 ('br', 'controle de impulsos'), ('fr', 'contrôle des impulsions'), ('it', 'controllo impulsi'),
 ('es', 'control de impulsos'), ('jp', '衝動 コントロール'),
 ('br', 'resistir impulsos'), ('fr', 'gestion des impulsions'), ('it', 'resistere agli impulsi'),
 ('es', 'resistir impulsos'), ('jp', '衝動を抑える'),
 ('br', 'foco no trabalho'), ('fr', 'rester concentré au travail'), ('it', 'concentrazione sul lavoro'),
 ('es', 'concentrarse en el trabajo'), ('jp', '集中力 維持'),
 # Slovakia, Croatia and Slovenia: problem and work-focus hypotheses, not validated searches.
 ('sk', 'prokrastinácia'), ('hr', 'prokrastinacija'), ('si', 'odlašanje'),
 ('sk', 'proti prokrastinácii'), ('hr', 'odgađanje'), ('si', 'prokrastinacija'),
 ('sk', 'sústredená práca'), ('hr', 'fokusirani rad'), ('si', 'zbrano delo'),
 # Catalan localization, sampled in Spain: problem-led and focus/work candidates.
 ('es', 'deixar de procrastinar'), ('es', 'evitar la procrastinació'),
 ('es', 'treball concentrat'), ('es', 'entrenar la concentració'),
 # Mexico, French Canada and Korea: balance problem, focus and deep-work hypotheses.
 ('mx', 'stop procrastinación'), ('ca', 'procrastination'), ('kr', '미루기 방지'),
 ('mx', 'concentración trabajo'), ('ca', 'concentration travail'), ('kr', '집중력 높이기'),
 ('mx', 'vencer procrastinación'), ('ca', 'arrêter de procrastiner'), ('kr', '집중 유지'),
 ('mx', 'dejar de posponer'), ('ca', 'anti procrastination'), ('kr', '할 일 미루기'),
 ('mx', 'trabajo profundo'), ('ca', 'travail profond'), ('kr', '딥워크'),
 # Additional problem-led and focus-practice hypotheses; exact wording and intent require review.
 ('tr', 'ertelemeyi bırak'), ('tr', 'odaklanmayı öğren'), ('tr', 'odaklanma egzersizi'),
 ('pl', 'przestań odkładać'), ('pl', 'trening koncentracji'), ('pl', 'skupienie w pracy'),
 ('se', 'sluta prokrastinera'), ('se', 'träna koncentration'), ('se', 'fokusera på arbetet'),
 ('id', 'mengatasi penundaan'), ('id', 'melatih fokus'), ('id', 'fokus bekerja'),
 ('my', 'atasi sikap bertangguh'),
 # Further problem and focus-practice hypotheses; local usage and intent remain unverified.
 ('id', 'mengatasi kebiasaan menunda'), ('id', 'berhenti menunda pekerjaan'),
 ('id', 'latihan konsentrasi'), ('my', 'mengatasi tabiat bertangguh'),
 ('my', 'latihan fokus'), ('my', 'fokus bekerja'),
 ('no', 'slutt å utsette'), ('no', 'trene konsentrasjon'), ('no', 'konsentrert arbeid'),
 ('dk', 'stop med at udsætte'), ('dk', 'træn koncentration'), ('dk', 'fokuseret arbejde'),
 ('fi', 'lopeta vitkuttelu'), ('fi', 'keskittymisen harjoittelu'), ('fi', 'keskittynyt työ'),
 # Additional problem and work-focus hypotheses for later comparison.
 ('vn', 'chống trì hoãn'), ('vn', 'vượt qua trì hoãn'), ('vn', 'rèn luyện tập trung'),
 ('th', 'เลิกผัดวันประกันพรุ่ง'), ('th', 'ฝึกสมาธิในการทำงาน'), ('th', 'ทำงานอย่างมีสมาธิ'),
 ('pt', 'deixar de procrastinar'), ('pt', 'combater procrastinação'), ('pt', 'melhorar concentração'),
 ('nl', 'uitstelgedrag aanpakken'), ('nl', 'beter concentreren'), ('nl', 'geconcentreerd werken'),
 # More focus-work and procrastination hypotheses for localized comparison.
 ('it', 'smettere di procrastinare'), ('it', 'lavorare concentrati'), ('it', 'allenare la concentrazione'),
 ('es', 'evitar procrastinar'), ('es', 'concentrarse trabajando'), ('es', 'entrenar la concentración'),
 ('fr', 'éviter de procrastiner'), ('fr', 'travailler concentré'), ('fr', 'entraîner sa concentration'),
 ('de', 'aufschieben vermeiden'), ('de', 'fokus trainieren'), ('de', 'konzentriert arbeiten lernen'),
 # Exact existing hidden-field phrases; scores and intent are not yet established.
 ('kr', '작업 시작'), ('tr', 'işe başlama'), ('pl', 'początek zadania'),
 ('nl', 'taak starten'), ('id', 'memulai tugas'), ('se', 'komma igång'),
 ('fi', 'tehtävän aloittaminen'), ('kr', '작업 세션'), ('tr', 'odak serisi'),
 ('pl', 'seria skupienia'), ('nl', 'focusreeks'), ('id', 'streak fokus'),
 ('se', 'fokusserie'), ('fi', 'keskittymisputki'), ('it', 'serie focus'),
 # Natural task-start and focus-habit alternatives for weak hidden-field terms.
 ('nl', 'beginnen met werken'), ('nl', 'focus gewoonte'), ('nl', 'focus behouden'),
 ('it', 'abitudine concentrazione'), ('it', 'mantenere la concentrazione'), ('it', 'iniziare a lavorare'),
 ('tr', 'odaklanma alışkanlığı'), ('tr', 'işe odaklanma'), ('tr', 'dikkat dağılımını önleme'),
 ('kr', '집중 습관'), ('kr', '집중력 유지'), ('kr', '일 시작하기'),
 ('id', 'kebiasaan fokus'), ('id', 'menjaga fokus'), ('se', 'behålla fokus'),
 # Problem and work-focus comparisons for additional European storefronts.
 ('pl', 'walka z prokrastynacją'), ('pl', 'przestań prokrastynować'), ('pl', 'skupienie na pracy'),
 ('hu', 'halogatás leküzdése'), ('hu', 'hagyd abba a halogatást'), ('hu', 'koncentráció fejlesztése'),
 ('cz', 'přestat prokrastinovat'), ('cz', 'proti odkládání'), ('cz', 'soustředění při práci'),
 ('ro', 'învinge amânarea'), ('ro', 'nu mai procrastina'), ('ro', 'antrenarea concentrării'),
 # Additional local work-focus and problem-led hypotheses for comparison.
 ('gr', 'αντιμετώπιση αναβλητικότητας'), ('gr', 'συγκέντρωση στην εργασία'),
 ('hu', 'fókuszált munka'), ('pl', 'prokrastynacja jak pokonać'),
 ('cz', 'zlepšení soustředění'), ('ro', 'concentrează te la muncă'),
 # Current hidden-field deep-work / attention concepts in less-reviewed storefronts.
 ('de', 'Deep Work'), ('nl', 'diep werk'), ('tr', 'derin çalışma'),
 ('se', 'djuparbete'), ('fi', 'syvä työ'), ('pt', 'trabalho profundo'),
 ('id', 'kerja mendalam'), ('sa', 'العمل العميق'), ('ca', 'deep work'),
 ('au', 'deep work'), ('gb', 'deep work'), ('de', 'Impulse aushalten'),
]
done = set()
if PATH.exists():
    for line in PATH.read_text(encoding='utf-8').splitlines():
        row = json.loads(line)
        done.add((row['country'], row['keyword'].casefold()))
market_results = PATH.parent / 'appdrift-market-results.jsonl'
if market_results.exists():
    for line in market_results.read_text(encoding='utf-8').splitlines():
        row = json.loads(line)
        done.add((row['country'], row['keyword'].casefold()))
if os.environ.get('APPDRIFT_SKIP_503') == '1':
    errors = PATH.parent / 'appdrift-research-errors.jsonl'
    if errors.exists():
        for line in errors.read_text(encoding='utf-8').splitlines():
            row = json.loads(line)
            if row.get('status') == 503:
                done.add((row['country'], row['keyword'].casefold()))
limit = int(sys.argv[1]) if len(sys.argv) > 1 else 10
count = 0
attempts = 0
consecutive_unavailable = 0
for country, keyword in CANDIDATES:
    if (country, keyword.casefold()) in done:
        continue
    url = 'https://appdrift-backend-1fabfc95f592.herokuapp.com/public/keyword-difficulty/check?' + urlencode({'keyword': keyword, 'platform': 'ios', 'country': country})
    if attempts >= limit:
        print('Batch request limit reached; results saved.')
        sys.exit(0)
    attempts += 1
    try:
        with urlopen(url, timeout=20) as response:
            response_data = json.load(response)
        d = response_data.get('data')
        if not isinstance(d, dict) or not isinstance(d.get('popularity'), (int, float)) or not isinstance(d.get('difficulty'), (int, float)):
            print(f'Stopped: unusable response for {country}/{keyword}.')
            sys.exit(1)
    except HTTPError as exc:
        if exc.code == 503:
            consecutive_unavailable += 1
            with (PATH.parent / 'appdrift-research-errors.jsonl').open('a', encoding='utf-8') as output:
                output.write(json.dumps({'queried_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                                         'country': country, 'keyword': keyword, 'status': 503}, ensure_ascii=False) + '\n')
            print(f'Unavailable: HTTP 503 for {country}/{keyword}; recorded for later.', flush=True)
            if consecutive_unavailable < 2:
                continue
            print('Stopped after two consecutive 503 responses.')
            sys.exit(1)
        retry_after = exc.headers.get('Retry-After')
        print(f'Stopped: HTTP {exc.code} for {country}/{keyword}; Retry-After={retry_after}; no retries in this run.')
        sys.exit(1)
    except (URLError, TimeoutError, ValueError) as exc:
        print(f'Stopped: {type(exc).__name__}: {exc}')
        sys.exit(1)
    row = {'queried_at': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'country': country,
           'keyword': keyword, 'popularity': d['popularity'], 'difficulty': d['difficulty'],
           'result_count': d.get('resultCount'), 'measured_at': d.get('measuredAt'), 'freshness': d.get('freshness'),
           'top_apps': [{'title': a.get('title'), 'reviews': a.get('reviews')} for a in d.get('topApps', [])[:5]]}
    consecutive_unavailable = 0
    with PATH.open('a', encoding='utf-8') as output:
        output.write(json.dumps(row, ensure_ascii=False) + '\n')
    done.add((country, keyword.casefold()))
    print(f'{country} | {keyword} | {d["popularity"]} | {d["difficulty"]} | ' + '; '.join(a['title'] or '' for a in row['top_apps'][:3]), flush=True)
    count += 1
    if attempts >= limit:
        print('Batch limit reached; results saved.')
        sys.exit(0)
print('Candidate queue exhausted.')

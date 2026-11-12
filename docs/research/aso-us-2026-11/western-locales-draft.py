from pathlib import Path

base = Path(__file__).parent / 'fastlane' / 'metadata'
us = base / 'en-US'
en_desc = (us / 'description.txt').read_text(encoding='utf-8')
en_promo = (us / 'promotional_text.txt').read_text(encoding='utf-8')

es = '''Tempo es un entrenador de concentración para quienes saben planificar tareas difíciles, pero les cuesta continuar cuando aparece la incomodidad.

La mayoría de las apps de concentración cuentan el tiempo. Tempo cuenta el regreso.

Una rep es un bloque de trabajo concentrado. Un impulso es la tentación de interrumpirlo, y no es un fracaso. Una vía de escape es aquello a lo que acudirías: el teléfono, una pestaña o la nevera. Ponerle nombre ayuda a evitarla. Cuando aparece un impulso, Tempo te ayuda a surfearlo y cuenta el momento en que vuelves.

Cada rep terminada se registra como Limpia, Regresaste o Escape:
- Limpia: terminaste la rep sin impulsos ni vías de escape.
- Regresaste: volviste a concentrarte. Eso también cuenta como una victoria.
- Escape: la rep terminó en una escapada.

Tempo recompensa el regreso, no un historial perfecto.

QUÉ PUEDES HACER
- Iniciar una rep con un temporizador claro y tranquilo.
- Iniciar una Rep rápida con un toque, sin configurar nada.
- Surfear un impulso en lugar de abandonar al instante.
- Nombrar tus vías de escape y ver cuáles te atraen más.
- Consultar tu Tanque de concentración, tu capacidad diaria de concentración.
- Crear una racha con reps honestas.
- Revisar impulsos, regresos y tus mejores momentos de concentración en Analíticas.

Tempo es tranquilo por diseño. Sin avergonzarte por romper una racha ni gamificación ruidosa. Registra la rep, observa qué pasó y prueba la siguiente.

PREMIUM
Tempo se descarga gratis. Premium es una suscripción opcional con renovación automática que desbloquea análisis más detallados: tendencias de regreso, patrones de impulsos, récords y exportación del historial de reps. El pago se carga a tu cuenta de Apple y la suscripción se renueva salvo que la canceles al menos 24 hours antes del final del período. Puedes cancelarla en cualquier momento en los ajustes de tu cuenta de Apple. Eliminar la app no cancela una suscripción.

Tempo es una herramienta de entrenamiento, no atención médica. No diagnostica ni trata ninguna enfermedad.

Política de privacidad: https://focustempo.app/privacy.html
Condiciones de servicio: https://focustempo.app/terms.html

Preguntas o comentarios: support@focustempo.app'''

fr = '''Tempo est un outil d'entraînement à la concentration pour celles et ceux qui savent planifier un travail difficile, mais ont du mal à continuer quand l'inconfort apparaît.

La plupart des apps de concentration comptent le temps. Tempo compte le retour.

Une rep est une période de travail concentré. Une envie est la tentation de l'interrompre, et ce n'est pas un échec. Une échappatoire est ce vers quoi vous vous tourneriez : le téléphone, un onglet ou le réfrigérateur. La nommer aide à l'éviter. Quand une envie arrive, Tempo vous aide à la traverser, puis compte le moment où vous revenez.

Chaque rep terminée est classée Claire, De retour ou Échappée :
- Claire : vous avez terminé la rep sans envie ni échappatoire.
- De retour : vous avez retrouvé votre concentration. C'est aussi une victoire.
- Échappée : la rep s'est terminée par une échappée.

Tempo récompense le retour, pas un parcours parfait.

CE QUE VOUS POUVEZ FAIRE
- Lancer une rep avec un minuteur visible et apaisant.
- Démarrer une Rep rapide en un geste, sans configuration.
- Traverser une envie au lieu d'abandonner aussitôt.
- Nommer vos échappatoires et découvrir celles qui vous attirent le plus.
- Consulter votre Réservoir de concentration, votre capacité du jour.
- Construire une série de reps honnêtes.
- Consulter vos envies, vos retours et vos meilleurs moments de concentration dans les statistiques.

Tempo est calme par conception. Pas de culpabilisation pour une série interrompue ni de gamification bruyante. Enregistrez la rep, observez ce qui s'est passé et essayez la suivante.

PREMIUM
Tempo est gratuit au téléchargement. Premium est un abonnement facultatif à renouvellement automatique qui débloque des analyses approfondies : tendances de retour, habitudes liées aux envies, records et export de l'historique des reps. Le paiement est débité de votre compte Apple. L'abonnement se renouvelle sauf si vous l'annulez au moins 24 hours avant la fin de la période. Vous pouvez l'annuler à tout moment dans les réglages de votre compte Apple. Supprimer l'app n'annule pas l'abonnement.

Tempo est un outil d'entraînement et non un service médical. Il ne diagnostique ni ne traite aucune maladie.

Politique de confidentialité : https://focustempo.app/privacy.html
Conditions d'utilisation : https://focustempo.app/terms.html

Questions ou commentaires : support@focustempo.app'''

pt = '''Tempo é um treino de foco para quem sabe planejar tarefas difíceis, mas tem dificuldade de continuar quando surge o desconforto.

A maioria dos apps de foco conta o tempo. Tempo conta o retorno.

Uma rep é um bloco de trabalho concentrado. Um impulso é a vontade de interrompê-lo, e isso não é um fracasso. Uma rota de fuga é aquilo a que você recorreria: o celular, uma aba ou a geladeira. Dar nome à rota ajuda a evitá-la. Quando surge um impulso, Tempo ajuda você a atravessá-lo e conta o momento em que você volta.

Cada rep concluída é registrada como Limpa, Retornou ou Escapou:
- Limpa: você concluiu a rep sem impulsos ou rotas de fuga.
- Retornou: você voltou a se concentrar. Isso também é uma vitória.
- Escapou: a rep terminou em uma fuga.

Tempo recompensa o retorno, não um histórico perfeito.

O QUE VOCÊ PODE FAZER
- Iniciar uma rep com um temporizador visível e tranquilo.
- Começar uma Rep rápida com um toque, sem configuração.
- Atravessar um impulso em vez de desistir imediatamente.
- Nomear suas rotas de fuga e ver quais mais atraem você.
- Acompanhar seu Tanque de Foco, sua capacidade diária de concentração.
- Construir uma sequência de reps honestas.
- Rever impulsos, retornos e seus melhores períodos de foco nas análises.

Tempo foi criado para ser tranquilo. Sem culpa por quebrar uma sequência nem gamificação barulhenta. Registre a rep, veja o que aconteceu e tente a próxima.

PREMIUM
O download do Tempo é gratuito. Premium é uma assinatura opcional de renovação automática que libera análises mais detalhadas: tendências de retorno, padrões de impulsos, recordes e exportação do histórico de reps. O pagamento é cobrado na sua conta Apple e a assinatura é renovada, a menos que seja cancelada pelo menos 24 hours antes do fim do período. Cancele a qualquer momento nos ajustes da sua conta Apple. Excluir o app não cancela a assinatura.

Tempo é uma ferramenta de treino, não um serviço médico. Não diagnostica nem trata qualquer doença.

Política de privacidade: https://focustempo.app/privacy.html
Termos de serviço: https://focustempo.app/terms.html

Dúvidas ou comentários: support@focustempo.app'''

de = '''Tempo trainiert deine Konzentration, wenn du anspruchsvolle Aufgaben planen kannst, aber bei Unbehagen nur schwer dabeibleibst.

Die meisten Fokus-Apps zählen die Zeit. Tempo zählt die Rückkehr.

Eine Rep ist ein konzentrierter Arbeitsblock. Ein Impuls ist der Drang, ihn zu unterbrechen – kein Versagen. Ein Fluchtweg ist das, wohin du ausweichen würdest: das Handy, ein Tab oder der Kühlschrank. Ihn zu benennen hilft dir, ihn zu vermeiden. Tempo hilft dir, einen Impuls auszuhalten, und zählt den Moment deiner Rückkehr.

Jede beendete Rep wird als Klar, Zurückgekehrt oder Entkommen erfasst:
- Klar: Du hast die Rep ohne Impuls oder Fluchtweg beendet.
- Zurückgekehrt: Du hast deinen Fokus wiedergefunden. Auch das ist ein Erfolg.
- Entkommen: Die Rep endete mit einer Flucht.

Tempo belohnt die Rückkehr, nicht einen perfekten Verlauf.

WAS DU TUN KANNST
- Starte eine Rep mit einem ruhigen, sichtbaren Timer.
- Starte eine Schnell-Rep mit einem Tipp ohne Einrichtung.
- Halte einen Impuls aus, statt sofort aufzugeben.
- Benenne deine Fluchtwege und erkenne, welche dich besonders anziehen.
- Beobachte deinen Fokus-Tank, deine tägliche Konzentrationskapazität.
- Baue eine Serie ehrlicher Reps auf.
- Sieh dir Impulse, Rückkehrmomente und deine besten Fokuszeiten in den Analysen an.

Tempo ist bewusst ruhig gestaltet. Keine Beschämung wegen unterbrochener Serien und keine laute Gamification. Erfasse die Rep, sieh, was passiert ist, und versuche die nächste.

PREMIUM
Tempo kann kostenlos heruntergeladen werden. Premium ist ein optionales, automatisch verlängerbares Abonnement für tiefere Analysen: Rückkehrtrends, Impulsmuster, Rekorde und den Export des Rep-Verlaufs. Die Zahlung wird deinem Apple Account belastet. Das Abonnement verlängert sich, sofern du nicht mindestens 24 hours vor Periodenende kündigst. Du kannst jederzeit in den Einstellungen deines Apple Accounts kündigen. Das Löschen der App kündigt kein Abonnement.

Tempo ist ein Trainingswerkzeug und keine medizinische Versorgung. Es diagnostiziert und behandelt keine Erkrankung.

Datenschutz: https://focustempo.app/privacy.html
Nutzungsbedingungen: https://focustempo.app/terms.html

Fragen oder Feedback: support@focustempo.app'''

it = '''Tempo è un allenamento della concentrazione per chi sa pianificare lavori impegnativi ma fatica a continuare quando arriva il disagio.

La maggior parte delle app conta il tempo. Tempo conta il ritorno.

Una rep è un blocco di lavoro concentrato. Un impulso è la tentazione di interromperlo e non è un fallimento. Una via di fuga è ciò a cui ricorreresti: il telefono, una scheda o il frigorifero. Darle un nome aiuta a evitarla. Quando arriva un impulso, Tempo ti aiuta ad attraversarlo e conta il momento in cui torni.

Ogni rep conclusa viene registrata come Pulita, Ritorno o Fuga:
- Pulita: hai concluso la rep senza impulsi o vie di fuga.
- Ritorno: sei tornato a concentrarti. Anche questa è una vittoria.
- Fuga: la rep si è conclusa con una fuga.

Tempo premia il ritorno, non un percorso perfetto.

COSA PUOI FARE
- Avviare una rep con un timer visibile e tranquillo.
- Avviare una Rep rapida con un tocco, senza configurazione.
- Attraversare un impulso invece di arrenderti subito.
- Dare un nome alle tue vie di fuga e scoprire quali ti attirano di più.
- Controllare il Serbatoio di concentrazione, la tua capacità giornaliera.
- Costruire una serie di rep oneste.
- Rivedere impulsi, ritorni e momenti migliori di concentrazione nelle analisi.

Tempo è tranquillo per scelta. Nessuna vergogna per una serie interrotta e nessuna gamification invadente. Registra la rep, osserva cosa è successo e prova la prossima.

PREMIUM
Tempo si scarica gratuitamente. Premium è un abbonamento facoltativo a rinnovo automatico che sblocca analisi approfondite: tendenze dei ritorni, schemi degli impulsi, record ed esportazione della cronologia delle rep. Il pagamento viene addebitato sul tuo account Apple e l'abbonamento si rinnova se non viene annullato almeno 24 hours prima della fine del periodo. Puoi annullarlo in qualsiasi momento nelle impostazioni del tuo account Apple. Eliminare l'app non annulla l'abbonamento.

Tempo è uno strumento di allenamento, non un servizio medico. Non diagnostica né cura malattie.

Informativa sulla privacy: https://focustempo.app/privacy.html
Termini di servizio: https://focustempo.app/terms.html

Domande o commenti: support@focustempo.app'''

nl = '''Tempo traint je concentratie als je moeilijk werk kunt plannen, maar moeite hebt om door te gaan zodra het ongemakkelijk wordt.

De meeste focusapps tellen de tijd. Tempo telt de terugkeer.

Een rep is een blok geconcentreerd werk. Een impuls is de neiging om ermee te stoppen, en is geen mislukking. Een ontsnappingsroute is waar je naartoe zou vluchten: je telefoon, een tabblad of de koelkast. Door die te benoemen kun je hem gemakkelijker overslaan. Bij een impuls helpt Tempo je die te doorstaan en telt het moment waarop je terugkeert.

Elke afgeronde rep wordt vastgelegd als Helder, Teruggekeerd of Ontsnapt:
- Helder: je rondde de rep af zonder impulsen of ontsnappingsroutes.
- Teruggekeerd: je vond je concentratie terug. Ook dat is winst.
- Ontsnapt: de rep eindigde met een ontsnapping.

Tempo beloont de terugkeer, niet een perfect resultaat.

WAT JE KUNT DOEN
- Start een rep met een rustige, zichtbare timer.
- Start een Snelle Rep met één tik, zonder instellingen.
- Doorsta een impuls in plaats van meteen te stoppen.
- Benoem je ontsnappingsroutes en zie welke het meest trekken.
- Bekijk je Focustank, je dagelijkse concentratiecapaciteit.
- Bouw een reeks eerlijke reps op.
- Bekijk impulsen, terugkeermomenten en je beste concentratiemomenten in de analyses.

Tempo is bewust rustig. Geen schaamte om een onderbroken reeks of drukke gamificatie. Leg de rep vast, kijk wat er gebeurde en probeer de volgende.

PREMIUM
Tempo is gratis te downloaden. Premium is een optioneel, automatisch verlengend abonnement dat diepere analyses ontgrendelt: terugkeertrends, impulspatronen, records en export van je repgeschiedenis. De betaling wordt afgeschreven van je Apple account. Het abonnement wordt verlengd tenzij je minstens 24 hours voor het einde van de periode opzegt. Je kunt altijd opzeggen via de instellingen van je Apple account. Het verwijderen van de app zegt een abonnement niet op.

Tempo is een trainingshulpmiddel, geen medische zorg. Het stelt geen diagnoses en behandelt geen aandoeningen.

Privacybeleid: https://focustempo.app/privacy.html
Servicevoorwaarden: https://focustempo.app/terms.html

Vragen of feedback: support@focustempo.app'''

ca = '''Tempo entrena la concentració de qui sap planificar feina difícil, però li costa continuar quan apareix el malestar.

La majoria d'aplicacions compten el temps. Tempo compta el retorn.

Una rep és un bloc de feina concentrada. Un impuls és la temptació d'interrompre'l, i no és cap fracàs. Una via d'escapament és allò a què recorreries: el mòbil, una pestanya o la nevera. Posar-li nom ajuda a evitar-la. Quan arriba un impuls, Tempo t'ajuda a travessar-lo i compta el moment en què tornes.

Cada rep acabada es registra com a Neta, Retorn o Escapament:
- Neta: has acabat la rep sense impulsos ni vies d'escapament.
- Retorn: has tornat a concentrar-te. Això també és una victòria.
- Escapament: la rep ha acabat en una fugida.

Tempo premia el retorn, no un historial perfecte.

QUÈ POTS FER
- Iniciar una rep amb un temporitzador visible i tranquil.
- Començar una Rep ràpida amb un toc, sense configuració.
- Travessar un impuls en lloc d'abandonar immediatament.
- Posar nom a les vies d'escapament i veure quines t'atrauen més.
- Consultar el Dipòsit de concentració, la teva capacitat diària.
- Crear una ratxa de reps honestes.
- Revisar impulsos, retorns i millors moments de concentració a les analítiques.

Tempo és tranquil per disseny. Sense vergonya per una ratxa trencada ni gamificació sorollosa. Registra la rep, observa què ha passat i prova la següent.

PREMIUM
Tempo es pot descarregar gratuïtament. Premium és una subscripció opcional de renovació automàtica que desbloqueja anàlisis detallades: tendències de retorn, patrons d'impulsos, rècords i exportació de l'historial de reps. El pagament es carrega al teu compte d'Apple. La subscripció es renova si no la cancel·les almenys 24 hours abans del final del període. La pots cancel·lar en qualsevol moment a la configuració del compte d'Apple. Eliminar l'app no cancel·la la subscripció.

Tempo és una eina d'entrenament, no assistència mèdica. No diagnostica ni tracta cap malaltia.

Política de privacitat: https://focustempo.app/privacy.html
Condicions del servei: https://focustempo.app/terms.html

Preguntes o comentaris: support@focustempo.app'''

da = '''Tempo træner dit fokus, når du kan planlægge svært arbejde, men har svært ved at fortsætte, når ubehaget melder sig.

De fleste fokusapps tæller tiden. Tempo tæller tilbagekomsten.

En rep er en periode med koncentreret arbejde. En impuls er trangen til at afbryde, og den er ikke en fiasko. En flugtvej er det, du ville søge hen til: telefonen, en fane eller køleskabet. Det hjælper at give den et navn. Når en impuls opstår, hjælper Tempo dig gennem den og tæller det øjeblik, du vender tilbage.

Hver afsluttet rep registreres som Ren, Vendt tilbage eller Undsluppet:
- Ren: Du afsluttede uden impulser eller flugtveje.
- Vendt tilbage: Du fandt fokus igen. Det er også en sejr.
- Undsluppet: Din rep sluttede med en flugt.

Tempo belønner tilbagekomsten, ikke et perfekt resultat.

DET KAN DU GØRE
- Start en rep med en rolig, synlig timer.
- Start en Hurtig rep med ét tryk uden opsætning.
- Kom gennem en impuls i stedet for straks at give op.
- Navngiv dine flugtveje og se, hvilke der trækker mest.
- Følg din Fokustank, din daglige koncentrationskapacitet.
- Opbyg en stime af ærlige reps.
- Se impulser, tilbagekomster og dine bedste fokustider i analyserne.

Tempo er bevidst rolig. Ingen skam over brudte stimer og ingen støjende gamification. Registrer din rep, se hvad der skete, og prøv den næste.

PREMIUM
Tempo kan downloades gratis. Premium er et valgfrit abonnement med automatisk fornyelse, der åbner dybere analyser: tilbagekomsttendenser, impulsmønstre, rekorder og eksport af rep-historik. Betalingen trækkes fra din Apple-konto, og abonnementet fornyes, medmindre du opsiger mindst 24 hours før periodens udløb. Opsig når som helst i indstillingerne for din Apple-konto. Sletning af appen opsiger ikke abonnementet.

Tempo er et træningsværktøj, ikke lægehjælp. Det diagnosticerer eller behandler ingen sygdomme.

Privatlivspolitik: https://focustempo.app/privacy.html
Servicevilkår: https://focustempo.app/terms.html

Spørgsmål eller feedback: support@focustempo.app'''

no = '''Tempo trener konsentrasjonen for deg som kan planlegge krevende arbeid, men synes det er vanskelig å fortsette når ubehaget kommer.

De fleste fokusapper teller tiden. Tempo teller returen.

En rep er en periode med konsentrert arbeid. En impuls er trangen til å avbryte, og er ikke et nederlag. En fluktvei er det du ville søkt til: telefonen, en fane eller kjøleskapet. Å sette navn på den hjelper deg å unngå den. Når en impuls kommer, hjelper Tempo deg gjennom den og teller øyeblikket du vender tilbake.

Hver fullførte rep registreres som Ren, Tilbake eller Unnsluppet:
- Ren: Du fullførte uten impulser eller fluktveier.
- Tilbake: Du fant fokuset igjen. Det er også en seier.
- Unnsluppet: Rep-en endte med en flukt.

Tempo belønner returen, ikke en perfekt historikk.

DETTE KAN DU GJØRE
- Start en rep med en rolig, synlig tidtaker.
- Start en Rask rep med ett trykk uten oppsett.
- Kom deg gjennom en impuls i stedet for å gi opp straks.
- Gi fluktveiene navn og se hvilke som trekker mest.
- Følg Fokustanken, din daglige konsentrasjonskapasitet.
- Bygg en rekke ærlige reps.
- Se impulser, returer og dine beste fokusperioder i analysene.

Tempo er rolig med hensikt. Ingen skam over brutte rekker eller støyende spillmekanismer. Registrer rep-en, se hva som skjedde, og prøv den neste.

PREMIUM
Tempo er gratis å laste ned. Premium er et valgfritt abonnement med automatisk fornyelse som åpner dypere analyser: returtrender, impulsmønstre, rekorder og eksport av rep-historikk. Betalingen belastes Apple-kontoen din, og abonnementet fornyes med mindre du sier opp minst 24 hours før perioden slutter. Si opp når som helst i innstillingene for Apple-kontoen. Å slette appen sier ikke opp abonnementet.

Tempo er et treningsverktøy, ikke medisinsk behandling. Det diagnostiserer eller behandler ingen sykdom.

Personvernerklæring: https://focustempo.app/privacy.html
Tjenestevilkår: https://focustempo.app/terms.html

Spørsmål eller tilbakemelding: support@focustempo.app'''

cs = '''Tempo je trénink soustředění pro ty, kdo umí plánovat náročnou práci, ale těžko pokračují, když se objeví nepohodlí.

Většina aplikací počítá čas. Tempo počítá návraty.

Rep je blok soustředěné práce. Impuls je nutkání jej přerušit, nikoli selhání. Úniková cesta je to, k čemu byste utekli: telefon, karta v prohlížeči nebo lednice. Pojmenování pomáhá se jí vyhnout. Když přijde impuls, Tempo vám pomůže jej překonat a zaznamená okamžik návratu.

Každá dokončená rep se uloží jako Čistá, Návrat nebo Únik:
- Čistá: dokončili jste rep bez impulsů a únikových cest.
- Návrat: znovu jste se soustředili. I to je úspěch.
- Únik: rep skončila únikem.

Tempo oceňuje návrat, nikoli dokonalý záznam.

CO MŮŽETE DĚLAT
- Spustit rep s klidným a viditelným časovačem.
- Začít Rychlou rep jedním klepnutím bez nastavování.
- Překonat impuls místo okamžitého vzdání.
- Pojmenovat únikové cesty a sledovat, které vás nejvíce lákají.
- Sledovat Nádrž soustředění, svou denní kapacitu.
- Budovat sérii poctivých reps.
- V analýzách prohlížet impulsy, návraty a nejlepší časy soustředění.

Tempo je záměrně klidné. Bez studu za přerušenou sérii a bez hlučné gamifikace. Zaznamenejte rep, podívejte se, co se stalo, a zkuste další.

PREMIUM
Tempo je ke stažení zdarma. Premium je volitelné automaticky obnovované předplatné, které odemyká podrobnější analýzy: trendy návratů, vzorce impulsů, rekordy a export historie reps. Platba se účtuje na váš účet Apple a předplatné se obnoví, pokud jej nezrušíte alespoň 24 hours před koncem období. Kdykoli jej zrušíte v nastavení účtu Apple. Smazání aplikace předplatné neruší.

Tempo je tréninkový nástroj, nikoli zdravotní péče. Nediagnostikuje ani neléčí žádné onemocnění.

Ochrana soukromí: https://focustempo.app/privacy.html
Podmínky služby: https://focustempo.app/terms.html

Dotazy nebo zpětná vazba: support@focustempo.app'''

fi = '''Tempo harjoittaa keskittymistä, kun osaat suunnitella vaativaa työtä mutta jatkaminen on vaikeaa epämukavuuden ilmaantuessa.

Useimmat keskittymissovellukset laskevat aikaa. Tempo laskee paluut.

Rep on keskittyneen työn jakso. Impulssi on halu keskeyttää, eikä se ole epäonnistuminen. Pakoreitti on asia, johon turvautuisit: puhelin, välilehti tai jääkaappi. Sen nimeäminen auttaa välttämään sitä. Kun impulssi ilmestyy, Tempo auttaa sen yli ja laskee hetken, jolloin palaat.

Jokainen päättynyt rep kirjataan tilaan Puhdas, Palasi tai Pakeni:
- Puhdas: päätit repin ilman impulsseja tai pakoreittejä.
- Palasi: löysit keskittymisen uudelleen. Sekin on voitto.
- Pakeni: rep päättyi pakenemiseen.

Tempo palkitsee paluun, ei täydellistä suoritusta.

MITÄ VOIT TEHDÄ
- Aloita rep rauhallisella, näkyvällä ajastimella.
- Aloita Pikarep yhdellä napautuksella ilman asetuksia.
- Selvitä impulssi sen sijaan, että luovuttaisit heti.
- Nimeä pakoreittisi ja näe, mitkä houkuttelevat eniten.
- Seuraa Keskittymissäiliötäsi eli päivän keskittymiskykyäsi.
- Rakenna rehellisten repien putki.
- Tarkastele impulsseja, paluita ja parhaita keskittymishetkiä analytiikassa.

Tempo on tarkoituksella rauhallinen. Ei häpeää katkenneesta putkesta eikä äänekästä pelillistämistä. Kirjaa rep, katso mitä tapahtui ja kokeile seuraavaa.

PREMIUM
Tempon voi ladata maksutta. Premium on valinnainen automaattisesti uusiutuva tilaus, joka avaa syvemmät analyysit: paluutrendit, impulssimallit, ennätykset ja rep-historian viennin. Maksu veloitetaan Apple-tililtäsi ja tilaus uusiutuu, ellet peruuta vähintään 24 hours ennen jakson päättymistä. Voit perua milloin tahansa Apple-tilisi asetuksissa. Sovelluksen poistaminen ei peruuta tilausta.

Tempo on harjoittelutyökalu, ei terveydenhoitoa. Se ei diagnosoi eikä hoida sairauksia.

Tietosuojakäytäntö: https://focustempo.app/privacy.html
Palveluehdot: https://focustempo.app/terms.html

Kysymykset tai palaute: support@focustempo.app'''

common = {
 'es': ('Entrena tu enfoque: Tempo','Deja de procrastinar','trabajo profundo,surfear impulsos,temporizador TDAH,temporizador distracción,racha de enfoque','Tempo cuenta el regreso, no solo el tiempo. Nombra la vía de escape, surfea el impulso y vuelve a concentrarte.',es),
 'fr': ('Entraînement focus : Tempo','Stop à la procrastination','travail profond,surfer les envies,minuteur TDAH,minuteur distraction,série de focus','Tempo compte le retour, pas seulement le temps. Nommez votre échappatoire, traversez votre envie et revenez.',fr),
 'pt': ('Treino de foco: Tempo','Pare de procrastinar','trabalho profundo,surfar impulsos,temporizador TDAH,temporizador distração,sequência de foco','Tempo conta o retorno, não só o tempo. Nomeie a rota de fuga, atravesse o impulso e volte.',pt),
 'de': ('Fokus trainieren: Tempo','Aufschieben stoppen','Deep Work,Impulse aushalten,ADHS Timer,Ablenkung Timer,Fokus Serie,Aufgaben beginnen','Tempo zählt die Rückkehr, nicht nur die Zeit. Benenne den Fluchtweg, halte den Impuls aus und kehre zurück.',de),
 'it': ('Allena il focus: Tempo','Smetti di procrastinare','lavoro profondo,gestire impulsi,timer ADHD,timer distrazioni,serie focus,iniziare attività','Tempo conta il ritorno, non solo il tempo. Nomina la via di fuga, attraversa l’impulso e torna al lavoro.',it),
 'nl': ('Focustraining: Tempo','Stop met uitstellen','diep werk,impuls doorstaan,ADHD timer,afleiding timer,focusreeks,taak starten,werksessies','Tempo telt de terugkeer, niet alleen de tijd. Benoem je ontsnappingsroute, doorsta de impuls en keer terug.',nl),
 'ca': ('Entrena el focus: Tempo','Deixa de procrastinar','treball profund,surfejar impulsos,temporitzador TDAH,temporitzador distracció,ratxa de focus','Tempo compta el retorn, no només el temps. Anomena la via d’escapament, travessa l’impuls i torna.',ca),
 'cs': ('Trénink soustředění: Tempo','Přestaňte prokrastinovat','hluboká práce,zvládání impulsů,časovač ADHD,časovač rozptýlení,série soustředění','Tempo počítá návrat, nejen čas. Pojmenujte únikovou cestu, překonejte impuls a vraťte se.',cs),
 'da': ('Fokustræning: Tempo','Stop overspringshandlinger','dybt arbejde,håndter impulser,ADHD timer,distraktion timer,fokus stime,start opgaver','Tempo tæller tilbagekomsten, ikke kun tiden. Navngiv flugtvejen, kom gennem impulsen, og vend tilbage.',da),
 'fi': ('Keskity paremmin: Tempo','Lopeta vitkuttelu','syvä työ,impulssin hallinta,ADHD ajastin,häiriö ajastin,keskittymisputki,tehtävän aloittaminen','Tempo laskee paluun, ei vain aikaa. Nimeä pakoreitti, selvitä impulssi ja palaa työhön.',fi),
 'no': ('Fokustrening: Tempo','Slutt å utsette','dypt arbeid,håndtere impulser,ADHD timer,distraksjon timer,fokusrekke,starte oppgaver','Tempo teller returen, ikke bare tiden. Gi fluktveien navn, kom gjennom impulsen og vend tilbake.',no),
}
targets = {'ca':'ca','cs':'cs','da':'da','fi':'fi','no':'no','es-ES':'es','es-MX':'es','fr-FR':'fr','fr-CA':'fr','pt-BR':'pt','pt-PT':'pt','de-DE':'de','it':'it','nl-NL':'nl'}
fields=['name','subtitle','keywords','promotional_text','description']
limits=[30,30,100,170,4000]
localized_duration = {'ca':'24 hores','cs':'24 hodin','da':'24 timer','de':'24 Stunden','es':'24 horas','fi':'24 tuntia','fr':'24 heures','it':'24 ore','nl':'24 uur','no':'24 timer','pt':'24 horas'}
for loc,lang in targets.items():
 data=list(common[lang])
 data[4]=data[4].replace('24 hours', localized_duration[lang])
 if loc == 'es-MX':
  data[4]=data[4].replace('la nevera','el refrigerador')
 if loc == 'pt-PT':
  data[4]=data[4].replace('celular','telemóvel').replace('geladeira','frigorífico').replace('análises mais detalhadas','análises mais detalhadas')
 d=base/loc; d.mkdir(parents=True,exist_ok=True)
 for field,value,limit in zip(fields,data,limits):
  if len(value)>limit: print('LIMIT',loc,field,len(value),limit)
  (d/(field+'.txt')).write_text(value+'\n',encoding='utf8')
 print(loc,*(len(v) for v in data))
for loc in ['en-AU','en-CA','en-GB']:
 d=base/loc; d.mkdir(parents=True,exist_ok=True)
 for field in fields: (d/(field+'.txt')).write_text((us/(field+'.txt')).read_text(encoding='utf8'),encoding='utf8')
 print(loc,'English source; local keyword demand unverified')

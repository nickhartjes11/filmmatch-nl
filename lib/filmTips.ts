// De filmtips bovenaan Aanbevolen. Elke maand kies je hier een nieuwe lijst; iedereen krijgt daaruit de films
// die hij nog niet zag, liefst op zijn eigen streamingdiensten en met de beste matchscore eerst.
export interface EditorialTip {
  tmdbId: number;
  headline: string;
  reason: string;
}

// Zoveel tips op streaming, plus één film die nu in de bioscoop draait.
export const STREAMING_TIP_COUNT = 4;
// Zoveel daarvan zijn nieuwe films (vooraan), de rest zijn toppers van vroeger.
export const RECENT_TIP_COUNT = 2;

// Tips voor januari. Samen maximaal 25: zoveel films geeft de films-API per keer.
export const MONTHLY_TIPS: EditorialTip[] = [
  { tmdbId: 687163, headline: 'Alleen in de ruimte.', reason: 'Ryan Gosling wordt wakker in een ruimteschip en weet niet meer waarom. Spannend, grappig en ontroerend tegelijk.' }, // Project Hail Mary
  { tmdbId: 1054867, headline: 'Leonardo DiCaprio op de vlucht.', reason: 'Een oud-activist moet terug in actie komen als zijn dochter gevaar loopt. Vaart, humor en een geweldige achtervolging.' }, // One Battle After Another
  { tmdbId: 1233413, headline: 'Blues, broers en vampiers.', reason: 'Michael B. Jordan speelt een tweeling die in het Mississippi van 1932 een club opent. Op de openingsavond gaat het flink mis.' }, // Sinners
  { tmdbId: 1317288, headline: 'Tafeltennis was nog nooit zo spannend.', reason: 'Timothée Chalamet wil koste wat kost de beste van de wereld worden. Een film die geen seconde stilzit.' }, // Marty Supreme
  { tmdbId: 1301421, headline: 'Schapen lossen een moord op.', reason: 'Hun herder is dood, dus gaan de schapen zelf op onderzoek uit. Precies zo leuk als het klinkt.' }, // The Sheep Detectives
  { tmdbId: 812583, headline: 'Een nieuwe zaak voor Benoit Blanc.', reason: 'Daniel Craig onderzoekt een moord die eigenlijk onmogelijk is. Lekker meepuzzelen op de bank.' }, // Wake Up Dead Man
  { tmdbId: 915935, headline: 'Ongeluk of moord?', reason: 'Een man valt uit zijn chalet in de sneeuw en zijn vrouw is de verdachte. Je twijfelt tot het einde.' }, // Anatomy of a Fall
  { tmdbId: 395834, headline: 'Een ijskoude thriller.', reason: 'Een jager en een FBI-agent zoeken een dader in de besneeuwde bergen van Wyoming. Pak er een dekentje bij.' }, // Wind River
  { tmdbId: 823219, headline: 'Een avontuur zonder één woord.', reason: 'Een kat en een groepje dieren overleven samen op een bootje. Prachtig getekend, voor groot en klein.' }, // Flow
  { tmdbId: 940721, headline: 'Godzilla zoals je hem nog niet kende.', reason: 'Japan is net de oorlog uit en dan komt het monster. Groots spektakel met personages om wie je echt geeft.' }, // Godzilla Minus One
  { tmdbId: 120467, headline: 'Een hotel vol verrassingen.', reason: 'Een hotelmanager en zijn piccolo raken verstrikt in een kunstroof. Kleurrijk, snel en heel grappig.' }, // The Grand Budapest Hotel
  { tmdbId: 496243, headline: 'Je raadt nooit waar dit heen gaat.', reason: 'Een arm gezin dringt stap voor stap binnen bij een rijke familie. Won de Oscar voor beste film.' }, // Parasite
  { tmdbId: 146233, headline: 'Voor wie van spanning houdt.', reason: 'Twee meisjes verdwijnen en een vader neemt het heft in eigen handen. Duister en meeslepend tot het einde.' }, // Prisoners
  { tmdbId: 1124, headline: 'Kijk goed, anders mis je het.', reason: 'Twee goochelaars doen alles om elkaar te overtreffen. Een film die je daarna meteen nog eens wilt zien.' }, // The Prestige
  { tmdbId: 546554, headline: 'Wie heeft het gedaan?', reason: 'Een rijke schrijver is dood en de hele familie is verdacht. Een moordmysterie met veel humor.' }, // Knives Out
  { tmdbId: 286217, headline: 'Overleven op Mars.', reason: 'Matt Damon blijft per ongeluk achter en moet iets slims verzinnen. Spannend en verrassend vrolijk.' }, // The Martian
  { tmdbId: 508442, headline: 'Een mooi begin van het jaar.', reason: 'Een muziekleraar ontdekt wat het leven de moeite waard maakt. Pixar op zijn best, ook voor volwassenen.' }, // Soul
  { tmdbId: 4348, headline: 'Heerlijk wegdromen.', reason: 'Elizabeth Bennet kan meneer Darcy niet uitstaan, tot ze hem beter leert kennen. Perfect voor een koude zondag.' }, // Pride & Prejudice
  { tmdbId: 242582, headline: 'De nacht is van hem.', reason: 'Jake Gyllenhaal filmt misdaden voor het nieuws en gaat steeds een stap verder. Eng goed gespeeld.' }, // Nightcrawler
  { tmdbId: 137113, headline: 'Elke dag opnieuw.', reason: 'Tom Cruise beleeft steeds dezelfde veldslag en wordt er elke keer beter in. Slimme actie met humor.' }, // Edge of Tomorrow
  { tmdbId: 37165, headline: 'Zijn hele leven is televisie.', reason: 'Iedereen weet het, behalve Truman zelf. Jim Carrey in een film die nog altijd raak is.' }, // The Truman Show
];

// Films die nu in de bioscoop draaien: de eerste die je nog niet zag, komt achteraan de tips.
export const CINEMA_TIPS: EditorialTip[] = [
  { tmdbId: 1170608, headline: 'Nu in de bioscoop 🍿', reason: 'Paul Atreides is keizer, maar zijn macht heeft een hoge prijs. Het vervolg op Dune: Part Two, gemaakt voor het grote doek.' }, // Dune: Part Three
  { tmdbId: 1003596, headline: 'Nu in de bioscoop 🍿', reason: 'Helden uit drie universums staan tegenover één enorme dreiging, met Robert Downey Jr. terug bij Marvel.' }, // Avengers: Doomsday
];

// Kersttips (alleen in de kerstweek).
export const CHRISTMAS_TIPS: EditorialTip[] = [
  { tmdbId: 771, headline: 'Al zin in kerst? 🎄', reason: 'Een huis vol kerstversiering, twee onhandige inbrekers en Kevin die ze te slim af is. Dé kerstklassieker.' },
  { tmdbId: 772, headline: 'Kevin is terug, nu in New York 🎄', reason: 'Alleen in de grote stad met een creditcard van papa. Minstens zo grappig als deel één.' },
  { tmdbId: 360920, headline: 'Kerst met een mopperkont 🎄', reason: 'De Grinch wil kerst stelen van de vrolijke Who\'s. Hartverwarmend en leuk voor jong en oud.' },
  { tmdbId: 10719, headline: 'De vrolijkste kerstfilm ooit? 🎄', reason: 'Will Ferrell als opgegroeide elf in New York. Gegarandeerd lachen met een kop warme chocomel.' },
  { tmdbId: 508, headline: 'Kerst en de liefde 🎄', reason: 'Tien liefdesverhalen in de weken voor kerst in Londen. De ultieme feelgood-kerstfilm.' },
  { tmdbId: 1581, headline: 'Huisje ruilen met kerst 🎄', reason: 'Twee vrouwen ruilen rond de feestdagen van huis en vinden onverwacht de liefde. Knus en romantisch.' },
  { tmdbId: 5255, headline: 'Instappen voor de kerstexpress 🎄', reason: 'Een magische treinreis naar de Noordpool. Perfect voor een kerstavond met het hele gezin.' },
  { tmdbId: 508965, headline: 'Hoe de Kerstman ontstond 🎄', reason: 'Prachtig getekend verhaal over een postbode, een houtbewerker en een besneeuwd eiland. Een moderne klassieker.' },
  { tmdbId: 845781, headline: 'Actie op de Noordpool 🎄', reason: 'De Kerstman is ontvoerd, en Dwayne Johnson moet hem redden. Kerst met knallen.' },
];

export interface TipCandidate { tip: EditorialTip; onMyServices: boolean; seen: boolean; recent?: boolean; score: number }

// De beste tips die je nog niet zag: eerst wat op jouw diensten staat, daarna de hoogste matchscore.
// Vooraan staan een paar nieuwe films, anders winnen de oude klassiekers met hun hoge cijfers altijd.
export function pickTips(candidates: readonly TipCandidate[], count: number): EditorialTip[] {
  const sorted = candidates
    .map((candidate, order) => ({ ...candidate, order }))
    .filter((candidate) => !candidate.seen)
    .sort((a, b) => Number(b.onMyServices) - Number(a.onMyServices) || b.score - a.score || a.order - b.order);
  const recent = sorted.filter((candidate) => candidate.recent && candidate.onMyServices).slice(0, RECENT_TIP_COUNT);
  return [...recent, ...sorted.filter((candidate) => !recent.includes(candidate))].slice(0, count).map(({ tip }) => tip);
}

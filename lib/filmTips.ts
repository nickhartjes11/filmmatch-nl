// De filmtips bovenaan Aanbevolen. Elke zondag is een andere lijst aan de beurt; iedereen krijgt daaruit de films
// die hij nog niet zag, liefst op zijn eigen streamingdiensten en met de beste matchscore eerst.
export interface EditorialTip {
  tmdbId: number;
  headline: string;
  reason: string;
}

// Zoveel tips op streaming, plus één film die nu in de bioscoop draait.
export const STREAMING_TIP_COUNT = 4;
// Een tip moet voelen als "die is voor mij": onder deze matchscore tippen we hem liever niet.
export const MIN_TIP_SCORE = 70;
// Behalve als er anders te weinig overblijft, bijvoorbeeld bij iemand die nog weinig cijfers gaf.
export const MIN_TIP_COUNT = 2;
// Zoveel daarvan zijn nieuwe films (vooraan), de rest zijn toppers van vroeger.
export const RECENT_TIP_COUNT = 2;

// Tips per week, zes weken lang; daarna begint het weer bij de eerste. Elke week heeft andere films,
// met steeds iets nieuws en iets voor elke streamingdienst. Twee weken samen maximaal 25 films: zoveel geeft de films-API per keer.
export const WEEKLY_TIPS: readonly EditorialTip[][] = [
  [
    { tmdbId: 1061474, headline: 'Een held met een goed hart.', reason: 'Superman wil iedereen redden, maar niet iedereen vertrouwt hem. Vrolijke actie, met een heel stoute hond.' }, // Superman
    { tmdbId: 1100988, headline: 'Het virus is niet weg.', reason: 'Een jongen verlaat voor het eerst zijn veilige eiland. Rauw en spannend, en ook ontroerend.' }, // 28 Years Later
    { tmdbId: 1084242, headline: 'Terug naar de dierenstad.', reason: 'Judy en Nick jagen op een geheimzinnige slang. Vol grapjes, ook voor de volwassenen op de bank.' }, // Zootopia 2
    { tmdbId: 530915, headline: 'Twee soldaten tegen de klok.', reason: 'Ze moeten een bericht door vijandelijk gebied brengen. Het voelt alsof de camera nooit stopt.' }, // 1917
    { tmdbId: 245891, headline: 'Aan zijn hond kom je niet.', reason: 'Een huurmoordenaar komt terug voor één ding: wraak. Strakke actie van begin tot eind.' }, // John Wick
    { tmdbId: 120467, headline: 'Een hotel vol verrassingen.', reason: 'Een hotelmanager en zijn piccolo raken verstrikt in een kunstroof. Kleurrijk, snel en heel grappig.' }, // The Grand Budapest Hotel
    { tmdbId: 273481, headline: 'Over de grens.', reason: 'Een FBI-agente belandt in de strijd tegen de drugskartels. De spanning loopt steeds verder op.' }, // Sicario
    { tmdbId: 210577, headline: 'Waar is Amy?', reason: 'Een vrouw verdwijnt en iedereen kijkt naar haar man. Halverwege staat alles op zijn kop.' }, // Gone Girl
    { tmdbId: 346698, headline: 'Roze, maar met een knipoog.', reason: 'Barbie verlaat haar perfecte wereld en Ken gaat mee. Vrolijk, slim en grappiger dan je denkt.' }, // Barbie
    { tmdbId: 940721, headline: 'Godzilla zoals je hem nog niet kende.', reason: 'Japan is net de oorlog uit en dan komt het monster. Groots spektakel met personages om wie je echt geeft.' }, // Godzilla Minus One
    { tmdbId: 37165, headline: 'Zijn hele leven is televisie.', reason: 'Iedereen weet het, behalve Truman zelf. Jim Carrey in een film die nog altijd raak is.' }, // The Truman Show
    { tmdbId: 64690, headline: 'Overdag stuntman, \'s nachts chauffeur.', reason: 'Ryan Gosling zegt weinig, maar rijdt des te beter. Stijlvol, met geweldige muziek.' }, // Drive
  ],
  [
    { tmdbId: 1317288, headline: 'Tafeltennis was nog nooit zo spannend.', reason: 'Timothée Chalamet wil koste wat kost de beste van de wereld worden. Een film die geen seconde stilzit.' }, // Marty Supreme
    { tmdbId: 687163, headline: 'Alleen in de ruimte.', reason: 'Ryan Gosling wordt wakker in een ruimteschip en weet niet meer waarom. Spannend, grappig en ontroerend tegelijk.' }, // Project Hail Mary
    { tmdbId: 1241983, headline: 'Een klein leven, groots verteld.', reason: 'Een houthakker bouwt begin vorige eeuw een bestaan op in de bossen van Amerika. Stil, mooi en ontroerend.' }, // Train Dreams
    { tmdbId: 27205, headline: 'Een droom in een droom.', reason: 'Leonardo DiCaprio steelt geheimen uit dromen en moet er nu één achterlaten. Blijf goed opletten.' }, // Inception
    { tmdbId: 419430, headline: 'Er klopt iets niet bij je schoonouders.', reason: 'Een weekendje kennismaken loopt heel anders dan gedacht. Spannend tot de laatste minuut.' }, // Get Out
    { tmdbId: 38757, headline: 'Achttien jaar in een toren.', reason: 'Rapunzel ontsnapt met een charmante dief en een koekenpan. Heerlijk voor het hele gezin.' }, // Tangled
    { tmdbId: 872585, headline: 'De man achter de bom.', reason: 'Een geniale wetenschapper maakt iets wat hij niet meer kan terugdraaien. Drie uur, en je blijft kijken.' }, // Oppenheimer
    { tmdbId: 161, headline: 'De perfecte kraak?', reason: 'Elf mannen willen drie casino\'s in één nacht beroven. Vlot, grappig en vol sterren.' }, // Ocean's Eleven
    { tmdbId: 359940, headline: 'Een moeder die niet opgeeft.', reason: 'Met drie grote borden langs de weg daagt ze de politie uit. Hard, grappig en ontroerend.' }, // Three Billboards Outside Ebbing, Missouri
    { tmdbId: 76341, headline: 'Eén lange achtervolging.', reason: 'Met vrachtwagens en vuur door de woestijn, bijna zonder pauze. Zet het geluid wat harder.' }, // Mad Max: Fury Road
    { tmdbId: 313369, headline: 'Zingen, dansen en grote dromen.', reason: 'Een pianist en een actrice worden verliefd in Los Angeles. Kleurrijk, met een einde waar je over napraat.' }, // La La Land
    { tmdbId: 155, headline: 'De Joker zet de stad op zijn kop.', reason: 'Batman krijgt een tegenstander die alleen chaos wil. Heath Ledger is onvergetelijk.' }, // The Dark Knight
  ],
  [
    { tmdbId: 1233413, headline: 'Blues, broers en vampiers.', reason: 'Michael B. Jordan speelt een tweeling die in het Mississippi van 1932 een club opent. Op de openingsavond gaat het flink mis.' }, // Sinners
    { tmdbId: 812583, headline: 'Een nieuwe zaak voor Benoit Blanc.', reason: 'Daniel Craig onderzoekt een moord die eigenlijk onmogelijk is. Lekker meepuzzelen op de bank.' }, // Wake Up Dead Man
    { tmdbId: 911430, headline: 'Plankgas met Brad Pitt.', reason: 'Een oude coureur krijgt nog één kans in de Formule 1. Je zit bijna zelf achter het stuur.' }, // F1
    { tmdbId: 546554, headline: 'Wie heeft het gedaan?', reason: 'Een rijke schrijver is dood en de hele familie is verdacht. Een moordmysterie met veel humor.' }, // Knives Out
    { tmdbId: 281957, headline: 'Overleven in de kou.', reason: 'Achtergelaten in de wildernis na een aanval van een beer. Rauw, en schitterend gefilmd.' }, // The Revenant
    { tmdbId: 807, headline: 'Zeven zonden, zeven moorden.', reason: 'Brad Pitt en Morgan Freeman jagen op een moordenaar met een plan. Donker, met een einde dat blijft hangen.' }, // Se7en
    { tmdbId: 324857, headline: 'Een strip die tot leven komt.', reason: 'Miles Morales ontdekt dat hij niet de enige Spider-Man is. Zo zag een tekenfilm er nog nooit uit.' }, // Spider-Man: Into the Spider-Verse
    { tmdbId: 157336, headline: 'Op zoek naar een nieuwe aarde.', reason: 'Een vader laat zijn gezin achter voor een reis door de ruimte. Groots, spannend en vol gevoel.' }, // Interstellar
    { tmdbId: 150540, headline: 'Een kijkje in je hoofd.', reason: 'Vreugde en Verdriet raken verdwaald in het hoofd van een meisje. Grappig, slim en stiekem heel ontroerend.' }, // Inside Out
    { tmdbId: 286217, headline: 'Overleven op Mars.', reason: 'Matt Damon blijft per ongeluk achter en moet iets slims verzinnen. Spannend en verrassend vrolijk.' }, // The Martian
    { tmdbId: 361743, headline: 'Maverick stijgt weer op.', reason: 'Tom Cruise leidt jonge piloten op voor een bijna onmogelijke missie. Dit moet je hard zetten.' }, // Top Gun: Maverick
    { tmdbId: 77338, headline: 'Een onverwachte vriendschap.', reason: 'Een rijke man in een rolstoel neemt een verzorger die nergens van onder de indruk is. Je wordt er blij van.' }, // The Intouchables
  ],
  [
    { tmdbId: 1054867, headline: 'Leonardo DiCaprio op de vlucht.', reason: 'Een oud-activist moet terug in actie komen als zijn dochter gevaar loopt. Vaart, humor en een geweldige achtervolging.' }, // One Battle After Another
    { tmdbId: 280, headline: 'Hij is terug, en nu helpt hij.', reason: 'Arnold Schwarzenegger beschermt een jongen tegen een robot die elke vorm kan aannemen. Actie uit 1991 die nog altijd knalt.' }, // Terminator 2: Judgment Day
    { tmdbId: 1035259, headline: 'Gewoon anderhalf uur lachen.', reason: 'Liam Neeson speelt een blunderende agent met een stalen gezicht. Flauw op de allerbeste manier.' }, // The Naked Gun
    { tmdbId: 194662, headline: 'Nog één keer applaus.', reason: 'Een vergeten filmheld probeert het op Broadway. Snel, grappig en gefilmd alsof het één lange opname is.' }, // Birdman or (The Unexpected Virtue of Ignorance)
    { tmdbId: 1417, headline: 'Een sprookje voor volwassenen.', reason: 'Een meisje ontdekt een geheimzinnige wereld, midden in oorlogstijd. Mooi, griezelig en droevig.' }, // Pan's Labyrinth
    { tmdbId: 14160, headline: 'Een huis vol ballonnen.', reason: 'Een mopperende oude man vliegt de wereld in, met een ongenode gast. De eerste tien minuten zijn al goud waard.' }, // Up
    { tmdbId: 493922, headline: 'Alleen voor wie echt durft.', reason: 'Na de dood van oma gebeuren er steeds vreemdere dingen in huis. Een van de engste films van de laatste jaren.' }, // Hereditary
    { tmdbId: 105, headline: 'Terug naar 1955.', reason: 'Marty reist per ongeluk door de tijd en moet zorgen dat zijn ouders verliefd worden. Nog altijd pure pret.' }, // Back to the Future
    { tmdbId: 120, headline: 'Eén ring, één lange reis.', reason: 'Frodo vertrekt uit zijn veilige dorp met een gevaarlijke opdracht. Het begin van een groots avontuur.' }, // The Lord of the Rings: The Fellowship of the Ring
    { tmdbId: 244786, headline: 'Hoe ver ga je om de beste te zijn?', reason: 'Een jonge drummer krijgt les van een meedogenloze leraar. De laatste tien minuten vergeet je niet meer.' }, // Whiplash
    { tmdbId: 242582, headline: 'De nacht is van hem.', reason: 'Jake Gyllenhaal filmt misdaden voor het nieuws en gaat steeds een stap verder. Eng goed gespeeld.' }, // Nightcrawler
    { tmdbId: 4348, headline: 'Heerlijk wegdromen.', reason: 'Elizabeth Bennet kan meneer Darcy niet uitstaan, tot ze hem beter leert kennen. Perfect voor een luie zondag.' }, // Pride & Prejudice
  ],
  [
    { tmdbId: 986056, headline: 'Helden waar niemand op zat te wachten.', reason: 'Een stel brokkenpiloten moet samen de wereld redden. Marvel met humor en verrassend veel gevoel.' }, // Thunderbolts*
    { tmdbId: 1078605, headline: 'Om 2.17 uur liepen ze de deur uit.', reason: 'Een hele schoolklas verdwijnt in één nacht, op één kind na. Griezelig en vol verrassingen.' }, // Weapons
    { tmdbId: 1301421, headline: 'Schapen lossen een moord op.', reason: 'Hun herder is dood, dus gaan de schapen zelf op onderzoek uit. Precies zo leuk als het klinkt.' }, // The Sheep Detectives
    { tmdbId: 106646, headline: 'Geld, gekte en nog meer geld.', reason: 'Leonardo DiCaprio als beurshandelaar die geen grens kent. Drie uur lang, maar geen moment saai.' }, // The Wolf of Wall Street
    { tmdbId: 395834, headline: 'Een ijskoude thriller.', reason: 'Een jager en een FBI-agent zoeken een dader in de besneeuwde bergen van Wyoming. Pak er een dekentje bij.' }, // Wind River
    { tmdbId: 11324, headline: 'Niets is wat het lijkt.', reason: 'Een agent zoekt een verdwenen patiënt op een afgelegen eiland. Daarna wil je hem meteen nog eens zien.' }, // Shutter Island
    { tmdbId: 68718, headline: 'Een western vol vuurwerk.', reason: 'Een bevrijde slaaf en een premiejager gaan op zoek naar zijn vrouw. Typisch Tarantino: grappig en fel.' }, // Django Unchained
    { tmdbId: 508442, headline: 'Wat maakt het leven mooi?', reason: 'Een muziekleraar ontdekt wat het leven de moeite waard maakt. Pixar op zijn best, ook voor volwassenen.' }, // Soul
    { tmdbId: 146233, headline: 'Voor wie van spanning houdt.', reason: 'Twee meisjes verdwijnen en een vader neemt het heft in eigen handen. Duister en meeslepend tot het einde.' }, // Prisoners
    { tmdbId: 545611, headline: 'Alles kan, en alles gebeurt.', reason: 'Een vermoeide wasserettebaas moet alle werelden redden. Gek, druk en verrassend ontroerend.' }, // Everything Everywhere All at Once
    { tmdbId: 823219, headline: 'Een avontuur zonder één woord.', reason: 'Een kat en een groepje dieren overleven samen op een bootje. Prachtig getekend, voor groot en klein.' }, // Flow
    { tmdbId: 1124, headline: 'Kijk goed, anders mis je het.', reason: 'Twee goochelaars doen alles om elkaar te overtreffen. Een film die je daarna meteen nog eens wilt zien.' }, // The Prestige
  ],
  [
    { tmdbId: 1062722, headline: 'Het monster met een hart.', reason: 'Guillermo del Toro maakt van het beroemde verhaal iets groots en ontroerends. Prachtig om naar te kijken.' }, // Frankenstein
    { tmdbId: 1233575, headline: 'Is je eigen vrouw een verrader?', reason: 'Een spion moet een lek vinden, en zijn vrouw is een van de verdachten. Kort, slim en stijlvol.' }, // Black Bag
    { tmdbId: 604079, headline: 'Stoppen met lopen mag niet.', reason: 'Vijftig jongens lopen tot er één over is. Simpel idee, maar je houdt je adem in. Naar een boek van Stephen King.' }, // The Long Walk
    { tmdbId: 329865, headline: 'Hoe praat je met buitenaards bezoek?', reason: 'Een taalkundige moet uitzoeken wat ze komen doen. Rustig, slim en met een prachtige ontknoping.' }, // Arrival
    { tmdbId: 354912, headline: 'Een reis naar het dodenrijk.', reason: 'Miguel wil muzikant worden, maar dat mag niet van zijn familie. Vrolijk, kleurrijk en goed voor een traantje.' }, // Coco
    { tmdbId: 137113, headline: 'Elke dag opnieuw.', reason: 'Tom Cruise beleeft steeds dezelfde veldslag en wordt er elke keer beter in. Slimme actie met humor.' }, // Edge of Tomorrow
    { tmdbId: 198663, headline: 'Opgesloten in een doolhof.', reason: 'Thomas wordt wakker tussen jongens die niet weten waarom ze daar zijn. Lekker vlot en spannend.' }, // The Maze Runner
    { tmdbId: 447332, headline: 'Maak geen geluid.', reason: 'Een gezin leeft in stilte, want de monsters horen alles. Je durft zelf amper chips te eten.' }, // A Quiet Place
    { tmdbId: 329, headline: 'De dino\'s zijn los.', reason: 'Een bezoek aan een bijzonder park gaat helemaal mis. Na al die jaren nog steeds spannend.' }, // Jurassic Park
    { tmdbId: 496243, headline: 'Je raadt nooit waar dit heen gaat.', reason: 'Een arm gezin dringt stap voor stap binnen bij een rijke familie. Won de Oscar voor beste film.' }, // Parasite
    { tmdbId: 466272, headline: 'Hollywood in 1969.', reason: 'Leonardo DiCaprio en Brad Pitt als acteur en stuntman op hun retour. Zonnig, grappig en met een wild einde.' }, // Once Upon a Time in Hollywood
    { tmdbId: 915935, headline: 'Ongeluk of moord?', reason: 'Een man valt uit zijn chalet in de sneeuw en zijn vrouw is de verdachte. Je twijfelt tot het einde.' }, // Anatomy of a Fall
  ],
];

// Telt de weken; elke zondag (Nederlandse tijd) komt er één bij.
export function tipWeek(now: Date = new Date()): number {
  // sv-SE geeft de datum als 2026-12-27. Dag 3 na 1 januari 1970 was een zondag.
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(now);
  return Math.floor((Date.parse(today) / 86_400_000 - 3) / 7);
}

const turn = <T>(list: readonly T[], week: number): T => list[week % list.length];

export const weekTips = (week: number): EditorialTip[] => turn(WEEKLY_TIPS, week);
// Reserve voor wie bijna alles van deze week al zag: de films die het langst geleden (en nog het verst weg) zijn.
export const spareTips = (week: number): EditorialTip[] => turn(WEEKLY_TIPS, week + WEEKLY_TIPS.length / 2);
// Nog meer reserve: alle andere weken, met de lijsten van vorige en volgende week achteraan.
export const extraSpareTips = (week: number): EditorialTip[][] => [2, 4, 1, 5].map((offset) => turn(WEEKLY_TIPS, week + offset));
// De bioscoopfilms, met elke week een andere vooraan.
export const cinemaTips = (week: number): EditorialTip[] => {
  const start = week % CINEMA_TIPS.length;
  return [...CINEMA_TIPS.slice(start), ...CINEMA_TIPS.slice(0, start)];
};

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

// spare: 0 (of leeg) is een film van deze week, 1 de eerste reservelijst, 2 de volgende, enzovoort.
export interface TipCandidate { tip: EditorialTip; onMyServices: boolean; seen: boolean; recent?: boolean; spare?: number; score: number }

// Genoeg goede tips op jouw diensten? Dan hoeven de extra reservelijsten niet opgehaald te worden.
export const isGoodTip = (candidate: TipCandidate) => !candidate.seen && candidate.onMyServices && candidate.score >= MIN_TIP_SCORE;

// De beste tips die je nog niet zag: eerst wat op jouw diensten staat, dan de films van deze week
// vóór de reserve, daarna de hoogste matchscore. Zijn er te weinig goede, dan liever minder tips dan zwakke;
// alleen tot het minimum vullen we aan met de beste van de rest.
// Vooraan staan een paar nieuwe films, anders winnen de oude klassiekers met hun hoge cijfers altijd.
export function pickTips(candidates: readonly TipCandidate[], count: number, minimum = MIN_TIP_COUNT): EditorialTip[] {
  const unseen = candidates
    .map((candidate, order) => ({ ...candidate, order }))
    .filter((candidate) => !candidate.seen);
  const sorted = unseen
    .filter((candidate) => candidate.score >= MIN_TIP_SCORE)
    .sort((a, b) => Number(b.onMyServices) - Number(a.onMyServices) || (a.spare ?? 0) - (b.spare ?? 0) || b.score - a.score || a.order - b.order);
  const recent = sorted.filter((candidate) => candidate.recent && candidate.onMyServices && !candidate.spare).slice(0, RECENT_TIP_COUNT);
  const tips = [...recent, ...sorted.filter((candidate) => !recent.includes(candidate))].slice(0, count);
  if (tips.length < minimum) {
    const rest = unseen
      .filter((candidate) => candidate.score < MIN_TIP_SCORE)
      .sort((a, b) => Number(b.onMyServices) - Number(a.onMyServices) || b.score - a.score || a.order - b.order);
    tips.push(...rest.slice(0, minimum - tips.length));
  }
  return tips.map(({ tip }) => tip);
}

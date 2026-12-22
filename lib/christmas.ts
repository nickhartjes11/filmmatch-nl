// Tijdelijk kerstthema: alleen zichtbaar t/m deze dag (Nederlandse tijd), daarna vanzelf weg.
const CHRISTMAS_FIRST_DAY = '2026-12-22';
const CHRISTMAS_LAST_DAY = '2026-12-28';

export function isChristmasWeek(now: Date = new Date()): boolean {
  // sv-SE geeft de datum als 2026-12-22.
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(now);
  return today >= CHRISTMAS_FIRST_DAY && today <= CHRISTMAS_LAST_DAY;
}

// De films-API geeft gegevens van maximaal 25 films per keer.
export const CHRISTMAS_PAGE_SIZE = 25;

// Kerstfilms (TMDB-nummers) voor de rij bovenaan Aanbevolen, in deze volgorde: bekendste eerst. Wat niet op de diensten
// van de gebruiker staat, valt in de rij vanzelf weg.
export const CHRISTMAS_MOVIE_IDS: number[] = [
  771, // Home Alone
  508, // Love Actually
  1581, // The Holiday
  10719, // Elf
  360920, // De Grinch
  772, // Home Alone 2
  8871, // How the Grinch Stole Christmas
  5255, // The Polar Express
  508965, // Klaus
  845781, // Red One
  562, // Die Hard
  9479, // The Nightmare Before Christmas
  1585, // It's a Wonderful Life
  11395, // The Santa Clause
  527435, // The Christmas Chronicles
  654028, // The Christmas Chronicles 2
  17979, // A Christmas Carol
  10437, // The Muppet Christmas Carol
  549053, // Last Christmas
  645757, // That Christmas
  5825, // National Lampoon's Christmas Vacation
  802217, // 8-Bit Christmas
  431530, // A Bad Moms Christmas
  2064, // While You Were Sleeping
  5994, // The Family Man
  11881, // Miracle on 34th Street
  9043, // The Family Stone
  454467, // Noelle
  12193, // Four Christmases
  5375, // Fred Claus
  1022964, // Candy Cane Lane
  556803, // The Princess Switch
  643882, // The Princess Switch: Switched Again
  1001865, // Scrooge: A Christmas Carol
  1234811, // Our Little Secret
  146304, // The Best Man Holiday
  767896, // De Familie Claus
  881180, // De Familie Claus 2
  9969, // Deck the Halls
  1570488, // A Dog's Perfect Christmas
  13378, // Mickey's Mooiste Kerst
  1519780, // Het leven van een loser. De grote kerst-ontsnapping
  1214263, // Eerste Hulp Bij Kerst
  1359236, // Deck the Halls on Cherry Lane
  874196, // The Christmas House 2
  51052, // Arthur Christmas
  384682, // Office Christmas Party
  13368, // White Christmas
  850, // A Christmas Story
];

// Sneeuw op alle pagina's: zet op false om hem direct weg te halen. Stopt sowieso na de kerstweek.
const SNOW_ENABLED = true;

export function showSnow(now: Date = new Date()): boolean {
  return SNOW_ENABLED && isChristmasWeek(now);
}

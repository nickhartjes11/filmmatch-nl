// De kleur van een film, gehaald uit de poster. Gebruikt voor de gloed achter de pagina en rond de trailer.

export interface FilmColor { hue: number; saturation: number }

const BUCKETS = 24;

// Zoekt de kleur die het meest opvalt. Grijs, bijna zwart en bijna wit tellen niet mee.
// Geeft null als de poster (bijna) geen kleur heeft, zoals bij een zwart-witfilm.
export function dominantColor(pixels: ArrayLike<number>): FilmColor | null {
  const weights = new Array<number>(BUCKETS).fill(0);
  const saturations = new Array<number>(BUCKETS).fill(0);
  const count = Math.floor(pixels.length / 4);
  for (let index = 0; index < count; index++) {
    const [r, g, b] = [pixels[index * 4] / 255, pixels[index * 4 + 1] / 255, pixels[index * 4 + 2] / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const range = max - min;
    const light = (max + min) / 2;
    if (range === 0 || light < 0.1 || light > 0.92) continue;
    const saturation = range / (1 - Math.abs(2 * light - 1));
    if (saturation < 0.2) continue;
    const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
    const bucket = Math.floor((sector / 6) * BUCKETS) % BUCKETS;
    // "range" is hoe kleurrijk een punt er echt uitziet.
    weights[bucket] += range;
    saturations[bucket] += saturation * range;
  }
  // Buurkleuren tellen half mee, zodat een kleur op de grens niet wegvalt.
  const scores = weights.map((weight, index) => weight + (weights[(index + 1) % BUCKETS] + weights[(index + BUCKETS - 1) % BUCKETS]) / 2);
  const best = scores.indexOf(Math.max(...scores));
  if (!count || weights[best] / count < 0.015) return null;
  return { hue: Math.round(((best + 0.5) / BUCKETS) * 360), saturation: Math.round((saturations[best] / weights[best]) * 100) };
}

// Altijd dezelfde, vrij donkere helderheid: zo blijft witte tekst op elke kleur goed leesbaar.
export function glowColor({ hue, saturation }: FilmColor, opacity: number): string {
  return `hsl(${hue} ${Math.min(75, Math.max(45, saturation))}% 42% / ${opacity})`;
}

const cache = new Map<string, Promise<FilmColor | null>>();

export function loadFilmColor(posterPath: string): Promise<FilmColor | null> {
  const known = cache.get(posterPath);
  if (known) return known;
  const result = new Promise<FilmColor | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onerror = () => resolve(null);
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 36;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return resolve(null);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(dominantColor(context.getImageData(0, 0, canvas.width, canvas.height).data));
      } catch {
        // Dan gewoon de vaste kleuren van de app.
        resolve(null);
      }
    };
    image.src = `https://image.tmdb.org/t/p/w92${posterPath}`;
  });
  cache.set(posterPath, result);
  return result;
}

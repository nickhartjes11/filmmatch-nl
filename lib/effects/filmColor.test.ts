import assert from 'node:assert/strict';
import test from 'node:test';
import { dominantColor, glowColor } from './filmColor.ts';

const pixels = (...groups: Array<[number, [number, number, number]]>) => groups.flatMap(([count, [r, g, b]]) => Array.from({ length: count }, () => [r, g, b, 255]).flat());
const near = (hue: number | undefined, expected: number) => assert.ok(hue !== undefined && Math.min(Math.abs(hue - expected), 360 - Math.abs(hue - expected)) <= 15, `${hue} ligt niet bij ${expected}`);

test('vindt de opvallendste kleur, ook tussen veel zwart en wit', () => {
  near(dominantColor(pixels([70, [5, 5, 5]], [10, [250, 250, 250]], [20, [230, 120, 20]]))?.hue, 29);
  near(dominantColor(pixels([50, [10, 10, 10]], [50, [20, 160, 60]]))?.hue, 137);
  near(dominantColor(pixels([100, [240, 60, 150]]))?.hue, 330);
});

test('zwart-wit of leeg geeft geen kleur', () => {
  assert.equal(dominantColor(pixels([50, [20, 20, 20]], [50, [180, 180, 180]])), null);
  assert.equal(dominantColor([]), null);
});

test('een klein kleurvlekje bepaalt niet de hele pagina', () => {
  assert.equal(dominantColor(pixels([990, [40, 40, 40]], [10, [255, 0, 0]])), null);
});

test('de gloed blijft altijd even donker, zodat tekst leesbaar is', () => {
  assert.equal(glowColor({ hue: 60, saturation: 100 }, 0.5), 'hsl(60 75% 42% / 0.5)');
  assert.equal(glowColor({ hue: 200, saturation: 20 }, 0.5), 'hsl(200 45% 42% / 0.5)');
});

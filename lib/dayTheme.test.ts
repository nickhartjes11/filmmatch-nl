import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY_THEMES, fitsDayTheme, getDayTheme } from './dayTheme.ts';

test('elke weekdag heeft zijn eigen thema', () => {
  const ids = Array.from({ length: 7 }, (_, day) => getDayTheme(new Date(Date.UTC(2026, 11, 28 + day, 12))).id);
  assert.deepEqual(ids, ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']);
});

test('het thema wisselt om middernacht in Nederland, ook in de zomertijd', () => {
  assert.equal(getDayTheme(new Date('2026-12-29T22:59:00Z')).id, 'dinsdag');
  assert.equal(getDayTheme(new Date('2026-12-29T23:00:00Z')).id, 'woensdag');
  assert.equal(getDayTheme(new Date('2027-07-06T21:59:00Z')).id, 'dinsdag');
  assert.equal(getDayTheme(new Date('2027-07-06T22:00:00Z')).id, 'woensdag');
});

test('alleen films die bij de sfeer passen en een goed IMDb-cijfer hebben', () => {
  const theme = (id: string) => DAY_THEMES.find((item) => item.id === id)!;
  const film = (genres: string[], rating = '7.5', rating_source = 'IMDb') => ({ genres, rating, rating_source });
  assert.equal(fitsDayTheme(film(['Komedie', 'Romantiek']), theme('maandag')), true);
  assert.equal(fitsDayTheme(film(['Komedie', 'Misdaad']), theme('maandag')), false);
  assert.equal(fitsDayTheme(film(['Fantasie']), theme('woensdag')), true);
  assert.equal(fitsDayTheme(film(['Drama', 'Fantasie']), theme('donderdag')), false);
  assert.equal(fitsDayTheme(film(['Actie'], '5.9'), theme('vrijdag')), false);
  assert.equal(fitsDayTheme(film(['Actie'], '8.0', 'TMDb'), theme('vrijdag')), false);
  assert.equal(fitsDayTheme({ ...film(['Actie']), imdb_votes: 40 }, theme('vrijdag')), false);
});

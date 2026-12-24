import assert from 'node:assert/strict';
import test from 'node:test';
import { isFeatureFilm } from './featureFilms.ts';

test('documentaires en concerten zijn geen speelfilm', () => {
  assert.equal(isFeatureFilm({ genres: ['Documentaire'] }), false);
  assert.equal(isFeatureFilm({ genres: ['Documentaire', 'Misdaad'] }), false);
  assert.equal(isFeatureFilm({ genres: ['Muziek', 'Documentaire'] }), false);
  assert.equal(isFeatureFilm({ genres: ['Muziek'] }), false);
});

test('speelfilms over muziek blijven staan', () => {
  assert.equal(isFeatureFilm({ genres: ['Drama', 'Muziek', 'Thriller'] }), true);
  assert.equal(isFeatureFilm({ genres: ['Muziek', 'Drama'] }), true);
});

test('zonder bekende genres laten we een film staan', () => {
  assert.equal(isFeatureFilm({ genres: [] }), true);
  assert.equal(isFeatureFilm({}), true);
});

test('comedyspecials zijn geen speelfilm', () => {
  assert.equal(isFeatureFilm({ title: 'Bo Burnham: Inside', genres: ['Komedie'], cast: ['Bo Burnham'] }), false);
  assert.equal(isFeatureFilm({ title: 'John Mulaney: Baby J', genres: ['Komedie', 'TV Film'], cast: ['John Mulaney'] }), false);
  assert.equal(isFeatureFilm({ title: "Hannah Gadsby's Gender Agenda", genres: ['Komedie'], cast: ['Hannah Gadsby', 'James Tom'] }), false);
  assert.equal(isFeatureFilm({ title: 'Baby Cobra', genres: ['Komedie'], cast: [], overview: 'In deze stand-upspecial neemt Ali Wong geen blad voor de mond.' }), false);
});

test('gewone komedies blijven staan', () => {
  assert.equal(isFeatureFilm({ title: 'Anchorman: The Legend of Ron Burgundy', genres: ['Komedie'], cast: ['Will Ferrell'] }), true);
  assert.equal(isFeatureFilm({ title: 'Sister Act', genres: ['Muziek', 'Komedie'], cast: ['Whoopi Goldberg'] }), true);
  assert.equal(isFeatureFilm({ title: 'The Big Sick', genres: ['Komedie', 'Drama'], cast: ['Kumail Nanjiani'], overview: 'Kumail heeft een stand-upshow.' }), true);
});

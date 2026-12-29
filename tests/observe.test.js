import test from 'node:test';
import assert from 'node:assert/strict';
import { hourScore, bestSlot, recommendation, scoreLabel } from '../js/core/observe.js';

test('ciel clair, nuit noire, sans Lune : excellent', () => {
  const s = hourScore({ cloud: 0, humidity: 55, wind: 5, sunAlt: -30, moonAlt: -20, moonIllum: 0.9 });
  assert.ok(s.score >= 90, 'score ' + s.score); assert.equal(s.label, 'Excellent');
});
test('ciel couvert : mauvais quelle que soit l’obscurité', () => {
  const s = hourScore({ cloud: 100, humidity: 90, wind: 10, sunAlt: -40, moonAlt: -10, moonIllum: 0 });
  assert.ok(s.score < 20, 'score ' + s.score);
});
test('en plein jour le score est plafonné à 10', () => {
  assert.ok(hourScore({ cloud: 0, humidity: 40, wind: 0, sunAlt: 20 }).score <= 10);
});
test('la pleine Lune haute dégrade le score', () => {
  const sans = hourScore({ cloud: 10, sunAlt: -25, moonAlt: -5, moonIllum: 1 }).score;
  const avec = hourScore({ cloud: 10, sunAlt: -25, moonAlt: 50, moonIllum: 1 }).score;
  assert.ok(avec < sans - 10, sans + ' vs ' + avec);
});
test('le vent fort et l’humidité dégradent le score', () => {
  const base = hourScore({ cloud: 0, humidity: 50, wind: 5, sunAlt: -25 }).score;
  assert.ok(hourScore({ cloud: 0, humidity: 50, wind: 45, sunAlt: -25 }).score < base);
  assert.ok(hourScore({ cloud: 0, humidity: 98, wind: 5, sunAlt: -25 }).score < base);
});
test('meilleur créneau de 2 h', () => {
  const t0 = Date.UTC(2027, 0, 10, 17);
  const scores = [5, 20, 40, 85, 90, 30, 10]; const alts = [-5, -14, -20, -30, -35, -30, -20];
  const hours = scores.map((s, i) => ({ time: new Date(t0 + i * 3600e3), score: s, sunAlt: alts[i] }));
  const b = bestSlot(hours, 2);
  assert.equal(b.start.toISOString(), new Date(t0 + 3 * 3600e3).toISOString());
  assert.equal(b.end.toISOString(), new Date(t0 + 5 * 3600e3).toISOString());
  assert.equal(b.score, 88);
  assert.equal(bestSlot([{ time: new Date(), score: 50, sunAlt: -3 }]), null);
});
test('recommandations en français', () => {
  assert.equal(recommendation({ slot: { score: 85 } }).verdict, 'Sortez observer !');
  assert.match(recommendation({ slot: { score: 60 }, moonIllum: 0.9, moonUpDuringSlot: true }).text, /Lune/);
  assert.equal(recommendation({ slot: null }).verdict, 'Pas de nuit noire');
  assert.equal(scoreLabel(45), 'Moyen');
});

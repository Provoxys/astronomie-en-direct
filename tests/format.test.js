import test from 'node:test';
import assert from 'node:assert/strict';
import { fmtTime, fmtDate, fmtNum, fmtDeg, fmtMag, cardinal, fmtDistanceKm, fmtDuration, zonedToDate, localParts, fmtRA, fmtDec, normalize, escapeHtml, localNoon } from '../js/core/format.js';

const nb = s => s.replace(/[\u202f\u00a0]/g, ' ');
test('heure sur 24 h, fuseau du lieu', () => {
  const d = new Date('2026-12-29T20:05:00Z');
  assert.equal(fmtTime(d, 'Europe/Paris'), '21:05');
  assert.equal(fmtTime(d, 'America/Montreal'), '15:05');
  assert.equal(fmtTime(new Date('2026-07-01T23:30:00Z'), 'Europe/Paris'), '01:30');
});
test('dates en français', () => {
  assert.equal(fmtDate(new Date('2026-12-29T12:00:00Z'), 'Europe/Paris'), 'mardi 29 décembre 2026');
  assert.equal(fmtDate(new Date('2027-08-02T12:00:00Z'), 'Europe/Paris', { day: 'numeric', month: 'long' }), '2 août');
});
test('nombres : virgule décimale et espace des milliers', () => {
  assert.equal(fmtNum(3.14159, 2), '3,14');
  assert.equal(nb(fmtNum(27599.4, 0)), '27 599');
  assert.equal(fmtDeg(45.26, 1), '45,3°');
  assert.equal(fmtMag(-1.46), '−1,5');
});
test('points cardinaux français', () => {
  assert.equal(cardinal(0), 'N'); assert.equal(cardinal(225), 'SO'); assert.equal(cardinal(270), 'O'); assert.equal(cardinal(292), 'ONO');
  assert.equal(cardinal(359), 'N'); assert.equal(cardinal(135, true), 'sud-est');
});
test('distances et durées', () => {
  assert.equal(nb(fmtDistanceKm(384400)), '384 400 km');
  assert.equal(fmtDistanceKm(149597870.7 * 5.2), '5,200 UA');
  assert.equal(fmtDuration(95 * 60000), '1 h 35');
  assert.equal(fmtDuration(42 * 60000), '42 min');
});
test('heure locale ↔ Date, y compris aux changements d’heure', () => {
  const d = zonedToDate('2027-03-28', '12:00', 'Europe/Paris'); assert.equal(d.toISOString(), '2027-03-28T10:00:00.000Z');
  const w = zonedToDate('2026-12-29', '22:00', 'Europe/Paris'); assert.equal(w.toISOString(), '2026-12-29T21:00:00.000Z');
  assert.deepEqual(localParts(w, 'Europe/Paris'), { date: '2026-12-29', time: '22:00' });
  assert.equal(localNoon(new Date('2026-12-29T03:00:00Z'), 'Europe/Paris').toISOString(), '2026-12-29T11:00:00.000Z');
});
test('coordonnées célestes', () => { assert.equal(fmtRA(5.919), '5 h 55 min'); assert.equal(fmtDec(-16.716), '−16° 43′'); });
test('recherche insensible aux accents et échappement HTML', () => {
  assert.equal(normalize('Andromède  '), 'andromede');
  assert.equal(escapeHtml('<b>"Véga" & co</b>'), '&lt;b&gt;&quot;Véga&quot; &amp; co&lt;/b&gt;');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as A from 'astronomy-engine';
import { generateEvents, solarEclipses, oppositions, seasons } from '../js/core/events.js';
import { makeICS, foldLine, icsEscape } from '../js/core/ics.js';

const showers = JSON.parse(fs.readFileSync(new URL('../data/meteors.json', import.meta.url), 'utf8'));
const start = new Date('2027-01-01T00:00:00Z');
const all = generateEvents(A, { start, days: 365, lat: 48.8566, lon: 2.3522, showers });
const day = d => d.toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.abs(+a - +new Date(b)) / 86400e3;

test('événements 2027 : liste triée, identifiants uniques, dates dans l’intervalle', () => {
  assert.ok(all.length > 60, 'nombre d’événements : ' + all.length);
  for (let i = 1; i < all.length; i++) assert.ok(+all[i - 1].date <= +all[i].date);
  assert.equal(new Set(all.map(e => e.id)).size, all.length);
  for (const e of all) { assert.ok(+e.date >= +start && +e.date < +start + 365 * 86400e3); assert.ok(e.title); }
});

test('éclipse annulaire de Soleil du 6 février 2027', () => {
  const e = all.find(x => x.type === 'eclipse' && x.kind === 'annular' && /Soleil/.test(x.title));
  assert.ok(e, 'éclipse annulaire trouvée');
  assert.equal(day(e.date), '2027-02-06');
  assert.match(e.title, /annulaire/);
});

test('opposition de Mars vers le 19 février 2027', () => {
  const e = all.find(x => x.type === 'opposition' && x.body === 'Mars');
  assert.ok(e, 'opposition de Mars trouvée');
  assert.ok(daysBetween(e.date, '2027-02-19T12:00:00Z') < 1.5, e.date.toISOString());
});

test('équinoxe de mars 2027 : 20 mars', () => {
  const e = all.find(x => x.type === 'saison' && /Équinoxe de mars/.test(x.title));
  assert.ok(e); assert.equal(day(e.date), '2027-03-20');
});

test('éclipse totale de Soleil du 2 août 2027', () => {
  const e = all.find(x => x.type === 'eclipse' && x.kind === 'total' && /Soleil/.test(x.title));
  assert.ok(e, 'éclipse totale trouvée');
  assert.equal(day(e.date), '2027-08-02');
});

test('phases de Lune : environ une par semaine, alternance cohérente', () => {
  const ph = all.filter(e => e.type === 'lune' || e.type === 'superlune');
  assert.ok(ph.length >= 48 && ph.length <= 52, 'phases : ' + ph.length);
  for (let i = 1; i < ph.length; i++) assert.equal(ph[i].quarter, (ph[i - 1].quarter + 1) % 4);
});

test('pluies d’étoiles filantes : Perséides et Géminides présentes', () => {
  const m = all.filter(e => e.type === 'meteores');
  assert.ok(m.some(e => /Perséides/.test(e.title) && e.date.getUTCMonth() === 7));
  assert.ok(m.some(e => /Géminides/.test(e.title) && e.date.getUTCMonth() === 11));
});

test('export .ics : structure RFC 5545, dates UTC, échappement et pliage', () => {
  const ecl = all.filter(e => e.type === 'eclipse');
  const ics = makeICS(ecl.map(e => ({ uid: e.id + '@astronomie-en-direct', start: e.date, title: e.icon + ' ' + e.title, description: e.desc, location: 'Paris' })), { now: new Date('2026-12-29T00:00:00Z') });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, ecl.length);
  assert.equal((ics.match(/END:VEVENT/g) || []).length, ecl.length);
  assert.match(ics, /DTSTART:20270206T\d{6}Z/);
  assert.match(ics, /DTSTART:20270802T\d{6}Z/);
  assert.ok(!/[^\r]\n/.test(ics), 'fins de ligne CRLF');
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, 'ligne trop longue : ' + line);
  assert.equal(icsEscape('a;b,c\\d\ne'), 'a\\;b\\,c\\\\d\\ne');
  const long = 'DESCRIPTION:' + 'é'.repeat(80);
  const folded = foldLine(long).split('\r\n');
  assert.ok(folded.length > 1);
  for (const l of folded) assert.ok(new TextEncoder().encode(l).length <= 75);
  assert.equal(folded.map((l, i) => i ? l.slice(1) : l).join(''), long);
});

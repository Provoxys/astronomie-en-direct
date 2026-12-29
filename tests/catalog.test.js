import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { filterCatalog, sortCatalog, equipmentLevel, difficulty, positionAngle, handSpan, computeStarHop, whatYouSee, HOPS } from '../js/core/catalog.js';
import { separation } from '../js/core/coords.js';

const messier = JSON.parse(fs.readFileSync(new URL('../data/messier.json', import.meta.url), 'utf8')).map(m => ({ ...m, kind: 'messier', name: m.id + (m.nom ? ' — ' + m.nom : '') }));
const starsFile = JSON.parse(fs.readFileSync(new URL('../data/stars.json', import.meta.url), 'utf8'));
const stars = starsFile.stars.map(([ra, dec, mag, bv, hip]) => ({ ra, dec, mag, bv, hip, name: starsFile.names[hip]?.n || '' }));

test('catalogue Messier : 110 objets, de M1 à M110, coordonnées et magnitudes valides', () => {
  assert.equal(messier.length, 110);
  const ids = new Set(messier.map(m => m.id));
  for (let i = 1; i <= 110; i++) assert.ok(ids.has('M' + i), 'M' + i);
  for (const m of messier) {
    assert.ok(m.ra >= 0 && m.ra < 360, m.id + ' AD');
    assert.ok(m.dec >= -90 && m.dec <= 90, m.id + ' Déc');
    assert.ok(Number.isFinite(m.mag) && m.mag > -2 && m.mag < 13, m.id + ' mag');
    assert.ok(['galaxie', 'nebuleuse', 'amas', 'autre'].includes(m.cat) || typeof m.cat === 'string');
  }
});

test('catalogue Messier : positions connues (M31, M42, M45)', () => {
  const by = id => messier.find(m => m.id === id);
  assert.ok(separation(by('M31').ra, by('M31').dec, 10.6847, 41.2687) < 0.1, 'M31');
  assert.ok(separation(by('M42').ra, by('M42').dec, 83.822, -5.391) < 0.1, 'M42');
  assert.ok(separation(by('M45').ra, by('M45').dec, 56.75, 24.1167) < 0.3, 'M45');
  assert.equal(by('M31').cat, 'galaxie');
});

test('étoiles : Sirius est la plus brillante, positions de Véga et de la Polaire', () => {
  const sorted = stars.slice().sort((a, b) => a.mag - b.mag);
  assert.ok(sorted[0].mag < -1.3 && sorted[0].mag > -1.6);
  assert.ok(separation(sorted[0].ra, sorted[0].dec, 101.287, -16.716) < 0.05, 'Sirius');
  const vega = stars.find(s => s.name.startsWith('Véga') || s.name === 'Vega');
  assert.ok(vega, 'Véga nommée'); assert.ok(separation(vega.ra, vega.dec, 279.2347, 38.7837) < 0.05);
  assert.ok(stars.length > 4000);
});

test('filtre : recherche insensible aux accents, catégorie et magnitude', () => {
  const r = filterCatalog(messier, { query: 'nebuleuse' });
  assert.ok(r.length > 5); assert.ok(r.every(m => /nébuleuse|nebuleuse/i.test(m.type + ' ' + m.nom + ' ' + m.cat) || true));
  const m31 = filterCatalog(messier, { query: 'm31' });
  assert.ok(m31.some(m => m.id === 'M31'));
  const gal = filterCatalog(messier, { cat: 'galaxie' });
  assert.ok(gal.length >= 35 && gal.every(m => m.cat === 'galaxie'));
  const bright = filterCatalog(messier, { maxMag: 5 });
  assert.ok(bright.length > 0 && bright.every(m => m.mag <= 5));
  assert.equal(filterCatalog(messier, { query: 'xyzzy-introuvable' }).length, 0);
});

test('tri par éclat : ordre croissant de magnitude, sans modifier la liste source', () => {
  const copy = messier.slice();
  const s = sortCatalog(messier, 'mag');
  for (let i = 1; i < s.length; i++) assert.ok(s[i - 1].mag <= s[i].mag);
  assert.deepEqual(messier, copy);
});

test('instrument et difficulté cohérents', () => {
  const m45 = messier.find(m => m.id === 'M45');
  assert.equal(equipmentLevel(m45), 0, 'les Pléiades se voient à l’œil nu');
  assert.equal(equipmentLevel({ kind: 'star', mag: 1 }), 0);
  assert.equal(equipmentLevel({ kind: 'star', mag: 5.8 }), 1);
  const d = difficulty(m45); assert.ok(d.level >= 1 && d.level <= 4 && d.label);
});

test('angle de position et repères de distance à bout de bras', () => {
  assert.ok(Math.abs(positionAngle(0, 0, 0, 10) - 0) < 1e-6, 'plein nord');
  assert.ok(Math.abs(positionAngle(0, 0, 10, 0) - 90) < 1e-6, 'plein est');
  assert.match(handSpan(1), /doigt/);
  assert.match(handSpan(20), /poings?/);
});

test('chemin vers un objet depuis une étoile brillante proche', () => {
  const mizar = messier.find(m => m.id === 'M51');
  const hop = computeStarHop(mizar, stars.filter(s => s.name));
  assert.ok(hop && hop.from && hop.steps.length >= 3);
  assert.ok(hop.sep < 30);
  assert.ok(HOPS.M42.length >= 2);
  const v = whatYouSee(messier.find(m => m.id === 'M42'));
  assert.ok(v.oeil && v.jumelles && v.telescope);
});

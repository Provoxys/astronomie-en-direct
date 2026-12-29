import test from 'node:test';
import assert from 'node:assert/strict';
import { exportJournal, validateEntries, mergeEntries } from '../js/core/journal.js';

const entries = [
  { id: 'a1', date: '2026-12-20', heure: '22:10', lieu: 'Paris', objet: 'M42 — Grande nébuleuse d’Orion', instrument: 'Jumelles 10×50', conditions: 'Ciel clair', notes: 'Trapèze visible', note: 4 },
  { id: 'a2', date: '2026-12-24', heure: '21:00', lieu: 'Causse', objet: 'Jupiter', instrument: 'Dobson 200 mm', conditions: '', notes: 'Bandes et 4 lunes', note: 5 }
];

test('export : enveloppe JSON avec la liste des observations', () => {
  const out = exportJournal(entries, new Date('2026-12-29T04:00:00Z'));
  assert.equal(out.application, 'Astronomie en direct');
  assert.equal(out.version, 1);
  assert.equal(out.exporte, '2026-12-29T04:00:00.000Z');
  assert.deepEqual(out.observations, entries);
});

test('aller-retour export → import : données identiques', () => {
  const text = JSON.stringify(exportJournal(entries), null, 2);
  assert.deepEqual(validateEntries(JSON.parse(text)), entries);
  assert.deepEqual(validateEntries(JSON.parse(JSON.stringify(entries))), entries);
});

test('import : normalisation, bornes de la note, entrées incomplètes ignorées', () => {
  const r = validateEntries({ observations: [
    { date: '2026-12-01T00:00:00', objet: 'Saturne', note: 9 },
    { date: '2026-12-02', objet: 'Lune', note: -3, heure: '23:15:00' },
    { date: '2026-12-03' }, null, 'texte', { objet: 'sans date' }
  ] });
  assert.equal(r.length, 2);
  assert.equal(r[0].date, '2026-12-01'); assert.equal(r[0].note, 5);
  assert.equal(r[1].note, 0); assert.equal(r[1].heure, '23:15');
  assert.ok(r[0].id && r[0].lieu === '');
});

test('import : format invalide rejeté', () => {
  assert.throws(() => validateEntries({ foo: 1 }), /Format invalide/);
  assert.throws(() => validateEntries(null), /Format invalide/);
  assert.throws(() => validateEntries('[]'), /Format invalide/);
});

test('fusion : pas de doublon d’identifiant, tri du plus récent au plus ancien', () => {
  const existing = [entries[0]];
  const imported = validateEntries(exportJournal([entries[0], entries[1], { ...entries[1], id: 'a3', date: '2026-12-22' }]));
  const { list, added } = mergeEntries(existing, imported);
  assert.equal(added, 2);
  assert.deepEqual(list.map(e => e.id), ['a2', 'a3', 'a1']);
  const again = mergeEntries(list, imported);
  assert.equal(again.added, 0); assert.equal(again.list.length, 3);
});

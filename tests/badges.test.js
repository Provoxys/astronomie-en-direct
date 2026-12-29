import test from 'node:test';
import assert from 'node:assert/strict';
import { journalStats, earnedBadges, nightChallenges } from '../js/core/badges.js';
import { showerActivity } from '../js/skyfx.js';
import fs from 'node:fs';

test('statistiques du journal pour les badges', () => {
  const st = journalStats([
    { objet: 'M42 — Grande nébuleuse d’Orion', date: '2026-12-20', lieu: 'Paris' },
    { objet: 'M31', date: '2026-12-21', lieu: 'Causse' },
    { objet: 'Jupiter', date: '2026-12-21', lieu: 'Paris' },
    { objet: 'La Lune', date: '2026-12-22', lieu: '' }
  ]);
  assert.equal(st.total, 4); assert.equal(st.messier, 2); assert.equal(st.planets, 1); assert.equal(st.moon, true); assert.equal(st.nights, 3); assert.equal(st.places, 2);
  const b = earnedBadges(st);
  assert.ok(b.includes('first') && b.includes('moon') && b.includes('nights') && b.includes('places'));
  assert.ok(!b.includes('five'));
});

test('défis de la nuit construits à partir des objets proposés', () => {
  const c = nightChallenges([{ kind: 'planet', name: 'Jupiter' }, { kind: 'messier', name: 'M42' }], { showers: [{ nom: 'Quadrantides' }] });
  assert.ok(c.some(x => x.titre.includes('Jupiter')));
  assert.ok(c.some(x => x.texte.includes('Quadrantides')));
  assert.ok(c.some(x => x.id === 'log'));
});

test('activité des essaims : Quadrantides début janvier, aucune mi-mars', () => {
  const list = JSON.parse(fs.readFileSync(new URL('../data/meteors.json', import.meta.url), 'utf8'));
  const jan = showerActivity(list, new Date('2027-01-03T22:00:00Z'));
  assert.ok(jan.active.some(s => s.nom === 'Quadrantides'));
  assert.ok(jan.rate > 0);
  const aug = showerActivity(list, new Date('2027-08-12T22:00:00Z'));
  assert.ok(aug.active.some(s => s.nom === 'Perséides'));
  assert.equal(showerActivity(list, new Date('2027-03-10T22:00:00Z')).active.length, 0);
});

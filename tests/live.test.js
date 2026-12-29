import test from 'node:test';
import assert from 'node:assert/strict';
import { flareClass, kpLevel, geomagneticLat, auroraBoundary, ovationAt, auroraChance, formatCountdown, auToLD, diameterFromH, parseNeoFeed, latestWind } from '../js/core/live.js';

test('classe des éruptions selon le flux X', () => {
  assert.equal(flareClass(1.2e-6), 'C1,2');
  assert.equal(flareClass(5.4e-5), 'M5,4');
  assert.equal(flareClass(2e-4), 'X2,0');
  assert.equal(flareClass(4.15e-7), 'B4,2');
  assert.equal(flareClass(0), '—');
});

test('niveau Kp : échelle G de la NOAA', () => {
  assert.equal(kpLevel(2).label, 'Calme');
  assert.equal(kpLevel(5).g, 'G1');
  assert.equal(kpLevel(7.3).g, 'G3');
  assert.equal(kpLevel(9).g, 'G5');
});

test('latitude géomagnétique : Paris ≈ 51°, Tromsø élevée', () => {
  const paris = geomagneticLat(48.8566, 2.3522);
  assert.ok(paris > 47 && paris < 55, 'Paris ' + paris);
  assert.ok(geomagneticLat(69.65, 18.96) > 64);
});

test('limite de l’aurore descend quand Kp augmente', () => {
  assert.ok(auroraBoundary(2) > auroraBoundary(6));
  assert.equal(auroraBoundary(0), 66.5);
});

test('OVATION : valeur au point de grille le plus proche, longitude 0–359', () => {
  const ov = { coordinates: [[0, 60, 5], [2, 49, 12], [358, 49, 7], [2, -49, 3]] };
  assert.equal(ovationAt(ov, 48.9, 2.3), 12);
  assert.equal(ovationAt(ov, 49, -1.6), 7);
  assert.equal(ovationAt(null, 0, 0), null);
});

test('chance d’aurore : faible à Paris par temps calme, forte à Tromsø pendant une tempête', () => {
  const paris = auroraChance({ kp: 2, ovationProb: 0, lat: 48.8566, lon: 2.3522 });
  assert.ok(paris.pct < 10, 'Paris ' + paris.pct);
  const tromso = auroraChance({ kp: 6, ovationProb: 55, lat: 69.65, lon: 18.96 });
  assert.ok(tromso.pct >= 55, 'Tromsø ' + tromso.pct);
  assert.equal(auroraChance({ kp: null, ovationProb: null, lat: 0, lon: 0 }).pct, null);
  const onlyKp = auroraChance({ kp: 8, ovationProb: null, lat: 69.65, lon: 18.96 });
  assert.equal(onlyKp.source, 'Kp'); assert.ok(onlyKp.pct > 50);
});

test('compte à rebours en français', () => {
  assert.equal(formatCountdown(3661000), 'T− 01:01:01');
  assert.equal(formatCountdown(90061000), 'T− 1 j 01:01:01');
  assert.equal(formatCountdown(-5000), 'T+ 00:00:05');
});

test('conversions astéroïdes', () => {
  assert.ok(Math.abs(auToLD(0.00257) - 1) < 0.01);
  const d = diameterFromH(22); assert.ok(d > 100 && d < 200, 'diamètre ' + d);
});

test('NeoWs : extraction et tri des passages proches', () => {
  const feed = { near_earth_objects: { '2027-01-02': [{ name: '(2027 AB)', absolute_magnitude_h: 24, is_potentially_hazardous_asteroid: false, estimated_diameter: { meters: { estimated_diameter_min: 10, estimated_diameter_max: 30 } }, close_approach_data: [{ epoch_date_close_approach: Date.UTC(2027, 0, 2, 3), miss_distance: { lunar: '2.5', kilometers: '961000' }, relative_velocity: { kilometers_per_second: '12.3' } }] }],
    '2027-01-01': [{ name: '433 Eros', absolute_magnitude_h: 10.4, close_approach_data: [{ epoch_date_close_approach: Date.UTC(2027, 0, 1, 3), miss_distance: { lunar: '50', kilometers: '1' }, relative_velocity: { kilometers_per_second: '5' } }] }] } };
  const r = parseNeoFeed(feed, new Date('2026-12-29'));
  assert.deepEqual(r.map(x => x.name), ['433 Eros', '2027 AB']);
  assert.equal(r[1].ld, 2.5); assert.equal(r[1].dMax, 30);
  assert.equal(parseNeoFeed(feed, new Date('2027-01-05')).length, 0);
});

test('vent solaire : dernière mesure active', () => {
  const rows = [{ time_tag: '2026-12-29T04:51:00', active: true, proton_speed: 402 }, { time_tag: '2026-12-29T04:52:00', active: false, proton_speed: 450 }, { time_tag: '2026-12-29T04:50:00', active: true, proton_speed: 404 }];
  assert.equal(latestWind(rows).proton_speed, 402);
  assert.equal(latestWind([]), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as sat from 'satellite.js';
import * as A from 'astronomy-engine';
import { parseTLE, tleAgeDays, satState, isSunlit, predictPasses, groundTrack } from '../js/core/iss.js';

const tleText = fs.readFileSync(new URL('./fixtures/iss.tle', import.meta.url), 'utf8');
const tle = parseTLE(tleText);
const satrec = sat.twoline2satrec(tle.l1, tle.l2);
// Époque du TLE : année 2026, jour 361,63677579
const epoch = new Date(Date.UTC(2026, 0, 1) + (361.63677579 - 1) * 86400e3);

test('TLE ISS : lecture du nom et des deux lignes', () => {
  assert.equal(tle.name, 'ISS (ZARYA)');
  assert.ok(tle.l1.startsWith('1 25544'));
  assert.ok(tle.l2.startsWith('2 25544'));
  assert.throws(() => parseTLE('rien'));
  const age = tleAgeDays(tle.l1, new Date(+epoch + 2 * 86400e3));
  assert.ok(Math.abs(age - 2) < 0.01, 'âge ' + age);
});

test('propagation SGP4 : orbite basse cohérente (altitude, vitesse, inclinaison)', () => {
  let maxLat = 0;
  for (let m = 0; m < 100; m += 2) {
    const s = satState(sat, satrec, new Date(+epoch + m * 60e3));
    assert.ok(s, 'état calculé');
    assert.ok(s.height > 380 && s.height < 470, 'altitude ' + s.height);
    assert.ok(s.speedKmh > 27000 && s.speedKmh < 28200, 'vitesse ' + s.speedKmh);
    assert.ok(s.lat >= -90 && s.lat <= 90 && s.lon >= -180 && s.lon <= 180);
    maxLat = Math.max(maxLat, Math.abs(s.lat));
  }
  assert.ok(maxLat > 49 && maxLat < 52.5, 'latitude max proche de l’inclinaison 51,6° : ' + maxLat);
});

test('propagation : retour proche de la position initiale après une période (~92,9 min)', () => {
  const period = 1440 / 15.50019224;
  const a = satState(sat, satrec, epoch), b = satState(sat, satrec, new Date(+epoch + period * 60e3));
  const d = Math.hypot(a.eci.x - b.eci.x, a.eci.y - b.eci.y, a.eci.z - b.eci.z);
  assert.ok(d < 400, 'écart après une période : ' + d + ' km');
  const half = satState(sat, satrec, new Date(+epoch + period * 30e3));
  assert.ok(Math.hypot(a.eci.x - half.eci.x, a.eci.y - half.eci.y, a.eci.z - half.eci.z) > 10000);
});

test('éclairement : satellite du côté du Soleil éclairé, dans l’ombre sinon', () => {
  assert.equal(isSunlit({ x: 6800, y: 0, z: 0 }, [1.5e8, 0, 0]), true);
  assert.equal(isSunlit({ x: -6800, y: 0, z: 0 }, [1.5e8, 0, 0]), false);
  assert.equal(isSunlit({ x: -6800, y: 6500, z: 0 }, [1.5e8, 0, 0]), true);
});

test('passages au-dessus de Paris sur 5 jours : chronologie et hauteurs valides', () => {
  const obs = { lat: 48.8566, lon: 2.3522, elev: 35 };
  const env = { sunEci: d => { const v = A.GeoVector(A.Body.Sun, d, true); return [v.x * 149597870.7, v.y * 149597870.7, v.z * 149597870.7]; }, sunAlt: d => { const e = A.Equator(A.Body.Sun, d, new A.Observer(obs.lat, obs.lon, obs.elev), true, true); return A.Horizon(d, obs ? new A.Observer(obs.lat, obs.lon, obs.elev) : null, e.ra, e.dec).altitude; } };
  const passes = predictPasses(sat, satrec, obs, epoch, 5 * 24, env);
  assert.ok(passes.length >= 5, 'passages : ' + passes.length);
  for (const p of passes) {
    assert.ok(+p.start < +p.max && +p.max < +p.end);
    assert.ok(p.maxEl >= 10 && p.maxEl <= 90);
    const dur = (+p.end - +p.start) / 60e3;
    assert.ok(dur > 1 && dur < 15, 'durée ' + dur);
    for (const az of [p.startAz, p.maxAz, p.endAz]) assert.ok(az >= 0 && az < 360);
    if (p.visible) { assert.ok(p.visStart && p.visEnd); assert.ok(p.mag != null && p.mag < 4); }
  }
  for (let i = 1; i < passes.length; i++) assert.ok(+passes[i].start > +passes[i - 1].end);
});

test('trace au sol : points continus', () => {
  const tr = groundTrack(sat, satrec, epoch, 10, 10, 1);
  assert.equal(tr.length, 21);
  for (const [lon, lat] of tr) { assert.ok(lon >= -180 && lon <= 180 && lat >= -52 && lat <= 52); }
});

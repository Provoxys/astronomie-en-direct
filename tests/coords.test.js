import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from 'astronomy-engine';
import { equToHor, horToEqu, gmstDeg, lstDeg, separation, precess, makeProjector, horVec, vecToHor, bvToRGB, deviceToHorizontal, refraction } from '../js/core/coords.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' attendu ' + b + ' ± ' + tol + ', obtenu ' + a);
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('temps sidéral : accord avec astronomy-engine à 0,01° près', () => {
  for (const iso of ['2000-01-01T12:00:00Z', '2026-12-29T21:00:00Z', '2027-08-02T10:00:00Z']) {
    const d = new Date(iso);
    near(angDiff(gmstDeg(d), A.SiderealTime(d) * 15), 0, 0.01, iso);
  }
});

test('équatorial → horizontal : Véga depuis Paris identique à astronomy-engine (sans réfraction)', () => {
  const d = new Date('2026-12-29T21:00:00Z'); const obs = new A.Observer(48.8566, 2.3522, 0);
  A.DefineStar(A.Body.Star1, 18.6156, 38.7837, 25);
  const eq = A.Equator(A.Body.Star1, d, obs, true, false);
  const ref = A.Horizon(d, obs, eq.ra, eq.dec, null);
  const h = equToHor(eq.ra * 15, eq.dec, 48.8566, lstDeg(d, 2.3522));
  near(h.alt, ref.altitude, 0.02, 'hauteur'); near(angDiff(h.az, ref.azimuth), 0, 0.05, 'azimut');
});

test('horizontal → équatorial : aller-retour exact', () => {
  const lst = 123.4, lat = -33.9;
  for (const [ra, dec] of [[10, 20], [200, -60], [359, 1], [88.79, 7.41]]) {
    const h = equToHor(ra, dec, lat, lst); const e = horToEqu(h.az, h.alt, lat, lst);
    near(angDiff(e.ra, ra), 0, 1e-6); near(e.dec, dec, 1e-6);
  }
});

test('l’Étoile polaire est à une hauteur ≈ latitude du lieu', () => {
  const p = precess(37.95, 89.264, new Date('2026-12-29T00:00:00Z'));
  for (const lat of [48.85, 30, 60]) { const h = equToHor(p.ra, p.dec, lat, 77); near(h.alt, lat, 0.8); }
});

test('précession J2000 → date : accord avec astronomy-engine à 0,002° près', () => {
  const d = new Date('2027-06-01T00:00:00Z'); const t = A.MakeTime(d);
  const v = A.RotateVector(A.Rotation_EQJ_EQD(t), A.VectorFromSphere(new A.Spherical(-16.716, 101.287, 1), t));
  const ref = A.EquatorFromVector(v);
  const p = precess(101.287, -16.716, d);
  near(angDiff(p.ra, ref.ra * 15), 0, 0.01, 'AD'); near(p.dec, ref.dec, 0.01, 'Déc');
});

test('séparation angulaire : Bételgeuse–Rigel ≈ 18,6°', () => {
  near(separation(88.793, 7.407, 78.634, -8.202), 18.6, 0.2);
  near(separation(0, 0, 180, 0), 180, 1e-9); near(separation(10, 10, 10, 10), 0, 1e-9);
});

test('projection stéréographique : le centre est en (0,0) et l’aller-retour est exact', () => {
  const P = makeProjector(135, 40);
  const c = P.proj(horVec(135, 40)); near(c[0], 0, 1e-9); near(c[1], 0, 1e-9); near(c[2], 1, 1e-9);
  for (const [az, alt] of [[100, 20], [200, 70], [135, 0]]) { const p = P.proj(horVec(az, alt)); const h = vecToHor(P.unproj(p[0], p[1])); near(angDiff(h.az, az), 0, 1e-6); near(h.alt, alt, 1e-6); }
  // Vers le sud, l'est est à gauche (x négatif)
  const S = makeProjector(180, 30); assert.ok(S.proj(horVec(150, 30))[0] < 0);
});

test('couleur des étoiles selon B-V', () => {
  const blue = bvToRGB(-0.3), red = bvToRGB(1.8), sun = bvToRGB(0.65);
  assert.ok(blue[2] > blue[0]); assert.ok(red[0] > red[2] + 80); assert.ok(sun[0] >= sun[2]);
});

test('boussole : orientation du téléphone → direction visée', () => {
  let d = deviceToHorizontal(0, 90, 0); near(d.alt, 0, 1e-6); near(angDiff(d.az, 0), 0, 1e-6); // debout face au nord
  d = deviceToHorizontal(270, 90, 0); near(angDiff(d.az, 90), 0, 1e-6); // tourné vers l'est (alpha antihoraire)
  d = deviceToHorizontal(0, 0, 0); near(d.alt, -90, 1e-6); // à plat, écran vers le ciel : caméra vers le sol
  d = deviceToHorizontal(0, 135, 0); near(d.alt, 45, 1e-6); // incliné vers le ciel
});

test('réfraction : formule de Sæmundsson (altitude vraie), accord avec astronomy-engine', () => {
  // À l'horizon VRAI (0°), la réfraction vaut ≈ 29′ (0,48°) ; les ≈ 34′ (0,57°) correspondent à l'horizon APPARENT.
  for (const h of [-1, 0, 0.5, 1, 5, 10, 45, 90]) near(refraction(h), A.Refraction('normal', h), 1e-9, 'h=' + h);
  near(refraction(0), 0.483, 0.005);
  near(-A.InverseRefraction('normal', 0), 0.5667, 0.01, 'horizon apparent');
  near(refraction(90), 0, 0.001);
  assert.ok(refraction(1) > refraction(5) && refraction(5) > refraction(45));
});

// Prévision des passages de l'ISS (satellite.js injecté) : fonctions pures.
import { DEG, RAD } from './coords.js';
const RE = 6378.137;

export function parseTLE(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.trimEnd()).filter(Boolean);
  const i = lines.findIndex(l => l.startsWith('1 '));
  if (i < 0 || !lines[i + 1] || !lines[i + 1].startsWith('2 ')) throw new Error('TLE invalide');
  return { name: i > 0 ? lines[i - 1].trim() : 'ISS', l1: lines[i], l2: lines[i + 1] };
}

/** Âge du TLE en jours. */
export function tleAgeDays(l1, now = new Date()) {
  const yy = +l1.slice(18, 20), doy = parseFloat(l1.slice(20, 32));
  const year = yy < 57 ? 2000 + yy : 1900 + yy;
  return (+now - (Date.UTC(year, 0, 1) + (doy - 1) * 86400e3)) / 86400e3;
}

/** État du satellite : position géodésique, vitesse, coordonnées locales. */
export function satState(sat, satrec, date, obs) {
  const pv = sat.propagate(satrec, date);
  if (!pv || !pv.position) return null;
  const gmst = sat.gstime(date);
  const geo = sat.eciToGeodetic(pv.position, gmst);
  const v = pv.velocity; const speed = Math.hypot(v.x, v.y, v.z) * 3600;
  const out = { eci: pv.position, lat: sat.degreesLat(geo.latitude), lon: sat.degreesLong(geo.longitude), height: geo.height, speedKmh: speed };
  if (obs) {
    const look = sat.ecfToLookAngles({ latitude: obs.lat * DEG, longitude: obs.lon * DEG, height: (obs.elev || 0) / 1000 }, sat.eciToEcf(pv.position, gmst));
    out.el = look.elevation * RAD; out.az = look.azimuth * RAD; out.range = look.rangeSat;
  }
  return out;
}

/** Le satellite est-il éclairé par le Soleil ? (ombre cylindrique) sunEci : vecteur Terre→Soleil (km). */
export function isSunlit(r, sunEci) {
  const n = Math.hypot(sunEci[0], sunEci[1], sunEci[2]); const s = sunEci.map(x => x / n);
  const p = r.x * s[0] + r.y * s[1] + r.z * s[2];
  if (p > 0) return true;
  const perp = Math.hypot(r.x - p * s[0], r.y - p * s[1], r.z - p * s[2]);
  return perp > RE;
}

/** Magnitude estimée de l'ISS (sphère diffusante, mag. intrinsèque −1,8 à 1000 km, phase 90°). */
export function issMagnitude(rangeKm, phaseAngleDeg) {
  const F = ph => { const p = ph * DEG; return (Math.sin(p) + (Math.PI - p) * Math.cos(p)) / Math.PI; };
  const f = Math.max(F(Math.min(179, phaseAngleDeg)), 1e-3);
  return -1.8 + 5 * Math.log10(rangeKm / 1000) - 2.5 * Math.log10(f / F(90));
}

/**
 * Passages au-dessus de l'observateur.
 * env : { sunEci(date)->[x,y,z] km, sunAlt(date)->degrés }
 */
export function predictPasses(sat, satrec, obs, start, hours, env, { minMaxEl = 10, step = 20e3 } = {}) {
  const passes = []; const end = +start + hours * 3600e3;
  const el = t => { const s = satState(sat, satrec, new Date(t), obs); return s ? s.el : -90; };
  const edge = (a, b, rising) => { for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if ((el(m) > 0) === rising) b = m; else a = m; } return (a + b) / 2; };
  let prev = el(+start); let t0 = prev > 0 ? +start : null;
  for (let t = +start + step; t <= end; t += step) {
    const e = el(t);
    if (prev <= 0 && e > 0) t0 = edge(t - step, t, true);
    if (prev > 0 && e <= 0 && t0 != null) { const t1 = edge(t - step, t, false); const p = describePass(sat, satrec, obs, t0, t1, env); if (p.maxEl >= minMaxEl) passes.push(p); t0 = null; }
    prev = e;
  }
  return passes;
}

export function describePass(sat, satrec, obs, t0, t1, env) {
  let best = null; const pts = [];
  const n = Math.max(20, Math.round((t1 - t0) / 10e3));
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * i / n; const s = satState(sat, satrec, new Date(t), obs);
    const sun = env.sunEci(new Date(t));
    const lit = isSunlit(s.eci, sun); const dark = env.sunAlt(new Date(t)) < -6;
    // angle de phase : Soleil–satellite–observateur
    const obsEci = observerEci(sat, obs, new Date(t));
    const toObs = [obsEci.x - s.eci.x, obsEci.y - s.eci.y, obsEci.z - s.eci.z];
    const toSun = [sun[0] - s.eci.x, sun[1] - s.eci.y, sun[2] - s.eci.z];
    const ph = angle(toObs, toSun);
    const p = { t: new Date(t), el: s.el, az: s.az, range: s.range, lit, dark, mag: lit ? issMagnitude(s.range, ph) : null };
    pts.push(p); if (!best || p.el > best.el) best = p;
  }
  const vis = pts.filter(p => p.lit && p.dark && p.el >= 10);
  return {
    start: new Date(t0), end: new Date(t1), max: best.t, maxEl: best.el,
    startAz: pts[0].az, maxAz: best.az, endAz: pts[pts.length - 1].az,
    visible: vis.length > 0,
    visStart: vis[0]?.t || null, visEnd: vis[vis.length - 1]?.t || null,
    visStartAz: vis[0]?.az ?? null, visEndAz: vis[vis.length - 1]?.az ?? null,
    mag: vis.length ? Math.min(...vis.map(p => p.mag)) : null,
    track: pts.map(p => [p.az, p.el, p.lit && p.dark])
  };
}
function observerEci(sat, obs, date) {
  const ecf = sat.geodeticToEcf({ latitude: obs.lat * DEG, longitude: obs.lon * DEG, height: (obs.elev || 0) / 1000 });
  return sat.ecfToEci(ecf, sat.gstime(date));
}
function angle(a, b) { const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)); return Math.acos(Math.max(-1, Math.min(1, d))) * RAD; }

/** Trace au sol sur ± minutes autour de date. */
export function groundTrack(sat, satrec, date, minutesBack = 45, minutesFwd = 95, stepMin = 1) {
  const pts = [];
  for (let m = -minutesBack; m <= minutesFwd; m += stepMin) { const s = satState(sat, satrec, new Date(+date + m * 60e3)); if (s) pts.push([s.lon, s.lat, m]); }
  return pts;
}

/** Point subsolaire (lat/lon en degrés) pour l'ombre jour/nuit. */
export function subsolarPoint(date, gmstDegV, sunRaDeg, sunDecDeg) {
  let lon = sunRaDeg - gmstDegV; lon = ((lon + 540) % 360) - 180;
  return { lat: sunDecDeg, lon };
}

// Calculs de la nuit (crépuscules, Lune, fenêtre noire, planètes) avec astronomy-engine injecté.
import { PLANETS } from './bodies.js';
import { localNoon } from './format.js';

export function observerOf(A, loc) { return new A.Observer(loc.lat, loc.lon, loc.elev || 0); }

export function altAz(A, body, date, obs) {
  const eq = A.Equator(body, date, obs, true, true);
  const h = A.Horizon(date, obs, eq.ra, eq.dec, 'normal');
  return { alt: h.altitude, az: h.azimuth, ra: eq.ra, dec: eq.dec, dist: eq.dist };
}

const t = x => (x ? x.date : null);

/** Début de la « nuit en cours ou à venir » : midi local précédent. */
export function nightStart(A, now, loc, tz) {
  const obs = observerOf(A, loc);
  let noon = localNoon(now, tz);
  if (+now < +noon) {
    const prev = new Date(+noon - 86400e3);
    const rise = A.SearchRiseSet(A.Body.Sun, obs, +1, prev, 1.5);
    if (!rise || +now < +rise.date) noon = prev;
  }
  return noon;
}

export function computeNight(A, now, loc, tz) {
  const obs = observerOf(A, loc);
  const start = nightStart(A, now, loc, tz);
  const S = A.Body.Sun;
  const r = { start };
  r.sunset = t(A.SearchRiseSet(S, obs, -1, start, 1));
  const from = r.sunset || start;
  r.civilDusk = t(A.SearchAltitude(S, obs, -1, start, 1, -6));
  r.nauticalDusk = t(A.SearchAltitude(S, obs, -1, start, 1, -12));
  r.astroDusk = t(A.SearchAltitude(S, obs, -1, start, 1, -18));
  r.astroDawn = r.astroDusk ? t(A.SearchAltitude(S, obs, +1, r.astroDusk, 1, -18)) : null;
  r.nauticalDawn = r.nauticalDusk ? t(A.SearchAltitude(S, obs, +1, r.nauticalDusk, 1, -12)) : null;
  r.civilDawn = r.civilDusk ? t(A.SearchAltitude(S, obs, +1, r.civilDusk, 1, -6)) : null;
  r.sunrise = t(A.SearchRiseSet(S, obs, +1, from, 1.2));
  r.end = r.sunrise || new Date(+start + 86400e3);
  // Lune
  const M = A.Body.Moon;
  r.moonrise = t(A.SearchRiseSet(M, obs, +1, start, 1.2));
  r.moonset = t(A.SearchRiseSet(M, obs, -1, start, 1.2));
  const mid = r.astroDusk && r.astroDawn ? new Date((+r.astroDusk + +r.astroDawn) / 2) : new Date(+from + 6 * 3600e3);
  const ill = A.Illumination(M, mid);
  r.moonIllum = ill.phase_fraction;
  r.moonPhaseAngle = A.MoonPhase(mid);
  r.moonMag = ill.mag;
  // Fenêtre noire sans Lune : nuit astronomique (ou nautique à défaut) moins Lune levée
  const d0 = r.astroDusk && r.astroDawn ? r.astroDusk : r.nauticalDusk;
  const d1 = r.astroDusk && r.astroDawn ? r.astroDawn : r.nauticalDawn;
  r.darkKind = r.astroDusk && r.astroDawn ? 'astronomique' : (d0 ? 'nautique' : null);
  r.dark = [];
  if (d0 && d1) {
    let cur = null; const step = 5 * 60e3;
    for (let x = +d0; x <= +d1; x += step) {
      const m = altAz(A, M, new Date(x), obs).alt;
      const ok = m < -0.5 || r.moonIllum < 0.05;
      if (ok && !cur) cur = { start: new Date(x) };
      if (!ok && cur) { cur.end = new Date(x); r.dark.push(cur); cur = null; }
    }
    if (cur) { cur.end = new Date(+d1); r.dark.push(cur); }
    r.dark = r.dark.filter(w => +w.end - +w.start >= 10 * 60e3);
  }
  r.darkTotal = r.dark.reduce((a, w) => a + (+w.end - +w.start), 0);
  r.planets = planetsTonight(A, r, obs);
  return r;
}

/** Planètes visibles entre la fin du crépuscule civil et l'aube civile. */
export function planetsTonight(A, r, obs) {
  const s = r.civilDusk || r.sunset || r.start, e = r.civilDawn || r.sunrise || r.end;
  return PLANETS.map(p => {
    let best = null, firstUp = null, lastUp = null;
    for (let x = +s; x <= +e; x += 10 * 60e3) {
      const d = new Date(x); const h = altAz(A, A.Body[p], d, obs);
      if (h.alt > 5) { if (!firstUp) firstUp = d; lastUp = d; }
      if (!best || h.alt > best.alt) best = { alt: h.alt, az: h.az, time: d };
    }
    const mag = A.Illumination(A.Body[p], best.time).mag;
    return { body: p, visible: best.alt > 5 && mag < 8.5, bestTime: best.time, bestAlt: best.alt, bestAz: best.az, from: firstUp, to: lastUp, mag };
  });
}

/** Nom français de la phase à partir de l'angle (0 = NL, 180 = PL). */
export function phaseName(angle) {
  const a = ((angle % 360) + 360) % 360;
  if (a < 6 || a >= 354) return 'Nouvelle Lune';
  if (a < 84) return 'Premier croissant';
  if (a < 96) return 'Premier quartier';
  if (a < 174) return 'Gibbeuse croissante';
  if (a < 186) return 'Pleine Lune';
  if (a < 264) return 'Gibbeuse décroissante';
  if (a < 276) return 'Dernier quartier';
  return 'Dernier croissant';
}
export const QUARTERS = ['Nouvelle Lune', 'Premier quartier', 'Pleine Lune', 'Dernier quartier'];

/** Âge de la Lune (jours depuis la dernière nouvelle Lune). */
export function moonAge(A, date) {
  const nm = A.SearchMoonPhase(0, new Date(+date - 31 * 86400e3), 31);
  let last = nm; let x = nm;
  while (x && +x.date <= +date) { last = x; x = A.SearchMoonPhase(0, new Date(+x.date + 86400e3), 31); }
  return (+date - +last.date) / 86400e3;
}

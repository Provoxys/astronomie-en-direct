// Génération du calendrier des événements astronomiques (12 mois), avec astronomy-engine injecté.
import { frName } from './bodies.js';
import { QUARTERS } from './night.js';

const AU_KM = 149597870.7;
const DAY = 86400e3;
const de = n => ({ Mercury: 'de Mercure', Venus: 'de Vénus', Mars: 'de Mars', Jupiter: 'de Jupiter', Saturn: 'de Saturne', Uranus: 'd’Uranus', Neptune: 'de Neptune' }[n] || 'de ' + frName(n));

function moonAltAt(A, date, obs) {
  const eq = A.Equator(A.Body.Moon, date, obs, true, true);
  return A.Horizon(date, obs, eq.ra, eq.dec, 'normal').altitude;
}
function sunAltAt(A, date, obs) {
  const eq = A.Equator(A.Body.Sun, date, obs, true, true);
  return A.Horizon(date, obs, eq.ra, eq.dec, 'normal').altitude;
}

export function moonPhases(A, start, end) {
  const out = []; let q = A.SearchMoonQuarter(start);
  while (q && +q.time.date < +end) {
    const date = q.time.date;
    const ev = { type: 'lune', date, title: QUARTERS[q.quarter], quarter: q.quarter, icon: ['🌑', '🌓', '🌕', '🌗'][q.quarter] };
    if (q.quarter === 2 || q.quarter === 0) {
      const km = A.GeoMoon(q.time).Length() * AU_KM; ev.distKm = km;
      if (q.quarter === 2 && km < 360000) { ev.title = 'Super Lune (Pleine Lune au plus près)'; ev.type = 'superlune'; ev.desc = 'Pleine Lune à ' + Math.round(km).toLocaleString('fr-FR') + ' km : environ 14 % plus grande et 30 % plus lumineuse qu’à l’apogée.'; }
      else if (q.quarter === 2 && km > 405000) { ev.title = 'Pleine Lune à l’apogée (« mini Lune »)'; ev.desc = 'Pleine Lune la plus lointaine : ' + Math.round(km).toLocaleString('fr-FR') + ' km.'; }
    }
    out.push(ev);
    q = A.NextMoonQuarter(q);
  }
  return out;
}

export function lunarEclipses(A, start, end, obs) {
  const out = []; let e = A.SearchLunarEclipse(start);
  const K = { penumbral: 'pénombrale', partial: 'partielle', total: 'totale' };
  while (e && +e.peak.date < +end) {
    const alt = moonAltAt(A, e.peak.date, obs);
    const dur = e.kind === 'total' ? e.sd_total : e.kind === 'partial' ? e.sd_partial : e.sd_penum;
    out.push({ type: 'eclipse', date: e.peak.date, title: 'Éclipse de Lune ' + K[e.kind], icon: '🌘', kind: e.kind, visible: alt > 0, altitude: alt, desc: 'Maximum à ' + Math.round(alt) + '° d’altitude' + (alt > 0 ? ' : visible depuis votre lieu.' : ' : Lune sous l’horizon, non visible depuis votre lieu.') + ' Durée de la phase ' + K[e.kind] + ' : ' + Math.round(dur * 2) + ' min.' });
    e = A.NextLunarEclipse(e.peak);
  }
  return out;
}

export function solarEclipses(A, start, end, obs) {
  const out = []; let g = A.SearchGlobalSolarEclipse(start);
  const K = { partial: 'partielle', annular: 'annulaire', total: 'totale', hybrid: 'hybride' };
  const locals = []; let l = A.SearchLocalSolarEclipse(start, obs);
  while (l && +l.peak.time.date < +end + 2 * DAY) { locals.push(l); l = A.NextLocalSolarEclipse(l.peak.time, obs); }
  while (g && +g.peak.date < +end) {
    const loc = locals.find(x => Math.abs(+x.peak.time.date - +g.peak.date) < 1.5 * DAY);
    const ev = { type: 'eclipse', date: g.peak.date, title: 'Éclipse de Soleil ' + K[g.kind], icon: '🌒', kind: g.kind, visible: false };
    let where = g.latitude != null ? ' Centralité maximale vers ' + Math.round(g.latitude) + '° de latitude, ' + Math.round(g.longitude) + '° de longitude.' : '';
    if (loc && loc.peak.altitude > 0) {
      ev.visible = true; ev.localKind = loc.kind; ev.obscuration = loc.obscuration; ev.date = loc.peak.time.date;
      ev.desc = 'Visible depuis votre lieu comme éclipse ' + K[loc.kind] + ' : ' + Math.round((loc.obscuration || 0) * 100) + ' % du disque solaire masqué au maximum, Soleil à ' + Math.round(loc.peak.altitude) + '° de hauteur.' + where + ' Protection oculaire certifiée ISO 12312-2 obligatoire.';
    } else ev.desc = 'Non visible depuis votre lieu.' + where;
    out.push(ev);
    g = A.NextGlobalSolarEclipse(g.peak);
  }
  return out;
}

export function meteorShowers(A, start, end, showers, obs) {
  const out = [];
  for (const s of showers) {
    let t = A.SearchSunLongitude(s.ls, start, 370);
    if (!t || +t.date >= +end) continue;
    const ill = A.Illumination(A.Body.Moon, t).phase_fraction;
    out.push({ type: 'meteores', date: t.date, title: 'Pic des ' + s.nom, icon: '☄️', zhr: s.zhr, moonIllum: ill, shower: s.id,
      desc: 'Jusqu’à ' + s.zhr + ' météores/h dans des conditions idéales (THZ). Activité du ' + s.debut + ' au ' + s.fin + '. Origine : ' + s.parent + '. Lune éclairée à ' + Math.round(ill * 100) + ' %' + (ill > 0.6 ? ' : sa lumière masquera les plus faibles.' : ill < 0.3 ? ' : bonnes conditions lunaires.' : '.') + ' ' + s.note });
  }
  return out;
}

export function seasons(A, start, end) {
  const out = [];
  for (let y = start.getUTCFullYear(); y <= end.getUTCFullYear(); y++) {
    const s = A.Seasons(y);
    [['mar_equinox', 'Équinoxe de mars', 'Début du printemps (hémisphère Nord) : jour et nuit d’égale durée.'], ['jun_solstice', 'Solstice de juin', 'Début de l’été (hémisphère Nord) : jour le plus long.'], ['sep_equinox', 'Équinoxe de septembre', 'Début de l’automne (hémisphère Nord).'], ['dec_solstice', 'Solstice de décembre', 'Début de l’hiver (hémisphère Nord) : nuit la plus longue.']].forEach(([k, title, desc]) => {
      const d = s[k].date; if (+d >= +start && +d < +end) out.push({ type: 'saison', date: d, title, desc, icon: '🌍' });
    });
  }
  return out;
}

export function oppositions(A, start, end) {
  const out = [];
  for (const p of ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) {
    const t = A.SearchRelativeLongitude(A.Body[p], 0, start);
    if (t && +t.date < +end) {
      const mag = A.Illumination(A.Body[p], t).mag;
      out.push({ type: 'opposition', date: t.date, title: 'Opposition ' + de(p), icon: '🪐', body: p, desc: frName(p) + ' est à l’opposé du Soleil : visible toute la nuit, au plus près et au plus brillant (magnitude ' + mag.toFixed(1).replace('.', ',') + ').' });
    }
  }
  for (const p of ['Mercury', 'Venus']) {
    let t = new Date(+start);
    for (let i = 0; i < 6; i++) {
      const e = A.SearchMaxElongation(A.Body[p], t);
      if (!e || +e.time.date >= +end) break;
      const vis = e.visibility === 'morning' ? 'à l’aube, à l’est' : 'au crépuscule, à l’ouest';
      out.push({ type: 'elongation', date: e.time.date, title: 'Plus grande élongation ' + de(p), icon: '🪐', body: p, desc: frName(p) + ' s’écarte au maximum du Soleil (' + Math.round(e.elongation) + '°) : meilleure période pour l’observer ' + vis + '.' });
      t = new Date(+e.time.date + 10 * DAY);
    }
  }
  return out;
}

function geoSep(A, b1, b2, date) {
  const v1 = A.GeoVector(b1, date, true), v2 = A.GeoVector(b2, date, true);
  return A.AngleBetween(v1, v2);
}
function refineMin(A, f, a, b) {
  const g = (Math.sqrt(5) - 1) / 2; let x1 = b - g * (b - a), x2 = a + g * (b - a), f1 = f(x1), f2 = f(x2);
  for (let i = 0; i < 30 && b - a > 60e3; i++) {
    if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = b - g * (b - a); f1 = f(x1); } else { a = x1; x1 = x2; f1 = f2; x2 = a + g * (b - a); f2 = f(x2); }
  }
  const x = (a + b) / 2; return { t: x, v: f(x) };
}
function elong(A, body, date) { return A.Elongation(body, date).elongation; }

/** Rapprochements Lune–planète (< 3°) et planète–planète (< 3°), en ignorant ceux trop proches du Soleil. */
export function conjunctions(A, start, end, { moonMax = 3, planetMax = 3, minElong = 15 } = {}) {
  const out = []; const P = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
  const step = 6 * 3600e3;
  for (const p of P) {
    let prev2 = null, prev1 = null;
    for (let x = +start; x <= +end; x += step) {
      const v = geoSep(A, A.Body.Moon, A.Body[p], new Date(x));
      if (prev2 && prev1 && prev1.v < prev2.v && prev1.v <= v && prev1.v < moonMax + 1.5) {
        const m = refineMin(A, tt => geoSep(A, A.Body.Moon, A.Body[p], new Date(tt)), prev1.x - step, prev1.x + step);
        if (m.v < moonMax && elong(A, A.Body[p], new Date(m.t)) > minElong) out.push({ type: 'conjonction', date: new Date(m.t), title: 'La Lune près ' + de(p), icon: '✨', bodies: ['Moon', p], sep: m.v, desc: 'Rapprochement apparent : ' + m.v.toFixed(1).replace('.', ',') + '° entre la Lune et ' + frName(p) + ' (vue géocentrique ; l’écart varie un peu selon votre lieu).' });
      }
      prev2 = prev1; prev1 = { x, v };
    }
  }
  const dstep = DAY;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = A.Body[P[i]], b = A.Body[P[j]];
    let prev2 = null, prev1 = null;
    for (let x = +start; x <= +end; x += dstep) {
      const v = geoSep(A, a, b, new Date(x));
      if (prev2 && prev1 && prev1.v < prev2.v && prev1.v <= v && prev1.v < planetMax + 1) {
        const m = refineMin(A, tt => geoSep(A, a, b, new Date(tt)), prev1.x - dstep, prev1.x + dstep);
        const el = Math.min(elong(A, a, new Date(m.t)), elong(A, b, new Date(m.t)));
        if (m.v < planetMax && el > minElong) out.push({ type: 'conjonction', date: new Date(m.t), title: 'Conjonction ' + frName(P[i]) + '–' + frName(P[j]), icon: '✨', bodies: [P[i], P[j]], sep: m.v, desc: frName(P[i]) + ' et ' + frName(P[j]) + ' à ' + m.v.toFixed(1).replace('.', ',') + '° l’une de l’autre, à ' + Math.round(el) + '° du Soleil.' });
      }
      prev2 = prev1; prev1 = { x, v };
    }
  }
  return out;
}

/** Tous les événements entre start et start + days. */
export function generateEvents(A, { start = new Date(), days = 365, lat = 48.8566, lon = 2.3522, elev = 0, showers = [] } = {}) {
  const end = new Date(+start + days * DAY);
  const obs = new A.Observer(lat, lon, elev);
  const list = [
    ...moonPhases(A, start, end),
    ...lunarEclipses(A, start, end, obs),
    ...solarEclipses(A, start, end, obs),
    ...meteorShowers(A, start, end, showers, obs),
    ...seasons(A, start, end),
    ...oppositions(A, start, end),
    ...conjunctions(A, start, end)
  ];
  list.forEach((e, i) => { e.id = e.type + '-' + (+e.date) + '-' + i; e.sunAlt = sunAltAt(A, e.date, obs); });
  return list.sort((a, b) => +a.date - +b.date);
}

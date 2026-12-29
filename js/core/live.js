// Logique pure du module « En direct » : météo spatiale, aurores, comptes à rebours, astéroïdes.

/** Classe d'une éruption à partir du flux X GOES (W/m², bande 0,1–0,8 nm). */
export function flareClass(flux) {
  if (!(flux > 0)) return '—';
  const bands = [['X', 1e-4], ['M', 1e-5], ['C', 1e-6], ['B', 1e-7], ['A', 1e-8]];
  for (const [l, v] of bands) if (flux >= v) return l + (flux / v).toFixed(1).replace('.', ',');
  return 'A < 1';
}

/** Niveau d'activité géomagnétique selon l'indice Kp (échelle NOAA G). */
export function kpLevel(kp) {
  if (kp == null || !isFinite(kp)) return { g: '', label: 'Indisponible', color: '#7680b0' };
  if (kp >= 9) return { g: 'G5', label: 'Tempête extrême', color: '#ff4d6d' };
  if (kp >= 8) return { g: 'G4', label: 'Tempête sévère', color: '#ff5f5f' };
  if (kp >= 7) return { g: 'G3', label: 'Tempête forte', color: '#ff7a4d' };
  if (kp >= 6) return { g: 'G2', label: 'Tempête modérée', color: '#ff9f43' };
  if (kp >= 5) return { g: 'G1', label: 'Tempête mineure', color: '#ffd35c' };
  if (kp >= 4) return { g: '', label: 'Actif', color: '#b8e06a' };
  return { g: '', label: 'Calme', color: '#5fe0a0' };
}

/** Latitude géomagnétique approximative (dipôle centré, pôle nord ~80,7° N, 72,7° O). */
export function geomagneticLat(lat, lon) {
  const D = Math.PI / 180;
  const pLat = 80.7 * D, pLon = -72.7 * D, la = lat * D, lo = lon * D;
  const s = Math.sin(la) * Math.sin(pLat) + Math.cos(la) * Math.cos(pLat) * Math.cos(lo - pLon);
  return Math.asin(Math.max(-1, Math.min(1, s))) / D;
}

/** Limite équatoriale approximative de visibilité de l'aurore (latitude géomagnétique) selon Kp. */
export function auroraBoundary(kp) { return 66.5 - 2.0 * Math.max(0, Math.min(9, kp)); }

/**
 * Probabilité OVATION (0–100) au point de grille le plus proche.
 * ovation : { coordinates: [[lon 0–359, lat, proba], ...] }
 */
export function ovationAt(ovation, lat, lon) {
  const coords = ovation?.coordinates;
  if (!Array.isArray(coords) || !coords.length) return null;
  const L = ((Math.round(lon) % 360) + 360) % 360, B = Math.round(lat);
  let best = null, bd = Infinity;
  for (const [x, y, p] of coords) {
    const dx = Math.min(Math.abs(x - L), 360 - Math.abs(x - L)), dy = Math.abs(y - B);
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = p; if (d === 0) break; }
  }
  return best;
}

/**
 * Chance d'aurore pour un lieu : combine la prévision OVATION (probabilité au-dessus du lieu)
 * et la position par rapport à la limite de visibilité selon Kp.
 * Renvoie { pct, label, source }.
 */
export function auroraChance({ kp, ovationProb, lat, lon }) {
  const mlat = Math.abs(geomagneticLat(lat, lon));
  let pct = null, source = '';
  if (ovationProb != null && isFinite(ovationProb)) { pct = Math.max(0, Math.min(100, ovationProb)); source = 'OVATION'; }
  if (kp != null && isFinite(kp)) {
    const margin = mlat - auroraBoundary(kp); // >0 : dans la zone aurorale
    const kpPct = 100 / (1 + Math.exp(-margin / 2.2));
    if (pct == null) { pct = kpPct; source = 'Kp'; }
    else { pct = Math.max(pct, kpPct * 0.6); source = 'OVATION + Kp'; }
  }
  if (pct == null) return { pct: null, label: 'Indisponible', source: '', mlat };
  pct = Math.round(pct);
  const label = pct >= 60 ? 'Forte' : pct >= 30 ? 'Possible' : pct >= 10 ? 'Faible' : 'Très faible';
  return { pct, label, source, mlat };
}

/** Compte à rebours français : « 2 j 03:04:05 » ou « 03:04:05 ». Négatif → « en cours / passé » préfixé T+. */
export function formatCountdown(ms) {
  const past = ms < 0; let s = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const p = n => String(n).padStart(2, '0');
  return (past ? 'T+ ' : 'T− ') + (d ? d + ' j ' : '') + p(h) + ':' + p(m) + ':' + p(s);
}

/** Distance en unités lunaires (1 LD = 384 400 km) depuis une distance en UA. */
export const auToLD = au => au * 149597870.7 / 384400;

/** Diamètre estimé (m) d'un astéroïde à partir de sa magnitude absolue H (albédo 0,14). */
export function diameterFromH(H) {
  if (H == null || !isFinite(H)) return null;
  return 1329000 / Math.sqrt(0.14) * Math.pow(10, -H / 5);
}

/** Analyse la réponse NASA NeoWs feed en liste de passages proches triés par date. */
export function parseNeoFeed(feed, now = new Date()) {
  const out = [];
  const days = feed?.near_earth_objects || {};
  for (const list of Object.values(days)) for (const o of list) {
    for (const ca of o.close_approach_data || []) {
      const t = ca.epoch_date_close_approach ? new Date(ca.epoch_date_close_approach) : new Date(ca.close_approach_date_full || ca.close_approach_date);
      if (+t < +now - 86400e3) continue;
      const d = o.estimated_diameter?.meters;
      out.push({ name: String(o.name || '').replace(/[()]/g, '').trim(), date: t, ld: +ca.miss_distance?.lunar, km: +ca.miss_distance?.kilometers, vKmS: +ca.relative_velocity?.kilometers_per_second, dMin: d?.estimated_diameter_min ?? null, dMax: d?.estimated_diameter_max ?? null, hazardous: !!o.is_potentially_hazardous_asteroid, H: o.absolute_magnitude_h, url: o.nasa_jpl_url || '' });
    }
  }
  return out.sort((a, b) => +a.date - +b.date);
}

/** Dernière valeur exploitable d'une série vent solaire RTSW (la plus récente avec vitesse). */
export function latestWind(rows) {
  if (!Array.isArray(rows)) return null;
  const ok = rows.filter(r => r && r.proton_speed != null && isFinite(r.proton_speed));
  if (!ok.length) return null;
  ok.sort((a, b) => new Date(a.time_tag.replace(' ', 'T') + (a.time_tag.endsWith('Z') ? '' : 'Z')) - new Date(b.time_tag.replace(' ', 'T') + (b.time_tag.endsWith('Z') ? '' : 'Z')));
  const active = ok.filter(r => r.active !== false);
  return (active.length ? active : ok)[(active.length ? active : ok).length - 1];
}

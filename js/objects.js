// Index unifié des objets observables (Messier, étoiles brillantes, planètes, Lune).
import { skyData } from './data.js';
import { BODIES, PLANETS } from './core/bodies.js';
import { equToHor, lstDeg } from './core/coords.js';

export const FAMOUS = new Set(['M31', 'M42', 'M45', 'M44', 'M13', 'M57', 'M27', 'M51', 'M81', 'M82', 'M8', 'M7', 'M22', 'M35', 'M11', 'M104', 'M1', 'M33', 'M3', 'M92', 'M4', 'M5', 'M6', 'M24', 'M17', 'M20', 'M16', 'M101', 'M97', 'M64', 'M63', 'M94', 'M36', 'M37', 'M38', 'M41', 'M47']);
const DOUBLES = { 'Albireo': 'Superbe étoile double : une orangée et une bleue, séparées dès 20× au télescope.', 'Mizar': 'Avec Alcor, couple visible à l’œil nu ; Mizar elle-même se dédouble au télescope.', 'Polaire (Étoile polaire)': 'Indique le nord. Compagnon faible au télescope.', 'Étoile polaire': 'Indique le nord à moins d’un degré près.', 'Castor': 'Double serrée résolue au télescope dès 60×.', 'Véga': 'Étoile blanche très brillante du triangle d’été. Voisine de la double-double ε Lyrae.', 'Bételgeuse': 'Supergéante rouge, épaule d’Orion.', 'Antarès': 'Supergéante rouge, cœur du Scorpion.', 'Rigel': 'Supergéante bleue, pied d’Orion.', 'Sirius': 'L’étoile la plus brillante du ciel nocturne, à 8,6 années-lumière.', 'Aldébaran': 'Œil rouge du Taureau, devant l’amas des Hyades.', 'Arcturus': 'Géante orangée, la plus brillante de l’hémisphère céleste Nord.', 'Capella (la Chèvre)': 'Étoile jaune brillante du Cocher.', 'Deneb': 'Supergéante blanche très lointaine, queue du Cygne.', 'Altaïr': 'Étoile proche et rapide, sommet du triangle d’été.', 'Algol': 'Étoile variable à éclipses : son éclat baisse toutes les 2,87 jours.' };

let cache = null;
export async function objectList() {
  if (cache) return cache;
  const D = await skyData();
  const stars = D.named.filter(s => s.mag <= 3 || DOUBLES[s.name]).map(s => ({ kind: 'star', cat: 'etoile', id: 'HIP' + s.hip, hip: s.hip, name: s.name, desig: s.desig, type: 'Étoile', con: s.con, conFr: D.consFr[s.con] || s.con, mag: s.mag, bv: s.bv, ra: s.ra, dec: s.dec, desc: DOUBLES[s.name] || '' }));
  const mess = D.messier.map(m => ({ ...m }));
  cache = { all: [...mess, ...stars], messier: mess, stars, D };
  return cache;
}

/** Hauteur maximale et heure de culmination dans l'intervalle [t0, t1] (échantillonnage 15 min). */
export function bestInWindow(o, lat, lon, t0, t1) {
  let best = null;
  for (let t = +t0; t <= +t1; t += 15 * 60e3) {
    const h = equToHor(o.ra, o.dec, lat, lstDeg(new Date(t), lon));
    if (!best || h.alt > best.alt) best = { alt: h.alt, az: h.az, time: new Date(t) };
  }
  return best;
}
export function altNow(o, lat, lon, date = new Date()) { return equToHor(o.ra, o.dec, lat, lstDeg(date, lon)); }

/** Note d'intérêt pour « que regarder ce soir ». level : 0 œil nu, 1 jumelles, 2 télescope. */
export function interestScore(o, best, { level, moonIllum, moonUp }) {
  if (!best || best.alt < 15) return -1;
  let s = Math.min(best.alt, 60) / 60 * 40;
  if (o.kind === 'planet') s += 45 - (o.mag ?? 0) * 3;
  else if (o.kind === 'moon') s += 50;
  else if (o.kind === 'star') s += 12 - o.mag * 4 + (o.desc ? 12 : 0);
  else s += 30 - o.mag * 2 + (FAMOUS.has(o.id) ? 18 : 0);
  if (o.kind === 'messier' && moonUp) s -= (o.cat === 'galaxie' || o.cat === 'nebuleuse' ? 30 : 12) * moonIllum;
  if (level === 0 && o.kind === 'star') s += 8;
  return s;
}

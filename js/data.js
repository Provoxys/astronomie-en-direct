// Catalogues locaux (JSON) et index unifié des objets.
import { equVec } from './core/coords.js';
const cache = {};
export function loadJSON(name) {
  if (!cache[name]) cache[name] = fetch(new URL('../data/' + name + '.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('Catalogue ' + name + ' indisponible (' + r.status + ')'); return r.json(); });
  return cache[name];
}
let _sky;
/** Données du ciel prêtes à dessiner. */
export function skyData() {
  if (!_sky) _sky = Promise.all([loadJSON('stars'), loadJSON('constellations'), loadJSON('milkyway'), loadJSON('messier')]).then(([st, cons, mw, mess]) => {
    const consFr = Object.fromEntries(cons.map(c => [c.id, c.fr]));
    const stars = st.stars.map(([ra, dec, mag, bv, hip]) => { const nm = st.names[hip]; return { ra, dec, mag, bv, hip, name: nm?.n || '', desig: nm?.d || '', con: nm?.c || '', v: equVec(ra, dec) }; });
    const named = stars.filter(s => s.name);
    const constellations = cons.map(c => ({ ...c, cv: equVec(c.c[0], c.c[1]), lv: c.l.map(line => line.map(([r, d]) => equVec(r, d))) }));
    const milky = mw.map(f => ({ id: f.id, polys: f.p.map(ring => ring.map(([r, d]) => equVec(r, d))) }));
    const messier = mess.map(m => ({ ...m, kind: 'messier', name: m.id + (m.nom ? ' — ' + m.nom : ''), conFr: consFr[m.con] || m.con, v: equVec(m.ra, m.dec) }));
    return { stars, named, constellations, consFr, milky, messier };
  });
  return _sky;
}

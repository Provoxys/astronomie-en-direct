// Construit les catalogues JSON locaux à partir des sources publiques (voir README).
import fs from 'node:fs';
import * as A from 'astronomy-engine';
const raw = p => JSON.parse(fs.readFileSync(new URL('../raw/' + p, import.meta.url)));
const out = (p, d) => fs.writeFileSync(new URL('../data/' + p, import.meta.url), JSON.stringify(d));
fs.mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
const ra = lon => +(((lon % 360) + 360) % 360).toFixed(4);
const r3 = x => +x.toFixed(3);

// Constellations
const cons = raw('constellations.json').features;
const consFr = {};
const consOut = cons.map(f => { consFr[f.id] = f.properties.fr || f.properties.name; return { id: f.id, fr: f.properties.fr || f.properties.name, la: f.properties.name, gen: f.properties.gen, rank: +f.properties.rank, c: [ra(f.geometry.coordinates[0]), r3(f.geometry.coordinates[1])] }; });
const lines = {};
for (const f of raw('constellations.lines.json').features) lines[f.id] = f.geometry.coordinates.map(l => l.map(([x, y]) => [ra(x), r3(y)]));
consOut.forEach(c => c.l = lines[c.id] || []);
out('constellations.json', consOut);

// Étoiles (mag <= 6)
const names = raw('starnames.json');
const FR = { Polaris: 'Étoile polaire', Spica: 'Spica (l’Épi)', 'Rigil Kentaurus': 'Alpha du Centaure', Toliman: 'Toliman', Capella: 'Capella (la Chèvre)', Betelgeuse: 'Bételgeuse', Aldebaran: 'Aldébaran', Antares: 'Antarès', Regulus: 'Régulus', Altair: 'Altaïr', Vega: 'Véga', Saiph: 'Saïph', Alphecca: 'Alphecca (la Perle)' };
const stars = [];
const named = {};
for (const f of raw('stars.6.json').features) {
  const [x, y] = f.geometry.coordinates; const p = f.properties;
  const bv = parseFloat(p.bv); const id = f.id;
  stars.push([ra(x), r3(y), +p.mag, isNaN(bv) ? 0.6 : +bv.toFixed(2), id]);
  const n = names[id];
  if (n) { const nm = FR[n.name] || n.fr || n.name || ''; const des = n.desig || n.bayer || n.flam || ''; if (nm || (des && p.mag < 4.5)) named[id] = { n: nm, d: des, c: n.c }; }
}
stars.sort((a, b) => a[2] - b[2]);
out('stars.json', { cols: ['ra', 'dec', 'mag', 'bv', 'hip'], stars, names: named });

// Voie lactée : contours simplifiés (1 point sur 3)
const mw = raw('mw.json').features.map(f => ({ id: f.id, p: f.geometry.coordinates.map(poly => poly.map(ring => ring.filter((_, i) => i % 3 === 0).map(([x, y]) => [+ra(x).toFixed(2), +y.toFixed(2)]))).flat().filter(r => r.length > 3) }));
out('milkyway.json', mw);

// Terres émergées (carte ISS)
const land = raw('land.json').features.map(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat().map(poly => poly[0].map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]));
out('land.json', land);

// Messier
const TYPES = { snr: 'Rémanent de supernova', gc: 'Amas globulaire', oc: 'Amas ouvert', sfr: 'Nébuleuse diffuse', pn: 'Nébuleuse planétaire', s: 'Galaxie spirale', e: 'Galaxie elliptique', i: 'Galaxie irrégulière', rn: 'Nébuleuse par réflexion' };
const POS = { M24: 'Nuage d’étoiles', M40: 'Étoile double', M73: 'Astérisme' };
const CAT = { snr: 'nebuleuse', sfr: 'nebuleuse', pn: 'nebuleuse', rn: 'nebuleuse', gc: 'amas', oc: 'amas', s: 'galaxie', e: 'galaxie', i: 'galaxie' };
const NOMS = { M1: 'Nébuleuse du Crabe', M6: 'Amas du Papillon', M7: 'Amas de Ptolémée', M8: 'Nébuleuse de la Lagune', M11: 'Amas du Canard sauvage', M13: 'Grand amas d’Hercule', M16: 'Nébuleuse de l’Aigle', M17: 'Nébuleuse Oméga', M20: 'Nébuleuse Trifide', M24: 'Nuage stellaire du Sagittaire', M27: 'Nébuleuse de l’Haltère', M31: 'Galaxie d’Andromède', M33: 'Galaxie du Triangle', M42: 'Grande nébuleuse d’Orion', M43: 'Nébuleuse de De Mairan', M44: 'La Crèche (Praesepe)', M45: 'Les Pléiades', M51: 'Galaxie du Tourbillon', M57: 'Nébuleuse de la Lyre (l’Anneau)', M63: 'Galaxie du Tournesol', M64: 'Galaxie de l’Œil noir', M76: 'Petite Haltère', M78: 'Nébuleuse M78', M81: 'Galaxie de Bode', M82: 'Galaxie du Cigare', M83: 'Galaxie du Moulinet austral', M87: 'Virgo A', M94: 'Galaxie de l’Œil de chat', M97: 'Nébuleuse du Hibou', M101: 'Galaxie du Moulinet', M102: 'Galaxie du Fuseau', M104: 'Galaxie du Sombrero', M40: 'Winnecke 4', M73: 'Astérisme du Verseau' };
const D = JSON.parse(fs.readFileSync(new URL('./messier-fr.json', import.meta.url)));
const mess = raw('messier.json').features.map(f => { const p = f.properties; const r = ra(f.geometry.coordinates[0]); const d = f.geometry.coordinates[1];
  const dim = String(p.dim || '').split('x').map(Number).filter(n => n > 0);
  return { id: f.id, ngc: p.desig || '', nom: NOMS[f.id] || '', type: POS[f.id] || TYPES[p.type] || p.type, cat: CAT[p.type] || 'autre', mag: +p.mag, dim: dim.length ? dim : null, ra: r, dec: r3(d), con: A.Constellation(r / 15, d).symbol, desc: D[f.id] || '' }; });
out('messier.json', mess);

// Essaims d'étoiles filantes (longitudes solaires et ZHR : calendrier IMO)
const showers = [
 { id: 'QUA', nom: 'Quadrantides', ls: 283.15, debut: '28/12', fin: '12/01', zhr: 80, v: 41, ra: 230, dec: 49, parent: 'astéroïde 2003 EH1', note: 'Pic très bref (quelques heures).' },
 { id: 'LYR', nom: 'Lyrides', ls: 32.32, debut: '14/04', fin: '30/04', zhr: 18, v: 49, ra: 271, dec: 34, parent: 'comète C/1861 G1 Thatcher', note: 'Quelques sursauts historiques.' },
 { id: 'ETA', nom: 'Êta Aquarides', ls: 45.5, debut: '19/04', fin: '28/05', zhr: 50, v: 66, ra: 338, dec: -1, parent: 'comète 1P/Halley', note: 'Bien meilleures depuis l’hémisphère Sud, juste avant l’aube.' },
 { id: 'SDA', nom: 'Delta Aquarides du Sud', ls: 127, debut: '12/07', fin: '23/08', zhr: 25, v: 41, ra: 340, dec: -16, parent: 'comète 96P/Machholz', note: 'Radiant bas depuis l’Europe.' },
 { id: 'PER', nom: 'Perséides', ls: 140.0, debut: '17/07', fin: '24/08', zhr: 100, v: 59, ra: 48, dec: 58, parent: 'comète 109P/Swift-Tuttle', note: 'L’essaim le plus populaire de l’été.' },
 { id: 'DRA', nom: 'Draconides', ls: 195.4, debut: '06/10', fin: '10/10', zhr: 10, v: 20, ra: 262, dec: 54, parent: 'comète 21P/Giacobini-Zinner', note: 'Actives en début de soirée, variables selon les années.' },
 { id: 'ORI', nom: 'Orionides', ls: 208, debut: '02/10', fin: '07/11', zhr: 20, v: 66, ra: 95, dec: 16, parent: 'comète 1P/Halley', note: 'Météores rapides, souvent avec traînées.' },
 { id: 'STA', nom: 'Taurides du Sud', ls: 197, debut: '10/09', fin: '20/11', zhr: 5, v: 27, ra: 32, dec: 9, parent: 'comète 2P/Encke', note: 'Lentes, parfois de beaux bolides.' },
 { id: 'NTA', nom: 'Taurides du Nord', ls: 230, debut: '20/10', fin: '10/12', zhr: 5, v: 29, ra: 58, dec: 22, parent: 'comète 2P/Encke', note: 'Lentes, parfois de beaux bolides.' },
 { id: 'LEO', nom: 'Léonides', ls: 235.27, debut: '06/11', fin: '30/11', zhr: 15, v: 70, ra: 152, dec: 22, parent: 'comète 55P/Tempel-Tuttle', note: 'Les plus rapides ; tempêtes historiques (1833, 1966).' },
 { id: 'GEM', nom: 'Géminides', ls: 262.2, debut: '04/12', fin: '20/12', zhr: 150, v: 35, ra: 112, dec: 33, parent: 'astéroïde 3200 Phaéton', note: 'Le plus riche essaim de l’année, visible dès la soirée.' },
 { id: 'URS', nom: 'Ursides', ls: 270.7, debut: '17/12', fin: '26/12', zhr: 10, v: 33, ra: 217, dec: 76, parent: 'comète 8P/Tuttle', note: 'Radiant circumpolaire près de la Petite Ourse.' }
];
out('meteors.json', showers);
console.log('stars', stars.length, 'named', Object.keys(named).length, 'cons', consOut.length, 'messier', mess.length, 'sans desc', mess.filter(m => !m.desc).map(m => m.id).join(','), 'mw pts', mw.reduce((a, f) => a + f.p.reduce((b, r) => b + r.length, 0), 0), 'land', land.length);

// Catalogue : filtres, difficulté, instrument, « comment le trouver », « ce que vous verrez ».
import { normalize } from './format.js';
import { separation, DEG, RAD, norm360 } from './coords.js';

/** Filtre une liste d'objets { name, alt?, id, ngc?, type, cat, con, conFr?, mag }. */
export function filterCatalog(items, f = {}) {
  const q = normalize(f.query || '');
  return items.filter(o => {
    if (q) {
      const hay = normalize([o.id, o.name, o.nom, o.ngc, o.type, o.conFr, o.con].filter(Boolean).join(' '));
      if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
    }
    if (f.kind && f.kind !== 'tous' && o.kind !== f.kind) return false;
    if (f.cat && f.cat !== 'tous' && o.cat !== f.cat) return false;
    if (f.con && f.con !== 'toutes' && o.con !== f.con) return false;
    if (f.maxMag != null && o.mag > f.maxMag) return false;
    if (f.visibleTonight && !o.visibleTonight) return false;
    if (f.equipment != null && equipmentLevel(o) > f.equipment) return false;
    return true;
  });
}

export function sortCatalog(items, key = 'mag') {
  const arr = items.slice();
  const by = {
    mag: (a, b) => a.mag - b.mag,
    alt: (a, b) => (b.altNow ?? -99) - (a.altNow ?? -99),
    nom: (a, b) => (a.sortKey ?? 0) - (b.sortKey ?? 0) || String(a.name).localeCompare(String(b.name), 'fr'),
    best: (a, b) => (b.maxAltTonight ?? -99) - (a.maxAltTonight ?? -99)
  }[key] || ((a, b) => a.mag - b.mag);
  return arr.sort(by);
}

/** Magnitude « effective » tenant compte de l'étendue (brillance de surface). */
export function effectiveMag(o) {
  if (o.kind === 'star' || o.kind === 'planet') return o.mag;
  let m = o.mag;
  const size = o.dim ? Math.max(...o.dim) : 5;
  if (o.cat === 'galaxie') m += 1.2 + (size > 20 ? 0.6 : 0);
  if (o.cat === 'nebuleuse' && o.type.includes('planétaire') && size < 3) m += 0.3;
  if (o.cat === 'nebuleuse' && !o.type.includes('planétaire')) m += 0.5;
  return m;
}

/** 0 = œil nu, 1 = jumelles, 2 = télescope. */
export function equipmentLevel(o) {
  if (o.kind === 'planet') return o.mag <= 5.5 ? 0 : o.mag <= 8.5 ? 1 : 2;
  if (o.kind === 'star') return o.mag <= 5 ? 0 : 1;
  const m = effectiveMag(o);
  if (m <= 4.6) return 0;
  if (m <= 8.6) return 1;
  return 2;
}
export const EQUIPMENT = ['Œil nu', 'Jumelles', 'Télescope'];
export const equipmentLabel = o => EQUIPMENT[equipmentLevel(o)];

export function difficulty(o) {
  const m = effectiveMag(o);
  if (m <= 4) return { level: 1, label: 'Facile' };
  if (m <= 7) return { level: 2, label: 'Accessible' };
  if (m <= 9.5) return { level: 3, label: 'Difficile' };
  return { level: 4, label: 'Expert' };
}

const DIR = ['le nord', 'le nord-est', 'l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest'];
/** Angle de position (degrés, du nord vers l'est) de p2 vu depuis p1 (ra/dec en degrés). */
export function positionAngle(ra1, dec1, ra2, dec2) {
  const dRa = (ra2 - ra1) * DEG, d1 = dec1 * DEG, d2 = dec2 * DEG;
  const y = Math.sin(dRa) * Math.cos(d2);
  const x = Math.cos(d1) * Math.sin(d2) - Math.sin(d1) * Math.cos(d2) * Math.cos(dRa);
  return norm360(Math.atan2(y, x) * RAD);
}

export function handSpan(deg) {
  if (deg < 1.5) return 'moins d’un doigt tendu à bout de bras';
  if (deg < 3) return 'environ un doigt à bout de bras';
  if (deg < 7) return 'environ ' + Math.round(deg / 2) + ' doigts à bout de bras (~' + Math.round(deg) + '°)';
  const fists = deg / 10;
  const r = Math.round(fists * 2) / 2;
  return 'environ ' + (r === 1 ? 'un poing fermé' : (String(r).replace('.', ',') + ' poings fermés')) + ' à bout de bras (~' + Math.round(deg) + '°)';
}

/** Chemin calculé depuis l'étoile brillante la plus proche. stars : [{name, ra, dec, mag}] */
export function computeStarHop(o, stars) {
  const cands = stars.filter(s => s.name && s.mag <= 2.6).map(s => ({ s, d: separation(s.ra, s.dec, o.ra, o.dec) })).filter(x => x.d > 0.2);
  if (!cands.length) return null;
  cands.sort((a, b) => (a.d + a.s.mag * 2) - (b.d + b.s.mag * 2));
  let best = cands[0];
  const near = cands.filter(c => c.d < 15).sort((a, b) => a.d - b.d)[0];
  if (near && near.d < best.d) best = near;
  const pa = positionAngle(best.s.ra, best.s.dec, o.ra, o.dec);
  const dir = DIR[Math.round(pa / 45) % 8];
  const fields = best.d / 6.5;
  return {
    from: best.s.name, fromMag: best.s.mag, sep: best.d, pa,
    steps: [
      'Repérez ' + best.s.name + ' (magnitude ' + String(best.s.mag.toFixed(1)).replace('.', ',') + '), l’une des étoiles brillantes du secteur.',
      'Déplacez-vous de ' + handSpan(best.d) + ' vers ' + dir + ' céleste (le nord céleste est la direction de l’Étoile polaire).',
      fields >= 1 ? 'Aux jumelles (champ ~6,5°), cela représente environ ' + String(Math.round(fields * 10) / 10).replace('.', ',') + ' champ' + (fields >= 1.5 ? 's' : '') + ' de vision.' : 'L’objet est dans le même champ de jumelles que l’étoile de départ.',
      'Utilisez le bouton « Voir dans le ciel » pour visualiser le trajet sur la carte.'
    ]
  };
}

/** Chemins rédigés pour les objets les plus célèbres. */
export const HOPS = {
  M31: ['Trouvez le « W » de Cassiopée et le grand carré de Pégase.', 'Depuis Alphératz (coin nord-est du carré), suivez la chaîne d’étoiles d’Andromède : Mirach est la deuxième étoile brillante.', 'De Mirach, remontez vers le nord-ouest par deux étoiles plus faibles (μ puis ν Andromède) : la galaxie est une tache allongée juste à côté de ν.'],
  M42: ['Trouvez les trois étoiles alignées du Baudrier d’Orion.', 'Sous le Baudrier, descendez le long de l’« épée » d’Orion : trois étoiles plus faibles alignées.', 'L’étoile centrale floue de l’épée, c’est la nébuleuse.'],
  M45: ['Suivez la ligne du Baudrier d’Orion vers le nord-ouest (vers le haut à droite en hiver), au-delà d’Aldébaran l’orangée.', 'À environ 15° plus loin, le petit chariot serré d’étoiles bleutées : les Pléiades.'],
  M44: ['Repérez Pollux (Gémeaux) et Régulus (Lion).', 'À peu près au milieu, dans le Cancer, une petite tache laiteuse visible à l’œil nu sous un ciel noir : la Crèche.'],
  M13: ['Trouvez le « trapèze » (Keystone) d’Hercule, entre Véga et Arcturus.', 'Sur le côté ouest du trapèze, entre les étoiles η et ζ d’Hercule, l’amas se trouve au tiers du chemin en partant de η.'],
  M57: ['Repérez Véga, puis le petit parallélogramme de la Lyre au sud-est.', 'L’anneau est entre les deux étoiles du bas, Sheliak (β) et Sulafat (γ), un peu plus près de Sheliak.'],
  M27: ['Depuis Albireo (tête du Cygne), descendez vers la petite constellation de la Flèche.', 'De γ Sagittae (la pointe de la Flèche), remontez d’environ 3° vers le nord : la nébuleuse de l’Haltère.'],
  M81: ['Dans la Grande Ourse, tracez la diagonale du « chariot » de Phecda vers Dubhe.', 'Prolongez-la d’environ la même longueur : M81 et M82 partagent le même champ aux jumelles.'],
  M82: ['Comme pour M81 : prolongez la diagonale Phecda–Dubhe d’autant vers le nord-ouest.', 'M82 est le fuseau allongé juste au nord de M81.'],
  M51: ['Partez d’Alkaïd, l’étoile au bout du manche de la Grande Ourse.', 'Déplacez-vous d’environ 3,5° vers le sud-ouest : la galaxie du Tourbillon est là, avec sa compagne.'],
  M8: ['Repérez la « théière » du Sagittaire, basse au sud en été.', 'Au-dessus du bec verseur, dans la Voie lactée, une tache claire : la Lagune ; la Trifide (M20) est juste au nord.'],
  M7: ['Suivez la queue du Scorpion jusqu’au dard (Shaula).', 'Environ 4° au nord-est du dard, un grand amas brillant : M7 ; M6 est un peu plus au nord-ouest.'],
  M35: ['Repérez Castor et Pollux, puis descendez la ligne des « pieds » des Gémeaux.', 'Près de la dernière étoile du pied (η et μ Gem), à l’ouest : une tache granuleuse, c’est M35.'],
  M33: ['Depuis Mirach (Andromède), partez dans la direction opposée à M31.', 'À la même distance environ, une très grande tache pâle : M33 (ciel bien noir indispensable).'],
  M22: ['Trouvez le sommet du couvercle de la théière du Sagittaire (Kaus Borealis).', 'À environ 2,5° au nord-est, une boule floue brillante : M22.'],
  M11: ['Depuis Altaïr, suivez la queue de l’Aigle vers le sud-ouest jusqu’à λ Aquilae.', 'Continuez légèrement vers le sud-ouest : l’amas du Canard sauvage, compact et riche.'],
  M92: ['Depuis le trapèze d’Hercule (étoile π Her), remontez d’environ 6° vers le nord.', 'Une boule floue plus petite que M13 : M92.'],
  M104: ['Repérez Spica puis le quadrilatère du Corbeau, à l’ouest.', 'À environ 11° à l’ouest de Spica, au nord-est de l’étoile δ du Corbeau, une galaxie fusiforme : le Sombrero.'],
  M3: ['Repérez Arcturus et Cor Caroli (Chiens de chasse).', 'À peu près à mi-chemin entre les deux, une boule floue : M3.'],
  M5: ['Depuis Unukalhaï (α du Serpent), descendez d’environ 8° vers le sud-ouest.', 'Près de la petite étoile 5 Serpentis : la boule brillante de M5.'],
  M4: ['Trouvez Antarès, le cœur rouge du Scorpion.', 'À environ 1,3° à l’ouest d’Antarès : M4, assez grand et diffus.'],
  M97: ['Dans la Grande Ourse, partez de Merak (le bas du chariot côté opposé au manche).', 'Déplacez-vous d’environ 2,3° vers le sud-est vers Phecda : la tache ronde du Hibou.']
};

/** Ce que l'on voit selon l'instrument, par catégorie. */
export function whatYouSee(o) {
  const ov = VIEW[o.id]; if (ov) return ov;
  const m = o.mag; const lvl = equipmentLevel(o);
  const eye = lvl === 0 ? 'Visible à l’œil nu sous un ciel noir, comme une petite tache floue.' : 'Invisible à l’œil nu.';
  if (o.cat === 'amas' && o.type.includes('globulaire')) return { oeil: eye, jumelles: m <= 8 ? 'Une petite boule cotonneuse comme une étoile floue.' : 'Une petite tache à peine visible.', telescope: 'Dès 150 mm, les étoiles du bord se résolvent en poussière d’étoiles ; le cœur reste dense.' };
  if (o.cat === 'amas') return { oeil: eye, jumelles: 'Une poignée d’étoiles regroupées, souvent le meilleur instrument pour les grands amas.', telescope: 'Des dizaines d’étoiles résolues ; préférez un faible grossissement.' };
  if (o.type.includes('planétaire')) return { oeil: eye, jumelles: m <= 8.5 ? 'Une petite tache ronde.' : 'Généralement invisible : trop petite ou trop faible.', telescope: 'Un petit disque grisâtre ou verdâtre ; un filtre OIII améliore le contraste.' };
  if (o.cat === 'nebuleuse') return { oeil: eye, jumelles: m <= 7 ? 'Une lueur diffuse autour de quelques étoiles.' : 'Difficile, seulement sous un ciel très noir.', telescope: 'Une nébulosité grise (l’œil ne perçoit pas les couleurs des photos) ; un filtre UHC aide beaucoup.' };
  if (o.cat === 'galaxie') return { oeil: eye, jumelles: m <= 8.5 ? 'Une petite tache ovale très pâle sous un ciel noir.' : 'Hors de portée des jumelles courantes.', telescope: 'Une lueur ovale grise avec un noyau plus brillant ; les bras spiraux n’apparaissent qu’avec un grand diamètre et un ciel parfait.' };
  return { oeil: eye, jumelles: 'Quelques étoiles groupées.', telescope: 'Un groupe d’étoiles sans nébulosité.' };
}
const VIEW = {
  M31: { oeil: 'Une tache allongée et floue, plus large que la pleine Lune, visible même depuis la campagne.', jumelles: 'Un fuseau lumineux au noyau brillant, avec M32 et M110 à proximité.', telescope: 'Noyau brillant, et sous un ciel noir une bande sombre de poussière ; elle déborde souvent du champ.' },
  M42: { oeil: 'L’« étoile » centrale de l’épée paraît floue.', jumelles: 'Une nébuleuse en éventail bien visible avec quelques étoiles.', telescope: 'Spectaculaire : volutes grises et verdâtres, et le Trapèze, quatre jeunes étoiles au cœur.' },
  M45: { oeil: 'Six à sept étoiles serrées en forme de petite casserole.', jumelles: 'Le meilleur instrument : des dizaines d’étoiles bleutées.', telescope: 'Trop étendu pour un fort grossissement ; utilisez le plus faible.' },
  M44: { oeil: 'Une tache laiteuse sous un ciel noir.', jumelles: 'Un essaim d’une trentaine d’étoiles, superbe.', telescope: 'Trop étendu : faible grossissement uniquement.' },
  M13: { oeil: 'À la limite, comme une étoile floue sous un ciel très noir.', jumelles: 'Une boule floue bien visible.', telescope: 'Dès 200 mm, des centaines d’étoiles résolues jusqu’au centre : inoubliable.' },
  M57: { oeil: 'Invisible à l’œil nu.', jumelles: 'Invisible ou presque (trop petite).', telescope: 'Un petit anneau de fumée gris parfaitement net dès 100 mm.' },
  M27: { oeil: 'Invisible à l’œil nu.', jumelles: 'Une petite tache carrée.', telescope: 'Une forme en trognon de pomme bien visible, superbe avec un filtre OIII.' },
  M51: { oeil: 'Invisible à l’œil nu.', jumelles: 'Une petite tache ronde sous un ciel noir.', telescope: 'Deux noyaux reliés ; la spirale apparaît dès 250 mm sous un ciel parfait.' },
  M81: { oeil: 'Invisible à l’œil nu.', jumelles: 'Une tache ovale, avec M82 dans le même champ.', telescope: 'Un ovale brillant au noyau marqué, M82 en cigare à côté.' },
  M8: { oeil: 'Une tache claire dans la Voie lactée.', jumelles: 'Une nébuleuse avec son amas d’étoiles.', telescope: 'La bande sombre qui la traverse et de nombreuses volutes.' },
  M1: { oeil: 'Invisible à l’œil nu.', jumelles: 'Une petite tache très pâle, difficile.', telescope: 'Un ovale grisâtre aux bords irréguliers.' },
  M104: { oeil: 'Invisible à l’œil nu.', jumelles: 'Une petite tache allongée.', telescope: 'Le fuseau traversé par sa bande sombre dès 200 mm.' },
  M22: { oeil: 'Une étoile floue sous un ciel du Sud bien dégagé.', jumelles: 'Une grosse boule floue.', telescope: 'Facile à résoudre en étoiles, même avec 100 mm.' }
};

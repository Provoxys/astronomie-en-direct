// Badges et défis (logique pure).
export const BADGES = [
  { id: 'first', nom: 'Première lumière', desc: 'Enregistrer une première observation', icon: '✨', test: s => s.total >= 1 },
  { id: 'five', nom: 'Observateur assidu', desc: 'Enregistrer 5 observations', icon: '🔭', test: s => s.total >= 5 },
  { id: 'twenty', nom: 'Carnet bien rempli', desc: 'Enregistrer 20 observations', icon: '📓', test: s => s.total >= 20 },
  { id: 'messier5', nom: 'Chasseur de Messier', desc: 'Observer 5 objets de Messier différents', icon: '🌌', test: s => s.messier >= 5 },
  { id: 'messier20', nom: 'Marathonien de Messier', desc: 'Observer 20 objets de Messier différents', icon: '🏅', test: s => s.messier >= 20 },
  { id: 'planets', nom: 'Tour des planètes', desc: 'Observer 3 planètes différentes', icon: '🪐', test: s => s.planets >= 3 },
  { id: 'moon', nom: 'Sélénophile', desc: 'Observer la Lune', icon: '🌙', test: s => s.moon },
  { id: 'nights', nom: 'Trois nuits sous les étoiles', desc: 'Observer lors de 3 nuits différentes', icon: '🌠', test: s => s.nights >= 3 },
  { id: 'places', nom: 'Nomade du ciel', desc: 'Observer depuis 2 lieux différents', icon: '📍', test: s => s.places >= 2 }
];
const PLANETS = ['mercure', 'venus', 'vénus', 'mars', 'jupiter', 'saturne', 'uranus', 'neptune'];
export function journalStats(list) {
  const l = Array.isArray(list) ? list : [];
  const messier = new Set(), planets = new Set(), nights = new Set(), places = new Set();
  let moon = false;
  for (const e of l) {
    const o = String(e.objet || '').toLowerCase();
    const m = o.match(/^m\s?(\d{1,3})\b/); if (m && +m[1] >= 1 && +m[1] <= 110) messier.add(+m[1]);
    for (const p of PLANETS) if (o.includes(p)) planets.add(p.replace('vé', 've'));
    if (o.includes('lune')) moon = true;
    if (e.date) nights.add(e.date);
    if (e.lieu && e.lieu.trim()) places.add(e.lieu.trim().toLowerCase());
  }
  return { total: l.length, messier: messier.size, planets: planets.size, moon, nights: nights.size, places: places.size, messierIds: messier };
}
export function earnedBadges(stats) { return BADGES.filter(b => b.test(stats)).map(b => b.id); }

/** Défis de la nuit : construits à partir des objets recommandés (liste [{name, kind, ...}]). */
export function nightChallenges(picks, { moonIllum = 0, showers = [] } = {}) {
  const out = [];
  const planets = picks.filter(p => p.kind === 'planet' || p.kind === 'body');
  const mess = picks.filter(p => p.kind === 'messier');
  if (planets[0]) out.push({ id: 'p1', icon: '🪐', titre: 'Repérez ' + planets[0].name, texte: 'Trouvez ' + planets[0].name + ' à l’œil nu puis observez-la aux jumelles ou au télescope.', target: planets[0] });
  if (mess[0]) out.push({ id: 'm1', icon: '🌌', titre: 'Trouvez ' + mess[0].name, texte: moonIllum > 0.6 ? 'La Lune est brillante : prenez votre temps et utilisez la vision décalée.' : 'Servez-vous du chemin indiqué dans sa fiche pour le trouver.', target: mess[0] });
  if (mess[1]) out.push({ id: 'm2', icon: '✨', titre: 'Bonus : ' + mess[1].name, texte: 'Un deuxième objet du ciel profond pour prolonger la soirée.', target: mess[1] });
  out.push({ id: 'cons', icon: '⭐', titre: 'Reconnaître 3 constellations', texte: 'Partez d’une figure facile (Grande Ourse, Orion, Cassiopée selon la saison) et nommez trois constellations.' });
  if (showers.length) out.push({ id: 'met', icon: '☄️', titre: 'Comptez les étoiles filantes', texte: 'Les ' + showers[0].nom + ' sont actives : allongez-vous 15 minutes loin des lumières et comptez les météores.' });
  out.push({ id: 'log', icon: '📓', titre: 'Notez une observation', texte: 'Ajoutez ce que vous avez vu dans le Journal pour progresser vers les badges.' });
  return out;
}

// Données de référence des astres du Système solaire (valeurs NASA/IAU arrondies).
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
export const BODIES = {
  Sun: { fr: 'Soleil', diam: 1392700, color: '#ffd76a', sym: '☉' },
  Moon: { fr: 'Lune', diam: 3474.8, color: '#e8e6df', sym: '☾' },
  Mercury: { fr: 'Mercure', diam: 4879, color: '#b9aea2', sym: '☿', a: 0.387, period: 87.97, day: '58,6 jours', moons: 0, facts: 'La plus petite planète et la plus proche du Soleil. Toujours basse près de l’horizon, juste après le coucher ou avant le lever du Soleil.' },
  Venus: { fr: 'Vénus', diam: 12104, color: '#f3e3b5', sym: '♀', a: 0.723, period: 224.7, day: '243 jours (rotation rétrograde)', moons: 0, facts: 'L’astre le plus brillant après le Soleil et la Lune : « l’étoile du Berger ». Son épaisse atmosphère de CO₂ en fait la planète la plus chaude (environ 465 °C).' },
  Earth: { fr: 'Terre', diam: 12742, color: '#4f8fe0', sym: '⊕', a: 1, period: 365.25, day: '23 h 56 min', moons: 1, facts: 'Notre planète, la seule connue à abriter la vie.' },
  Mars: { fr: 'Mars', diam: 6779, color: '#e0784a', sym: '♂', a: 1.524, period: 686.98, day: '24 h 37 min', moons: 2, facts: 'La planète rouge, couleur due à l’oxyde de fer. Elle abrite Olympus Mons, le plus grand volcan du Système solaire.' },
  Jupiter: { fr: 'Jupiter', diam: 139820, color: '#e0c9a6', sym: '♃', a: 5.203, period: 4332.6, day: '9 h 56 min', moons: 95, facts: 'La géante gazeuse : plus de deux fois la masse de toutes les autres planètes réunies. Sa Grande Tache rouge est une tempête plus large que la Terre.' },
  Saturn: { fr: 'Saturne', diam: 116460, color: '#e8d49a', sym: '♄', a: 9.537, period: 10759, day: '10 h 34 min', moons: 146, facts: 'Célèbre pour ses anneaux de glace et de roche, visibles dans le plus petit télescope.' },
  Uranus: { fr: 'Uranus', diam: 50724, color: '#9fdde4', sym: '⛢', a: 19.19, period: 30687, day: '17 h 14 min', moons: 28, facts: 'Géante de glaces couchée sur le côté (axe incliné de 98°). À la limite de la visibilité à l’œil nu.' },
  Neptune: { fr: 'Neptune', diam: 49244, color: '#5b7fe6', sym: '♆', a: 30.07, period: 60190, day: '16 h 6 min', moons: 16, facts: 'La planète la plus lointaine, découverte en 1846 grâce aux calculs d’Urbain Le Verrier. Vents les plus rapides du Système solaire.' },
  Pluto: { fr: 'Pluton', diam: 2377, color: '#c9b9a5', sym: '♇', a: 39.48, period: 90560, moons: 5, facts: 'Planète naine de la ceinture de Kuiper.' }
};
export const frName = b => BODIES[b]?.fr || b;

/** Ce que l'on voit vraiment selon l'instrument. */
export const PLANET_VIEW = {
  Moon: { oeil: 'Les mers sombres et les zones claires, la lumière cendrée autour du croissant.', jumelles: 'Les grands cratères le long du terminateur (limite jour/nuit), les mers bien découpées.', telescope: 'Des milliers de cratères, montagnes et rainures ; les ombres sont spectaculaires près du terminateur.' },
  Mercury: { oeil: 'Un point lumineux rosé, bas dans les lueurs du crépuscule ou de l’aube.', jumelles: 'Aide à le repérer dans le ciel clair, sans détail.', telescope: 'Une minuscule phase comme une petite Lune, souvent agitée par la turbulence.' },
  Venus: { oeil: 'Un point blanc éblouissant, impossible à manquer.', jumelles: 'On devine la phase en croissant lorsqu’elle est proche de la Terre.', telescope: 'Sa phase très nette (croissant ou gibbeuse), sans détail de surface : les nuages sont uniformes.' },
  Mars: { oeil: 'Un point orangé ou rouge, très brillant autour des oppositions.', jumelles: 'La couleur orangée ressort, pas de disque.', telescope: 'Un petit disque orangé ; autour des oppositions, la calotte polaire blanche et des taches sombres.' },
  Jupiter: { oeil: 'Un point brillant blanc-crème qui ne scintille pas.', jumelles: 'Jusqu’à quatre satellites galiléens alignés comme des perles (Io, Europe, Ganymède, Callisto).', telescope: 'Les bandes nuageuses, parfois la Grande Tache rouge, et les ombres des satellites.' },
  Saturn: { oeil: 'Un point jaune pâle et stable.', jumelles: 'Une forme ovale ou allongée (les anneaux), et parfois Titan.', telescope: 'Les anneaux dès un grossissement de 30×, la division de Cassini avec un instrument moyen, Titan et d’autres lunes.' },
  Uranus: { oeil: 'À la limite de visibilité, seulement sous un ciel très noir et en sachant où chercher.', jumelles: 'Un point bleu-vert parmi les étoiles.', telescope: 'Un minuscule disque bleu-vert sans détail.' },
  Neptune: { oeil: 'Invisible à l’œil nu.', jumelles: 'Un point très faible, à identifier avec une carte.', telescope: 'Un tout petit disque bleuté au fort grossissement.' },
  Sun: { oeil: 'NE JAMAIS regarder le Soleil sans filtre homologué ISO 12312-2.', jumelles: 'Uniquement avec un filtre solaire placé devant les objectifs.', telescope: 'Uniquement avec un filtre solaire pleine ouverture : taches solaires, granulation.' }
};

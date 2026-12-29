// Score de qualité d'observation et planification de la soirée (fonctions pures).
import { clamp } from './coords.js';

export const LABELS = [[80, 'Excellent'], [60, 'Bon'], [40, 'Moyen'], [20, 'Médiocre'], [0, 'Mauvais']];
export const scoreLabel = s => LABELS.find(([m]) => s >= m)[1];

/**
 * Score 0–100 d'une heure d'observation.
 * h : { cloud, humidity, wind, sunAlt, moonAlt, moonIllum, visibility }
 */
export function hourScore(h) {
  const cloud = clamp(h.cloud ?? 100, 0, 100);
  const parts = {};
  parts.nuages = Math.pow(1 - cloud / 100, 1.4);
  const hu = h.humidity ?? 70;
  parts.humidite = hu <= 70 ? 1 : clamp(1 - (hu - 70) / 30 * 0.7, 0.3, 1);
  const w = h.wind ?? 5;
  parts.vent = w <= 10 ? 1 : w >= 40 ? 0.2 : 1 - (w - 10) / 30 * 0.8;
  const sa = h.sunAlt;
  parts.obscurite = sa <= -18 ? 1 : sa <= -12 ? 0.75 + (-12 - sa) / 6 * 0.25 : sa <= -6 ? 0.35 + (-6 - sa) / 6 * 0.4 : sa <= 0 ? 0.1 : 0;
  const ma = h.moonAlt ?? -90, mi = h.moonIllum ?? 0;
  parts.lune = ma <= 0 ? 1 : 1 - mi * 0.75 * clamp((ma + 2) / 25, 0, 1);
  if (h.visibility != null && h.visibility < 10000) parts.nuages *= clamp(h.visibility / 10000, 0.2, 1);
  const weighted = 0.4 * parts.nuages + 0.2 * parts.obscurite + 0.17 * parts.lune + 0.12 * parts.humidite + 0.11 * parts.vent;
  let score = 100 * weighted * (0.2 + 0.8 * parts.nuages);
  if (sa > -6) score = Math.min(score, 10);
  score = Math.round(clamp(score, 0, 100));
  return { score, label: scoreLabel(score), parts };
}

/** Meilleur créneau (fenêtre glissante de len heures consécutives) parmi des heures notées { time, score, sunAlt }. */
export function bestSlot(hours, len = 2) {
  const night = hours.filter(h => h.sunAlt <= -12);
  if (!night.length) return null;
  let best = null;
  for (let i = 0; i + len <= night.length; i++) {
    const w = night.slice(i, i + len);
    if (+w[w.length - 1].time - +w[0].time > (len - 1) * 3600e3 + 60e3) continue;
    const avg = w.reduce((a, h) => a + h.score, 0) / len;
    if (!best || avg > best.score) best = { start: w[0].time, end: new Date(+w[w.length - 1].time + 3600e3), score: Math.round(avg) };
  }
  if (!best) { const h = night.reduce((a, b) => b.score > a.score ? b : a); best = { start: h.time, end: new Date(+h.time + 3600e3), score: h.score }; }
  return best;
}

/** Recommandation en français à partir du meilleur créneau et du contexte. */
export function recommendation({ slot, moonIllum = 0, moonUpDuringSlot = false, cloudAvg = null }) {
  if (!slot) return { verdict: 'Pas de nuit noire', text: 'Le Soleil ne descend pas assez sous l’horizon cette nuit : le ciel reste clair. Profitez-en pour observer la Lune, les planètes brillantes et les étoiles les plus lumineuses.' };
  const s = slot.score;
  let verdict, text;
  if (s >= 70) { verdict = 'Sortez observer !'; text = 'Conditions très favorables : ciel dégagé et nuit bien noire.'; }
  else if (s >= 50) { verdict = 'Bonne soirée en vue'; text = 'Conditions correctes pour l’observation.'; }
  else if (s >= 30) { verdict = 'Conditions moyennes'; text = 'Visez les objets brillants : Lune, planètes, amas et étoiles doubles.'; }
  else { verdict = 'Soirée peu favorable'; text = 'Le ciel risque d’être couvert ou trop lumineux. Préparez plutôt votre prochaine sortie.'; }
  if (moonUpDuringSlot && moonIllum > 0.5) text += ' La Lune, très éclairée, gênera les galaxies et nébuleuses : privilégiez la Lune elle-même, les planètes et les amas.';
  else if (!moonUpDuringSlot && s >= 50) text += ' La Lune est couchée sur ce créneau : idéal pour le ciel profond.';
  if (cloudAvg != null && cloudAvg > 60) text += ' Couverture nuageuse importante annoncée.';
  return { verdict, text };
}

/** Niveau d'instrument : 0 œil nu, 1 jumelles, 2 télescope. */
export const LEVELS = ['Œil nu', 'Jumelles', 'Télescope'];

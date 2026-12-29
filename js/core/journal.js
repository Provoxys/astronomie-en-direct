// Journal d'observation : export / import JSON et fusion (fonctions pures).

/** Contenu du fichier JSON exporté. */
export function exportJournal(list, now = new Date()) {
  return { application: 'Astronomie en direct', version: 1, exporte: now.toISOString(), observations: list };
}

/** Valide et normalise des données importées (tableau ou objet { observations: [...] }). */
export function validateEntries(data) {
  const arr = Array.isArray(data) ? data : data?.observations;
  if (!Array.isArray(arr)) throw new Error('Format invalide : liste d’observations attendue.');
  return arr.filter(e => e && typeof e === 'object' && e.date && e.objet).map(e => ({ id: String(e.id || crypto.randomUUID()), date: String(e.date).slice(0, 10), heure: String(e.heure || '').slice(0, 5), lieu: String(e.lieu || ''), objet: String(e.objet), instrument: String(e.instrument || ''), conditions: String(e.conditions || ''), notes: String(e.notes || ''), note: Math.max(0, Math.min(5, Math.round(+e.note || 0))) }));
}

/** Fusionne des entrées importées dans la liste existante (sans doublon d'identifiant), tri décroissant date+heure. */
export function mergeEntries(existing, imported) {
  const l = existing.slice(); const ids = new Set(l.map(x => x.id)); let added = 0;
  for (const d of imported) if (!ids.has(d.id)) { l.push(d); ids.add(d.id); added++; }
  l.sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure));
  return { list: l, added };
}

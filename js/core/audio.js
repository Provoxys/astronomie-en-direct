// État du fond sonore (logique pure, testable).
export const AUDIO_KEY = 'astro.audio';
export const DEFAULT_AUDIO = { enabled: false, volume: 0.5, chimes: true };

export function loadAudioPrefs(storage) {
  try { const v = JSON.parse(storage.getItem(AUDIO_KEY)); if (!v || typeof v !== 'object') return { ...DEFAULT_AUDIO }; return normalizePrefs(v); } catch { return { ...DEFAULT_AUDIO }; }
}
export function normalizePrefs(v) {
  const vol = Number(v.volume);
  return { enabled: !!v.enabled, volume: isFinite(vol) ? Math.max(0, Math.min(1, vol)) : DEFAULT_AUDIO.volume, chimes: v.chimes == null ? true : !!v.chimes };
}
export function saveAudioPrefs(storage, prefs) { try { storage.setItem(AUDIO_KEY, JSON.stringify(normalizePrefs(prefs))); } catch {} }

/** Le son doit-il être audible ? (activé, volume > 0, onglet visible, contexte démarré) */
export function shouldPlay(prefs, { hidden = false, started = true } = {}) {
  return !!prefs.enabled && prefs.volume > 0 && !hidden && started;
}

/** Gain cible du fondu. */
export function targetGain(prefs, env = {}) { return shouldPlay(prefs, env) ? prefs.volume : 0; }

/** Prochain délai (s) avant un carillon aléatoire, entre min et max. */
export function nextChimeDelay(rand = Math.random, min = 4, max = 14) { return min + (max - min) * rand(); }

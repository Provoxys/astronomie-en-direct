import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAudioPrefs, saveAudioPrefs, normalizePrefs, shouldPlay, targetGain, nextChimeDelay, DEFAULT_AUDIO } from '../js/core/audio.js';

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test('fond sonore désactivé par défaut', () => {
  assert.equal(DEFAULT_AUDIO.enabled, false);
  assert.deepEqual(loadAudioPrefs(mem()), DEFAULT_AUDIO);
});

test('préférences mémorisées et normalisées', () => {
  const s = mem();
  saveAudioPrefs(s, { enabled: true, volume: 0.3, chimes: false });
  assert.deepEqual(loadAudioPrefs(s), { enabled: true, volume: 0.3, chimes: false });
  assert.equal(normalizePrefs({ volume: 7 }).volume, 1);
  assert.equal(normalizePrefs({ volume: -1 }).volume, 0);
  assert.equal(normalizePrefs({ volume: 'abc' }).volume, DEFAULT_AUDIO.volume);
  s.setItem('astro.audio', '{cassé');
  assert.deepEqual(loadAudioPrefs(s), DEFAULT_AUDIO);
});

test('lecture seulement si activé, volume > 0, onglet visible et contexte démarré', () => {
  const on = { enabled: true, volume: 0.5 };
  assert.equal(shouldPlay(on), true);
  assert.equal(shouldPlay({ ...on, enabled: false }), false);
  assert.equal(shouldPlay({ ...on, volume: 0 }), false);
  assert.equal(shouldPlay(on, { hidden: true }), false);
  assert.equal(shouldPlay(on, { started: false }), false);
  assert.equal(targetGain(on), 0.5);
  assert.equal(targetGain(on, { hidden: true }), 0);
});

test('délai des carillons dans l’intervalle', () => {
  assert.equal(nextChimeDelay(() => 0), 4);
  assert.equal(nextChimeDelay(() => 1), 14);
  const d = nextChimeDelay(() => 0.5); assert.ok(d > 4 && d < 14);
});

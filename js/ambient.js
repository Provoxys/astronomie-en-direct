// Fond sonore spatial génératif (Web Audio) : nappes lentes, bourdon doux, carillons aléatoires, sons d'interaction.
// Aucun fichier audio : tout est synthétisé.
import { loadAudioPrefs, saveAudioPrefs, normalizePrefs, targetGain, nextChimeDelay } from './core/audio.js';

let prefs = loadAudioPrefs(localStorage);
let ctx = null, master = null, started = false, padTimer = 0, chimeTimer = 0, nodes = [];
const listeners = [];
const reduced = () => false;

export const getPrefs = () => ({ ...prefs });
export function onChange(fn) { listeners.push(fn); }
function emit() { listeners.forEach(f => { try { f(getPrefs()); } catch {} }); }

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0;
  // Réverbération douce par convolution avec une réponse impulsionnelle synthétique
  const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, 4.5, 2.4);
  const wet = ctx.createGain(); wet.gain.value = 0.55;
  const dry = ctx.createGain(); dry.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  master.connect(dry).connect(comp); master.connect(conv).connect(wet).connect(comp);
  comp.connect(ctx.destination);
  return ctx;
}
function impulse(c, seconds, decay) {
  const n = Math.floor(c.sampleRate * seconds), buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
  return buf;
}

// Accords pentatoniques (Hz), graves et doux
const CHORDS = [
  [110.00, 164.81, 220.00, 261.63, 329.63],
  [98.00, 146.83, 196.00, 246.94, 293.66],
  [87.31, 130.81, 174.61, 220.00, 261.63],
  [110.00, 146.83, 196.00, 261.63, 293.66]
];
let chordIdx = 0;
function startPads() {
  const c = ctx;
  // Bourdon
  const droneGain = c.createGain(); droneGain.gain.value = 0.10;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.6;
  droneGain.connect(lp).connect(master);
  [55, 55.4, 82.41].forEach(f => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(droneGain); o.start(); nodes.push(o); });
  // LFO lent sur le filtre
  const lfo = c.createOscillator(); lfo.frequency.value = 0.03; const lfoG = c.createGain(); lfoG.gain.value = 160; lfo.connect(lfoG).connect(lp.frequency); lfo.start(); nodes.push(lfo);
  scheduleChord(true);
  scheduleChime();
}
let padVoices = [];
function scheduleChord(first) {
  if (!ctx) return;
  const c = ctx, now = c.currentTime;
  const chord = CHORDS[chordIdx % CHORDS.length]; chordIdx++;
  const fade = 9, hold = 22;
  const old = padVoices; padVoices = [];
  old.forEach(v => { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, fade / 3); v.os.forEach(o => o.stop(now + fade * 2)); });
  const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900;
  filt.connect(master);
  chord.forEach((f, i) => {
    const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.055 / (1 + i * 0.25), now, fade / 3);
    g.connect(filt);
    const os = [];
    [-4, 4].forEach(det => { const o = c.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = det; o.connect(g); o.start(); os.push(o); });
    // respiration lente du volume
    const lfo = c.createOscillator(); lfo.frequency.value = 0.05 + i * 0.013; const lg = c.createGain(); lg.gain.value = 0.015; lfo.connect(lg).connect(g.gain); lfo.start(); os.push(lfo);
    padVoices.push({ g, os });
  });
  padTimer = setTimeout(() => scheduleChord(false), (hold + (first ? 4 : 0)) * 1000);
}
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
function chime(freq, vol = 0.08, pan = (Math.random() * 1.6 - 0.8)) {
  if (!ctx || !prefs.chimes) return;
  const c = ctx, now = c.currentTime;
  const g = c.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(vol, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + 5.5);
  const p = c.createStereoPanner ? c.createStereoPanner() : null;
  if (p) { p.pan.value = pan; g.connect(p).connect(master); } else g.connect(master);
  [[1, 1], [2.01, 0.25], [3.0, 0.08]].forEach(([m, a]) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m; const og = c.createGain(); og.gain.value = a; o.connect(og).connect(g); o.start(now); o.stop(now + 6); });
}
function scheduleChime() {
  clearTimeout(chimeTimer);
  chimeTimer = setTimeout(() => { if (prefs.enabled && !document.hidden) chime(PENTA[Math.floor(Math.random() * PENTA.length)]); scheduleChime(); }, nextChimeDelay() * 1000);
}

function applyGain(fade = 1.8) {
  if (!ctx) return;
  const t = targetGain(prefs, { hidden: document.hidden, started });
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(t, ctx.currentTime, fade / 3);
  if (!prefs.enabled || document.hidden) setTimeout(() => { if (ctx && (!prefs.enabled || document.hidden) && ctx.state === 'running') ctx.suspend().catch(() => {}); }, (fade + 1) * 1000);
}

/** Démarre le contexte (doit être appelé depuis un geste utilisateur). */
export async function enable() {
  if (!ensureCtx()) return false;
  prefs = normalizePrefs({ ...prefs, enabled: true }); saveAudioPrefs(localStorage, prefs);
  try { await ctx.resume(); } catch {}
  if (!started) { started = true; startPads(); }
  applyGain(2.5); emit();
  return true;
}
export function disable() {
  prefs = normalizePrefs({ ...prefs, enabled: false }); saveAudioPrefs(localStorage, prefs);
  applyGain(1.2); emit();
}
export async function toggle() { if (prefs.enabled) { disable(); return false; } return enable(); }
export function setVolume(v) { prefs = normalizePrefs({ ...prefs, volume: v }); saveAudioPrefs(localStorage, prefs); applyGain(0.4); emit(); }
export function setChimes(on) { prefs = normalizePrefs({ ...prefs, chimes: !!on }); saveAudioPrefs(localStorage, prefs); emit(); }

/** Petit son doux lors d'une sélection (seulement si le fond sonore est actif). */
export function tapTone(kind = 'star') {
  if (!ctx || !prefs.enabled || document.hidden || ctx.state !== 'running') return;
  const f = kind === 'planet' ? 392 : kind === 'moon' ? 440 : 659.25;
  const save = prefs.chimes; prefs.chimes = true; chime(f, 0.06, 0); prefs.chimes = save;
}

export function initAmbient() {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (!document.hidden && prefs.enabled) { ctx.resume().then(() => applyGain(1.5)).catch(() => {}); }
    else applyGain(0.8);
  });
}
export const isSupported = () => !!(window.AudioContext || window.webkitAudioContext);

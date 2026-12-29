// Effets animés de la carte du ciel : étoiles filantes, satellites en direct, pulsation des levers.
import { horVec } from './core/coords.js';

const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ----- Étoiles filantes ----- */
let meteors = [], nextMeteor = 0, showerRate = 0, showers = null;
export async function loadShowers() {
  if (showers) return showers;
  try { showers = await (await fetch(new URL('../data/meteors.json', import.meta.url))).json(); } catch { showers = []; }
  return showers;
}
const MONTHS = {};
/** Activité approximative (0–1) des essaims à une date, d'après les dates de début/fin JJ/MM. */
export function showerActivity(list, date) {
  if (!list) return { rate: 0, active: [] };
  const y = date.getUTCFullYear();
  const dm = s => { const [d, m] = s.split('/').map(Number); return { d, m }; };
  const active = [];
  for (const s of list) {
    const a = dm(s.debut), b = dm(s.fin);
    for (const yy of [y - 1, y, y + 1]) {
      const start = Date.UTC(yy, a.m - 1, a.d), end = Date.UTC(yy + (b.m < a.m ? 1 : 0), b.m - 1, b.d, 23, 59);
      if (+date >= start && +date <= end) { active.push(s); break; }
    }
  }
  const rate = active.reduce((m, s) => Math.max(m, Math.min(1, (s.zhr || 10) / 100)), 0);
  return { rate, active };
}

function spawnMeteor(W, H) {
  const ang = Math.PI * (0.15 + Math.random() * 0.7) + (Math.random() < 0.5 ? 0 : Math.PI);
  const speed = 380 + Math.random() * 420;
  meteors.push({ x: Math.random() * W, y: Math.random() * H * 0.6, vx: Math.cos(ang) * speed, vy: Math.abs(Math.sin(ang)) * speed * 0.8 + 60, t: 0, life: 0.6 + Math.random() * 0.6, len: 60 + Math.random() * 90 });
}

export function drawMeteors(c, W, H, dt, date, sunAlt, enabled) {
  if (!enabled || reduced) return;
  const act = showerActivity(showers, date);
  showerRate = act.rate;
  const night = sunAlt < -6;
  if (night) {
    nextMeteor -= dt;
    if (nextMeteor <= 0) { spawnMeteor(W, H); const base = 9 - 7 * showerRate; nextMeteor = base * (0.4 + Math.random() * 1.2); }
  }
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  meteors = meteors.filter(m => m.t < m.life);
  for (const m of meteors) {
    m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt;
    const u = m.t / m.life; const a = Math.sin(Math.PI * Math.min(1, u)) * 0.9;
    const n = Math.hypot(m.vx, m.vy); const tx = m.x - m.vx / n * m.len, ty = m.y - m.vy / n * m.len;
    const g = c.createLinearGradient(m.x, m.y, tx, ty);
    g.addColorStop(0, 'rgba(255,255,255,' + a + ')'); g.addColorStop(0.3, 'rgba(190,220,255,' + a * 0.5 + ')'); g.addColorStop(1, 'rgba(160,200,255,0)');
    c.strokeStyle = g; c.lineWidth = 1.8; c.beginPath(); c.moveTo(m.x, m.y); c.lineTo(tx, ty); c.stroke();
  }
  c.restore();
  return act;
}

/* ----- Satellites en direct ----- */
let satLib = null, satRecs = [], satTried = 0;
const SATS = [[25544, 'ISS'], [48274, 'Tiangong'], [20580, 'Hubble']];
export async function loadSatellites(libLoader) {
  if (satRecs.length || Date.now() - satTried < 600000) return;
  satTried = Date.now();
  try {
    satLib = await libLoader();
    for (const [id, nom] of SATS) {
      const key = 'astro.tle.' + id; let tle = null;
      try { tle = JSON.parse(localStorage.getItem(key)); } catch {}
      if (!tle || Date.now() - tle.at > 6 * 3600e3) {
        try { const r = await fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR=' + id + '&FORMAT=TLE'); if (r.ok) { const t = parseTLE(await r.text()); tle = { ...t, at: Date.now() }; localStorage.setItem(key, JSON.stringify(tle)); } } catch {}
      }
      if (tle) satRecs.push({ id, nom, rec: satLib.twoline2satrec(tle.l1, tle.l2) });
    }
  } catch {}
}
function parseTLE(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const i = lines.findIndex(l => l.startsWith('1 '));
  return { name: lines[i - 1] || '', l1: lines[i], l2: lines[i + 1] };
}
const D2R = Math.PI / 180;
export function drawSatellites(c, project, date, obs, sunAlt, enabled, hits, tSec) {
  if (!enabled || !satLib || !satRecs.length) return;
  for (const s of satRecs) {
    let pv, gmst;
    try { pv = satLib.propagate(s.rec, date); gmst = satLib.gstime(date); } catch { continue; }
    if (!pv || !pv.position) continue;
    const ecf = satLib.eciToEcf(pv.position, gmst);
    const look = satLib.ecfToLookAngles({ latitude: obs.lat * D2R, longitude: obs.lon * D2R, height: (obs.elev || 0) / 1000 }, ecf);
    const el = look.elevation / D2R, az = look.azimuth / D2R;
    if (el < 0) continue;
    const p = project(horVec(az, el)); if (p[2] < -0.5) continue;
    const iss = s.id === 25544;
    const pulse = reduced ? 1 : 1 + 0.25 * Math.sin(tSec * 5);
    c.save();
    c.fillStyle = iss ? '#ffffff' : '#b8f0ff';
    c.shadowColor = iss ? '#ffe7a8' : '#7cc4ff'; c.shadowBlur = 10;
    c.beginPath(); c.arc(p[0], p[1], (iss ? 3.4 : 2.4) * pulse, 0, 7); c.fill();
    c.shadowBlur = 0;
    if (iss) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(p[0] - 9, p[1]); c.lineTo(p[0] - 5, p[1]); c.moveTo(p[0] + 5, p[1]); c.lineTo(p[0] + 9, p[1]); c.stroke(); }
    c.font = '600 11px system-ui'; c.fillStyle = 'rgba(255,255,255,.9)'; c.fillText(s.nom, p[0] + 10, p[1] - 6);
    c.restore();
    hits.push({ x: p[0], y: p[1], r: 14, o: { kind: 'sat', id: 'SAT' + s.id, name: s.nom, alt: el, az, range: look.rangeSat }, pri: -5 });
  }
}

/* ----- Pulsation lors d'un lever ----- */
const prevAlt = new Map(), pulses = [];
export function trackRise(id, alt, x, y) {
  const prev = prevAlt.get(id);
  prevAlt.set(id, alt);
  if (prev != null && prev < 0 && alt >= 0 && !reduced) pulses.push({ x, y, t: 0 });
}
export function drawPulses(c, dt) {
  pulses.forEach(p => { p.t += dt; });
  for (const p of pulses) {
    const u = p.t / 2.2; if (u > 1) continue;
    c.beginPath(); c.arc(p.x, p.y, 8 + u * 40, 0, 7); c.strokeStyle = 'rgba(255,231,168,' + (1 - u) * 0.8 + ')'; c.lineWidth = 2; c.stroke();
  }
  while (pulses.length && pulses[0].t > 2.2) pulses.shift();
}

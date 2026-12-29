// Ciel en direct : carte du ciel animée (canvas 2D), gestes, temps, boussole, export.
import { astro } from '../lib.js';
import { skyData } from '../data.js';
import { $, esc, openSheet, toast, shareOrDownload } from '../ui.js';
import { DEG, RAD, gmstDeg, precessionMatrix, mulMat, makeProjector, horVec, vecToHor, projScale, bvToRGB, equVec, clamp, norm360, deviceToHorizontal, separation } from '../core/coords.js';
import { fmtTime, fmtDate, fmtMag, fmtDeg, cardinal, fmtNum, fmtDistanceKm, fmtRA, fmtDec, normalize, localParts, zonedToDate } from '../core/format.js';
import { BODIES, PLANETS, PLANET_VIEW, frName } from '../core/bodies.js';
import { renderMoon, brightLimbPA } from '../moonrender.js';
import { HOPS, computeStarHop, whatYouSee, equipmentLabel, difficulty } from '../core/catalog.js';
import { satellite } from '../lib.js';
import * as fx from '../skyfx.js';
import * as ambient from '../ambient.js';

let A, D, app, root, canvas, ctx, W = 0, H = 0, dpr = 1;
const S = { az: 180, alt: 30, fov: 110, sim: Date.now(), live: true, speed: 1, playing: true, selected: null, compass: false,
  layers: { lines: true, names: true, grid: false, ecl: true, milky: true, dso: true, atm: true, labels: true, meteors: true, sats: true } };
let running = false, lastT = 0, fxDt = 0.016, inertia = null, arStream = null, precYear = null, PM = null, starsDate = [];
let bodies = [], bodiesAt = 0, hits = [], moonSprite = null, moonKey = '';
const SPEEDS = [-3600, -600, -60, 1, 60, 600, 3600, 86400];
const SPEED_LBL = { '-3600': '−1 h/s', '-600': '−10 min/s', '-60': '−1 min/s', '1': 'Temps réel', '60': '1 min/s', '600': '10 min/s', '3600': '1 h/s', '86400': '1 j/s' };

export async function mount(el, ctxApp) {
  app = ctxApp; root = el; el.classList.add('full');
  try { S.layers = { ...S.layers, ...JSON.parse(localStorage.getItem('astro.sky.layers') || '{}') }; } catch {}
  el.innerHTML = '<div class="sky-wrap" id="skyWrap"><canvas id="skyCanvas" aria-label="Carte du ciel interactive" role="img"></canvas>' +
    '<div class="sky-ui top"><div class="sky-search"><input id="skySearch" type="search" placeholder="Chercher un astre…" aria-label="Chercher un astre" autocomplete="off"><div class="sky-results glass" id="skyResults" hidden></div></div>' +
    '<div class="sky-tools glass" id="skyTools"><button class="pill tools-toggle" id="toolsToggle" aria-expanded="false" aria-controls="skyTools" aria-label="Afficher les outils de la carte" title="Outils">🧰</button><button class="pill" id="zIn" aria-label="Zoomer">＋</button><button class="pill" id="zOut" aria-label="Dézoomer">－</button><button class="pill" id="compassBtn" aria-label="Mode boussole" title="Mode boussole">🧭</button><button class="pill" id="layersBtn" aria-label="Calques" title="Calques">◐</button><button class="pill" id="exportBtn" aria-label="Exporter la carte de ce soir" title="Carte du ciel de ce soir">⤓</button><button class="pill" id="arBtn" aria-label="Mode réalité augmentée (caméra)" title="Réalité augmentée">📷</button></div></div>' +
    '<div class="sky-ui bottom"><div id="skyInfo" class="glass" hidden style="flex:1 1 100%;padding:10px 12px"></div>' +
    '<div class="sky-time glass"><button class="pill" id="tBack" aria-label="Ralentir / reculer">⏪</button><button class="pill" id="tPlay" aria-label="Pause">❚❚</button><button class="pill" id="tFwd" aria-label="Accélérer">⏩</button><button class="when" id="tWhen" style="background:none;border:0;cursor:pointer" aria-label="Choisir la date">--</button><span class="badge" id="tSpeed">Temps réel</span><button class="pill" id="tNow" hidden>Maintenant</button></div><div class="sky-slider glass"><input type="range" id="tSlide" min="-720" max="720" step="1" value="0" aria-label="Décaler l’heure (minutes)"><span class="tiny" id="tSlideV">± 0 min</span></div></div>' +
    '<video id="skyCam" playsinline muted autoplay hidden aria-hidden="true"></video><div class="ar-msg glass" id="arMsg" hidden></div>';
  canvas = $('#skyCanvas', el); ctx = canvas.getContext('2d', { alpha: true });
  fx.loadShowers(); fx.loadSatellites(satellite);
  [A, D] = await Promise.all([astro(), skyData()]);
  bindUI(); resize(); framed = true; frameInitial();
  new ResizeObserver(() => { resize(); if (!framed) { framed = true; frameInitial(); } }).observe($('#skyWrap', el));
  // Vue initiale : vers le sud (ou le nord dans l'hémisphère Sud)
  S.az = app.state.loc.lat >= 0 ? 180 : 0;
  app.on('location', () => { bodiesAt = 0; });
  start();
}
export function onShow(params) { start(); if (params?.target) focusTarget(params.target); }
export function onHide() { running = false; stopCompass(); if (S.ar) stopAR(); }

function start() { if (running) return; running = true; lastT = performance.now(); requestAnimationFrame(frame); }
let framed = false;
/** Vue initiale : l'horizon sud (ou nord dans l'hémisphère Sud) placé vers le bas de l'écran, pour montrer surtout le ciel. */
function frameInitial() {
  if (W < 2 || H < 2) { framed = false; return; }
  const k = projScale(Math.min(W, H), S.fov); const target = H - Math.min(90, H * 0.12);
  let best = S.alt, err = Infinity;
  for (let alt = 5; alt <= 85; alt += 0.5) {
    const p = makeProjector(S.az, alt).proj(horVec(S.az, 0)); const y = H / 2 - p[1] * k;
    if (Math.abs(y - target) < err) { err = Math.abs(y - target); best = alt; }
  }
  S.alt = best;
}
function resize() {
  const r = $('#skyWrap', root).getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
  dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
const simDate = () => new Date(S.sim);
const loc = () => app.state.loc;

/* ---------- Transformations ---------- */
function equToHorMatrix(date, lat, lon) {
  const L = (gmstDeg(date) + lon) * DEG, p = lat * DEG, cL = Math.cos(L), sL = Math.sin(L), sp = Math.sin(p), cp = Math.cos(p);
  // x_h = cL ex + sL ey ; y_h = sL ex - cL ey ; E = -y_h ; N = -x_h sp + z cp ; U = x_h cp + z sp
  return [[-sL, cL, 0], [-cL * sp, -sL * sp, cp], [cL * cp, sL * cp, sp]];
}
function ensurePrecession(date) {
  const y = date.getUTCFullYear() + Math.floor(date.getUTCMonth() / 3) / 4;
  if (y === precYear) return; precYear = y; PM = precessionMatrix(date);
  starsDate = D.stars.map(s => mulMat(PM, s.v));
  D.constellations.forEach(c => { c.lvd = c.lv.map(l => l.map(v => mulMat(PM, v))); c.cvd = mulMat(PM, c.cv); });
  D.milky.forEach(f => { f.pd = f.polys.map(r => r.map(v => mulMat(PM, v))); });
  D.messier.forEach(m => { m.vd = mulMat(PM, m.v); });
  eclVecs = []; const eps = 23.4393 * DEG;
  for (let l = 0; l <= 360; l += 3) { const L = l * DEG; eclVecs.push(mulMat(PM, [Math.cos(L), Math.sin(L) * Math.cos(eps), Math.sin(L) * Math.sin(eps)])); }
}
let eclVecs = [];

function updateBodies(date) {
  if (Math.abs(+date - bodiesAt) < 20e3 && bodies.length) return;
  bodiesAt = +date; const L = loc(); const obs = new A.Observer(L.lat, L.lon, L.elev || 0);
  bodies = ['Sun', 'Moon', ...PLANETS].map(b => {
    const eq = A.Equator(A.Body[b], date, obs, true, true);
    let mag = null, phase = null; try { const il = A.Illumination(A.Body[b], date); mag = il.mag; phase = il.phase_angle; } catch {}
    return { id: b, kind: 'body', name: frName(b), ra: eq.ra * 15, dec: eq.dec, distAU: eq.dist, v: equVec(eq.ra * 15, eq.dec), mag, phase };
  });
}

/* ---------- Rendu ---------- */
const starColorCache = new Map();
function starColor(bv) { const k = Math.round(bv * 20); let c = starColorCache.get(k); if (!c) { const [r, g, b] = bvToRGB(k / 20); c = r + ',' + g + ',' + b; starColorCache.set(k, c); } return c; }

function frame(t) {
  if (!running) return;
  const dt = Math.min(0.25, (t - lastT) / 1000); lastT = t;
  if (S.live) S.sim = Date.now(); else if (S.playing) S.sim += dt * 1000 * S.speed;
  if (anim) stepAnim(t);
  if (inertia && !ptrs.size && !S.compass) stepInertia(dt);
  fxDt = dt;
  draw(t / 1000);
  requestAnimationFrame(frame);
}

function draw(tSec, target) {
  const tgt = target || { ctx, W, H, dpr, az: S.az, alt: S.alt, fov: S.fov, date: simDate(), chart: false };
  const c = tgt.ctx; const date = tgt.date; const L = loc();
  ensurePrecession(date); updateBodies(date);
  const M = equToHorMatrix(date, L.lat, L.lon);
  const toH = v => mulMat(M, v);
  const alt0 = tgt.chart ? 90 : (Math.abs(tgt.alt) < 0.6 ? (tgt.alt < 0 ? -0.6 : 0.6) : tgt.alt);
  const P = makeProjector(tgt.chart ? 0 : tgt.az, alt0);
  const k = (Math.min(tgt.W, tgt.H) / 2) / (2 * Math.tan(tgt.fov * DEG / 4));
  const cx = tgt.W / 2, cy = tgt.H / 2, flip = tgt.chart ? -1 : 1;
  const project = (h) => { const p = P.proj(h); return [cx + flip * p[0] * k, cy - flip * p[1] * k, p[2]]; };
  c.setTransform(tgt.dpr, 0, 0, tgt.dpr, tgt.ox || 0, tgt.oy || 0);
  const sun = bodies[0]; const sunH = toH(sun.v); const sunAlt = Math.asin(sunH[2]) * RAD;
  const atm = S.layers.atm && !tgt.chart;
  // Fond du ciel selon la hauteur du Soleil
  const day = atm ? clamp((sunAlt + 12) / 16, 0, 1) : 0;
  const g = c.createLinearGradient(0, 0, 0, tgt.H);
  const top = mix([4, 7, 22], [38, 96, 178], day), bottom = mix([12, 18, 48], [130, 175, 225], day);
  if (atm && sunAlt > -18 && sunAlt < 2) { const tw = 1 - Math.abs(sunAlt + 6) / 12; bottom[0] += 60 * tw; bottom[1] += 25 * tw; }
  g.addColorStop(0, 'rgb(' + top.map(Math.round) + ')'); g.addColorStop(1, 'rgb(' + bottom.map(Math.round) + ')');
  if (S.ar && !tgt.chart) { c.clearRect(0, 0, tgt.W, tgt.H); c.fillStyle = 'rgba(3,6,20,.28)'; c.fillRect(0, 0, tgt.W, tgt.H); }
  else { c.fillStyle = tgt.chart ? '#050a1e' : g; c.fillRect(0, 0, tgt.W, tgt.H); }
  if (tgt.chart) { c.save(); c.beginPath(); c.arc(cx, cy, 2 * k * Math.tan(45 * DEG), 0, 7); c.clip(); const rg = c.createRadialGradient(cx, cy, 0, cx, cy, 2 * k); rg.addColorStop(0, '#0b1440'); rg.addColorStop(1, '#070c28'); c.fillStyle = rg; c.fill(); }
  const limit = tgt.chart ? 5 : clamp(4.6 + (110 - tgt.fov) / 18, 4.6, 6.5) - (atm ? clamp((sunAlt + 18) / 3, 0, 6) : 0);
  if (atm && !S.ar && sunAlt > -18 && sunAlt < 8) {
    const sp = project(horVec(((Math.atan2(sunH[0], sunH[1]) * RAD) + 360) % 360, 0));
    const tw = clamp(1 - Math.abs(sunAlt + 4) / 14, 0, 1);
    if (sp[2] > -0.2) {
      const rg = c.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], Math.max(tgt.W, tgt.H) * 0.7);
      const warm = sunAlt > -6 ? '255,170,90' : '255,120,110';
      rg.addColorStop(0, 'rgba(' + warm + ',' + (0.42 * tw) + ')'); rg.addColorStop(0.45, 'rgba(200,110,150,' + (0.16 * tw) + ')'); rg.addColorStop(1, 'rgba(40,40,120,0)');
      c.fillStyle = rg; c.fillRect(0, 0, tgt.W, tgt.H);
    }
  }
  // Voie lactée
  if (S.layers.milky && limit > 3.5) {
    c.fillStyle = 'rgba(170,185,255,' + (0.045 * clamp((limit - 3.5) / 2, 0, 1)) + ')';
    for (const f of D.milky) { c.beginPath(); for (const ring of f.pd) { let first = true; for (const v of ring) { const p = project(toH(v)); if (p[2] < -0.97) continue; if (first) { c.moveTo(p[0], p[1]); first = false; } else c.lineTo(p[0], p[1]); } c.closePath(); } c.fill('evenodd'); }
  }
  // Grille alt/az
  if (S.layers.grid) {
    c.strokeStyle = 'rgba(124,196,255,.18)'; c.lineWidth = 1;
    for (let a = 0; a <= 80; a += 10) polyline(c, project, Array.from({ length: 121 }, (_, i) => horVec(i * 3, a)));
    for (let z = 0; z < 360; z += 15) polyline(c, project, Array.from({ length: 31 }, (_, i) => horVec(z, i * 3)));
  }
  // Écliptique
  if (S.layers.ecl) { c.strokeStyle = 'rgba(255,207,107,.32)'; c.setLineDash([6, 6]); c.lineWidth = 1.2; polyline(c, project, eclVecs.map(toH)); c.setLineDash([]); }
  // Lignes des constellations
  if (S.layers.lines) {
    c.strokeStyle = tgt.chart ? 'rgba(124,170,255,.5)' : 'rgba(110,150,255,' + (0.42 * (1 - day * 0.8)) + ')'; c.lineWidth = tgt.chart ? 1.4 : 1;
    c.beginPath();
    for (const cs of D.constellations) for (const line of cs.lvd) { let prev = null; for (const v of line) { const p = project(toH(v)); if (prev && prev[2] > -0.3 && p[2] > -0.3) { c.moveTo(prev[0], prev[1]); c.lineTo(p[0], p[1]); } prev = p; } }
    c.stroke();
  }
  hits = [];
  // Objets Messier
  if (S.layers.dso && limit > 4) {
    c.lineWidth = 1.2;
    for (const m of D.messier) {
      if (m.mag > limit + 3) continue; const h = toH(m.vd); if (atm && h[2] < 0) continue; const p = project(h); if (!onScreen(p, tgt)) continue;
      const r = clamp((m.dim ? m.dim[0] : 6) / 60 * DEG * k, 4, 26);
      c.strokeStyle = m.cat === 'galaxie' ? 'rgba(255,160,160,.75)' : m.cat === 'nebuleuse' ? 'rgba(140,255,200,.75)' : 'rgba(255,230,140,.75)';
      c.beginPath(); if (m.cat === 'galaxie') c.ellipse(p[0], p[1], r, r * 0.5, -0.5, 0, 7); else if (m.cat === 'nebuleuse') c.rect(p[0] - r * .8, p[1] - r * .8, r * 1.6, r * 1.6); else c.arc(p[0], p[1], r * .8, 0, 7);
      if (m.cat === 'amas') c.setLineDash([2, 3]); c.stroke(); c.setLineDash([]);
      if (tgt.fov < 70 || m.mag < 5) { c.fillStyle = 'rgba(220,225,255,.7)'; c.font = '11px system-ui'; c.fillText(m.id, p[0] + r + 2, p[1] + 3); }
      hits.push({ x: p[0], y: p[1], r: Math.max(r, 12), o: m, pri: 3 + m.mag / 10 });
    }
  }
  // Étoiles
  c.globalCompositeOperation = 'lighter';
  const sd = starsDate, st = D.stars; const twk = !tgt.chart && !reduced;
  const sizeK = tgt.chart ? 1.25 : 1;
  for (let i = 0; i < st.length; i++) {
    const s = st[i]; if (s.mag > limit) break;
    const h = toH(sd[i]); if (atm && h[2] < -0.02) continue;
    const p = project(h); if (!onScreen(p, tgt)) continue;
    const m = limit - s.mag; let r = (0.55 + m * 0.62) * sizeK * clamp(110 / tgt.fov, 1, 1.8) ** 0.35; let a = clamp(0.25 + m * 0.3, 0, 1);
    if (twk) { const airm = 1 - clamp(h[2] * 3, 0, 1); const tw = Math.sin(tSec * (6 + (i % 7)) + i * 1.7) * Math.sin(tSec * 2.3 + i); a *= 1 - (0.12 + 0.4 * airm) * (0.5 + 0.5 * tw); }
    const col = starColor(s.bv);
    if (r > 2.4) { const gl = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 3.2); gl.addColorStop(0, 'rgba(' + col + ',' + (a * 0.55) + ')'); gl.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = gl; c.beginPath(); c.arc(p[0], p[1], r * 3.2, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(' + col + ',' + a + ')'; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill();
    if (s.mag < 4.5 || s.name) hits.push({ x: p[0], y: p[1], r: Math.max(10, r * 2), o: s, pri: s.mag });
  }
  c.globalCompositeOperation = 'source-over';
  // Noms d'étoiles
  if (S.layers.labels) {
    c.font = (tgt.chart ? '13px' : '12px') + ' system-ui'; c.fillStyle = 'rgba(205,215,255,' + (0.85 - day * 0.5) + ')';
    const nameLim = tgt.chart ? 1.6 : tgt.fov > 100 ? 1.6 : tgt.fov > 50 ? 2.4 : 3.6;
    for (let i = 0; i < st.length; i++) { const s = st[i]; if (s.mag > nameLim) break; if (!s.name) continue; const h = toH(sd[i]); if (atm && h[2] < 0) continue; const p = project(h); if (!onScreen(p, tgt)) continue; c.fillText(s.name.replace(/ \(.*\)/, ''), p[0] + 6, p[1] - 5); }
  }
  // Noms des constellations
  if (S.layers.names) {
    c.font = '600 ' + (tgt.chart ? '13px' : '11px') + ' system-ui'; c.textAlign = 'center'; c.fillStyle = 'rgba(140,170,255,' + (0.7 - day * 0.5) + ')';
    for (const cs of D.constellations) { if (tgt.fov > 120 && cs.rank > 2 && !tgt.chart) continue; const hc = toH(cs.cvd); if (atm && hc[2] < 0.02) continue; const p = project(hc); if (p[2] < 0 || !onScreen(p, tgt)) continue; c.fillText(cs.fr.toUpperCase(), p[0], p[1]); }
    c.textAlign = 'left';
  }
  // Planètes, Lune, Soleil
  for (const b of bodies) {
    const h = toH(b.v); const p = project(h); if (!onScreen(p, tgt, 40)) continue;
    if (b.id === 'Sun') drawSun(c, p, k, tgt);
    else if (b.id === 'Moon') drawMoon(c, p, k, b, project, toH, tgt);
    else drawPlanet(c, p, b, k);
    c.font = '600 12px system-ui'; c.fillStyle = b.id === 'Sun' ? '#ffe7a8' : '#ffd98a';
    const rr = b.id === 'Moon' || b.id === 'Sun' ? Math.max(9, 0.26 * DEG * k * 2) : 6;
    c.fillText(b.name, p[0] + rr + 4, p[1] + 4);
    hits.push({ x: p[0], y: p[1], r: Math.max(16, rr), o: b, pri: -10 });
  }
  // Sélection
  if (S.selected && !tgt.chart) { const v = selVec(S.selected, toH); if (v) { const p = project(v); if (p[2] > -0.5) { c.strokeStyle = '#ffcf6b'; c.lineWidth = 2; const rr = 16 + Math.sin(tSec * 4) * 2; c.beginPath(); c.arc(p[0], p[1], rr, 0, 7); c.stroke(); for (let q = 0; q < 4; q++) { const an = q * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.moveTo(p[0] + Math.cos(an) * (rr + 3), p[1] + Math.sin(an) * (rr + 3)); c.lineTo(p[0] + Math.cos(an) * (rr + 10), p[1] + Math.sin(an) * (rr + 10)); c.stroke(); } } } }
  if (!tgt.chart) {
    fx.drawMeteors(c, tgt.W, tgt.H, fxDt, date, sunAlt, S.layers.meteors);
    fx.drawSatellites(c, project, date, { lat: L.lat, lon: L.lon, elev: L.elev }, sunAlt, S.layers.sats, hits, tSec);
    for (const b of bodies) { const hb = toH(b.v); const pb = project(hb); fx.trackRise(b.id, Math.asin(hb[2]) * RAD, pb[0], pb[1]); }
    fx.drawPulses(c, fxDt);
  }
  // Sol et horizon
  drawGround(c, project, tgt, day);
  if (tgt.chart) c.restore();
  // Points cardinaux
  const CARD = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SO', 225], ['O', 270], ['NO', 315]];
  c.textAlign = 'center';
  for (const [n, az] of CARD) {
    const p = tgt.chart ? project(horVec(az, -4)) : project(horVec(az, 0)); if (!onScreen(p, tgt)) continue;
    c.font = (n.length === 1 ? '700 16px' : '600 12px') + ' system-ui'; c.fillStyle = n === 'N' ? '#ff8f8f' : '#ffcf6b';
    c.fillText(n, p[0], tgt.chart ? p[1] + 6 : p[1] + 20);
  }
  c.textAlign = 'left';
  if (!tgt.chart) updateInfo(toH);
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function mix(a, b, t) { return a.map((x, i) => x + (b[i] - x) * t); }
function onScreen(p, tgt, m = 20) { return p[2] > -0.6 && p[0] > -m && p[0] < tgt.W + m && p[1] > -m && p[1] < tgt.H + m; }
function polyline(c, project, vecs) { c.beginPath(); let prev = null; for (const v of vecs) { const p = project(v); if (p[2] > -0.6) { if (prev) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); prev = p; } else prev = null; } c.stroke(); }
function drawGround(c, project, tgt, day) {
  const pts = []; for (let az = 0; az <= 360; az += 2) pts.push(project(horVec(az, 0)));
  c.beginPath(); c.rect(-1e5, -1e5, 2e5 + tgt.W, 2e5 + tgt.H);
  pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
  if (tgt.chart) { return; }
  c.fillStyle = 'rgba(' + mix([10, 16, 20], [40, 60, 40], day).map(Math.round) + ',' + (S.layers.atm ? 0.94 : 0.55) + ')'; c.fill('evenodd');
  c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = 'rgba(120,200,140,.55)'; c.lineWidth = 1.5; c.stroke();
}
function drawSun(c, p, k, tgt) {
  const r = Math.max(8, 0.267 * DEG * k * 2);
  const g = c.createRadialGradient(p[0], p[1], r * 0.3, p[0], p[1], r * 5); g.addColorStop(0, 'rgba(255,240,190,.9)'); g.addColorStop(1, 'rgba(255,200,90,0)');
  c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r * 5, 0, 7); c.fill();
  c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill();
}
function drawPlanet(c, p, b, k) {
  const col = BODIES[b.id].color; const r = clamp(3.2 - (b.mag ?? 5) * 0.45, 1.8, 6);
  const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 4); g.addColorStop(0, col + 'aa'); g.addColorStop(1, col + '00');
  c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r * 4, 0, 7); c.fill();
  c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill();
  if (b.id === 'Saturn') { c.strokeStyle = col; c.lineWidth = 1.2; c.beginPath(); c.ellipse(p[0], p[1], r * 2.3, r * 0.8, -0.35, 0, 7); c.stroke(); }
}
function drawMoon(c, p, k, b, project, toH, tgt) {
  const r = Math.max(10, 0.259 * DEG * k * 2 * (384400 / Math.max(356000, b.distAU * 149597870.7)));
  const sun = bodies[0];
  const chi = brightLimbPA(b.ra, b.dec, sun.ra, sun.dec);
  let lib = { elon: 0, elat: 0 }; try { lib = A.Libration(simDate()); } catch {}
  const size = clamp(Math.round(r * 2 * dpr), 24, 384);
  const key = size + '|' + Math.round(b.phase ?? 0) + '|' + Math.round(chi / 3) + '|' + Math.round(lib.elon) + Math.round(lib.elat);
  if (key !== moonKey) { moonSprite = renderMoon(size, { phaseAngle: b.phase ?? 0, chi, elon: lib.elon, elat: lib.elat, earthshine: 0.06 }); moonKey = key; }
  // Orientation : direction du nord céleste à l'écran
  const nv = equVec(b.ra, b.dec + 0.5); const pn = project(toH(mulMat(PM, nv)));
  const ang = Math.atan2(pn[0] - p[0], -(pn[1] - p[1]));
  const g = c.createRadialGradient(p[0], p[1], r, p[0], p[1], r * 3.5); g.addColorStop(0, 'rgba(230,230,210,' + (0.25 * (1 - (b.phase ?? 90) / 180)) + ')'); g.addColorStop(1, 'rgba(230,230,210,0)');
  c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r * 3.5, 0, 7); c.fill();
  c.save(); c.translate(p[0], p[1]); c.rotate(ang); c.drawImage(moonSprite, -r, -r, r * 2, r * 2); c.restore();
}
function selVec(sel, toH) {
  if (sel.kind === 'body') { const b = bodies.find(x => x.id === sel.id); return b ? toH(b.v) : null; }
  if (sel.vd) return toH(sel.vd);
  if (sel.v) return toH(mulMat(PM, sel.v));
  if (sel.ra != null) return toH(mulMat(PM, equVec(sel.ra, sel.dec)));
  return null;
}

/* ---------- Panneau d'information ---------- */
let infoFor = null, infoT = 0;
function updateInfo(toH) {
  const box = $('#skyInfo', root); const sel = S.selected;
  if (!sel) { box.hidden = true; infoFor = null; return; }
  const now = performance.now(); if (infoFor === sel && now - infoT < 500) return; infoT = now;
  const h = vecToHor(selVec(sel, toH)); const tz = app.tz();
  if (infoFor !== sel) {
    infoFor = sel; box.hidden = false;
    box.innerHTML = '<div class="row" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:1.05rem" id="siName"></div><div class="small muted" id="siSub"></div><div class="small num" id="siPos"></div><div class="small num muted" id="siRs"></div></div><div style="display:flex;flex-direction:column;gap:6px"><button class="btn small primary" id="siMore">Fiche</button><button class="btn small" id="siClose">Fermer</button></div></div>';
    $('#siName', box).textContent = objName(sel); $('#siSub', box).textContent = objSub(sel);
    $('#siMore', box).onclick = () => openDetails(sel); $('#siClose', box).onclick = () => { S.selected = null; };
    $('#siRs', box).textContent = riseSetText(sel, tz);
  }
  $('#siPos', box).textContent = 'Hauteur ' + fmtDeg(h.alt, 1) + ' · azimut ' + fmtDeg(h.az, 0) + ' (' + cardinal(h.az) + ')' + (h.alt < 0 ? ' · sous l’horizon' : '');
}
function objName(o) { return o.kind === 'body' ? o.name : o.kind === 'messier' ? o.name : (o.name || (o.desig ? o.desig + ' ' + (o.con || '') : 'Étoile')); }
function objSub(o) {
  if (o.kind === 'body') return (o.id === 'Moon' ? 'Satellite naturel' : o.id === 'Sun' ? 'Étoile' : 'Planète') + (o.mag != null ? ' · magnitude ' + fmtMag(o.mag) : '');
  if (o.kind === 'messier') return o.type + ' · ' + o.conFr + ' · magnitude ' + fmtMag(o.mag);
  return 'Étoile · ' + (D.consFr[o.con] || o.con || '') + ' · magnitude ' + fmtMag(o.mag);
}
function observer() { const L = loc(); return new A.Observer(L.lat, L.lon, L.elev || 0); }
function riseSet(o, date) {
  const obs = observer(); let body;
  if (o.kind === 'body') body = A.Body[o.id]; else { A.DefineStar(A.Body.Star1, o.ra / 15, o.dec, 1000); body = A.Body.Star1; }
  const start = new Date(+date - 12 * 3600e3);
  const rise = A.SearchRiseSet(body, obs, +1, start, 1.5), set = A.SearchRiseSet(body, obs, -1, start, 1.5);
  const tr = A.SearchHourAngle(body, obs, 0, start, +1);
  return { rise: rise?.date, set: set?.date, transit: tr?.time.date, transitAlt: tr?.hor.altitude };
}
function riseSetText(o, tz) {
  try { const r = riseSet(o, simDate()); if (!r.rise && !r.set) return (r.transitAlt > 0 ? 'Circumpolaire : toujours au-dessus de l’horizon' : 'Ne se lève pas depuis votre lieu');
    return 'Lever ' + fmtTime(r.rise, tz) + ' · passage au méridien ' + fmtTime(r.transit, tz) + ' (' + fmtDeg(r.transitAlt) + ') · coucher ' + fmtTime(r.set, tz); } catch { return ''; }
}
export function openDetails(o) {
  const tz = app.tz(); const date = simDate();
  let html = '<p class="muted">' + esc(objSub(o)) + '</p>';
  if (o.kind === 'body') {
    const b = BODIES[o.id]; const km = o.distAU * 149597870.7;
    html += '<dl class="kv"><dt>Distance</dt><dd>' + fmtDistanceKm(km) + '</dd><dt>Ascension droite</dt><dd>' + fmtRA(o.ra / 15) + '</dd><dt>Déclinaison</dt><dd>' + fmtDec(o.dec) + '</dd><dt>Constellation</dt><dd>' + esc(D.consFr[A.Constellation(o.ra / 15, o.dec).symbol] || '') + '</dd><dt>Lever / coucher</dt><dd>' + esc(riseSetText(o, tz)) + '</dd></dl>';
    if (b.facts) html += '<p>' + esc(b.facts) + '</p>';
    if (o.id === 'Sun') html += '<p class="warn"><strong>Danger :</strong> ne regardez jamais le Soleil sans filtre solaire certifié ISO 12312-2, ni à l’œil nu ni avec un instrument.</p>';
    const pv = PLANET_VIEW[o.id]; if (pv) html += seeHtml(pv);
  } else if (o.kind === 'messier') {
    html += '<p>' + esc(o.desc) + '</p><dl class="kv"><dt>Désignation</dt><dd>' + esc(o.id + (o.ngc ? ' · ' + o.ngc : '')) + '</dd><dt>Taille apparente</dt><dd>' + (o.dim ? o.dim.map(x => fmtNum(x, 0)).join(' × ') + ' minutes d’arc' : '—') + '</dd><dt>Difficulté</dt><dd>' + difficulty(o).label + ' · ' + equipmentLabel(o) + '</dd><dt>Position</dt><dd>' + fmtRA(o.ra / 15) + ' · ' + fmtDec(o.dec) + '</dd><dt>Visibilité</dt><dd>' + esc(riseSetText(o, tz)) + '</dd></dl>';
    html += hopHtml(o) + seeHtml(whatYouSee(o));
  } else {
    html += '<dl class="kv"><dt>Désignation</dt><dd>' + esc((o.desig || '') + ' ' + (o.con || '') + (o.hip ? ' · HIP ' + o.hip : '')) + '</dd><dt>Indice de couleur B-V</dt><dd>' + fmtNum(o.bv, 2) + ' (' + starColorName(o.bv) + ')</dd><dt>Position</dt><dd>' + fmtRA(o.ra / 15) + ' · ' + fmtDec(o.dec) + '</dd><dt>Visibilité</dt><dd>' + esc(riseSetText(o, tz)) + '</dd></dl>';
    if (o.mag > 2.6) html += hopHtml({ ...o, kind: 'star' });
  }
  html += '<div class="row" style="margin-top:12px"><button class="btn" id="dCenter">Centrer</button><a class="btn" href="#journal" id="dLog">Noter dans le journal</a></div>';
  const body = openSheet(objName(o), html);
  body.querySelector('#dCenter').onclick = () => { focusTarget(o); document.querySelector('#sheetClose').click(); };
  body.querySelector('#dLog').onclick = (e) => { e.preventDefault(); app.go('journal', { object: objName(o) }); document.querySelector('#sheetClose').click(); };
}
function starColorName(bv) { return bv < 0 ? 'bleue' : bv < 0.3 ? 'blanc-bleu' : bv < 0.6 ? 'blanche' : bv < 0.85 ? 'jaune' : bv < 1.4 ? 'orangée' : 'rouge-orangé'; }
function seeHtml(v) { return '<h3>Ce que vous verrez vraiment</h3><dl class="kv"><dt>👁 Œil nu</dt><dd>' + esc(v.oeil) + '</dd><dt>🔭 Jumelles</dt><dd>' + esc(v.jumelles) + '</dd><dt>🔭 Télescope</dt><dd>' + esc(v.telescope) + '</dd></dl>'; }
function hopHtml(o) {
  const steps = HOPS[o.id] || computeStarHop(o, D.named.filter(s => s.mag <= 2.6))?.steps;
  return steps ? '<h3>Comment le trouver</h3><ol class="steps">' + steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>' : '';
}

/* ---------- Interaction ---------- */
const ptrs = new Map(); let gesture = null; let anim = null;
function bindUI() {
  const wrap = $('#skyWrap', root);
  wrap.addEventListener('pointerdown', e => {
    if (e.target !== canvas) return; canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    anim = null;
    if (ptrs.size === 1) gesture = { type: 'pan', x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, az: S.az, alt: S.alt };
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), fov: S.fov }; }
  });
  wrap.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    if (gesture.type === 'pan' && ptrs.size === 1 && !S.compass) {
      const k = (Math.min(W, H) / 2) / (2 * Math.tan(S.fov * DEG / 4)); const dpp = RAD / k;
      const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y; gesture.moved = Math.max(gesture.moved, Math.hypot(dx, dy));
      const paz = S.az, palt = S.alt;
      S.az = norm360(gesture.az - dx * dpp / Math.max(0.25, Math.cos(S.alt * DEG))); S.alt = clamp(gesture.alt + dy * dpp, -30, 90);
      const now = performance.now(); const dtp = Math.max(8, now - (gesture.vt || now - 16)) / 1000;
      gesture.vaz = (((S.az - paz + 540) % 360) - 180) / dtp; gesture.valt = (S.alt - palt) / dtp; gesture.vt = now;
      inertia = null;
    } else if (gesture.type === 'pinch' && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); S.fov = clamp(gesture.fov * gesture.d / Math.max(10, d), 2, 180); }
  });
  const up = e => {
    if (gesture?.type === 'pan' && ptrs.size === 1 && gesture.moved < 8 && performance.now() - gesture.t < 500) pick(e.clientX, e.clientY);
    if (gesture?.type === 'pan' && ptrs.size === 1 && gesture.moved >= 8 && gesture.vt && performance.now() - gesture.vt < 80 && !reduced) { inertia = { vaz: gesture.vaz || 0, valt: gesture.valt || 0 }; }
    ptrs.delete(e.pointerId); if (ptrs.size === 0) gesture = null; else if (ptrs.size === 1) { const [p] = [...ptrs.values()]; gesture = { type: 'pan', x: p.x, y: p.y, t: 0, moved: 99, az: S.az, alt: S.alt }; }
  };
  wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
  wrap.addEventListener('wheel', e => { e.preventDefault(); S.fov = clamp(S.fov * Math.exp(e.deltaY * 0.0012), 2, 180); }, { passive: false });
  $('#zIn', root).onclick = () => zoomTo(S.fov / 1.6); $('#zOut', root).onclick = () => zoomTo(S.fov * 1.6);
  $('#tPlay', root).onclick = () => { if (S.live) { S.live = false; S.playing = false; } else S.playing = !S.playing; timeUI(); };
  $('#tFwd', root).onclick = () => stepSpeed(+1); $('#tBack', root).onclick = () => stepSpeed(-1);
  $('#tNow', root).onclick = () => { S.live = true; S.speed = 1; S.playing = true; timeUI(); };
  $('#tWhen', root).onclick = dateSheet;
  $('#arBtn', root).onclick = toggleAR;
  $('#toolsToggle', root).onclick = () => { const t = $('#skyTools', root); const open = t.classList.toggle('open'); $('#toolsToggle', root).setAttribute('aria-expanded', String(open)); $('#toolsToggle', root).textContent = open ? '✕' : '🧰'; };
  const slide = $('#tSlide', root); let slideBase = 0;
  slide.onpointerdown = () => { slideBase = S.live ? Date.now() : S.sim; };
  slide.oninput = () => { const m = +slide.value; if (!slideBase) slideBase = S.live ? Date.now() : S.sim; S.live = false; S.playing = false; S.sim = slideBase + m * 60000; $('#tSlideV', root).textContent = (m > 0 ? '+ ' : m < 0 ? '− ' : '± ') + Math.abs(m) + ' min'; timeUI(); };
  slide.onchange = () => { slide.value = 0; slideBase = 0; $('#tSlideV', root).textContent = '± 0 min'; };
  $('#layersBtn', root).onclick = layersSheet; $('#compassBtn', root).onclick = toggleCompass; $('#exportBtn', root).onclick = exportChart;
  const inp = $('#skySearch', root), res = $('#skyResults', root);
  inp.oninput = () => { const q = normalize(inp.value); if (q.length < 1) { res.hidden = true; return; } const list = searchAll(q).slice(0, 8); res.hidden = !list.length; res.innerHTML = list.map((o, i) => '<button data-i="' + i + '">' + esc(objName(o)) + ' <span class="tiny muted">' + esc(objSub(o)) + '</span></button>').join(''); res.querySelectorAll('button').forEach(b => b.onclick = () => { focusTarget(list[+b.dataset.i]); res.hidden = true; inp.value = ''; inp.blur(); }); };
  inp.onkeydown = e => { if (e.key === 'Enter') res.querySelector('button')?.click(); };
  setInterval(timeUI, 1000); timeUI();
}
function searchAll(q) {
  const out = [];
  for (const b of bodies) if (normalize(b.name).includes(q)) out.push(b);
  for (const m of D.messier) if (normalize(m.name + ' ' + m.ngc).includes(q) || normalize(m.id) === q) out.push(m);
  for (const s of D.named) if (s.name && normalize(s.name).includes(q)) out.push(s);
  for (const c of D.constellations) if (normalize(c.fr + ' ' + c.la).includes(q)) out.push({ kind: 'cons', name: c.fr, ra: c.c[0], dec: c.c[1], v: c.cv, con: c.id, mag: 0, desig: '' });
  return out;
}
function zoomTo(f) { anim = { fov0: S.fov, fov1: clamp(f, 2, 180), az0: S.az, az1: S.az, alt0: S.alt, alt1: S.alt, t0: performance.now(), d: 350 }; }
function stepAnim(t) {
  const u = clamp((t - anim.t0) / anim.d, 0, 1), e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  let daz = ((anim.az1 - anim.az0 + 540) % 360) - 180;
  S.az = norm360(anim.az0 + daz * e); S.alt = anim.alt0 + (anim.alt1 - anim.alt0) * e; S.fov = anim.fov0 * Math.pow(anim.fov1 / anim.fov0, e);
  if (u >= 1) anim = null;
}
function focusTarget(o) {
  if (!D) return;
  let obj = o;
  if (o.kind === 'body' || o.body) { obj = bodies.find(b => b.id === (o.id || o.body)) || o; }
  else if (o.kind === 'messier') obj = D.messier.find(m => m.id === o.id) || o;
  else if (o.kind === 'star' && o.hip) obj = D.stars.find(s => s.hip === o.hip) || o;
  if (obj.kind === 'cons') obj = { ...obj, kind: 'cons' };
  const L = loc(); const M = equToHorMatrix(simDate(), L.lat, L.lon);
  const v = obj.kind === 'body' ? obj.v : obj.v || equVec(obj.ra, obj.dec);
  const h = vecToHor(mulMat(M, obj.kind === 'body' ? v : mulMat(PM, v)));
  if (obj.kind !== 'cons') S.selected = obj; infoFor = null;
  if (S.compass) stopCompass();
  anim = { fov0: S.fov, fov1: obj.kind === 'cons' ? 70 : Math.min(S.fov, obj.kind === 'messier' ? 40 : 60), az0: S.az, az1: h.az, alt0: S.alt, alt1: clamp(h.alt, -30, 90), t0: performance.now(), d: 900 };
  if (h.alt < 0) toast(objName(obj) + ' est sous l’horizon : avancez le temps pour le voir se lever.');
}
function pick(x, y) {
  const r = canvas.getBoundingClientRect(); const px = x - r.left, py = y - r.top;
  let best = null;
  for (const h of hits) { const d = Math.hypot(h.x - px, h.y - py); if (d <= h.r + 8) { const s = d + h.pri * 2; if (!best || s < best.s) best = { s, o: h.o }; } }
  S.selected = best ? best.o : null; infoFor = null;
  if (S.selected) { ambient.tapTone(S.selected.id === 'Moon' ? 'moon' : S.selected.kind === 'body' ? 'planet' : 'star'); try { navigator.vibrate?.(12); } catch {} }
}
function stepSpeed(dir) {
  if (S.live) { S.live = false; S.playing = true; S.speed = 1; }
  let i = SPEEDS.indexOf(S.speed); if (i < 0) i = 3; i = clamp(i + dir, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; S.playing = true; timeUI();
}
function timeUI() {
  if (!root) return; const tz = app.tz(); const d = simDate();
  $('#tWhen', root).textContent = fmtDate(d, tz, { day: 'numeric', month: 'short' }) + ' ' + fmtTime(d, tz);
  $('#tSpeed', root).textContent = S.live ? 'En direct' : (S.playing ? SPEED_LBL[S.speed] : 'Pause');
  $('#tSpeed', root).className = 'badge' + (S.live ? ' good' : ' gold');
  $('#tPlay', root).textContent = S.live || S.playing ? '❚❚' : '▶';
  $('#tNow', root).hidden = S.live;
}
function dateSheet() {
  const tz = app.tz(); const p = localParts(simDate(), tz);
  const b = openSheet('Date et heure', '<p class="muted small">Heure locale du lieu (' + esc(tz) + ').</p><div class="row"><div style="flex:1"><label for="dIn">Date</label><input type="date" id="dIn" value="' + p.date + '"></div><div style="flex:1"><label for="hIn">Heure</label><input type="time" id="hIn" value="' + p.time + '"></div></div><div class="row" style="margin-top:12px"><button class="btn primary" id="dOk">Aller à cette date</button><button class="btn" id="dTonight">Ce soir 22 h</button><button class="btn" id="dNow">Maintenant</button></div>');
  b.querySelector('#dOk').onclick = () => { S.sim = +zonedToDate(b.querySelector('#dIn').value, b.querySelector('#hIn').value, tz); S.live = false; S.playing = false; timeUI(); document.querySelector('#sheetClose').click(); };
  b.querySelector('#dTonight').onclick = () => { S.sim = +zonedToDate(localParts(new Date(), tz).date, '22:00', tz); S.live = false; S.playing = false; timeUI(); document.querySelector('#sheetClose').click(); };
  b.querySelector('#dNow').onclick = () => { S.live = true; S.speed = 1; S.playing = true; timeUI(); document.querySelector('#sheetClose').click(); };
}
function layersSheet() {
  const L = [['lines', 'Lignes des constellations'], ['names', 'Noms des constellations'], ['labels', 'Noms des étoiles'], ['milky', 'Voie lactée'], ['dso', 'Objets du ciel profond (Messier)'], ['ecl', 'Écliptique'], ['grid', 'Grille hauteur/azimut'], ['atm', 'Atmosphère et sol (jour/nuit)'], ['meteors', 'Étoiles filantes (animées)'], ['sats', 'ISS et satellites en direct']];
  const b = openSheet('Affichage', '<div class="list">' + L.map(([k, t]) => '<label class="item" style="margin:0"><input type="checkbox" data-k="' + k + '"' + (S.layers[k] ? ' checked' : '') + ' style="width:22px;min-height:22px"> <span class="main">' + t + '</span></label>').join('') + '</div><p class="small muted" style="margin-top:12px">Glissez pour vous déplacer, pincez ou utilisez la molette pour zoomer, touchez un astre pour sa fiche.</p>');
  b.querySelectorAll('input').forEach(i => i.onchange = () => { S.layers[i.dataset.k] = i.checked; localStorage.setItem('astro.sky.layers', JSON.stringify(S.layers)); });
}

/* ---------- Boussole ---------- */
let orientHandler = null, smooth = null;
async function toggleCompass() {
  if (S.compass) { stopCompass(); return; }
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') { toast('Accès aux capteurs refusé.'); return; }
    }
  } catch { toast('Capteurs d’orientation indisponibles.'); return; }
  if (typeof DeviceOrientationEvent === 'undefined') { toast('Votre appareil ne fournit pas de capteur d’orientation : utilisez le glisser-déposer.'); return; }
  let got = false; smooth = null;
  orientHandler = e => {
    let alpha = e.alpha; const abs = e.absolute || e.type === 'deviceorientationabsolute';
    if (e.webkitCompassHeading != null) alpha = 360 - e.webkitCompassHeading;
    if (alpha == null || e.beta == null) return; got = true;
    const d = deviceToHorizontal(alpha, e.beta, e.gamma || 0);
    const v = horVec(d.az, d.alt);
    smooth = smooth ? smooth.map((x, i) => x * 0.8 + v[i] * 0.2) : v;
    const h = vecToHor(smooth); S.az = h.az; S.alt = h.alt;
    if (!abs && e.webkitCompassHeading == null && !warned) { warned = true; toast('Boussole relative : le nord peut être décalé.'); }
  };
  let warned = false;
  const evt = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  window.addEventListener(evt, orientHandler); orientHandler.evt = evt;
  S.compass = true; S.fov = Math.max(S.fov, 70); $('#compassBtn', root).classList.add('on');
  toast('Mode boussole : pointez le dos du téléphone vers le ciel.');
  setTimeout(() => { if (S.compass && !got) { stopCompass(); toast('Aucune donnée d’orientation reçue (ordinateur ?). Mode boussole indisponible.'); } }, 2500);
}
function stopCompass() { if (orientHandler) window.removeEventListener(orientHandler.evt, orientHandler); orientHandler = null; S.compass = false; if (root) $('#compassBtn', root)?.classList.remove('on'); }

/* ---------- Export « carte du ciel de ce soir » ---------- */
async function exportChart() {
  const tz = app.tz(); const L = loc();
  // Heure : maintenant s'il fait nuit, sinon 22 h ce soir (ou fin du crépuscule nautique si plus tard)
  let when = new Date(); const obs = observer();
  const sunAltNow = A.Horizon(when, obs, A.Equator(A.Body.Sun, when, obs, true, true).ra, A.Equator(A.Body.Sun, when, obs, true, true).dec).altitude;
  if (sunAltNow > -12) { const dusk = A.SearchAltitude(A.Body.Sun, obs, -1, when, 1, -12); const t22 = zonedToDate(localParts(new Date(), tz).date, '22:00', tz); when = dusk && +dusk.date > +t22 ? dusk.date : (+t22 > Date.now() ? t22 : (dusk?.date || when)); }
  const Wc = 1080, Hc = 1350; const cv = document.createElement('canvas'); cv.width = Wc; cv.height = Hc; const c = cv.getContext('2d');
  c.fillStyle = '#050816'; c.fillRect(0, 0, Wc, Hc);
  const saveSel = S.selected; S.selected = null; bodiesAt = 0;
  const chartSize = 1000;
  draw(0, { ctx: c, W: chartSize, H: chartSize, dpr: 1, ox: 40, oy: 190, az: 0, alt: 90, fov: 180, date: when, chart: true }); S.selected = saveSel; bodiesAt = 0;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.strokeStyle = 'rgba(255,207,107,.6)'; c.lineWidth = 2; c.beginPath(); c.arc(540, 690, 500, 0, 7); c.stroke();
  c.fillStyle = '#ffcf6b'; c.font = '700 54px system-ui'; c.textAlign = 'center'; c.fillText('Le ciel de ce soir', 540, 80);
  c.fillStyle = '#dfe6ff'; c.font = '30px system-ui'; c.fillText((L.name || '') + ' · ' + fmtDate(when, tz) + ' à ' + fmtTime(when, tz), 540, 130);
  c.fillStyle = '#a3acd6'; c.font = '22px system-ui'; c.fillText('Tenez la carte au-dessus de vous, le nord vers le nord : le centre est le zénith.', 540, 168);
  const vis = bodies.filter(b => b.id !== 'Sun');
  c.font = '24px system-ui'; c.fillStyle = '#dfe6ff';
  const M = equToHorMatrix(when, L.lat, L.lon); const up = vis.filter(b => mulMat(M, b.v)[2] > 0).map(b => b.name);
  c.fillText(up.length ? 'Au-dessus de l’horizon : ' + up.join(', ') : 'Aucune planète au-dessus de l’horizon à cette heure', 540, 1240);
  c.fillStyle = '#7680b0'; c.font = '20px system-ui'; c.fillText('Astronomie en direct · provoxys.github.io/astronomie-en-direct · étoiles jusqu’à la magnitude 5', 540, 1300);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const how = await shareOrDownload('carte-du-ciel-' + localParts(when, tz).date + '.png', blob, 'Le ciel de ce soir');
  if (how !== 'annulé') toast('Carte du ciel ' + how + 'e');
}

function stepInertia(dt) {
  S.az = norm360(S.az + inertia.vaz * dt); S.alt = clamp(S.alt + inertia.valt * dt, -30, 90);
  const k = Math.exp(-dt * 3.2); inertia.vaz *= k; inertia.valt *= k;
  if (Math.hypot(inertia.vaz, inertia.valt) < 0.3) inertia = null;
}

/* ---------- Réalité augmentée ---------- */
async function toggleAR() {
  if (S.ar) { stopAR(); return; }
  const msg = $('#arMsg', root);
  if (!navigator.mediaDevices?.getUserMedia) { toast('Caméra indisponible sur cet appareil ou ce navigateur (HTTPS requis).'); return; }
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') { toast('Accès aux capteurs d’orientation refusé : la réalité augmentée a besoin de la boussole.'); return; }
    }
    arStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (e) {
    toast(e && e.name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorisez la caméra pour utiliser la réalité augmentée.' : 'Impossible d’ouvrir la caméra (' + (e?.name || 'erreur') + ').');
    return;
  }
  const v = $('#skyCam', root); v.srcObject = arStream; v.hidden = false; try { await v.play(); } catch {}
  S.ar = true; $('#skyWrap', root).classList.add('ar'); $('#arBtn', root).classList.add('on');
  msg.hidden = false; msg.textContent = 'Réalité augmentée : pointez le téléphone vers le ciel. La carte se superpose à la caméra.';
  setTimeout(() => { if (msg) msg.hidden = true; }, 5000);
  if (!S.compass) await toggleCompass();
}
function stopAR() {
  if (arStream) { arStream.getTracks().forEach(t => t.stop()); arStream = null; }
  const v = $('#skyCam', root); if (v) { v.srcObject = null; v.hidden = true; }
  S.ar = false; $('#skyWrap', root)?.classList.remove('ar'); $('#arBtn', root)?.classList.remove('on');
  const msg = $('#arMsg', root); if (msg) msg.hidden = true;
  stopCompass();
}

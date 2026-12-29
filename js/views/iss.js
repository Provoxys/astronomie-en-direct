// ISS et satellites : position en direct, trace au sol, passages visibles, rappels.
import { astro, satellite } from '../lib.js';
import { loadJSON } from '../data.js';
import { parseTLE, tleAgeDays, satState, predictPasses, groundTrack } from '../core/iss.js';
import { gmstDeg, DEG, RAD } from '../core/coords.js';
import { fmtTime, fmtDate, fmtNum, fmtMag, fmtDeg, cardinal, fmtInt } from '../core/format.js';
import { makeICS } from '../core/ics.js';
import { $, esc, fitCanvas, openSheet, toast, download, seg, errorCard } from '../ui.js';
import * as notify from '../notify.js';

const SATS = { 25544: { nom: 'ISS', long: 'Station spatiale internationale' }, 48274: { nom: 'Tiangong', long: 'Station spatiale chinoise' }, 20580: { nom: 'Hubble', long: 'Télescope spatial Hubble' } };
let A, S, app, root, land, rec = null, tleInfo = null, cur = 25544, raf = 0, base = null, baseAt = 0, passes = [], running = false;
export async function mount(el, ctx) {
  app = ctx; root = el; [A, S, land] = await Promise.all([astro(), satellite(), loadJSON('land')]);
  el.innerHTML = '<div class="wrap"><div class="row" style="margin-bottom:10px"><h1 style="margin:0">ISS et satellites</h1><span class="spacer"></span><div id="satSeg"></div></div>' +
    '<section class="card" style="padding:10px"><canvas class="map-canvas" id="issMap" role="img" aria-label="Carte du monde avec la position du satellite"></canvas><div class="stats" id="issStats" style="margin-top:10px"></div><p class="tiny dim" id="tleNote" style="margin:8px 2px 0"></p></section>' +
    '<section class="card"><div class="row"><h2 style="margin:0">Prochains passages</h2><span class="spacer"></span><button class="btn small" id="icsAll">📅 Tout exporter</button></div><p class="small muted" id="passNote">Calcul en cours…</p><div class="list" id="passes"></div></section>' +
    '<section class="card"><h2>Comment voir l’ISS ?</h2><p class="small">L’ISS ne brille pas par elle-même : elle reflète la lumière du Soleil. On la voit donc à l’aube ou au crépuscule, quand vous êtes dans la nuit mais qu’elle, à 400 km d’altitude, est encore éclairée. Elle apparaît comme un point très lumineux qui traverse le ciel en quelques minutes, sans clignoter (un avion clignote). Elle peut disparaître brusquement en entrant dans l’ombre de la Terre.</p></section></div>';
  $('#satSeg', el).append(seg([25544, 48274, 20580].map(k => [k, SATS[k].nom]), cur, v => { cur = +v; loadSat(); }));
  $('#icsAll', el).onclick = () => { const v = passes.filter(p => p.visible); if (!v.length) { toast('Aucun passage visible à exporter.'); return; } download(SATS[cur].nom.toLowerCase() + '-passages.ics', makeICS(v.map(icsEvent)), 'text/calendar'); toast(v.length + ' passages exportés'); };
  app.on('location', () => { computePasses(); });
  new ResizeObserver(() => { baseAt = 0; }).observe($('#issMap', el));
  await loadSat(); start();
}
export function onShow() { start(); }
export function onHide() { running = false; cancelAnimationFrame(raf); }
function start() { if (running) return; running = true; const loop = () => { if (!running) return; drawMap(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); }

async function fetchTLE(id) {
  const key = 'astro.tle.' + id;
  let cached = null; try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
  if (cached && Date.now() - cached.at < 6 * 3600e3) return cached;
  try {
    const r = await fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR=' + id + '&FORMAT=TLE'); if (!r.ok) throw new Error('CelesTrak ' + r.status);
    const txt = await r.text(); const t = parseTLE(txt); const out = { ...t, at: Date.now() };
    localStorage.setItem(key, JSON.stringify(out)); return out;
  } catch (e) { if (cached) return { ...cached, stale: true }; throw e; }
}
async function loadSat() {
  rec = null; passes = []; $('#passes', root).innerHTML = '<div class="skeleton"></div>';
  try {
    tleInfo = await fetchTLE(cur); rec = S.twoline2satrec(tleInfo.l1, tleInfo.l2);
    const age = tleAgeDays(tleInfo.l1);
    $('#tleNote', root).textContent = 'Éléments orbitaux CelesTrak (' + tleInfo.name + '), époque il y a ' + fmtNum(age, 1) + ' jour' + (age >= 2 ? 's' : '') + (tleInfo.stale ? ' — hors ligne, données en cache' : '') + '. Propagation SGP4 avec satellite.js.' + (age > 10 ? ' Attention : éléments anciens, précision réduite.' : '');
    computePasses();
  } catch (e) { $('#passes', root).innerHTML = errorCard('Impossible de récupérer l’orbite du satellite : ' + e.message); $('#passNote', root).textContent = ''; }
}
const AU = 149597870.7;
function env() {
  const L = app.state.loc; const obs = new A.Observer(L.lat, L.lon, L.elev || 0);
  return { sunEci: d => { const v = A.GeoVector(A.Body.Sun, d, true); return [v.x * AU, v.y * AU, v.z * AU]; }, sunAlt: d => { const e = A.Equator(A.Body.Sun, d, obs, true, true); return A.Horizon(d, obs, e.ra, e.dec).altitude; } };
}
function computePasses() {
  if (!rec) return; const L = app.state.loc; const tz = app.tz();
  setTimeout(() => {
    passes = predictPasses(S, rec, L, new Date(), 24 * 5, env(), { minMaxEl: 10 });
    const vis = passes.filter(p => p.visible);
    $('#passNote', root).textContent = passes.length + ' passages à plus de 10° de hauteur dans les 5 prochains jours, dont ' + vis.length + ' visible' + (vis.length > 1 ? 's' : '') + ' (satellite éclairé et ciel sombre chez vous). Heures pour ' + (L.name || 'votre lieu') + '.';
    $('#passes', root).innerHTML = passes.map((p, i) => '<button class="item' + (p.visible ? '' : '') + '" data-i="' + i + '" style="' + (p.visible ? 'border-color:rgba(255,207,107,.45)' : 'opacity:.72') + '"><span class="ic">' + (p.visible ? '✨' : '🌑') + '</span><span class="main"><span class="t">' + esc(fmtDate(p.start, tz, { weekday: 'short', day: 'numeric', month: 'short' })) + ' · ' + fmtTime(p.visible ? p.visStart : p.start, tz) + '</span><span class="s">' + (p.visible ? 'Visible · de ' + cardinal(p.visStartAz) + ' vers ' + cardinal(p.visEndAz) + ' · mag. ' + fmtMag(p.mag) : 'Non visible (' + (p.track.some(t => t[2]) ? 'courte' : 'dans l’ombre ou en plein jour') + ')') + '</span></span><span class="r">max ' + fmtDeg(p.maxEl) + '<br>' + fmtTime(p.max, tz) + '</span></button>').join('') || '<div class="empty">Aucun passage au-dessus de 10° dans les 5 prochains jours.</div>';
    $('#passes', root).querySelectorAll('button').forEach(b => b.onclick = () => passSheet(passes[+b.dataset.i]));
  }, 30);
}
function icsEvent(p) { const n = SATS[cur].nom; return { uid: n + '-' + (+p.start) + '@astronomie-en-direct', start: p.visStart || p.start, end: p.visEnd || p.end, title: 'Passage visible ' + (n === 'ISS' ? 'de l’ISS' : 'de ' + n), description: 'Hauteur max ' + Math.round(p.maxEl) + '° à ' + fmtTime(p.max, app.tz()) + '. Apparition au ' + cardinal(p.visStartAz ?? p.startAz, true) + ', disparition au ' + cardinal(p.visEndAz ?? p.endAz, true) + '. Magnitude estimée ' + (p.mag != null ? p.mag.toFixed(1) : '?') + '.', location: app.state.loc.name, alarmMinutes: 10 }; }
function passSheet(p) {
  const tz = app.tz(); const n = SATS[cur].nom;
  const body = openSheet('Passage ' + (n === 'ISS' ? 'de l’ISS' : 'de ' + n), '<p class="muted">' + esc(fmtDate(p.start, tz)) + '</p><canvas id="passPlot" style="width:260px;height:260px;display:block;margin:0 auto" role="img" aria-label="Trajectoire du passage dans le ciel"></canvas>' +
    '<table class="t num"><thead><tr><th></th><th>Heure</th><th>Hauteur</th><th>Direction</th></tr></thead><tbody><tr><td>Lever</td><td>' + fmtTime(p.start, tz, true) + '</td><td>0°</td><td>' + cardinal(p.startAz) + '</td></tr><tr><td>Maximum</td><td>' + fmtTime(p.max, tz, true) + '</td><td>' + fmtDeg(p.maxEl) + '</td><td>' + cardinal(p.maxAz) + '</td></tr><tr><td>Coucher</td><td>' + fmtTime(p.end, tz, true) + '</td><td>0°</td><td>' + cardinal(p.endAz) + '</td></tr></tbody></table>' +
    (p.visible ? '<p class="tip small" style="margin-top:10px">Visible de ' + fmtTime(p.visStart, tz, true) + ' à ' + fmtTime(p.visEnd, tz, true) + ', magnitude estimée ' + fmtMag(p.mag) + ' (plus le nombre est petit, plus c’est brillant ; Sirius est à −1,5).</p>' : '<p class="small muted" style="margin-top:10px">Ce passage n’est pas observable : le satellite est dans l’ombre de la Terre ou votre ciel n’est pas assez sombre.</p>') +
    '<div class="row" style="margin-top:10px">' + (p.visible ? '<button class="btn primary" id="pRem">🔔 Rappel 10 min avant</button>' : '') + '<button class="btn" id="pIcs">📅 Agenda</button></div>');
  const c = body.querySelector('#passPlot'); const g = fitCanvas(c, 260, 260); const R = 115, cx = 130, cy = 130;
  g.strokeStyle = 'rgba(150,170,255,.3)'; for (const a of [0, 30, 60]) { g.beginPath(); g.arc(cx, cy, R * (90 - a) / 90, 0, 7); g.stroke(); }
  g.fillStyle = '#ffcf6b'; g.font = '700 13px system-ui'; g.textAlign = 'center'; [['N', 0], ['E', 90], ['S', 180], ['O', 270]].forEach(([t, az]) => { const r = R + 10; g.fillText(t, cx - Math.sin(az * DEG) * r * (t === 'E' || t === 'O' ? 1 : 0) + (t === 'E' ? -0 : 0), cy - Math.cos(az * DEG) * r + 5); });
  g.lineWidth = 3; let prev = null;
  for (const [az, el, lit] of p.track) { const r = R * (90 - el) / 90; const x = cx - Math.sin(az * DEG) * r, y = cy - Math.cos(az * DEG) * r; if (prev) { g.strokeStyle = lit ? '#ffcf6b' : 'rgba(150,170,255,.5)'; g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(x, y); g.stroke(); } prev = [x, y]; }
  const pr = body.querySelector('#pRem'); if (pr) pr.onclick = async () => { const at = new Date(+p.visStart - 10 * 60e3); if (+at < Date.now()) { toast('Le passage est imminent !'); return; } if (await notify.add({ id: 'sat-' + cur + '-' + (+p.start), at, title: n + ' visible dans 10 min', body: 'Apparition au ' + cardinal(p.visStartAz, true) + ' à ' + fmtTime(p.visStart, tz) + ', jusqu’à ' + Math.round(p.maxEl) + '° de hauteur.' })) toast('Rappel programmé'); };
  body.querySelector('#pIcs').onclick = () => { download(n.toLowerCase() + '-passage.ics', makeICS([icsEvent(p)]), 'text/calendar'); toast('Fichier agenda téléchargé'); };
}

/* ---------- Carte ---------- */
function drawBase(Wd, Hd) {
  const c = document.createElement('canvas'); const dpr = Math.min(2, devicePixelRatio || 1); c.width = Wd * dpr; c.height = Hd * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
  const X = lon => (lon + 180) / 360 * Wd, Y = lat => (90 - lat) / 180 * Hd;
  const sea = g.createLinearGradient(0, 0, 0, Hd); sea.addColorStop(0, '#0b1f4a'); sea.addColorStop(1, '#08173a'); g.fillStyle = sea; g.fillRect(0, 0, Wd, Hd);
  g.strokeStyle = 'rgba(124,196,255,.08)'; for (let l = -150; l <= 180; l += 30) { g.beginPath(); g.moveTo(X(l), 0); g.lineTo(X(l), Hd); g.stroke(); } for (let l = -60; l <= 60; l += 30) { g.beginPath(); g.moveTo(0, Y(l)); g.lineTo(Wd, Y(l)); g.stroke(); }
  g.fillStyle = '#2b4d6e'; g.strokeStyle = '#5d86ad'; g.lineWidth = 0.6;
  for (const poly of land) { g.beginPath(); poly.forEach(([lo, la], i) => i ? g.lineTo(X(lo), Y(la)) : g.moveTo(X(lo), Y(la))); g.closePath(); g.fill(); g.stroke(); }
  // Nuit (terminateur)
  const now = new Date(); const sun = A.Equator(A.Body.Sun, now, new A.Observer(0, 0, 0), true, false);
  const slon = ((sun.ra * 15 - gmstDeg(now) + 540) % 360) - 180, sdec = sun.dec;
  g.fillStyle = 'rgba(0,3,15,.5)'; g.beginPath();
  const tdec = Math.tan(sdec * DEG);
  for (let x = 0; x <= Wd; x += 2) { const lon = x / Wd * 360 - 180; const lat = Math.atan(-Math.cos((lon - slon) * DEG) / (Math.abs(tdec) < 1e-4 ? 1e-4 : tdec)) * RAD; x ? g.lineTo(x, Y(lat)) : g.moveTo(x, Y(lat)); }
  if (sdec > 0) { g.lineTo(Wd, Hd); g.lineTo(0, Hd); } else { g.lineTo(Wd, 0); g.lineTo(0, 0); }
  g.closePath(); g.fill();
  g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(X(slon), Y(sdec), 5, 0, 7); g.fill();
  return c;
}
function drawMap() {
  const c = $('#issMap', root); if (!c || !rec) return;
  const r = c.getBoundingClientRect(); const Wd = Math.max(200, r.width), Hd = Wd / 2;
  if (!base || Date.now() - baseAt > 60e3 || base._w !== Wd) { base = drawBase(Wd, Hd); base._w = Wd; baseAt = Date.now(); c._g = null; }
  if (!c._g || c._w !== Wd) { c._g = fitCanvas(c, Wd, Hd); c._w = Wd; }
  const g = c._g; g.drawImage(base, 0, 0, Wd, Hd);
  const X = lon => (lon + 180) / 360 * Wd, Y = lat => (90 - lat) / 180 * Hd;
  const now = new Date(); const L = app.state.loc;
  if (!drawMap.track || Date.now() - drawMap.trackAt > 20e3 || drawMap.sat !== cur) { drawMap.track = groundTrack(S, rec, now, 50, 100, 0.5); drawMap.trackAt = Date.now(); drawMap.sat = cur; }
  g.lineWidth = 2;
  let prev = null;
  for (const [lo, la, m] of drawMap.track) { const minutesFromNow = m - (Date.now() - drawMap.trackAt) / 60e3; if (prev && Math.abs(lo - prev[0]) < 180) { g.strokeStyle = minutesFromNow < 0 ? 'rgba(255,255,255,.35)' : 'rgba(255,207,107,.9)'; g.beginPath(); g.moveTo(X(prev[0]), Y(prev[1])); g.lineTo(X(lo), Y(la)); g.stroke(); } prev = [lo, la]; }
  // Observateur
  g.fillStyle = '#ff7a7a'; g.beginPath(); g.arc(X(L.lon), Y(L.lat), 4, 0, 7); g.fill();
  const s = satState(S, rec, now, L); if (!s) return;
  // Empreinte de visibilité
  const lam = Math.acos(6378 / (6378 + s.height)); g.strokeStyle = 'rgba(124,196,255,.6)'; g.lineWidth = 1; g.beginPath();
  let pl = null;
  for (let b = 0; b <= 360; b += 5) { const br = b * DEG, la1 = s.lat * DEG; const la2 = Math.asin(Math.sin(la1) * Math.cos(lam) + Math.cos(la1) * Math.sin(lam) * Math.cos(br)); const lo2 = s.lon * DEG + Math.atan2(Math.sin(br) * Math.sin(lam) * Math.cos(la1), Math.cos(lam) - Math.sin(la1) * Math.sin(la2)); let lo = ((lo2 * RAD + 540) % 360) - 180; const pt = [X(lo), Y(la2 * RAD)]; if (pl && Math.abs(pt[0] - pl[0]) < Wd / 2) g.lineTo(pt[0], pt[1]); else g.moveTo(pt[0], pt[1]); pl = pt; }
  g.stroke();
  const x = X(s.lon), y = Y(s.lat); const pulse = (performance.now() / 1000) % 1.6 / 1.6;
  g.strokeStyle = 'rgba(255,207,107,' + (1 - pulse) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6 + pulse * 16, 0, 7); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.font = '700 12px system-ui'; g.fillStyle = '#ffe7a8'; g.fillText(SATS[cur].nom, x + 9, y - 8);
  if (!drawMap.statAt || Date.now() - drawMap.statAt > 1000) { drawMap.statAt = Date.now(); stats(s); }
}
function stats(s) {
  const lit = (() => { try { const e = env(); const v = e.sunEci(new Date()); const n = Math.hypot(...v); const p = (s.eci.x * v[0] + s.eci.y * v[1] + s.eci.z * v[2]) / n; if (p > 0) return true; const perp = Math.hypot(s.eci.x - p * v[0] / n, s.eci.y - p * v[1] / n, s.eci.z - p * v[2] / n); return perp > 6378; } catch { return null; } })();
  $('#issStats', root).innerHTML = st('Latitude', fmtNum(s.lat, 2) + '°') + st('Longitude', fmtNum(s.lon, 2) + '°') + st('Altitude', fmtInt(s.height) + ' km') + st('Vitesse', fmtInt(s.speedKmh) + ' km/h') + st('Depuis chez vous', s.el > 0 ? fmtDeg(s.el, 0) + ' ' + cardinal(s.az) : 'sous l’horizon') + st('Éclairage', lit ? 'au soleil' : 'dans l’ombre') + st('Distance', fmtInt(s.range) + ' km');
}
const st = (k, v) => '<div class="stat"><div class="k">' + k + '</div><div class="v" style="font-size:1rem">' + v + '</div></div>';

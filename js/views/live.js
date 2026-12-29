// En direct : tableau de bord des données réelles (Soleil, météo spatiale, aurores, lancements, astéroïdes, APOD, humains dans l'espace).
import { $, esc, toast } from '../ui.js';
import { fmtNum, fmtDate, fmtTime } from '../core/format.js';
import { flareClass, kpLevel, ovationAt, auroraChance, formatCountdown, parseNeoFeed, latestWind } from '../core/live.js';

let app, root, timers = [], clockTimer = null, launches = [], visible = false;
const SDO = [['0193', '193 Å · couronne chaude'], ['0171', '171 Å · couronne'], ['0304', '304 Å · chromosphère'], ['0211', '211 Å · régions actives'], ['0131', '131 Å · éruptions'], ['0094', '94 Å · éruptions'], ['0335', '335 Å · régions actives'], ['1600', '1600 Å · UV'], ['1700', '1700 Å · UV'], ['HMIB', 'Magnétogramme HMI'], ['HMIIC', 'Lumière visible HMI']];
let sdoWave = (() => { try { return localStorage.getItem('astro.sdo') || '0193'; } catch { return '0193'; } })();

const cacheGet = (k) => { try { return JSON.parse(localStorage.getItem('astro.cache.' + k)); } catch { return null; } };
const cacheSet = (k, data) => { try { localStorage.setItem('astro.cache.' + k, JSON.stringify({ t: Date.now(), data })); } catch {} };

/** Récupère du JSON avec cache (durée maxAge ms). En cas d'échec, renvoie le cache même périmé. */
async function getJSON(key, url, maxAge) {
  const c = cacheGet(key);
  if (c && Date.now() - c.t < maxAge) return { data: c.data, at: c.t, cached: true };
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' }); clearTimeout(to);
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const data = await r.json(); cacheSet(key, data);
    return { data, at: Date.now(), cached: false };
  } catch (e) {
    if (c) return { data: c.data, at: c.t, cached: true, stale: true, error: e };
    throw e;
  }
}
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? 'il y a ' + m + ' min' : 'il y a ' + Math.round(m / 60) + ' h'; };
const utc = s => new Date(/Z$/.test(s) ? s : s.replace(' ', 'T') + 'Z');
function status(id, res, src) {
  const el = $('#' + id, root); if (!el) return;
  el.innerHTML = '<span class="live-dot' + (res?.stale ? ' stale' : '') + '"></span>' + (res ? (res.stale ? 'Hors ligne ou source indisponible · dernières données ' + ago(res.at) : 'Mis à jour ' + ago(res.at)) : '') + ' · ' + src;
}
function fail(id, msg) { const el = $('#' + id, root); if (el) el.innerHTML = '<div class="live-fail">⚠️ ' + esc(msg) + '</div>'; }

export async function mount(el, ctx) {
  app = ctx; root = el;
  el.innerHTML = '<div class="wrap live-wrap"><div class="row"><h1 style="margin:0">En direct</h1><span class="spacer"></span><span class="badge good live-badge"><span class="live-dot"></span>Données réelles</span></div>' +
    '<p class="small muted">Le Soleil, la météo spatiale, les lancements, les astéroïdes et l’image du jour, actualisés automatiquement. Chaque bloc indique sa source.</p>' +
    '<div class="live-grid">' +
    '<section class="card live-card" id="lvSun"><div class="row"><h2 style="margin:0">☀️ Le Soleil en direct</h2></div><div class="sdo-tabs" id="sdoTabs"></div><div class="sdo-box"><img id="sdoImg" alt="Image du Soleil par SDO" decoding="async"><div class="sdo-time" id="sdoTime"></div></div><div class="live-status" id="sunStatus"></div><div id="sunExtra" class="small"></div></section>' +
    '<section class="card live-card" id="lvSw"><h2>🌌 Météo spatiale</h2><div class="sw-grid"><div class="gauge-box"><canvas id="kpGauge" width="220" height="140" aria-label="Jauge de l’indice Kp"></canvas><div class="gauge-lbl" id="kpLbl"></div></div><div class="stats" id="swStats"></div></div><canvas id="kpChart" class="spark" height="70" aria-label="Indice Kp sur 24 heures"></canvas><div class="live-status" id="swStatus"></div></section>' +
    '<section class="card live-card" id="lvAur"><h2>🌠 Aurores</h2><div id="aurBody"></div><div class="live-status" id="aurStatus"></div></section>' +
    '<section class="card live-card" id="lvIss"><div class="row"><h2 style="margin:0">🛰 L’ISS en direct</h2><span class="spacer"></span><a class="btn small" href="#iss">Carte de l’ISS →</a></div><div id="issVideo"></div><div class="live-status" id="issStatus"></div></section>' +
    '<section class="card live-card" id="lvLaunch"><h2>🚀 Prochains lancements</h2><div id="launchBody"><div class="skeleton" style="height:90px"></div></div><div class="live-status" id="launchStatus"></div></section>' +
    '<section class="card live-card" id="lvNeo"><h2>☄️ Astéroïdes proches de la Terre</h2><div id="neoBody"><div class="skeleton" style="height:90px"></div></div><div class="live-status" id="neoStatus"></div></section>' +
    '<section class="card live-card" id="lvApod"><h2>📸 Image astronomique du jour (NASA)</h2><div id="apodBody"><div class="skeleton" style="height:160px"></div></div><div class="live-status" id="apodStatus"></div></section>' +
    '<section class="card live-card" id="lvPeople"><h2>👩‍🚀 Humains actuellement dans l’espace</h2><div id="peopleBody"><div class="skeleton" style="height:60px"></div></div><div class="live-status" id="peopleStatus"></div></section>' +
    '</div><p class="tiny dim" style="margin-top:14px">Sources : NASA SDO (images du Soleil), NOAA Space Weather Prediction Center (Kp, vent solaire, rayons X, OVATION), Launch Library 2 de The Space Devs, NASA NeoWs (astéroïdes), NASA APOD, liste des personnes dans l’espace compilée par corquaid à partir de sources publiques. Aucune donnée n’est simulée.</p></div>';
  $('#sdoTabs', el).innerHTML = SDO.map(([w, l]) => '<button class="pill' + (w === sdoWave ? ' on' : '') + '" data-w="' + w + '">' + l + '</button>').join('');
  $('#sdoTabs', el).querySelectorAll('button').forEach(b => b.onclick = () => { sdoWave = b.dataset.w; try { localStorage.setItem('astro.sdo', sdoWave); } catch {} $('#sdoTabs', el).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); loadSun(); });
  renderIssVideo();
  app.on('location', () => { if (ovation) renderAurora(); });
}
export function onShow() { visible = true; refreshAll(); }
export function onHide() { visible = false; timers.forEach(clearInterval); timers = []; clearInterval(clockTimer); clockTimer = null; }

function refreshAll() {
  timers.forEach(clearInterval); timers = [];
  loadSun(); loadSpaceWeather(); loadAurora(); loadLaunches(); loadNeo(); loadApod(); loadPeople();
  timers.push(setInterval(loadSun, 15 * 60000));
  timers.push(setInterval(loadSpaceWeather, 5 * 60000));
  timers.push(setInterval(loadAurora, 10 * 60000));
  timers.push(setInterval(loadLaunches, 15 * 60000));
  clockTimer = setInterval(tickCountdown, 1000);
}

/* ---------- Soleil (SDO) ---------- */
function loadSun() {
  const img = $('#sdoImg', root); if (!img) return;
  const url = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_' + sdoWave + '.jpg?t=' + Math.floor(Date.now() / 900000);
  img.classList.add('loading');
  img.onload = () => { img.classList.remove('loading'); img.classList.remove('ko'); status('sunStatus', { at: Date.now() }, 'NASA SDO · image actualisée environ toutes les 15 min'); $('#sdoTime', root).textContent = 'Chargée à ' + fmtTime(new Date(), app.tz()); };
  img.onerror = () => {
    img.classList.remove('loading');
    const c = cacheGet('sdo.' + sdoWave);
    if (c?.data) { img.src = c.data; status('sunStatus', { at: c.t, stale: true }, 'NASA SDO'); return; }
    img.classList.add('ko'); status('sunStatus', null, ''); fail('sunStatus', 'Image SDO indisponible (hors connexion ?). Réessayez plus tard.');
  };
  img.src = url;
}

/* ---------- Météo spatiale ---------- */
let kpAnim = { v: 0, target: 0, raf: 0 };
async function loadSpaceWeather() {
  try {
    const [kp, wind, xr, fl] = await Promise.all([
      getJSON('kp', 'https://services.swpc.noaa.gov/json/planetary_k_index_1m.json', 60000),
      getJSON('wind', 'https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json', 60000).catch(() => null),
      getJSON('xray', 'https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json', 120000).catch(() => null),
      getJSON('flares', 'https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json', 300000).catch(() => null)
    ]);
    const rows = kp.data; const last = rows[rows.length - 1];
    const v = last.estimated_kp ?? last.kp_index;
    kpAnim.target = v; animateGauge();
    const lv = kpLevel(v);
    $('#kpLbl', root).innerHTML = '<strong style="color:' + lv.color + '">Kp ' + fmtNum(v, 1) + '</strong> · ' + lv.label + (lv.g ? ' (' + lv.g + ')' : '');
    drawKpChart(rows.slice(-1440));
    const w = wind ? latestWind(wind.data) : null;
    const xl = xr ? xr.data.filter(r => r.energy === '0.1-0.8nm').pop() : null;
    const f = fl?.data?.[0];
    $('#swStats', root).innerHTML =
      stat('Vent solaire', w ? fmtNum(w.proton_speed, 0) + ' km/s' : '—', w ? 'densité ' + (w.proton_density != null ? fmtNum(w.proton_density, 1) : '—') + ' p/cm³ · ' + esc(w.source || '') : 'indisponible') +
      stat('Rayons X (GOES)', xl ? flareClass(xl.flux) : '—', xl ? 'flux ' + xl.flux.toExponential(1).replace('.', ',') + ' W/m²' : 'indisponible') +
      stat('Dernière éruption', f ? esc(String(f.max_class || f.current_class || '—').replace('.', ',')) : '—', f ? 'maximum ' + fmtTime(utc(f.max_time || f.time_tag), app.tz()) + ' · ' + fmtDate(utc(f.max_time || f.time_tag), app.tz(), { day: 'numeric', month: 'short' }) : '') +
      stat('Mesure Kp', fmtTime(utc(last.time_tag), app.tz()), fmtDate(utc(last.time_tag), app.tz(), { day: 'numeric', month: 'short' }));
    status('swStatus', kp, 'NOAA SWPC');
    lastKp = v; if (ovation) renderAurora();
  } catch (e) {
    fail('swStatus', 'Météo spatiale indisponible : la NOAA ne répond pas et aucune donnée n’est en cache.');
  }
}
const stat = (k, v, s) => '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (s ? '<div class="tiny dim">' + s + '</div>' : '') + '</div>';
let lastKp = null;
function animateGauge() {
  cancelAnimationFrame(kpAnim.raf);
  const step = () => {
    kpAnim.v += (kpAnim.target - kpAnim.v) * 0.08;
    drawGauge(kpAnim.v);
    if (Math.abs(kpAnim.target - kpAnim.v) > 0.01 && visible) kpAnim.raf = requestAnimationFrame(step); else drawGauge(kpAnim.target);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { kpAnim.v = kpAnim.target; drawGauge(kpAnim.v); } else step();
}
function drawGauge(v) {
  const c = $('#kpGauge', root); if (!c) return; const x = c.getContext('2d'); const W = c.width, H = c.height;
  x.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H - 18, R = 88;
  for (let i = 0; i < 9; i++) {
    const a0 = Math.PI + (i / 9) * Math.PI + 0.02, a1 = Math.PI + ((i + 1) / 9) * Math.PI - 0.02;
    x.beginPath(); x.arc(cx, cy, R, a0, a1); x.lineWidth = 16; x.strokeStyle = kpLevel(i + 0.5).color; x.globalAlpha = v >= i ? 1 : 0.22; x.stroke();
  }
  x.globalAlpha = 1;
  const a = Math.PI + (Math.max(0, Math.min(9, v)) / 9) * Math.PI;
  x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14)); x.strokeStyle = '#fff'; x.lineWidth = 3; x.lineCap = 'round'; x.stroke();
  x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fillStyle = '#fff'; x.fill();
  x.fillStyle = '#a3acd6'; x.font = '12px system-ui'; x.textAlign = 'center'; x.fillText('0', cx - R, cy + 14); x.fillText('9', cx + R, cy + 14);
}
function drawKpChart(rows) {
  const c = $('#kpChart', root); if (!c) return; const W = c.clientWidth || 300; c.width = W * 2; c.height = 140;
  const x = c.getContext('2d'); x.scale(2, 2); const h = 70;
  x.clearRect(0, 0, W, h);
  const n = rows.length; if (!n) return;
  const bw = W / n;
  rows.forEach((r, i) => { const v = r.estimated_kp ?? r.kp_index; const bh = (v / 9) * (h - 14); x.fillStyle = kpLevel(v).color; x.globalAlpha = 0.85; x.fillRect(i * bw, h - 12 - bh, Math.max(1, bw - 0.3), bh); });
  x.globalAlpha = 1; x.fillStyle = '#7680b0'; x.font = '10px system-ui'; x.fillText('Kp sur 24 h', 2, 9);
}

/* ---------- Aurores ---------- */
let ovation = null, ovationRes = null;
async function loadAurora() {
  try { ovationRes = await getJSON('ovation', 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', 5 * 60000); ovation = ovationRes.data; renderAurora(); }
  catch { if (lastKp != null) renderAurora(); else fail('aurStatus', 'Prévision d’aurores indisponible pour le moment.'); }
}
function renderAurora() {
  const L = app.state.loc;
  const p = ovation ? ovationAt(ovation, L.lat, L.lon) : null;
  const a = auroraChance({ kp: lastKp, ovationProb: p, lat: L.lat, lon: L.lon });
  const body = $('#aurBody', root); if (!body) return;
  if (a.pct == null) { body.innerHTML = '<p class="muted small">En attente des données…</p>'; return; }
  const col = a.pct >= 60 ? '#5fe0a0' : a.pct >= 30 ? '#b8e06a' : a.pct >= 10 ? '#ffd35c' : '#7cc4ff';
  body.innerHTML = '<div class="aur-row"><div class="aur-pct" style="color:' + col + '"><span id="aurNum">0</span> %</div><div><div style="font-weight:700">' + a.label + ' depuis ' + esc(L.name || 'votre lieu') + '</div><div class="small muted">Latitude géomagnétique ≈ ' + fmtNum(Math.abs(a.mlat), 0) + '°' + (lastKp != null ? ' · Kp ' + fmtNum(lastKp, 1) : '') + (p != null ? ' · OVATION ' + p + ' %' : '') + '</div></div></div>' +
    '<div class="aur-bar"><div class="aur-fill" style="width:' + a.pct + '%;background:' + col + '"></div></div>' +
    '<p class="tiny dim">Estimation combinant la prévision OVATION de la NOAA (probabilité d’aurore au-dessus du lieu) et l’indice Kp. Il faut aussi un ciel nocturne dégagé et sombre, et regarder vers le nord (vers le sud dans l’hémisphère Sud).</p>';
  countTo($('#aurNum', root), a.pct);
  status('aurStatus', ovationRes, 'NOAA SWPC · OVATION');
}
function countTo(el, target) {
  if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = target; return; }
  const t0 = performance.now(), d = 900;
  const step = t => { const u = Math.min(1, (t - t0) / d); el.textContent = Math.round(target * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------- ISS vidéo ---------- */
function renderIssVideo() {
  // Les flux officiels NASA de l'ISS sur YouTube ne sont pas diffusés en continu de façon fiable : on propose les liens officiels.
  $('#issVideo', root).innerHTML = '<p class="small muted">Suivez la position de l’ISS en temps réel sur la carte, et retrouvez les diffusions vidéo officielles :</p><div class="row">' +
    '<a class="btn small" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=M3HKLzjvKPc">▶ Flux NASA « Live Video from the ISS »</a>' +
    '<a class="btn small" target="_blank" rel="noopener" href="https://www.nasa.gov/live/">NASA Live</a>' +
    '<a class="btn small" target="_blank" rel="noopener" href="https://www.issnationallab.org/">ISS National Lab</a></div>' +
    '<p class="tiny dim">Les flux officiels de la NASA sont parfois interrompus (perte de signal, maintenance) ; la vidéo n’est pas intégrée ici pour éviter un lecteur en erreur.</p>';
  $('#issStatus', root).innerHTML = 'Liens officiels NASA';
}

/* ---------- Lancements ---------- */
async function loadLaunches() {
  try {
    const res = await getJSON('launches', 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=12', 15 * 60000);
    const now = Date.now();
    launches = (res.data.results || []).filter(l => +new Date(l.net) > now - 2 * 3600e3).slice(0, 6);
    renderLaunches(); status('launchStatus', res, 'The Space Devs · Launch Library 2');
  } catch { fail('launchStatus', 'Liste des lancements indisponible (hors connexion ou limite de requêtes atteinte).'); if (!launches.length) $('#launchBody', root).innerHTML = ''; }
}
function renderLaunches() {
  const b = $('#launchBody', root); if (!b) return;
  if (!launches.length) { b.innerHTML = '<div class="empty">Aucun lancement à venir trouvé.</div>'; return; }
  b.innerHTML = launches.map((l, i) => {
    const net = new Date(l.net); const st = l.status?.abbrev || ''; const stFr = ({ Go: 'Lancement confirmé', TBC: 'À confirmer', TBD: 'Date à déterminer', Success: 'Réussi', Failure: 'Échec', Hold: 'En attente', 'In Flight': 'En vol', 'Partial Failure': 'Échec partiel', Deployed: 'Déployé' })[st] || l.status?.name || st;
    return '<article class="launch"><div class="row" style="align-items:flex-start"><div style="flex:1;min-width:0"><div style="font-weight:700">' + esc(l.name) + '</div><div class="small muted">' + esc(l.launch_service_provider?.name || l.lsp_name || '') + ' · ' + esc(l.pad?.location?.name || l.location || '') + '</div><div class="tiny dim">' + esc(fmtDate(net, app.tz(), { weekday: 'short', day: 'numeric', month: 'short' })) + ' ' + fmtTime(net, app.tz()) + (l.net_precision?.name && l.net_precision.name !== 'Second' ? ' · précision : ' + esc(l.net_precision.name) : '') + '</div></div><div class="countdown" data-net="' + net.toISOString() + '">--</div></div>' +
      '<div class="row" style="margin-top:6px;gap:6px"><span class="badge' + (st === 'Go' ? ' good' : '') + '">' + esc(stFr) + '</span>' + (l.webcast_live ? '<span class="badge gold">● Diffusion en direct</span>' : '') + '<a class="tiny" target="_blank" rel="noopener" href="https://spacelaunchnow.me/launch/' + esc(l.slug || l.id) + '">Détails et diffusion ↗</a></div></article>';
  }).join('');
  tickCountdown();
}
function tickCountdown() {
  if (!root) return;
  root.querySelectorAll('.countdown[data-net]').forEach(el => { el.textContent = formatCountdown(+new Date(el.dataset.net) - Date.now()); });
}

/* ---------- Astéroïdes ---------- */
async function loadNeo() {
  try {
    const res = await getJSON('neo', 'https://api.nasa.gov/neo/rest/v1/feed?api_key=DEMO_KEY', 6 * 3600e3);
    const list = parseNeoFeed(res.data, new Date()).slice(0, 8);
    const b = $('#neoBody', root);
    b.innerHTML = list.length ? '<div class="list">' + list.map(o => '<div class="item" style="cursor:default"><span class="ic">☄️</span><span class="main"><span class="t">' + esc(o.name) + (o.hazardous ? ' <span class="badge" style="color:#ffd35c">surveillance</span>' : '') + '</span><span class="s">' + esc(fmtDate(o.date, app.tz(), { weekday: 'short', day: 'numeric', month: 'short' })) + ' ' + fmtTime(o.date, app.tz()) + ' · ' + fmtNum(o.ld, 1) + ' distances lunaires (' + fmtNum(o.km / 1e6, 2) + ' Mkm) · ' + fmtNum(o.vKmS, 1) + ' km/s' + (o.dMax ? ' · ⌀ ≈ ' + fmtNum(o.dMin, 0) + '–' + fmtNum(o.dMax, 0) + ' m' : '') + '</span></span></div>').join('') + '</div><p class="tiny dim">« Surveillance » : astéroïde potentiellement dangereux au sens de la NASA (taille et distance d’orbite), ce qui ne signifie pas un risque d’impact.</p>' : '<div class="empty">Aucun passage proche dans les prochains jours.</div>';
    status('neoStatus', res, 'NASA NeoWs (JPL CNEOS)');
  } catch (e) { fail('neoStatus', e.status === 429 ? 'NASA NeoWs : limite de requêtes atteinte, réessayez plus tard.' : 'Données des astéroïdes indisponibles (hors connexion ?).'); $('#neoBody', root).innerHTML = ''; }
}

/* ---------- APOD ---------- */
async function loadApod() {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const res = await getJSON('apod.' + day, 'https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY', 24 * 3600e3);
    const a = res.data; const b = $('#apodBody', root);
    const media = a.media_type === 'image' ? '<a href="' + esc(a.hdurl || a.url) + '" target="_blank" rel="noopener"><img class="apod-img" src="' + esc(a.url) + '" alt="' + esc(a.title) + '" loading="lazy"></a>' : '<a class="btn" href="' + esc(a.url) + '" target="_blank" rel="noopener">▶ Voir la vidéo</a>';
    b.innerHTML = media + '<h3 style="margin-top:10px">' + esc(a.title) + '</h3><p class="small muted apod-exp">' + esc(a.explanation) + '</p><p class="tiny dim">' + esc(a.date) + (a.copyright ? ' · © ' + esc(a.copyright.trim()) : '') + ' · explication en anglais (texte original de la NASA)</p>';
    status('apodStatus', res, 'NASA APOD');
  } catch (e) { fail('apodStatus', e.status === 429 ? 'NASA APOD : limite de requêtes atteinte pour aujourd’hui.' : 'Image du jour indisponible pour le moment (service NASA injoignable).'); $('#apodBody', root).innerHTML = ''; }
}

/* ---------- Humains dans l'espace ---------- */
async function loadPeople() {
  try {
    const res = await getJSON('people', 'https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json', 6 * 3600e3);
    const p = res.data.people || [];
    $('#peopleBody', root).innerHTML = '<div class="people-count"><span id="peopleNum">0</span><span class="small muted"> personnes dans l’espace</span></div><div class="list">' + p.map(x => '<div class="item" style="cursor:default"><span class="ic">' + (x.iss ? '🛰' : '🚀') + '</span><span class="main"><span class="t">' + esc(x.name) + '</span><span class="s">' + esc([x.spacecraft, x.agency, x.days_in_space != null ? x.days_in_space + ' j en orbite' : ''].filter(Boolean).join(' · ')) + '</span></span></div>').join('') + '</div>';
    countTo($('#peopleNum', root), res.data.number ?? p.length);
    status('peopleStatus', res, 'corquaid/international-space-station-APIs');
  } catch { fail('peopleStatus', 'Liste des personnes dans l’espace indisponible.'); $('#peopleBody', root).innerHTML = ''; }
}

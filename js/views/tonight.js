// Ce soir : plan de ma soirée, crépuscules, Lune, météo heure par heure, que regarder.
import { astro } from '../lib.js';
import { getWeather, hourAt } from '../weather.js';
import { objectList, bestInWindow, interestScore } from '../objects.js';
import { computeNight, phaseName, altAz, observerOf } from '../core/night.js';
import { hourScore, bestSlot, recommendation } from '../core/observe.js';
import { equipmentLevel, EQUIPMENT, difficulty } from '../core/catalog.js';
import { fmtTime, fmtDate, fmtDuration, fmtNum, fmtMag, fmtDeg, cardinal, capitalize } from '../core/format.js';
import { BODIES, frName } from '../core/bodies.js';
import { makeICS } from '../core/ics.js';
import { $, esc, scoreColor, download, toast, fitCanvas, errorCard } from '../ui.js';
import * as notify from '../notify.js';
import { renderMoon } from '../moonrender.js';

let A, app, root, plan = null, refreshT = null;
export async function mount(el, ctx) {
  app = ctx; root = el; A = await astro();
  el.innerHTML = '<div class="wrap" id="tn"></div>';
  app.on('location', () => render()); app.on('level', () => renderTargets());
  await render();
  refreshT = setInterval(() => { if (el.classList.contains('active')) render(true); }, 15 * 60e3);
}
export function onShow() {}

async function render(silent) {
  const box = $('#tn', root); const L = app.state.loc; const tz = app.tz();
  if (!silent) box.innerHTML = '<div class="skeleton" style="height:220px;margin-bottom:14px"></div><div class="skeleton" style="height:160px"></div>';
  const now = new Date();
  let N = computeNight(A, now, L, tz);
  // S'il reste moins de 3 h de nuit, on planifie la nuit suivante
  if (N.sunrise && +N.sunrise - +now < 3 * 3600e3 && +now > +(N.civilDusk || N.sunset || N.start)) N = computeNight(A, new Date(+N.sunrise + 3600e3), L, tz);
  const obs = observerOf(A, L);
  let W = null, werr = null;
  try { W = await getWeather(L); } catch (e) { werr = e.message; }
  // Heures de la nuit (coucher du Soleil → lever)
  const from = new Date(Math.floor((+(N.sunset || N.start)) / 3600e3) * 3600e3), to = N.sunrise || N.end;
  const hours = [];
  for (let t = +from; t <= +to; t += 3600e3) {
    const d = new Date(t); const s = altAz(A, A.Body.Sun, d, obs).alt; const m = altAz(A, A.Body.Moon, d, obs).alt;
    const w = hourAt(W, d);
    const hs = w ? hourScore({ cloud: w.cloud, humidity: w.humidity, wind: w.wind, visibility: w.visibility, sunAlt: s, moonAlt: m, moonIllum: N.moonIllum }) : hourScore({ cloud: 0, humidity: 60, wind: 5, sunAlt: s, moonAlt: m, moonIllum: N.moonIllum });
    hours.push({ time: d, sunAlt: s, moonAlt: m, w, score: hs.score, parts: hs.parts, label: hs.label, noWeather: !w });
  }
  const future = hours.filter(h => +h.time + 3600e3 > +now);
  const slot = bestSlot(future.length >= 2 ? future : hours, 2);
  const slotHours = slot ? hours.filter(h => +h.time >= +slot.start && +h.time < +slot.end) : [];
  const moonUp = slotHours.some(h => h.moonAlt > 0);
  const cloudAvg = slotHours.length && slotHours[0].w ? slotHours.reduce((a, h) => a + (h.w?.cloud ?? 0), 0) / slotHours.length : null;
  const rec = recommendation({ slot, moonIllum: N.moonIllum, moonUpDuringSlot: moonUp, cloudAvg });
  plan = { N, hours, slot, rec, W, werr, moonUp };
  const sc = slot ? slot.score : 0; const col = scoreColor(sc);
  const noW = !W;
  box.innerHTML =
  '<section class="card hero fade-in" aria-labelledby="planT"><div class="row" style="align-items:center;flex-wrap:nowrap;gap:16px"><div class="score-ring" style="--p:' + sc + ';--c:' + col + '"><span>' + (slot ? sc : '–') + '</span><small>/ 100</small></div>' +
  '<div style="min-width:0"><div class="small muted">Plan de ma soirée · ' + esc(fmtDate(N.start, tz, { weekday: 'long', day: 'numeric', month: 'long' })) + '</div><h1 id="planT" style="margin:.1em 0">' + esc(rec.verdict) + '</h1>' +
  (slot ? '<div class="badge gold">Meilleur créneau : ' + fmtTime(slot.start, tz) + ' – ' + fmtTime(slot.end, tz) + '</div>' : '') + '</div></div>' +
  '<p style="margin-top:12px">' + esc(rec.text) + '</p>' +
  (noW ? '<p class="small warn">Météo indisponible (' + esc(werr || '') + ') : le score ne tient compte que de l’obscurité et de la Lune.</p>' : (W.stale ? '<p class="small tip">Météo hors ligne : dernière prévision enregistrée.</p>' : '')) +
  '<div id="slotTargets"></div>' +
  '<div class="row" style="margin-top:10px">' + (slot ? '<button class="btn primary" id="remindBtn">🔔 Me le rappeler</button><button class="btn" id="icsBtn">📅 Ajouter à l’agenda</button>' : '') + '<a class="btn ghost" href="#ciel">Voir le ciel</a></div></section>' +
  '<section class="card"><h2>🌗 La nuit en un coup d’œil</h2><div id="tl"></div></section>' +
  '<div class="grid cols2"><section class="card"><h2>☀️ Soleil et crépuscules</h2><dl class="kv">' +
  kv('Coucher du Soleil', N.sunset, tz) + kv('Fin du crépuscule civil (−6°)', N.civilDusk, tz) + kv('Fin du crépuscule nautique (−12°)', N.nauticalDusk, tz) + kv('Début de la nuit astronomique (−18°)', N.astroDusk, tz) + kv('Fin de la nuit astronomique', N.astroDawn, tz) + kv('Lever du Soleil', N.sunrise, tz) +
  '</dl>' + (!N.astroDusk ? '<p class="small tip">Pas de nuit astronomique complète à cette date et cette latitude : le ciel ne devient jamais totalement noir.</p>' : '') + '</section>' +
  '<section class="card"><h2>🌙 Lune</h2><div class="row" style="flex-wrap:nowrap"><canvas id="tnMoon" width="96" height="96" style="width:96px;height:96px;flex:none"></canvas><div><div style="font-weight:700">' + esc(phaseName(N.moonPhaseAngle)) + '</div><div class="muted small">Éclairée à ' + fmtNum(N.moonIllum * 100, 0) + ' %</div></div></div><dl class="kv" style="margin-top:8px">' + kv('Lever de la Lune', N.moonrise, tz) + kv('Coucher de la Lune', N.moonset, tz) + '<dt>Nuit noire sans Lune</dt><dd>' + (N.dark.length ? N.dark.map(w => fmtTime(w.start, tz) + ' – ' + fmtTime(w.end, tz)).join(', ') + ' (' + fmtDuration(N.darkTotal) + ')' : 'aucune') + '</dd></dl></section></div>' +
  '<section class="card"><h2>☁️ Météo heure par heure</h2>' + (noW ? errorCard('Prévisions Open-Meteo indisponibles : ' + (werr || '')) : '<div class="row small muted" style="gap:14px"><span><span style="color:#8fb4ff">■</span> nuages</span><span><span style="color:#5fe0a0">━</span> score d’observation</span><span class="spacer"></span><span>Maintenant : ' + fmtNum(W.current.temperature_2m, 0) + ' °C · nuages ' + W.current.cloud_cover + ' % · humidité ' + W.current.relative_humidity_2m + ' % · vent ' + fmtNum(W.current.wind_speed_10m, 0) + ' km/h</span></div><canvas class="chart" id="wChart" role="img" aria-label="Couverture nuageuse et score par heure"></canvas><div id="wTable" style="overflow-x:auto"></div><p class="tiny dim">Prévisions : Open-Meteo.com (CC BY 4.0), mises à jour ' + fmtTime(new Date(W.fetchedAt), tz) + '.</p>') + '</section>' +
  '<section class="card"><h2>🪐 Planètes visibles cette nuit</h2><div class="list" id="tnPlanets"></div></section>' +
  '<section class="card"><div class="row"><h2 style="margin:0">🔭 Que regarder ce soir ?</h2><span class="spacer"></span><div id="lvl"></div></div><p class="small muted">Classement selon la hauteur sur l’horizon pendant la nuit, l’éclat, la Lune et votre instrument.</p><div class="list" id="targets"></div></section>';
  drawMoonIcon(); drawTimeline(); drawChart(); renderPlanets(); renderLevel(); renderTargets();
  const rb = $('#remindBtn', root); if (rb) rb.onclick = remind;
  const ib = $('#icsBtn', root); if (ib) ib.onclick = () => { download('soiree-astronomie.ics', makeICS([{ start: slot.start, end: slot.end, title: 'Soirée d’observation — ' + rec.verdict, description: rec.text + ' Score ' + sc + '/100.', location: L.name, alarmMinutes: 30 }]), 'text/calendar'); toast('Fichier agenda téléchargé'); };
}
const kv = (k, d, tz) => '<dt>' + k + '</dt><dd class="num">' + (d ? fmtTime(d, tz) : '—') + '</dd>';

async function remind() {
  const { slot, rec } = plan; const at = new Date(+slot.start - 30 * 60e3);
  if (+at < Date.now()) { toast('Le créneau commence bientôt : c’est le moment de sortir !'); return; }
  const ok = await notify.add({ id: 'soiree-' + (+slot.start), at, title: 'Soirée d’observation dans 30 min', body: rec.verdict + ' · ' + fmtTime(slot.start, app.tz()) + ' – ' + fmtTime(slot.end, app.tz()) });
  if (ok) toast('Rappel programmé à ' + fmtTime(at, app.tz()) + ' (application ouverte ou récemment utilisée)');
}

function drawMoonIcon() {
  const c = $('#tnMoon', root); if (!c) return; const mid = new Date((+(plan.N.sunset || plan.N.start) + +(plan.N.sunrise || plan.N.end)) / 2);
  const ill = A.Illumination(A.Body.Moon, mid); let lib = { elon: 0, elat: 0 }; try { lib = A.Libration(mid); } catch {}
  const waxing = A.MoonPhase(mid) < 180;
  renderMoon(192, { phaseAngle: ill.phase_angle, chi: waxing ? 270 : 90, elon: lib.elon, elat: lib.elat }, c);
}

function drawTimeline() {
  const { N, slot } = plan; const tz = app.tz(); const el = $('#tl', root);
  const t0 = +(N.sunset || N.start) - 3600e3, t1 = +(N.sunrise || N.end) + 3600e3; const span = t1 - t0;
  const pos = d => ((+d - t0) / span * 100).toFixed(2) + '%';
  const segs = [];
  const add = (a, b, color, title) => { if (a && b && +b > +a) segs.push('<div class="tseg" title="' + title + '" style="left:' + pos(a) + ';width:' + ((+b - +a) / span * 100).toFixed(2) + '%;background:' + color + '"></div>'); };
  add(new Date(t0), N.sunset, '#5b8fd6', 'Jour'); add(N.sunset, N.civilDusk, '#3d5fa8', 'Crépuscule civil'); add(N.civilDusk, N.nauticalDusk, '#27407a', 'Crépuscule nautique'); add(N.nauticalDusk, N.astroDusk, '#182a55', 'Crépuscule astronomique');
  add(N.astroDusk, N.astroDawn, '#070b20', 'Nuit noire'); add(N.astroDawn, N.nauticalDawn, '#182a55', 'Aube astronomique'); add(N.nauticalDawn, N.civilDawn, '#27407a', 'Aube nautique'); add(N.civilDawn, N.sunrise, '#3d5fa8', 'Aube civile'); add(N.sunrise, new Date(t1), '#5b8fd6', 'Jour');
  if (!N.astroDusk) add(N.nauticalDusk, N.nauticalDawn, '#0e1838', 'Nuit (sans nuit astronomique)');
  // Lune levée
  const moonBars = []; let cur = null;
  for (const h of plan.hours) { if (h.moonAlt > 0 && !cur) cur = h.time; if (h.moonAlt <= 0 && cur) { moonBars.push([cur, h.time]); cur = null; } }
  if (cur) moonBars.push([cur, new Date(t1)]);
  const moonHtml = moonBars.map(([a, b]) => '<div class="tseg" title="Lune levée" style="top:auto;height:8px;left:' + pos(a) + ';width:' + ((+b - +a) / span * 100).toFixed(2) + '%;background:rgba(240,235,200,.75);border-radius:4px"></div>').join('');
  const slotHtml = slot ? '<div class="tseg" title="Meilleur créneau" style="left:' + pos(slot.start) + ';width:' + ((+slot.end - +slot.start) / span * 100).toFixed(2) + '%;background:transparent;border:2px solid #ffcf6b;border-radius:8px"></div>' : '';
  const nowHtml = Date.now() > t0 && Date.now() < t1 ? '<div class="tseg" style="left:' + pos(new Date()) + ';width:2px;background:#ff7a7a" title="Maintenant"></div>' : '';
  const ticks = []; for (let t = Math.ceil(t0 / 7200e3) * 7200e3; t < t1; t += 7200e3) ticks.push('<span style="position:absolute;left:' + pos(new Date(t)) + ';transform:translateX(-50%)">' + fmtTime(new Date(t), tz).slice(0, 2) + ' h</span>');
  el.innerHTML = '<div class="timeline">' + segs.join('') + moonHtml + slotHtml + nowHtml + '</div><div class="tl-labels" style="position:relative;height:16px">' + ticks.join('') + '</div>' +
    '<div class="row small muted" style="gap:12px;margin-top:6px"><span><span style="color:#3d5fa8">■</span> crépuscules</span><span><span style="color:#070b20;text-shadow:0 0 2px #fff">■</span> nuit noire</span><span><span style="color:#f0ebc8">▬</span> Lune levée</span><span><span style="color:#ffcf6b">▢</span> meilleur créneau</span></div>';
}

function drawChart() {
  const c = $('#wChart', root); if (!c) return; const tz = app.tz();
  const hrs = plan.hours; const r = c.getBoundingClientRect(); const Wd = Math.max(280, r.width), Hd = 180;
  const g = fitCanvas(c, Wd, Hd); const padL = 28, padB = 22, padT = 10; const w = (Wd - padL - 6) / hrs.length;
  g.font = '11px system-ui'; g.fillStyle = '#7680b0'; g.strokeStyle = 'rgba(150,170,255,.12)';
  for (const v of [0, 50, 100]) { const y = padT + (Hd - padT - padB) * (1 - v / 100); g.beginPath(); g.moveTo(padL, y); g.lineTo(Wd, y); g.stroke(); g.fillText(v + '', 2, y + 4); }
  hrs.forEach((h, i) => {
    const x = padL + i * w; const cl = h.w?.cloud;
    if (cl != null) { const bh = (Hd - padT - padB) * cl / 100; g.fillStyle = 'rgba(143,180,255,' + (0.35 + cl / 250) + ')'; g.fillRect(x + 2, Hd - padB - bh, w - 4, bh); }
    if (i % Math.max(1, Math.round(hrs.length / 8)) === 0) { g.fillStyle = '#a3acd6'; g.fillText(fmtTime(h.time, tz).slice(0, 2) + 'h', x + 2, Hd - 6); }
  });
  g.strokeStyle = '#5fe0a0'; g.lineWidth = 2.2; g.beginPath();
  hrs.forEach((h, i) => { const x = padL + i * w + w / 2, y = padT + (Hd - padT - padB) * (1 - h.score / 100); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  hrs.forEach((h, i) => { const x = padL + i * w + w / 2, y = padT + (Hd - padT - padB) * (1 - h.score / 100); g.fillStyle = scoreColor(h.score); g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); });
  const tb = $('#wTable', root);
  tb.innerHTML = '<table class="t num"><thead><tr><th>Heure</th><th>Nuages</th><th>Bas/moy./hauts</th><th>Hum.</th><th>Vent</th><th>Temp.</th><th>Score</th></tr></thead><tbody>' + hrs.filter(h => h.w).map(h => '<tr><td>' + fmtTime(h.time, tz) + '</td><td>' + h.w.cloud + ' %</td><td>' + h.w.low + '/' + h.w.mid + '/' + h.w.high + '</td><td>' + h.w.humidity + ' %</td><td>' + fmtNum(h.w.wind, 0) + ' km/h</td><td>' + fmtNum(h.w.temp, 0) + ' °C</td><td><span class="badge" style="color:' + scoreColor(h.score) + '">' + h.score + '</span></td></tr>').join('') + '</tbody></table>';
}

function renderPlanets() {
  const tz = app.tz(); const el = $('#tnPlanets', root);
  const vis = plan.N.planets.filter(p => p.visible);
  el.innerHTML = vis.length ? vis.map(p => '<button class="item" data-b="' + p.body + '"><span class="ic" style="color:' + BODIES[p.body].color + '">' + BODIES[p.body].sym + '</span><span class="main"><span class="t">' + frName(p.body) + '</span><span class="s">Visible de ' + fmtTime(p.from, tz) + ' à ' + fmtTime(p.to, tz) + ' · magnitude ' + fmtMag(p.mag) + '</span></span><span class="r">Au mieux à ' + fmtTime(p.bestTime, tz) + '<br>' + fmtDeg(p.bestAlt) + ' ' + cardinal(p.bestAz) + '</span></button>').join('') : '<div class="empty">Aucune planète bien placée cette nuit.</div>';
  el.querySelectorAll('button').forEach(b => b.onclick = () => app.go('ciel', { target: { kind: 'body', id: b.dataset.b } }));
}

function renderLevel() {
  const host = $('#lvl', root); host.innerHTML = '';
  const seg = document.createElement('div'); seg.className = 'seg';
  EQUIPMENT.forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.className = i === app.state.level ? 'on' : ''; b.onclick = () => app.setLevel(i); seg.append(b); });
  host.append(seg);
}

async function renderTargets() {
  if (!plan) return; renderLevel();
  const { N } = plan; const L = app.state.loc; const tz = app.tz(); const lvl = app.state.level;
  const { all } = await objectList();
  const t0 = N.dark[0]?.start || N.nauticalDusk || N.civilDusk || N.sunset || N.start; const t1 = N.dark[N.dark.length - 1]?.end || N.nauticalDawn || N.civilDawn || N.sunrise || N.end;
  const items = [];
  const obs = observerOf(A, L);
  for (const p of N.planets) if (p.visible) items.push({ o: { kind: 'planet', id: p.body, name: frName(p.body), mag: p.mag, cat: 'planete', type: 'Planète' }, best: { alt: p.bestAlt, az: p.bestAz, time: p.bestTime } });
  // Lune
  let mb = null; for (const h of plan.hours) if (h.sunAlt < -6 && (!mb || h.moonAlt > mb.alt)) mb = { alt: h.moonAlt, time: h.time, az: altAz(A, A.Body.Moon, h.time, obs).az };
  if (mb && mb.alt > 10 && N.moonIllum > 0.03) items.push({ o: { kind: 'moon', id: 'Moon', name: 'Lune', mag: -10, cat: 'lune', type: phaseName(N.moonPhaseAngle) }, best: mb });
  for (const o of all) {
    if (equipmentLevel(o) > lvl) continue;
    const best = bestInWindow(o, L.lat, L.lon, t0, t1); items.push({ o, best });
  }
  const moonUp = plan.hours.some(h => h.moonAlt > 0 && h.sunAlt < -12);
  const ranked = items.map(x => ({ ...x, s: interestScore(x.o, x.best, { level: lvl, moonIllum: N.moonIllum, moonUp }) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 15);
  const el = $('#targets', root);
  el.innerHTML = ranked.map((x, i) => { const o = x.o; const icon = o.kind === 'planet' ? BODIES[o.id].sym : o.kind === 'moon' ? '☾' : o.kind === 'star' ? '★' : o.cat === 'galaxie' ? '🌀' : o.cat === 'nebuleuse' ? '☁' : '✨';
    const eq = o.kind === 'planet' || o.kind === 'moon' ? (o.kind === 'moon' ? 'Œil nu' : EQUIPMENT[o.mag < 5.5 ? 0 : 1]) : EQUIPMENT[equipmentLevel(o)];
    return '<button class="item fade-in" style="animation-delay:' + (i * 30) + 'ms" data-i="' + i + '"><span class="ic">' + icon + '</span><span class="main"><span class="t">' + esc(o.name) + '</span><span class="s">' + esc(o.type + (o.conFr ? ' · ' + o.conFr : '') + ' · mag. ' + fmtMag(o.mag)) + '</span></span><span class="r">' + fmtTime(x.best.time, tz) + ' · ' + fmtDeg(x.best.alt) + ' ' + cardinal(x.best.az) + '<br><span class="badge">' + eq + '</span></span></button>'; }).join('') || '<div class="empty">Rien de bien placé pour ce niveau cette nuit.</div>';
  el.querySelectorAll('button').forEach(b => b.onclick = () => { const o = ranked[+b.dataset.i].o; app.go('ciel', { target: o.kind === 'planet' || o.kind === 'moon' ? { kind: 'body', id: o.id } : o }); });
  // Cibles du créneau
  const st = $('#slotTargets', root);
  if (st && plan.slot) { const top = ranked.slice(0, 3).map(x => x.o.name); st.innerHTML = top.length ? '<p class="small"><strong>À viser en priorité :</strong> ' + esc(top.join(', ')) + '.</p>' : ''; }
}

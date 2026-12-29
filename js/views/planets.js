// Planètes et Lune : positions en direct, éphémérides, Lune détaillée (phase, âge, libration, mers).
import { astro } from '../lib.js';
import { skyData } from '../data.js';
import { altAz, observerOf, phaseName, moonAge, QUARTERS } from '../core/night.js';
import { BODIES, PLANETS, PLANET_VIEW, frName } from '../core/bodies.js';
import { fmtTime, fmtDate, fmtNum, fmtMag, fmtDeg, fmtDistanceKm, cardinal, localParts, zonedToDate } from '../core/format.js';
import { $, esc, fitCanvas, openSheet, seg } from '../ui.js';
import { renderMoon, moonXY, MOON_LABELS, brightLimbPA } from '../moonrender.js';
import { createGlobe, globeHTML } from '../globe.js';

let A, D, app, root, timer, showLabels = true, tab = 'planetes';
let stopGlobe = () => {};
export async function mount(el, ctx) {
  app = ctx; root = el; [A, D] = await Promise.all([astro(), skyData()]);
  el.innerHTML = '<div class="wrap"><div class="row" style="margin-bottom:12px"><h1 style="margin:0">Planètes et Lune</h1><span class="spacer"></span><div id="plTabs"></div></div><div id="plBody"></div></div>';
  $('#plTabs', el).append(seg([['planetes', 'Planètes'], ['lune', 'Lune']], tab, v => { tab = v; render(); }));
  app.on('location', () => render());
  render();
}
export function onShow(p) { if (p?.tab) { tab = p.tab; render(); } start(); }
export function onHide() { clearInterval(timer); stopGlobe(); stopGlobe = () => {}; }
function start() { clearInterval(timer); timer = setInterval(() => { if (tab === 'planetes') updateLive(); }, 5000); }

function render() { tab === 'planetes' ? renderPlanets() : renderMoonView(); start(); }
const obs = () => observerOf(A, app.state.loc);
const AU = 149597870.7;

function planetData(p, date) {
  const o = obs(); const b = A.Body[p];
  const h = altAz(A, b, date, o); const il = A.Illumination(b, date);
  const km = h.dist * AU; const size = 206265 * BODIES[p].diam / km;
  const con = A.Constellation(h.ra, h.dec);
  const start = new Date(+date - 12 * 3600e3);
  const rise = A.SearchRiseSet(b, o, +1, start, 1.2), set = A.SearchRiseSet(b, o, -1, start, 1.2), tr = A.SearchHourAngle(b, o, 0, start, +1);
  const el = A.Elongation(b, date);
  return { p, alt: h.alt, az: h.az, mag: il.mag, frac: il.phase_fraction, km, size, con: D.consFr[con.symbol] || con.name, rise: rise?.date, set: set?.date, transit: tr?.time.date, transitAlt: tr?.hor.altitude, elong: el.elongation, vis: el.visibility };
}

function planetIcon(p, frac) {
  const c = BODIES[p].color;
  return '<svg viewBox="-30 -30 60 60" width="54" height="54" aria-hidden="true"><defs><radialGradient id="g' + p + '" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".4" stop-color="' + c + '"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient></defs>' +
    (p === 'Saturn' ? '<ellipse cx="0" cy="0" rx="27" ry="8" fill="none" stroke="' + c + '" stroke-width="3" opacity=".8" transform="rotate(-18)"/>' : '') +
    '<circle r="' + (p === 'Jupiter' || p === 'Saturn' ? 16 : p === 'Mercury' ? 9 : 12) + '" fill="url(#g' + p + ')"/>' +
    (p === 'Jupiter' ? '<path d="M-15 -4h30M-15 4h30" stroke="#a07850" stroke-width="2" opacity=".6"/>' : '') + '</svg>';
}

function renderPlanets() {
  const now = new Date(); const tz = app.tz();
  const rows = PLANETS.map(p => planetData(p, now));
  $('#plBody', root).innerHTML = '<p class="muted small">Positions calculées en direct pour ' + esc(app.state.loc.name || 'votre lieu') + ' avec astronomy-engine (précision de l’ordre de la minute d’arc). Touchez une planète pour sa fiche.</p><div class="grid cols2" id="plGrid">' +
    rows.map(r => '<article class="card fade-in" data-p="' + r.p + '" style="cursor:pointer"><div class="row" style="flex-wrap:nowrap">' + planetIcon(r.p, r.frac) + '<div style="flex:1;min-width:0"><h2 style="margin:0">' + frName(r.p) + '</h2><div class="small muted">Constellation : ' + esc(r.con) + '</div></div><div style="text-align:right"><div class="num live-alt" style="font-size:1.3rem;font-weight:700">' + fmtDeg(r.alt, 1) + '</div><div class="small muted live-az">' + (r.alt > 0 ? 'au ' + cardinal(r.az, true) : 'sous l’horizon') + '</div></div></div>' +
    '<div class="stats" style="margin-top:12px"><div class="stat"><div class="k">Lever</div><div class="v">' + fmtTime(r.rise, tz) + '</div></div><div class="stat"><div class="k">Culmination</div><div class="v">' + fmtTime(r.transit, tz) + '</div></div><div class="stat"><div class="k">Coucher</div><div class="v">' + fmtTime(r.set, tz) + '</div></div><div class="stat"><div class="k">Magnitude</div><div class="v">' + fmtMag(r.mag) + '</div></div><div class="stat"><div class="k">Taille apparente</div><div class="v">' + fmtNum(r.size, 1) + '″</div></div><div class="stat"><div class="k">Distance</div><div class="v" style="font-size:1rem">' + fmtDistanceKm(r.km) + '</div></div><div class="stat"><div class="k">Éclairée</div><div class="v">' + fmtNum(r.frac * 100, 0) + ' %</div></div><div class="stat"><div class="k">Écart au Soleil</div><div class="v">' + fmtDeg(r.elong) + '</div></div></div>' +
    (r.elong < 12 ? '<p class="small tip" style="margin-top:10px">Trop proche du Soleil pour être observée actuellement.</p>' : '') + '</article>').join('') + '</div>';
  root.querySelectorAll('[data-p]').forEach(c => c.onclick = () => details(c.dataset.p));
}
function updateLive() {
  const now = new Date(); const o = obs();
  root.querySelectorAll('[data-p]').forEach(c => { const h = altAz(A, A.Body[c.dataset.p], now, o); c.querySelector('.live-alt').textContent = fmtDeg(h.alt, 1); c.querySelector('.live-az').textContent = h.alt > 0 ? 'au ' + cardinal(h.az, true) : 'sous l’horizon'; });
}
function details(p) {
  stopGlobe();
  const r = planetData(p, new Date()); const b = BODIES[p]; const v = PLANET_VIEW[p]; const tz = app.tz();
  const body = openSheet(frName(p), globeHTML(p) + '<p>' + esc(b.facts) + '</p><dl class="kv"><dt>Diamètre</dt><dd>' + fmtNum(b.diam, 0) + ' km</dd><dt>Distance au Soleil</dt><dd>' + fmtNum(b.a, 2) + ' UA (moyenne)</dd><dt>Année</dt><dd>' + (b.period > 1000 ? fmtNum(b.period / 365.25, 1) + ' ans' : fmtNum(b.period, 1) + ' jours') + '</dd><dt>Jour</dt><dd>' + esc(b.day) + '</dd><dt>Lunes connues</dt><dd>' + b.moons + '</dd><dt>Distance actuelle</dt><dd>' + fmtDistanceKm(r.km) + '</dd><dt>Lumière</dt><dd>met ' + fmtNum(r.km / 299792.458 / 60, 1) + ' min à nous parvenir</dd><dt>Ce soir</dt><dd>' + (r.elong < 12 ? 'perdue dans l’éclat du Soleil' : (r.vis === 'morning' ? 'visible le matin' : 'visible le soir')) + ' · culmine à ' + fmtTime(r.transit, tz) + ' (' + fmtDeg(r.transitAlt) + ')</dd></dl>' +
    '<h3>Ce que vous verrez vraiment</h3><dl class="kv"><dt>👁 Œil nu</dt><dd>' + esc(v.oeil) + '</dd><dt>🔭 Jumelles</dt><dd>' + esc(v.jumelles) + '</dd><dt>🔭 Télescope</dt><dd>' + esc(v.telescope) + '</dd></dl><div class="row" style="margin-top:12px"><button class="btn primary" id="toSky">Voir dans le ciel</button><button class="btn" id="to3d">Voir en 3D</button></div>', () => { stopGlobe(); stopGlobe = () => {}; });
  const gc = body.querySelector('[data-globe]'); if (gc) createGlobe(gc, p).then(stop => { stopGlobe = stop; });
  body.querySelector('#toSky').onclick = () => { document.querySelector('#sheetClose').click(); app.go('ciel', { target: { kind: 'body', id: p } }); };
  body.querySelector('#to3d').onclick = () => { document.querySelector('#sheetClose').click(); app.go('systeme', { focus: p }); };
}

/* ---------- Lune ---------- */
function moonInfo(date) {
  const o = obs(); const h = altAz(A, A.Body.Moon, date, o); const il = A.Illumination(A.Body.Moon, date);
  const sun = A.Equator(A.Body.Sun, date, o, true, true); const lib = A.Libration(date);
  const chi = brightLimbPA(h.ra * 15, h.dec, sun.ra * 15, sun.dec);
  return { h, il, lib, chi, angle: A.MoonPhase(date), age: moonAge(A, date), km: lib.dist_km, diam: lib.diam_deg * 60 };
}
function renderMoonView() {
  const now = new Date(); const tz = app.tz(); const m = moonInfo(now); const o = obs();
  const start = new Date(+now - 12 * 3600e3);
  const rise = A.SearchRiseSet(A.Body.Moon, o, +1, start, 1.2), set = A.SearchRiseSet(A.Body.Moon, o, -1, start, 1.2);
  const q = []; let mq = A.SearchMoonQuarter(new Date(+now - 2 * 86400e3)); for (let i = 0; i < 8; i++) { q.push(mq); mq = A.NextMoonQuarter(mq); }
  $('#plBody', root).innerHTML = '<div class="grid cols2"><section class="card hero" style="text-align:center"><div style="position:relative;display:inline-block"><canvas class="moon-canvas" id="bigMoon" role="img" aria-label="Rendu de la Lune actuelle"></canvas><svg id="moonLabels" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible"></svg></div>' +
    '<h2 style="justify-content:center">' + esc(phaseName(m.angle)) + '</h2><div class="muted">Éclairée à ' + fmtNum(m.il.phase_fraction * 100, 1) + ' % · âge ' + fmtNum(m.age, 1) + ' jours</div><div class="row" style="justify-content:center;margin-top:10px"><label class="small" style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" id="lblTog" style="width:20px;min-height:20px"' + (showLabels ? ' checked' : '') + '> Afficher les mers et cratères</label></div><p class="tiny dim">Rendu calculé : phase, orientation du limbe éclairé et libration réelles ; relief stylisé. Nord en haut, comme à l’œil nu depuis l’hémisphère Nord.</p></section>' +
    '<section class="card"><h2>Données en direct</h2><dl class="kv"><dt>Hauteur</dt><dd>' + fmtDeg(m.h.alt, 1) + ' · ' + cardinal(m.h.az, true) + '</dd><dt>Lever</dt><dd>' + fmtTime(rise?.date, tz) + '</dd><dt>Coucher</dt><dd>' + fmtTime(set?.date, tz) + '</dd><dt>Distance</dt><dd>' + fmtNum(m.km, 0) + ' km</dd><dt>Diamètre apparent</dt><dd>' + fmtNum(m.diam, 1) + '′</dd><dt>Magnitude</dt><dd>' + fmtMag(m.il.mag) + '</dd><dt>Libration</dt><dd>' + fmtNum(m.lib.elon, 1) + '° en longitude, ' + fmtNum(m.lib.elat, 1) + '° en latitude</dd></dl><p class="small muted">La libration est le léger balancement apparent de la Lune : au fil du mois, on voit environ 59 % de sa surface.</p>' +
    '<h3>Prochaines phases</h3><div class="list">' + q.filter(x => +x.time.date > +now - 86400e3).slice(0, 5).map(x => '<div class="item" style="cursor:default"><span class="ic">' + ['🌑', '🌓', '🌕', '🌗'][x.quarter] + '</span><span class="main"><span class="t">' + QUARTERS[x.quarter] + '</span><span class="s">' + esc(fmtDate(x.time.date, tz)) + '</span></span><span class="r">' + fmtTime(x.time.date, tz) + '</span></div>').join('') + '</div></section></div>' +
    '<section class="card globe-card" style="text-align:center;margin-top:14px"><h2 style="justify-content:center">La Lune en 3D</h2>' + globeHTML('Moon') + '</section>' +
    '<section class="card"><h2>Calendrier lunaire de ' + esc(fmtDate(now, tz, { month: 'long', year: 'numeric' })) + '</h2><div class="cal" id="moonCal"></div><p class="tiny dim">Aspect de la Lune chaque soir à 22 h.</p></section>' +
    '<section class="card"><h2>Les mers lunaires pour débuter</h2><p class="small">Les taches sombres visibles à l’œil nu sont d’immenses plaines de lave solidifiée, appelées « mers » par les premiers observateurs. Le meilleur moment pour observer le relief n’est pas la pleine Lune mais les jours autour des quartiers, quand les ombres sont longues près du terminateur.</p><div class="list">' + MOON_LABELS.filter(x => x[3]).map(x => '<div class="item" style="cursor:default"><span class="ic">🌕</span><span class="main"><span class="t">' + esc(x[0]) + '</span><span class="s">' + esc(x[3]) + '</span></span></div>').join('') + '</div></section>';
  const c = $('#bigMoon', root); const size = Math.round(Math.min(300, window.innerWidth * 0.78) * Math.min(2, devicePixelRatio || 1));
  requestAnimationFrame(() => { renderMoon(size, { phaseAngle: m.il.phase_angle, chi: m.chi, elon: m.lib.elon, elat: m.lib.elat, earthshine: 0.07 }, c); drawLabels(m); drawCalendar(); });
  stopGlobe(); const mg = root.querySelector('[data-globe]'); if (mg) createGlobe(mg, 'Moon').then(stop => { stopGlobe = stop; });
  $('#lblTog', root).onchange = e => { showLabels = e.target.checked; drawLabels(m); };
}
function drawLabels(m) {
  const svg = $('#moonLabels', root); if (!svg) return; if (!showLabels) { svg.innerHTML = ''; return; }
  const c = $('#bigMoon', root); const R = c.clientWidth / 2;
  svg.innerHTML = MOON_LABELS.map(([n, la, lo]) => { const p = moonXY(la, lo, m.lib.elon, m.lib.elat); if (!p) return ''; const x = R + p.x * R * 0.985, y = R - p.y * R * 0.985; return '<circle cx="' + x + '" cy="' + y + '" r="2" fill="#ffcf6b"/><text x="' + (x + 4) + '" y="' + (y - 3) + '" fill="#ffe7a8" font-size="10" style="paint-order:stroke;stroke:#000;stroke-width:2.5px">' + esc(n.replace('Mer de la ', '').replace('Mer des ', '').replace('Mer du ', '').replace('Océan des ', 'Océan ')) + '</text>'; }).join('');
}
function drawCalendar() {
  const tz = app.tz(); const now = new Date(); const { date } = localParts(now, tz); const [y, mo] = date.split('-').map(Number);
  const first = zonedToDate(y + '-' + String(mo).padStart(2, '0') + '-01', '22:00', tz);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const dow = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;
  const el = $('#moonCal', root);
  el.innerHTML = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map(d => '<div class="h">' + d + '</div>').join('') + '<div></div>'.repeat(dow) +
    Array.from({ length: days }, (_, i) => '<div class="d' + (i + 1 === +date.slice(8) ? ' today' : '') + '"><div>' + (i + 1) + '</div><canvas data-d="' + i + '" width="52" height="52"></canvas></div>').join('');
  el.querySelectorAll('canvas').forEach(cv => { const d = new Date(+first + (+cv.dataset.d) * 86400e3); const il = A.Illumination(A.Body.Moon, d); const waxing = A.MoonPhase(d) < 180; renderMoon(52, { phaseAngle: il.phase_angle, chi: waxing ? 270 : 90, earthshine: 0.1 }, cv); cv.title = fmtNum(il.phase_fraction * 100, 0) + ' %'; });
}

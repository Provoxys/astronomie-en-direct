// Événements des 12 prochains mois, calculés avec astronomy-engine.
import { astro } from '../lib.js';
import { loadJSON } from '../data.js';
import { generateEvents } from '../core/events.js';
import { makeICS } from '../core/ics.js';
import { fmtTime, fmtDate, capitalize } from '../core/format.js';
import { $, esc, download, toast, seg } from '../ui.js';
import * as notify from '../notify.js';

let A, app, root, list = [], filter = 'tous', key = '';
const FILTERS = [['tous', 'Tout'], ['lune', 'Lune'], ['eclipse', 'Éclipses'], ['meteores', 'Étoiles filantes'], ['planetes', 'Planètes'], ['saison', 'Saisons']];
const match = (e, f) => f === 'tous' || (f === 'lune' && (e.type === 'lune' || e.type === 'superlune')) || (f === 'planetes' && ['opposition', 'elongation', 'conjonction'].includes(e.type)) || e.type === f;

export async function mount(el, ctx) {
  app = ctx; root = el; A = await astro();
  el.innerHTML = '<div class="wrap"><div class="row"><h1 style="margin:0">Événements</h1><span class="spacer"></span><button class="btn small" id="evIcs">📅 Exporter la sélection</button></div><p class="small muted">Les 12 prochains mois, calculés pour votre lieu : phases de la Lune, éclipses, étoiles filantes, oppositions, élongations, rapprochements, équinoxes et solstices.</p><div class="view-tabs" id="evF"></div><div id="evList"><div class="skeleton" style="height:300px"></div></div></div>';
  $('#evF', el).append(seg(FILTERS, filter, v => { filter = v; renderList(); }));
  $('#evIcs', el).onclick = () => { const sel = list.filter(e => match(e, filter)); download('evenements-astronomiques.ics', makeICS(sel.map(toIcs)), 'text/calendar'); toast(sel.length + ' événements exportés'); };
  app.on('location', () => compute());
  await compute();
}
export function onShow() { const k = keyOf(); if (k !== key) compute(); }
const keyOf = () => { const L = app.state.loc; return L.lat.toFixed(2) + ',' + L.lon.toFixed(2) + ',' + new Date().toISOString().slice(0, 10); };

async function compute() {
  key = keyOf(); const L = app.state.loc;
  $('#evList', root).innerHTML = '<div class="skeleton" style="height:300px"></div>';
  const showers = await loadJSON('meteors');
  await new Promise(r => setTimeout(r, 30));
  const t = performance.now();
  list = generateEvents(A, { start: new Date(Date.now() - 86400e3), days: 366, lat: L.lat, lon: L.lon, elev: L.elev || 0, showers });
  list = list.filter(e => +e.date > Date.now() - 6 * 3600e3);
  console.debug('événements calculés en', Math.round(performance.now() - t), 'ms');
  renderList();
}
function toIcs(e) { return { uid: e.id + '@astronomie-en-direct', start: e.date, end: new Date(+e.date + (e.type === 'meteores' ? 4 : 1) * 3600e3), title: e.icon + ' ' + e.title, description: e.desc || e.title, location: app.state.loc.name, alarmMinutes: e.type === 'eclipse' || e.type === 'meteores' ? 120 : 60 }; }
function renderList() {
  const tz = app.tz(); const sel = list.filter(e => match(e, filter));
  let html = '', month = '';
  sel.forEach((e, i) => {
    const m = capitalize(fmtDate(e.date, tz, { month: 'long', year: 'numeric' }));
    if (m !== month) { html += '<h2 style="margin:18px 0 8px">' + esc(m) + '</h2>'; month = m; }
    const badge = e.visible === true ? '<span class="badge good">Visible chez vous</span>' : e.visible === false ? '<span class="badge bad">Non visible ici</span>' : '';
    const night = e.type !== 'saison' && e.type !== 'lune' && e.sunAlt > -6 && e.type !== 'eclipse' ? '<span class="badge">en journée ici</span>' : '';
    html += '<article class="card fade-in" style="padding:12px 14px;margin-bottom:8px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div class="ic" style="font-size:1.6rem;width:40px;text-align:center">' + e.icon + '</div><div style="flex:1;min-width:0"><div class="small muted">' + esc(capitalize(fmtDate(e.date, tz, { weekday: 'long', day: 'numeric', month: 'long' }))) + ' · ' + fmtTime(e.date, tz) + '</div><div style="font-weight:700">' + esc(e.title) + '</div>' + (e.desc ? '<div class="small muted" style="margin-top:4px">' + esc(e.desc) + '</div>' : '') + '<div class="row" style="margin-top:6px;gap:6px">' + badge + night + '</div></div><div style="display:flex;flex-direction:column;gap:6px"><button class="pill" data-ics="' + i + '" aria-label="Ajouter à l’agenda" title="Ajouter à l’agenda">📅</button><button class="pill" data-rem="' + i + '" aria-label="Me rappeler" title="Me rappeler">🔔</button></div></div></article>';
  });
  $('#evList', root).innerHTML = html || '<div class="empty">Aucun événement.</div>';
  $('#evList', root).querySelectorAll('[data-ics]').forEach(b => b.onclick = () => { const e = sel[+b.dataset.ics]; download(e.type + '-' + e.date.toISOString().slice(0, 10) + '.ics', makeICS([toIcs(e)]), 'text/calendar'); toast('Fichier agenda téléchargé'); });
  $('#evList', root).querySelectorAll('[data-rem]').forEach(b => b.onclick = async () => { const e = sel[+b.dataset.rem]; const at = new Date(+e.date - (e.type === 'eclipse' || e.type === 'meteores' ? 2 : 1) * 3600e3); if (+at < Date.now()) { toast('C’est imminent !'); return; } if (await notify.add({ id: e.id, at, title: e.icon + ' ' + e.title, body: fmtDate(e.date, app.tz(), { weekday: 'long', day: 'numeric', month: 'long' }) + ' à ' + fmtTime(e.date, app.tz()) })) toast('Rappel enregistré (pensez aussi à l’agenda pour les dates lointaines)'); });
}

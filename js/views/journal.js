// Journal d'observation (localStorage) avec export / import JSON.
import { objectList } from '../objects.js';
import { getWeather, hourAt } from '../weather.js';
import { astro } from '../lib.js';
import { localParts, zonedToDate, fmtDate, fmtNum } from '../core/format.js';
import { $, esc, toast, download } from '../ui.js';
import { BODIES, PLANETS } from '../core/bodies.js';
import { validateEntries, exportJournal, mergeEntries } from '../core/journal.js';

const KEY = 'astro.journal';
let app, root, A, editing = null;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const save = l => localStorage.setItem(KEY, JSON.stringify(l));
export async function mount(el, ctx) {
  app = ctx; root = el; A = await astro();
  const { all } = await objectList();
  const names = [...PLANETS.map(p => BODIES[p].fr), 'Lune', 'Soleil (avec filtre)', 'ISS', ...all.map(o => o.name)];
  el.innerHTML = '<div class="wrap"><h1>Journal d’observation</h1><p class="small muted">Vos observations restent sur cet appareil. Exportez-les régulièrement pour les sauvegarder.</p><div class="stats" id="jStats" style="margin-bottom:14px"></div>' +
    '<section class="card"><h2 id="jFormT">Nouvelle observation</h2><form id="jForm" autocomplete="off"><div class="row"><div style="flex:1;min-width:140px"><label for="jDate">Date</label><input type="date" id="jDate" required></div><div style="flex:1;min-width:110px"><label for="jTime">Heure</label><input type="time" id="jTime"></div></div>' +
    '<label for="jLieu">Lieu</label><input id="jLieu">' +
    '<label for="jObj">Objet observé</label><input id="jObj" list="jObjList" required placeholder="Ex. : M42 — Grande nébuleuse d’Orion"><datalist id="jObjList">' + names.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
    '<label for="jInst">Instrument</label><input id="jInst" list="jInstList" placeholder="Ex. : Dobson 200 mm, oculaire 25 mm"><datalist id="jInstList"><option value="Œil nu"><option value="Jumelles 10×50"><option value="Lunette 80 mm"><option value="Dobson 200 mm"></datalist>' +
    '<label for="jCond">Conditions</label><div class="row" style="flex-wrap:nowrap"><input id="jCond" placeholder="Remplies automatiquement avec la météo"><button type="button" class="btn small" id="jAuto" title="Remplir avec la météo">☁️ Auto</button></div>' +
    '<label for="jNotes">Notes</label><textarea id="jNotes" rows="3" placeholder="Ce que vous avez vu, dessin, impressions…"></textarea>' +
    '<label>Appréciation</label><div class="stars-rating" id="jRate" role="radiogroup" aria-label="Note sur 5">' + [1, 2, 3, 4, 5].map(i => '<button type="button" data-v="' + i + '" aria-label="' + i + ' sur 5">★</button>').join('') + '</div>' +
    '<div class="row" style="margin-top:12px"><button class="btn primary" type="submit" id="jSave">Enregistrer</button><button class="btn ghost" type="button" id="jCancel" hidden>Annuler</button></div></form></section>' +
    '<section class="card"><div class="row"><h2 style="margin:0">Mes observations</h2><span class="spacer"></span><button class="btn small" id="jExp">⤓ Exporter (JSON)</button><label class="btn small" style="margin:0;color:var(--text)">⤒ Importer<input type="file" id="jImp" accept="application/json,.json" hidden></label></div><div class="list" id="jList" style="margin-top:10px"></div></section></div>';
  let rating = 0; const setRate = v => { setRateFn = setRate; rating = v; root.querySelectorAll('#jRate button').forEach(b => b.classList.toggle('on', +b.dataset.v <= v)); };
  root.querySelectorAll('#jRate button').forEach(b => b.onclick = () => setRate(+b.dataset.v));
  const reset = (obj) => { const p = localParts(new Date(), app.tz()); $('#jDate', el).value = p.date; $('#jTime', el).value = p.time; $('#jLieu', el).value = app.state.loc.name || ''; $('#jObj', el).value = obj || ''; $('#jInst', el).value = ['Œil nu', 'Jumelles 10×50', ''][app.state.level] || ''; $('#jNotes', el).value = ''; $('#jCond', el).value = ''; setRate(0); editing = null; $('#jFormT', el).textContent = 'Nouvelle observation'; $('#jCancel', el).hidden = true; autoCond(); };
  this_reset = reset;
  $('#jAuto', el).onclick = () => autoCond(true);
  $('#jCancel', el).onclick = () => reset();
  $('#jForm', el).onsubmit = e => {
    e.preventDefault(); const l = load();
    const entry = { id: editing || crypto.randomUUID(), date: $('#jDate', el).value, heure: $('#jTime', el).value, lieu: $('#jLieu', el).value.trim(), objet: $('#jObj', el).value.trim(), instrument: $('#jInst', el).value.trim(), conditions: $('#jCond', el).value.trim(), notes: $('#jNotes', el).value.trim(), note: rating };
    if (!entry.objet) { toast('Indiquez l’objet observé'); return; }
    const i = l.findIndex(x => x.id === entry.id); if (i >= 0) l[i] = entry; else l.unshift(entry);
    save(l); toast(editing ? 'Observation modifiée' : 'Observation enregistrée'); reset(); renderList();
  };
  $('#jExp', el).onclick = () => { const l = load(); download('journal-astronomie-' + localParts(new Date(), app.tz()).date + '.json', JSON.stringify(exportJournal(l), null, 2), 'application/json'); toast(l.length + ' observations exportées'); };
  $('#jImp', el).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const data = validateEntries(JSON.parse(await f.text())); const { list: l, added: n } = mergeEntries(load(), data); save(l); renderList(); toast(n + ' observation' + (n > 1 ? 's' : '') + ' importée' + (n > 1 ? 's' : '')); } catch (err) { toast('Import impossible : ' + err.message); } e.target.value = ''; };
  reset(); renderList();
}
let this_reset = null, setRateFn = () => {};
export function onShow(p) { if (p?.object && this_reset) { this_reset(p.object); $('#jObj', root).focus(); } }

async function autoCond(explicit) {
  const el = root; const L = app.state.loc;
  try {
    const d = zonedToDate($('#jDate', el).value, $('#jTime', el).value || '22:00', app.tz());
    const w = await getWeather(L); const h = hourAt(w, d);
    const moon = A.Illumination(A.Body.Moon, d).phase_fraction;
    if (!h) { if (explicit) toast('Pas de prévision météo pour cette heure.'); $('#jCond', el).value = 'Lune éclairée à ' + Math.round(moon * 100) + ' %'; return; }
    $('#jCond', el).value = 'Nuages ' + h.cloud + ' %, humidité ' + h.humidity + ' %, vent ' + fmtNum(h.wind, 0) + ' km/h, ' + fmtNum(h.temp, 0) + ' °C, Lune éclairée à ' + Math.round(moon * 100) + ' %';
  } catch { if (explicit) toast('Météo indisponible'); }
}
function renderList() {
  const l = load(); const el = $('#jList', root);
  const uniq = new Set(l.map(x => x.objet.toLowerCase())); const mess = new Set(l.map(x => (x.objet.match(/^M(\d{1,3})\b/) || [])[1]).filter(Boolean));
  $('#jStats', root).innerHTML = '<div class="stat"><div class="k">Observations</div><div class="v">' + l.length + '</div></div><div class="stat"><div class="k">Objets différents</div><div class="v">' + uniq.size + '</div></div><div class="stat"><div class="k">Messier observés</div><div class="v">' + mess.size + ' / 110</div></div><div class="stat"><div class="k">Nuits</div><div class="v">' + new Set(l.map(x => x.date)).size + '</div></div>';
  el.innerHTML = l.length ? l.map(x => '<div class="item" style="cursor:default;align-items:flex-start"><span class="ic">🔭</span><span class="main"><span class="t">' + esc(x.objet) + '</span><span class="s">' + esc(fmtDate(new Date(x.date + 'T12:00:00'), 'UTC', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (x.heure ? ' · ' + x.heure.replace(':', ' h ') : '') + (x.lieu ? ' · ' + x.lieu : '')) + '</span>' + (x.instrument ? '<span class="s">🔭 ' + esc(x.instrument) + '</span>' : '') + (x.conditions ? '<span class="s">☁️ ' + esc(x.conditions) + '</span>' : '') + (x.notes ? '<span class="s" style="color:var(--text);white-space:pre-wrap">' + esc(x.notes) + '</span>' : '') + '<span class="s" style="color:var(--accent)">' + '★'.repeat(x.note || 0) + '</span></span><span style="display:flex;flex-direction:column;gap:6px"><button class="pill" data-e="' + esc(x.id) + '" aria-label="Modifier">✎</button><button class="pill" data-d="' + esc(x.id) + '" aria-label="Supprimer">🗑</button></span></div>').join('') : '<div class="empty">Aucune observation pour l’instant. Votre première est peut-être pour ce soir !</div>';
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { if (!confirm('Supprimer cette observation ?')) return; save(load().filter(x => x.id !== b.dataset.d)); renderList(); toast('Observation supprimée'); });
  el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const x = load().find(y => y.id === b.dataset.e); if (!x) return; editing = x.id; $('#jDate', root).value = x.date; $('#jTime', root).value = x.heure; $('#jLieu', root).value = x.lieu; $('#jObj', root).value = x.objet; $('#jInst', root).value = x.instrument; $('#jCond', root).value = x.conditions; $('#jNotes', root).value = x.notes; setRateFn(x.note || 0); $('#jFormT', root).textContent = 'Modifier l’observation'; $('#jCancel', root).hidden = false; root.querySelector('#jForm').scrollIntoView({ behavior: 'smooth' }); });
}

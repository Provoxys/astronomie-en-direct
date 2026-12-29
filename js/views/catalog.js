// Catalogue : objets Messier et étoiles brillantes, recherche et filtres.
import { astro } from '../lib.js';
import { objectList, bestInWindow, altNow, FAMOUS } from '../objects.js';
import { computeNight } from '../core/night.js';
import { filterCatalog, sortCatalog, equipmentLevel, EQUIPMENT, difficulty, whatYouSee, HOPS, computeStarHop } from '../core/catalog.js';
import { fmtTime, fmtMag, fmtDeg, fmtNum, cardinal, fmtRA, fmtDec } from '../core/format.js';
import { $, esc, openSheet } from '../ui.js';

let A, app, root, items = [], stars = [], f = { query: '', kind: 'tous', cat: 'tous', con: 'toutes', maxMag: 12, visibleTonight: false, sort: 'mag' };
export async function mount(el, ctx) {
  app = ctx; root = el; A = await astro();
  const O = await objectList(); stars = O.D.named;
  items = O.all.map(o => ({ ...o }));
  const cons = [...new Map(items.map(o => [o.con, o.conFr])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  el.innerHTML = '<div class="wrap"><h1>Catalogue</h1><p class="small muted">Les 110 objets de Messier et les étoiles brillantes, avec leur position en direct, le meilleur moment pour les voir cette nuit et comment les trouver.</p>' +
    '<section class="card" style="padding:12px"><input id="cq" type="search" placeholder="Rechercher : M31, Orion, nébuleuse, Véga…" aria-label="Rechercher dans le catalogue">' +
    '<div class="row" style="margin-top:10px;gap:8px"><select id="ck" class="cat-sel" aria-label="Type d’objet" style="flex:1;min-width:130px"><option value="tous">Tous les objets</option><option value="messier">Objets Messier</option><option value="star">Étoiles</option></select>' +
    '<select id="cc" class="cat-sel" aria-label="Catégorie" style="flex:1;min-width:130px"><option value="tous">Toutes catégories</option><option value="galaxie">Galaxies</option><option value="nebuleuse">Nébuleuses</option><option value="amas">Amas</option><option value="etoile">Étoiles</option></select>' +
    '<select id="ccon" aria-label="Constellation" style="flex:1;min-width:150px"><option value="toutes">Toutes les constellations</option>' + cons.map(([k, v]) => '<option value="' + esc(k) + '">' + esc(v) + '</option>').join('') + '</select></div>' +
    '<div class="row" style="margin-top:10px;gap:14px"><label style="margin:0;flex:1;min-width:180px">Magnitude max : <strong id="cmv">12</strong><input id="cm" type="range" min="1" max="12" step="0.5" value="12" style="padding:0;min-height:30px"></label>' +
    '<label style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" id="cv" style="width:22px;min-height:22px"> Visible ce soir</label>' +
    '<select id="cs" aria-label="Trier" style="width:auto"><option value="mag">Trier par éclat</option><option value="alt">Hauteur actuelle</option><option value="best">Hauteur max cette nuit</option><option value="nom">Numéro / nom</option></select></div></section>' +
    '<p class="small muted" id="ccount"></p><div class="list" id="clist"></div></div>';
  const upd = () => { f.query = $('#cq', el).value; f.kind = $('#ck', el).value; f.cat = $('#cc', el).value; f.con = $('#ccon', el).value; f.maxMag = +$('#cm', el).value; f.visibleTonight = $('#cv', el).checked; f.sort = $('#cs', el).value; $('#cmv', el).textContent = fmtNum(f.maxMag, 1); renderList(); };
  ['#cq', '#ck', '#cc', '#ccon', '#cm', '#cv', '#cs'].forEach(s => $(s, el).addEventListener('input', upd));
  app.on('location', () => { computeVisibility(); renderList(); });
  computeVisibility(); renderList();
}
export function onShow() { computeVisibility(); renderList(); }
let night = null;
function computeVisibility() {
  const L = app.state.loc; const now = new Date(); night = computeNight(A, now, L, app.tz());
  const t0 = night.nauticalDusk || night.civilDusk || night.sunset || night.start, t1 = night.nauticalDawn || night.civilDawn || night.sunrise || night.end;
  items.forEach((o, i) => { const h = altNow(o, L.lat, L.lon, now); o.altNow = h.alt; o.azNow = h.az; const b = bestInWindow(o, L.lat, L.lon, t0, t1); o.maxAltTonight = b.alt; o.bestTime = b.time; o.bestAz = b.az; o.visibleTonight = b.alt > 20; o.sortKey = o.kind === 'messier' ? +o.id.slice(1) : 1000 + i; });
}
function renderList() {
  const tz = app.tz(); const res = sortCatalog(filterCatalog(items, f), f.sort);
  $('#ccount', root).textContent = res.length + ' objet' + (res.length > 1 ? 's' : '');
  $('#clist', root).innerHTML = res.slice(0, 200).map((o, i) => { const icon = o.kind === 'star' ? '★' : o.cat === 'galaxie' ? '🌀' : o.cat === 'nebuleuse' ? '☁️' : '✨'; const d = difficulty(o);
    return '<button class="item" data-id="' + esc(o.id) + '"><span class="ic">' + icon + '</span><span class="main"><span class="t">' + esc(o.name) + '</span><span class="s">' + esc(o.type + ' · ' + o.conFr + ' · mag. ' + fmtMag(o.mag)) + '</span><span class="s"><span class="badge">' + EQUIPMENT[equipmentLevel(o)] + '</span> <span class="badge ' + (d.level <= 2 ? 'good' : d.level === 3 ? 'gold' : 'bad') + '">' + d.label + '</span>' + (FAMOUS.has(o.id) ? ' <span class="badge gold">Incontournable</span>' : '') + '</span></span><span class="r">' + (o.altNow > 0 ? fmtDeg(o.altNow) + ' ' + cardinal(o.azNow) : 'couché') + '<br><span class="tiny">' + (o.visibleTonight ? 'au mieux ' + fmtTime(o.bestTime, tz) : 'pas cette nuit') + '</span></span></button>'; }).join('') || '<div class="empty">Aucun objet ne correspond.</div>';
  $('#clist', root).querySelectorAll('button').forEach(b => b.onclick = () => details(items.find(o => o.id === b.dataset.id)));
}
function details(o) {
  const tz = app.tz(); const v = o.kind === 'star' ? starView(o) : whatYouSee(o);
  const hop = HOPS[o.id] || (o.kind === 'star' && o.mag < 1.6 ? null : computeStarHop(o, stars.filter(s => s.mag <= 2.6))?.steps);
  const d = difficulty(o);
  const body = openSheet(o.name, '<p class="muted">' + esc(o.type + ' · ' + o.conFr) + '</p>' + (o.desc ? '<p>' + esc(o.desc) + '</p>' : '') +
    '<div class="stats"><div class="stat"><div class="k">Magnitude</div><div class="v">' + fmtMag(o.mag) + '</div></div><div class="stat"><div class="k">Maintenant</div><div class="v">' + (o.altNow > 0 ? fmtDeg(o.altNow) + ' ' + cardinal(o.azNow) : 'couché') + '</div></div><div class="stat"><div class="k">Au mieux cette nuit</div><div class="v">' + (o.visibleTonight ? fmtTime(o.bestTime, tz) + ' · ' + fmtDeg(o.maxAltTonight) : 'trop bas') + '</div></div><div class="stat"><div class="k">Instrument</div><div class="v" style="font-size:1rem">' + EQUIPMENT[equipmentLevel(o)] + '</div></div><div class="stat"><div class="k">Difficulté</div><div class="v" style="font-size:1rem">' + d.label + '</div></div>' + (o.dim ? '<div class="stat"><div class="k">Taille</div><div class="v" style="font-size:1rem">' + o.dim.map(x => fmtNum(x, 0)).join(' × ') + '′</div></div>' : '') + '</div>' +
    '<p class="small muted" style="margin-top:8px">' + (o.ngc ? esc(o.ngc) + ' · ' : '') + 'AD ' + fmtRA(o.ra / 15) + ' · Déc. ' + fmtDec(o.dec) + ' (J2000)</p>' +
    (hop ? '<h3>Comment le trouver</h3><ol class="steps">' + hop.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>' : '') +
    '<h3>Ce que vous verrez vraiment</h3><dl class="kv"><dt>👁 Œil nu</dt><dd>' + esc(v.oeil) + '</dd><dt>🔭 Jumelles</dt><dd>' + esc(v.jumelles) + '</dd><dt>🔭 Télescope</dt><dd>' + esc(v.telescope) + '</dd></dl>' +
    '<div class="row" style="margin-top:12px"><button class="btn primary" id="cSky">✦ Voir dans le ciel</button><button class="btn" id="cLog">📓 Noter une observation</button></div>');
  body.querySelector('#cSky').onclick = () => { document.querySelector('#sheetClose').click(); app.go('ciel', { target: o }); };
  body.querySelector('#cLog').onclick = () => { document.querySelector('#sheetClose').click(); app.go('journal', { object: o.name }); };
}
function starView(o) {
  return { oeil: o.mag < 4.5 ? 'Visible à l’œil nu' + (o.bv > 1.2 ? ', avec une teinte orangée nette.' : o.bv < 0.1 ? ', d’un blanc bleuté.' : '.') : 'À la limite de l’œil nu sous un ciel noir.', jumelles: 'La couleur ressort mieux ; les jumelles révèlent les étoiles faibles alentour.', telescope: o.desc || 'Un point, même au plus fort grossissement : les étoiles sont trop lointaines pour montrer un disque.' };
}

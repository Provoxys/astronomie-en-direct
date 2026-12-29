// Application : état global, lieu, navigation, mode rouge, réglages, PWA.
import { $, $$, openSheet, closeSheet, toast, esc } from './ui.js';
import { fmtTime, DEFAULT_TZ } from './core/format.js';
import * as notify from './notify.js';
import * as ambient from './ambient.js';

const VIEWS = {
  ciel: () => import('./views/sky.js'), soiree: () => import('./views/tonight.js'), planetes: () => import('./views/planets.js'),
  iss: () => import('./views/iss.js'), evenements: () => import('./views/events.js'), catalogue: () => import('./views/catalog.js'),
  systeme: () => import('./views/solar3d.js'), apprendre: () => import('./views/learn.js'), journal: () => import('./views/journal.js'), direct: () => import('./views/live.js'), defis: () => import('./views/challenges.js')
};
const TITLES = { ciel: 'Ciel en direct', soiree: 'Ce soir', planetes: 'Planètes et Lune', iss: 'ISS et satellites', evenements: 'Événements', catalogue: 'Catalogue', systeme: 'Système solaire 3D', apprendre: 'Apprendre', journal: 'Journal', direct: 'En direct', defis: 'Défis et visite guidée' };
const DEFAULT_LOC = { lat: 48.8566, lon: 2.3522, elev: 35, name: 'Paris', tz: 'Europe/Paris', source: 'défaut' };

const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const listeners = {};
export const app = {
  state: { loc: load('astro.loc', DEFAULT_LOC), level: load('astro.level', 1), red: load('astro.red', false) },
  on(evt, fn) { (listeners[evt] ||= []).push(fn); },
  emit(evt, data) { (listeners[evt] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); },
  tz() { return app.state.loc.tz || DEFAULT_TZ; },
  go(view, params) { pending[view] = params; if (location.hash !== '#' + view) location.hash = '#' + view; else show(view); },
  setLocation(loc) { app.state.loc = { ...loc, elev: loc.elev ?? 0 }; store('astro.loc', app.state.loc); renderLoc(); app.emit('location', app.state.loc); },
  setLevel(l) { app.state.level = l; store('astro.level', l); app.emit('level', l); }
};
window.__app = app;
const pending = {};
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Micro-animations au toucher et légère vibration sur les actions principales (désactivées si mouvement réduit).
const TAP_SEL = 'button, .btn, .pill, .item, .card[data-p], .card.clickable, .tabbar a, .sidenav a, .more-panel a, .seg button, summary, [role=button]';
let lastVibe = -1e9;
const HAPTIC_SEL = '.tabbar a, .tabbar button, .sidenav a, .more-panel a, .btn, .pill, .item, .card[data-p], .seg button';
document.addEventListener('pointerdown', e => {
  const t = e.target.closest?.(TAP_SEL); if (!t || reducedMotion()) return;
  t.classList.remove('tap'); void t.offsetWidth; t.classList.add('tap');
  setTimeout(() => t.classList.remove('tap'), 320);
  if (navigator.vibrate && e.target.closest(HAPTIC_SEL)) { const t0 = performance.now(); if (t0 - lastVibe > 80) { lastVibe = t0; try { navigator.vibrate(10); } catch {} } }
}, { passive: true });
const mounted = {};
let current = null;

function renderLoc() { $('#locName').textContent = app.state.loc.name || (app.state.loc.lat.toFixed(2) + ', ' + app.state.loc.lon.toFixed(2)); }

async function show(view) {
  if (!VIEWS[view]) view = 'ciel';
  $$('[data-view]').forEach(a => a.classList.toggle('active', a.dataset.view === view));
  $('#moreBtn').classList.toggle('active', !['ciel', 'soiree', 'planetes', 'iss'].includes(view));
  $('#morePanel').hidden = true; $('#moreBtn').setAttribute('aria-expanded', 'false');
  document.title = TITLES[view] + ' — Astronomie en direct';
  const order = Object.keys(TITLES);
  const dir = current && current !== view ? (order.indexOf(view) >= order.indexOf(current) ? 1 : -1) : 1;
  if (current && current !== view && mounted[current]) {
    const prev = mounted[current].el;
    prev.classList.remove('active', 'from-next', 'from-prev');
    if (!reducedMotion()) { prev.classList.remove('to-next', 'to-prev'); prev.classList.add(dir > 0 ? 'to-prev' : 'to-next'); setTimeout(() => prev.classList.remove('to-next', 'to-prev'), 300); }
    mounted[current].mod.onHide?.();
  }
  current = view;
  if (!mounted[view]) {
    const el = document.createElement('section'); el.className = 'view'; el.id = 'view-' + view; el.setAttribute('aria-label', TITLES[view]);
    el.innerHTML = '<div class="wrap"><div class="skeleton" style="height:180px"></div></div>';
    $('#views').append(el);
    mounted[view] = { el, mod: null };
    requestAnimationFrame(() => { if (!reducedMotion() && dir < 0) el.classList.add('from-prev'); else if (!reducedMotion()) el.classList.add('from-next'); el.classList.add('active'); });
    try {
      const mod = await VIEWS[view]();
      mounted[view].mod = mod; el.innerHTML = '';
      await mod.mount(el, app);
    } catch (e) {
      console.error(e);
      el.innerHTML = '<div class="wrap"><div class="card error"><h2>Module indisponible</h2><p>' + esc(e.message || String(e)) + '</p><button class="btn" onclick="location.reload()">Réessayer</button></div></div>';
      delete mounted[view]; return;
    }
  } else {
    const el = mounted[view].el;
    el.classList.remove('to-next', 'to-prev', 'from-next', 'from-prev');
    if (!reducedMotion()) { el.classList.add(dir > 0 ? 'from-next' : 'from-prev'); void el.offsetWidth; }
    el.classList.add('active');
  }
  if (current === view) mounted[view].mod?.onShow?.(pending[view]);
  delete pending[view];
}

/* Lieu */
function locationSheet() {
  const L = app.state.loc;
  const body = openSheet('Votre lieu d’observation', '<p class="muted small">Le lieu sert à calculer le ciel visible, les heures de lever et de coucher et la météo. Il reste sur votre appareil.</p>' +
    '<button class="btn primary" id="geoBtn" style="width:100%">📍 Utiliser ma position</button>' +
    '<label for="citySearch">Rechercher une ville</label><input id="citySearch" type="search" placeholder="Ex. : Lyon, Montréal, Dakar…" autocomplete="off">' +
    '<div class="list" id="cityResults" style="margin-top:8px"></div>' +
    '<details class="acc"><summary>Saisir des coordonnées</summary><div><div class="row"><div style="flex:1"><label for="latIn">Latitude (°)</label><input id="latIn" inputmode="decimal" value="' + L.lat + '"></div><div style="flex:1"><label for="lonIn">Longitude (°, est positive)</label><input id="lonIn" inputmode="decimal" value="' + L.lon + '"></div></div><button class="btn" id="coordBtn" style="margin-top:10px">Valider</button></div></details>' +
    '<p class="tiny dim">Actuellement : ' + esc(L.name || '') + ' (' + L.lat.toFixed(4) + ', ' + L.lon.toFixed(4) + ') — source : ' + esc(L.source || '') + '</p>');
  body.querySelector('#geoBtn').onclick = () => geolocate(true);
  let t;
  body.querySelector('#citySearch').oninput = (e) => {
    clearTimeout(t); const q = e.target.value.trim(); const box = body.querySelector('#cityResults');
    if (q.length < 2) { box.innerHTML = ''; return; }
    t = setTimeout(async () => {
      try {
        const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=fr&format=json&name=' + encodeURIComponent(q));
        const j = await r.json();
        box.innerHTML = (j.results || []).map((c, i) => '<button class="item" data-i="' + i + '"><span class="ic">🏙️</span><span class="main"><span class="t">' + esc(c.name) + '</span><span class="s">' + esc([c.admin1, c.country].filter(Boolean).join(', ')) + '</span></span><span class="r">' + c.latitude.toFixed(2) + ', ' + c.longitude.toFixed(2) + '</span></button>').join('') || '<div class="empty">Aucun résultat</div>';
        box.querySelectorAll('button').forEach(b => b.onclick = () => { const c = j.results[+b.dataset.i]; app.setLocation({ lat: c.latitude, lon: c.longitude, elev: c.elevation || 0, name: c.name, tz: c.timezone || DEFAULT_TZ, source: 'recherche' }); closeSheet(); toast('Lieu : ' + c.name); });
      } catch { box.innerHTML = '<div class="empty">Recherche indisponible (connexion ?)</div>'; }
    }, 300);
  };
  body.querySelector('#coordBtn').onclick = () => {
    const lat = parseFloat(body.querySelector('#latIn').value.replace(',', '.')), lon = parseFloat(body.querySelector('#lonIn').value.replace(',', '.'));
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { toast('Coordonnées invalides'); return; }
    app.setLocation({ lat, lon, elev: 0, name: lat.toFixed(3) + '°, ' + lon.toFixed(3) + '°', tz: Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TZ, source: 'coordonnées' }); closeSheet();
  };
}
function geolocate(explicit) {
  if (!('geolocation' in navigator)) { if (explicit) toast('Géolocalisation indisponible : choisissez une ville.'); return; }
  navigator.geolocation.getCurrentPosition(async p => {
    const lat = p.coords.latitude, lon = p.coords.longitude;
    const name = 'Ma position';
    app.setLocation({ lat, lon, elev: p.coords.altitude || 0, name, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TZ, source: 'GPS' });
    if (explicit) { closeSheet(); toast('Position mise à jour'); }
  }, err => { if (explicit) toast(err.code === 1 ? 'Accès refusé : choisissez une ville.' : 'Position introuvable : choisissez une ville.'); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
}

/* Réglages */
function settingsSheet() {
  const lv = app.state.level; const perm = notify.permission();
  const body = openSheet('Réglages', '<h3>Votre niveau / instrument</h3><p class="muted small">Adapte les suggestions « Que regarder ce soir ».</p><div id="lvSeg"></div>' +
    '<h3 style="margin-top:18px">Fond sonore spatial</h3><p class="muted small">Nappes lentes, bourdon doux et carillons générés en direct par votre appareil (aucun fichier audio). Désactivé par défaut.</p><div class="row"><button class="btn" id="sndToggle"></button></div><label for="sndVol">Volume : <strong id="sndVolV"></strong></label><input type="range" id="sndVol" min="0" max="100" step="1"><label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="sndChimes" style="width:22px;min-height:22px"> Carillons aléatoires et sons lors des sélections</label>' +
    '<h3 style="margin-top:18px">Rappels</h3><p class="muted small">' + (perm === 'unsupported' ? 'Ce navigateur ne gère pas les notifications. Sur iPhone, ajoutez d’abord l’application à l’écran d’accueil (iOS 16.4 ou plus). Vous pouvez toujours exporter les événements vers votre agenda (.ics), avec alarme.' : perm === 'granted' ? 'Notifications activées. Les rappels sont déclenchés par l’application : gardez-la ouverte ou récemment utilisée. Pour un rappel garanti, ajoutez aussi l’événement à votre agenda (.ics).' : 'Activez les notifications pour recevoir des rappels de passages de l’ISS et d’événements (application ouverte ou récemment utilisée). Rien n’est envoyé à un serveur.') + '</p>' +
    (perm === 'default' || perm === 'denied' ? '<button class="btn" id="notifBtn">🔔 Activer les notifications</button>' : '') +
    '<div id="remList" class="list" style="margin-top:10px"></div>' +
    '<h3 style="margin-top:18px">Installer l’application</h3><p class="muted small">Sur Android (Chrome) : menu ⋮ → « Installer l’application ». Sur iPhone (Safari) : bouton Partager → « Sur l’écran d’accueil ». Les parties statiques fonctionnent ensuite hors connexion.</p>' +
    '<p class="tiny dim">Données : astronomy-engine, satellite.js, CelesTrak, Open-Meteo, catalogues du domaine public. Aucune publicité, aucun compte, aucun pistage.</p>');
  const segEl = document.createElement('div'); segEl.className = 'seg';
  ['Œil nu', 'Jumelles', 'Télescope'].forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.className = i === lv ? 'on' : ''; b.onclick = () => { app.setLevel(i); [...segEl.children].forEach((c, j) => c.className = j === i ? 'on' : ''); toast('Niveau : ' + t); }; segEl.append(b); });
  body.querySelector('#lvSeg').append(segEl);
  const sndUI = () => { const p = ambient.getPrefs(); const t = body.querySelector('#sndToggle'); if (!t) return; t.textContent = p.enabled ? '🔊 Désactiver le fond sonore' : '🔈 Activer le fond sonore'; body.querySelector('#sndVol').value = Math.round(p.volume * 100); body.querySelector('#sndVolV').textContent = Math.round(p.volume * 100) + ' %'; body.querySelector('#sndChimes').checked = p.chimes; renderSoundBtn(); };
  sndUI();
  body.querySelector('#sndToggle').onclick = async () => { await ambient.toggle(); sndUI(); toast(ambient.getPrefs().enabled ? 'Fond sonore activé' : 'Fond sonore désactivé'); };
  body.querySelector('#sndVol').oninput = e => { ambient.setVolume(+e.target.value / 100); sndUI(); };
  body.querySelector('#sndChimes').onchange = e => ambient.setChimes(e.target.checked);
  const nb = body.querySelector('#notifBtn'); if (nb) nb.onclick = async () => { if (await notify.enable()) { toast('Notifications activées'); settingsSheet(); } };
  const rl = notify.list();
  body.querySelector('#remList').innerHTML = rl.length ? rl.map(r => '<div class="item"><span class="ic">🔔</span><span class="main"><span class="t">' + esc(r.title) + '</span><span class="s">' + new Date(r.at).toLocaleString('fr-FR', { timeZone: app.tz(), dateStyle: 'medium', timeStyle: 'short' }) + '</span></span></div>').join('') : '';
}

function renderSoundBtn() { const on = ambient.getPrefs().enabled; const b = $('#soundBtn'); if (!b) return; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); b.setAttribute('aria-label', on ? 'Désactiver le fond sonore spatial' : 'Activer le fond sonore spatial'); b.title = on ? 'Fond sonore : activé' : 'Fond sonore : désactivé'; }
function setRed(on) { app.state.red = on; store('astro.red', on); document.documentElement.classList.toggle('red', on); $('#redBtn').setAttribute('aria-pressed', String(on)); document.querySelector('meta[name=theme-color]').content = on ? '#200000' : '#060a18'; }

function init() {
  renderLoc(); setRed(app.state.red);
  $('#locBtn').onclick = locationSheet;
  $('#settingsBtn').onclick = settingsSheet;
  ambient.initAmbient(); renderSoundBtn(); ambient.onChange(renderSoundBtn);
  $('#soundBtn').onclick = async () => { const on = await ambient.toggle(); toast(on ? 'Fond sonore spatial activé' : 'Fond sonore désactivé'); };
  $('#redBtn').onclick = () => { setRed(!app.state.red); toast(app.state.red ? 'Vision nocturne activée' : 'Vision nocturne désactivée'); };
  $('#sheetClose').onclick = closeSheet; $('#sheetBackdrop').onclick = closeSheet;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); $('#morePanel').hidden = true; } });
  $('#moreBtn').onclick = (e) => { e.stopPropagation(); const p = $('#morePanel'); p.hidden = !p.hidden; $('#moreBtn').setAttribute('aria-expanded', String(!p.hidden)); };
  document.addEventListener('click', e => { if (!e.target.closest('#morePanel') && !e.target.closest('#moreBtn')) $('#morePanel').hidden = true; });
  // Glisser la feuille vers le bas pour la fermer
  let y0 = null; const sh = $('#sheet');
  sh.addEventListener('touchstart', e => { if ($('#sheetBody').scrollTop <= 0) y0 = e.touches[0].clientY; }, { passive: true });
  sh.addEventListener('touchmove', e => { if (y0 != null && e.touches[0].clientY - y0 > 90) { y0 = null; closeSheet(); } }, { passive: true });
  sh.addEventListener('touchend', () => { y0 = null; });
  const tick = () => { $('#clock').textContent = fmtTime(new Date(), app.tz()); };
  tick(); setInterval(tick, 15000);
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  show(location.hash.slice(1) || 'ciel');
  if (!localStorage.getItem('astro.loc')) geolocate(false);
  notify.schedule();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();

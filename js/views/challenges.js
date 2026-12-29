// Défis de la nuit, badges et visite guidée du ciel de ce soir.
import { astro } from '../lib.js';
import { objectList, bestInWindow, interestScore, FAMOUS } from '../objects.js';
import { computeNight } from '../core/night.js';
import { journalStats, earnedBadges, BADGES, nightChallenges } from '../core/badges.js';
import { showerActivity, loadShowers } from '../skyfx.js';
import { fmtTime } from '../core/format.js';
import { $, esc, toast } from '../ui.js';

let app, root, A, picks = [], tour = { i: 0, voice: false, playing: false };

export async function mount(el, ctx) {
  app = ctx; root = el; A = await astro();
  el.innerHTML = '<div class="wrap"><h1>Défis et visite guidée</h1><p class="small muted">Des défis adaptés au ciel de ce soir, des badges à débloquer avec votre journal, et une visite guidée des plus beaux objets de la nuit.</p>' +
    '<section class="card tour-card"><div class="row"><h2 style="margin:0">🎧 Visite guidée de la nuit</h2><span class="spacer"></span><label class="tiny" style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" id="tourVoice" style="width:20px;min-height:20px"> Voix</label></div><div id="tourBody"><div class="skeleton" style="height:120px"></div></div></section>' +
    '<section class="card"><h2>🌙 Défis de la nuit</h2><div class="list" id="chalList"></div></section>' +
    '<section class="card"><div class="row"><h2 style="margin:0">🏆 Badges</h2><span class="spacer"></span><span class="badge gold" id="badgeCount"></span></div><div class="badge-grid" id="badgeGrid"></div></section></div>';
  $('#tourVoice', el).onchange = e => { tour.voice = e.target.checked; if (!tour.voice) speechSynthesis?.cancel(); };
  app.on('location', () => build());
  await build();
}
export function onShow() { renderBadges(); }
export function onHide() { tour.playing = false; try { speechSynthesis?.cancel(); } catch {} }

async function build() {
  const L = app.state.loc;
  const night = computeNight(A, new Date(), { lat: L.lat, lon: L.lon, elev: L.elev || 0 });
  const t0 = night.sunset ? +night.sunset : Date.now(), t1 = night.sunrise ? +night.sunrise : Date.now() + 10 * 3600e3;
  const { all } = await objectList();
  const obs = new A.Observer(L.lat, L.lon, L.elev || 0);
  const moonIllum = night.moonIllum ?? 0;
  const list = [];
  for (const p of ['Venus', 'Mars', 'Jupiter', 'Saturn', 'Mercury']) {
    const eq = A.Equator(A.Body[p], new Date((t0 + t1) / 2), obs, true, true);
    const o = { kind: 'planet', id: p, name: { Venus: 'Vénus', Mars: 'Mars', Jupiter: 'Jupiter', Saturn: 'Saturne', Mercury: 'Mercure' }[p], ra: eq.ra * 15, dec: eq.dec, mag: A.Illumination(A.Body[p], new Date()).mag };
    const best = bestInWindow(o, L.lat, L.lon, t0, t1);
    const sc = interestScore(o, best, { level: app.state.level, moonIllum, moonUp: false });
    if (sc > 0) list.push({ ...o, best, sc });
  }
  for (const o of all) {
    if (o.kind === 'messier' && !FAMOUS.has(o.id)) continue;
    if (o.kind === 'star' && o.mag > 1.6) continue;
    const best = bestInWindow(o, L.lat, L.lon, t0, t1);
    const sc = interestScore(o, best, { level: app.state.level, moonIllum, moonUp: moonIllum > 0.3 });
    if (sc > 0) list.push({ ...o, best, sc });
  }
  list.sort((a, b) => b.sc - a.sc);
  picks = list.slice(0, 6);
  const showers = showerActivity(await loadShowers(), new Date(t0 + 3 * 3600e3)).active;
  renderTour();
  renderChallenges(nightChallenges(picks, { moonIllum, showers }));
  renderBadges();
}

function describe(o) {
  const when = o.best?.time ? ' Son meilleur moment cette nuit : vers ' + fmtTime(o.best.time, app.tz()) + ', à ' + Math.round(o.best.alt) + '° de hauteur.' : '';
  if (o.kind === 'planet') return o.name + ' brille comme un point lumineux et stable, sans scintiller comme une étoile.' + when;
  if (o.kind === 'messier') return (o.name || o.id) + (o.desc ? ' : ' + o.desc : '') + when;
  return (o.name || '') + ', une des étoiles les plus brillantes du ciel.' + when;
}

function renderTour() {
  const b = $('#tourBody', root); if (!b) return;
  if (!picks.length) { b.innerHTML = '<p class="muted">Aucun objet bien placé cette nuit.</p>'; return; }
  const o = picks[tour.i];
  b.innerHTML = '<div class="tour-progress">' + picks.map((_, i) => '<span class="' + (i === tour.i ? 'on' : i < tour.i ? 'done' : '') + '"></span>').join('') + '</div>' +
    '<div class="tour-step" key="' + tour.i + '"><div class="tiny muted">Étape ' + (tour.i + 1) + ' / ' + picks.length + '</div><h3 style="margin:.2em 0">' + esc(o.name || o.id) + '</h3><p>' + esc(describe(o)) + '</p></div>' +
    '<div class="row"><button class="btn" id="tourPrev"' + (tour.i === 0 ? ' disabled' : '') + '>← Précédent</button><button class="btn primary" id="tourNext">' + (tour.i === picks.length - 1 ? 'Terminer' : 'Suivant →') + '</button><span class="spacer"></span><button class="btn" id="tourSky">✦ Voir dans le ciel</button><button class="btn" id="tourLog">📓 Noter</button></div>';
  $('#tourPrev', b).onclick = () => { if (tour.i > 0) { tour.i--; renderTour(); speak(); } };
  $('#tourNext', b).onclick = () => { if (tour.i < picks.length - 1) { tour.i++; renderTour(); speak(); } else { toast('Visite terminée : bonne observation !'); tour.i = 0; renderTour(); } };
  $('#tourSky', b).onclick = () => app.go('ciel', { target: o });
  $('#tourLog', b).onclick = () => app.go('journal', { object: o.name || o.id });
}
function speak() {
  if (!tour.voice || !('speechSynthesis' in window)) { if (tour.voice) toast('La synthèse vocale n’est pas disponible sur ce navigateur.'); return; }
  const o = picks[tour.i]; if (!o) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance('Étape ' + (tour.i + 1) + '. ' + (o.name || o.id) + '. ' + describe(o));
  u.lang = 'fr-FR'; u.rate = 0.95;
  const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith('fr')); if (v) u.voice = v;
  speechSynthesis.speak(u);
}

function renderChallenges(chs) {
  const done = (() => { try { return JSON.parse(localStorage.getItem('astro.challenges.' + new Date().toISOString().slice(0, 10))) || {}; } catch { return {}; } })();
  $('#chalList', root).innerHTML = chs.map(c => '<label class="item chal' + (done[c.id] ? ' done' : '') + '"><input type="checkbox" data-c="' + c.id + '"' + (done[c.id] ? ' checked' : '') + ' style="width:22px;min-height:22px"><span class="ic">' + c.icon + '</span><span class="main"><span class="t">' + esc(c.titre) + '</span><span class="s">' + esc(c.texte) + '</span></span>' + (c.target ? '<button class="pill" data-sky="' + esc(c.target.id) + '" aria-label="Voir dans le ciel">✦</button>' : '') + '</label>').join('');
  $('#chalList', root).querySelectorAll('input[data-c]').forEach(i => i.onchange = () => { done[i.dataset.c] = i.checked; try { localStorage.setItem('astro.challenges.' + new Date().toISOString().slice(0, 10), JSON.stringify(done)); } catch {} i.closest('.chal').classList.toggle('done', i.checked); if (i.checked) { try { navigator.vibrate?.(20); } catch {} } });
  $('#chalList', root).querySelectorAll('[data-sky]').forEach(b => b.onclick = e => { e.preventDefault(); const t = picks.find(p => p.id === b.dataset.sky); if (t) app.go('ciel', { target: t }); });
}

function renderBadges() {
  let list = []; try { list = JSON.parse(localStorage.getItem('astro.journal')) || []; } catch {}
  const st = journalStats(list); const got = new Set(earnedBadges(st));
  $('#badgeCount', root).textContent = got.size + ' / ' + BADGES.length;
  $('#badgeGrid', root).innerHTML = BADGES.map(b => '<div class="badge-item' + (got.has(b.id) ? ' got' : '') + '"><div class="badge-ic">' + b.icon + '</div><div class="badge-nom">' + esc(b.nom) + '</div><div class="tiny muted">' + esc(b.desc) + '</div></div>').join('');
}

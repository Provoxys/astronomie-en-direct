// Petits utilitaires d'interface.
import { escapeHtml } from './core/format.js';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = escapeHtml;

let sheetCloseCb = null;
export function openSheet(title, body, onClose) {
  const sh = $('#sheet'), bd = $('#sheetBackdrop');
  $('#sheetTitle').textContent = title;
  const b = $('#sheetBody'); b.innerHTML = ''; if (typeof body === 'string') b.innerHTML = body; else b.append(body);
  b.scrollTop = 0;
  sh.hidden = false; bd.hidden = false; sheetCloseCb = onClose || null;
  $('#sheetClose').focus({ preventScroll: true });
  return b;
}
export function closeSheet() {
  const sh = $('#sheet'); if (sh.hidden) return;
  sh.hidden = true; $('#sheetBackdrop').hidden = true;
  const cb = sheetCloseCb; sheetCloseCb = null; cb && cb();
}
let tt;
export function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), ms); }

export function download(filename, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
/** Partage natif d'un fichier si possible, sinon téléchargement. */
export async function shareOrDownload(filename, blob, title) {
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return 'partagé'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'annulé'; }
  download(filename, blob); return 'téléchargé';
}
export function seg(options, value, onChange) {
  const el = document.createElement('div'); el.className = 'seg'; el.setAttribute('role', 'group');
  options.forEach(([v, label]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.v = v; b.className = String(v) === String(value) ? 'on' : ''; b.setAttribute('aria-pressed', String(String(v) === String(value))); b.onclick = () => { [...el.children].forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', String(c === b)); }); onChange(v); }; el.append(b); });
  return el;
}
export function scoreColor(s) { return s >= 70 ? '#5fe0a0' : s >= 50 ? '#b8e06a' : s >= 30 ? '#ffd35c' : '#ff7a7a'; }
export function errorCard(msg) { return '<div class="card error"><strong>Oups.</strong> ' + esc(msg) + '</div>'; }
/** Canvas HiDPI : renvoie le contexte mis à l'échelle. */
export function fitCanvas(c, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return ctx;
}

// Rappels locaux (API Notifications) : opt-in explicite, sans serveur.
import { toast } from './ui.js';
const KEY = 'astro.rappels';
const timers = new Map();
export const supported = () => 'Notification' in window;
export const permission = () => supported() ? Notification.permission : 'unsupported';
export async function enable() {
  if (!supported()) { toast('Notifications non prises en charge par ce navigateur. Utilisez l’export agenda (.ics).'); return false; }
  const p = await Notification.requestPermission();
  if (p !== 'granted') { toast('Notifications refusées : vous pouvez utiliser l’export agenda (.ics).'); return false; }
  return true;
}
export function list() { try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter(r => r.at > Date.now() - 60e3); } catch { return []; } }
function save(l) { localStorage.setItem(KEY, JSON.stringify(l)); }
export function has(id) { return list().some(r => r.id === id); }
export async function add({ id, at, title, body }) {
  if (permission() !== 'granted' && !(await enable())) return false;
  const l = list().filter(r => r.id !== id); l.push({ id, at: +at, title, body }); save(l); schedule(); return true;
}
export function remove(id) { save(list().filter(r => r.id !== id)); clearTimeout(timers.get(id)); timers.delete(id); }
async function fire(r) {
  remove(r.id);
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(r.title, { body: r.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: r.id });
    else new Notification(r.title, { body: r.body, icon: 'icons/icon-192.png' });
  } catch { toast(r.title + ' — ' + r.body, 8000); }
}
/** Programme les rappels des prochaines 24 h tant que l'application est ouverte. */
export function schedule() {
  timers.forEach(t => clearTimeout(t)); timers.clear();
  if (permission() !== 'granted') return;
  for (const r of list()) { const dt = r.at - Date.now(); if (dt > 0 && dt < 24 * 3600e3) timers.set(r.id, setTimeout(() => fire(r), dt)); }
}

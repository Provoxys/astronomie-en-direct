// Mise en forme française : dates, heures (24 h), nombres, directions.
export const DEFAULT_TZ = 'Europe/Paris';

function safeTz(tz) {
  try { new Intl.DateTimeFormat('fr-FR', { timeZone: tz }); return tz; } catch { return DEFAULT_TZ; }
}

export function fmtTime(d, tz = DEFAULT_TZ, withSeconds = false) {
  if (!d || isNaN(+d)) return '—';
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', ...(withSeconds ? { second: '2-digit' } : {}), hourCycle: 'h23', timeZone: safeTz(tz) }).format(d);
}

export function fmtDate(d, tz = DEFAULT_TZ, opts = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!d || isNaN(+d)) return '—';
  return new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: safeTz(tz) }).format(d);
}

export const fmtShortDate = (d, tz) => fmtDate(d, tz, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDayMonth = (d, tz) => fmtDate(d, tz, { day: 'numeric', month: 'long' });
export const fmtDateTime = (d, tz) => fmtShortDate(d, tz) + ' à ' + fmtTime(d, tz);

/** Nombre au format français (virgule décimale, espace insécable pour les milliers). */
export function fmtNum(x, digits = 1) {
  if (x == null || !isFinite(x)) return '—';
  return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
}

export const fmtInt = x => fmtNum(Math.round(x), 0);
export const fmtDeg = (x, digits = 0) => (x == null || !isFinite(x)) ? '—' : fmtNum(x, digits) + '°';
export const fmtMag = m => (m == null || !isFinite(m)) ? '—' : (m < 0 ? '−' + fmtNum(-m, 1) : fmtNum(m, 1));

export function fmtDistanceKm(km) {
  if (km == null || !isFinite(km)) return '—';
  const AU = 149597870.7;
  if (km > 0.2 * AU) return fmtNum(km / AU, km / AU > 10 ? 1 : 3) + ' UA';
  if (km > 1e6) return fmtNum(km / 1e6, 2) + ' million' + (km >= 2e6 ? 's' : '') + ' de km';
  return fmtInt(km) + ' km';
}

export function fmtDuration(ms) {
  if (ms == null || !isFinite(ms) || ms <= 0) return '0 min';
  const m = Math.round(ms / 60000);
  const h = Math.floor(m / 60), r = m % 60;
  if (h === 0) return r + ' min';
  return h + ' h' + (r ? ' ' + String(r).padStart(2, '0') : '');
}

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
const POINTS_LONG = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest'];
export function cardinal(az, long = false) {
  if (az == null || !isFinite(az)) return '—';
  const i = Math.round((((az % 360) + 360) % 360) / 22.5) % 16;
  return (long ? POINTS_LONG : POINTS)[i];
}

export function fmtRA(raHours) {
  let h = ((raHours % 24) + 24) % 24; let hh = Math.floor(h); let mm = Math.round((h - hh) * 60);
  if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
  return hh + ' h ' + String(mm).padStart(2, '0') + ' min';
}
export function fmtDec(dec) {
  const s = dec < 0 ? '−' : '+'; const a = Math.abs(dec); let d = Math.floor(a); let m = Math.round((a - d) * 60);
  if (m === 60) { d++; m = 0; }
  return s + d + '° ' + String(m).padStart(2, '0') + '′';
}

/** Date locale AAAA-MM-JJ et heure HH:MM dans un fuseau donné (pour formulaires). */
export function localParts(d, tz = DEFAULT_TZ) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: safeTz(tz), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute };
}

/** Décalage (minutes) du fuseau tz à l'instant d. */
export function tzOffsetMinutes(d, tz = DEFAULT_TZ) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: safeTz(tz), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(+d / 1000) * 1000) / 60000);
}

/** Convertit une date/heure locale (dans tz) en objet Date. */
export function zonedToDate(dateStr, timeStr = '00:00', tz = DEFAULT_TZ) {
  const [y, mo, da] = dateStr.split('-').map(Number); const [h, mi] = timeStr.split(':').map(Number);
  let guess = new Date(Date.UTC(y, mo - 1, da, h, mi));
  for (let i = 0; i < 2; i++) guess = new Date(Date.UTC(y, mo - 1, da, h, mi) - tzOffsetMinutes(guess, tz) * 60000);
  return guess;
}

/** Midi local du jour (dans tz) contenant d : point de départ d'une « nuit ». */
export function localNoon(d, tz = DEFAULT_TZ) {
  const { date } = localParts(d, tz);
  return zonedToDate(date, '12:00', tz);
}

export function plural(n, one, many) { return n + ' ' + (Math.abs(n) >= 2 ? many : one); }
export function capitalize(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
export function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function normalize(s) { return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }

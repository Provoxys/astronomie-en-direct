// Export iCalendar (.ics) : RFC 5545, avec rappels (VALARM).
const pad = n => String(n).padStart(2, '0');
export function icsDate(d) {
  return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
}
export function icsEscape(s) { return String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
/** Plie les lignes à 75 octets (UTF-8) comme l'exige la RFC 5545. */
export function foldLine(line) {
  const enc = new TextEncoder(); const out = []; let cur = ''; let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
/** events : [{ uid?, start: Date, end?: Date, title, description?, location?, alarmMinutes? }] */
export function makeICS(events, { name = 'Astronomie en direct', now = new Date() } = {}) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Astronomie en direct//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEscape(name)];
  events.forEach((e, i) => {
    const start = e.start; const end = e.end && +e.end > +start ? e.end : new Date(+start + 30 * 60000);
    L.push('BEGIN:VEVENT');
    L.push('UID:' + (e.uid || (icsDate(start) + '-' + i + '@astronomie-en-direct')));
    L.push('DTSTAMP:' + icsDate(now));
    L.push('DTSTART:' + icsDate(start));
    L.push('DTEND:' + icsDate(end));
    L.push('SUMMARY:' + icsEscape(e.title));
    if (e.description) L.push('DESCRIPTION:' + icsEscape(e.description));
    if (e.location) L.push('LOCATION:' + icsEscape(e.location));
    if (e.alarmMinutes != null) { L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape(e.title), 'TRIGGER:-PT' + Math.max(0, Math.round(e.alarmMinutes)) + 'M', 'END:VALARM'); }
    L.push('END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(foldLine).join('\r\n') + '\r\n';
}

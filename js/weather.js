// Météo horaire Open-Meteo (gratuit, sans clé). Cache mémoire + localStorage.
const mem = new Map();
const KEY = 'astro.meteo';
export async function getWeather(loc, { force = false } = {}) {
  const k = loc.lat.toFixed(2) + ',' + loc.lon.toFixed(2);
  const m = mem.get(k);
  if (!force && m && Date.now() - m.fetchedAt < 20 * 60e3) return m;
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat.toFixed(4) + '&longitude=' + loc.lon.toFixed(4) +
    '&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,temperature_2m,dew_point_2m,visibility,precipitation_probability' +
    '&current=temperature_2m,relative_humidity_2m,cloud_cover,wind_speed_10m,is_day&timezone=auto&timeformat=unixtime&forecast_days=3&wind_speed_unit=kmh';
  try {
    const r = await fetch(url); if (!r.ok) throw new Error('Open-Meteo ' + r.status);
    const j = await r.json(); const H = j.hourly;
    const hours = H.time.map((t, i) => ({ time: new Date(t * 1000), cloud: H.cloud_cover[i], low: H.cloud_cover_low[i], mid: H.cloud_cover_mid[i], high: H.cloud_cover_high[i], humidity: H.relative_humidity_2m[i], wind: H.wind_speed_10m[i], gust: H.wind_gusts_10m[i], temp: H.temperature_2m[i], dew: H.dew_point_2m[i], visibility: H.visibility[i], precip: H.precipitation_probability[i] }));
    const out = { hours, current: j.current, tz: j.timezone, fetchedAt: Date.now(), stale: false };
    mem.set(k, out);
    try { localStorage.setItem(KEY, JSON.stringify({ k, out })); } catch {}
    return out;
  } catch (e) {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.k === k) { s.out.hours.forEach(h => h.time = new Date(h.time)); s.out.stale = true; return s.out; } } catch {}
    throw e;
  }
}
export function hourAt(w, date) {
  if (!w) return null; let best = null;
  for (const h of w.hours) { const d = Math.abs(+h.time - +date); if (d < 45 * 60e3 && (!best || d < best.d)) best = { h, d }; }
  return best?.h || null;
}

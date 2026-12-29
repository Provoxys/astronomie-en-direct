// Rendu procédural de la Lune : phase, libration et mers placées à leurs coordonnées sélénographiques réelles.
const DEG = Math.PI / 180;
/** Principales mers et cratères : [nom français, latitude, longitude (est +), rayon angulaire en degrés, assombrissement] */
export const MARIA = [
  ['Océan des Tempêtes', 18.4, -57.4, 16, 0.5], ['Mer des Pluies', 32.8, -15.6, 10.5, 0.55], ['Mer de la Sérénité', 28.0, 17.5, 7.5, 0.5],
  ['Mer de la Tranquillité', 8.5, 31.4, 8, 0.55], ['Mer des Crises', 17.0, 59.1, 5.2, 0.6], ['Mer de la Fécondité', -7.8, 51.3, 6.5, 0.45],
  ['Mer du Nectar', -15.2, 35.5, 3.6, 0.45], ['Mer des Nuées', -21.3, -16.6, 6.5, 0.42], ['Mer des Humeurs', -24.4, -38.6, 3.6, 0.5],
  ['Mer du Froid', 56.0, 1.4, 4.5, 0.4], ['Mer des Vapeurs', 13.3, 3.6, 2.6, 0.45], ['Mer connue', -10.5, -22.3, 3.5, 0.4],
  ['Mer des Îles', 7.5, -30.9, 4, 0.35], ['Mer de Smyth', 1.3, 87.1, 3.5, 0.4], ['Mer Marginale', 13.3, 86.1, 2.8, 0.35],
  ['Golfe de la Rosée', 46, -40, 4, 0.35], ['Mer Australe', -46, 91, 4, 0.3]
];
/** Pour les cartes : quelques mers et cratères à nommer. */
export const MOON_LABELS = [
  ['Mer de la Tranquillité', 8.5, 31.4, 'Lieu d’alunissage d’Apollo 11 (1969).'], ['Mer de la Sérénité', 28.0, 17.5, ''], ['Mer des Pluies', 32.8, -15.6, 'La plus grande mer circulaire, bassin d’impact géant.'],
  ['Mer des Crises', 17.0, 59.1, 'Mer isolée, bien visible près du bord est.'], ['Océan des Tempêtes', 18.4, -57.4, 'La plus vaste étendue sombre de la Lune.'], ['Mer de la Fécondité', -7.8, 51.3, ''],
  ['Mer du Nectar', -15.2, 35.5, ''], ['Mer des Nuées', -21.3, -16.6, ''], ['Mer des Humeurs', -24.4, -38.6, ''], ['Mer du Froid', 56.0, 1.4, ''],
  ['Tycho', -43.3, -11.4, 'Cratère jeune aux rayons brillants, superbe à la pleine Lune.'], ['Copernic', 9.6, -20.1, 'Le « monarque de la Lune », 93 km.'], ['Platon', 51.6, -9.4, 'Cratère au fond sombre et lisse.'], ['Kepler', 8.1, -38.0, '']
];
const CRATERS = [[-43.3, -11.4, 2.6, 1], [9.6, -20.1, 2.4, 0.8], [8.1, -38.0, 1.3, 0.8], [51.6, -9.4, 1.6, -0.6], [-9, -1.8, 1.5, 0.3], [23.7, -47.4, 1.0, 1.0], [-30, 30, 1.4, 0.2], [-57, -14, 2.3, 0.2], [-12, 14, 1.8, 0.2], [43, 20, 1.2, 0.3]];

function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }

/** Albédo (0–1) en un point sélénographique (degrés). */
export function albedo(lat, lon) {
  let a = 0.68;
  for (const [, la, lo, r, k] of MARIA) {
    const d = angDist(lat, lon, la, lo); if (d < r * 1.6) a -= k * 0.55 * smooth(1 - (d - r * 0.55) / (r * 1.05));
  }
  for (const [la, lo, r, k] of CRATERS) { const d = angDist(lat, lon, la, lo); if (d < r * 6) a += k * 0.18 * Math.exp(-(d * d) / (r * r)) + (k > 0.5 ? k * 0.05 * Math.exp(-d / (r * 4)) : 0); }
  const n = vnoise(lon * 0.35 + 50, lat * 0.35 + 50) * 0.5 + vnoise(lon * 1.1, lat * 1.1) * 0.3 + vnoise(lon * 3.3, lat * 3.3) * 0.2;
  a += (n - 0.5) * 0.16;
  return Math.max(0.08, Math.min(1, a));
}
function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
function angDist(la1, lo1, la2, lo2) { const a = Math.sin((la2 - la1) * DEG / 2) ** 2 + Math.cos(la1 * DEG) * Math.cos(la2 * DEG) * Math.sin((lo2 - lo1) * DEG / 2) ** 2; return 2 * Math.asin(Math.min(1, Math.sqrt(a))) / DEG; }

/**
 * Dessine la Lune (nord en haut, est céleste à gauche) dans un canvas carré.
 * opts : { phaseAngle (Soleil–Lune–Terre, degrés), chi (angle de position du limbe éclairé, degrés N→E), elon, elat (libration, degrés), earthshine }
 */
export function renderMoon(size, { phaseAngle = 0, chi = 270, elon = 0, elat = 0, earthshine = 0.05 } = {}, canvas) {
  const c = canvas || document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(size, size); const D = img.data;
  const i = phaseAngle * DEG, x0 = -Math.sin(chi * DEG), y0 = Math.cos(chi * DEG);
  const L = [Math.sin(i) * x0, Math.sin(i) * y0, Math.cos(i)];
  const p0 = elat * DEG, l0 = elon * DEG, sp0 = Math.sin(p0), cp0 = Math.cos(p0);
  const R = size / 2 - 1;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px + 0.5 - size / 2) / R, y = (size / 2 - py - 0.5) / R; const rho2 = x * x + y * y; const o = (py * size + px) * 4;
    if (rho2 > 1) { D[o + 3] = 0; continue; }
    const z = Math.sqrt(1 - rho2), rho = Math.sqrt(rho2);
    let lat, lon;
    if (rho < 1e-9) { lat = p0; lon = l0; } else { const cc = Math.asin(Math.min(1, rho)); const sc = Math.sin(cc), ccs = Math.cos(cc); lat = Math.asin(ccs * sp0 + y * sc * cp0 / rho); lon = l0 + Math.atan2(x * sc, rho * ccs * cp0 - y * sc * sp0); }
    const al = albedo(lat / DEG, lon / DEG);
    const mu = x * L[0] + y * L[1] + z * L[2];
    // Lommel-Seeliger + léger limb darkening
    const lit = mu > 0 ? Math.min(1.25, 2 * mu / (mu + z + 1e-6)) * 0.95 : 0;
    const edge = Math.max(0, Math.min(1, (mu + 0.02) / 0.04));
    const v = al * (lit * edge + earthshine * (1 - edge));
    const aa = rho2 > 0.985 ? Math.max(0, (1 - rho2) / 0.015) : 1;
    D[o] = Math.min(255, 255 * v * 1.02); D[o + 1] = Math.min(255, 255 * v * 0.99); D[o + 2] = Math.min(255, 255 * v * 0.93); D[o + 3] = 255 * aa;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Position (x, y en unités de rayon, y vers le haut) d'un point sélénographique sur le disque, ou null s'il est caché. */
export function moonXY(lat, lon, elon = 0, elat = 0) {
  const p = lat * DEG, l = lon * DEG, p0 = elat * DEG, l0 = elon * DEG;
  const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l - l0);
  if (cosc < 0.05) return null;
  return { x: Math.cos(p) * Math.sin(l - l0), y: Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l - l0) };
}

/** Angle de position (degrés, N→E) du limbe éclairé de la Lune, à partir des coordonnées équatoriales (degrés). */
export function brightLimbPA(raMoon, decMoon, raSun, decSun) {
  const a = raSun * DEG - raMoon * DEG, d = decMoon * DEG, ds = decSun * DEG;
  const y = Math.cos(ds) * Math.sin(a), x = Math.sin(ds) * Math.cos(d) - Math.cos(ds) * Math.sin(d) * Math.cos(a);
  return ((Math.atan2(y, x) / DEG) + 360) % 360;
}

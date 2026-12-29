// Conversions de coordonnées et projection (fonctions pures).
export const DEG = Math.PI / 180, RAD = 180 / Math.PI;
export const norm360 = x => ((x % 360) + 360) % 360;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Jour julien (UT) d'une Date. */
export const julianDay = d => +d / 86400000 + 2440587.5;

/** Temps sidéral moyen de Greenwich en degrés (IAU 1982, précision ~0,1 s). */
export function gmstDeg(d) {
  const jd = julianDay(d); const T = (jd - 2451545.0) / 36525;
  return norm360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T - T * T * T / 38710000);
}
/** Temps sidéral local en degrés. */
export const lstDeg = (d, lonDeg) => norm360(gmstDeg(d) + lonDeg);

/** Équatorial (degrés) -> horizontal (degrés). Azimut compté depuis le nord vers l'est. */
export function equToHor(raDeg, decDeg, latDeg, lstDegV) {
  const H = (lstDegV - raDeg) * DEG, d = decDeg * DEG, p = latDeg * DEG;
  const sinAlt = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(H);
  const alt = Math.asin(clamp(sinAlt, -1, 1));
  const y = -Math.cos(d) * Math.sin(H);
  const x = Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(H);
  return { alt: alt * RAD, az: norm360(Math.atan2(y, x) * RAD) };
}

/** Horizontal -> équatorial (degrés). */
export function horToEqu(azDeg, altDeg, latDeg, lstDegV) {
  const A = azDeg * DEG, h = altDeg * DEG, p = latDeg * DEG;
  const sinDec = Math.sin(h) * Math.sin(p) + Math.cos(h) * Math.cos(p) * Math.cos(A);
  const dec = Math.asin(clamp(sinDec, -1, 1));
  const y = -Math.sin(A) * Math.cos(h);
  const x = Math.sin(h) * Math.cos(p) - Math.cos(h) * Math.sin(p) * Math.cos(A);
  const H = Math.atan2(y, x) * RAD;
  return { ra: norm360(lstDegV - H), dec: dec * RAD };
}

/** Vecteur unitaire horizontal : x = est, y = nord, z = zénith. */
export function horVec(azDeg, altDeg) {
  const a = azDeg * DEG, h = altDeg * DEG, c = Math.cos(h);
  return [Math.sin(a) * c, Math.cos(a) * c, Math.sin(h)];
}
export function vecToHor(v) {
  return { az: norm360(Math.atan2(v[0], v[1]) * RAD), alt: Math.asin(clamp(v[2], -1, 1)) * RAD };
}

/** Séparation angulaire (degrés) entre deux positions (ra/dec ou az/alt en degrés). */
export function separation(l1, b1, l2, b2) {
  const a = Math.sin((b2 - b1) * DEG / 2) ** 2 + Math.cos(b1 * DEG) * Math.cos(b2 * DEG) * Math.sin((l2 - l1) * DEG / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(a))) * RAD;
}

/** Précession J2000 -> date (IAU 1976) ; ra/dec en degrés. */
export function precessionMatrix(d) {
  const T = (julianDay(d) - 2451545.0) / 36525;
  const as = x => x / 3600 * DEG;
  const zeta = as(2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3);
  const z = as(2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3);
  const th = as(2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3);
  const cz = Math.cos(zeta), sz = Math.sin(zeta), cZ = Math.cos(z), sZ = Math.sin(z), ct = Math.cos(th), st = Math.sin(th);
  return [
    [cZ * ct * cz - sZ * sz, -cZ * ct * sz - sZ * cz, -cZ * st],
    [sZ * ct * cz + cZ * sz, -sZ * ct * sz + cZ * cz, -sZ * st],
    [st * cz, -st * sz, ct]
  ];
}
export function equVec(raDeg, decDeg) { const a = raDeg * DEG, d = decDeg * DEG, c = Math.cos(d); return [c * Math.cos(a), c * Math.sin(a), Math.sin(d)]; }
export function vecToEqu(v) { return { ra: norm360(Math.atan2(v[1], v[0]) * RAD), dec: Math.asin(clamp(v[2], -1, 1)) * RAD }; }
export function mulMat(m, v) { return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]]; }
export function precess(raDeg, decDeg, d) { return vecToEqu(mulMat(precessionMatrix(d), equVec(raDeg, decDeg))); }

/** Réfraction atmosphérique (Bennett), en degrés, pour une altitude vraie. */
export function refraction(altDeg) {
  if (altDeg < -1.5) return 0;
  const h = Math.max(altDeg, -1.5);
  return (1.02 / Math.tan((h + 10.3 / (h + 5.11)) * DEG)) / 60;
}

/**
 * Projection stéréographique centrée sur (az0, alt0).
 * Renvoie une fonction (vecteur horizontal) -> [x, y, cosc] en unités « tan(c/2)*2 ».
 */
export function makeProjector(az0, alt0) {
  const f = horVec(az0, alt0);
  let r = [f[1] * 1 - f[2] * 0, f[2] * 0 - f[0] * 1, 0]; // f × z
  let n = Math.hypot(r[0], r[1], r[2]);
  if (n < 1e-6) { r = [Math.cos(az0 * DEG), -Math.sin(az0 * DEG), 0]; n = 1; }
  r = [r[0] / n, r[1] / n, r[2] / n];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const proj = (v) => {
    const c = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
    const k = 2 / (1 + c);
    return [k * (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]), k * (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]), c];
  };
  const unproj = (x, y) => {
    const rho2 = (x * x + y * y) / 4; const c = (1 - rho2) / (1 + rho2); const k = 1 / (1 + rho2);
    return [f[0] * c + (r[0] * x + u[0] * y) * k, f[1] * c + (r[1] * x + u[1] * y) * k, f[2] * c + (r[2] * x + u[2] * y) * k];
  };
  return { proj, unproj, f, r, u };
}
/** Facteur d'échelle (pixels par unité de projection) pour un champ horizontal fovDeg sur une largeur W. */
export const projScale = (W, fovDeg) => (W / 2) / (2 * Math.tan(fovDeg * DEG / 4));

/** Couleur approximative d'une étoile à partir de l'indice B-V. */
export function bvToRGB(bv) {
  bv = clamp(bv, -0.4, 2.0);
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  return kelvinToRGB(T);
}
export function kelvinToRGB(T) {
  const t = T / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
  const c = x => Math.round(clamp(x, 0, 255));
  return [c(r), c(g), c(b)];
}

/** Direction de visée du téléphone (dos de l'appareil) à partir des angles DeviceOrientation (degrés). */
export function deviceToHorizontal(alpha, beta, gamma) {
  const a = alpha * DEG, b = beta * DEG, g = gamma * DEG;
  // Matrice de rotation R = Rz(alpha)·Rx(beta)·Ry(gamma) ; repère terrestre : x=est, y=nord, z=haut.
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  // Vecteur -Z de l'appareil (direction pointée par la caméra arrière)
  const vx = -(ca * sg + sa * sb * cg);
  const vy = -(sa * sg - ca * sb * cg);
  const vz = -(cb * cg);
  // Vecteur +Y de l'appareil (haut de l'écran) pour le roulis
  const ux = -sa * cb, uy = ca * cb, uz = sb;
  const { az, alt } = vecToHor([vx, vy, vz]);
  return { az, alt, up: [ux, uy, uz] };
}

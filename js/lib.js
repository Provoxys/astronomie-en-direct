// Chargement des bibliothèques : CDN (versions figées) puis copie locale de secours.
const SRC = {
  astro: ['https://cdn.jsdelivr.net/npm/astronomy-engine@2.1.19/esm/astronomy.js', '../vendor/astronomy-engine-2.1.19.js'],
  sat: ['https://cdn.jsdelivr.net/npm/satellite.js@5.0.0/dist/satellite.es.js', '../vendor/satellite-5.0.0.es.js'],
  three: ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js', '../vendor/three-0.160.0.module.min.js']
};
const cache = {};
const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé')), ms))]);
export function lib(name) {
  if (!cache[name]) cache[name] = (async () => {
    let last;
    for (const src of SRC[name]) {
      const url = src.startsWith('http') ? src : new URL(src, import.meta.url).href;
      try { return await timeout(import(url), src.startsWith('http') ? 9000 : 20000); } catch (e) { last = e; }
    }
    throw new Error('Impossible de charger la bibliothèque « ' + name + ' » (' + (last?.message || 'erreur réseau') + ').');
  })();
  return cache[name];
}
export const astro = () => lib('astro');
export const satellite = () => lib('sat');
export const three = () => lib('three');

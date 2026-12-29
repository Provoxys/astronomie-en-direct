// Globes 3D texturés (Three.js) pour la Lune et les planètes : rotation au doigt ou à la souris, rotation lente automatique.
import { three } from './lib.js';

// Textures du domaine public de la NASA, stockées localement. Mercure et Uranus : pas de carte globale vérifiée → illustration procédurale.
export const GLOBES = {
  Moon: { tex: 'textures/moon.jpg', credit: 'Texture : NASA SVS, CGI Moon Kit (carte couleur LROC de 2019), domaine public', tilt: 6.7 },
  Venus: { tex: 'textures/venus.jpg', credit: 'Texture : NASA, dépôt GitHub NASA-3D-Resources, domaine public', tilt: 177 },
  Mars: { tex: 'textures/mars.jpg', credit: 'Texture : NASA, dépôt GitHub NASA-3D-Resources, domaine public', tilt: 25 },
  Jupiter: { tex: 'textures/jupiter.jpg', credit: 'Texture : NASA, dépôt GitHub NASA-3D-Resources, domaine public', tilt: 3 },
  Saturn: { tex: 'textures/saturn.jpg', credit: 'Texture : NASA, dépôt GitHub NASA-3D-Resources, domaine public', tilt: 27, rings: true },
  Neptune: { tex: 'textures/neptune.jpg', credit: 'Texture : NASA, dépôt GitHub NASA-3D-Resources, domaine public', tilt: 28 },
  Mercury: { proc: 'mercury', credit: 'Illustration procédurale : aucune carte globale de Mercure du domaine public vérifiée', tilt: 0 },
  Uranus: { proc: 'uranus', credit: 'Illustration procédurale : Uranus apparaît presque uniforme, sans carte de surface réelle', tilt: 98 }
};

function noise(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function procedural(T, kind) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  const rnd = noise(kind === 'mercury' ? 4242 : 777);
  if (kind === 'mercury') {
    g.fillStyle = '#8d8680'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 2600; i++) { const l = rnd(); g.fillStyle = 'rgba(' + (l > 0.5 ? '230,222,210,' : '50,46,42,') + (0.05 + rnd() * 0.12) + ')'; g.beginPath(); g.arc(rnd() * 512, rnd() * 256, 1 + rnd() * 7, 0, 7); g.fill(); }
    for (let i = 0; i < 90; i++) { const x = rnd() * 512, y = 20 + rnd() * 216, r = 2 + rnd() * 9; g.strokeStyle = 'rgba(235,228,216,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.fillStyle = 'rgba(40,36,34,.25)'; g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fill(); }
  } else {
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#bfe6ea'); grd.addColorStop(0.5, '#9fd8de'); grd.addColorStop(1, '#bfe6ea');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 4) { g.fillStyle = 'rgba(255,255,255,' + (0.02 + 0.03 * Math.abs(Math.sin(y * 0.09))) + ')'; g.fillRect(0, y, 512, 2); }
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

function ringTexture(T) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1; const g = c.getContext('2d');
  for (let x = 0; x < 256; x++) {
    const u = x / 255; let a = 0.75;
    if (u < 0.08) a = 0.15; else if (u > 0.62 && u < 0.7) a = 0.08; else if (u > 0.95) a = 0.3;
    a *= 0.8 + 0.2 * Math.sin(u * 90);
    g.fillStyle = 'rgba(222,205,170,' + a + ')'; g.fillRect(x, 0, 1, 1);
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

/** Crée un globe dans le conteneur. Renvoie une fonction d'arrêt. */
export async function createGlobe(container, body) {
  const info = GLOBES[body]; if (!info) return () => {};
  const T = await three();
  if (!container.isConnected) return () => {};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = Math.max(200, Math.min(container.clientWidth || 320, 420));
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { container.innerHTML = '<p class="small muted">La 3D (WebGL) n’est pas disponible sur cet appareil.</p>'; return () => {}; }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.setSize(size, size);
  renderer.outputColorSpace = T.SRGBColorSpace;
  const cv = renderer.domElement; cv.style.touchAction = 'none'; cv.style.cursor = 'grab'; cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Globe 3D : faites glisser pour le faire tourner');
  container.append(cv);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35, 1, 0.1, 100); camera.position.set(0, 0.25, info.rings ? 4.6 : 3.4); camera.lookAt(0, 0, 0);
  scene.add(new T.AmbientLight(0xffffff, 0.55));
  const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(-3, 1.2, 3); scene.add(sun);
  let map;
  if (info.tex) { map = await new T.TextureLoader().loadAsync(info.tex); map.colorSpace = T.SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy(); }
  else map = procedural(T, info.proc);
  if (!container.isConnected) { renderer.dispose(); return () => {}; }
  const group = new T.Group(); group.rotation.z = -(info.tilt || 0) * Math.PI / 180 * 0.35; scene.add(group);
  const mesh = new T.Mesh(new T.SphereGeometry(1, 64, 48), new T.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 }));
  mesh.rotation.y = -Math.PI / 2;
  group.add(mesh);
  if (info.rings) {
    const geo = new T.RingGeometry(1.25, 2.25, 128, 1);
    // Coordonnées UV radiales pour la texture des anneaux
    const pos = geo.attributes.position, uv = geo.attributes.uv, v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setXY(i, (v.length() - 1.25) / 1.0, 0.5); }
    const ring = new T.Mesh(geo, new T.MeshBasicMaterial({ map: ringTexture(T), side: T.DoubleSide, transparent: true, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; group.add(ring);
  }
  let rotY = 0.6, rotX = 0.15, vx = 0, vy = 0, dragging = false, lx = 0, ly = 0, raf = 0, last = performance.now(), stopped = false;
  group.rotation.y = rotY;
  cv.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; vx = vy = 0; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    rotY += dx * 0.008; rotX = Math.max(-1.2, Math.min(1.2, rotX + dy * 0.008)); vx = dx * 0.008; vy = dy * 0.008;
  });
  const up = () => { dragging = false; cv.style.cursor = 'grab'; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function frame(now) {
    if (stopped) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!dragging) {
      if (!reduced) rotY += 0.12 * dt;
      rotY += vx; rotX = Math.max(-1.2, Math.min(1.2, rotX + vy));
      const k = Math.exp(-dt * 3); vx *= k; vy *= k;
    }
    group.rotation.y = rotY; mesh.rotation.x = rotX;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return () => { stopped = true; cancelAnimationFrame(raf); renderer.dispose(); cv.remove(); };
}

export function globeHTML(body) {
  const info = GLOBES[body]; if (!info) return '';
  return '<div class="globe-box"><div class="globe3d" data-globe="' + body + '"></div><p class="tiny dim globe-cap">Globe 3D animé · faites-le tourner du doigt' + (info.proc ? ' · <strong>illustration</strong>' : '') + '<br>' + info.credit + '</p></div>';
}

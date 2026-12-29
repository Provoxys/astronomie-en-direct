// Système solaire 3D (Three.js) : planètes à leurs positions réelles, orbites, vitesse du temps.
import { astro, three } from '../lib.js';
import { skyData } from '../data.js';
import { BODIES, PLANETS, frName } from '../core/bodies.js';
import { fmtDate, fmtNum, fmtDistanceKm } from '../core/format.js';
import { $, esc, toast } from '../ui.js';
import { bvToRGB } from '../core/coords.js';

let A, T, app, root, renderer, scene, camera, raf = 0, running = false, W = 1, H = 1;
const ALL = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
const SIZE = { Mercury: 0.55, Venus: 0.9, Earth: 0.95, Mars: 0.7, Jupiter: 2.4, Saturn: 2.0, Uranus: 1.4, Neptune: 1.35 };
const st = { sim: Date.now(), speed: 1, playing: true, scale: 'compresse', focus: null, theta: 0.6, phi: 1.05, dist: 95, target: null };
const SPEEDS = [[1 / 86400, 'Temps réel'], [1, '1 jour/s'], [7, '1 semaine/s'], [30, '1 mois/s'], [365.25, '1 an/s']];
let saturnRing = null, objs = {}, orbits = {}, labels = {}, sunMesh, moonMesh, speedIdx = 1;

export async function mount(el, ctx) {
  app = ctx; root = el; el.classList.add('full');
  el.innerHTML = '<div class="three-wrap" id="tw"><div class="labels3d" id="lbl3"></div>' +
    '<div class="sky-ui top"><div class="glass" style="padding:8px 12px"><div style="font-weight:700">Système solaire 3D</div><div class="small muted num" id="s3date"></div></div><div class="sky-tools glass" style="flex-direction:row;flex-wrap:wrap;max-width:240px;justify-content:flex-end"><button class="pill" id="s3scale" title="Échelle des distances">⇔</button><button class="pill" id="s3reset" title="Vue d’ensemble">⌂</button></div></div>' +
    '<div class="sky-ui bottom"><div id="s3info" class="glass" hidden style="flex:1 1 100%;padding:12px"></div><div class="sky-time glass"><button class="pill" id="s3slow" aria-label="Moins vite">⏪</button><button class="pill" id="s3play" aria-label="Pause">❚❚</button><button class="pill" id="s3fast" aria-label="Plus vite">⏩</button><span class="badge gold" id="s3speed"></span><button class="pill" id="s3now">Aujourd’hui</button></div></div></div>';
  [A, T] = await Promise.all([astro(), three()]);
  await init(); bindUI(); start();
}
export function onShow(p) { start(); if (p?.focus) focus(p.focus); }
export function onHide() { running = false; cancelAnimationFrame(raf); }

function canvasTex(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
function planetTexture(p) {
  const col = new T.Color(BODIES[p].color);
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = BODIES[p].color; g.fillRect(0, 0, w, h);
    let seed = p.length * 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (p === 'Jupiter' || p === 'Saturn') { for (let y = 0; y < h; y += 3) { const v = Math.sin(y * 0.21) * 0.5 + Math.sin(y * 0.07 + 1) * 0.5; g.fillStyle = 'rgba(' + (v > 0 ? '255,240,220,' : '120,80,50,') + Math.abs(v) * (p === 'Jupiter' ? 0.35 : 0.2) + ')'; g.fillRect(0, y, w, 3); } if (p === 'Jupiter') { g.fillStyle = 'rgba(190,90,60,.8)'; g.beginPath(); g.ellipse(170, 80, 16, 8, 0, 0, 7); g.fill(); } }
    else if (p === 'Earth') { g.fillStyle = '#2f6fbf'; g.fillRect(0, 0, w, h); g.fillStyle = '#4d8a46'; for (let i = 0; i < 60; i++) { g.beginPath(); g.arc(rnd() * w, 20 + rnd() * (h - 40), 4 + rnd() * 14, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 40; i++) { g.fillRect(rnd() * w, rnd() * h, 20 + rnd() * 40, 2 + rnd() * 3); } }
    else { for (let i = 0; i < 400; i++) { const l = rnd(); g.fillStyle = 'rgba(' + (l > 0.5 ? '255,255,255,' : '0,0,0,') + (0.04 + rnd() * 0.08) + ')'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 6, 0, 7); g.fill(); } if (p === 'Mars') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 4, w, 4); } }
    void col;
  });
}
const ecl = v => { const r = A.RotateVector(A.Rotation_EQJ_ECL(), v); return r; };
function toScene(x, y, z) { const r = Math.hypot(x, y, z); if (r === 0) return new T.Vector3(0, 0, 0); const f = st.scale === 'compresse' ? 14 * Math.pow(r, 0.5) / r : 9; return new T.Vector3(x * f, z * f, -y * f); }

async function init() {
  const wrap = $('#tw', root);
  renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setClearColor(0x03050f);
  wrap.prepend(renderer.domElement); renderer.domElement.setAttribute('aria-label', 'Modèle 3D du Système solaire'); renderer.domElement.setAttribute('role', 'img');
  scene = new T.Scene(); camera = new T.PerspectiveCamera(50, 1, 0.1, 5000);
  scene.add(new T.AmbientLight(0xffffff, 0.12));
  const sunLight = new T.PointLight(0xfff2d0, 3.2, 0, 0); scene.add(sunLight);
  // Étoiles réelles en arrière-plan
  const D = await skyData(); const pos = [], colr = [];
  for (const s of D.stars) { if (s.mag > 5.2) break; const v = ecl(new A.Vector(s.v[0], s.v[1], s.v[2], new A.AstroTime(new Date()))); const p = new T.Vector3(v.x, v.z, -v.y).multiplyScalar(1500); pos.push(p.x, p.y, p.z); const [r, g, b] = bvToRGB(s.bv); const k = Math.min(1, 0.35 + (5.2 - s.mag) / 5); colr.push(r / 255 * k, g / 255 * k, b / 255 * k); }
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); sg.setAttribute('color', new T.Float32BufferAttribute(colr, 3));
  scene.add(new T.Points(sg, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true })));
  // Soleil
  sunMesh = new T.Mesh(new T.SphereGeometry(3.2, 48, 32), new T.MeshBasicMaterial({ color: 0xffd76a })); scene.add(sunMesh);
  const glow = new T.Sprite(new T.SpriteMaterial({ map: canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,230,150,1)'); gr.addColorStop(0.25, 'rgba(255,190,80,.5)'); gr.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }), blending: T.AdditiveBlending, depthWrite: false }));
  glow.scale.set(22, 22, 1); scene.add(glow);
  labels.Sun = mkLabel('Sun', 'Soleil');
  for (const p of ALL) {
    const m = new T.Mesh(new T.SphereGeometry(SIZE[p], 40, 24), new T.MeshStandardMaterial({ map: planetTexture(p), roughness: 0.9, metalness: 0 }));
    m.userData.p = p; scene.add(m); objs[p] = m;
    if (p === 'Saturn') { const rg = new T.RingGeometry(SIZE[p] * 1.3, SIZE[p] * 2.3, 64); const ring = new T.Mesh(rg, new T.MeshBasicMaterial({ map: canvasTex(256, 8, (g, w) => { for (let x = 0; x < w; x++) { const a = 0.25 + 0.5 * Math.abs(Math.sin(x * 0.09)) * (x > 150 && x < 165 ? 0.1 : 1); g.fillStyle = 'rgba(230,210,160,' + a + ')'; g.fillRect(x, 0, 1, 8); } }), side: T.DoubleSide, transparent: true, depthWrite: false }));
      const uv = rg.attributes.uv; const ps = rg.attributes.position; for (let i = 0; i < uv.count; i++) { const r = Math.hypot(ps.getX(i), ps.getY(i)); uv.setXY(i, (r - SIZE[p] * 1.3) / (SIZE[p]), 0.5); }
      ring.rotation.x = -Math.PI / 2 + 0.47; scene.add(ring); saturnRing = ring; }
    labels[p] = mkLabel(p, frName(p));
  }
  moonMesh = new T.Mesh(new T.SphereGeometry(0.28, 20, 14), new T.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 1 })); scene.add(moonMesh);
  buildOrbits();
  new ResizeObserver(resize).observe(wrap); resize();
  st.target = new T.Vector3(); updateCamera(true);
}
function buildOrbits() {
  Object.values(orbits).forEach(o => scene.remove(o)); orbits = {};
  const now = new Date();
  for (const p of ALL) {
    const per = BODIES[p].period; const pts = [];
    for (let i = 0; i <= 240; i++) { const d = new Date(+now + (i / 240) * per * 86400e3); const v = ecl(A.HelioVector(A.Body[p], d)); pts.push(toScene(v.x, v.y, v.z)); }
    const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: new T.Color(BODIES[p].color), transparent: true, opacity: 0.35 }));
    scene.add(line); orbits[p] = line;
  }
}
function mkLabel(id, text) { const d = document.createElement('div'); d.textContent = text; d.onclick = () => focus(id); $('#lbl3', root).append(d); return d; }
function resize() { const r = $('#tw', root).getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); renderer.setSize(W, H, false); renderer.domElement.style.width = W + 'px'; renderer.domElement.style.height = H + 'px'; camera.aspect = W / H; camera.updateProjectionMatrix(); }

function updatePositions() {
  const d = new Date(st.sim);
  for (const p of ALL) { const v = ecl(A.HelioVector(A.Body[p], d)); objs[p].position.copy(toScene(v.x, v.y, v.z)); objs[p].rotation.y = (st.sim / 86400e3) * (p === 'Venus' ? -0.05 : 2) % (Math.PI * 2); }
  if (saturnRing) saturnRing.position.copy(objs.Saturn.position);
  const mv = ecl(A.GeoMoon(d)); const n = Math.hypot(mv.x, mv.y, mv.z); moonMesh.position.copy(objs.Earth.position).add(new T.Vector3(mv.x / n * 2.2, mv.z / n * 2.2, -mv.y / n * 2.2));
}
function updateCamera(snap) {
  const tgt = st.focus && st.focus !== 'Sun' ? objs[st.focus].position : new T.Vector3();
  if (snap) st.target.copy(tgt); else st.target.lerp(tgt, 0.12);
  const s = Math.sin(st.phi);
  camera.position.set(st.target.x + st.dist * s * Math.sin(st.theta), st.target.y + st.dist * Math.cos(st.phi), st.target.z + st.dist * s * Math.cos(st.theta));
  camera.lookAt(st.target);
}
let last = 0;
function start() { if (running || !renderer) return; running = true; last = performance.now(); const loop = t => { if (!running) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (st.playing) st.sim += dt * SPEEDS[speedIdx][0] * 86400e3; updatePositions(); updateCamera(); renderer.render(scene, camera); placeLabels(); if (t - (start.ui || 0) > 250) { start.ui = t; ui(); } raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); }
function placeLabels() {
  const v = new T.Vector3();
  for (const [id, el] of Object.entries(labels)) { v.copy(id === 'Sun' ? sunMesh.position : objs[id].position); v.project(camera); const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; el.style.display = vis ? '' : 'none'; if (vis) { el.style.left = ((v.x + 1) / 2 * W) + 'px'; el.style.top = ((1 - v.y) / 2 * H) + 'px'; } el.classList.toggle('sel', st.focus === id); }
}
function ui() { $('#s3date', root).textContent = fmtDate(new Date(st.sim), app.tz()); $('#s3speed', root).textContent = st.playing ? SPEEDS[speedIdx][1] : 'Pause'; $('#s3play', root).textContent = st.playing ? '❚❚' : '▶'; if (st.focus) info(); }
function focus(id) {
  st.focus = id; st.dist = id === 'Sun' ? 95 : Math.max(8, SIZE[id] * 9); info(true);
}
function info(force) {
  const box = $('#s3info', root); const id = st.focus; if (!id) { box.hidden = true; return; }
  const d = new Date(st.sim); const b = BODIES[id];
  let html;
  if (id === 'Sun') html = '<strong>Soleil</strong><div class="small muted">Notre étoile : 109 fois le diamètre de la Terre, 99,86 % de la masse du Système solaire.</div>';
  else { const hv = A.HelioVector(A.Body[id], d); const rs = Math.hypot(hv.x, hv.y, hv.z); let re = 0; if (id !== 'Earth') { const gv = A.GeoVector(A.Body[id], d, false); re = Math.hypot(gv.x, gv.y, gv.z); }
    html = '<div class="row" style="flex-wrap:nowrap"><div style="flex:1"><strong>' + frName(id) + '</strong><div class="small muted">' + esc(b.facts) + '</div><div class="small num" style="margin-top:6px">Distance au Soleil : ' + fmtNum(rs, 3) + ' UA' + (id !== 'Earth' ? ' · à la Terre : ' + fmtDistanceKm(re * 149597870.7) : '') + ' · année : ' + (b.period > 1000 ? fmtNum(b.period / 365.25, 1) + ' ans' : fmtNum(b.period, 0) + ' jours') + ' · diamètre : ' + fmtNum(b.diam, 0) + ' km</div></div><button class="btn small" id="s3close">✕</button></div>'; }
  if (force || box.hidden || box.dataset.id !== id || !info.t || performance.now() - info.t > 1000) { info.t = performance.now(); box.dataset.id = id; box.hidden = false; box.innerHTML = html; const c = $('#s3close', box); if (c) c.onclick = () => { st.focus = null; box.hidden = true; st.dist = 95; }; }
}
function bindUI() {
  const el = renderer.domElement; const ptr = new Map(); let g = null;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) g = { x: e.clientX, y: e.clientY, th: st.theta, ph: st.phi, moved: 0, t: performance.now() }; else if (ptr.size === 2) { const [a, b] = [...ptr.values()]; g = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), dist: st.dist }; } });
  el.addEventListener('pointermove', e => { if (!ptr.has(e.pointerId) || !g) return; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (g.pinch && ptr.size === 2) { const [a, b] = [...ptr.values()]; st.dist = Math.min(900, Math.max(3, g.dist * g.pinch / Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])))); }
    else if (!g.pinch) { const dx = e.clientX - g.x, dy = e.clientY - g.y; g.moved = Math.max(g.moved, Math.hypot(dx, dy)); st.theta = g.th - dx * 0.006; st.phi = Math.min(Math.PI - 0.05, Math.max(0.05, g.ph - dy * 0.006)); } });
  const up = e => { if (g && !g.pinch && g.moved < 6 && performance.now() - g.t < 400) pick(e); ptr.delete(e.pointerId); if (!ptr.size) g = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); st.dist = Math.min(900, Math.max(3, st.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  $('#s3play', root).onclick = () => { st.playing = !st.playing; ui(); };
  $('#s3fast', root).onclick = () => { speedIdx = Math.min(SPEEDS.length - 1, speedIdx + 1); st.playing = true; ui(); };
  $('#s3slow', root).onclick = () => { speedIdx = Math.max(0, speedIdx - 1); st.playing = true; ui(); };
  $('#s3now', root).onclick = () => { st.sim = Date.now(); speedIdx = 0; ui(); toast('Positions du jour'); };
  $('#s3reset', root).onclick = () => { st.focus = null; st.dist = st.scale === 'compresse' ? 95 : 380; st.phi = 1.05; $('#s3info', root).hidden = true; };
  $('#s3scale', root).onclick = () => { st.scale = st.scale === 'compresse' ? 'reelle' : 'compresse'; buildOrbits(); st.dist = st.scale === 'compresse' ? 95 : 380; toast(st.scale === 'compresse' ? 'Distances compressées (racine carrée)' : 'Distances à l’échelle (tailles des planètes exagérées)'); };
}
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect(); const m = new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  const rc = new T.Raycaster(); rc.setFromCamera(m, camera);
  const hit = rc.intersectObjects([sunMesh, ...Object.values(objs)], false)[0];
  if (hit) focus(hit.object === sunMesh ? 'Sun' : hit.object.userData.p);
  else { // tolérance : planète la plus proche à l'écran
    let best = null; const v = new T.Vector3();
    for (const p of ALL) { v.copy(objs[p].position).project(camera); const d = Math.hypot((v.x + 1) / 2 * W - (e.clientX - r.left), (1 - v.y) / 2 * H - (e.clientY - r.top)); if (d < 28 && (!best || d < best.d)) best = { p, d }; }
    if (best) focus(best.p);
  }
}

// Set library v2: PBR-textured environments + 5 new sets (kitchen, hallway, park, beach, space).
// Every set is built around the origin with "front" = +z (where the camera usually is).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, PM, pbrMat, mesh, box, cyl, sph, rng, canvasTex, textPlane, fitText, emissive } from './util.js';
import { buildMountainHorizon } from './terrain.js';
import { createWaterSurface } from './water.js';
import { createDetailedTree, createDetailedPine, createDetailedPalm, createDetailedBush, scatterGrass } from './vegetation.js';
import { NEW_SETS } from './environments.js';

// ---------- shared pieces
const skyTex = {
  day: canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a78f0'); gr.addColorStop(1, '#c4e6ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.88)'; for (const [x, y, r] of [[60, 80, 26], [90, 74, 32], [120, 84, 24], [180, 150, 20], [205, 146, 26]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }),
  sunset: canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#463280'); gr.addColorStop(.55, '#ff925c'); gr.addColorStop(1, '#ffd98e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }),
  night: canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#04081c'); gr.addColorStop(1, '#1a2d66'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const r = rng(3); g.fillStyle = '#fff'; for (let i = 0; i < 45; i++) g.fillRect(r() * w, r() * h * .8, 2, 2); g.fillStyle = '#f6f3d0'; g.beginPath(); g.arc(190, 60, 22, 0, 7); g.fill(); }),
};
const _lampGlowTex = canvasTex(64, 64, (g, w, h) => {
  const q = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  q.addColorStop(0, 'rgba(255,222,155,0.85)'); q.addColorStop(0.4, 'rgba(255,180,95,0.22)'); q.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = q; g.fillRect(0, 0, w, h);
});
function windowPane(w, h, parent, x, y, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const mat = new THREE.MeshStandardMaterial({ map: skyTex.day, emissive: '#ffffff', emissiveMap: skyTex.day, emissiveIntensity: .85 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); g.add(p);
  const fm = PM('#f2f0ec', { roughness: .42, clearcoat: .2 });
  box(w + .3, .18, .2, fm, 0, h / 2, .05, g); box(w + .3, .18, .2, fm, 0, -h / 2, .05, g); box(.18, h, .2, fm, -w / 2, 0, .05, g); box(.18, h, .2, fm, w / 2, 0, .05, g); box(.1, h, .12, fm, 0, 0, .05, g); box(w, .1, .12, fm, 0, 0, .05, g);
  box(w + .6, .14, .5, fm, 0, -h / 2 - .1, .2, g);
  g.traverse(m => { if (m.isMesh) m.castShadow = false; });
  return (mood) => { mat.map = mat.emissiveMap = skyTex[mood] || skyTex.day; mat.emissiveIntensity = mood === 'night' ? .75 : .92; mat.needsUpdate = true; };
}
function lampPost(parent, x, z, lights) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  cyl(.09, .15, 4.6, PM('#26292e', { metalness: .78, roughness: .32 }), 0, 2.3, 0, g, 12);
  const bm = new THREE.MeshStandardMaterial({ color: '#fff5d6', emissive: '#ffd27a', emissiveIntensity: .28 });
  const halos = [];
  for (const s of [-1, 1]) {
    box(1.0, .08, .08, M('#26292e', { metalness: .7 }), s * .45, 4.5, 0, g);
    const b = sph(.26, bm, s * .9, 4.35, 0, g, 14); b.castShadow = false;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: _lampGlowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.set(s * .9, 4.35, 0); sp.scale.set(2.2, 2.2, 1); sp.visible = false; g.add(sp); halos.push(sp);
  }
  const L = new THREE.PointLight('#ffcf80', 0, 20, 1.5); L.position.set(0, 4.2, 0); g.add(L);
  lights.push({ L, bm, halos });
}
function lampsMood(lights, mood) {
  const on = mood === 'night' || mood === 'sunset';
  for (const { L, bm, halos } of lights) {
    L.intensity = mood === 'night' ? 20 : mood === 'sunset' ? 6 : 0;
    bm.emissiveIntensity = mood === 'night' ? 2.4 : mood === 'sunset' ? 1.25 : .28;
    if (halos) halos.forEach(h => { h.visible = on; });
  }
}
function pine(parent, x, z, s = 1) { const t = createDetailedPine(x, z, s, { seed: Math.round(x * 13 + z * 7) }); parent.add(t); return t; }
function palm(parent, x, z, s = 1, rot = 0) { const t = createDetailedPalm(x, z, s, rot); parent.add(t); return t; }
function roundTree(parent, x, z, s = 1, color = null) { const t = createDetailedTree(x, z, s, { color: color || undefined, seed: Math.round(x * 17 + z * 11) }); parent.add(t); return t; }
function bench(parent, x, z, yaw) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; parent.add(g); const wm = pbrMat('wood', 2); box(2.8, .12, .26, wm, 0, .92, -.28, g); box(2.8, .12, .26, wm, 0, .92, 0, g); box(2.8, .12, .26, wm, 0, .92, .28, g); box(2.8, .28, .12, wm, 0, 1.32, -.4, g); box(2.8, .28, .12, wm, 0, 1.66, -.42, g); for (const s of [-1.2, 1.2]) box(.16, .9, .78, PM('#2d3138', { metalness: .72, roughness: .32 }), s, .45, 0, g); return g; }
function ground(parent, size, mat, y = 0) { const p = mesh(new THREE.PlaneGeometry(size, size), mat, false, true); p.rotation.x = -Math.PI / 2; p.position.y = y; parent.add(p); return p; }
function hills(parent, seed = 13) { parent.add(buildMountainHorizon({ innerRadius: 112, outerRadius: 270, height: 44, seed, tint: '#4a6b48', rockTint: '#5d636e', snowLine: 0.72 })); }
function room(g, { w = 18, d = 14, h = 7, wall = '#e4d9be', low = '#3a68a8', floor = 'planks', floorRep = 4, ceiling = true }) {
  const fl = mesh(new THREE.PlaneGeometry(w + 18, d + 18), pbrMat(floor, floorRep + 2), false, true); fl.rotation.x = -Math.PI / 2; g.add(fl);
  const up = M(wall, { roughness: .94 }), lo = M(low, { roughness: .84 });
  const wallAt = (W, x, z, ry) => {
    const u = mesh(new THREE.PlaneGeometry(W, h - 2), up, false, true); u.position.set(x, 2 + (h - 2) / 2, z); u.rotation.y = ry; g.add(u);
    const l = mesh(new THREE.PlaneGeometry(W, 2), lo, false, true); l.position.set(x, 1, z); l.rotation.y = ry; g.add(l);
    // baseboard + chair-rail molding
    const bm = box(W, .24, .14, M('#f0eee8', { roughness: .68 }), x, .12, z, g); bm.rotation.y = ry;
    const cr = box(W, .1, .12, M('#f0eee8', { roughness: .65 }), x, 2.0, z, g); cr.rotation.y = ry;
  };
  wallAt(w, 0, -d / 2, 0); wallAt(d, -w / 2, 0, Math.PI / 2); wallAt(d, w / 2, 0, -Math.PI / 2);
  // Subtle enclosed back wall behind camera + oversized ceiling eliminates exterior sky leaks!
  const bw = mesh(new THREE.PlaneGeometry(w + 18, h + 2), M(wall, { roughness: .95, side: THREE.DoubleSide }), false, true);
  bw.position.set(0, h / 2, d / 2 + 9); bw.rotation.y = Math.PI; g.add(bw);
  if (ceiling) { const c = mesh(new THREE.PlaneGeometry(w + 18, d + 18), M('#d4d0c7', { roughness: 1.0, side: THREE.DoubleSide }), false, false); c.rotation.x = Math.PI / 2; c.position.y = h; g.add(c); }
  return { up, lo };
}
function ceilingPanels(g, positions, y = 6.94) { const pm = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#fff4e0', emissiveIntensity: 0.72, roughness: 0.65 }); for (const [x, z] of positions) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.6, .08, .6), pm); p.position.set(x, y, z); g.add(p); } return pm; }
function interiorLights(g, spots) { return spots.map(([x, y, z]) => { const L = new THREE.PointLight('#fff1d6', 7.5, 32, 1.45); L.position.set(x, Math.min(y, 5.2), z); g.add(L); return L; }); }
function poster(g, x, y, z, ry, w, h, draw) { const p = textPlane(w, h, draw); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; }
function plant(g, x, z, s = 1) { const p = new THREE.Group(); p.position.set(x, 0, z); p.scale.setScalar(s); g.add(p); cyl(.5, .4, .9, pbrMat('brick', 1, { color: '#b86846' }), 0, .45, 0, p, 16); p.add(createDetailedBush(0, 0, 0.72, { y: 0.6, color: '#398032' })); }
function desk(g, x, z, yaw = 0, { chair = true } = {}) { const d = new THREE.Group(); d.position.set(x, 0, z); d.rotation.y = yaw; g.add(d); const wm = pbrMat('wood', 2), mm = PM('#3a3d44', { metalness: .72, roughness: .35 }); box(2.4, .16, 1.35, wm, 0, 2.66, 1.55, d); for (const sx of [-1, 1]) box(.12, 2.64, .12, mm, sx * 1.05, 1.32, 1.55, d); if (chair) { box(1.8, .16, 1.5, wm, 0, 1.3, 0, d); box(1.8, 1.6, .14, wm, 0, 2.3, -.75, d); for (const sx of [-.8, .8]) for (const sz of [-.65, .65]) box(.1, 1.3, .1, mm, sx, .65, sz, d); } return d; }
function car(g, x, z, yaw, color) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = yaw; g.add(c);
  const bm = PM(color, { roughness: .22, metalness: .35, clearcoat: .95, clearcoatRoughness: .08 });
  const body = mesh(new RoundedBoxGeometry(5, 1.3, 2.4, 3, .3), bm); body.position.y = 1.15; c.add(body);
  const top = mesh(new RoundedBoxGeometry(2.8, 1.0, 2.2, 3, .3), bm); top.position.set(-.3, 2.2, 0); c.add(top);
  const glass = mesh(new RoundedBoxGeometry(2.88, .65, 2.04, 2, .08), PM('#8ac4ff', { roughness: .06, metalness: .55, clearcoat: 1, transparent: true, opacity: .82 })); glass.position.set(-.3, 2.22, 0); c.add(glass);
  const chrome = PM('#dce1e6', { metalness: .92, roughness: .18 });
  for (const sx of [-1.6, 1.6]) for (const sz of [-1.15, 1.15]) { const w = cyl(.55, .55, .4, M('#18191c', { roughness: .9 }), sx, .55, sz, c, 18); w.rotation.x = Math.PI / 2; cyl(.28, .28, .44, chrome, sx, .55, sz, c, 12).rotation.x = Math.PI / 2; }
  return c;
}
function house(g, x, z, color, roof, seed) {
  const h = new THREE.Group(); h.position.set(x, 0, z); g.add(h); const r = rng(seed); const W = 7 + r() * 2, H = 5 + r() * 2;
  box(W, H, 6, M(color, { roughness: .88 }), 0, H / 2, 0, h);
  const rf = mesh(new THREE.ConeGeometry(W * .78, 3, 4), pbrMat('roof', 2, { color: roof, flatShading: true })); rf.position.y = H + 1.5; rf.rotation.y = Math.PI / 4; rf.scale.z = .85; h.add(rf);
  box(1.4, 2.6, .12, pbrMat('wood', 1, { color: '#7a4526' }), -W / 4, 1.3, 3.02, h);
  const wins = [];
  for (const wx of [W / 6, W / 3 + .3]) {
    const wm = PM('#a8d8ff', { roughness: .12, metalness: .4, clearcoat: .8, emissive: '#ffd27a', emissiveIntensity: 0 });
    const wp = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), wm); wp.position.set(wx, H * .62, 3.02); h.add(wp); wins.push(wm);
    box(1.46, .1, .16, M('#f4f4f4'), wx, H * .62 - .68, 3.06, h);
  }
  return wins;
}
function flowerPatch(g, x, z, seed = 1) {
  const r = rng(seed); const cols = ['#ff5fa2', '#ffd166', '#ffffff', '#b388ff', '#ff7b54'];
  for (let i = 0; i < 6; i++) {
    const fx = x + (r() - .5) * 2.2, fz = z + (r() - .5) * 2.2;
    cyl(.04, .04, .55, M('#3f9e3a'), fx, .27, fz, g, 6);
    sph(.18, M(cols[i % cols.length], { roughness: .6 }), fx, .6, fz, g, 8);
  }
}

// ---------- SETS (9 upgraded + 5 new = 14)
export const SETS = {
  plaza(opts = {}) {
    const g = new THREE.Group(); const lights = []; const waters = [];
    const ocean = createWaterSurface({ mode: 'ocean', width: 900, depth: 900, y: -1.2, allowReflection: false, foamAmount: 0.25 });
    g.add(ocean.mesh); waters.push(ocean);
    const gr = mesh(new THREE.CircleGeometry(55, 64), pbrMat('asphalt', 14), false, true); gr.rotation.x = -Math.PI / 2; g.add(gr);
    const sk = mesh(new THREE.CylinderGeometry(55, 60, 1.2, 64, 1, true), pbrMat('stone', 8, { color: '#7ea25a' }), false, false); sk.position.y = -.6; g.add(sk);
    const ring = mesh(new THREE.RingGeometry(4.6, 6.6, 64), pbrMat('grass', 8), false, true); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
    const curb = mesh(new THREE.TorusGeometry(6.7, .18, 8, 64), pbrMat('stone', 6), false, true); curb.rotation.x = Math.PI / 2; curb.position.y = .1; g.add(curb);
    { const r = rng(8); for (let i = 0; i < 14; i++) { const a = r() * Math.PI * 2, d = 22 + r() * 26; const p = mesh(new THREE.CircleGeometry(4 + r() * 6, 24), pbrMat('grass', 8), false, true); p.rotation.x = -Math.PI / 2; p.position.set(Math.cos(a) * d, .02, Math.sin(a) * d); g.add(p); } }
    scatterGrass({ parent: g, count: 220, area: 68, seed: 808, excludeFn: (x, z) => { const d = Math.hypot(x, z); return d < 4.8 || (d > 6.5 && d < 20) || d > 50; }, scaleRange: [0.5, 0.9] });
    // fountain with animated concentric ripples
    const f = new THREE.Group(); g.add(f); const st = pbrMat('stone', 3);
    cyl(4.3, 4.5, 1.1, st, 0, 0, 0, f, 48);
    const fWater = createWaterSurface({ mode: 'fountain', shape: 'circle', radius: 3.95, y: 1.04, allowReflection: false });
    f.add(fWater.mesh); waters.push(fWater);
    cyl(1.4, 1.8, 1.8, st, 0, 1.9, 0, f, 32); cyl(2.3, 1.3, .5, st, 0, 3.0, 0, f, 32); cyl(.35, .5, 1.3, st, 0, 3.9, 0, f, 16); cyl(1.0, .45, .35, st, 0, 4.6, 0, f, 24);
    const dropTex = canvasTex(64, 64, (c) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.4, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
    const JETS = []; for (let i = 0; i < 10; i++) JETS.push({ a: i / 10 * Math.PI * 2, y0: 4.85, r0: .2, R: 3.4, h: 2.6, y1: 1.05, sp: .9 }); for (let i = 0; i < 14; i++) JETS.push({ a: i / 14 * Math.PI * 2 + .2, y0: 3.3, r0: 2.2, R: 3.7, h: 1.0, y1: 1.05, sp: 1.2 });
    const PER = 46; const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(JETS.length * PER * 3), 3));
    const dm = new THREE.PointsMaterial({ color: '#d6ecff', size: .24, map: dropTex, transparent: true, depthWrite: false, opacity: .88 });
    f.add(new THREE.Points(dg, dm));
    const update = (t) => {
      ocean.update(t); fWater.update(t);
      const p = dg.attributes.position.array; let k = 0; const r = rng(99);
      for (const j of JETS) for (let i = 0; i < PER; i++) { const s = ((i / PER + t * j.sp * .55 + r() * .02) % 1); const d = j.r0 + (j.R - j.r0) * s + (r() - .5) * .15, a = j.a + (r() - .5) * .05; p[k++] = Math.cos(a) * d; p[k++] = j.y0 + (j.y1 - j.y0) * s + 4 * j.h * s * (1 - s); p[k++] = Math.sin(a) * d; }
      dg.attributes.position.needsUpdate = true;
    };
    for (const a of [-Math.PI / 6, -Math.PI / 2, -5 * Math.PI / 6, Math.PI * 5 / 6, Math.PI / 6 + .05]) lampPost(g, Math.cos(a) * 10.5, Math.sin(a) * 10.5, lights);
    for (const a of [0, -Math.PI / 3, -2 * Math.PI / 3, Math.PI, 2.35]) bench(g, Math.cos(a) * 9, Math.sin(a) * 9, -a + Math.PI / 2);
    { const r = rng(42); for (let i = 0; i < 24; i++) { const a = r() * Math.PI * 2, d = 15 + r() * 30; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 9 && z > 6 && z < 34) continue; (r() < .55 ? pine : palm)(g, x, z, .9 + r() * .6, r() * 6); } }
    hills(g);
    if (opts.stage) { box(9, .6, 4, pbrMat('stone', 3), 0, .3, 7.0, g); }
    if (opts.stage) {
      const l = new THREE.Group(); l.position.set(0, .6, 8.45); g.add(l); const wm = pbrMat('wood', 2);
      box(2.6, 2.8, 1.1, wm, 0, 1.4, 0, l); const tp = box(2.9, .18, 1.5, wm, 0, 2.9, -.1, l); tp.rotation.x = -.18; box(3.0, .25, 1.5, wm, 0, .12, 0, l);
      const mic = cyl(.04, .04, .9, M('#222'), .5, 3.3, -.3, l, 8); mic.rotation.x = -.5; sph(.13, PM('#b5bcc4', { metalness: .9, roughness: .2 }), .5, 3.72, -.52, l, 12);
      const seal = textPlane(1.1, 1.1, (c, w, h) => { c.fillStyle = '#f2c230'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 2, 0, 7); c.fill(); c.fillStyle = '#b8860b'; c.beginPath(); c.arc(w / 2, h / 2, w * .38, 0, 7); c.fill(); fitText(c, ['★'], w, h, { color: '#fff3c0', maxSize: 150 }); }); seal.position.set(0, 1.8, .56); l.add(seal);
    }
    return {
      group: g, interior: false, update, waters,
      spots: { center: { pos: [0, 0, 8] }, front: { pos: [-2, 0, 9] }, left: { pos: [-6, 0, 9], yaw: 20 }, right: { pos: [6, 0, 9], yaw: -20 }, fountain: { pos: [0, 0, 5.4] }, bench: { pos: [9, 0, 0], yaw: -90, seat: .98 }, podium: { pos: [0, .6, 7.2] }, far: { pos: [0, 0, -9], yaw: 180 } },
      walkZone: { x: [-16, 16], z: [-12, 4] }, crowd: { center: [0, 0, 16], yaw: 180 },
      setMood(m) {
        lampsMood(lights, m);
        dm.color.set(m === 'night' ? '#4d8dff' : '#d9eeff');
        ocean.uniforms.uDeep.value.set(m === 'night' ? '#05122c' : '#072a4f');
        ocean.uniforms.uShallow.value.set(m === 'night' ? '#143868' : '#2498b4');
      },
    };
  },

  street() {
    const g = new THREE.Group(); const lights = [];
    ground(g, 300, pbrMat('grass', 40), -.02);
    box(300, .05, 9, pbrMat('asphalt', 30), 0, 0, 0, g).castShadow = false;
    for (let x = -60; x < 60; x += 6) box(3, .02, .3, M('#f5f5f5', { roughness: .75 }), x, .04, 0, g).castShadow = false;
    for (const z of [6.2, -6.2]) { box(300, .3, 3.4, pbrMat('concrete', 30), 0, .15, z, g).castShadow = false; box(300, .32, .3, pbrMat('stone', 18), 0, .16, z - Math.sign(z) * 1.7, g); }
    for (let i = 0; i < 6; i++) box(.9, .03, 6, M('#f5f5f5', { roughness: .8 }), 10 + i * 1.6, .04, 0, g).castShadow = false;
    const winMats = []; const cols = ['#f2d0a4', '#a8d5e2', '#f7a8a8', '#c7e9b0', '#f5e6a8', '#d6c1f0']; const roofs = ['#a84632', '#445a7c', '#6e4938'];
    for (let i = 0; i < 8; i++) winMats.push(...house(g, -36 + i * 10, -13, cols[i % cols.length], roofs[i % 3], i + 3));
    for (let i = -3; i <= 3; i++) lampPost(g, i * 14 + 4, -4.8, lights);
    car(g, -14, 2.4, 0, '#e8352e'); car(g, 24, -2.4, Math.PI, '#2b7bf0');
    for (let i = 0; i < 8; i++) roundTree(g, -40 + i * 11 + 5, -19, 1.2);
    hills(g, 21);
    const tl = new THREE.Group(); tl.position.set(8.3, 0, 4.8); g.add(tl); cyl(.12, .12, 5, PM('#2b2d31', { metalness: .7, roughness: .3 }), 0, 2.5, 0, tl, 10); box(.7, 1.9, .6, M('#222'), 0, 5.2, 0, tl); ['#ff3b30', '#ffcc00', '#34c759'].forEach((c, i) => sph(.22, emissive(c, i === 2 ? 2.2 : .15), 0, 5.8 - i * .6, .32, tl, 12));
    return {
      group: g, interior: false, spots: { sidewalk: { pos: [0, .3, 6.2] }, center: { pos: [0, 0, 1.5] }, road: { pos: [0, 0, 0] }, left: { pos: [-6, .3, 6.2], yaw: 90 }, right: { pos: [6, .3, 6.2], yaw: -90 }, door: { pos: [-6.5, .3, -6.0] }, crosswalk: { pos: [13, 0, 0], yaw: -90 } },
      walkZone: { x: [-20, 20], z: [-7, -5] }, crowd: { center: [0, .3, 6.5], yaw: 0 },
      setMood(m) { lampsMood(lights, m); for (const w of winMats) w.emissiveIntensity = m === 'night' ? 1.5 : 0; },
    };
  },

  living_room(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 18, d: 14, wall: opts.wall || '#e9d8b4', low: opts.trim || '#8a5a3a' });
    const sw = windowPane(4, 2.8, g, -2, 4.4, -6.95);
    const rug = mesh(new THREE.CylinderGeometry(3.6, 3.6, .04, 40), pbrMat('fabric', 4, { color: '#c0392b' }), false, true); rug.position.set(0, .03, 0); rug.scale.z = .7; g.add(rug);
    const so = new THREE.Group(); so.position.set(-5.4, 0, -.5); so.rotation.y = Math.PI / 2; g.add(so); const sm = pbrMat('fabric', 3, { color: opts.sofa || '#4a6fa5' });
    so.add(mesh(new RoundedBoxGeometry(6, 1.1, 2.4, 3, .3), sm)); so.children[0].position.y = .9; const bk = mesh(new RoundedBoxGeometry(6, 1.8, .8, 3, .3), sm); bk.position.set(0, 1.9, -1.0); so.add(bk); for (const s of [-1, 1]) { const a = mesh(new RoundedBoxGeometry(.8, 1.6, 2.4, 3, .3), sm); a.position.set(s * 3.1, 1.2, 0); so.add(a); }
    for (const s of [-1.2, 1.2]) { const c = mesh(new RoundedBoxGeometry(1.2, 1.0, .4, 2, .15), M('#f2c230', { roughness: .95 })); c.position.set(s, 1.9, -.5); c.rotation.x = -.2; so.add(c); }
    const tv = new THREE.Group(); tv.position.set(7.6, 0, -.5); tv.rotation.y = -Math.PI / 2; g.add(tv); box(4.5, 1.4, 1.4, pbrMat('wood', 2, { color: '#7a5234' }), 0, .7, 0, tv); box(4.6, 2.7, .2, PM('#111', { roughness: .25, clearcoat: .5 }), 0, 3.0, 0, tv);
    const scr = new THREE.MeshStandardMaterial({ color: '#203a7a', emissive: '#3a6fd8', emissiveIntensity: .7 }); const sp = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.4), scr); sp.position.set(0, 3.0, .11); tv.add(sp);
    box(3.2, .2, 1.8, pbrMat('wood', 2), -1, 1.3, -.5, g); for (const [x, z] of [[-2.4, -1.2], [.4, -1.2], [-2.4, .2], [.4, .2]]) box(.15, 1.3, .15, M('#5a3a24'), x, .65, z, g);
    const fl = new THREE.Group(); fl.position.set(-7, 0, -5.4); g.add(fl); cyl(.08, .08, 4.6, PM('#333', { metalness: .7 }), 0, 2.3, 0, fl, 10); const lampM = emissive('#ffe2a8', .45); cyl(.5, .8, .9, lampM, 0, 4.7, 0, fl, 20).castShadow = false;
    plant(g, 6.8, -5.5, 1.2); plant(g, -7.3, 5, 1);
    poster(g, 4, 4.6, -6.95, 0, 2.2, 1.6, (c, w, h) => { c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#4f9a35'; c.fillRect(20, h * .55, w - 40, h * .35); c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(w * .7, h * .35, 26, 0, 7); c.fill(); c.strokeStyle = '#5a3a24'; c.lineWidth = 16; c.strokeRect(0, 0, w, h); });
    const shelf = new THREE.Group(); shelf.position.set(-7.6, 0, 2.2); g.add(shelf); box(.8, 4.4, 3, pbrMat('wood', 2, { color: '#9c663e' }), 0, 2.2, 0, shelf); const r = rng(5); for (let y = 0; y < 3; y++) for (let i = 0; i < 6; i++) box(.6, .9, .25, M(['#e8352e', '#2b7bf0', '#f4c542', '#3cba54'][(i + y) % 4]), .1, .9 + y * 1.3, -1.2 + i * .45 + r() * .1, shelf);
    const lights = interiorLights(g, [[0, 6.2, 0]]);
    return {
      group: g, interior: true, spots: { sofa: { pos: [-5.2, 0, -.5], yaw: 90, seat: 1.45 }, sofa2: { pos: [-5.2, 0, 1.3], yaw: 90, seat: 1.45 }, center: { pos: [1.5, 0, 1.5] }, tv: { pos: [5.5, 0, 1.5], yaw: -90 }, window: { pos: [-2, 0, -4.5], yaw: 180 }, door: { pos: [6, 0, 4] } },
      setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 0 : 7.5; lampM.emissiveIntensity = m === 'night' ? 1.8 : .45; scr.emissiveIntensity = m === 'night' ? 1.6 : .7; },
      nightLight: { pos: [5, 4, 0], color: '#6b8cff', intensity: 20 },
    };
  },

  bedroom(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 16, d: 14, wall: opts.wall || '#bcd7f2', low: opts.trim || '#f4f4f4', floor: 'planks' });
    const sw = windowPane(3.6, 2.8, g, 4, 4.4, -6.95);
    const bed = new THREE.Group(); bed.position.set(-2.5, 0, -3.2); g.add(bed); const wm = pbrMat('wood', 2);
    box(3.6, 1.2, 6.6, wm, 0, .6, 0, bed); box(3.7, 2.8, .4, wm, 0, 1.4, -3.3, bed); box(3.4, .5, 6.2, M('#ffffff', { roughness: .9 }), 0, 1.45, 0, bed); const blanket = mesh(new RoundedBoxGeometry(3.6, .3, 4.0, 2, .12), pbrMat('fabric', 3, { color: opts.blanket || '#3a5fd8' })); blanket.position.set(0, 1.78, 1.0); bed.add(blanket);
    const pil = mesh(new RoundedBoxGeometry(2.4, .45, 1.1, 2, .2), M('#ffffff', { roughness: 1 })); pil.position.set(0, 1.9, -2.5); bed.add(pil);
    const ns = new THREE.Group(); ns.position.set(.6, 0, -5.6); g.add(ns); box(1.4, 1.6, 1.2, wm, 0, .8, 0, ns); const clk = new THREE.Group(); clk.position.set(0, 1.9, .1); ns.add(clk); box(.8, .55, .4, PM('#e8352e', { roughness: .25, clearcoat: .6 }), 0, 0, 0, clk); const disp = textPlane(.6, .3, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); fitText(c, ['7:00'], w, h, { color: '#ff4d4d', maxSize: 90 }); }, { emissiveI: 1.4 }); disp.position.z = .21; clk.add(disp);
    const wardrobe = new THREE.Group(); wardrobe.position.set(6.6, 0, -2); g.add(wardrobe); box(1.6, 5.5, 3.6, pbrMat('wood', 2, { color: '#a0704c' }), 0, 2.75, 0, wardrobe);
    const rug = mesh(new THREE.CylinderGeometry(2.4, 2.4, .04, 32), pbrMat('fabric', 3, { color: '#f2c230' }), false, true); rug.position.set(2, .03, 1.5); g.add(rug);
    poster(g, -7.95, 4.4, -1, Math.PI / 2, 2, 2.6, (c, w, h) => { c.fillStyle = '#222'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffdc1f'; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 54, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(w / 2 + Math.cos(a) * r, h * .45 + Math.sin(a) * r); } c.fill(); });
    const lights = interiorLights(g, [[0, 6.2, 0]]);
    return {
      group: g, interior: true, spots: { bed: { pos: [-2.5, 0, -3.0], yaw: 0, bed: 1.62 }, bedside: { pos: [-.2, 0, -.5], yaw: -60 }, center: { pos: [1.5, 0, 1.5] }, window: { pos: [4, 0, -4.5], yaw: 180 }, door: { pos: [5, 0, 4.5] } },
      setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 0 : 7.5; },
      nightLight: { pos: [4, 4.4, -4], color: '#6b8cff', intensity: 24 },
    };
  },

  classroom(opts = {}) {
    const real = !!opts.realisticScale;
    const g = new THREE.Group();
    room(g, { w: 18, d: 20, h: 7.0, wall: opts.wall || '#e6dcbe', low: opts.trim || '#2f5d8f', floor: opts.floor || 'tiles', floorRep: 6 });
    const winFns = [-4.5, 0.5, 5.5].map(z => windowPane(3.2, 2.6, g, -8.95, 4.1, z, Math.PI / 2));

    // Back wall chalkboard (facing camera so establishing/medium shots show rules or equations clearly!)
    const backBoardText = opts.board || (opts.ruleBoard ? opts.ruleBoard : 'MATH\n7 × 8 = ?');
    const board = textPlane(8.4, 3.1, (c, w, h) => {
      c.fillStyle = '#1b3528'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#6f4828'; c.lineWidth = 22; c.strokeRect(0, 0, w, h);
      fitText(c, String(backBoardText).split('\n'), w, h, { color: '#f4f4ea', maxSize: 108, font: "'BS Bold', 'FreeSans', sans-serif" });
    }, { px: 420 });
    board.position.set(-1.6, 4.2, -9.90); g.add(board);

    // Front wall chalkboard (behind default camera for reverse shots)
    const fboard = textPlane(9, 3.4, (c, w, h) => {
      c.fillStyle = '#1f3a2a'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#8a5a3a'; c.lineWidth = 24; c.strokeRect(0, 0, w, h);
      fitText(c, String(opts.frontBoard || 'CLASSROOM').split('\n'), w, h, { color: '#f4f4ea', maxSize: 112, font: "'BS Black'" });
    }, { px: 400 });
    fboard.position.set(0, 4.3, 9.9); fboard.rotation.y = Math.PI; g.add(fboard);
    const fw = mesh(new THREE.PlaneGeometry(18, 7), M(opts.wall || '#e6dcbe', { roughness: .9 }), false, true); fw.position.set(0, 3.5, 10); fw.rotation.y = Math.PI; g.add(fw);

    // Realistic classroom wooden door with brass lever handle at y = 2.0u (1.0m) on back-right wall
    const doorHeight = 4.4, doorW = 2.1;
    const doorGroup = new THREE.Group();
    doorGroup.position.set(6.2, 0, -9.84);
    g.add(doorGroup);
    const dFrameMat = pbrMat('wood', 1, { color: '#472c18' });
    const dLeafMat = pbrMat('wood', 2, { color: '#7a4b29' });
    box(0.2, doorHeight + 0.16, 0.24, dFrameMat, -doorW / 2 - 0.1, doorHeight / 2, 0, doorGroup);
    box(0.2, doorHeight + 0.16, 0.24, dFrameMat, doorW / 2 + 0.1, doorHeight / 2, 0, doorGroup);
    box(doorW + 0.4, 0.22, 0.24, dFrameMat, 0, doorHeight + 0.11, 0, doorGroup);
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-doorW / 2, 0, 0);
    doorGroup.add(doorPivot);
    box(doorW, doorHeight, 0.14, dLeafMat, doorW / 2, doorHeight / 2, 0, doorPivot);
    for (const py of [1.25, 3.05]) box(doorW * 0.72, 1.2, 0.18, M('#5e381e', { roughness: 0.72 }), doorW / 2, py, 0, doorPivot);
    // Upper frosted glass transom pane in door
    box(doorW * 0.56, 0.82, 0.19, PM('#b8dcf0', { roughness: 0.18, transparent: true, opacity: 0.65 }), doorW / 2, 3.25, 0, doorPivot);
    // Brass lever handle reachable by Aarav/adults
    const brass = PM('#d8b24c', { metalness: 0.88, roughness: 0.22 });
    cyl(0.065, 0.065, 0.1, brass, doorW - 0.28, 2.0, 0.1, doorPivot, 12).rotation.x = Math.PI / 2;
    box(0.28, 0.06, 0.06, brass, doorW - 0.36, 2.0, 0.16, doorPivot);

    // Mounted analog wall clock with animated ticking hands (back wall above/beside board)
    const clockG = new THREE.Group();
    clockG.position.set(3.55, 4.35, -9.80);
    g.add(clockG);
    const clockR = 0.92;
    const cBezel = mesh(new THREE.TorusGeometry(clockR, 0.08, 12, 36), PM('#2a2f38', { metalness: 0.8, roughness: 0.28 }));
    cBezel.position.z = 0.06; clockG.add(cBezel);
    const cBack = cyl(clockR + 0.04, clockR + 0.04, 0.14, M('#1e2228', { roughness: 0.7 }), 0, 0, -0.02, clockG, 32);
    cBack.rotation.x = Math.PI / 2;
    const dialTex = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#faf6ec'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); c.fill();
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const maj = i % 5 === 0;
        c.strokeStyle = maj ? '#111418' : '#6b7280'; c.lineWidth = maj ? 8 : 3;
        c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * (maj ? 186 : 204), h / 2 + Math.sin(a) * (maj ? 186 : 204));
        c.lineTo(w / 2 + Math.cos(a) * 224, h / 2 + Math.sin(a) * 224); c.stroke();
      }
      c.fillStyle = '#111418'; c.font = "900 46px 'BS Black', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let n = 1; n <= 12; n++) {
        const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
        c.fillText(String(n), w / 2 + Math.cos(a) * 146, h / 2 + Math.sin(a) * 146);
      }
    });
    const dial = mesh(new THREE.CircleGeometry(clockR - 0.04, 36), new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.5 }));
    dial.position.z = 0.065; clockG.add(dial);
    const hHand = new THREE.Group(); hHand.position.z = 0.09; clockG.add(hHand);
    box(0.06, 0.44, 0.02, M('#181a1e'), 0, 0.2, 0, hHand);
    const mHand = new THREE.Group(); mHand.position.z = 0.10; clockG.add(mHand);
    box(0.045, 0.62, 0.02, M('#181a1e'), 0, 0.28, 0, mHand);
    const sHand = new THREE.Group(); sHand.position.z = 0.11; clockG.add(sHand);
    box(0.022, 0.72, 0.018, emissive('#dc2626', 0.65), 0, 0.30, 0, sHand);
    cyl(0.055, 0.055, 0.05, PM('#dc2626', { metalness: 0.7, roughness: 0.25 }), 0, 0, 0.115, clockG, 14).rotation.x = Math.PI / 2;
    const batteryGlow = mesh(new THREE.SphereGeometry(0.18, 12, 10), new THREE.MeshBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: 0.0 }));
    batteryGlow.position.set(0, 0, 0.18); clockG.add(batteryGlow);

    // Desks (scaled to match realistic mode when setOpts.realisticScale is true)
    const desks = [[-4.4, 0.6], [0, 0.6], [4.4, 0.6], [-4.4, -3.6], [0, -3.6], [4.4, -3.6]];
    desks.forEach(([x, z]) => desk(g, x, z, 0, { realisticScale: real }));
    const tdesk = new THREE.Group(); tdesk.position.set(-5.8, 0, -6.4); g.add(tdesk);
    if (real) {
      box(2.8, 0.14, 1.35, pbrMat('wood', 2), 0, 1.56, 0, tdesk);
      box(2.6, 1.50, 1.2, pbrMat('wood', 2, { color: '#8f5d38' }), 0, 0.75, 0, tdesk);
    } else {
      box(3.4, .2, 1.6, pbrMat('wood', 2), 0, 2.6, 0, tdesk);
      box(3.2, 2.5, 1.4, pbrMat('wood', 2, { color: '#9c663e' }), 0, 1.25, 0, tdesk);
    }

    // Dynamic rising water plane inside the classroom (hidden when y <= 0.01)
    const wGeo = new THREE.PlaneGeometry(17.9, 19.9, 28, 28);
    wGeo.rotateX(-Math.PI / 2);
    const wBase = new Float32Array(wGeo.attributes.position.array);
    const wMat = new THREE.MeshPhysicalMaterial({
      color: '#1b7a98',
      roughness: 0.07,
      metalness: 0.14,
      transparent: true,
      opacity: 0.58,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      side: THREE.DoubleSide,
    });
    const waterMesh = new THREE.Mesh(wGeo, wMat);
    waterMesh.position.y = -1;
    waterMesh.visible = false;
    waterMesh.receiveShadow = true;
    g.add(waterMesh);
    const waterEdgeMat = new THREE.MeshBasicMaterial({ color: '#a8ecff', transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    const waterRim = new THREE.Mesh(new THREE.PlaneGeometry(17.8, 0.09), waterEdgeMat);
    waterRim.position.set(0, -1, -9.88);
    waterRim.visible = false;
    g.add(waterRim);

    const pm = ceilingPanels(g, [[-3, -4], [3, -4], [-3, 1], [3, 1], [-3, 6], [3, 6]]);
    const lights = interiorLights(g, [[0, 6.2, 1], [-4.5, 4.6, 5.2], [5.2, 4.8, -6.5]]);
    const seatH = real ? 0.90 : 1.38;
    const spots = {
      teacher: { pos: [0, 0, 7.2], yaw: 180 },
      board: { pos: [-1.6, 0, -7.8], yaw: 180 },
      center: { pos: [0, 0, 3.2] },
      door_inside: { pos: [6.2, 0, -8.3], yaw: 180 },
      escape: { pos: [6.2, 0, -9.2], yaw: 180 },
      wall_clock: { pos: [3.55, 4.35, -9.7] },
      under_clock: { pos: [3.55, 0, -8.2], yaw: 180 },
      window: { pos: [-7.2, 0, 0.5], yaw: -90 },
    };
    desks.forEach(([x, z], i) => spots['desk' + (i + 1)] = { pos: [x, 0, z], yaw: 0, seat: seatH });

    return {
      group: g, interior: true, spots, doorHeight,
      clockPos: [3.55, 4.35, -9.80],
      doorPos: [6.2, 2.0, -9.84],
      setWaterLevel(y, t = 0) {
        const show = y != null && y > 0.01;
        waterMesh.visible = show;
        waterRim.visible = show;
        if (!show) return;
        waterMesh.position.y = y;
        waterRim.position.y = y + 0.03;
        const arr = wGeo.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          const x = wBase[i], z = wBase[i + 2];
          arr[i + 1] = Math.sin(x * 0.85 + t * 3.1) * 0.04 + Math.cos(z * 0.95 - t * 2.5) * 0.03;
        }
        wGeo.attributes.position.needsUpdate = true;
        wGeo.computeVertexNormals();
      },
      setClockState({ effT = 0, stopped = false, highlight = 0 } = {}) {
        const secs = Math.floor(effT * 1.0);
        sHand.rotation.z = -(secs / 60) * Math.PI * 2;
        mHand.rotation.z = -(effT / 60) * Math.PI * 2;
        hHand.rotation.z = -((11.95 + effT / 3600) / 12) * Math.PI * 2;
        batteryGlow.material.opacity = highlight * (stopped ? 0.0 : 0.45);
      },
      setDoorState({ openAngle = 0, rattle = 0 } = {}) {
        doorPivot.rotation.y = openAngle + rattle;
      },
      setMood(m) {
        winFns.forEach(f => f(m));
        for (const L of lights) L.intensity = m === 'night' ? 1.8 : 7.5;
        pm.emissiveIntensity = m === 'night' ? 0.25 : 0.95;
      },
      nightLight: { pos: [3.2, 5.2, -5.5], color: '#5a7dff', intensity: 28 },
    };
  },

  office() {
    const g = new THREE.Group(); room(g, { w: 20, d: 16, wall: '#dfe4ea', low: '#9aa5b1', floor: 'carpet', floorRep: 6 });
    const city = canvasTex(512, 200, (c, w, h) => { c.fillStyle = '#9fd0ff'; c.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 26; i++) { const bw = 14 + r() * 30, bh = 40 + r() * 140, x = r() * w; c.fillStyle = `hsl(215,${15 + r() * 15}%,${45 + r() * 25}%)`; c.fillRect(x, h - bh, bw, bh); c.fillStyle = 'rgba(255,255,255,.5)'; for (let y = h - bh + 6; y < h - 6; y += 12) for (let xx = x + 4; xx < x + bw - 4; xx += 8) c.fillRect(xx, y, 4, 6); } });
    const cityN = canvasTex(512, 200, (c, w, h) => { c.fillStyle = '#081230'; c.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 26; i++) { const bw = 14 + r() * 30, bh = 40 + r() * 140, x = r() * w; c.fillStyle = '#121a33'; c.fillRect(x, h - bh, bw, bh); c.fillStyle = 'rgba(255,214,120,.9)'; for (let y = h - bh + 6; y < h - 6; y += 12) for (let xx = x + 4; xx < x + bw - 4; xx += 8) if (r() < .5) c.fillRect(xx, y, 4, 6); } });
    const cm = new THREE.MeshStandardMaterial({ map: city, emissive: '#ffffff', emissiveMap: city, emissiveIntensity: .95 }); const cw = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), cm); cw.position.set(0, 4.1, -7.95); g.add(cw);
    for (let x = -7; x <= 7; x += 3.5) box(.2, 4.6, .2, PM('#d0d4da', { metalness: .6 }), x, 4.1, -7.85, g);
    const screens = []; const pos = [[-4.5, -2], [0, -2], [4.5, -2], [-4.5, 2.5], [0, 2.5], [4.5, 2.5]];
    for (const [x, z] of pos) { const d = new THREE.Group(); d.position.set(x, 0, z); g.add(d); box(3.2, .16, 1.8, PM('#f2f2f2', { roughness: .35, clearcoat: .3 }), 0, 2.6, -1.0, d); for (const s of [-1, 1]) box(.12, 2.6, 1.6, PM('#bfc5cc', { metalness: .7 }), s * 1.5, 1.3, -1.0, d); box(1.8, 1.1, .1, M('#222'), 0, 3.4, -1.6, d); const sm = new THREE.MeshStandardMaterial({ color: '#2b7bf0', emissive: '#4a8cff', emissiveIntensity: .9 }); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.65, .95), sm); s.position.set(0, 3.4, -1.54); d.add(s); screens.push(sm); box(1, .05, .4, M('#333'), 0, 2.7, -.6, d); const ch = new THREE.Group(); d.add(ch); cyl(.9, .9, .25, M('#222'), 0, 1.3, .3, ch, 16); box(1.5, 1.6, .2, M('#222'), 0, 2.3, 1.0, ch); cyl(.08, .08, 1.2, PM('#888', { metalness: .8 }), 0, .6, .3, ch, 8); }
    const wc = new THREE.Group(); wc.position.set(8.5, 0, -6); g.add(wc); box(1.2, 2.8, 1.2, M('#e6e9ee'), 0, 1.4, 0, wc); cyl(.5, .5, 1.4, PM('#7fc4ff', { transparent: true, opacity: .72, roughness: .08, clearcoat: 1 }), 0, 3.5, 0, wc, 16);
    plant(g, -9, -7, 1.3); plant(g, 9, 6, 1.2);
    const pm = ceilingPanels(g, [[-5, -3], [0, -3], [5, -3], [-5, 3], [0, 3], [5, 3]]);
    const lights = interiorLights(g, [[0, 6.2, 0]]);
    const spots = { center: { pos: [0, 0, 5.5] }, cooler: { pos: [7, 0, -5], yaw: 90 }, window: { pos: [0, 0, -6.2], yaw: 180 } };
    pos.forEach(([x, z], i) => spots['desk' + (i + 1)] = { pos: [x, 0, z + .3], yaw: 180, seat: 1.43 });
    return { group: g, interior: true, spots, setMood(m) { cm.map = cm.emissiveMap = m === 'night' ? cityN : city; cm.needsUpdate = true; for (const L of lights) L.intensity = m === 'night' ? 0 : 7.5; pm.emissiveIntensity = m === 'night' ? 0 : .95; for (const s of screens) s.emissiveIntensity = m === 'night' ? 1.8 : .9; }, nightLight: { pos: [0, 4, 3], color: '#5a7dff', intensity: 24 } };
  },

  farm() {
    const g = new THREE.Group(); const lights = [];
    ground(g, 400, pbrMat('grass', 50));
    const path = mesh(new THREE.PlaneGeometry(5, 40), pbrMat('dirt', 6), false, true); path.rotation.x = -Math.PI / 2; path.position.set(0, .02, 0); g.add(path);
    const barn = new THREE.Group(); barn.position.set(0, 0, -16); g.add(barn); const red = pbrMat('planks', 3, { color: '#c84232' });
    box(14, 8, 10, red, 0, 4, 0, barn); for (const s of [-1, 1]) { const rf = box(14.6, .35, 6.6, pbrMat('roof', 3, { color: '#6b7078' }), 0, 9.9, s * 2.6, barn); rf.rotation.x = s * .62; } const gable = mesh(new THREE.CylinderGeometry(5.9, 5.9, 13.9, 3, 1), red); gable.rotation.set(-Math.PI / 2, 0, Math.PI / 2); gable.position.y = 8 + 5.9 * .5; gable.scale.set(.62, 1, 1); barn.add(gable);
    box(5, 6, .2, M('#8a2a1e'), 0, 3, 5.05, barn); for (const s of [-1, 1]) { const x1 = box(.3, 6.6, .25, M('#ffffff'), s * 1.25, 3, 5.15, barn); x1.rotation.z = s * .7; } box(5.4, .3, .3, M('#ffffff'), 0, 6.1, 5.15, barn); box(2, 1.6, .2, M('#ffffff'), 0, 9.2, 5.05, barn);
    for (let i = -6; i <= 6; i++) { if (Math.abs(i) < 1) continue; cyl(.15, .15, 2.2, pbrMat('bark', 1, { color: '#b5936a' }), i * 2.4, 1.1, 2, g, 8); }
    for (const y of [1.0, 1.8]) for (const s of [-1, 1]) box(13, .18, .12, pbrMat('wood', 2), s * 8.6, y, 2, g);
    for (const [x, z] of [[-7, -6], [-9, -4], [8, -7]]) { const h = cyl(1.1, 1.1, 1.8, M('#e3c25a', { roughness: 1 }), x, .9, z, g, 16); h.rotation.z = Math.PI / 2; }
    for (let i = 0; i < 10; i++) roundTree(g, -40 + i * 9, -34 - (i % 2) * 6, 1.4, i % 3 ? '#3f9e3a' : '#4fae45');
    hills(g, 31);
    const pole = new THREE.Group(); pole.position.set(4.5, 0, 2); g.add(pole); cyl(.18, .2, 2.6, pbrMat('bark', 1, { color: '#b5936a' }), 0, 1.3, 0, pole, 8);
    return { group: g, interior: false, spots: { barn: { pos: [0, 0, -9] }, field: { pos: [-3, 0, 5] }, center: { pos: [0, 0, 6] }, post: { pos: [4.5, 2.6, 2] }, fence: { pos: [7, 0, 3.4] } }, walkZone: { x: [-14, 14], z: [-8, -2] }, crowd: { center: [0, 0, 9], yaw: 180 }, setMood(m) { lampsMood(lights, m); } };
  },

  clinic() {
    const g = new THREE.Group(); room(g, { w: 16, d: 14, wall: '#e8f4f2', low: '#5ec2b7', floor: 'tiles', floorRep: 5 });
    const sw = windowPane(3, 2.4, g, 5, 4.4, -6.95);
    const ch = new THREE.Group(); ch.position.set(-1, 0, -1.5); g.add(ch); const cm = PM('#2f8fd8', { roughness: .28, clearcoat: .6 });
    cyl(.7, .9, 1.0, PM('#dfe4ea', { metalness: .55, roughness: .25 }), 0, .5, 0, ch, 18); const seat = mesh(new RoundedBoxGeometry(2.6, .5, 2.2, 2, .2), cm); seat.position.set(.4, 1.3, 0); ch.add(seat); const back = mesh(new RoundedBoxGeometry(.5, 3.2, 2.2, 2, .2), cm); back.position.set(-1.4, 2.6, 0); back.rotation.z = -.55; ch.add(back); const leg = mesh(new RoundedBoxGeometry(2.4, .4, 2.0, 2, .18), cm); leg.position.set(2.5, 1.05, 0); leg.rotation.z = -.25; ch.add(leg);
    const arm = new THREE.Group(); arm.position.set(-2.5, 0, -3); g.add(arm); cyl(.12, .12, 6, PM('#bfc5cc', { metalness: .8 }), 0, 3, 0, arm, 10); const lampHead = new THREE.Group(); lampHead.position.set(1.2, 6, 1.6); arm.add(lampHead); lampHead.add(mesh(new THREE.CylinderGeometry(.7, .4, .4, 20), M('#dfe4ea'))); const lamp = emissive('#fffbe8', 2.0); const lg = mesh(new THREE.CircleGeometry(.6, 20), lamp); lg.rotation.x = Math.PI / 2; lg.position.y = -.21; lampHead.add(lg); box(1.4, .1, .1, PM('#bfc5cc', { metalness: .8 }), .6, 6, .8, arm).rotation.y = -.9;
    const cab = new THREE.Group(); cab.position.set(0, 0, -6.2); g.add(cab); box(8, 2.6, 1.4, PM('#ffffff', { roughness: .35, clearcoat: .3 }), 0, 1.3, 0, cab); box(8.2, .2, 1.6, pbrMat('marble', 2), 0, 2.7, 0, cab); for (let i = 0; i < 4; i++) box(1.6, .1, .05, PM('#888', { metalness: .8 }), -3 + i * 2, 2, .72, cab);
    poster(g, -7.95, 4.4, 0, Math.PI / 2, 2.4, 3, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = '#5ec2b7'; c.fillRect(0, 0, w, 50); c.fillStyle = '#fff'; c.beginPath(); const x = w / 2, y = h * .55; c.moveTo(x - 50, y - 60); c.quadraticCurveTo(x, y - 90, x + 50, y - 60); c.lineTo(x + 40, y + 60); c.lineTo(x + 15, y + 60); c.lineTo(x, y + 10); c.lineTo(x - 15, y + 60); c.lineTo(x - 40, y + 60); c.closePath(); c.fill(); c.strokeStyle = '#5ec2b7'; c.lineWidth = 8; c.stroke(); });
    plant(g, 7, 5.5, 1.1);
    const lights = interiorLights(g, [[0, 6.2, 0]]);
    return { group: g, interior: true, spots: { chair: { pos: [-.6, 0, -1.5], yaw: 90, seat: 1.55, recline: .45 }, doctor: { pos: [-.6, 0, -4.0], yaw: 0 }, center: { pos: [2, 0, 2] }, door: { pos: [6, 0, 4.5] } }, setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 0 : 7.5; lamp.emissiveIntensity = m === 'night' ? .4 : 2.0; }, nightLight: { pos: [5, 4, -3], color: '#6b8cff', intensity: 22 } };
  },

  studio(opts = {}) {
    const g = new THREE.Group(); const c1 = opts.color || '#3a7bd5';
    const cyc = mesh(new THREE.CylinderGeometry(30, 30, 30, 48, 1, true, Math.PI * .5, Math.PI), M(c1, { side: THREE.BackSide, roughness: .95 }), false, true); cyc.position.set(0, 15, 0); g.add(cyc);
    ground(g, 80, M(c1, { roughness: .85 }));
    return { group: g, interior: false, spots: { center: { pos: [0, 0, 4] }, left: { pos: [-3, 0, 4], yaw: 20 }, right: { pos: [3, 0, 4], yaw: -20 } }, crowd: { center: [0, 0, 14], yaw: 180 }, setMood() { }, noSky: true };
  },

  // --- v2 NEW SETS ---
  kitchen() {
    const g = new THREE.Group(); room(g, { w: 20, d: 22, h: 7.4, wall: '#fff5e4', low: '#d9cbb3', floor: 'checker', floorRep: 6 });
    const sw = windowPane(3.8, 2.5, g, 0, 4.5, -10.95);
    const marble = pbrMat('marble', 3);
    const cab = PM('#f4f6f8', { roughness: .38, clearcoat: .25 });
    // back counter + stove + fridge
    box(11.5, 2.6, 2.0, cab, -1.5, 1.3, -9.9, g);
    box(11.8, .22, 2.2, marble, -1.5, 2.7, -9.9, g);
    // stove burners
    box(2.8, .12, 1.7, PM('#222', { metalness: .7, roughness: .25 }), -3.0, 2.84, -9.9, g);
    for (const [bx, bz] of [[-3.7, -10.2], [-2.3, -10.2], [-3.7, -9.5], [-2.3, -9.5]]) cyl(.32, .32, .05, M('#111'), bx, 2.91, bz, g, 14);
    // fridge
    const fr = mesh(new RoundedBoxGeometry(2.6, 5.8, 2.4, 3, .16), PM('#d8dee6', { metalness: .45, roughness: .24, clearcoat: .65 }));
    fr.position.set(6.4, 2.9, -9.6); g.add(fr);
    box(.1, 1.4, .12, PM('#9aa2aa', { metalness: .9 }), 5.45, 4.2, -8.35, g);
    box(.1, 1.2, .12, PM('#9aa2aa', { metalness: .9 }), 5.45, 2.0, -8.35, g);
    // kitchen island
    box(5.6, 2.5, 2.6, pbrMat('wood', 2, { color: '#9c724c' }), 0, 1.25, .6, g);
    box(6.0, .24, 3.0, marble, 0, 2.6, .6, g);
    const pm = ceilingPanels(g, [[-3.5, -2], [3.5, -2], [-3.5, 4], [3.5, 4]], 7.34);
    const lights = interiorLights(g, [[0, 5.6, -2], [0, 5.6, 4]]);
    plant(g, -8.2, -8.5, 1.0);
    return {
      group: g, interior: true,
      spots: { counter: { pos: [-1, 0, -7.2], yaw: 180 }, island: { pos: [0, 0, 3.2] }, fridge: { pos: [6.0, 0, -6.5], yaw: 180 }, center: { pos: [0, 0, 3.6] }, left: { pos: [-4.5, 0, 2.5], yaw: 30 }, right: { pos: [4.5, 0, 2.5], yaw: -30 } },
      setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 0 : 7.5; pm.emissiveIntensity = m === 'night' ? 0 : .95; },
      nightLight: { pos: [0, 4.5, -5], color: '#6b8cff', intensity: 18 },
    };
  },

  hallway() {
    const g = new THREE.Group(); room(g, { w: 12, d: 28, wall: '#e8edf2', low: '#64748b', floor: 'tiles', floorRep: 6 });
    const lockCol = '#2b5ca8';
    for (let z = -11; z <= 9; z += 2.2) {
      for (const s of [-1, 1]) {
        const l = mesh(new RoundedBoxGeometry(1.1, 5.2, 1.9, 2, .05), PM(lockCol, { metalness: .35, roughness: .42, clearcoat: .25 }));
        l.position.set(s * 5.4, 2.6, z); g.add(l);
        box(.06, .8, .5, M('#1e293b'), s * 4.84, 4.4, z, g);
      }
    }
    // classroom door at back wall (realistic 2.2m height, handle at 1.0m = y 2.0)
    box(2.2, 4.4, .2, pbrMat('wood', 1, { color: '#9c663e' }), 0, 2.2, -13.9, g);
    sph(.11, PM('#facc15', { metalness: .9, roughness: .2 }), 0.78, 2.0, -13.72, g, 10);
    const pm = ceilingPanels(g, [[0, -8], [0, -2], [0, 4], [0, 10]]);
    const lights = interiorLights(g, [[0, 6.2, -6], [0, 6.2, 4]]);
    return {
      group: g, interior: true, doorHeight: 4.4,
      spots: { center: { pos: [0, 0, 4] }, far: { pos: [0, 0, -9] }, left: { pos: [-3.2, 0, 2], yaw: 90 }, right: { pos: [3.2, 0, 2], yaw: -90 }, door: { pos: [0, 0, -11.5] } },
      walkZone: { x: [-2.4, 2.4], z: [-10, 6] }, crowd: { center: [0, 0, 10], yaw: 180 },
      setMood(m) { for (const L of lights) L.intensity = m === 'night' ? 4 : 22; pm.emissiveIntensity = m === 'night' ? .2 : .95; },
      nightLight: { pos: [0, 4.5, -10], color: '#5a7dff', intensity: 18 },
    };
  },

  park() {
    const g = new THREE.Group(); const lights = []; const waters = [];
    ground(g, 320, pbrMat('grass', 38));
    // planar-reflective pond with animated ripples
    const pond = createWaterSurface({ mode: 'pond', shape: 'circle', radius: 7.2, y: 0.05 });
    pond.mesh.position.set(-7, 0.05, -8); g.add(pond.mesh); waters.push(pond);
    const bank = mesh(new THREE.TorusGeometry(7.3, .28, 8, 48), pbrMat('stone', 8), false, true);
    bank.rotation.x = Math.PI / 2; bank.position.set(-7, .06, -8); g.add(bank);
    // winding path
    const p1 = mesh(new THREE.PlaneGeometry(5.5, 42), pbrMat('dirt', 6), false, true); p1.rotation.x = -Math.PI / 2; p1.position.set(1.5, .02, 2); g.add(p1);
    bench(g, 5.2, -1, -Math.PI / 2); bench(g, 5.2, 6, -Math.PI / 2);
    lampPost(g, -2.2, 4, lights); lampPost(g, 5.6, -6, lights);
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2; const d = 16 + (i % 3) * 8;
      const tx = Math.cos(a) * d, tz = Math.sin(a) * d;
      if (Math.abs(tx) < 6 && tz > 4) continue;
      if (Math.hypot(tx + 7, tz + 8) < 9.5) continue;
      (i % 4 === 0 ? pine : roundTree)(g, tx, tz, 1.0 + (i % 3) * .25, i % 3 === 0 ? '#3f9e3a' : '#4bae42');
    }
    scatterGrass({ parent: g, count: 520, area: 60, seed: 441, excludeFn: (x, z) => Math.hypot(x + 7, z + 8) < 7.8 || Math.abs(x - 1.5) < 3.0 });
    flowerPatch(g, 6, 3, 1); flowerPatch(g, -4, 2, 2); flowerPatch(g, 3, -10, 3);
    hills(g, 44);
    return {
      group: g, interior: false, waters, update(t) { pond.update(t); },
      spots: { center: { pos: [1.5, 0, 5] }, path: { pos: [1.5, 0, 1] }, bench: { pos: [5.2, 0, -1], yaw: -90, seat: .98 }, pond: { pos: [-1, 0, -3], yaw: -45 }, left: { pos: [-3.5, 0, 5], yaw: 20 }, right: { pos: [5.5, 0, 5], yaw: -20 } },
      walkZone: { x: [-12, 12], z: [-6, 4] }, crowd: { center: [1.5, 0, 13], yaw: 180 },
      setMood(m) { lampsMood(lights, m); pond.uniforms.uDeep.value.set(m === 'night' ? '#07182c' : '#0f2c34'); pond.uniforms.uShallow.value.set(m === 'night' ? '#123850' : '#388578'); },
    };
  },

  beach() {
    const g = new THREE.Group(); const waters = [];
    ground(g, 280, pbrMat('sand', 24));
    const sea = createWaterSurface({ mode: 'ocean', width: 420, depth: 180, y: 0.06, foamAmount: 0.72 });
    sea.mesh.position.set(0, 0.06, -96); g.add(sea.mesh); waters.push(sea);
    const wetSand = mesh(new THREE.PlaneGeometry(400, 6.5), pbrMat('sand', 18, { color: '#9c7e54', roughness: 0.35 }), false, true);
    wetSand.rotation.x = -Math.PI / 2; wetSand.position.set(0, 0.03, -6.2); g.add(wetSand);
    // beach umbrellas + lounge towel
    for (const [ux, uz, col] of [[-5, 2, '#e8352e'], [6, 1, '#2b7bf0']]) {
      cyl(.07, .07, 4.2, M('#d4d8de'), ux, 2.1, uz, g, 8);
      const top = mesh(new THREE.ConeGeometry(2.8, 1.0, 10), M(col, { roughness: .85 })); top.position.set(ux, 4.1, uz); g.add(top);
    }
    box(2.4, .05, 4.6, pbrMat('fabric', 2, { color: '#ff5fa2' }), -3.8, .03, 4.2, g);
    // surfboard
    const sb = mesh(new RoundedBoxGeometry(1.1, .14, 4.4, 3, .28), PM('#ffd166', { roughness: .22, clearcoat: .9 }));
    sb.position.set(5.2, 2.1, 4.5); sb.rotation.set(-.25, -.3, .2); g.add(sb);
    palm(g, -11, 5, 1.25, .4); palm(g, 11, 3, 1.35, -.8); palm(g, -16, -2, 1.1, 1.2); palm(g, 17, 6, 1.2, 2.1);
    return {
      group: g, interior: false, waters, update(t) { sea.update(t); },
      spots: { center: { pos: [0, 0, 5] }, water: { pos: [0, 0, -5] }, left: { pos: [-4, 0, 5], yaw: 20 }, right: { pos: [4, 0, 5], yaw: -20 }, towel: { pos: [-3.8, 0, 4.2], bed: .08 } },
      walkZone: { x: [-12, 12], z: [-4, 4] }, crowd: { center: [0, 0, 12], yaw: 180 },
      setMood(m) { sea.uniforms.uDeep.value.set(m === 'night' ? '#05152e' : '#072a4f'); sea.uniforms.uShallow.value.set(m === 'night' ? '#124066' : '#2498b4'); },
    };
  },

  space() {
    const g = new THREE.Group();
    ground(g, 320, pbrMat('stone', 28, { color: '#9ca3af' }));
    const r = rng(777);
    for (let i = 0; i < 18; i++) {
      const a = r() * Math.PI * 2, d = 12 + r() * 45;
      const cr = mesh(new THREE.TorusGeometry(1.6 + r() * 3.5, .45, 8, 20), pbrMat('stone', 2, { color: '#7b828e' }), false, true);
      cr.rotation.x = Math.PI / 2; cr.position.set(Math.cos(a) * d, .06, Math.sin(a) * d); g.add(cr);
    }
    // launch pad
    cyl(5.2, 5.6, .35, PM('#475569', { metalness: .65, roughness: .42 }), 0, .18, -6, g, 24);
    // glowing Earth in the sky
    const earth = sph(26, PM('#2d74f0', { roughness: .35, emissive: '#2563eb', emissiveIntensity: .6 }), -22, 42, -135, g, 28);
    for (const [cx, cy, cz, sc] of [[-12, 8, 20, 7], [6, -6, 22, 9], [-4, 14, 19, 6]]) {
      const land = sph(sc, M('#34d399', { roughness: .75, emissive: '#10b981', emissiveIntensity: .3 }), cx, cy, cz, earth, 12); land.scale.set(1.3, .8, .5);
    }
    for (const [cx, cy, cz, sc] of [[8, 12, 22, 5.5], [-14, -4, 21, 6.2], [2, 2, 24, 4.5]]) {
      const cl = sph(sc, M('#f8fafc', { roughness: .9, emissive: '#ffffff', emissiveIntensity: .28, transparent: true, opacity: .7 }), cx, cy, cz, earth, 10); cl.scale.set(1.7, .48, .3);
    }
    const atmos = sph(28.5, new THREE.MeshBasicMaterial({ color: '#60a5fa', transparent: true, opacity: .18, side: THREE.BackSide, fog: false }), -22, 42, -135, g, 24);
    void atmos;
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 5] }, pad: { pos: [0, .35, -6] }, left: { pos: [-5, 0, 5], yaw: 20 }, right: { pos: [5, 0, 5], yaw: -20 } },
      walkZone: { x: [-12, 12], z: [-4, 6] }, crowd: { center: [0, 0, 12], yaw: 180 },
      setMood() { },
    };
  },

  // --- v3 CINEMATIC ACTION SETS ---
  ocean_wave() {
    const g = new THREE.Group();
    // Wide turquoise glistening ocean surface
    const seaGeo = new THREE.PlaneGeometry(360, 360, 36, 36);
    const seaMat = PM('#0b849e', { roughness: .06, metalness: .38, clearcoat: 1, clearcoatRoughness: .06 });
    const sea = mesh(seaGeo, seaMat, false, true);
    sea.rotation.x = -Math.PI / 2; sea.position.y = -0.4; g.add(sea);

    // Giant curling turquoise wave barrel wrapping around +x / -y / top
    const segU = 40, segV = 28;
    const waveGeo = new THREE.BufferGeometry();
    const pos = [], uvs = [], idx = [];
    for (let v = 0; v <= segV; v++) {
      const vt = v / segV; // 0 = bottom trough, 1 = curling lip over head
      const ang = -0.15 + vt * 2.15;
      const rad = 11.2 - vt * 2.6;
      const wx = Math.cos(ang) * rad - 1.2;
      const wy = Math.sin(ang) * rad * 1.15 - 0.6;
      for (let u = 0; u <= segU; u++) {
        const ut = u / segU;
        const wz = -46 + ut * 76;
        const ripple = Math.sin(ut * 22 + vt * 8) * 0.22;
        pos.push(wx + ripple, wy + Math.cos(ut * 16 + vt * 6) * 0.12, wz);
        uvs.push(ut * 4, vt * 2);
      }
    }
    for (let v = 0; v < segV; v++) for (let u = 0; u < segU; u++) {
      const a = v * (segU + 1) + u, b = a + 1, c = a + segU + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    waveGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    waveGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    waveGeo.setIndex(idx);
    waveGeo.computeVertexNormals();
    const waveTex = canvasTex(512, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#045569');
      gr.addColorStop(0.45, '#0ca6b8');
      gr.addColorStop(0.82, '#3ae8d8');
      gr.addColorStop(1, '#e8ffff');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const r = rng(88);
      for (let i = 0; i < 240; i++) {
        c.fillStyle = `rgba(255,255,255,${0.06 + r() * 0.22})`;
        c.fillRect(r() * w, r() * h, 18 + r() * 64, 1 + r() * 3);
      }
    });
    const waveMat = PM('#14b8c8', { map: waveTex, roughness: .12, metalness: .18, clearcoat: 1, emissive: '#066678', emissiveIntensity: .35, side: THREE.DoubleSide });
    const wave = mesh(waveGeo, waveMat, false, true); g.add(wave);

    // Spray & sea-foam particle stream rushing through barrel
    const N = 320;
    const spGeo = new THREE.BufferGeometry();
    const spPos = new Float32Array(N * 3);
    const spSeed = [];
    const r = rng(303);
    for (let i = 0; i < N; i++) {
      spSeed.push({ x: -3 + r() * 12, y: r() * 9, z: -32 + r() * 48, sp: 10 + r() * 14, ph: r() * 6.28 });
    }
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const dropTex = canvasTex(32, 32, (c) => { const q = c.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,0.95)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 32, 32); });
    const spray = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: '#e6ffff', size: .55, map: dropTex, transparent: true, opacity: .78, depthWrite: false }));
    g.add(spray);

    const update = (t) => {
      const a = spGeo.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const s = spSeed[i];
        a[i * 3] = s.x + Math.sin(t * 2 + s.ph) * .45;
        a[i * 3 + 1] = s.y + Math.sin(t * 3 + s.ph) * .3;
        a[i * 3 + 2] = -32 + (((s.z + t * s.sp) % 48) + 48) % 48;
      }
      spGeo.attributes.position.needsUpdate = true;
      sea.position.y = -0.4 + Math.sin(t * 2.2) * 0.14;
    };
    return {
      group: g, interior: false, update,
      spots: { board: { pos: [0, 0.25, 2] }, barrel: { pos: [1.5, 0.25, -4] }, shoulder: { pos: [-4, 0.25, 6], yaw: 20 }, center: { pos: [0, 0.25, 2] } },
      setMood() { },
    };
  },

  cliff_road() {
    const g = new THREE.Group();
    // Asphalt coastal road running along Z
    box(16, .2, 180, pbrMat('asphalt', 12), 0, -0.1, -20, g).castShadow = false;
    for (let z = -90; z < 60; z += 9) box(.4, .03, 4.2, M('#f4f1ea', { roughness: .7 }), 0, .02, z, g).castShadow = false;
    // Left rocky cliff wall (natural sedimentary rock, no brick seams)
    const cliffMat = pbrMat('dirt', 5, { color: '#c4895c', flatShading: true, bumpScale: 0.14 });
    const r = rng(606);
    for (let i = 0; i < 24; i++) {
      const z = -90 + i * 7.5;
      const h = 14 + r() * 24;
      const c = mesh(new THREE.DodecahedronGeometry(9 + r() * 7, 1), cliffMat, true, true);
      c.scale.set(1.2, h / 12, 1.3);
      c.position.set(-19 - r() * 6, h * 0.35, z);
      g.add(c);
    }
    // Right guardrail overlooking the sea
    for (let z = -80; z < 50; z += 6) cyl(.14, .14, 1.6, PM('#9aa2aa', { metalness: .75, roughness: .35 }), 7.8, .8, z, g, 8);
    box(.28, .42, 130, PM('#cbd5e1', { metalness: .78, roughness: .32 }), 7.8, 1.35, -15, g);
    // Golden shimmering ocean far below on the right (+X)
    const sea = mesh(new THREE.PlaneGeometry(500, 500), PM('#16729e', { roughness: .08, metalness: .32, clearcoat: 1 }), false, false);
    sea.rotation.x = -Math.PI / 2; sea.position.set(180, -14, -40); g.add(sea);
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 4] }, road_left: { pos: [-3.2, 0, 4] }, road_right: { pos: [3.2, 0, 4] }, drums: { pos: [2.8, 0, -16] }, edge: { pos: [6.4, 0, 2], yaw: -90 } },
      setMood() { },
    };
  },

  cloud_deck() {
    const g = new THREE.Group();
    // Distant glittering ocean far beneath
    const sea = mesh(new THREE.PlaneGeometry(800, 800), PM('#156ea8', { roughness: .1, metalness: .3, clearcoat: 1 }), false, false);
    sea.rotation.x = -Math.PI / 2; sea.position.y = -48; g.add(sea);
    // Layered golden sunlit cloud sea rushing upward (skydiving illusion)
    const r = rng(909);
    const puffs = [];
    const cm = M('#fff4e8', { roughness: 1, emissive: '#ffcf9e', emissiveIntensity: .38 });
    for (let i = 0; i < 36; i++) {
      const cl = new THREE.Group();
      const x = (r() - .5) * 90, y = -34 + r() * 28, z = -70 + r() * 110;
      cl.position.set(x, y, z);
      for (let j = 0; j < 4; j++) {
        const s = mesh(new THREE.SphereGeometry(4 + r() * 5.5, 12, 8), cm, false, false);
        s.position.set((j - 1.5) * 5.5, (r() - .5) * 2.2, (r() - .5) * 4);
        s.scale.y = .58;
        cl.add(s);
      }
      g.add(cl);
      puffs.push({ cl, y0: y, sp: 10 + r() * 8 });
    }
    const update = (t) => {
      for (const p of puffs) {
        p.cl.position.y = -40 + (((p.y0 + 40 + t * p.sp) % 52) + 52) % 52;
      }
    };
    return {
      group: g, interior: false, update,
      spots: { center: { pos: [0, 2, 0] }, left: { pos: [-3, 2, 0] }, right: { pos: [3, 2, 0] }, high: { pos: [0, 8, -2] } },
      setMood() { },
    };
  },
  ...NEW_SETS,
};

export const SET_NAMES = Object.keys(SETS);

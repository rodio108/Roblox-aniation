// Props v2: hand-held items, vehicles, food, tech, fantasy gear, animals & nature objects.
// makeProp(type, opts) -> { obj, hold?, update?(t), faceAxis? }
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, PM, pbrMat, mesh, box, cyl, sph, textPlane, fitText, emissive, contactShadowTex } from './util.js';
import { createDetailedTree, createDetailedBush, createRockGeo } from './vegetation.js';
import { createPBRMaterial, makeMetalMat, makeGlassMat, applySubsurfaceApprox, computeTangentsSafe, createDecalMesh } from './materials.js';
import { createFireEffect } from './fire.js';

const rb = (w, h, d, r, mat) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);

function buildCarBase(color = '#c92e29', opts = {}) {
  const c = new THREE.Group();
  // 1. Metallic automotive clearcoat paint
  const bm = createPBRMaterial('automotive_paint', 2, { color, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.45 });
  // 2. Subtle matte dark lower rocker/undercarriage dirt panel (material separation!)
  const trimMat = createPBRMaterial('concrete', 2, { color: '#2b2d30', roughness: 0.9, metalness: 0.05 });
  const body = rb(5.2, 1.18, 2.5, 0.28, bm); body.position.y = 1.16; c.add(body);
  const skirt = rb(5.05, 0.28, 2.46, 0.08, trimMat); skirt.position.y = 0.62; c.add(skirt);
  const top = rb(opts.longTop ? 3.8 : 2.9, 1.05, 2.25, 0.28, bm); top.position.set(opts.longTop ? -0.35 : -0.3, 2.15, 0); c.add(top);

  // 3. Reflective Fresnel automotive glass
  const glass = makeGlassMat({ color: '#6ea8d8', opacity: 0.62 });
  const ws = rb(opts.longTop ? 3.88 : 2.98, 0.66, 2.08, 0.08, glass); ws.position.set(opts.longTop ? -0.35 : -0.3, 2.18, 0); c.add(ws);

  // 4. Exposed / worn chrome bumpers, grille & trim vs rusted lower edge
  const chrome = makeMetalMat('#dce3ec', { brushed: false });
  const rustTrim = makeMetalMat('#ffffff', { rusty: true });
  box(0.24, 0.3, 2.56, chrome, 2.58, 0.78, 0, c);
  box(0.24, 0.3, 2.56, opts.weathered ? rustTrim : chrome, -2.58, 0.78, 0, c);
  // Front radiator grille slats
  for (let i = -2; i <= 2; i++) box(0.08, 0.06, 1.25, trimMat, 2.61, 0.98 + i * 0.09, 0, c);
  // Door handles
  for (const sz of [-1.26, 1.26]) box(0.28, 0.06, 0.06, chrome, 0.2, 1.48, sz, c);

  // 5. Patterned vulcanized rubber tires strictly touching y = 0 + dedicated wheel contact shadow decals!
  const tireMat = createPBRMaterial('rubber', 3, { color: '#ffffff' });
  const shTex = contactShadowTex();
  const wheels = [];
  for (const sx of [-1.65, 1.65]) for (const sz of [-1.22, 1.22]) {
    const wg = new THREE.Group(); wg.position.set(sx, 0.56, sz); c.add(wg);
    const tire = cyl(0.56, 0.56, 0.44, tireMat, 0, 0, 0, wg, 24); tire.rotation.x = Math.PI / 2;
    const rim = cyl(0.32, 0.32, 0.47, chrome, 0, 0, 0, wg, 16); rim.rotation.x = Math.PI / 2;
    const hub = cyl(0.11, 0.11, 0.49, rustTrim, 0, 0, 0, wg, 12); hub.rotation.x = Math.PI / 2;
    wheels.push(wg);
    // Dedicated soft tire-to-road contact shadow flush on ground
    const wsh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.72),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    wsh.rotation.x = -Math.PI / 2; wsh.position.set(sx, 0.018, sz); wsh.renderOrder = 1; c.add(wsh);
  }
  // Full soft underbody contact shadow
  const ush = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 3.1),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.52, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  ush.rotation.x = -Math.PI / 2; ush.position.set(0, 0.014, 0); ush.renderOrder = 1; c.add(ush);

  // 6. Recessed headlight optics & glowing brake lights
  for (const sz of [-0.82, 0.82]) {
    cyl(0.24, 0.24, 0.08, chrome, 2.57, 1.28, sz, c, 14).rotation.z = Math.PI / 2;
    sph(0.18, emissive('#fff6c8', 2.2), 2.59, 1.28, sz, c, 12);
    box(0.1, 0.22, 0.44, emissive('#ff2a2a', 1.8), -2.6, 1.28, sz, c);
  }
  if (opts.weathered) {
    const mud = createDecalMesh({ kind: 'mud', width: 1.8, depth: 0.9, opacity: 0.55, seed: 31 });
    mud.position.set(1.1, 0.02, 1.38); c.add(mud);
  }
  return { c, wheels };
}

export const PROPS = {
  // --- original & upgraded core props ---
  bulb() { const g = new THREE.Group(); const gl = sph(.55, new THREE.MeshStandardMaterial({ color: '#fff3a0', emissive: '#ffd21f', emissiveIntensity: 2.6, roughness: .18 }), 0, .55, 0, g, 24); gl.scale.y = 1.08; gl.castShadow = false; cyl(.26, .32, .3, new THREE.MeshStandardMaterial({ color: '#fff3a0', emissive: '#ffd21f', emissiveIntensity: 1.5 }), 0, .02, 0, g, 16); for (let i = 0; i < 3; i++) cyl(.27, .27, .1, PM('#9aa2aa', { metalness: .88, roughness: .22 }), 0, -.18 - i * .12, 0, g, 16); sph(.12, M('#555'), 0, -.52, 0, g, 10); return { obj: g }; },
  phone(o = {}) { const g = new THREE.Group(); g.add(rb(.52, .94, .09, .04, PM('#121316', { roughness: .22, clearcoat: .8 }))); const s = new THREE.Mesh(new THREE.PlaneGeometry(.44, .82), emissive(o.color || '#4a8cff', 1.4)); s.position.z = .05; g.add(s); return { obj: g, hold: { pos: [0, -.1, .55], rot: [-1.3, 0, 0] } }; },
  book(o = {}) { const g = new THREE.Group(); box(.92, 1.22, .26, M(o.color || '#c0392b', { roughness: .65 }), 0, 0, 0, g); box(.82, 1.14, .28, M('#f4f1e8', { roughness: .9 }), .06, 0, 0, g); box(.14, 1.24, .28, M('#8a2319'), -.4, 0, 0, g); return { obj: g, hold: { pos: [0, 0, .6], rot: [-1.2, 0, 0] } }; },
  paper(o = {}) { const p = textPlane(.9, 1.2, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = o.color || '#e02525'; fitText(c, [o.text || 'TEST'], w, h * .4, { color: o.color || '#e02525', maxSize: 60 }); c.fillStyle = '#999'; for (let i = 0; i < 6; i++) c.fillRect(16, h * .42 + i * 22, w - 32, 6); }); const g = new THREE.Group(); g.add(p); p.material.side = THREE.DoubleSide; return { obj: g, hold: { pos: [0, 0, .55], rot: [-1.0, 0, 0] } }; },
  cup(o = {}) { const g = new THREE.Group(); cyl(.26, .2, .52, PM(o.color || '#ffffff', { roughness: .2, clearcoat: .9 }), 0, 0, 0, g, 18); const h = mesh(new THREE.TorusGeometry(.14, .04, 8, 16), PM(o.color || '#ffffff', { roughness: .2, clearcoat: .9 })); h.position.x = .28; g.add(h); cyl(.22, .22, .04, M('#4a2c16', { roughness: .1 }), 0, .24, 0, g, 14); return { obj: g, hold: { pos: [0, 0, .35], rot: [0, 0, 0] } }; },
  coffee(o = {}) { const g = new THREE.Group(); cyl(.28, .2, .68, M('#f4f1ea', { roughness: .8 }), 0, 0, 0, g, 16); cyl(.27, .24, .26, M(o.color || '#9a6b43', { roughness: .9 }), 0, -.04, 0, g, 16); cyl(.31, .3, .1, M('#222', { roughness: .4 }), 0, .36, 0, g, 16); return { obj: g, hold: { pos: [0, 0, .38], rot: [0, 0, 0] } }; },
  pizza() { const g = new THREE.Group(); const s = mesh(new THREE.CylinderGeometry(.95, .95, .09, 3, 1, false, 0, Math.PI / 3), M('#f2b53c', { roughness: .6 })); g.add(s); for (let i = 0; i < 4; i++) sph(.09, M('#c0392b'), .22 + i * .14, .06, .14 + (i % 2) * .16, g, 8); return { obj: g, hold: { pos: [0, 0, .5], rot: [-1.4, 0, 0] } }; },
  trophy() { const g = new THREE.Group(); const gold = PM('#f2c230', { metalness: .92, roughness: .16, clearcoat: .5 }); cyl(.52, .26, .74, gold, 0, .92, 0, g, 22); cyl(.09, .1, .52, gold, 0, .36, 0, g, 10); box(.76, .24, .76, pbrMat('marble', 1, { color: '#2b2623' }), 0, .1, 0, g); for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(.22, .05, 8, 16), gold); h.position.set(s * .56, .96, 0); h.rotation.y = Math.PI / 2; g.add(h); } return { obj: g, hold: { pos: [0, 0, .5], rot: [-1.57, 0, 0] } }; },
  money() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) box(1.0, .12, .5, M('#5cb85c', { roughness: .75 }), 0, i * .13, 0, g); box(.22, .54, .52, M('#f4f1e8', { roughness: .85 }), 0, .2, 0, g); return { obj: g, hold: { pos: [0, 0, .45], rot: [-1.4, 0, 0] } }; },
  gavel() { const g = new THREE.Group(); const w = pbrMat('wood', 1); const h = cyl(.06, .06, 1.1, w, 0, 0, .45, g, 10); h.rotation.x = Math.PI / 2; const hd = cyl(.22, .22, .72, w, 0, 0, 1.0, g, 16); hd.rotation.z = Math.PI / 2; return { obj: g, hold: { pos: [0, .15, 0], rot: [0, 0, 0] } }; },
  mic() { const g = new THREE.Group(); cyl(.07, .05, .72, PM('#222', { roughness: .35, metalness: .3 }), 0, 0, 0, g, 12); sph(.17, PM('#b5bcc4', { metalness: .9, roughness: .22 }), 0, .42, 0, g, 14); return { obj: g, hold: { pos: [0, 0, .3], rot: [-1.0, 0, 0] } }; },
  balloon(o = {}) { const g = new THREE.Group(); sph(.72, PM(o.color || '#e8352e', { roughness: .14, clearcoat: 1 }), 0, 3.2, 0, g, 20).scale.y = 1.22; cyl(.012, .012, 2.6, M('#eee'), 0, 1.4, 0, g, 6); return { obj: g, hold: { pos: [0, 0, 0], rot: [0, 0, 0] }, update(t) { g.rotation.z = .08 * Math.sin(t * 2); } }; },
  cake() { const g = new THREE.Group(); cyl(1.25, 1.25, .92, M('#f7c4d4', { roughness: .75 }), 0, .46, 0, g, 28); cyl(1.27, 1.27, .2, M('#ffffff', { roughness: .6 }), 0, .86, 0, g, 28); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; cyl(.05, .05, .42, M('#4a8cff'), Math.cos(a) * .72, 1.12, Math.sin(a) * .72, g, 8); sph(.08, emissive('#ffb020', 3), Math.cos(a) * .72, 1.4, Math.sin(a) * .72, g, 8); } return { obj: g }; },
  alarm() { const g = new THREE.Group(); g.add(rb(.84, .58, .42, .08, PM('#e8352e', { roughness: .25, clearcoat: .6 }))); const d = textPlane(.62, .32, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); fitText(c, ['7:00'], w, h, { color: '#ff4d4d', maxSize: 90 }); }, { emissiveI: 1.4 }); d.position.set(0, 0, .22); g.add(d); g.position.y = .29; return { obj: g, update(t) { g.rotation.z = .06 * Math.sin(t * 60); } }; },
  laptop() { const g = new THREE.Group(); g.add(rb(1.64, .09, 1.14, .03, PM('#c5cbd2', { metalness: .72, roughness: .25 }))); const lid = new THREE.Group(); lid.position.set(0, .05, -.56); lid.rotation.x = -1.8; g.add(lid); lid.add(rb(1.64, 1.12, .06, .03, PM('#c5cbd2', { metalness: .72, roughness: .25 })).translateY(.55)); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.46, .96), emissive('#4a8cff', 1.2)); s.position.set(0, .55, .04); lid.add(s); return { obj: g }; },
  sign(o = {}) { const g = new THREE.Group(); cyl(.11, .11, 3.1, pbrMat('wood', 1), 0, 1.55, 0, g, 10); const p = textPlane(3.2, 1.6, (c, w, h) => { c.fillStyle = o.bg || '#fbf6ea'; c.fillRect(0, 0, w, h); c.strokeStyle = o.border || '#e1262c'; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18); fitText(c, String(o.text || 'SIGN').split('\n'), w, h, { color: o.color || '#e1262c', maxSize: 120 }); }); p.position.y = 3.4; g.add(p); const b = p.clone(); b.rotation.y = Math.PI; b.position.z = -.02; g.add(b); return { obj: g }; },
  box(o = {}) { const g = new THREE.Group(); const b = rb(1.4, 1.2, 1.2, .08, M(o.color || '#c8a06a', { roughness: .85 })); b.position.y = .6; g.add(b); box(1.42, .12, .3, M('#a07a40', { roughness: .7 }), 0, 1.2, 0, g); return { obj: g }; },
  ball(o = {}) { const g = new THREE.Group(); sph(.5, PM(o.color || '#f28c1c', { roughness: .42, clearcoat: .3 }), 0, .5, 0, g, 20); return { obj: g }; },
  tv(o = {}) { const g = new THREE.Group(); g.add(rb(3.2, 2.0, .2, .05, PM('#111', { roughness: .3, clearcoat: .4 }))); const s = new THREE.Mesh(new THREE.PlaneGeometry(2.96, 1.78), emissive(o.color || '#3a6fd8', 1.2)); s.position.z = .11; g.add(s); return { obj: g }; },
  table(o = {}) { const g = new THREE.Group(); box(3.2, .22, 2, pbrMat('wood', 2, { color: o.color || '#ffffff' }), 0, 2.6, 0, g); for (const sx of [-1.4, 1.4]) for (const sz of [-.8, .8]) box(.16, 2.6, .16, M('#4a2f1d'), sx, 1.3, sz, g); return { obj: g }; },
  chair(o = {}) { const g = new THREE.Group(); const wm = pbrMat('wood', 1, { color: o.color || '#ffffff' }); box(1.8, .18, 1.5, wm, 0, 1.3, 0, g); box(1.8, 1.6, .14, wm, 0, 2.3, -.75, g); for (const sx of [-.8, .8]) for (const sz of [-.65, .65]) box(.1, 1.3, .1, M('#3a3d44', { metalness: .6 }), sx, .65, sz, g); return { obj: g }; },
  podium() { const l = new THREE.Group(); const wm = pbrMat('wood', 2); box(2.6, 2.8, 1.1, wm, 0, 1.4, 0, l); const tp = box(2.9, .18, 1.5, wm, 0, 2.9, -.1, l); tp.rotation.x = -.18; return { obj: l }; },
  bed(o = {}) { const g = new THREE.Group(); box(3.6, 1.2, 6.6, pbrMat('wood', 2), 0, .6, 0, g); box(3.4, .5, 6.2, M('#ffffff', { roughness: .9 }), 0, 1.45, 0, g); const bl = rb(3.6, .3, 4.0, .14, M(o.color || '#3a5fd8', { roughness: .95 })); bl.position.set(0, 1.78, 1.0); g.add(bl); return { obj: g }; },
  tree(o = {}) { return { obj: createDetailedTree(0, 0, o.scale || 1, { color: o.color, season: o.season || 'summer', seed: 42 }) }; },
  rock() { const g = new THREE.Group(); const r = mesh(createRockGeo(17, 2), pbrMat('rock', 2)); r.position.y = 0.45; g.add(r); return { obj: g }; },
  sword() { const g = new THREE.Group(); box(.13, 2.1, .05, PM('#e2e8f0', { metalness: .95, roughness: .15 }), 0, 1.25, 0, g); box(.68, .12, .14, PM('#f2c230', { metalness: .88, roughness: .22 }), 0, .2, 0, g); cyl(.06, .06, .45, M('#5a3216'), 0, 0, 0, g, 8); return { obj: g, hold: { pos: [0, -.1, .2], rot: [-1.57, 0, 0] } }; },

  // --- v2 vehicles ---
  car(o = {}) { const { c, wheels } = buildCarBase(o.color || '#e8352e'); return { obj: c, update(t) { wheels.forEach(w => (w.rotation.z = -t * 8)); }, faceAxis: 'x' }; },
  police_car() {
    const { c, wheels } = buildCarBase('#1c2c52', { longTop: false });
    box(2.5, 1.27, 2.52, PM('#f4f6f9', { roughness: .22, clearcoat: .9 }), 0, 1.15, 0, c);
    const barR = box(.3, .22, .65, emissive('#ff2a2a', 2.4), -.3, 2.8, -.42, c);
    const barB = box(.3, .22, .65, emissive('#2a8cff', 2.4), -.3, 2.8, .42, c);
    return { obj: c, update(t) { wheels.forEach(w => (w.rotation.z = -t * 8)); const b = Math.sin(t * 14) > 0; barR.material.emissiveIntensity = b ? 3.2 : 0.3; barB.material.emissiveIntensity = b ? 0.3 : 3.2; }, faceAxis: 'x' };
  },
  ambulance() {
    const { c, wheels } = buildCarBase('#f4f6f9', { longTop: true });
    box(4.6, .24, 2.54, M('#e8352e'), -.2, 1.15, 0, c);
    box(.65, .2, .12, M('#e8352e'), -.5, 2.1, 1.14, c); box(.2, .65, .12, M('#e8352e'), -.5, 2.1, 1.14, c);
    const bar = box(.32, .22, 1.3, emissive('#ff2a2a', 2.2), .9, 2.8, 0, c);
    return { obj: c, update(t) { wheels.forEach(w => (w.rotation.z = -t * 8)); bar.material.emissiveIntensity = 0.8 + 2.2 * Math.abs(Math.sin(t * 10)); }, faceAxis: 'x' };
  },
  bus(o = {}) {
    const c = new THREE.Group();
    const body = rb(9.2, 2.9, 2.8, .28, PM(o.color || '#f4c20d', { roughness: .28, clearcoat: .75 })); body.position.y = 2.05; c.add(body);
    const win = rb(8.2, .95, 2.84, .08, PM('#8ac4ff', { roughness: .08, metalness: .45 })); win.position.set(0, 2.65, 0); c.add(win);
    const wheels = [];
    for (const sx of [-2.9, 2.9]) for (const sz of [-1.35, 1.35]) {
      const wg = new THREE.Group(); wg.position.set(sx, .65, sz); c.add(wg);
      cyl(.65, .65, .44, M('#18191c', { roughness: .9 }), 0, 0, 0, wg, 20).rotation.x = Math.PI / 2;
      wheels.push(wg);
    }
    return { obj: c, update(t) { wheels.forEach(w => (w.rotation.z = -t * 6)); }, faceAxis: 'x' };
  },
  bike(o = {}) {
    const g = new THREE.Group(); const fm = PM(o.color || '#e8352e', { roughness: .25, clearcoat: .7 });
    const wh = [];
    for (const x of [-1.0, 1.0]) {
      const w = mesh(new THREE.TorusGeometry(.55, .09, 8, 20), M('#18191c', { roughness: .85 }));
      w.position.set(x, .62, 0); g.add(w); wh.push(w);
    }
    box(1.9, .1, .1, fm, 0, 1.05, 0, g).rotation.z = .12;
    box(.1, 1.05, .1, fm, .85, 1.25, 0, g);
    box(.1, .1, .9, M('#222'), .85, 1.75, 0, g);
    box(.45, .12, .25, M('#222'), -.35, 1.38, 0, g);
    return { obj: g, update(t) { wh.forEach(w => (w.rotation.z = -t * 7)); }, faceAxis: 'x' };
  },
  skateboard(o = {}) {
    const g = new THREE.Group();
    g.add(rb(2.2, .12, .68, .05, M(o.color || '#ff4d6d', { roughness: .45 })).translateY(.28));
    for (const sx of [-.65, .65]) for (const sz of [-.24, .24]) cyl(.12, .12, .12, M('#f4f4f4'), sx, .12, sz, g, 12).rotation.x = Math.PI / 2;
    return { obj: g };
  },
  rocket() {
    const g = new THREE.Group();
    cyl(.85, 1.05, 5.0, PM('#f1f5f9', { roughness: .25, clearcoat: .8 }), 0, 3.2, 0, g, 24);
    const nose = mesh(new THREE.ConeGeometry(.85, 2.0, 24), PM('#e8352e', { roughness: .25, clearcoat: .8 })); nose.position.y = 6.7; g.add(nose);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2; const fin = box(.14, 1.7, 1.1, PM('#e8352e', { roughness: .3 }), Math.cos(a) * 1.1, 1.15, Math.sin(a) * 1.1, g);
      fin.rotation.y = -a + Math.PI / 2;
    }
    sph(.38, PM('#38bdf8', { metalness: .85, roughness: .1, clearcoat: 1 }), 0, 4.1, .9, g, 16);
    const flame = mesh(new THREE.ConeGeometry(.62, 1.8, 14), emissive('#ff9f1c', 2.8)); flame.rotation.x = Math.PI; flame.position.y = -.1; g.add(flame);
    return { obj: g, update(t) { flame.scale.y = .8 + .35 * Math.sin(t * 28); } };
  },

  // --- v2 food ---
  burger() {
    const g = new THREE.Group();
    cyl(.56, .52, .22, M('#d49a55', { roughness: .85 }), 0, .11, 0, g, 18);
    cyl(.58, .58, .18, M('#5c3317', { roughness: .9 }), 0, .31, 0, g, 18);
    cyl(.6, .6, .08, M('#facc15', { roughness: .5 }), 0, .44, 0, g, 4);
    cyl(.6, .6, .08, M('#4caf50', { roughness: .8 }), 0, .52, 0, g, 16);
    const top = sph(.56, M('#e0a55e', { roughness: .8 }), 0, .56, 0, g, 18); top.scale.y = .52;
    return { obj: g, hold: { pos: [0, .1, .45], rot: [0, 0, 0] } };
  },
  donut(o = {}) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.TorusGeometry(.42, .18, 14, 24), M('#d89c5e', { roughness: .8 })));
    const ic = mesh(new THREE.TorusGeometry(.42, .16, 12, 24), PM(o.color || '#ff5fa2', { roughness: .22, clearcoat: .9 })); ic.position.y = .05; g.add(ic);
    g.rotation.x = Math.PI / 2;
    return { obj: g, hold: { pos: [0, 0, .4], rot: [0, 0, 0] } };
  },
  icecream(o = {}) {
    const g = new THREE.Group();
    const cone = mesh(new THREE.ConeGeometry(.3, .9, 14), M('#d6a265', { roughness: .9 })); cone.rotation.x = Math.PI; cone.position.y = .1; g.add(cone);
    sph(.34, M(o.color || '#ff85b3', { roughness: .5 }), 0, .62, 0, g, 16);
    sph(.28, M('#fff3d6', { roughness: .5 }), 0, 1.0, 0, g, 14);
    return { obj: g, hold: { pos: [0, .2, .35], rot: [0, 0, 0] } };
  },
  fries() {
    const g = new THREE.Group();
    box(.62, .72, .38, M('#e8352e', { roughness: .5 }), 0, .36, 0, g);
    for (let i = -2; i <= 2; i++) box(.1, .52 + (i % 2) * .12, .1, M('#facc15', { roughness: .7 }), i * .1, .82, (i % 2 - .5) * .08, g).rotation.z = i * .06;
    return { obj: g, hold: { pos: [0, .1, .4], rot: [0, 0, 0] } };
  },
  soda(o = {}) {
    const g = new THREE.Group();
    cyl(.26, .2, .85, M(o.color || '#e8352e', { roughness: .5 }), 0, .42, 0, g, 16);
    cyl(.28, .28, .08, M('#f4f4f4'), 0, .86, 0, g, 16);
    cyl(.035, .035, .45, M('#ff4d6d'), .06, 1.06, 0, g, 8).rotation.z = -.2;
    return { obj: g, hold: { pos: [0, .1, .36], rot: [0, 0, 0] } };
  },
  apple(o = {}) {
    const g = new THREE.Group();
    sph(.32, PM(o.color || '#e8352e', { roughness: .22, clearcoat: .85 }), 0, .3, 0, g, 16);
    cyl(.03, .03, .18, M('#5a3a1e'), 0, .64, 0, g, 6);
    box(.18, .04, .1, M('#3f9e3a'), .1, .66, 0, g).rotation.z = .35;
    return { obj: g, hold: { pos: [0, 0, .34], rot: [0, 0, 0] } };
  },

  // --- v2 tech & gear ---
  pc() {
    const g = new THREE.Group();
    box(2.4, 1.4, .14, PM('#181a20', { roughness: .3 }), 0, 1.4, 0, g);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), emissive('#4cc9f0', 1.2)); scr.position.set(0, 1.4, .08); g.add(scr);
    box(.25, .6, .2, M('#222'), 0, .4, -.1, g); box(.9, .1, .6, M('#222'), 0, .05, -.1, g);
    box(.7, 1.5, 1.3, PM('#111318', { roughness: .25, clearcoat: .5 }), 1.8, .75, -.1, g);
    box(.08, 1.1, .08, emissive('#a855f7', 2.0), 1.44, .75, .56, g);
    return { obj: g };
  },
  controller() {
    const g = new THREE.Group();
    g.add(rb(.95, .36, .42, .12, PM('#1f2937', { roughness: .35, clearcoat: .5 })));
    sph(.09, emissive('#22c55e', 1.5), .25, .18, .12, g, 8);
    sph(.09, emissive('#ef4444', 1.5), .32, .1, .16, g, 8);
    return { obj: g, hold: { pos: [0, -.05, .42], rot: [-1.1, 0, 0] } };
  },
  flashlight() {
    const g = new THREE.Group();
    cyl(.14, .12, .95, PM('#27272a', { metalness: .65, roughness: .3 }), 0, 0, 0, g, 12).rotation.x = Math.PI / 2;
    cyl(.2, .14, .22, PM('#facc15', { roughness: .3 }), 0, 0, .54, g, 12).rotation.x = Math.PI / 2;
    cyl(.17, .17, .04, emissive('#fff6c8', 2.5), 0, 0, .65, g, 12).rotation.x = Math.PI / 2;
    return { obj: g, hold: { pos: [0, -.1, .45], rot: [-1.57, 0, 0] } };
  },
  umbrella(o = {}) {
    const g = new THREE.Group();
    cyl(.05, .05, 2.8, M('#3a3d44', { metalness: .7 }), 0, 1.4, 0, g, 8);
    const dome = sph(1.85, PM(o.color || '#e8352e', { roughness: .38, clearcoat: .4, side: THREE.DoubleSide }), 0, 2.6, 0, g, 20);
    dome.scale.set(1, .48, 1);
    return { obj: g, hold: { pos: [0, 0.04, 0.08], rot: [Math.PI / 2, 0, 0] } };
  },
  guitar(o = {}) {
    const g = new THREE.Group();
    const body = rb(1.1, 1.35, .28, .28, PM(o.color || '#e8352e', { roughness: .22, clearcoat: .85 })); body.position.y = .65; g.add(body);
    box(.24, 1.5, .14, pbrMat('wood', 1), 0, 1.95, 0, g);
    box(.36, .4, .16, M('#111'), 0, 2.8, 0, g);
    return { obj: g, hold: { pos: [.15, .15, .45], rot: [0, 0, -.55] } };
  },
  trashcan() {
    const g = new THREE.Group();
    cyl(.65, .52, 1.55, PM('#64748b', { metalness: .65, roughness: .42 }), 0, .78, 0, g, 18);
    cyl(.7, .7, .16, PM('#475569', { metalness: .7, roughness: .38 }), 0, 1.6, 0, g, 18);
    return { obj: g };
  },
  clock() {
    const g = new THREE.Group();
    cyl(.85, .85, .18, PM('#222', { roughness: .3 }), 0, .85, 0, g, 24).rotation.x = Math.PI / 2;
    const face = textPlane(1.45, 1.45, (c, w, h) => {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 4, 0, 7); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 10; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2, h * .2); c.moveTo(w / 2, h / 2); c.lineTo(w * .72, h / 2); c.stroke();
    });
    face.position.set(0, .85, .1); g.add(face);
    return { obj: g };
  },

  // --- v2 adventure / fantasy / sports ---
  shield(o = {}) {
    const g = new THREE.Group();
    g.add(rb(1.2, 1.5, .16, .16, PM(o.color || '#2563eb', { metalness: .6, roughness: .28, clearcoat: .5 })));
    box(.24, 1.35, .2, PM('#facc15', { metalness: .88, roughness: .2 }), 0, 0, 0, g);
    box(1.05, .24, .2, PM('#facc15', { metalness: .88, roughness: .2 }), 0, .1, 0, g);
    return { obj: g, hold: { pos: [0, -.2, .38], rot: [0, 0, 0] } };
  },
  wand(o = {}) {
    const g = new THREE.Group();
    cyl(.04, .06, 1.6, pbrMat('wood', 1), 0, .8, 0, g, 8);
    sph(.18, emissive(o.color || '#38bdf8', 2.8), 0, 1.7, 0, g, 12);
    return { obj: g, hold: { pos: [0, -.1, .3], rot: [-1.57, 0, 0] } };
  },
  potion(o = {}) {
    const g = new THREE.Group();
    sph(.42, PM(o.color || '#a855f7', { roughness: .1, clearcoat: 1, transparent: true, opacity: .88 }), 0, .42, 0, g, 16);
    cyl(.14, .16, .35, PM('#e2e8f0', { roughness: .15, clearcoat: 1, transparent: true, opacity: .7 }), 0, .88, 0, g, 12);
    cyl(.15, .15, .16, M('#8a5a36'), 0, 1.1, 0, g, 10);
    return { obj: g, hold: { pos: [0, .1, .35], rot: [0, 0, 0] } };
  },
  chest() {
    const g = new THREE.Group();
    const wood = pbrMat('wood', 2, { color: '#8a5228' });
    const gold = PM('#f2c230', { metalness: .9, roughness: .22 });
    box(2.2, 1.2, 1.5, wood, 0, .6, 0, g);
    const lid = cyl(.75, .75, 2.2, wood, 0, 1.2, 0, g, 16); lid.rotation.z = Math.PI / 2; lid.scale.x = .75;
    box(2.26, .16, 1.54, gold, 0, 1.2, 0, g);
    box(.38, .44, .14, gold, 0, 1.12, .78, g);
    return { obj: g };
  },
  key() {
    const g = new THREE.Group();
    const gold = PM('#f2c230', { metalness: .92, roughness: .2 });
    g.add(mesh(new THREE.TorusGeometry(.24, .06, 8, 18), gold));
    box(.08, .78, .06, gold, 0, -.6, 0, g);
    box(.24, .1, .06, gold, .12, -.85, 0, g); box(.18, .1, .06, gold, .1, -.68, 0, g);
    return { obj: g, hold: { pos: [0, -.05, .35], rot: [-1.57, 0, 0] } };
  },
  crown() {
    const g = new THREE.Group();
    const gold = PM('#f2c230', { metalness: .92, roughness: .18 });
    cyl(.56, .5, .44, gold, 0, .22, 0, g, 10);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const sp = mesh(new THREE.ConeGeometry(.14, .34, 4), gold); sp.position.set(Math.sin(a) * .48, .55, Math.cos(a) * .48); g.add(sp); }
    return { obj: g, hold: { pos: [0, .1, .45], rot: [0, 0, 0] } };
  },
  bomb() {
    const g = new THREE.Group();
    sph(.52, PM('#18191c', { roughness: .28, clearcoat: .6 }), 0, .52, 0, g, 18);
    cyl(.16, .18, .22, M('#444'), 0, 1.05, 0, g, 12);
    sph(.11, emissive('#ff9f1c', 3.0), .12, 1.32, 0, g, 8);
    return { obj: g, hold: { pos: [0, .1, .42], rot: [0, 0, 0] } };
  },
  basketball() {
    const g = new THREE.Group();
    sph(.52, M('#e66b1a', { roughness: .65 }), 0, .52, 0, g, 20);
    return { obj: g, hold: { pos: [0, .1, .5], rot: [0, 0, 0] } };
  },
  soccer() {
    const g = new THREE.Group();
    sph(.5, PM('#f4f4f4', { roughness: .35, clearcoat: .4 }), 0, .5, 0, g, 18);
    return { obj: g, hold: { pos: [0, .1, .48], rot: [0, 0, 0] } };
  },

  // --- animals (smooth organic sculpted rigs) ---
  chicken(o = {}) {
    const g = new THREE.Group(); const wm = M(o.color || '#f8f8f5', { roughness: .88 });
    const eye = PM('#141418', { roughness: .08, clearcoat: 1 });
    const body = sph(.56, wm, 0, .96, 0, g, 18); body.scale.set(.92, .84, 1.24);
    const head = new THREE.Group(); head.position.set(0, 1.56, .48); g.add(head);
    sph(.34, wm, 0, 0, 0, head, 16).scale.set(.9, 1.05, 1.0);
    const beak = mesh(new THREE.ConeGeometry(.12, .32, 10), M('#f2a01c', { roughness: .45 })); beak.rotation.x = Math.PI / 2; beak.position.set(0, -.02, .38); head.add(beak);
    sph(.14, M('#e8352e', { roughness: .6 }), 0, .34, -.04, head, 10).scale.set(.5, 1.2, 1.6);
    for (const s of [-1, 1]) {
      sph(.055, eye, s * .18, .08, .25, head, 10);
      cyl(.04, .035, .62, M('#f2a01c'), s * .22, .31, 0, g, 8);
    }
    const tail = sph(.34, wm, 0, 1.24, -.64, g, 12); tail.scale.set(.8, 1.2, .5); tail.rotation.x = -.45;
    return { obj: g, update(t) { const k = Math.max(0, Math.sin(t * 4)) ** 8; head.rotation.x = .9 * k; head.position.z = .48 + .2 * k; } };
  },
  rooster(o = {}) { return PROPS.chicken({ color: o.color || '#8a3a1e' }); },
  dog(o = {}) {
    const g = new THREE.Group();
    const fur = M(o.color || '#c98042', { roughness: .88 });
    const belly = M('#edd0ad', { roughness: .92 });
    const eye = PM('#141418', { roughness: .06, clearcoat: 1 });
    const noseM = PM('#1a1818', { roughness: .22, clearcoat: .8 });
    // smooth capsule torso
    const body = mesh(new THREE.CapsuleGeometry(.44, 1.12, 10, 20), fur);
    body.rotation.x = Math.PI / 2; body.position.set(0, 1.08, 0); body.scale.set(1.0, 1.0, .96); g.add(body);
    const chest = sph(.46, belly, 0, 1.04, .48, g, 16); chest.scale.set(.88, .92, .9);
    // smooth sculpted head + snout + floppy ears
    const head = new THREE.Group(); head.position.set(0, 1.66, .92); g.add(head);
    sph(.46, fur, 0, 0, 0, head, 20).scale.set(.96, .94, 1.04);
    const snout = mesh(new THREE.CapsuleGeometry(.2, .26, 8, 14), belly); snout.rotation.x = Math.PI / 2; snout.position.set(0, -.12, .42); head.add(snout);
    sph(.095, noseM, 0, -.04, .62, head, 12);
    const tongue = sph(.09, M('#eb6b7a', { roughness: .4 }), 0, -.26, .48, head, 10); tongue.scale.set(.8, 1.4, .5); tongue.rotation.x = -.4;
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.CapsuleGeometry(.14, .46, 8, 12), M('#9c5624', { roughness: .92 }));
      ear.position.set(s * .42, .05, -.05); ear.rotation.set(.2, 0, s * .42); head.add(ear);
      sph(.075, eye, s * .2, .12, .38, head, 12);
      sph(.024, M('#ffffff'), s * .18, .15, .44, head, 8);
    }
    // tapered smooth legs + paws
    for (const sx of [-.26, .26]) for (const sz of [-.56, .56]) {
      const leg = mesh(new THREE.CapsuleGeometry(.125, .62, 8, 12), fur);
      leg.position.set(sx, .42, sz); g.add(leg);
      sph(.14, belly, sx, .1, sz + .06, g, 12).scale.set(1.0, .68, 1.25);
    }
    const tail = mesh(new THREE.CapsuleGeometry(.09, .58, 8, 12), fur);
    tail.position.set(0, 1.38, -.92); tail.rotation.x = .75; g.add(tail);
    return { obj: g, update(t) { tail.rotation.y = .65 * Math.sin(t * 14); head.rotation.z = .06 * Math.sin(t * 3); } };
  },
  cat(o = {}) {
    const g = new THREE.Group(); const c = M(o.color || '#ea8d34', { roughness: .86 });
    const eye = PM('#28943c', { roughness: .08, clearcoat: 1 });
    const body = mesh(new THREE.CapsuleGeometry(.36, .95, 10, 18), c); body.rotation.x = Math.PI / 2; body.position.set(0, .82, 0); g.add(body);
    const head = new THREE.Group(); head.position.set(0, 1.24, .74); g.add(head);
    sph(.38, c, 0, 0, 0, head, 18).scale.set(1.04, .92, .98);
    sph(.065, M('#f49ab2'), 0, -.04, .37, head, 10);
    for (const s of [-1, 1]) {
      const e = mesh(new THREE.ConeGeometry(.14, .28, 12), c); e.position.set(s * .22, .36, 0); e.rotation.z = -s * .22; head.add(e);
      sph(.068, eye, s * .16, .08, .32, head, 10);
    }
    for (const sx of [-.2, .2]) for (const sz of [-.48, .48]) { const l = mesh(new THREE.CapsuleGeometry(.095, .48, 8, 10), c); l.position.set(sx, .3, sz); g.add(l); }
    const tail = mesh(new THREE.CapsuleGeometry(.065, .78, 8, 10), c); tail.position.set(0, 1.15, -.84); tail.rotation.x = -.75; g.add(tail);
    return { obj: g, update(t) { tail.rotation.z = .42 * Math.sin(t * 3); } };
  },
  cow(o = {}) {
    const g = new THREE.Group(); const wm = M(o.color || '#f4f2ec', { roughness: .9 });
    const eye = PM('#141418', { roughness: .1, clearcoat: 1 });
    const body = mesh(new THREE.CapsuleGeometry(.78, 1.55, 12, 22), wm); body.rotation.x = Math.PI / 2; body.position.set(0, 1.85, 0); g.add(body);
    sph(.52, M('#26262a', { roughness: .92 }), .42, 2.0, .35, g, 12).scale.set(.7, .8, 1.1);
    sph(.48, M('#26262a', { roughness: .92 }), -.46, 1.8, -.45, g, 12).scale.set(.68, .85, 1.0);
    const head = sph(.58, wm, 0, 2.25, 1.55, g, 18); head.scale.set(.96, .92, 1.06);
    const muzzle = sph(.38, M('#f4bcc8', { roughness: .75 }), 0, 2.02, 2.05, g, 14); muzzle.scale.set(1.12, .72, .75);
    for (const s of [-1, 1]) {
      sph(.08, eye, s * .28, 2.4, 2.0, g, 10);
      const horn = cyl(.04, .09, .38, M('#e6dcc3'), s * .38, 2.78, 1.5, g, 10); horn.rotation.z = -s * .45;
    }
    for (const sx of [-.48, .48]) for (const sz of [-.9, .9]) { const l = mesh(new THREE.CapsuleGeometry(.18, .98, 8, 12), wm); l.position.set(sx, .66, sz); g.add(l); }
    return { obj: g };
  },
  sheep() {
    const g = new THREE.Group(); const wool = M('#f4f1ea', { roughness: 1 });
    const body = sph(.92, wool, 0, 1.38, 0, g, 18); body.scale.set(.92, .84, 1.26);
    for (let i = 0; i < 6; i++) sph(.48, wool, (i % 2 ? .42 : -.42), 1.48 + (i % 3 - 1) * .18, (i - 2.5) * .32, g, 12);
    sph(.46, M('#2b2b30', { roughness: .8 }), 0, 1.66, 1.15, g, 16).scale.set(.9, .86, 1.12);
    for (const sx of [-.4, .4]) for (const sz of [-.55, .55]) { const l = mesh(new THREE.CapsuleGeometry(.12, .7, 8, 10), M('#2b2b30')); l.position.set(sx, .48, sz); g.add(l); }
    return { obj: g };
  },
  bunny(o = {}) {
    const g = new THREE.Group(); const c = M(o.color || '#f4f2ee', { roughness: .95 });
    const eye = PM('#141418', { roughness: .08, clearcoat: 1 });
    sph(.56, c, 0, .58, 0, g, 18).scale.set(.9, .85, 1.18);
    sph(.4, c, 0, 1.12, .42, g, 18);
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.CapsuleGeometry(.095, .54, 8, 12), c); ear.position.set(s * .18, 1.62, .36); ear.rotation.z = -s * .16; g.add(ear);
      sph(.055, eye, s * .17, 1.18, .76, g, 10);
    }
    sph(.2, M('#fff'), 0, .54, -.64, g, 12);
    return { obj: g, update(t) { g.position.y = Math.abs(Math.sin(t * 5)) * .12; } };
  },
  bird(o = {}) {
    const g = new THREE.Group(); const c = M(o.color || '#38bdf8', { roughness: .6 });
    sph(.36, c, 0, 1.8, 0, g, 16).scale.set(.88, .82, 1.28);
    const bk = mesh(new THREE.ConeGeometry(.09, .24, 10), M('#facc15')); bk.rotation.x = Math.PI / 2; bk.position.set(0, 1.82, .52); g.add(bk);
    const wL = sph(.32, c, -.52, 1.86, 0, g, 12); wL.scale.set(1.4, .2, .7);
    const wR = sph(.32, c, .52, 1.86, 0, g, 12); wR.scale.set(1.4, .2, .7);
    return { obj: g, update(t) { const fl = Math.sin(t * 14) * .55; wL.rotation.z = fl; wR.rotation.z = -fl; } };
  },

  // --- v2 nature ---
  bush(o = {}) { return { obj: createDetailedBush(0, 0, 1.0, { color: o.color || '#3a8430', seed: 19 }) }; },
  cactus() {
    const g = new THREE.Group(); const m = M('#2f8540', { roughness: .88 });
    cyl(.42, .45, 3.4, m, 0, 1.7, 0, g, 12);
    for (const [s, y] of [[-1, 1.9], [1, 2.3]]) { box(.75, .36, .36, m, s * .65, y, 0, g); cyl(.24, .24, 1.0, m, s * .95, y + .45, 0, g, 10); }
    return { obj: g };
  },
  flower(o = {}) {
    const g = new THREE.Group();
    cyl(.06, .06, .9, M('#3f9e3a'), 0, .45, 0, g, 8);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; sph(.18, M(o.color || '#ff5fa2', { roughness: .6 }), Math.cos(a) * .28, .96, Math.sin(a) * .28, g, 8); }
    sph(.18, M('#facc15'), 0, .98, 0, g, 8);
    return { obj: g };
  },
  surfboard(o = {}) {
    const g = new THREE.Group();
    const bm = PM(o.color || '#ff6b2b', { roughness: .16, clearcoat: 1, clearcoatRoughness: .08 });
    const deck = mesh(new RoundedBoxGeometry(1.8, .22, 5.4, 4, .18), bm);
    deck.scale.set(1, .6, 1); deck.position.y = .14; g.add(deck);
    box(.26, .04, 5.2, M('#fff5eb', { roughness: .35 }), -.28, .23, 0, g);
    box(.26, .04, 5.2, M('#fff5eb', { roughness: .35 }), .28, .23, 0, g);
    const fin = box(.08, .55, .6, PM('#18191c', { roughness: .2 }), 0, -.18, -2.0, g);
    fin.rotation.x = .35;
    return { obj: g };
  },
  drums(o = {}) {
    const g = new THREE.Group();
    const red = PM(o.color || '#d92626', { roughness: .36, metalness: .35, clearcoat: .3 });
    const band = PM('#facc15', { roughness: .4, metalness: .25 });
    const mk = (x, y, z) => {
      const d = cyl(.78, .78, 2.0, red, x, y + 1.0, z, g, 18);
      cyl(.8, .8, .22, band, x, y + 1.0, z, g, 18);
      cyl(.81, .81, .08, PM('#444', { metalness: .8 }), x, y + 1.96, z, g, 18);
      return d;
    };
    mk(-1.6, 0, 0); mk(0, 0, 0); mk(1.6, 0, 0);
    mk(-0.8, 2.0, 0); mk(0.8, 2.0, 0);
    mk(0, 4.0, 0);
    return { obj: g };
  },
  // --- v5 advanced material & lighting props ---
  campfire(o = {}) {
    const f = createFireEffect({ scale: o.scale ?? 1.0, seed: o.seed ?? 17, intensity: o.intensity ?? 18, withLogs: true, withLight: true });
    return { obj: f.obj, update: f.update };
  },
  torch(o = {}) {
    const g = new THREE.Group();
    cyl(0.06, 0.08, 1.8, createPBRMaterial('wood', 1, { color: '#5c3c22' }), 0, 0.9, 0, g, 10);
    cyl(0.12, 0.08, 0.24, makeMetalMat('#3c3a36', { rusty: true }), 0, 1.82, 0, g, 12);
    const f = createFireEffect({ scale: 0.42, seed: o.seed ?? 23, intensity: 8, withLogs: false, withLight: true, smokeCount: 6, emberCount: 12 });
    f.obj.position.y = 1.9;
    g.add(f.obj);
    return { obj: g, hold: { pos: [0, -0.25, 0.28], rot: [0.18, 0, 0] }, update: f.update };
  },
  flag(o = {}) {
    const g = new THREE.Group();
    const poleMat = makeMetalMat('#bfc8d4', { brushed: false });
    cyl(0.08, 0.1, 6.2, poleMat, 0, 3.1, 0, g, 12);
    sph(0.16, makeMetalMat('#f2c230', { brushed: false }), 0, 6.3, 0, g, 12);
    const fGeo = new THREE.PlaneGeometry(3.2, 1.85, 20, 10);
    fGeo.translate(1.6, 0, 0);
    const basePos = new Float32Array(fGeo.attributes.position.array);
    const col = o.color || '#e03e2d';
    const fMat = createPBRMaterial('fabric', 2, { color: col, side: THREE.DoubleSide, roughness: 0.92, wetSupport: false, parallax: false, weathering: false });
    applySubsurfaceApprox(fMat, { color: '#ffbb66', power: 0.85, thickness: 0.14 });
    const fMesh = new THREE.Mesh(fGeo, fMat);
    fMesh.position.set(0.06, 5.15, 0);
    fMesh.castShadow = true; fMesh.receiveShadow = true;
    g.add(fMesh);
    return {
      obj: g,
      update(t) {
        const arr = fGeo.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          const bx = basePos[i], by = basePos[i + 1];
          const k = Math.max(0, bx / 3.2);
          arr[i + 2] = (Math.sin(bx * 2.4 - t * 5.2 + by * 0.8) * 0.24 + Math.cos(bx * 4.5 - t * 7.8) * 0.08) * k;
          arr[i + 1] = by + Math.sin(bx * 1.9 - t * 4.1) * 0.06 * k;
        }
        fGeo.attributes.position.needsUpdate = true;
        fGeo.computeVertexNormals();
      },
    };
  },
  cracked_boulder(o = {}) {
    const g = new THREE.Group();
    const geo = createRockGeo(o.seed ?? 37, 3);
    computeTangentsSafe(geo);
    const mat = createPBRMaterial('rock', 2.4, {
      color: o.color || '#b8b2a8',
      parallax: true, parallaxScale: 0.04, weathering: true,
    });
    const m = mesh(geo, mat, true, true);
    m.scale.set(o.sx ?? 1.45, o.sy ?? 1.15, o.sz ?? 1.35);
    m.position.y = (o.sy ?? 1.15) * 0.56;
    g.add(m);
    return { obj: g };
  },
  rusty_metal_orb(o = {}) {
    const g = new THREE.Group();
    const ped = cyl(0.75, 0.88, 0.65, createPBRMaterial('stone', 2), 0, 0.325, 0, g, 20);
    void ped;
    const sGeo = new THREE.SphereGeometry(o.radius ?? 0.92, 48, 36);
    computeTangentsSafe(sGeo);
    const m = mesh(sGeo, makeMetalMat('#ffffff', { rusty: true }), true, true);
    m.position.y = 0.65 + (o.radius ?? 0.92);
    g.add(m);
    return { obj: g };
  },
  // --- v6.0 interactive & storytelling props ---
  door(o = {}) {
    const g = new THREE.Group();
    const w = o.width ?? 2.1, h = o.height ?? 4.4, d = 0.16;
    const frameMat = createPBRMaterial('wood', 1, { color: o.frameColor || '#4d321d' });
    const leafMat = createPBRMaterial('wood', 2, { color: o.color || '#7c4d2b' });
    const brass = makeMetalMat('#d4af37', { brushed: false });
    box(0.18, h + 0.16, d + 0.14, frameMat, -w / 2 - 0.09, h / 2, 0, g);
    box(0.18, h + 0.16, d + 0.14, frameMat, w / 2 + 0.09, h / 2, 0, g);
    box(w + 0.36, 0.2, d + 0.14, frameMat, 0, h + 0.1, 0, g);
    const pivot = new THREE.Group();
    pivot.position.set(-w / 2, 0, 0);
    g.add(pivot);
    box(w, h, d, leafMat, w / 2, h / 2, 0, pivot);
    // Recessed decorative panels
    for (const py of [h * 0.28, h * 0.68]) {
      box(w * 0.72, h * 0.28, d + 0.04, M('#5f3a20', { roughness: 0.7 }), w / 2, py, 0, pivot);
    }
    // Realistic lever handle at y = 2.0 u (1.0 m above floor!)
    for (const sz of [-1, 1]) {
      cyl(0.06, 0.06, 0.08, brass, w - 0.26, 2.0, sz * (d / 2 + 0.02), pivot, 12).rotation.x = Math.PI / 2;
      box(0.26, 0.055, 0.055, brass, w - 0.35, 2.0, sz * (d / 2 + 0.09), pivot);
    }
    return {
      obj: g,
      pivot,
      update(t) {
        if (o.openAt != null && t >= o.openAt) {
          const k = Math.min(1, (t - o.openAt) / (o.openDur ?? 0.65));
          pivot.rotation.y = (o.openAngle ?? 1.25) * (1 - Math.pow(1 - k, 3));
        } else if (o.rattleAt != null && t >= o.rattleAt && t <= o.rattleAt + (o.rattleDur ?? 0.8)) {
          pivot.rotation.y = Math.sin((t - o.rattleAt) * 42) * 0.04;
        } else {
          pivot.rotation.y = o.openAngle ?? 0;
        }
      },
    };
  },
  battery(o = {}) {
    const g = new THREE.Group();
    cyl(0.09, 0.09, 0.42, PM('#181c24', { roughness: 0.3, metalness: 0.4 }), 0, 0.21, 0, g, 16);
    cyl(0.092, 0.092, 0.14, PM('#d97706', { roughness: 0.24, metalness: 0.78 }), 0, 0.35, 0, g, 16);
    cyl(0.04, 0.04, 0.05, makeMetalMat('#dce3ec', { brushed: false }), 0, 0.44, 0, g, 12);
    return { obj: g, hold: { pos: [0, 0.02, 0.18], rot: [-1.2, 0, 0] } };
  },
  school_bag(o = {}) {
    const g = new THREE.Group();
    const bm = makeFabricMat(o.color || '#2563eb', 2);
    g.add(rb(0.92, 1.18, 0.44, 0.14, bm).translateY(0.59));
    g.add(rb(0.72, 0.48, 0.16, 0.08, makeFabricMat(o.accent || '#1e3a8a', 2)).translateY(0.38).translateZ(0.24));
    return { obj: g };
  },
  water_plane(o = {}) {
    const w = o.width ?? 18, d = o.depth ?? 20;
    const geo = new THREE.PlaneGeometry(w, d, 24, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshPhysicalMaterial({
      color: o.color || '#1f7a96',
      roughness: 0.08,
      metalness: 0.12,
      transmission: 0.0,
      transparent: true,
      opacity: o.opacity ?? 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    const baseY = new Float32Array(geo.attributes.position.array);
    m.receiveShadow = true;
    const g = new THREE.Group(); g.add(m);
    return {
      obj: g,
      update(t) {
        const arr = geo.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          const x = baseY[i], z = baseY[i + 2];
          arr[i + 1] = Math.sin(x * 0.9 + t * 2.8) * 0.045 + Math.cos(z * 1.1 - t * 2.2) * 0.035;
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
      },
    };
  },
};

export const PROP_NAMES = Object.keys(PROPS);
export function makeProp(type, o = {}) {
  const f = PROPS[type]; if (!f) return null;
  const p = f(o); p.obj.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  if (o.scale) p.obj.scale.setScalar(o.scale);
  return p;
}

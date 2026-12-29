// Advanced Vegetation & Environmental Microdetail System (v4 Upgrade).
// Features:
//   - High-resolution alpha-cut foliage textures (leaf clusters, pine needle boughs, grass tufts, ferns, palms)
//   - Detailed organic deciduous trees (tapered bark trunk + root flares + branches + layered foliage cards)
//   - Detailed tiered conifer/pine trees (bark trunk + drooping needle boughs, optional snow dusting)
//   - Detailed curved palm trees (ringed trunk + arched alpha-cut frond blades)
//   - GPU-instanced scatter (grass tufts, bushes, wildflowers, rocks, pebbles, fallen logs, moss patches)
//   - Deterministic wind vertex shader animation (time uniform driven strictly by absolute timestamp t)
//   - Seasonal palettes: spring | summer | autumn | winter
import * as THREE from 'three';
import { rng, canvasTex } from './util.js';
import { getPBRSet, applySubsurfaceApprox } from './materials.js';
import { getQuality } from './quality.js';

const windUniforms = new Set();
let globalWindStrength = 0.48;

export function updateVegetationWind(t, strength = globalWindStrength) {
  globalWindStrength = strength;
  for (const u of windUniforms) {
    u.uTime.value = t;
    u.uWind.value = strength;
  }
}

function injectWind(mat, amp = 0.14, heightBase = 0.0, key = 'leaf') {
  const uTime = { value: 0 };
  const uWind = { value: globalWindStrength };
  windUniforms.add({ uTime, uWind });
  mat.userData.wind = { uTime, uWind };
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const hasCustomKey = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey;
  mat.onBeforeCompile = (shader, r) => {
    if (prev) prev.call(mat, shader, r);
    shader.uniforms.uWindTime = uTime;
    shader.uniforms.uWindAmt = uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime, uWindAmt;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wBase = modelMatrix * vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           wBase = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
         #endif
         float hFac = clamp((transformed.y - ${heightBase.toFixed(2)}) * 0.42, 0.0, 1.0);
         float sway = sin(uWindTime * 1.9 + wBase.x * 0.35 + wBase.z * 0.27) * 0.65
                    + sin(uWindTime * 3.3 + wBase.x * 0.8) * 0.35;
         transformed.x += sway * ${amp.toFixed(3)} * hFac * uWindAmt;
         transformed.z += cos(uWindTime * 1.5 + wBase.z * 0.42) * ${(amp * 0.55).toFixed(3)} * hFac * uWindAmt;`
      );
  };
  mat.customProgramCacheKey = () => `${hasCustomKey ? prevKey.call(mat) + '|' : ''}bs-wind-${key}-${amp.toFixed(3)}-${heightBase.toFixed(2)}`;
  return mat;
}

const SEASON_PALETTES = {
  spring: { leaf: ['#4b9e38', '#68b847', '#3f8a30'], pine: ['#295e34', '#316b3c'], grass: '#529b38', flower: ['#ffb7c5', '#fff2b2', '#ffffff', '#d8b4fe'] },
  summer: { leaf: ['#357d2b', '#469335', '#2a6823'], pine: ['#1f4d2d', '#285e36'], grass: '#3e842c', flower: ['#ff6b9d', '#ffd166', '#ffffff', '#a78bfa'] },
  autumn: { leaf: ['#c2571a', '#d98a1c', '#a8391e'], pine: ['#284c30', '#315734'], grass: '#7d8a32', flower: ['#f59e0b', '#ef4444', '#fde047', '#fef3c7'] },
  winter: { leaf: ['#6b737a', '#7c858e', '#596168'], pine: ['#2d4d42', '#3a5d52'], grass: '#c8d6e2', flower: ['#e2e8f0', '#cbd5e1', '#f8fafc', '#94a3b8'] },
};

const texCache = new Map();

function leafClusterTex(seed = 11, hueShift = 0) {
  const key = `leaf:${seed}:${hueShift}`;
  if (texCache.has(key)) return texCache.get(key);
  const t = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(seed);
    // Subtle dark twig center
    g.strokeStyle = '#3f2e1e';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(w * 0.5, h * 0.92); g.lineTo(w * 0.5, h * 0.3); g.stroke();
    // 32 layered pointed botanical leaves
    for (let i = 0; i < 36; i++) {
      const ang = r() * Math.PI * 2;
      const dist = r() * w * 0.33;
      const cx = w * 0.5 + Math.cos(ang) * dist;
      const cy = h * 0.48 + Math.sin(ang) * dist * 0.9;
      const l = 24 + r() * 26;
      const wid = l * (0.42 + r() * 0.22);
      const rot = ang + (r() - 0.5) * 0.8;
      const bri = Math.round(170 + r() * 82);
      const grn = Math.min(255, Math.round(bri * (1.02 + hueShift * 0.04)));
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.fillStyle = `rgb(${Math.round(bri * 0.78)},${grn},${Math.round(bri * 0.65)})`;
      g.beginPath();
      g.moveTo(-l * 0.5, 0);
      g.quadraticCurveTo(0, -wid, l * 0.5, 0);
      g.quadraticCurveTo(0, wid, -l * 0.5, 0);
      g.fill();
      g.strokeStyle = 'rgba(20,35,12,0.28)';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-l * 0.4, 0); g.lineTo(l * 0.42, 0); g.stroke();
      g.restore();
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

function pineBoughTex(snowy = false) {
  const key = `pine:${snowy ? 1 : 0}`;
  if (texCache.has(key)) return texCache.get(key);
  const t = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(221);
    g.strokeStyle = '#3f2e1e';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(w * 0.5, h * 0.96); g.lineTo(w * 0.5, h * 0.08); g.stroke();
    // Dense layered pine needle fans for full conifer silhouettes
    for (let i = 0; i < 320; i++) {
      const y = h * (0.08 + r() * 0.84);
      const tPos = (y / h);
      const spread = (0.28 + tPos * 0.72) * w * 0.48;
      const side = r() < 0.5 ? -1 : 1;
      const len = spread * (0.52 + r() * 0.5);
      const endX = w * 0.5 + side * len;
      const endY = y - len * (0.08 + r() * 0.36);
      const v = 148 + r() * 98;
      g.strokeStyle = snowy && r() < 0.38
        ? `rgb(${Math.round(224 + r() * 31)},${Math.round(234 + r() * 21)},${Math.round(244 + r() * 11)})`
        : `rgb(${Math.round(v * 0.7)},${Math.round(v * 1.02)},${Math.round(v * 0.68)})`;
      g.lineWidth = snowy ? 5.8 : 5.2;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(w * 0.5 + side * 2, y); g.lineTo(endX, endY); g.stroke();
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

function palmFrondTex() {
  const key = 'palm';
  if (texCache.has(key)) return texCache.get(key);
  const t = canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#608c38';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 8); g.stroke();
    for (let i = 0; i < 24; i++) {
      const y = h * 0.08 + i * (h * 0.85 / 24);
      const env = Math.sin((i / 23) * Math.PI);
      const len = w * 0.48 * (0.3 + env * 0.7);
      for (const s of [-1, 1]) {
        g.fillStyle = i % 2 ? '#3e9234' : '#4ca43c';
        g.beginPath();
        g.moveTo(w / 2, y);
        g.quadraticCurveTo(w / 2 + s * len * 0.65, y - 6, w / 2 + s * len, y + 10);
        g.quadraticCurveTo(w / 2 + s * len * 0.55, y + 8, w / 2, y + 6);
        g.fill();
      }
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

function grassTuftTex() {
  const key = 'grassTuft';
  if (texCache.has(key)) return texCache.get(key);
  const t = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(441);
    for (let i = 0; i < 14; i++) {
      const bx = w * (0.12 + r() * 0.76);
      const bh = h * (0.48 + r() * 0.46);
      const lean = (r() - 0.5) * 34;
      const gr = g.createLinearGradient(bx, h, bx + lean, h - bh);
      gr.addColorStop(0, '#1f3e14');
      gr.addColorStop(0.5, '#5b9e38');
      gr.addColorStop(1, '#a9d966');
      g.fillStyle = gr;
      const bw = 5 + r() * 5;
      g.beginPath();
      g.moveTo(bx - bw, h);
      g.quadraticCurveTo(bx + lean * 0.4 - bw * 0.3, h - bh * 0.6, bx + lean, h - bh);
      g.quadraticCurveTo(bx + lean * 0.4 + bw * 0.3, h - bh * 0.6, bx + bw, h);
      g.closePath();
      g.fill();
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

// Reusable bark material
function getBarkMat(tint = '#ffffff') {
  const s = getPBRSet('bark', 2);
  return new THREE.MeshStandardMaterial({
    color: tint,
    map: s.map,
    normalMap: s.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: s.roughnessMap,
    roughness: 0.96,
    aoMap: s.aoMap,
    aoMapIntensity: 0.65,
  });
}

// Detailed multi-layer deciduous tree (tapered trunk + roots + branches + alpha-cut leaf cluster cards)
export function createDetailedTree(x = 0, z = 0, scale = 1, opts = {}) {
  const season = opts.season || 'summer';
  const pal = SEASON_PALETTES[season] || SEASON_PALETTES.summer;
  const r = rng(Math.round(x * 31 + z * 17 + (opts.seed || 7)));
  const g = new THREE.Group();
  g.position.set(x, opts.y || 0, z);
  g.scale.setScalar(scale);

  const barkMat = getBarkMat('#9a7b62');
  const h = 3.2 + r() * 1.1;
  // Tapered main trunk with subtle natural lean
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, h, 10), barkMat);
  trunk.position.y = h * 0.5;
  trunk.rotation.z = (r() - 0.5) * 0.08;
  trunk.castShadow = true; trunk.receiveShadow = true;
  g.add(trunk);

  // Subtle exposed root flares grounding trunk cleanly
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r() * 0.5;
    const rt = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 6), barkMat);
    rt.position.set(Math.cos(a) * 0.28, 0.22, Math.sin(a) * 0.28);
    rt.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
    rt.castShadow = true; rt.receiveShadow = true;
    g.add(rt);
  }

  // Primary branches
  const branchCount = 4;
  for (let i = 0; i < branchCount; i++) {
    const a = (i / branchCount) * Math.PI * 2 + r() * 0.6;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.8 + r() * 0.6, 7), barkMat);
    br.position.set(Math.cos(a) * 0.55, h * (0.7 + i * 0.06), Math.sin(a) * 0.55);
    br.rotation.set(Math.sin(a) * 0.72, 0, -Math.cos(a) * 0.72);
    br.castShadow = true;
    g.add(br);
  }

  // Layered crossed alpha-cut foliage cards with warm subsurface translucency + wind sway
  const leafColor = opts.color || pal.leaf[Math.floor(r() * pal.leaf.length)];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColor,
    map: leafClusterTex(Math.floor(r() * 5) + 11),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0,
  });
  applySubsurfaceApprox(leafMat, { color: season === 'autumn' ? '#ff9d3b' : '#a8e05a', power: 0.28 });
  injectWind(leafMat, 0.18, h * 0.6, 'treeleaf');

  const cardGeo = new THREE.PlaneGeometry(2.8, 2.5);
  const clusters = 12;
  for (let i = 0; i < clusters; i++) {
    const ang = r() * Math.PI * 2;
    const rad = i < 4 ? r() * 0.5 : 0.75 + r() * 0.9;
    const cy = h + 0.55 + (i < 4 ? 0.95 + r() * 0.6 : r() * 1.15);
    const card = new THREE.Mesh(cardGeo, leafMat);
    card.position.set(Math.cos(ang) * rad, cy, Math.sin(ang) * rad);
    card.rotation.set((r() - 0.5) * 0.85, ang + r() * 1.2, (r() - 0.5) * 0.5);
    const sc = 0.82 + r() * 0.45;
    card.scale.setScalar(sc);
    card.castShadow = true; card.receiveShadow = true;
    g.add(card);
  }
  return g;
}

// Detailed tiered conifer/pine tree with alpha-cut drooping pine needle boughs
export function createDetailedPine(x = 0, z = 0, scale = 1, opts = {}) {
  const snowy = !!opts.snowy || opts.season === 'winter';
  const pal = SEASON_PALETTES[opts.season || 'summer'] || SEASON_PALETTES.summer;
  const r = rng(Math.round(x * 19 + z * 29 + (opts.seed || 3)));
  const g = new THREE.Group();
  g.position.set(x, opts.y || 0, z);
  g.scale.setScalar(scale);

  const barkMat = getBarkMat('#7d624c');
  const h = 6.2 + r() * 1.8;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.36, h + 1.1, 9), barkMat);
  trunk.position.y = h * 0.5 - 0.55;
  trunk.castShadow = true; trunk.receiveShadow = true;
  g.add(trunk);

  const boughMat = new THREE.MeshStandardMaterial({
    color: opts.color || pal.pine[Math.floor(r() * pal.pine.length)],
    map: pineBoughTex(snowy),
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: snowy ? 0.72 : 0.85,
  });
  applySubsurfaceApprox(boughMat, { color: snowy ? '#cfe6ff' : '#6ca852', power: 0.2 });
  injectWind(boughMat, 0.14, 1.5, 'pinebough');

  const tiers = 8;
  const planeGeo = new THREE.PlaneGeometry(1.0, 1.0);
  planeGeo.translate(0, -0.46, 0);
  for (let ti = 0; ti < tiers; ti++) {
    const f = ti / (tiers - 1);
    const ty = 1.45 + f * (h - 1.65);
    const boughLen = (1.0 - f * 0.66) * 3.35 + 0.55;
    const count = Math.max(5, Math.round(8 - f * 3));
    for (let bi = 0; bi < count; bi++) {
      const a = (bi / count) * Math.PI * 2 + ti * 0.65 + (r() - 0.5) * 0.3;
      const bough = new THREE.Mesh(planeGeo, boughMat);
      bough.position.set(0, ty, 0);
      bough.rotation.order = 'YXZ';
      bough.rotation.y = a;
      bough.rotation.x = 0.96 + (1 - f) * 0.28 + (r() - 0.5) * 0.1;
      bough.scale.set(boughLen * 0.92, boughLen, 1);
      bough.castShadow = true; bough.receiveShadow = true;
      g.add(bough);
    }
  }
  return g;
}

// Detailed arched palm tree with ringed curved trunk and alpha-cut fronds
export function createDetailedPalm(x = 0, z = 0, scale = 1, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  g.rotation.y = rot;
  const barkMat = getBarkMat('#b99772');
  let y = 0, xo = 0;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.19 - i * 0.012, 0.25 - i * 0.012, 1.0, 9), barkMat);
    seg.position.set(xo, y + 0.48, 0);
    seg.rotation.z = -0.055 * i;
    seg.castShadow = true; seg.receiveShadow = true;
    g.add(seg);
    y += 0.92;
    xo += 0.065 * i;
  }
  const frondMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: palmFrondTex(),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  applySubsurfaceApprox(frondMat, { color: '#b4e65a', power: 0.34 });
  injectWind(frondMat, 0.24, y - 0.5, 'palm');

  const fGeo = new THREE.PlaneGeometry(1.55, 3.8, 1, 6);
  const pos = fGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = (pos.getY(i) + 1.9) / 3.8; // 0 at stem, 1 at tip
    pos.setZ(i, -Math.pow(v, 1.85) * 1.65);
    pos.setY(i, v * 3.8);
  }
  fGeo.computeVertexNormals();
  for (let i = 0; i < 8; i++) {
    const fr = new THREE.Mesh(fGeo, frondMat);
    fr.position.set(xo, y - 0.12, 0);
    fr.rotation.order = 'YXZ';
    fr.rotation.y = (i / 8) * Math.PI * 2;
    fr.rotation.x = 1.48 + (i % 2) * 0.26;
    fr.castShadow = true;
    g.add(fr);
  }
  return g;
}

// Procedural displaced stratified rock boulder
export function createRockGeo(seed = 1, detail = 2) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  const r = rng(seed);
  const sx = 0.9 + r() * 0.6, sy = 0.55 + r() * 0.45, sz = 0.85 + r() * 0.55;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const n = Math.sin(vx * 3.7 + seed) * Math.cos(vz * 3.3 - seed * 0.5) * 0.18
            + Math.sin(vy * 5.1 + vx * 2.2) * 0.09;
    const flatBottom = vy < -0.35 ? 0.62 : 1.0;
    pos.setXYZ(i, vx * (1 + n) * sx, vy * (1 + n * 0.7) * sy * flatBottom, vz * (1 + n) * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

// GPU-Instanced grass tuft scatter (terrain-aware, distance-filtered, deterministic wind!)
export function scatterGrass({
  parent,
  count = null,
  area = 70,
  seed = 101,
  season = 'summer',
  sampleHeight = () => 0,
  excludeFn = () => false,
  scaleRange = [0.65, 1.35],
} = {}) {
  const pal = SEASON_PALETTES[season] || SEASON_PALETTES.summer;
  const N = count ?? getQuality().grassCount ?? 750;
  // Crossed two-plane tuft geometry
  const p1 = new THREE.PlaneGeometry(1.1, 0.95);
  p1.translate(0, 0.45, 0);
  const p2 = p1.clone();
  p2.rotateY(Math.PI / 2);
  const geo = mergeSimple([p1, p2]);
  // Upward-tilted normals let sunlight illuminate grass blades warmly instead of dark side-shading!
  const gn = geo.attributes.normal;
  for (let i = 0; i < gn.count; i++) gn.setXYZ(i, 0, 1, 0);
  gn.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff', // instanced color carries full biome palette (prevents double-multiply darkening!)
    map: grassTuftTex(),
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  applySubsurfaceApprox(mat, { color: season === 'autumn' ? '#d4b84a' : '#a8e858', power: 0.28 });
  injectWind(mat, 0.16, 0.0, 'grass');

  const inst = new THREE.InstancedMesh(geo, mat, N);
  inst.receiveShadow = true;
  inst.castShadow = false;
  const r = rng(seed);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < N * 2 && placed < N; i++) {
    const x = (r() - 0.5) * area;
    const z = (r() - 0.5) * area;
    const y = sampleHeight(x, z);
    if (excludeFn(x, z, y)) continue;
    dummy.position.set(x, y - 0.06, z);
    dummy.rotation.set(0, r() * Math.PI * 2, 0);
    const sc = scaleRange[0] + r() * (scaleRange[1] - scaleRange[0]);
    dummy.scale.set(sc, sc * (0.8 + r() * 0.45), sc);
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);
    cTmp.set(pal.grass).offsetHSL((r() - 0.5) * 0.04, (r() - 0.5) * 0.08, (r() - 0.5) * 0.1 + 0.12);
    inst.setColorAt(placed, cTmp);
    placed++;
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

// GPU-Instanced rocks / boulders / pebbles with moss or snow tint
export function scatterRocks({
  parent,
  count = null,
  area = 80,
  seed = 303,
  sampleHeight = () => 0,
  excludeFn = () => false,
  scaleRange = [0.35, 1.8],
  tint = '#b8b4aa',
  snowy = false,
} = {}) {
  const N = count ?? getQuality().rockCount ?? 28;
  const geo = createRockGeo(seed + 13, 2);
  const s = getPBRSet('rock', 2);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff', // instanced color carries full tint (prevents double-multiply darkening!)
    map: s.map,
    normalMap: s.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: s.roughnessMap,
    roughness: 0.92,
    aoMap: s.aoMap,
  });
  const inst = new THREE.InstancedMesh(geo, mat, N);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const r = rng(seed);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < N * 2 && placed < N; i++) {
    const x = (r() - 0.5) * area;
    const z = (r() - 0.5) * area;
    const y = sampleHeight(x, z);
    if (excludeFn(x, z, y)) continue;
    const sl = Math.max(Math.abs(sampleHeight(x + 1.2, z) - y), Math.abs(sampleHeight(x, z + 1.2) - y));
    if (sl > 1.45) continue;
    const sc = scaleRange[0] + Math.pow(r(), 1.6) * (scaleRange[1] - scaleRange[0]);
    dummy.position.set(x, y - sc * 0.12, z);
    dummy.rotation.set((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4);
    dummy.scale.set(sc * (0.85 + r() * 0.35), sc * (0.6 + r() * 0.55), sc * (0.85 + r() * 0.35));
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);
    cTmp.set(snowy ? '#cfd7e0' : tint).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.12 + 0.08);
    inst.setColorAt(placed, cTmp);
    placed++;
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

// GPU-Instanced wildflower tufts
export function scatterFlowers({
  parent,
  count = 90,
  area = 48,
  seed = 505,
  season = 'summer',
  sampleHeight = () => 0,
  excludeFn = () => false,
} = {}) {
  const pal = SEASON_PALETTES[season] || SEASON_PALETTES.summer;
  const geo = new THREE.SphereGeometry(0.16, 7, 6);
  geo.scale(1.15, 0.72, 1.15);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.68 });
  applySubsurfaceApprox(mat, { color: '#ffeed0', power: 0.25 });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const r = rng(seed);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < count * 2 && placed < count; i++) {
    const x = (r() - 0.5) * area;
    const z = (r() - 0.5) * area;
    const y = sampleHeight(x, z);
    if (excludeFn(x, z, y)) continue;
    dummy.position.set(x, y + 0.36 + r() * 0.18, z);
    dummy.rotation.set(0, r() * 6.28, 0);
    dummy.scale.setScalar(0.75 + r() * 0.65);
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);
    cTmp.set(pal.flower[Math.floor(r() * pal.flower.length)]);
    inst.setColorAt(placed, cTmp);
    placed++;
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

// Detailed shrub / bush using alpha-cut foliage cards (zero sphere blobs!)
export function createDetailedBush(x = 0, z = 0, scale = 1, opts = {}) {
  const r = rng(Math.round(x * 23 + z * 11 + (opts.seed || 5)));
  const g = new THREE.Group();
  g.position.set(x, opts.y || 0, z);
  g.scale.setScalar(scale);
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color || '#3c8532',
    map: leafClusterTex(17),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.86,
  });
  applySubsurfaceApprox(mat, { color: '#9ee056', power: 0.22 });
  injectWind(mat, 0.08, 0.0, 'bush');
  const card = new THREE.PlaneGeometry(1.6, 1.3);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(card, mat);
    m.position.set((r() - 0.5) * 0.8, 0.52 + r() * 0.22, (r() - 0.5) * 0.8);
    m.rotation.set((r() - 0.5) * 0.4, (i / 6) * Math.PI * 2 + r() * 0.4, 0);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// Fallen mossy log / forest ground microdetail
export function createFallenLog(x = 0, z = 0, yaw = 0, y = 0) {
  const g = new THREE.Group();
  g.position.set(x, y + 0.28, z);
  g.rotation.set(0, yaw, Math.PI / 2);
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 4.2, 10), getBarkMat('#6e553e'));
  log.castShadow = true; log.receiveShadow = true;
  g.add(log);
  const moss = new THREE.Mesh(
    new THREE.CylinderGeometry(0.30, 0.38, 2.2, 10, 1, true, -0.9, 1.8),
    new THREE.MeshStandardMaterial({ color: '#4d7a36', roughness: 0.96 })
  );
  moss.position.y = -0.2;
  moss.rotation.y = Math.PI;
  g.add(moss);
  return g;
}

// Small zero-dependency geometry merge helper for crossed grass tufts
function mergeSimple(geos) {
  let totalVerts = 0, totalIdx = 0;
  for (const g of geos) { totalVerts += g.attributes.position.count; totalIdx += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const idx = new Uint32Array(totalIdx);
  let vOff = 0, iOff = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const u = g.attributes.uv.array;
    pos.set(p, vOff * 3);
    nrm.set(n, vOff * 3);
    uv.set(u, vOff * 2);
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx[iOff + i] = g.index.array[i] + vOff;
      iOff += g.index.count;
    } else {
      for (let i = 0; i < g.attributes.position.count; i++) idx[iOff + i] = vOff + i;
      iOff += g.attributes.position.count;
    }
    vOff += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

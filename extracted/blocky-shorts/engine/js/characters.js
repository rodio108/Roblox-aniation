// Smooth Cinematic Stylized-Realistic Human Character Builder (v6.0)
// Upgrades over v5.0:
//   - Sculpted anatomical head (refined cranium, cheekbones, tapered jawline, defined chin, brow volume)
//   - Natural sloped 3D nose bridge + rounded tip + alae (replaces vertical stubby sausage!)
//   - Sculpted outer/inner ears angled naturally against skull
//   - Trapezius / clavicle neck-to-torso collar transition (eliminates abrupt seam!)
//   - Articulated elbow joints (elbowL/elbowR), tapered forearms, sculpted palms & individual fingers
//   - Contoured thighs, knee joints (kneeL/kneeR), calves, ankles & sneakers with outsole grounded at y = 0
//   - Natural lower hairline with layered curved strands/bangs + sideburns + PBR hair sheen
//   - Character visual style configuration (`CHARACTER_STYLES`) ready for custom user style reference
//   - Per-character identity stability (consistent iris, hair, skin, clothes, relative height across all shots)
//   - Canonical world-scale metadata (`heightMeters`, `heightUnits`, `baseHeightUnits`)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, PM, mesh, rng, pick, hash, canvasTex } from './util.js';
import { getPBRSet, makeFabricMat, makeLeatherMat, applySubsurfaceApprox } from './materials.js';
import { faceMaterial, faceParts, FW, FH } from './faces.js';
import { resolveCharacterScale, BASE_RIG_HEIGHT } from './world-scale.js';

// Configurable character style presets (swap/extend when user supplies a specific art-direction reference)
export const CHARACTER_STYLES = {
  'stylized-realistic': { headScale: [0.96, 1.0, 1.06], shoulderWidth: 1.0, skinRoughness: 0.96, sssPower: 0.24 },
  'cinematic-youth':    { headScale: [0.99, 1.01, 1.05], shoulderWidth: 0.94, skinRoughness: 0.95, sssPower: 0.26 },
  'realistic-adult':    { headScale: [0.92, 0.99, 1.04], shoulderWidth: 1.04, skinRoughness: 0.98, sssPower: 0.22 },
};

function makeLathe(pts, seg = 36, phiStart = Math.PI, phiLength = Math.PI * 2) {
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg, phiStart, phiLength);
  g.computeVertexNormals();
  return g;
}

// Sculpted human cranium/jawline/chin profile (wider cheekbones/temples, tapered jaw, soft chin)
const HEAD_PROFILE = [
  [0.0,  -0.66],
  [0.18, -0.64],
  [0.36, -0.53],
  [0.49, -0.34],
  [0.57, -0.10],
  [0.61,  0.14],
  [0.62,  0.34],
  [0.58,  0.54],
  [0.44,  0.69],
  [0.22,  0.76],
  [0.0,   0.78],
];
const HEAD_SCALE = [0.96, 1.02, 1.06];

// Flush curved face decal sampled strictly across front face zone (bottom chin -> forehead)
const FACE_PROFILE = [
  [0.445, -0.46],
  [0.515, -0.31],
  [0.562, -0.15],
  [0.592,  0.02],
  [0.616,  0.18],
  [0.624,  0.33],
  [0.612,  0.46],
  [0.584,  0.56],
].map(([r, y]) => [r + 0.017, y]);

const GEO = {
  head: (() => { const g = makeLathe(HEAD_PROFILE, 52); g.scale(...HEAD_SCALE); return g; })(),
  face: (() => { const g = makeLathe(FACE_PROFILE, 40, -0.84, 1.68); g.scale(...HEAD_SCALE); return g; })(),
  earOuter: (() => { const g = new THREE.SphereGeometry(0.145, 18, 14); g.scale(0.45, 1.08, 0.78); return g; })(),
  earInner: (() => { const g = new THREE.SphereGeometry(0.08, 12, 10); g.scale(0.32, 0.72, 0.56); return g; })(),
  // Sculpted natural nose bridge + soft rounded tip (zero sausage cone!)
  noseBridge: (() => {
    const g = new THREE.CapsuleGeometry(0.044, 0.22, 8, 14);
    g.scale(0.88, 1.0, 1.25);
    return g;
  })(),
  noseTip: (() => { const g = new THREE.SphereGeometry(0.056, 16, 12); g.scale(1.12, 0.85, 1.0); return g; })(),
  noseWing: (() => { const g = new THREE.SphereGeometry(0.038, 12, 10); g.scale(0.95, 0.78, 0.92); return g; })(),
  // Neck with natural sternocleidomastoid taper + trapezius collar base bridging torso seam
  neck: makeLathe([[0.275, -0.08], [0.235, 0.14], [0.215, 0.36], [0.225, 0.56], [0.245, 0.66]], 28),
  trapezius: (() => {
    const g = makeLathe([[0.0, -0.10], [0.76, -0.08], [0.64, 0.08], [0.36, 0.24], [0.245, 0.32], [0.0, 0.34]], 32);
    g.scale(1.06, 1.0, 0.66);
    return g;
  })(),
  // Sculpted athletic torso (hips -> tapered waist -> chest -> sloped shoulders)
  torso: (() => {
    const g = makeLathe([
      [0.0,  0.0],
      [0.67, 0.03],
      [0.72, 0.22],
      [0.62, 0.66],
      [0.74, 1.22],
      [0.84, 1.62],
      [0.72, 1.88],
      [0.36, 2.02],
      [0.0,  2.05],
    ], 48);
    g.scale(1.06, 1.0, 0.66);
    return g;
  })(),
  pelvis: (() => { const g = new THREE.SphereGeometry(0.72, 32, 20); g.scale(1.04, 0.58, 0.66); return g; })(),
  shirtDecal: (() => {
    const g = new THREE.CylinderGeometry(0.83, 0.71, 1.54, 30, 1, true, -0.78, 1.56);
    g.scale(1.07, 1.0, 0.70);
    return g;
  })(),
  collar: new THREE.TorusGeometry(0.30, 0.052, 10, 30),
  shoulderCap: new THREE.SphereGeometry(0.245, 22, 16),
  // Articulated upper arm (length 0.96) + elbow sphere + forearm (length 0.92)
  upperArm: makeLathe([
    [0.0,  -0.96],
    [0.165, -0.92],
    [0.185, -0.70],
    [0.215, -0.35],
    [0.235, -0.05],
    [0.21,   0.04],
    [0.0,    0.06],
  ], 22),
  elbowCap: new THREE.SphereGeometry(0.168, 16, 12),
  forearm: makeLathe([
    [0.0,  -0.92],
    [0.118, -0.88],
    [0.132, -0.68],
    [0.172, -0.26],
    [0.168, -0.02],
    [0.0,    0.04],
  ], 22),
  sleeveShort: makeLathe([[0.228, -0.62], [0.255, -0.32], [0.268, -0.04], [0.225, 0.06]], 22),
  cuff: new THREE.TorusGeometry(0.145, 0.036, 8, 20),
  wristBall: new THREE.SphereGeometry(0.115, 12, 10),
  palm: (() => {
    const g = new THREE.SphereGeometry(0.165, 18, 14);
    g.scale(0.86, 1.06, 0.48);
    return g;
  })(),
  fingerProx: new THREE.CapsuleGeometry(0.030, 0.11, 5, 8),
  thumb: new THREE.CapsuleGeometry(0.038, 0.12, 6, 10),
  // Contoured legs: thigh (1.0) -> knee (pivot) -> calf/shin (1.0) -> sneaker sole flush at y = -1.04
  thigh: makeLathe([
    [0.0,  -1.02],
    [0.21, -0.98],
    [0.235, -0.78],
    [0.295, -0.44],
    [0.34, -0.08],
    [0.31,  0.05],
    [0.0,   0.07],
  ], 26),
  kneeCap: new THREE.SphereGeometry(0.215, 16, 12),
  shin: makeLathe([
    [0.0,  -0.96],
    [0.145, -0.92],
    [0.175, -0.70],
    [0.245, -0.30],
    [0.22, -0.02],
    [0.0,   0.04],
  ], 26),
  shoeUpper: (() => {
    const g = new THREE.CapsuleGeometry(0.20, 0.36, 12, 20);
    g.rotateX(Math.PI / 2);
    g.scale(1.02, 0.72, 1.18);
    return g;
  })(),
  shoeToe: (() => { const g = new THREE.SphereGeometry(0.195, 16, 12); g.scale(1.02, 0.56, 1.08); return g; })(),
  sole: (() => {
    const g = new THREE.CapsuleGeometry(0.205, 0.39, 8, 18);
    g.rotateX(Math.PI / 2);
    g.scale(1.06, 0.26, 1.22);
    return g;
  })(),
};

// ---------- shirt designs (curved front decal)
const shirtCache = {};
function shirtMaterial(design, main, accent) {
  const key = design + main + accent; if (shirtCache[key]) return shirtCache[key];
  const [kind, arg] = String(design).split(':');
  const t = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.lineCap = 'round';
    const A = accent || '#ffffff';
    switch (kind) {
      case 'stripe': g.fillStyle = A; g.fillRect(0, 96, w, 40); break;
      case 'stripes': g.fillStyle = A; for (let y = 20; y < h; y += 54) g.fillRect(0, y, w, 22); break;
      case 'number': g.fillStyle = A; g.font = "900 132px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(arg || '7', w / 2, h / 2 + 6); break;
      case 'letter': g.fillStyle = A; g.beginPath(); g.arc(w / 2, h / 2 - 10, 56, 0, 7); g.fill(); g.fillStyle = main; g.font = "900 78px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((arg || 'A').slice(0, 2), w / 2, h / 2 - 4); break;
      case 'star': g.fillStyle = A; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 26 : 64, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 - 6 + Math.sin(a) * r); } g.fill(); break;
      case 'heart': g.fillStyle = A; const x = w / 2, y = h / 2; g.beginPath(); g.moveTo(x, y + 54); g.bezierCurveTo(x - 100, y - 10, x - 46, y - 82, x, y - 28); g.bezierCurveTo(x + 46, y - 82, x + 100, y - 10, x, y + 54); g.fill(); break;
      case 'suit': g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(w / 2 - 50, 0); g.lineTo(w / 2, 140); g.lineTo(w / 2 + 50, 0); g.fill(); g.fillStyle = A; g.beginPath(); g.moveTo(w / 2 - 13, 14); g.lineTo(w / 2 + 13, 14); g.lineTo(w / 2 + 18, 114); g.lineTo(w / 2, 142); g.lineTo(w / 2 - 18, 114); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2 - 50, 0); g.lineTo(w / 2 - 6, 140); g.moveTo(w / 2 + 50, 0); g.lineTo(w / 2 + 6, 140); g.stroke(); break;
      case 'hoodie': g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.roundRect(62, 148, 132, 76, 20); g.fill(); g.strokeStyle = A; g.lineWidth = 7; g.beginPath(); g.moveTo(106, 0); g.lineTo(100, 74); g.moveTo(150, 0); g.lineTo(156, 74); g.stroke(); break;
      case 'overalls': g.fillStyle = A; g.fillRect(62, 110, 132, 146); g.fillRect(62, 0, 24, 120); g.fillRect(170, 0, 24, 120); g.fillStyle = '#f4d35e'; for (const xx of [74, 182]) { g.beginPath(); g.arc(xx, 116, 8, 0, 7); g.fill(); } break;
      case 'coat': g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(124, 0, 7, h); g.fillStyle = '#9fb3c8'; g.beginPath(); g.moveTo(w / 2 - 46, 0); g.lineTo(w / 2, 86); g.lineTo(w / 2 + 46, 0); g.fill(); g.fillStyle = A; g.fillRect(148, 128, 46, 8); break;
      case 'police': g.fillStyle = '#f2c230'; g.beginPath(); for (let i = 0; i < 12; i++) { const r = i % 2 ? 14 : 26, a = -Math.PI / 2 + i * Math.PI / 6; g.lineTo(168 + Math.cos(a) * r, 80 + Math.sin(a) * r); } g.fill(); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(124, 0, 7, h); break;
      case 'chef': g.fillStyle = 'rgba(0,0,0,.35)'; for (const yy of [58, 116, 174]) for (const xx of [98, 158]) { g.beginPath(); g.arc(xx, yy, 7, 0, 7); g.fill(); } break;
      case 'tie': g.fillStyle = A; g.beginPath(); g.moveTo(w / 2 - 12, 0); g.lineTo(w / 2 + 12, 0); g.lineTo(w / 2 + 20, 146); g.lineTo(w / 2, 176); g.lineTo(w / 2 - 20, 146); g.fill(); break;
      case 'skull': g.fillStyle = A; g.beginPath(); g.arc(w / 2, 108, 48, 0, 7); g.fill(); g.fillRect(w / 2 - 30, 134, 60, 44); g.fillStyle = main; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 20, 108, 13, 0, 7); g.fill(); } break;
      case 'jacket': g.fillStyle = A; g.fillRect(92, 0, 72, h); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(88, 0, 5, h); g.fillRect(163, 0, 5, h); g.fillStyle = '#e5e7eb'; g.fillRect(126, 0, 4, h); break;
      case 'jersey': g.fillStyle = A; g.fillRect(0, 32, w, 16); g.fillRect(0, 206, w, 16); g.font = "900 112px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(arg || '10', w / 2, h / 2); break;
      case 'vest': g.fillStyle = A; g.fillRect(0, 0, 74, h); g.fillRect(w - 74, 0, 74, h); g.fillStyle = '#e5ff59'; g.fillRect(0, 150, w, 18); g.fillRect(0, 198, w, 18); break;
      case 'armor': g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 7; g.strokeRect(30, 24, w - 60, 114); g.fillStyle = A; g.beginPath(); g.arc(w / 2, 82, 24, 0, 7); g.fill(); break;
      case 'space': g.fillStyle = '#d8dee6'; g.fillRect(72, 36, 112, 80); g.fillStyle = '#1f2937'; g.fillRect(84, 48, 88, 56); g.fillStyle = '#3fd0ff'; g.fillRect(94, 58, 28, 16); g.fillStyle = '#ff5c5c'; g.beginPath(); g.arc(146, 66, 9, 0, 7); g.fill(); g.fillStyle = '#2b7bf0'; g.fillRect(0, 150, w, 16); g.fillStyle = '#e8352e'; g.fillRect(0, 174, w, 12); break;
      case 'ninja': g.strokeStyle = A; g.lineWidth = 16; g.beginPath(); g.moveTo(0, 194); g.lineTo(w, 194); g.moveTo(44, 0); g.lineTo(w - 44, h); g.stroke(); g.fillStyle = '#cfd4da'; g.beginPath(); g.arc(128, 194, 16, 0, 7); g.fill(); break;
      case 'pirate': g.fillStyle = A; for (let yy = 0; yy < h; yy += 44) g.fillRect(0, yy, w, 20); g.fillStyle = '#4a2c16'; g.fillRect(0, 184, w, 26); g.fillStyle = '#f2c230'; g.fillRect(108, 180, 40, 34); break;
      case 'wizard': g.fillStyle = A; for (const [sx, sy, sr] of [[68, 72, 16], [182, 92, 13], [122, 166, 20], [186, 196, 11], [62, 192, 12]]) { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? sr * .45 : sr, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); } g.fill(); } break;
      case 'fire': g.fillStyle = '#f5ff4f'; g.fillRect(0, 154, w, 20); g.fillStyle = '#ff9800'; g.fillRect(0, 176, w, 12); g.fillStyle = '#e53935'; g.beginPath(); g.arc(174, 72, 18, 0, 7); g.fill(); break;
      case 'super': g.fillStyle = A; g.beginPath(); g.moveTo(w / 2, 36); g.lineTo(w / 2 + 58, 90); g.lineTo(w / 2, 168); g.lineTo(w / 2 - 58, 90); g.closePath(); g.fill(); g.fillStyle = main; g.font = "900 78px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((arg || 'S').slice(0, 1), w / 2, 100); break;
      case 'zombie': g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 156, w, 26); g.fillStyle = '#4e5d40'; g.beginPath(); g.moveTo(36, 256); g.lineTo(68, 170); g.lineTo(100, 256); g.lineTo(138, 190); g.lineTo(182, 256); g.fill(); break;
      case 'uniform': g.fillStyle = '#f4f6f9'; g.beginPath(); g.moveTo(78, 0); g.lineTo(128, 86); g.lineTo(178, 0); g.fill(); g.fillStyle = A; g.beginPath(); g.moveTo(118, 48); g.lineTo(138, 48); g.lineTo(146, 126); g.lineTo(128, 144); g.lineTo(110, 126); g.fill(); break;
      case 'lab': g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(124, 0, 7, h); g.fillStyle = A; g.fillRect(146, 112, 50, 44); g.fillStyle = '#ff4d4d'; g.fillRect(154, 92, 9, 24); g.fillStyle = '#2b7bf0'; g.fillRect(170, 92, 9, 24); break;
      default: break;
    }
  });
  shirtCache[key] = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .05, roughness: .72, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  return shirtCache[key];
}

// ---------- presets (37 stylized-realistic characters with natural iris/hair/skin colors)
export const PRESETS = {
  kid:         { skin: '#edc09a', iris: '#4f3524', shirt: '#1fbf6a', shirtDesign: 'stripe', accent: '#ffffff', pants: '#2b4fb8', sleeves: 'long', hat: 'cap', hatColor: '#e8352e', hair: 'short', hairColor: '#2a1d14' },
  girl:        { skin: '#f0c8a4', iris: '#4c3424', shirt: '#e05892', shirtDesign: 'heart', accent: '#ffffff', pants: '#3e6ec0', sleeves: 'short', hair: 'pony', hairColor: '#4e2f1a', extras: ['blush'] },
  boy:         { skin: '#d19868', iris: '#3c2618', shirt: '#2b6cb0', shirtDesign: 'hoodie', accent: '#f1f5f9', pants: '#1f2937', sleeves: 'long', hair: 'sidepart', hairColor: '#1f1510', shoes: '#e2e8f0' },
  dad:         { skin: '#e6b88e', iris: '#4a5c44', shirt: '#4a7fbf', shirtDesign: 'plain', pants: '#544638', sleeves: 'long', hair: 'sidepart', hairColor: '#3b2716', beard: '#3b2716', belt: '#2c1e12' },
  mom:         { skin: '#eec6a2', iris: '#523828', shirt: '#8b52c9', shirtDesign: 'plain', pants: '#2a2a35', sleeves: 'long', hair: 'bob', hairColor: '#5e321a' },
  grandma:     { skin: '#e9ccb2', iris: '#4f5d6b', shirt: '#b66e9e', shirtDesign: 'plain', pants: '#644a6e', bottom: 'skirt', hair: 'bun', hairColor: '#d0d5da', extras: ['glasses'] },
  grandpa:     { skin: '#e0b792', iris: '#4e5b68', shirt: '#7d6e52', shirtDesign: 'plain', pants: '#42444d', hair: 'bald', hairColor: '#d8d8d8', extras: ['glasses', 'stache'], belt: '#2c1e12' },
  teacher:     { skin: '#dfb086', iris: '#3d2a1c', shirt: '#f4f4f4', shirtDesign: 'tie', accent: '#1f2b5a', pants: '#2c2c34', sleeves: 'long', hair: 'sidepart', hairColor: '#2a1c12', beard: '#332216', extras: ['glasses'], bowtie: '#151515', suspenders: '#4a3a2a' },
  mayor:       { skin: '#e8bd96', iris: '#4a5e70', shirt: '#333640', shirtDesign: 'suit', accent: '#991b1b', pants: '#1d1d22', sleeves: 'long', hat: 'top', hatColor: '#141418', extras: ['stache'], shoes: '#141418', belt: '#111111' },
  boss:        { skin: '#e6b78d', iris: '#3e4c58', shirt: '#23262e', shirtDesign: 'suit', accent: '#c0392b', pants: '#23262e', sleeves: 'long', hair: 'sidepart', hairColor: '#222226', shoes: '#111111', belt: '#111111' },
  worker:      { skin: '#c48b5a', iris: '#3b2618', shirt: '#f28c1c', shirtDesign: 'overalls', accent: '#2b4fb8', pants: '#2b4fb8', sleeves: 'short', hat: 'hard', hatColor: '#f4c20d', belt: '#3a2a18' },
  chef:        { skin: '#f0c8a4', iris: '#4e3522', shirt: '#ffffff', shirtDesign: 'chef', pants: '#2c2c34', sleeves: 'long', hat: 'chef', hatColor: '#ffffff', extras: ['stache'], apron: '#f8f8f8' },
  doctor:      { skin: '#e6b78d', iris: '#4c5f48', shirt: '#f6f8fa', shirtDesign: 'coat', accent: '#2a6fd6', pants: '#3a4a6a', sleeves: 'long', hair: 'short', hairColor: '#3b2716', extras: ['glasses'] },
  dentist:     { skin: '#f0c8a4', iris: '#4a6a7d', shirt: '#49b5a9', shirtDesign: 'plain', pants: '#49b5a9', sleeves: 'short', hair: 'pony', hairColor: '#2e1e12', mask: true },
  cop:         { skin: '#8a5a36', iris: '#2a1a10', shirt: '#24407a', shirtDesign: 'police', pants: '#1c2c52', sleeves: 'long', hat: 'police', hatColor: '#1c2c52', extras: ['shades'], belt: '#141418' },
  farmer:      { skin: '#e6b78d', iris: '#4d6044', shirt: '#b8372a', shirtDesign: 'overalls', accent: '#3a5fa8', pants: '#3a5fa8', sleeves: 'long', hat: 'cowboy', hatColor: '#b99044', beard: '#7a4d24', belt: '#4a2e16' },
  gamer:       { skin: '#e8bd95', iris: '#4e3622', shirt: '#222428', shirtDesign: 'hoodie', accent: '#ffffff', pants: '#32363d', sleeves: 'long', hat: 'beanie', hatColor: '#7c3aed', headphones: '#e8352e' },
  noob:        { skin: '#edc29a', iris: '#4a3220', shirt: '#2a7bd8', shirtDesign: 'plain', pants: '#3a9b54', sleeves: 'short', hair: 'short', hairColor: '#3d2a18' },
  king:        { skin: '#eab98e', iris: '#4a5a68', shirt: '#8e1c2a', shirtDesign: 'plain', pants: '#3a1a40', sleeves: 'long', hat: 'crown', hatColor: '#f2c230', cape: '#a8122b', beard: '#d9d9d9', belt: '#f2c230' },
  robot:       { skin: '#b9c2cc', iris: '#38e8ff', shirt: '#7d8996', shirtDesign: 'letter:R', accent: '#3fd0ff', pants: '#5e6873', sleeves: 'long', hair: 'bald', antenna: true, expr: 'robot', extras: [] },
  villain:     { skin: '#a8b0a4', iris: '#7a2c24', shirt: '#17171b', shirtDesign: 'skull', accent: '#b3132e', pants: '#17171b', sleeves: 'long', hair: 'spiky', hairColor: '#151518', cape: '#151518', extras: ['scar'] },
  astronaut:   { skin: '#e6b78d', iris: '#48607a', shirt: '#f4f6f9', shirtDesign: 'space', accent: '#2b7bf0', pants: '#e6eaef', sleeves: 'long', hat: 'astronaut', hatColor: '#f4f6f9', backpack: '#cfd6de', belt: '#2b7bf0' },
  ninja:       { skin: '#e6b78d', iris: '#2c1e16', shirt: '#1d1f26', shirtDesign: 'ninja', accent: '#c0392b', pants: '#181a20', sleeves: 'long', hat: 'ninja', hatColor: '#1d1f26', mask: '#181a20', scarf: '#c0392b' },
  knight:      { skin: '#e6b78d', iris: '#4a5c6c', shirt: '#a6b0bc', shirtDesign: 'armor', accent: '#f2c230', pants: '#737d8a', sleeves: 'long', hat: 'knight', hatColor: '#a6b0bc', cape: '#b3132e', armor: '#939da9', belt: '#5a3a18' },
  wizard:      { skin: '#e6b78d', iris: '#4b647d', shirt: '#3a2b7a', shirtDesign: 'wizard', accent: '#f2c230', pants: '#2a1d5e', sleeves: 'long', hat: 'wizard', hatColor: '#3a2b7a', beard: '#e2e2e2', cape: '#4a3299' },
  pirate:      { skin: '#c48b5a', iris: '#3a2416', shirt: '#f4f4f4', shirtDesign: 'pirate', accent: '#c0392b', pants: '#2c2c34', sleeves: 'long', hat: 'pirate', hatColor: '#1a1a1f', beard: '#2a1a0e', extras: ['eyepatch'], belt: '#4a2c16' },
  firefighter: { skin: '#c48b5a', iris: '#382416', shirt: '#2b2d34', shirtDesign: 'fire', accent: '#f5ff4f', pants: '#22242a', sleeves: 'long', hat: 'fire', hatColor: '#d92626', belt: '#111111' },
  scientist:   { skin: '#f0c8a4', iris: '#4b685e', shirt: '#f6f8fa', shirtDesign: 'lab', accent: '#4cc9f0', pants: '#3e4c5e', sleeves: 'long', hair: 'curly', hairColor: '#5a3a1e', extras: ['glasses'] },
  athlete:     { skin: '#8a5a36', iris: '#2a1a10', shirt: '#e8352e', shirtDesign: 'jersey:10', accent: '#ffffff', pants: '#1f1f24', bottom: 'shorts', sleeves: 'none', hair: 'dreads', hairColor: '#1b120c', shoes: '#e8352e' },
  superhero:   { skin: '#e6b78d', iris: '#3f6e9a', shirt: '#1d4ed8', shirtDesign: 'super:S', accent: '#facc15', pants: '#dc2626', sleeves: 'long', hair: 'sidepart', hairColor: '#111111', cape: '#dc2626', belt: '#facc15' },
  zombie:      { skin: '#7fa86b', iris: '#6c7c4e', shirt: '#4f7a8a', shirtDesign: 'zombie', accent: '#334d59', pants: '#4b453b', sleeves: 'short', hair: 'short', hairColor: '#2c3d24', expr: 'dizzy' },
  alien:       { skin: '#5ce07d', iris: '#1a282e', shirt: '#4338ca', shirtDesign: 'star', accent: '#38bdf8', pants: '#1e1b4b', sleeves: 'long', hair: 'bald', antenna: true, expr: 'surprised' },
  baker:       { skin: '#f0c8a4', iris: '#523a26', shirt: '#fff8ec', shirtDesign: 'chef', pants: '#6b4a35', sleeves: 'short', hat: 'chef', hatColor: '#ffffff', apron: '#d97706', extras: ['blush'] },
  judge:       { skin: '#8a5a36', iris: '#2c1c12', shirt: '#18181b', shirtDesign: 'tie', accent: '#ffffff', pants: '#18181b', sleeves: 'long', hair: 'curly', hairColor: '#d4d4d8', extras: ['glasses'] },
  waiter:      { skin: '#e6b78d', iris: '#4a3424', shirt: '#ffffff', shirtDesign: 'suit', accent: '#111111', pants: '#18181b', sleeves: 'long', hair: 'sidepart', hairColor: '#2e1e12', bowtie: '#c0392b', apron: '#18181b' },
  mechanic:    { skin: '#c48b5a', iris: '#382618', shirt: '#334155', shirtDesign: 'vest', accent: '#475569', pants: '#1e293b', sleeves: 'short', hat: 'cap_flat', hatColor: '#2563eb', belt: '#111111' },
  streamer:    { skin: '#e8bd95', iris: '#4e3866', shirt: '#111827', shirtDesign: 'jacket', accent: '#a855f7', pants: '#1f2937', sleeves: 'long', hair: 'spiky', hairColor: '#ec4899', headphones: '#38bdf8', expr: 'cool', extras: ['shades'] },
};

export const SKINS = ['#f0cab0', '#e6b78d', '#d09868', '#b57b4e', '#8a5a36', '#613c24'];
export const IRISES = ['#3a2518', '#4f3524', '#5c4028', '#465d46', '#466078'];
export const SHIRTS = ['#d9423a', '#2b6cb0', '#d9822b', '#7c3aed', '#d8558c', '#1c8c8c', '#edf0f4', '#232830', '#c9a336', '#3a8c52', '#269a68', '#a8342a'];
export const PANTS = ['#2b4588', '#1f242e', '#3e5e34', '#5e4632', '#2c5488', '#5e6570', '#323742'];

export function randomSpec(seed) {
  const r = rng(seed); const hk = r();
  const o = {
    skin: pick(r, SKINS), iris: pick(r, IRISES),
    shirt: pick(r, SHIRTS), pants: pick(r, PANTS),
    sleeves: pick(r, ['long', 'short', 'long']),
    shirtDesign: pick(r, ['plain', 'plain', 'stripe', 'hoodie', 'jacket', 'number:' + (1 + (r() * 9 | 0))]),
    accent: '#ffffff',
  };
  if (hk < .16) Object.assign(o, { hat: pick(r, ['cap', 'cap_back', 'beanie', 'beret']), hatColor: pick(r, SHIRTS) });
  else if (hk < .50) Object.assign(o, { hair: pick(r, ['pony', 'bob', 'long', 'bun']), hairColor: pick(r, ['#4e2f1a', '#1b120c', '#8c6432', '#5e281a']) });
  else Object.assign(o, { hair: pick(r, ['short', 'spiky', 'afro', 'curly', 'sidepart']), hairColor: pick(r, ['#1b120c', '#332216', '#4e2f1a']) });
  if (r() < .14) o.extras = ['glasses'];
  if (r() < .35) o.belt = '#2c1e12';
  return o;
}

export function makeCharacter(specIn = {}, name = 'npc', opts = {}) {
  const spec = { ...(PRESETS[specIn.preset] || {}), ...specIn };
  const o = {
    skin: '#e6b78d', iris: '#4a3222', shirt: '#2b6cb0', pants: '#2b4588',
    shoes: '#e8eaee', sleeves: 'long', shirtDesign: 'plain', accent: '#ffffff',
    expr: 'smile', hair: 'short', hairColor: '#2a1d14',
    ...spec,
  };
  const stylePreset = CHARACTER_STYLES[o.style || opts.characterStyle || 'stylized-realistic'] || CHARACTER_STYLES['stylized-realistic'];
  const c = {
    name, spec: o, extras: [...(o.extras || [])],
    irisColor: o.iris || '#4a3222',
    browColor: o.browColor || o.hairColor || '#281d15',
    identityHash: hash(name + ':' + (o.preset || 'custom')),
    baseHeightUnits: BASE_RIG_HEIGHT,
  };
  const scaleInfo = resolveCharacterScale(o, name, opts.scaleMode || 'legacy');
  c.worldScale = scaleInfo.scale;
  c.heightMeters = scaleInfo.heightMeters;
  c.heightUnits = scaleInfo.heightUnits;

  const root = c.root = new THREE.Group(); root.name = name;
  const body = c.body = new THREE.Group(); root.add(body);
  const hips = c.hips = new THREE.Group(); hips.position.y = 2.04; body.add(hips);
  const upper = c.upper = new THREE.Group(); hips.add(upper);

  // Realistic soft-satin skin PBR + warm SSS wrap (zero shiny plastic!)
  const skinDetail = getPBRSet('skin_detail', 2);
  const shirtM = makeFabricMat(o.shirt, 3);
  const skinM = new THREE.MeshStandardMaterial({
    color: o.skin,
    normalMap: skinDetail.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughnessMap: skinDetail.roughnessMap,
    roughness: stylePreset.skinRoughness,
    metalness: 0.0,
  });
  applySubsurfaceApprox(skinM, { color: '#ff8a62', power: stylePreset.sssPower });
  const pantsM = makeFabricMat(o.pants, 3);
  const shoeM = makeLeatherMat(o.shoes, 2);
  c.skinMat = skinM;

  // Pelvis / smooth waist bridge
  const pelvis = mesh(GEO.pelvis, pantsM); pelvis.position.y = 0.02; hips.add(pelvis);

  // Sculpted torso + trapezius collar bridge + stitched neckline
  const torso = mesh(GEO.torso, shirtM);
  torso.scale.set(stylePreset.shoulderWidth, 1.0, 1.0);
  upper.add(torso);
  const trap = mesh(GEO.trapezius, shirtM);
  trap.position.y = 1.90;
  upper.add(trap);
  const colTrim = mesh(GEO.collar, M(new THREE.Color(o.shirt).lerp(new THREE.Color('#000000'), 0.16).getStyle(), { roughness: 0.9 }));
  colTrim.rotation.x = Math.PI / 2 + 0.08;
  colTrim.position.set(0, 2.02, 0.0);
  upper.add(colTrim);
  if (o.shirtDesign && o.shirtDesign !== 'plain') {
    const d = new THREE.Mesh(GEO.shirtDecal, shirtMaterial(o.shirtDesign, o.shirt, o.accent));
    d.position.set(0, 1.04, 0.015);
    upper.add(d);
  }
  if (o.belt) {
    const b = mesh(new THREE.TorusGeometry(0.68, 0.08, 8, 28), makeLeatherMat(o.belt, 2));
    b.rotation.x = Math.PI / 2; b.scale.set(1.08, 0.70, 1.0); b.position.y = 0.16; upper.add(b);
    const bk = mesh(new RoundedBoxGeometry(0.26, 0.18, 0.08, 2, 0.03), PM('#d8b038', { metalness: .88, roughness: .22 }));
    bk.position.set(0, 0.16, 0.49); upper.add(bk);
  }
  if (o.apron) {
    const ap = mesh(new THREE.CylinderGeometry(0.76, 0.84, 1.38, 20, 1, true, -0.7, 1.4), M(o.apron, { roughness: .88, side: THREE.DoubleSide }));
    ap.scale.set(1.07, 1.0, 0.72); ap.position.set(0, 0.22, 0.05); upper.add(ap);
  }
  if (o.scarf) {
    const sc = mesh(new THREE.TorusGeometry(0.35, 0.125, 12, 24), M(o.scarf, { roughness: .92 }));
    sc.rotation.x = Math.PI / 2; sc.position.set(0, 2.0, 0); upper.add(sc);
    const tail = mesh(new THREE.CapsuleGeometry(0.105, 0.72, 8, 12), M(o.scarf, { roughness: .92 }));
    tail.position.set(0.24, 1.54, 0.46); tail.rotation.z = -0.22; upper.add(tail);
  }
  if (o.armor) {
    const am = PM(o.armor, { metalness: .82, roughness: .24, clearcoat: .35 });
    for (const s of [-1, 1]) {
      const pad = mesh(new THREE.SphereGeometry(0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), am);
      pad.position.set(s * 0.86, 1.80, 0); upper.add(pad);
    }
    const pl = mesh(new THREE.CylinderGeometry(0.76, 0.66, 1.0, 20, 1, true, -0.82, 1.64), am);
    pl.scale.set(1.07, 1.0, 0.74); pl.position.set(0, 1.24, 0.04); upper.add(pl);
  }
  if (o.bowtie) for (const s of [-1, 1]) {
    const b = mesh(new THREE.SphereGeometry(0.13, 12, 10), M(o.bowtie));
    b.scale.set(1.2, 0.7, 0.5); b.position.set(s * 0.13, 1.94, 0.44); upper.add(b);
  }
  if (o.backpack) {
    const bp = mesh(new RoundedBoxGeometry(1.12, 1.28, 0.48, 4, 0.22), makeFabricMat(o.backpack, 2));
    bp.position.set(0, 1.16, -0.58); upper.add(bp);
    // Shoulder straps
    for (const s of [-1, 1]) {
      const strap = mesh(new THREE.TorusGeometry(0.46, 0.048, 8, 20, Math.PI), makeFabricMat(o.backpack, 2));
      strap.rotation.set(0.2, Math.PI / 2, 0);
      strap.position.set(s * 0.36, 1.56, -0.18);
      upper.add(strap);
    }
  }
  if (o.wings) {
    const wm = PM(o.wings, { roughness: .35, clearcoat: .3, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const wg = mesh(new RoundedBoxGeometry(1.6, 0.92, 0.08, 3, 0.06), wm);
      wg.position.set(s * 1.15, 1.48, -0.58); wg.rotation.set(0, -s * 0.35, s * 0.24); upper.add(wg);
    }
  }
  if (o.cape) {
    const cp = mesh(new THREE.CylinderGeometry(0.74, 1.26, 3.0, 18, 1, true, Math.PI * 0.7, Math.PI * 0.6), M(o.cape, { roughness: .85, side: THREE.DoubleSide }));
    cp.position.set(0, 0.52, -0.18); cp.rotation.x = 0.08; upper.add(cp); c.cape = cp;
  }

  // Smooth neck + sculpted cranium/jaw + sculpted ears + natural nose bridge
  const neck = c.neck = new THREE.Group(); neck.position.y = 1.98; upper.add(neck);
  neck.add(mesh(GEO.neck, skinM));

  const headY = 1.00;
  const headGrp = new THREE.Group();
  headGrp.position.y = headY;
  headGrp.scale.set(...stylePreset.headScale.map((v, i) => v / HEAD_SCALE[i]));
  neck.add(headGrp);

  const head = mesh(GEO.head, skinM);
  headGrp.add(head);
  c.head = head;

  // Sculpted ears (outer helix + inner recess)
  for (const s of [-1, 1]) {
    const earG = new THREE.Group();
    earG.position.set(s * 0.56, 0.04, -0.05);
    earG.rotation.y = s * -0.22;
    earG.add(mesh(GEO.earOuter, skinM));
    const inner = mesh(GEO.earInner, M(new THREE.Color(o.skin).lerp(new THREE.Color('#7a3e2c'), 0.28).getStyle(), { roughness: 0.9 }));
    inner.position.set(s * 0.025, 0.0, 0.02);
    earG.add(inner);
    headGrp.add(earG);
  }

  // Sculpted natural nose (sloped bridge -> soft rounded tip -> nostril alae)
  const noseG = new THREE.Group();
  noseG.position.set(0, 0.02, 0.60);
  const bridge = mesh(GEO.noseBridge, skinM);
  bridge.position.set(0, 0.01, -0.012);
  bridge.rotation.x = -0.26;
  noseG.add(bridge);
  const tip = mesh(GEO.noseTip, skinM);
  tip.position.set(0, -0.105, 0.055);
  noseG.add(tip);
  for (const s of [-1, 1]) {
    const wing = mesh(GEO.noseWing, skinM);
    wing.position.set(s * 0.052, -0.12, 0.012);
    noseG.add(wing);
  }
  headGrp.add(noseG);

  c.face = new THREE.Mesh(GEO.face, faceMaterial(faceParts(o.expr, c.extras, { irisColor: c.irisColor, browColor: c.browColor })));
  headGrp.add(c.face);

  if (o.beard) {
    const b = mesh(new THREE.SphereGeometry(0.55, 22, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52), M(o.beard, { roughness: .92 }));
    b.scale.set(0.98, 0.94, 1.04); b.position.set(0, -0.19, 0.06); headGrp.add(b);
  }
  if (o.mask) {
    const mkCol = typeof o.mask === 'string' ? o.mask : '#cfe9f2';
    const mk = mesh(new THREE.SphereGeometry(0.64, 24, 14, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.52, Math.PI * 0.32), M(mkCol, { roughness: .85, side: THREE.DoubleSide }));
    mk.scale.set(0.96, 1.08, 1.08); mk.position.set(0, -0.02, 0.02); headGrp.add(mk);
  }
  if (o.antenna) {
    const a = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 8), M('#555', { metalness: .7 })); a.position.y = 0.92; headGrp.add(a);
    const b = mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff4040', emissive: '#ff2020', emissiveIntensity: 1.8 })); b.position.y = 1.22; headGrp.add(b);
  }
  if (o.halo) {
    const hl = mesh(new THREE.TorusGeometry(0.52, 0.06, 10, 28), new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: '#ffd21f', emissiveIntensity: 1.6, metalness: .6, roughness: .2 }));
    hl.rotation.x = Math.PI / 2; hl.position.y = 1.02; headGrp.add(hl);
  }
  if (o.headphones) {
    const hm = PM(o.headphones, { roughness: .28, clearcoat: .6 });
    const band = mesh(new THREE.TorusGeometry(0.65, 0.06, 10, 28, Math.PI), hm); band.position.y = 0.14; headGrp.add(band);
    for (const s of [-1, 1]) {
      const cup = mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.17, 18), hm);
      cup.rotation.z = Math.PI / 2; cup.position.set(s * 0.61, 0.02, -0.02); headGrp.add(cup);
    }
  }
  addHeadwear(headGrp, o, 0);

  // Articulated arms with elbow pivot + sculpted palms + natural curved fingers
  const mkArm = (sx) => {
    const sh = new THREE.Group();
    sh.position.set(sx * 0.74 * stylePreset.shoulderWidth, 1.66, 0);
    sh.rotation.order = 'YXZ';
    upper.add(sh);

    const shBall = mesh(GEO.shoulderCap, o.sleeves === 'none' ? skinM : shirtM);
    shBall.scale.set(1.04, 0.94, 0.96);
    sh.add(shBall);

    const uaMat = o.sleeves === 'none' ? skinM : shirtM;
    const ua = mesh(GEO.upperArm, uaMat);
    sh.add(ua);
    if (o.sleeves === 'short') {
      sh.add(mesh(GEO.sleeveShort, shirtM));
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.96, 0);
    sh.add(elbow);

    const faMat = o.sleeves === 'long' ? shirtM : skinM;
    elbow.add(mesh(GEO.elbowCap, o.sleeves === 'long' ? shirtM : skinM));
    elbow.add(mesh(GEO.forearm, faMat));
    if (o.sleeves === 'long') {
      const cf = mesh(GEO.cuff, M(new THREE.Color(o.accent || o.shirt).lerp(new THREE.Color(o.shirt), 0.35).getStyle(), { roughness: .76 }));
      cf.rotation.x = Math.PI / 2; cf.position.y = -0.84; elbow.add(cf);
    }

    const wrist = mesh(GEO.wristBall, skinM); wrist.position.set(0, -0.92, 0.01); elbow.add(wrist);
    const palm = mesh(GEO.palm, skinM); palm.position.set(0, -1.04, 0.02); elbow.add(palm);

    // 4 sculpted slightly-curled fingers + opposable thumb
    const fingerSpecs = [[-0.088, 0.88], [-0.03, 1.0], [0.028, 0.96], [0.084, 0.78]];
    for (const [fx, fScale] of fingerSpecs) {
      const fg = mesh(GEO.fingerProx, skinM);
      fg.position.set(fx, -1.16 - (fScale - 0.88) * 0.08, 0.032);
      fg.rotation.x = -0.18;
      fg.scale.set(0.95, fScale, 0.92);
      elbow.add(fg);
    }
    const th = mesh(GEO.thumb, skinM);
    th.position.set(-sx * 0.135, -1.02, 0.08);
    th.rotation.set(-0.22, 0, sx * 0.52);
    elbow.add(th);

    const hand = new THREE.Group();
    hand.position.set(0, -1.08, 0.05);
    elbow.add(hand);
    sh.userData.elbow = elbow;
    sh.userData.hand = hand;
    return sh;
  };
  c.armL = mkArm(1); c.armR = mkArm(-1);
  c.elbowL = c.armL.userData.elbow; c.elbowR = c.armR.userData.elbow;

  // Articulated legs (thigh -> knee -> shin -> realistic sneaker sole strictly flush at y = -1.04 -> world 0)
  const mkLeg = (sx) => {
    const p = new THREE.Group(); p.position.set(sx * 0.36, 0.0, 0); hips.add(p);
    const shinMat = o.bottom === 'shorts' ? skinM : pantsM;
    p.add(mesh(GEO.thigh, pantsM));
    const kn = new THREE.Group(); kn.position.set(0, -1.0, 0); p.add(kn);
    kn.add(mesh(GEO.kneeCap, shinMat));
    kn.add(mesh(GEO.shin, shinMat));
    const shoe = mesh(GEO.shoeUpper, shoeM); shoe.position.set(0, -0.89, 0.14); kn.add(shoe);
    const toe = mesh(GEO.shoeToe, M(o.accent || '#f0f2f4', { roughness: 0.72 })); toe.position.set(0, -0.92, 0.34); kn.add(toe);
    const sole = mesh(GEO.sole, M('#1e2126', { roughness: .94 })); sole.position.set(0, -0.99, 0.15); kn.add(sole);
    p.userData.knee = kn;
    return p;
  };
  c.legL = mkLeg(1); c.legR = mkLeg(-1);
  c.kneeL = c.legL.userData.knee; c.kneeR = c.legR.userData.knee;

  if (o.bottom === 'skirt') {
    const sk = mesh(new THREE.CylinderGeometry(0.68, 1.16, 1.16, 28), pantsM);
    sk.scale.set(1.06, 1.0, 0.85); sk.position.y = -0.46; hips.add(sk);
  }
  root.traverse(m => { if (m.isMesh && m !== c.face) { m.castShadow = true; m.receiveShadow = true; } });
  c.held = {};
  return c;
}

function addHeadwear(headGrp, o, headY) {
  const top = headY + 0.58; const hc = o.hatColor || '#333';
  const H = (geo, mat, y, x = 0, z = 0) => { const m = mesh(geo, mat); m.position.set(x, y, z); headGrp.add(m); return m; };
  switch (o.hat) {
    case 'cap': case 'cap_back': {
      H(new THREE.SphereGeometry(0.66, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), makeFabricMat(hc, 2), headY + 0.25).scale.set(0.97, 0.88, 1.07);
      const vis = H(new THREE.SphereGeometry(0.54, 22, 12), makeFabricMat(o.brimColor || hc, 2), headY + 0.31, 0, o.hat === 'cap' ? 0.56 : -0.56);
      vis.scale.set(0.92, 0.13, 0.68);
      vis.rotation.x = o.hat === 'cap' ? 0.1 : -0.1;
      break;
    }
    case 'cap_flat': {
      H(new THREE.CylinderGeometry(0.62, 0.64, 0.32, 26), M(hc, { roughness: .8 }), top - 0.10).scale.z = 1.08;
      const vis = H(new THREE.SphereGeometry(0.50, 18, 10), M('#1d1d22', { roughness: .5 }), headY + 0.38, 0, 0.64);
      vis.scale.set(0.95, 0.12, 0.62);
      break;
    }
    case 'beanie': {
      H(new THREE.SphereGeometry(0.66, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), makeFabricMat(hc, 2), headY + 0.24).scale.set(0.96, 1.02, 1.06);
      H(new THREE.TorusGeometry(0.60, 0.095, 10, 28), makeFabricMat(hc, 2), headY + 0.25).rotation.x = Math.PI / 2;
      H(new THREE.SphereGeometry(0.14, 12, 10), M('#f4f4f4', { roughness: 1 }), top + 0.34);
      break;
    }
    case 'beret': {
      const br = H(new THREE.SphereGeometry(0.72, 24, 14), makeFabricMat(hc, 2), top - 0.02, 0.08, -0.04);
      br.scale.set(1.06, 0.36, 1.06); br.rotation.z = -0.18;
      break;
    }
    case 'top': {
      H(new THREE.CylinderGeometry(0.52, 0.50, 1.12, 28), PM(hc, { roughness: .32, clearcoat: .4 }), top + 0.5);
      H(new THREE.CylinderGeometry(0.90, 0.90, 0.07, 28), PM(hc, { roughness: .32, clearcoat: .4 }), top - 0.04);
      H(new THREE.CylinderGeometry(0.525, 0.525, 0.22, 28), PM(o.bandColor || '#d4a017', { metalness: .7, roughness: .25 }), top + 0.10);
      break;
    }
    case 'hard': {
      H(new THREE.SphereGeometry(0.70, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), PM(hc, { roughness: .24, clearcoat: .7 }), headY + 0.24).scale.set(0.98, 0.88, 1.08);
      H(new THREE.CylinderGeometry(0.86, 0.86, 0.06, 28), PM(hc, { roughness: .24, clearcoat: .7 }), headY + 0.26).scale.z = 1.08;
      break;
    }
    case 'crown': {
      H(new THREE.CylinderGeometry(0.56, 0.52, 0.44, 10, 1, true), PM(hc, { metalness: .88, roughness: .2, side: THREE.DoubleSide }), top + 0.1);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; H(new THREE.ConeGeometry(0.12, 0.3, 6), PM(hc, { metalness: .88, roughness: .2 }), top + 0.44, Math.sin(a) * 0.52, Math.cos(a) * 0.52); }
      H(new THREE.SphereGeometry(0.085, 10, 8), PM('#e8352e', { roughness: .12, clearcoat: 1 }), top + 0.1, 0, 0.56);
      break;
    }
    case 'chef': {
      H(new THREE.CylinderGeometry(0.60, 0.56, 0.60, 24), M('#ffffff', { roughness: .9 }), top + 0.14);
      H(new THREE.SphereGeometry(0.76, 22, 14), M('#ffffff', { roughness: .9 }), top + 0.62).scale.y = 0.62;
      break;
    }
    case 'police': {
      H(new THREE.CylinderGeometry(0.68, 0.60, 0.38, 26), M(hc), top + 0.04);
      const vis = H(new THREE.SphereGeometry(0.50, 18, 10), PM('#111', { clearcoat: .7, roughness: .2 }), headY + 0.39, 0, 0.62); vis.scale.set(0.95, 0.12, 0.55);
      H(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 12), PM('#f2c230', { metalness: .85, roughness: .2 }), top + 0.10, 0, 0.62).rotation.x = Math.PI / 2;
      break;
    }
    case 'cowboy': {
      H(new THREE.CylinderGeometry(0.46, 0.56, 0.56, 24), M(hc, { roughness: .75 }), top + 0.12);
      const b = H(new THREE.TorusGeometry(0.90, 0.135, 10, 28), M(hc, { roughness: .75 }), top - 0.12); b.rotation.x = Math.PI / 2; b.scale.set(1, 1.2, 0.45);
      break;
    }
    case 'astronaut': {
      H(new THREE.SphereGeometry(0.84, 28, 22), PM(hc, { roughness: .2, clearcoat: .85 }), headY + 0.06).scale.set(1, 1.0, 1.02);
      H(new THREE.SphereGeometry(0.87, 24, 18, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.24, Math.PI * 0.42), PM('#13243b', { metalness: .94, roughness: .06, clearcoat: 1 }), headY + 0.06, 0, 0.03);
      break;
    }
    case 'knight': {
      const steel = PM(hc, { metalness: .85, roughness: .22, clearcoat: .4 });
      H(new THREE.SphereGeometry(0.75, 22, 16), steel, headY + 0.08).scale.set(0.98, 1.05, 1.05);
      H(new THREE.BoxGeometry(0.80, 0.16, 0.12), M('#111'), headY + 0.06, 0, 0.72);
      H(new THREE.CapsuleGeometry(0.14, 0.62, 8, 10), M('#e8352e', { roughness: .9 }), top + 0.34, 0, -0.05).rotation.x = Math.PI / 2 - 0.15;
      break;
    }
    case 'wizard': {
      H(new THREE.CylinderGeometry(1.04, 1.10, 0.07, 28), M(hc, { roughness: .85 }), top - 0.12);
      const cone = H(new THREE.ConeGeometry(0.60, 1.48, 24), M(hc, { roughness: .85 }), top + 0.56); cone.rotation.z = -0.1;
      H(new THREE.CylinderGeometry(0.58, 0.60, 0.16, 24), PM('#f2c230', { metalness: .7, roughness: .25 }), top - 0.04);
      break;
    }
    case 'pirate': {
      H(new THREE.CylinderGeometry(0.88, 0.66, 0.50, 3), M(hc, { roughness: .75 }), top + 0.04).rotation.y = Math.PI;
      H(new THREE.SphereGeometry(0.105, 10, 8), M('#f4f4f4'), top + 0.06, 0, 0.55);
      break;
    }
    case 'fire': {
      const fm = PM(hc, { roughness: .22, clearcoat: .75 });
      H(new THREE.SphereGeometry(0.71, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), fm, headY + 0.22).scale.set(0.98, 0.88, 1.08);
      H(new THREE.CylinderGeometry(0.96, 0.90, 0.08, 28), fm, headY + 0.24, 0, -0.06).scale.z = 1.16;
      break;
    }
    case 'ninja': {
      H(new THREE.SphereGeometry(0.65, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), M(hc, { roughness: .88 }), headY + 0.22).scale.set(0.96, 0.92, 1.06);
      H(new THREE.TorusGeometry(0.62, 0.082, 10, 28), M('#c0392b', { roughness: .85 }), headY + 0.36).rotation.x = Math.PI / 2;
      H(new RoundedBoxGeometry(0.48, 0.16, 0.07, 2, 0.03), PM('#d1d5db', { metalness: .9, roughness: .2 }), headY + 0.36, 0, 0.66);
      break;
    }
  }
  if (o.hat && o.hat !== 'halo') return;

  // Natural layered hair with lower hairline, temple sideburns, forehead bangs & strand PBR sheen
  const hairCol = o.hairColor || '#261810';
  const hairPBR = getPBRSet('hair_strand', 2);
  const hm = new THREE.MeshPhysicalMaterial({
    color: hairCol,
    normalMap: hairPBR.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: hairPBR.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(hairCol).lerp(new THREE.Color('#fff2dc'), 0.42),
    side: THREE.DoubleSide,
  });
  const baseCap = (r = 0.655, hFrac = 0.56, yOff = 0.17, rx = -0.34) => {
    void r; void hFrac; void yOff; void rx;
    // Upper crown shell guaranteed outside entire skull dome (+0.055 clearance, front rim stays cleanly above brows!)
    const crownPts = [
      [0.648, 0.39],
      [0.642, 0.50],
      [0.575, 0.63],
      [0.435, 0.74],
      [0.220, 0.81],
      [0.0,   0.835],
    ];
    const crownGeo = makeLathe(crownPts, 40, Math.PI, Math.PI * 2);
    crownGeo.scale(0.99, 1.03, 1.08);
    const crown = H(crownGeo, hm, headY, 0, -0.015);
    // Lower back/sides shell covering rear hemisphere down to nape (strictly behind temples/ears!)
    const backPts = [
      [0.525, -0.22],
      [0.605, -0.02],
      [0.650,  0.18],
      [0.655,  0.34],
      [0.646,  0.44],
    ];
    const backGeo = makeLathe(backPts, 28, Math.PI * 0.48, Math.PI * 1.04);
    backGeo.scale(0.99, 1.02, 1.08);
    H(backGeo, hm, headY, 0, -0.015);
    return crown;
  };
  const addSideburns = (len = 0.32) => {
    for (const s of [-1, 1]) {
      const sb = H(new THREE.CapsuleGeometry(0.085, len, 8, 12), hm, headY + 0.24, s * 0.57, 0.08);
      sb.scale.set(0.58, 1.0, 1.25);
      sb.rotation.x = -0.10;
      sb.rotation.z = s * 0.05;
    }
  };
  const addLayeredFringe = (skew = 0.14) => {
    // Soft sculpted bangs framing forehead cleanly above eyebrows (y = 0.42..0.58)
    const tufts = [
      [-0.36, 0.49, 0.47, 0.115, 0.26, -0.45 + skew],
      [-0.14, 0.54, 0.54, 0.125, 0.30, -0.22 + skew],
      [ 0.10, 0.55, 0.55, 0.130, 0.32,  0.16 + skew],
      [ 0.34, 0.50, 0.47, 0.115, 0.26,  0.44 + skew],
    ];
    for (const [tx, ty, tz, rad, len, rz] of tufts) {
      const st = H(new THREE.CapsuleGeometry(rad, len, 8, 12), hm, headY + ty, tx, tz);
      st.scale.set(0.95, 0.78, 0.72);
      st.rotation.set(0.52, 0.08 * Math.sign(tx), rz);
    }
  };
  switch (o.hair) {
    case 'short':
      baseCap(0.655, 0.56, 0.17, -0.34);
      addSideburns(0.28);
      addLayeredFringe(0.12);
      break;
    case 'sidepart':
      baseCap(0.655, 0.57, 0.17, -0.34);
      addSideburns(0.32);
      addLayeredFringe(0.32);
      // Voluminous top sweep
      H(new THREE.CapsuleGeometry(0.17, 0.52, 10, 14), hm, headY + 0.63, 0.14, 0.28).rotation.set(0.22, 0.18, Math.PI / 2 - 0.18);
      break;
    case 'spiky':
      baseCap(0.655, 0.56, 0.17, -0.34);
      addSideburns(0.28);
      addLayeredFringe(0.08);
      for (let i = 0; i < 9; i++) {
        const sp = H(new THREE.ConeGeometry(0.16, 0.48, 10), hm, headY + 0.74, (i % 3 - 1) * 0.26, ((i / 3 | 0) - 1) * 0.22);
        sp.rotation.x = 0.22 - (i / 3 | 0) * 0.22;
        sp.rotation.z = -(i % 3 - 1) * 0.18;
      }
      break;
    case 'curly':
      baseCap(0.655, 0.56, 0.16, -0.32);
      addSideburns(0.30);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        H(new THREE.SphereGeometry(0.19 + (i % 3) * 0.032, 14, 10), hm, headY + 0.52 + (i % 2) * 0.12, Math.cos(a) * 0.43, Math.sin(a) * 0.44 - 0.02);
      }
      for (const s of [-0.30, -0.1, 0.1, 0.30]) H(new THREE.SphereGeometry(0.155, 12, 10), hm, headY + 0.54, s, 0.47);
      break;
    case 'bob':
      baseCap(0.68, 0.59, 0.16, -0.32);
      addLayeredFringe(0.22);
      for (const s of [-1, 1]) H(new THREE.CapsuleGeometry(0.19, 0.80, 10, 14), hm, headY - 0.04, s * 0.54, -0.12);
      break;
    case 'pony':
      baseCap(0.665, 0.57, 0.17, -0.34);
      addLayeredFringe(0.16);
      H(new THREE.SphereGeometry(0.20, 14, 10), hm, headY + 0.54, 0, -0.50);
      H(new THREE.CapsuleGeometry(0.17, 1.05, 10, 14), hm, headY - 0.14, 0, -0.82).rotation.x = 0.28;
      break;
    case 'long':
      baseCap(0.68, 0.58, 0.16, -0.32);
      addLayeredFringe(0.16);
      H(new THREE.CapsuleGeometry(0.45, 1.4, 10, 16), hm, headY - 0.54, 0, -0.46).scale.set(1.2, 1.0, 0.55);
      for (const s of [-1, 1]) H(new THREE.CapsuleGeometry(0.18, 1.15, 8, 12), hm, headY - 0.28, s * 0.54, -0.16);
      break;
    case 'bun':
      baseCap(0.665, 0.57, 0.17, -0.34);
      addSideburns(0.26);
      H(new THREE.SphereGeometry(0.30, 16, 12), hm, headY + 0.68, 0, -0.28);
      break;
    case 'afro':
      H(new THREE.SphereGeometry(0.84, 22, 16), hm, headY + 0.24, 0, -0.06).scale.set(1.02, 0.96, 1.04);
      break;
    case 'dreads':
      baseCap(0.655, 0.56, 0.17, -0.34);
      for (let i = 0; i < 8; i++) {
        const ang = -Math.PI * 0.78 + i * (Math.PI * 1.56 / 7);
        const dr = H(new THREE.CapsuleGeometry(0.082, 0.96, 8, 10), hm, headY - 0.1, Math.sin(ang) * 0.58, Math.cos(ang) * 0.58 - 0.1);
        dr.rotation.z = -Math.sin(ang) * 0.14;
      }
      break;
    case 'bald': default: break;
  }
}

export function applyFace(c, expr, { blink = false, mouthOpen = false, gazeX = 0, gazeY = 0 } = {}) {
  const parts = faceParts(expr, c.extras, {
    blink, mouthOpen,
    irisColor: c.irisColor,
    browColor: c.browColor,
    gazeX, gazeY,
  });
  const mat = faceMaterial(parts);
  if (c.face && c.face.material !== mat) c.face.material = mat;
}
export function setTint(c, color, amt) {
  if (!c.skinMat) return;
  c.skinMat.color.set(c.spec.skin);
  if (color && amt > 0) c.skinMat.color.lerp(new THREE.Color(color), amt);
}
export const _faceSize = { FW, FH };
void hash;

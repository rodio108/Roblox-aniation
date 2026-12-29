// Shared helpers: math, easing, seeded random, procedural PBR canvas textures, materials.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => (b === a ? (x >= b ? 1 : 0) : clamp((x - a) / (b - a)));
export const smooth = t => t * t * (3 - 2 * t);
export const E = {
  linear: t => t,
  in: t => t * t * t,
  out: t => 1 - Math.pow(1 - t, 3),
  inout: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  elastic: t => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3) + 1),
  expoIn: t => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
};
export function rng(seed) {
  let s = seed | 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const hash = (str) => { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const toV = (a) => (a instanceof THREE.Vector3 ? a.clone() : Array.isArray(a) ? V(a[0] || 0, a[1] || 0, a[2] || 0) : V());
export const deg = d => d * Math.PI / 180;
export const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
// smooth pseudo-noise for handheld / tremble (deterministic in t)
export const noise1 = (t, s = 0) => Math.sin(t * 1.31 + s) * .5 + Math.sin(t * 2.71 + s * 1.7) * .3 + Math.sin(t * 5.13 + s * 2.3) * .2;

// ---------- canvas textures
export function canvasTex(w, h, draw, { repeat = 0, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
export function noiseFill(base, amt, seed, blotch = 0) {
  return (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < blotch; i++) {
      g.fillStyle = `rgba(${r() < .5 ? 0 : 255},${r() < .5 ? 0 : 255},${r() < .5 ? 0 : 255},${0.025 + r() * 0.035})`;
      const s = 18 + r() * 84;
      g.fillRect(r() * w, r() * h, s, s);
    }
    const id = g.getImageData(0, 0, w, h);
    for (let i = 0; i < id.data.length; i += 4) { const n = (r() - .5) * amt; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
    g.putImageData(id, 0, 0);
  };
}

// ---------- procedural PBR texture sets (color + bump + roughness)
const texCache = {};
const texSetCache = {};

function makeAsphaltColor(rep) {
  return canvasTex(512, 512, (g, w, h) => {
    noiseFill('#6f747e', 34, 3, 55)(g, w, h);
    const r = rng(301);
    for (let i = 0; i < 600; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.09)'; g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3); }
  }, { repeat: rep });
}
function makeAsphaltBump(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#808080', 95, 303, 30)(g, w, h);
    const r = rng(304);
    for (let i = 0; i < 400; i++) { g.fillStyle = r() < .5 ? '#a8a8a8' : '#555555'; g.fillRect(r() * w, r() * h, 2, 2); }
  }, { repeat: rep, srgb: false });
}
function makeGrassColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#4b9832', 44, 5, 36)(g, w, h);
    const r = rng(502);
    for (let i = 0; i < 450; i++) {
      const x = r() * w, y = r() * h;
      g.strokeStyle = r() < .5 ? 'rgba(110,190,65,.35)' : 'rgba(38,95,22,.3)';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 6, y - 4 - r() * 6); g.stroke();
    }
  }, { repeat: rep });
}
function makeGrassBump(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#787878', 80, 503, 20)(g, w, h);
    const r = rng(504);
    for (let i = 0; i < 320; i++) { const x = r() * w, y = r() * h; g.strokeStyle = '#d0d0d0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 5, y - 5); g.stroke(); }
  }, { repeat: rep, srgb: false });
}
function makeStoneColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#b2b8c0', 30, 9, 24)(g, w, h);
    const r = rng(901);
    for (let y = 0; y < h; y += 32) {
      for (let x = ((y / 32) % 2) * 24 - 24; x < w; x += 48) {
        const l = 64 + (r() - .5) * 14;
        g.fillStyle = `hsla(215, 6%, ${l}%, 0.45)`;
        g.fillRect(x + 2, y + 2, 44, 28);
        g.strokeStyle = 'rgba(42,46,54,.45)'; g.lineWidth = 2.5;
        g.strokeRect(x + 1, y + 1, 46, 30);
      }
    }
  }, { repeat: rep });
}
function makeStoneBump(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#c0c0c0', 36, 902, 16)(g, w, h);
    g.strokeStyle = '#242424'; g.lineWidth = 4;
    for (let y = 0; y < h; y += 32) for (let x = ((y / 32) % 2) * 24 - 24; x < w; x += 48) g.strokeRect(x, y, 48, 32);
  }, { repeat: rep, srgb: false });
}
function makeBrickColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c8bfb2'; g.fillRect(0, 0, w, h);
    const r = rng(12);
    for (let y = 0; y < h; y += 24) for (let x = ((y / 24) % 2) * 26 - 26; x < w; x += 52) {
      g.fillStyle = `hsl(${8 + r() * 10},${48 + r() * 18}%,${38 + r() * 14}%)`;
      g.fillRect(x + 2, y + 2, 48, 20);
      g.fillStyle = `rgba(255,255,255,${r() * .07})`;
      g.fillRect(x + 2, y + 2, 48, 5);
    }
  }, { repeat: rep });
}
function makeBrickBump(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#262626'; g.fillRect(0, 0, w, h);
    const r = rng(121);
    for (let y = 0; y < h; y += 24) for (let x = ((y / 24) % 2) * 26 - 26; x < w; x += 52) {
      const v = Math.round(180 + r() * 55);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + 2, y + 2, 48, 20);
    }
  }, { repeat: rep, srgb: false });
}
function makeWoodColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a0623a'; g.fillRect(0, 0, w, h);
    const r = rng(21);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = i % 3 ? `rgba(58,28,10,${.08 + r() * .18})` : `rgba(255,205,150,${.06 + r() * .08})`;
      g.lineWidth = 1 + r() * 2.5;
      g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + r() * 10 - 5, w * .65, y + r() * 10 - 5, w, y); g.stroke();
    }
  }, { repeat: rep });
}
function makeWoodBump(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#888888'; g.fillRect(0, 0, w, h);
    const r = rng(21);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = i % 2 ? 'rgba(40,40,40,.35)' : 'rgba(210,210,210,.22)';
      g.lineWidth = 1 + r() * 2.2;
      g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + r() * 10 - 5, w * .65, y + r() * 10 - 5, w, y); g.stroke();
    }
  }, { repeat: rep, srgb: false });
}
function makePlanksColor(rep) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(31);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(${26 + r() * 6},${44 + r() * 12}%,${40 + r() * 10}%)`;
      g.fillRect(0, i * 64, w, 64);
      for (let j = 0; j < 18; j++) {
        g.strokeStyle = `rgba(50,24,8,${.08 + r() * .12})`; g.lineWidth = 1.5;
        const y = i * 64 + r() * 64; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (r() - .5) * 6); g.stroke();
      }
      g.fillStyle = 'rgba(25,14,6,.48)'; g.fillRect(0, i * 64, w, 3);
      g.fillStyle = 'rgba(255,225,190,.09)'; g.fillRect(0, i * 64 + 3, w, 2);
      for (let k = 0; k < 2; k++) { const sx = r() * w; g.fillStyle = 'rgba(25,14,6,.45)'; g.fillRect(sx, i * 64, 3, 64); }
    }
  }, { repeat: rep });
}
function makePlanksBump(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h);
    const r = rng(31);
    for (let i = 0; i < 8; i++) {
      const v = Math.round(170 + r() * 55);
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, i * 32 + 2, w, 29);
      g.fillStyle = '#202020'; g.fillRect(0, i * 32, w, 2);
      for (let k = 0; k < 2; k++) g.fillRect(r() * w, i * 32, 2, 32);
    }
  }, { repeat: rep, srgb: false });
}
function makeTilesColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(41);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const l = 90 + (r() - .5) * 5;
      g.fillStyle = `hsl(210, 10%, ${l}%)`; g.fillRect(x * 64, y * 64, 64, 64);
    }
    g.strokeStyle = '#b4bac2'; g.lineWidth = 4;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  }, { repeat: rep });
}
function makeTilesBump(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#303030'; g.lineWidth = 5;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  }, { repeat: rep, srgb: false });
}
function makeMarbleColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f2f1ed'; g.fillRect(0, 0, w, h);
    const r = rng(77);
    for (let i = 0; i < 18; i++) {
      g.strokeStyle = `rgba(120,126,138,${0.08 + r() * 0.14})`;
      g.lineWidth = 1 + r() * 5;
      g.beginPath(); let x = r() * w, y = 0; g.moveTo(x, y);
      for (let s = 1; s <= 6; s++) { x += (r() - .5) * 70; y = s * h / 6; g.lineTo(x, y); }
      g.stroke();
    }
  }, { repeat: rep });
}
function makeSandColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#e6cb8e', 30, 61, 24)(g, w, h);
    const r = rng(62);
    for (let i = 0; i < 18; i++) {
      g.strokeStyle = 'rgba(180,145,80,.22)'; g.lineWidth = 3;
      const y = i * 16 + r() * 4; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .33, y + 6, w * .66, y - 6, w, y); g.stroke();
    }
  }, { repeat: rep });
}
function makeMetalColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#b8c0c8', 16, 81, 10)(g, w, h);
    const r = rng(82);
    for (let i = 0; i < 120; i++) {
      g.strokeStyle = `rgba(255,255,255,${.04 + r() * .08})`; g.lineWidth = 1;
      const y = r() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
  }, { repeat: rep });
}
function makeFabricColor(rep) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#d9dce2'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
      g.fillStyle = ((x + y) / 4) % 2 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.06)';
      g.fillRect(x, y, 4, 4);
    }
  }, { repeat: rep });
}
function makeRoofColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8b3d2b'; g.fillRect(0, 0, w, h);
    const r = rng(91);
    for (let y = 0; y < h; y += 20) {
      for (let x = ((y / 20) % 2) * 16 - 16; x < w; x += 32) {
        g.fillStyle = `hsl(${10 + r() * 8}, ${48 + r() * 14}%, ${32 + r() * 10}%)`;
        g.fillRect(x + 1, y + 1, 30, 18);
      }
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y + 18, w, 2);
    }
  }, { repeat: rep });
}
function makeBarkColor(rep) {
  return canvasTex(256, 256, (g, w, h) => {
    noiseFill('#6c4829', 36, 95, 18)(g, w, h);
    const r = rng(96);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = r() < .5 ? 'rgba(35,18,6,.45)' : 'rgba(130,90,52,.25)';
      g.lineWidth = 2 + r() * 4;
      const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - .5) * 14, h); g.stroke();
    }
  }, { repeat: rep });
}
function makeSolidRough(val, amt, seed, rep) {
  return canvasTex(128, 128, noiseFill(`rgb(${val},${val},${val})`, amt, seed, 12), { repeat: rep, srgb: false });
}

const PBR_META = {
  asphalt:  { color: makeAsphaltColor, bump: makeAsphaltBump, bumpScale: 0.055, rough: [218, 36, 305], roughness: 0.92 },
  grass:    { color: makeGrassColor,   bump: makeGrassBump,   bumpScale: 0.075, rough: [232, 24, 505], roughness: 0.96 },
  dirt:     { color: (r) => canvasTex(256, 256, noiseFill('#9b7a52', 36, 6, 32), { repeat: r }), bump: (r) => canvasTex(256, 256, noiseFill('#808080', 95, 606, 26), { repeat: r, srgb: false }), bumpScale: 0.08, rough: [230, 28, 607], roughness: 0.95 },
  concrete: { color: (r) => canvasTex(256, 256, noiseFill('#bfc3c9', 22, 7, 24), { repeat: r }), bump: (r) => canvasTex(256, 256, noiseFill('#808080', 60, 707, 18), { repeat: r, srgb: false }), bumpScale: 0.035, rough: [208, 30, 708], roughness: 0.86 },
  carpet:   { color: (r) => canvasTex(256, 256, noiseFill('#697892', 28, 8, 16), { repeat: r }), bump: (r) => canvasTex(128, 128, noiseFill('#808080', 110, 808, 10), { repeat: r, srgb: false }), bumpScale: 0.06, rough: [242, 16, 809], roughness: 0.98 },
  stone:    { color: makeStoneColor,   bump: makeStoneBump,   bumpScale: 0.065, rough: [205, 36, 909], roughness: 0.84 },
  brick:    { color: makeBrickColor,   bump: makeBrickBump,   bumpScale: 0.075, rough: [222, 30, 122], roughness: 0.88 },
  wood:     { color: makeWoodColor,    bump: makeWoodBump,    bumpScale: 0.032, rough: [168, 42, 212], roughness: 0.68 },
  planks:   { color: makePlanksColor,  bump: makePlanksBump,  bumpScale: 0.045, rough: [158, 48, 312], roughness: 0.62 },
  tiles:    { color: makeTilesColor,   bump: makeTilesBump,   bumpScale: 0.028, rough: [165, 22, 412], roughness: 0.62 },
  checker:  { color: (r) => canvasTex(256, 256, (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e3d5b2' : '#baa372'; g.fillRect(x * 64, y * 64, 64, 64); } }, { repeat: r }), bump: makeTilesBump, bumpScale: 0.02, rough: [168, 22, 422], roughness: 0.64 },
  marble:   { color: makeMarbleColor,  bump: (r) => canvasTex(128, 128, noiseFill('#808080', 16, 771, 6), { repeat: r, srgb: false }), bumpScale: 0.01, rough: [48, 22, 772], roughness: 0.22 },
  sand:     { color: makeSandColor,    bump: (r) => canvasTex(256, 256, noiseFill('#808080', 90, 611, 20), { repeat: r, srgb: false }), bumpScale: 0.06, rough: [236, 22, 612], roughness: 0.96 },
  metal:    { color: makeMetalColor,   bump: (r) => canvasTex(128, 128, noiseFill('#808080', 30, 811, 8), { repeat: r, srgb: false }), bumpScale: 0.015, rough: [88, 36, 812], roughness: 0.32 },
  fabric:   { color: makeFabricColor,  bump: (r) => makeFabricColor(r), bumpScale: 0.03, rough: [235, 18, 822], roughness: 0.95 },
  roof:     { color: makeRoofColor,    bump: makeBrickBump,   bumpScale: 0.06, rough: [216, 28, 912], roughness: 0.85 },
  bark:     { color: makeBarkColor,    bump: makeBarkColor,   bumpScale: 0.08, rough: [234, 24, 952], roughness: 0.95 },
};

import { createPBRMaterial, getPBRSet, MATERIAL_NAMES } from './materials.js';

export function tex(name, rep = 1) {
  if (MATERIAL_NAMES.includes(name)) return getPBRSet(name, rep).map;
  const k = name + ':' + rep;
  if (texCache[k]) return texCache[k];
  const meta = PBR_META[name] || PBR_META.concrete;
  texCache[k] = meta.color(rep);
  return texCache[k];
}
export function texSet(name, rep = 1) {
  if (MATERIAL_NAMES.includes(name)) {
    const s = getPBRSet(name, rep);
    return { map: s.map, normalMap: s.normalMap, normalScale: s.normalScale, bumpMap: s.normalMap, bumpScale: 0.04, roughnessMap: s.roughnessMap, aoMap: s.aoMap, roughness: 1.0 };
  }
  const k = name + ':' + rep;
  if (texSetCache[k]) return texSetCache[k];
  const meta = PBR_META[name] || PBR_META.concrete;
  texSetCache[k] = {
    map: tex(name, rep),
    bumpMap: meta.bump(rep),
    bumpScale: meta.bumpScale,
    roughnessMap: makeSolidRough(meta.rough[0], meta.rough[1], meta.rough[2], rep),
    roughness: meta.roughness,
  };
  return texSetCache[k];
}
export function pbrMat(name, rep = 1, opts = {}) {
  if (MATERIAL_NAMES.includes(name)) {
    const mapped = { ...opts };
    // Avoid double-multiplying roughness when caller passes legacy scalar roughness with roughnessMap
    if (mapped.roughness != null && mapped.roughness > 0.72) mapped.roughness = 1.0;
    return createPBRMaterial(name, rep, { worldDetail: ['grass', 'asphalt', 'dirt', 'soil', 'sand', 'stone', 'concrete', 'rock', 'snow'].includes(name), ...mapped });
  }
  const s = texSet(name, rep);
  return new THREE.MeshStandardMaterial({
    color: opts.color || '#ffffff',
    map: s.map,
    bumpMap: s.bumpMap,
    bumpScale: opts.bumpScale ?? s.bumpScale,
    roughnessMap: s.roughnessMap,
    roughness: opts.roughness ?? s.roughness,
    metalness: opts.metalness ?? 0,
    ...opts,
  });
}

// ---------- soft radial contact shadow decal texture
let _shadowTex = null;
export function contactShadowTex() {
  if (_shadowTex) return _shadowTex;
  _shadowTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.52)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  return _shadowTex;
}

// ---------- materials & mesh helpers
const matCache = {};
export function M(color, opts = {}) {
  const k = color + JSON.stringify(opts, (key, v) => (v && v.isTexture ? v.uuid : v));
  if (!matCache[k]) matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: .52, metalness: 0, ...opts });
  return matCache[k];
}
const pmatCache = {};
export function PM(color, opts = {}) {
  const k = 'P:' + color + JSON.stringify(opts, (key, v) => (v && v.isTexture ? v.uuid : v));
  if (!pmatCache[k]) {
    pmatCache[k] = new THREE.MeshPhysicalMaterial({
      color,
      roughness: .35,
      metalness: 0,
      clearcoat: .45,
      clearcoatRoughness: .22,
      ...opts,
    });
  }
  return pmatCache[k];
}
export function mesh(geo, mat, cast = true, recv = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
export function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) { const m = mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
export function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, parent, seg = 24) { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
export function sph(r, mat, x = 0, y = 0, z = 0, parent, seg = 18) { const m = mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * .7 | 0)), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
export function emissive(color, intensity = 1) { return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: .35 }); }
export function textPlane(w, h, draw, { px = 256, emissiveI = 0 } = {}) {
  const t = canvasTex(Math.round(px * w / h), px, draw);
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: .75, emissive: emissiveI ? '#ffffff' : '#000000', emissiveMap: emissiveI ? t : null, emissiveIntensity: emissiveI });
  return mesh(new THREE.PlaneGeometry(w, h), mat, false, true);
}
// Fit multi-line text into a canvas box
export function fitText(g, lines, w, h, { font = "'BS Black'", color = '#fff', maxSize = 120, lineGap = 1.08 } = {}) {
  let size = maxSize; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (; size > 8; size -= 2) { g.font = `900 ${size}px ${font}`; const wide = Math.max(...lines.map(l => g.measureText(l).width)); if (wide < w * .9 && lines.length * size * lineGap < h * .9) break; }
  g.fillStyle = color; const total = lines.length * size * lineGap;
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 - total / 2 + size * lineGap * (i + .5)));
  return size;
}

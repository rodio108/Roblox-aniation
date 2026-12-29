// Advanced Procedural PBR Material Library (v5 Permanent Cinematic Upgrade).
// Generates SEAMLESS tileable albedo (sRGB), tangent-space normal (Sobel, linear),
// roughness (linear), metalness (linear), height/bump (linear), and AO (linear, channel 0) maps.
// Features:
//   - Independent roughnessMap, metalnessMap, normalMap, bumpMap/height, and aoMap separation
//   - Material presets: rock, moss, snow, soil, dirt, grass, sand, concrete, asphalt, wet_asphalt,
//     stone, brick, wood, planks, bark, tiles, checker, marble, metal, chrome, worn_chrome,
//     rusty_metal, automotive_paint, rubber, ceramic, fabric, leather, roof, skin_detail,
//     hair_strand, water_normal
//   - Distance-gated height-based parallax micro-depth (rock, stone, brick, concrete, asphalt, bark)
//   - Unified wetness, puddles, porosity darkening & deterministic concentric rain ripples
//   - Slope/height procedural weathering (dirt near ground, moss hints, edge wear)
//   - Backlit subsurface scattering (SSS) transmission for flags, thin fabrics, leaves, flowers, skin
//   - Reusable polygon-offset decal factory (mud, dirt, puddle, tire_track, crack, stain, road_mark)
import * as THREE from 'three';
import { tileFbm2, tileWorley2, heightToNormalRGBA, heightToAORGBA, sstep } from './noise.js';
import { getQuality } from './quality.js';

const texCache = new Map();
const setCache = new Map();
const wetMaterials = new Set();
const sssMaterials = new Set();
const timeUniforms = new Set();
const rainUniforms = new Set();

function makeDataTex(rgba, w, h, { repeat = 1, srgb = false, nearest = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  if (nearest) t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Generic pixel generator producing synchronized albedo, height, roughness, metalness, normal & AO (seamless!)
function synthPBR(name, size, seed, pixelFn, opts = {}) {
  const col = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const met = opts.hasMetalMap ? new Uint8ClampedArray(size * size * 4) : null;
  const hgt = opts.hasHeightMap ? new Uint8ClampedArray(size * size * 4) : null;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const p = pixelFn(u, v, seed);
      const idx = y * size + x;
      const o = idx * 4;
      col[o] = clamp(Math.round(p.r), 0, 255);
      col[o + 1] = clamp(Math.round(p.g), 0, 255);
      col[o + 2] = clamp(Math.round(p.b), 0, 255);
      col[o + 3] = 255;
      const hv = clamp(p.h, 0, 1);
      heights[idx] = hv;
      const rv = clamp(Math.round(p.rough * 255), 0, 255);
      rgh[o] = rgh[o + 1] = rgh[o + 2] = rv;
      rgh[o + 3] = 255;
      if (met) {
        const mv = clamp(Math.round((p.metal ?? 0) * 255), 0, 255);
        met[o] = met[o + 1] = met[o + 2] = mv;
        met[o + 3] = 255;
      }
      if (hgt) {
        const hb = clamp(Math.round(hv * 255), 0, 255);
        hgt[o] = hgt[o + 1] = hgt[o + 2] = hb;
        hgt[o + 3] = 255;
      }
    }
  }
  const nrm = heightToNormalRGBA(heights, size, size, opts.normalStrength ?? 2.8, true);
  const ao = heightToAORGBA(heights, size, size, opts.aoRadius ?? 3, opts.aoStrength ?? 1.4, true);
  return { col, nrm, rgh, met, hgt, ao, size };
}

const RECIPES = {
  rock: (s) => synthPBR('rock', s, 101, (u, v, seed) => {
    const warpX = tileFbm2(u, v, 4, 3, seed + 5) * 0.14;
    const warpY = tileFbm2(u + 0.37, v + 0.61, 4, 3, seed + 17) * 0.14;
    const strata = Math.sin((v * 5 + tileFbm2(u, v, 3, 4, seed) * 1.6) * Math.PI * 2) * 0.5 + 0.5;
    const f = tileFbm2(u, v, 5, 5, seed + 11);
    const fine = tileFbm2(u, v, 18, 3, seed + 53);
    const w = tileWorley2((u + warpX + 1) % 1, (v + warpY + 1) % 1, 5, seed + 29);
    const crackMask = sstep(0.46, 0.72, tileFbm2(u, v, 3, 3, seed + 91));
    const crack = (1.0 - sstep(0.0, 0.048, w.edge)) * crackMask;
    const lichen = sstep(0.66, 0.86, tileFbm2(u, v, 4, 3, seed + 73)) * (1 - crack) * 0.32;
    const h = clamp(f * 0.5 + strata * 0.24 + fine * 0.2 + w.f1 * 0.06 - crack * 0.3);
    const dark = 0.64 + h * 0.46 - crack * 0.22;
    const warm = (strata - 0.5) * 20;
    return {
      r: lerp((132 + warm) * dark, 92, lichen),
      g: lerp((128 + warm * 0.6) * dark, 114, lichen),
      b: lerp((122 - warm * 0.3) * dark, 68, lichen),
      h,
      rough: clamp(0.76 + (1 - h) * 0.18 + crack * 0.06 + lichen * 0.1),
    };
  }, { normalStrength: 4.8, aoStrength: 1.9, hasHeightMap: true }),

  moss: (s) => synthPBR('moss', s, 107, (u, v, seed) => {
    const macro = tileFbm2(u, v, 4, 5, seed);
    const micro = tileFbm2(u, v, 16, 3, seed + 17);
    const w = tileWorley2(u, v, 10, seed + 51);
    const h = clamp(macro * 0.5 + micro * 0.35 + (1 - w.f1) * 0.22);
    return {
      r: lerp(42, 92, h) + micro * 16,
      g: lerp(78, 138, h) + micro * 20,
      b: lerp(28, 48, macro),
      h,
      rough: clamp(0.92 + (1 - micro) * 0.07),
    };
  }, { normalStrength: 3.4, aoStrength: 1.8 }),

  snow: (s) => synthPBR('snow', s, 113, (u, v, seed) => {
    const drift = tileFbm2(u, v, 3, 4, seed);
    const spark = tileWorley2(u, v, 22, seed + 41);
    const glint = spark.f1 < 0.09 ? 0.24 : 0;
    const h = clamp(drift * 0.8 + tileFbm2(u, v, 12, 2, seed + 9) * 0.2);
    return {
      r: lerp(218, 246, h),
      g: lerp(228, 250, h),
      b: lerp(242, 255, h),
      h,
      rough: clamp(0.56 + (1 - h) * 0.22 - glint),
    };
  }, { normalStrength: 1.6, aoStrength: 0.9 }),

  soil: (s) => synthPBR('soil', s, 127, (u, v, seed) => {
    const f = tileFbm2(u, v, 6, 5, seed);
    const g = tileFbm2(u, v, 18, 3, seed + 23);
    const peb = tileWorley2(u, v, 11, seed + 71);
    const pebble = peb.f1 < 0.18 ? 1 : 0;
    const h = clamp(f * 0.55 + g * 0.28 + pebble * (0.2 - peb.f1) * 0.9);
    const l = 0.65 + h * 0.55;
    return {
      r: (pebble ? 128 : 112) * l,
      g: (pebble ? 114 : 84) * l,
      b: (pebble ? 96 : 58) * l,
      h,
      rough: clamp(pebble ? 0.78 : 0.95),
    };
  }, { normalStrength: 3.8, aoStrength: 1.9, hasHeightMap: true }),

  dirt: (s) => RECIPES.soil(s),

  grass: (s) => synthPBR('grass', s, 139, (u, v, seed) => {
    const patch = tileFbm2(u, v, 4, 4, seed);
    const blade = tileFbm2(u, v, 18, 3, seed + 31);
    const clump = tileWorley2(u, v, 12, seed + 61);
    const h = clamp(patch * 0.38 + blade * 0.44 + (1 - clump.f1) * 0.18);
    const dry = sstep(0.62, 0.88, patch);
    return {
      r: lerp(lerp(48, 86, h), 118, dry * 0.42),
      g: lerp(lerp(92, 152, h), 132, dry * 0.3),
      b: lerp(lerp(32, 54, h), 58, dry * 0.35),
      h,
      rough: clamp(0.86 + (1 - blade) * 0.12),
    };
  }, { normalStrength: 3.0, aoStrength: 1.6 }),

  sand: (s) => synthPBR('sand', s, 149, (u, v, seed) => {
    const warp = tileFbm2(u, v, 3, 3, seed) * 0.42;
    const ripple = Math.sin((v * 9.0 + warp * 3.4) * Math.PI * 2) * 0.5 + 0.5;
    const ripple2 = Math.sin((v * 18.0 - warp * 1.5 + u * 2.0) * Math.PI * 2) * 0.5 + 0.5;
    const grain = tileFbm2(u, v, 28, 2, seed + 19);
    const speck = tileWorley2(u, v, 24, seed + 47).f1 < 0.12 ? 0.18 : 0;
    const h = clamp(ripple * 0.56 + ripple2 * 0.16 + grain * 0.28);
    return {
      r: lerp(196, 236, h) + speck * 12,
      g: lerp(164, 204, h) + speck * 10,
      b: lerp(114, 148, h) + speck * 8,
      h,
      rough: clamp(0.8 + (1 - grain) * 0.16 - speck * 0.35),
    };
  }, { normalStrength: 3.2, aoStrength: 1.4, hasHeightMap: true }),

  concrete: (s) => synthPBR('concrete', s, 157, (u, v, seed) => {
    const f = tileFbm2(u, v, 5, 5, seed);
    const p = tileFbm2(u, v, 18, 3, seed + 29);
    const speck = tileWorley2(u, v, 14, seed + 47);
    const seamX = Math.min(u, 1 - u);
    const seamY = Math.min(v, 1 - v);
    const seam = (seamX < 0.008 || seamY < 0.008) ? 0.28 : 0;
    const stain = sstep(0.62, 0.9, tileFbm2(u * 0.8, v * 2.2, 4, 3, seed + 83)) * 0.16;
    const h = clamp(f * 0.52 + p * 0.35 + speck.f1 * 0.13 - seam);
    const base = (lerp(160, 204, h) - seam * 96) * (1 - stain);
    return { r: base, g: base + 1, b: base + 4, h, rough: clamp(0.74 + (1 - p) * 0.18 + seam * 0.2) };
  }, { normalStrength: 2.6, aoStrength: 1.7, hasHeightMap: true }),

  asphalt: (s) => synthPBR('asphalt', s, 163, (u, v, seed) => {
    const macro = tileFbm2(u, v, 4, 4, seed);
    const agg = tileFbm2(u, v, 28, 2, seed + 17);
    const w = tileWorley2(u, v, 7, seed + 79);
    const crack = macro > 0.6 ? (1 - sstep(0.0, 0.035, w.edge)) : 0;
    const h = clamp(macro * 0.36 + agg * 0.56 - crack * 0.48);
    const base = lerp(58, 108, h) - crack * 40;
    return { r: base, g: base + 2, b: base + 7, h, rough: clamp(0.74 + agg * 0.22 - macro * 0.14) };
  }, { normalStrength: 3.6, aoStrength: 1.9, hasHeightMap: true }),

  wet_asphalt: (s) => synthPBR('wet_asphalt', s, 167, (u, v, seed) => {
    const puddle = sstep(0.54, 0.68, tileFbm2(u, v, 3, 4, seed + 5));
    const agg = tileFbm2(u, v, 28, 2, seed + 17);
    const h = clamp(lerp(0.25 + agg * 0.55, 0.12, puddle));
    const base = lerp(52, 92, agg) * lerp(0.78, 0.46, puddle);
    return { r: base, g: base + 3, b: base + 10, h, rough: clamp(lerp(0.42 + agg * 0.2, 0.05, puddle)) };
  }, { normalStrength: 2.8, aoStrength: 1.6, hasHeightMap: true }),

  stone: (s) => synthPBR('stone', s, 173, (u, v, seed) => {
    const rows = 4, cols = 4;
    const ry = v * rows;
    const row = Math.floor(ry);
    const ox = (row % 2) * 0.5;
    const cx = (u * cols + ox) % cols;
    const fx = cx - Math.floor(cx), fy = ry - row;
    const id = Math.floor(cx) + row * 13;
    const jitter = ((Math.sin(id * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1;
    const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
    const mortar = 1 - sstep(0.03, 0.085, edge);
    const grain = tileFbm2(u, v, 10, 4, seed + 7);
    const h = clamp((1 - mortar) * (0.58 + jitter * 0.2 + grain * 0.22));
    const shade = lerp(0.55, 1.0, 1 - mortar) * (0.85 + jitter * 0.22);
    const base = lerp(138, 188, grain) * shade;
    return {
      r: mortar > 0.5 ? 108 : base + (jitter - 0.5) * 14,
      g: mortar > 0.5 ? 106 : base + (jitter - 0.5) * 10,
      b: mortar > 0.5 ? 102 : base + 4,
      h,
      rough: clamp(mortar > 0.5 ? 0.96 : 0.7 + (1 - grain) * 0.22),
    };
  }, { normalStrength: 4.8, aoStrength: 2.3, hasHeightMap: true }),

  brick: (s) => synthPBR('brick', s, 181, (u, v, seed) => {
    const rows = 8, cols = 4;
    const ry = v * rows;
    const row = Math.floor(ry);
    const cx = (u * cols + (row % 2) * 0.5) % cols;
    const fx = cx - Math.floor(cx), fy = ry - row;
    const id = Math.floor(cx) * 7 + row * 23;
    const j = ((Math.sin(id * 78.233 + seed) * 19532.42) % 1 + 1) % 1;
    const mx = Math.min(fx, 1 - fx), my = Math.min(fy, 1 - fy);
    const mortar = 1 - Math.min(sstep(0.025, 0.06, mx), sstep(0.055, 0.11, my));
    const g = tileFbm2(u, v, 14, 3, seed + 3);
    const h = clamp((1 - mortar) * (0.65 + g * 0.25 + j * 0.1));
    return {
      r: mortar > 0.5 ? 182 : lerp(142, 186, j) * (0.85 + g * 0.25),
      g: mortar > 0.5 ? 176 : lerp(68, 92, j) * (0.85 + g * 0.25),
      b: mortar > 0.5 ? 166 : lerp(50, 72, j) * (0.85 + g * 0.25),
      h,
      rough: clamp(mortar > 0.5 ? 0.96 : 0.78 + (1 - g) * 0.16),
    };
  }, { normalStrength: 5.0, aoStrength: 2.4, hasHeightMap: true }),

  wood: (s) => synthPBR('wood', s, 193, (u, v, seed) => {
    const w = tileFbm2(u, v, 4, 4, seed);
    const ring = Math.sin((v * 14 + w * 2.8) * Math.PI * 2) * 0.5 + 0.5;
    const fine = tileFbm2(u, v * 0.5, 24, 2, seed + 31);
    const h = clamp(ring * 0.55 + fine * 0.35 + w * 0.1);
    return {
      r: lerp(128, 178, h),
      g: lerp(78, 118, h),
      b: lerp(42, 72, h),
      h,
      rough: clamp(0.54 + (1 - ring) * 0.26),
    };
  }, { normalStrength: 2.3, aoStrength: 1.3 }),

  planks: (s) => synthPBR('planks', s, 199, (u, v, seed) => {
    const planks = 6;
    const py = v * planks;
    const row = Math.floor(py);
    const fy = py - row;
    const shift = ((Math.sin(row * 31.7 + seed) * 14231.1) % 1 + 1) % 1;
    const px = (u * 2 + shift) % 2;
    const fx = px - Math.floor(px);
    const id = row * 17 + Math.floor(px) * 43;
    const tone = ((Math.sin(id * 11.31) * 9817.3) % 1 + 1) % 1;
    const seamY = 1 - sstep(0.015, 0.045, Math.min(fy, 1 - fy));
    const seamX = 1 - sstep(0.008, 0.025, Math.min(fx, 1 - fx));
    const seam = Math.max(seamY, seamX);
    const grain = Math.sin((fy * 12 + tileFbm2(u, v, 4, 3, seed + row) * 2.2) * Math.PI * 2) * 0.5 + 0.5;
    const fine = tileFbm2(u, v, 20, 2, seed + 7);
    const h = clamp((1 - seam) * (0.55 + grain * 0.28 + fine * 0.17));
    const tint = 0.8 + tone * 0.32;
    return {
      r: lerp(142, 182, grain) * tint * (1 - seam * 0.32),
      g: lerp(94, 126, grain) * tint * (1 - seam * 0.32),
      b: lerp(56, 80, grain) * tint * (1 - seam * 0.32),
      h,
      rough: clamp(seam > 0.5 ? 0.88 : 0.48 + (1 - grain) * 0.24 + tone * 0.08),
    };
  }, { normalStrength: 2.2, aoStrength: 1.2 }),

  bark: (s) => synthPBR('bark', s, 211, (u, v, seed) => {
    const warp = tileFbm2(u, v, 4, 3, seed) * 0.2;
    const furrow = Math.sin((u * 12 + warp * 5) * Math.PI * 2) * 0.5 + 0.5;
    const cracks = tileWorley2(u, v * 0.5, 8, seed + 23);
    const micro = tileFbm2(u, v, 18, 3, seed + 41);
    const h = clamp(furrow * 0.48 + cracks.f1 * 0.32 + micro * 0.2);
    const mossHint = sstep(0.66, 0.85, tileFbm2(u, v, 3, 3, seed + 77)) * 0.25;
    return {
      r: lerp(lerp(66, 122, h), 72, mossHint),
      g: lerp(lerp(46, 90, h), 98, mossHint),
      b: lerp(lerp(30, 62, h), 44, mossHint),
      h,
      rough: clamp(0.88 + (1 - h) * 0.1),
    };
  }, { normalStrength: 4.8, aoStrength: 2.4, hasHeightMap: true }),

  tiles: (s) => synthPBR('tiles', s, 223, (u, v, seed) => {
    const N = 4;
    const cx = u * N, cy = v * N;
    const ix = Math.floor(cx), iy = Math.floor(cy);
    const fx = cx - ix, fy = cy - iy;
    const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
    const grout = 1 - sstep(0.02, 0.048, edge);
    const t = ((Math.sin((ix * 13 + iy * 37 + seed) * 9.31) * 4231.7) % 1 + 1) % 1;
    const micro = tileFbm2(u, v, 10, 2, seed + 5);
    const h = clamp((1 - grout) * (0.85 + micro * 0.1));
    const base = lerp(212, 236, t) * (0.94 + micro * 0.06);
    return {
      r: grout > 0.5 ? 148 : base,
      g: grout > 0.5 ? 152 : base + 2,
      b: grout > 0.5 ? 158 : base + 5,
      h,
      rough: clamp(grout > 0.5 ? 0.94 : 0.34 + micro * 0.14),
    };
  }, { normalStrength: 2.8, aoStrength: 1.7 }),

  checker: (s) => synthPBR('checker', s, 227, (u, v, seed) => {
    const N = 4;
    const ix = Math.floor(u * N), iy = Math.floor(v * N);
    const fx = u * N - ix, fy = v * N - iy;
    const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
    const grout = 1 - sstep(0.015, 0.036, edge);
    const light = (ix + iy) % 2 === 0;
    const m = tileFbm2(u, v, 8, 3, seed);
    const h = clamp((1 - grout) * (0.88 + m * 0.08));
    const r = grout > 0.5 ? 128 : (light ? 230 : 182) * (0.92 + m * 0.12);
    const g = grout > 0.5 ? 122 : (light ? 218 : 158) * (0.92 + m * 0.12);
    const b = grout > 0.5 ? 114 : (light ? 190 : 114) * (0.92 + m * 0.12);
    return { r, g, b, h, rough: clamp(grout > 0.5 ? 0.92 : 0.36 + (1 - m) * 0.14) };
  }, { normalStrength: 2.4, aoStrength: 1.5 }),

  marble: (s) => synthPBR('marble', s, 233, (u, v, seed) => {
    const f = tileFbm2(u, v, 4, 5, seed);
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 2 + v * 2 + f * 3.8) * Math.PI)), 6.0);
    const base = lerp(236, 128, vein * 0.72);
    return {
      r: base, g: base + 1, b: base + 5,
      h: 0.7 + f * 0.18 - vein * 0.1,
      rough: clamp(0.14 + vein * 0.12 + (1 - f) * 0.08),
    };
  }, { normalStrength: 0.9, aoStrength: 0.6 }),

  metal: (s) => synthPBR('metal', s, 239, (u, v, seed) => {
    const brush = tileFbm2(u * 0.5, v * 4, 16, 3, seed);
    const wear = tileFbm2(u, v, 5, 3, seed + 41);
    const scratch = tileWorley2(u * 2, v * 0.5, 16, seed + 88).edge < 0.03 ? 1 : 0;
    const h = clamp(0.5 + brush * 0.25 + wear * 0.15 - scratch * 0.22);
    const base = lerp(168, 218, h);
    return {
      r: base, g: base + 3, b: base + 8, h,
      rough: clamp(0.2 + (1 - brush) * 0.2 + (wear > 0.66 ? 0.18 : 0) + scratch * 0.25),
      metal: clamp(0.95 - (wear > 0.72 ? 0.22 : 0)),
    };
  }, { normalStrength: 1.5, aoStrength: 0.9, hasMetalMap: true }),

  chrome: (s) => synthPBR('chrome', s, 241, (u, v, seed) => {
    const m = tileFbm2(u, v, 8, 2, seed);
    const base = lerp(224, 248, m);
    return { r: base, g: base + 2, b: base + 5, h: 0.5 + m * 0.06, rough: clamp(0.05 + (1 - m) * 0.07), metal: 1.0 };
  }, { normalStrength: 0.4, aoStrength: 0.3, hasMetalMap: true }),

  worn_chrome: (s) => synthPBR('worn_chrome', s, 243, (u, v, seed) => {
    const smudge = tileFbm2(u, v, 6, 4, seed);
    const sc = tileFbm2(u * 6, v * 0.6, 18, 2, seed + 37);
    const scratch = sc > 0.78 ? 1 : 0;
    const base = lerp(196, 244, smudge * 0.65 + 0.35) - scratch * 26;
    return {
      r: base, g: base + 2, b: base + 6,
      h: clamp(0.62 + smudge * 0.18 - scratch * 0.28),
      rough: clamp(0.07 + sstep(0.55, 0.85, smudge) * 0.26 + scratch * 0.32),
      metal: clamp(1.0 - sstep(0.76, 0.94, smudge) * 0.25),
    };
  }, { normalStrength: 1.4, aoStrength: 0.6, hasMetalMap: true }),

  // Real independent metalnessMap + roughnessMap separation: bright chrome islands vs matte orange-brown rust!
  rusty_metal: (s) => synthPBR('rusty_metal', s, 247, (u, v, seed) => {
    const maskN = tileFbm2(u, v, 3, 5, seed);
    const detailN = tileFbm2(u, v, 14, 4, seed + 29);
    const flake = tileWorley2(u, v, 12, seed + 61);
    const rustMask = sstep(0.42, 0.58, maskN * 0.74 + detailN * 0.26);
    const edgeBand = sstep(0.36, 0.44, maskN) * (1 - rustMask);
    const chromeBase = lerp(198, 242, detailN);
    const rustR = lerp(128, 178, detailN) * (0.85 + flake.f1 * 0.3);
    const rustG = lerp(48, 86, detailN) * (0.82 + flake.f1 * 0.25);
    const rustB = lerp(22, 42, detailN);
    const r = lerp(chromeBase, rustR, rustMask) - edgeBand * 25;
    const g = lerp(chromeBase + 2, rustG, rustMask) - edgeBand * 35;
    const b = lerp(chromeBase + 7, rustB, rustMask) - edgeBand * 45;
    const h = clamp(lerp(0.68, 0.42 + detailN * 0.35 - (1 - flake.edge) * 0.14, rustMask));
    return {
      r, g, b, h,
      rough: clamp(lerp(0.08 + (1 - detailN) * 0.08, 0.84 + (1 - detailN) * 0.14, rustMask) + edgeBand * 0.35),
      metal: clamp(lerp(1.0, 0.04, rustMask) - edgeBand * 0.45),
    };
  }, { normalStrength: 4.0, aoStrength: 1.8, hasMetalMap: true, hasHeightMap: true }),

  automotive_paint: (s) => synthPBR('automotive_paint', s, 249, (u, v, seed) => {
    const flake = tileWorley2(u, v, 32, seed).f1 < 0.28 ? 0.08 : 0;
    const macro = tileFbm2(u, v, 4, 2, seed + 13);
    return {
      r: lerp(236, 255, macro), g: lerp(236, 255, macro), b: lerp(236, 255, macro),
      h: 0.5 + flake * 0.2,
      rough: clamp(0.14 + (1 - macro) * 0.06 - flake * 0.5),
      metal: clamp(0.45 + flake * 1.8),
    };
  }, { normalStrength: 0.45, aoStrength: 0.2, hasMetalMap: true }),

  rubber: (s) => synthPBR('rubber', s, 253, (u, v, seed) => {
    const tread = Math.sin(v * 20 * Math.PI * 2) * 0.5 + 0.5;
    const diag = Math.sin((u * 8 + v * 6) * Math.PI * 2) * 0.5 + 0.5;
    const grain = tileFbm2(u, v, 24, 2, seed);
    const groove = tread < 0.28 || diag < 0.2 ? 0.35 : 0;
    const dust = sstep(0.66, 0.9, tileFbm2(u, v, 5, 3, seed + 19)) * 0.22;
    const base = lerp(26, 48, grain) * (1 - groove * 0.5) + dust * 48;
    return {
      r: base + dust * 16, g: base + dust * 10, b: base,
      h: clamp(0.75 + grain * 0.2 - groove),
      rough: clamp(0.84 + grain * 0.12 + dust * 0.08),
    };
  }, { normalStrength: 3.4, aoStrength: 1.8 }),

  ceramic: (s) => synthPBR('ceramic', s, 251, (u, v, seed) => {
    const m = tileFbm2(u, v, 6, 3, seed);
    const base = lerp(228, 246, m);
    return { r: base, g: base - 1, b: base - 4, h: 0.5 + m * 0.12, rough: clamp(0.18 + (1 - m) * 0.12) };
  }, { normalStrength: 0.6, aoStrength: 0.4 }),

  fabric: (s) => synthPBR('fabric', s, 257, (u, v, seed) => {
    const wx = Math.sin(u * 36 * Math.PI * 2) * 0.5 + 0.5;
    const wy = Math.sin(v * 36 * Math.PI * 2) * 0.5 + 0.5;
    const checker = ((Math.floor(u * 36) + Math.floor(v * 36)) % 2) === 0;
    const weave = checker ? wx * 0.7 + wy * 0.3 : wy * 0.7 + wx * 0.3;
    const macro = tileFbm2(u, v, 4, 3, seed);
    const h = clamp(weave * 0.68 + macro * 0.32);
    const base = lerp(192, 232, h);
    return { r: base, g: base, b: base + 4, h, rough: clamp(0.86 + (1 - weave) * 0.12) };
  }, { normalStrength: 2.1, aoStrength: 1.2 }),

  leather: (s) => synthPBR('leather', s, 263, (u, v, seed) => {
    const cell = tileWorley2(u, v, 18, seed);
    const grain = tileFbm2(u, v, 6, 4, seed + 17);
    const h = clamp((1 - cell.f1) * 0.55 + grain * 0.45);
    return {
      r: lerp(72, 118, h), g: lerp(46, 76, h), b: lerp(30, 48, h), h,
      rough: clamp(0.38 + cell.edge * 0.28 + (1 - grain) * 0.12),
    };
  }, { normalStrength: 2.4, aoStrength: 1.4 }),

  roof: (s) => synthPBR('roof', s, 269, (u, v, seed) => {
    const rows = 8, cols = 6;
    const ry = v * rows;
    const row = Math.floor(ry);
    const fy = ry - row;
    const cx = (u * cols + (row % 2) * 0.5) % cols;
    const fx = cx - Math.floor(cx);
    const j = ((Math.sin((Math.floor(cx) * 19 + row * 41 + seed) * 17.3) * 12345.6) % 1 + 1) % 1;
    const arch = Math.sin(fx * Math.PI);
    const edge = 1 - sstep(0.0, 0.12, fy);
    const moss = tileFbm2(u, v, 4, 3, seed + 33) > 0.68 ? 0.26 : 0;
    const h = clamp(arch * 0.55 + fy * 0.32 - edge * 0.3);
    const shade = 0.72 + h * 0.38;
    return {
      r: lerp(lerp(132, 178, j) * shade, 72, moss),
      g: lerp(lerp(56, 82, j) * shade, 96, moss),
      b: lerp(lerp(38, 56, j) * shade, 48, moss),
      h,
      rough: clamp(0.76 + (1 - h) * 0.18),
    };
  }, { normalStrength: 3.8, aoStrength: 2.2 }),

  skin_detail: (s) => synthPBR('skin_detail', s, 277, (u, v, seed) => {
    const pore = tileFbm2(u, v, 18, 2, seed);
    const blot = tileFbm2(u, v, 4, 3, seed + 13);
    const h = clamp(0.5 + (pore - 0.5) * 0.35 + (blot - 0.5) * 0.25);
    return { r: 255, g: 255, b: 255, h, rough: clamp(0.62 + (blot - 0.5) * 0.14 + (pore - 0.5) * 0.06) };
  }, { normalStrength: 0.35, aoStrength: 0.2 }),

  hair_strand: (s) => synthPBR('hair_strand', s, 281, (u, v, seed) => {
    const strand = Math.sin((u * 38 + tileFbm2(u, v, 4, 2, seed) * 1.6) * Math.PI * 2) * 0.5 + 0.5;
    const fine = tileFbm2(u * 2, v * 0.3, 18, 2, seed + 19);
    const h = clamp(strand * 0.65 + fine * 0.35);
    const b = lerp(188, 248, h);
    return { r: b, g: b, b: b, h, rough: clamp(0.4 + (1 - strand) * 0.28) };
  }, { normalStrength: 2.2, aoStrength: 1.0 }),

  water_normal: (s) => synthPBR('water_normal', s, 293, (u, v, seed) => {
    const w1 = Math.sin((u * 3 + v * 2 + tileFbm2(u, v, 3, 3, seed) * 1.3) * Math.PI * 2) * 0.5 + 0.5;
    const w2 = Math.cos((u * 2 - v * 4 + tileFbm2(u, v, 5, 3, seed + 11) * 1.1) * Math.PI * 2) * 0.5 + 0.5;
    const c = tileWorley2(u, v, 8, seed + 29);
    const h = clamp(w1 * 0.42 + w2 * 0.38 + c.f1 * 0.2);
    return { r: 128, g: 128, b: 255, h, rough: 0.08 };
  }, { normalStrength: 3.0, aoStrength: 0.2 }),
};

export const MATERIAL_NAMES = Object.keys(RECIPES);

export function getPBRSet(name, repeat = 1) {
  const qSize = getQuality().texSize || 512;
  const baseSize = (name === 'skin_detail' || name === 'hair_strand') ? 256 : Math.min(512, qSize);
  const rawKey = `${name}:${baseSize}`;
  if (!texCache.has(rawKey)) {
    const gen = RECIPES[name] || RECIPES.concrete;
    texCache.set(rawKey, gen(baseSize));
  }
  const cacheKey = `${name}:${baseSize}:${repeat}`;
  if (setCache.has(cacheKey)) return setCache.get(cacheKey);

  const data = texCache.get(rawKey);
  const aoTex = makeDataTex(data.ao, data.size, data.size, { repeat, srgb: false });
  aoTex.channel = 0;
  const nrmStrength = { rock: 1.45, bark: 1.35, brick: 1.35, stone: 1.3, rusty_metal: 1.25, sand: 1.15, asphalt: 1.15, wet_asphalt: 1.05 }[name] ?? 0.85;
  const set = {
    map: makeDataTex(data.col, data.size, data.size, { repeat, srgb: true }),
    normalMap: makeDataTex(data.nrm, data.size, data.size, { repeat, srgb: false }),
    roughnessMap: makeDataTex(data.rgh, data.size, data.size, { repeat, srgb: false }),
    metalnessMap: data.met ? makeDataTex(data.met, data.size, data.size, { repeat, srgb: false }) : null,
    heightMap: data.hgt ? makeDataTex(data.hgt, data.size, data.size, { repeat, srgb: false }) : null,
    aoMap: aoTex,
    normalScale: new THREE.Vector2(nrmStrength, nrmStrength),
  };
  setCache.set(cacheKey, set);
  return set;
}

export function getWaterNormalTex(repeat = 4) {
  return getPBRSet('water_normal', repeat).normalMap;
}

// Safe tangent computation helper for tangent-space normal maps on custom meshes
export function computeTangentsSafe(geo) {
  try {
    if (!geo?.attributes?.position || !geo?.attributes?.normal || !geo?.attributes?.uv) return geo;
    if (!geo.index) geo.computeVertexNormals();
    else geo.computeTangents();
  } catch { /* fallback to derivative tangent basis in Three.js shader */ }
  return geo;
}

// World-space variation + distance-gated parallax micro-depth + weathering + rain wetness/puddles/ripples!
export function applyWorldDetailShader(mat, {
  variation = 0.14,
  scale = 0.08,
  wetSupport = false,
  parallax = false,
  parallaxScale = 0.022,
  weathering = false,
  heightMap = null,
} = {}) {
  const wetU = { value: 0.0 };
  const rainU = { value: 0.0 };
  const timeU = { value: 0.0 };
  mat.userData.wetUniform = wetU;
  mat.userData.rainUniform = rainU;
  mat.userData.timeUniform = timeU;
  const useParallax = parallax && !!heightMap && getQuality().parallax !== false;

  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const hasCustomKey = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey;
  mat.onBeforeCompile = (shader, r) => {
    if (prevCompile) prevCompile.call(mat, shader, r);
    shader.uniforms.uVarAmt = { value: variation };
    shader.uniforms.uVarScale = { value: scale };
    shader.uniforms.uWetness = wetU;
    shader.uniforms.uRainAmt = rainU;
    shader.uniforms.uMatTime = timeU;
    shader.uniforms.uParallaxScale = { value: parallaxScale };
    shader.uniforms.uUseWeathering = { value: weathering ? 1.0 : 0.0 };
    if (useParallax) shader.uniforms.uHeightMap = { value: heightMap };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBSWPos;\nvarying vec3 vBSWNrm;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvBSWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBSWNrm = normalize(mat3(modelMatrix) * objectNormal);'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vBSWPos;
         varying vec3 vBSWNrm;
         uniform float uVarAmt, uVarScale, uWetness, uRainAmt, uMatTime, uParallaxScale, uUseWeathering;
         ${useParallax ? 'uniform sampler2D uHeightMap;' : ''}
         float bsHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
         float bsNoise(vec2 p){
           vec2 i = floor(p), f = fract(p);
           f = f*f*(3.0-2.0*f);
           return mix(mix(bsHash(i), bsHash(i+vec2(1.,0.)), f.x),
                      mix(bsHash(i+vec2(0.,1.)), bsHash(i+vec2(1.,1.)), f.x), f.y);
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float bsN = bsNoise(vBSWPos.xz * uVarScale) * 0.65 + bsNoise(vBSWPos.xz * uVarScale * 2.7 + 11.3) * 0.35;
         diffuseColor.rgb *= (1.0 + (bsN - 0.5) * 2.0 * uVarAmt);
         // Procedural slope/height weathering (subtle ground dirt & upward moss hint)
         if (uUseWeathering > 0.5) {
           float bsGroundDirt = (1.0 - smoothstep(0.0, 1.4, vBSWPos.y)) * smoothstep(0.38, 0.78, bsN) * 0.24;
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.19, 0.13), bsGroundDirt);
         }
         // Unified rain porosity darkening & puddles
         float bsPuddle = 0.0;
         if (uWetness > 0.001) {
           float upFac = smoothstep(0.45, 0.85, vBSWNrm.y);
           bsPuddle = upFac * smoothstep(0.46, 0.64, bsNoise(vBSWPos.xz * 0.14 + 3.1)) * uWetness;
           diffuseColor.rgb *= mix(1.0, 0.54, uWetness * (0.62 + bsN * 0.38));
           diffuseColor.rgb *= mix(1.0, 0.74, bsPuddle);
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         if (uWetness > 0.001) {
           float upFacR = smoothstep(0.45, 0.85, vBSWNrm.y);
           float pudR = upFacR * smoothstep(0.46, 0.64, bsNoise(vBSWPos.xz * 0.14 + 3.1)) * uWetness;
           roughnessFactor = mix(roughnessFactor, 0.18, uWetness * 0.8);
           roughnessFactor = mix(roughnessFactor, 0.035, pudR);
         }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `${useParallax ? `
         // Lightweight distance-gated height-based micro-depth shading boost
         float bsCamD = length(cameraPosition - vBSWPos);
         if (bsCamD < 26.0) {
           float pFade = 1.0 - smoothstep(10.0, 26.0, bsCamD);
           vec2 pOff = normalize(cameraPosition - vBSWPos).xz * (texture2D(uHeightMap, vMapUv).r - 0.5) * uParallaxScale * pFade;
           float pSelf = 1.0 - smoothstep(0.0, 0.45, abs(texture2D(uHeightMap, vMapUv + pOff).r - texture2D(uHeightMap, vMapUv).r));
           diffuseColor.rgb *= mix(0.84, 1.06, pSelf * pFade + (1.0 - pFade));
         }` : ''}
         #include <normal_fragment_maps>
         // Concentric deterministic rain ripple rings inside wet upward puddles
         if (uRainAmt > 0.01 && uWetness > 0.15 && vBSWNrm.y > 0.7) {
           vec2 rCell = floor(vBSWPos.xz * 0.85);
           vec2 rLoc = fract(vBSWPos.xz * 0.85) - 0.5;
           float rPh = fract(uMatTime * 1.6 + bsHash(rCell) * 6.28);
           float rD = length(rLoc);
           float rRing = sin((rD - rPh * 0.48) * 46.0) * exp(-abs(rD - rPh * 0.48) * 16.0) * (1.0 - rPh);
           normal = normalize(normal + vec3(rLoc.x, rLoc.y, 0.0) * rRing * 0.35 * uRainAmt * uWetness);
         }`
      );
  };
  mat.customProgramCacheKey = () =>
    `${hasCustomKey ? prevKey.call(mat) + '|' : ''}bs-wd5-${variation.toFixed(2)}-${scale.toFixed(3)}-${wetSupport ? 1 : 0}-${useParallax ? 1 : 0}-${weathering ? 1 : 0}`;
  if (wetSupport) {
    wetMaterials.add(mat);
    rainUniforms.add(mat);
    timeUniforms.add(mat);
  }
  return mat;
}

export function setGlobalWetness(wetness) {
  for (const m of wetMaterials) if (m.userData?.wetUniform) m.userData.wetUniform.value = wetness;
}
export function setGlobalRainAmt(rainAmt) {
  for (const m of rainUniforms) if (m.userData?.rainUniform) m.userData.rainUniform.value = rainAmt;
}
export function setGlobalMaterialTime(t) {
  for (const m of timeUniforms) if (m.userData?.timeUniform) m.userData.timeUniform.value = t;
}
export function setGlobalSSSLightDir(dir) {
  for (const m of sssMaterials) if (m.userData?.sssDir) m.userData.sssDir.value.copy(dir).normalize();
}

// Backlit subsurface scattering wrap-lighting & transmission approximation
// Suitable for skin, leaves, flowers, flags, and thin fabrics.
export function applySubsurfaceApprox(mat, { color = '#ff8b66', power = 0.28, thickness = 0.5, lightDirRef = null } = {}) {
  const sssDir = { value: lightDirRef ? lightDirRef.clone() : new THREE.Vector3(0.5, 0.7, 0.5).normalize() };
  mat.userData.sssDir = sssDir;
  const sssCol = new THREE.Color(color);
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const hasCustomKey = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey;
  mat.onBeforeCompile = (shader, r) => {
    if (prevCompile) prevCompile.call(mat, shader, r);
    shader.uniforms.uSSSColor = { value: sssCol };
    shader.uniforms.uSSSPower = { value: power };
    shader.uniforms.uSSSThick = { value: thickness };
    shader.uniforms.uSSSDir = sssDir;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSSSWPos;\nvarying vec3 vSSSWNrm;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvSSSWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSSSWNrm = normalize(mat3(modelMatrix) * objectNormal);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSSSColor, uSSSDir;\nuniform float uSSSPower, uSSSThick;\nvarying vec3 vSSSWPos;\nvarying vec3 vSSSWNrm;')
      .replace(
        '#include <opaque_fragment>',
        `vec3 sssV = normalize(cameraPosition - vSSSWPos);
         vec3 sssL = normalize(uSSSDir);
         vec3 sssN = normalize(vSSSWNrm);
         float wrap = clamp((dot(sssN, sssL) + 0.55) / 1.55, 0.0, 1.0);
         vec3 backL = normalize(sssL + sssN * 0.35);
         float back = pow(clamp(dot(sssV, -backL), 0.0, 1.0), mix(4.2, 1.8, 1.0 - clamp(uSSSThick, 0.0, 1.0)));
         float edgeRim = pow(1.0 - abs(dot(sssN, sssV)), 2.2) * 0.28;
         outgoingLight += diffuseColor.rgb * uSSSColor * (wrap * 0.26 + back * 0.85 + edgeRim) * uSSSPower * (1.25 - uSSSThick * 0.5);
         #include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `${hasCustomKey ? prevKey.call(mat) + '|' : ''}bs-sss5-${color}-${power.toFixed(2)}-${thickness.toFixed(2)}`;
  sssMaterials.add(mat);
  return mat;
}

// High-level reusable PBR material constructors
export function createPBRMaterial(name, repeat = 1, opts = {}) {
  const s = getPBRSet(name, repeat);
  const {
    worldDetail = false,
    worldScale = 0.075,
    worldVar = 0.14,
    wetSupport = ['asphalt', 'wet_asphalt', 'stone', 'concrete', 'dirt', 'soil', 'rock', 'grass', 'sand', 'wood', 'planks', 'brick', 'roof'].includes(name),
    parallax = ['rock', 'stone', 'brick', 'concrete', 'asphalt', 'wet_asphalt', 'sand', 'bark'].includes(name),
    parallaxScale = name === 'rock' || name === 'brick' || name === 'stone' ? 0.028 : 0.016,
    weathering = ['concrete', 'stone', 'brick', 'rock', 'asphalt', 'rusty_metal'].includes(name),
    sss = null,
    useClearcoat = name === 'automotive_paint' || name === 'wet_asphalt',
    clearcoat = name === 'automotive_paint' ? 0.95 : name === 'wet_asphalt' ? 0.65 : 0,
    clearcoatRoughness = name === 'automotive_paint' ? 0.08 : 0.12,
    ...rest
  } = opts;

  const baseParams = {
    color: rest.color ?? '#ffffff',
    map: s.map,
    normalMap: s.normalMap,
    normalScale: rest.normalScale ?? s.normalScale.clone(),
    roughnessMap: s.roughnessMap,
    roughness: rest.roughness ?? 1.0,
    metalnessMap: s.metalnessMap || undefined,
    metalness: rest.metalness ?? (s.metalnessMap ? 1.0 : (name === 'metal' || name === 'chrome' || name === 'worn_chrome' ? 0.9 : 0)),
    aoMap: s.aoMap,
    aoMapIntensity: rest.aoMapIntensity ?? 0.62,
    envMapIntensity: rest.envMapIntensity ?? (name === 'chrome' || name === 'worn_chrome' || name === 'rusty_metal' ? 1.35 : 1.0),
    ...rest,
  };
  if (baseParams.flatShading) {
    baseParams.normalScale = baseParams.normalScale.clone().multiplyScalar(0.55);
  }
  const mat = useClearcoat || clearcoat > 0
    ? new THREE.MeshPhysicalMaterial({ ...baseParams, clearcoat, clearcoatRoughness })
    : new THREE.MeshStandardMaterial(baseParams);

  if (worldDetail || wetSupport || parallax || weathering) {
    applyWorldDetailShader(mat, {
      variation: worldDetail ? worldVar : 0.06,
      scale: worldScale,
      wetSupport,
      parallax,
      parallaxScale,
      weathering,
      heightMap: s.heightMap,
    });
  }
  if (sss) applySubsurfaceApprox(mat, sss);
  return mat;
}

export function makeGlassMat({ color = '#bfe0ff', frosted = false, opacity = 0.42, tint = null } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: tint || color,
    roughness: frosted ? 0.36 : 0.04,
    metalness: 0.1,
    transmission: frosted ? 0.45 : 0.68,
    ior: 1.5,
    thickness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: frosted ? 0.28 : 0.03,
    reflectivity: 0.95,
    transparent: true,
    opacity,
    envMapIntensity: 1.45,
    depthWrite: false,
  });
}

export function makeMetalMat(color = '#c5ccd4', { roughness = 0.24, brushed = true, rusty = false } = {}) {
  const key = rusty ? 'rusty_metal' : (brushed ? 'metal' : 'worn_chrome');
  const s = getPBRSet(key, 1);
  return new THREE.MeshPhysicalMaterial({
    color: rusty ? '#ffffff' : color,
    map: rusty ? s.map : null,
    metalness: s.metalnessMap ? 1.0 : 0.92,
    metalnessMap: s.metalnessMap || null,
    roughness: rusty ? 1.0 : roughness,
    roughnessMap: s.roughnessMap,
    normalMap: s.normalMap,
    normalScale: new THREE.Vector2(rusty ? 1.25 : 0.32, rusty ? 1.25 : 0.32),
    aoMap: s.aoMap,
    aoMapIntensity: rusty ? 0.72 : 0.35,
    clearcoat: rusty ? 0.06 : 0.22,
    clearcoatRoughness: rusty ? 0.48 : 0.16,
    envMapIntensity: 1.4,
  });
}

export function makeEmissiveMat(color = '#ffd27a', intensity = 1.6, { roughness = 0.32, baseColor = null } = {}) {
  return new THREE.MeshStandardMaterial({
    color: baseColor || color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness,
    metalness: 0,
  });
}

export function makeLeatherMat(color = '#5c3a21', repeat = 2) {
  return createPBRMaterial('leather', repeat, { color, roughness: 0.92, clearcoat: 0.14, clearcoatRoughness: 0.48 });
}

export function makeFabricMat(color = '#4a6fa5', repeat = 3, { sss = false } = {}) {
  const s = getPBRSet('fabric', repeat);
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughnessMap: s.roughnessMap,
    normalMap: s.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.96,
    metalness: 0,
    sheen: 0.44,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.45),
  });
  if (sss) applySubsurfaceApprox(mat, typeof sss === 'object' ? sss : { color, power: 0.65, thickness: 0.18 });
  return mat;
}

// Reusable surface decal factory (polygonOffset prevents z-fighting cleanly!)
export function createDecalMesh({ kind = 'mud', width = 2.0, depth = 2.0, opacity = 0.72, color = null, seed = 17 } = {}) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);

  const hash2 = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 19.3) * 43758.5453;
    return s - Math.floor(s);
  };

  if (kind === 'tire_track') {
    g.fillStyle = color || 'rgba(28, 24, 20, 0.62)';
    for (let y = 0; y < 256; y += 22) {
      g.fillRect(62, y, 42, 12);
      g.fillRect(152, y + 6, 42, 12);
    }
  } else if (kind === 'crack') {
    g.strokeStyle = color || 'rgba(24, 22, 20, 0.85)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(128, 128);
    for (let b = 0; b < 5; b++) {
      let x = 128, y = 128;
      let a = (b / 5) * Math.PI * 2 + hash2(b, seed) * 0.6;
      g.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        a += (hash2(b * 9 + s, seed) - 0.5) * 0.7;
        x += Math.cos(a) * 18;
        y += Math.sin(a) * 18;
        g.lineTo(x, y);
      }
    }
    g.stroke();
  } else if (kind === 'puddle') {
    const gr = g.createRadialGradient(128, 128, 18, 128, 128, 114);
    gr.addColorStop(0, 'rgba(30, 52, 74, 0.72)');
    gr.addColorStop(0.68, 'rgba(38, 62, 86, 0.45)');
    gr.addColorStop(1, 'rgba(38, 62, 86, 0)');
    g.fillStyle = gr;
    g.beginPath();
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const rad = 82 + (hash2(i, seed) - 0.5) * 32;
      const px = 128 + Math.cos(a) * rad;
      const py = 128 + Math.sin(a) * rad;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
  } else {
    // mud / dirt / stain splat
    const col = color || (kind === 'stain' ? 'rgba(42, 46, 40, 0.52)' : 'rgba(64, 44, 26, 0.74)');
    const gr = g.createRadialGradient(128, 128, 12, 128, 128, 112);
    gr.addColorStop(0, col);
    gr.addColorStop(0.7, col.replace(/[\d.]+\)$/, '0.35)'));
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    for (let i = 0; i < 16; i++) {
      const a = hash2(i, 1) * Math.PI * 2;
      const d = hash2(i, 2) * 58;
      const r = 18 + hash2(i, 3) * 44;
      g.beginPath();
      g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r, 0, Math.PI * 2);
      g.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const isPuddle = kind === 'puddle';
  const mat = isPuddle
    ? new THREE.MeshPhysicalMaterial({
        map: tex, color: '#9ab9d4', roughness: 0.04, metalness: 0.15,
        clearcoat: 1.0, clearcoatRoughness: 0.02, envMapIntensity: 1.8,
        transparent: true, opacity, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      })
    : new THREE.MeshStandardMaterial({
        map: tex, roughness: kind === 'mud' ? 0.58 : 0.92, metalness: 0,
        transparent: true, opacity, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });

  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.castShadow = false;
  m.renderOrder = 1;
  return m;
}

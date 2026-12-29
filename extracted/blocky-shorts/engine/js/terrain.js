// Procedural Terrain & Landscape Engine (v4 Upgrade).
// Multi-octave fBM, ridged multifractal mountain ridges, domain warping, erosion-like gullies,
// height + slope + curvature vertex blending (grass/soil/moss/rock/snow), distance LOD horizon ring,
// and deterministic sampleHeight(x, z) / sampleNormal(x, z) for grounding actors, trees, rocks & props.
import * as THREE from 'three';
import { fbm2, ridged2, warpFbm2, gully2, sstep } from './noise.js';
import { getPBRSet, applyWorldDetailShader } from './materials.js';
import { getQuality } from './quality.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// Named terrain presets returning exact height(x, z) and biome color palette
const BIOMES = {
  alpine: {
    height(x, z, seed) {
      const dist = Math.hypot(x, z);
      const valley = sstep(9, 44, dist); // flat-ish central stage/trail so actors stand comfortably
      const peakDir = sstep(-10, -85, z); // towering alpine amphitheater behind camera target (-Z)
      const r1 = ridged2(x * 0.011, z * 0.011, 6, seed);
      const r2 = ridged2(x * 0.026 + 4.1, z * 0.026 - 2.2, 4, seed + 17);
      const w = warpFbm2(x * 0.016, z * 0.016, 0.7, 4, seed + 41);
      const er = gully2(x * 0.018, z * 0.018, seed + 83);
      const base = (r1 * 28 + r2 * 8 + w * 6 - er * 3.8) * (0.28 + valley * 0.85) * (0.35 + peakDir * 1.15);
      // gentle walkable foreground roll
      const micro = fbm2(x * 0.045, z * 0.045, 3, seed + 9) * 0.9 * sstep(6, 22, dist);
      return base + micro;
    },
    low: [0.22, 0.34, 0.14],     // lush valley meadow grass
    mid: [0.34, 0.31, 0.22],     // alpine turf / soil
    rock: [0.36, 0.35, 0.34],    // stratified granite cliff
    rockDark: [0.21, 0.20, 0.20],
    snow: [0.88, 0.92, 0.97],    // crisp snow cap
    snowLine: 17.5,
    snowFade: 5.5,
    texName: 'rock',
    texRep: 26,
  },
  forest: {
    height(x, z, seed) {
      const dist = Math.hypot(x, z);
      const flat = sstep(4, 18, dist);
      const roll = warpFbm2(x * 0.022, z * 0.022, 0.55, 4, seed) * 5.8 * flat;
      const back = sstep(-16, -78, z) * (ridged2(x * 0.014, z * 0.014, 5, seed + 31) * 14 + 3);
      // carved dirt clearing/path running along X ~ 0
      const pathMask = 1.0 - sstep(2.4, 6.2, Math.abs(x - Math.sin(z * 0.06) * 3.2));
      return (roll + back) * (1.0 - pathMask * 0.72);
    },
    low: [0.16, 0.28, 0.11],
    mid: [0.26, 0.22, 0.14],
    rock: [0.31, 0.29, 0.26],
    rockDark: [0.19, 0.18, 0.16],
    snow: [0.82, 0.86, 0.90],
    snowLine: 99,
    snowFade: 8,
    texName: 'grass',
    texRep: 32,
  },
  lake: {
    height(x, z, seed) {
      // Lake basin centered around (0, -24) with flat southern shore around z = 6..18
      const lx = x / 28, lz = (z + 24) / 22;
      const lakeDist = Math.hypot(lx, lz);
      const basin = -3.8 * (1.0 - sstep(0.68, 1.18, lakeDist));
      const shoreNoise = fbm2(x * 0.05, z * 0.05, 3, seed) * 0.9 * sstep(0.5, 1.2, lakeDist);
      const mountains = sstep(-30, -92, z) * (ridged2(x * 0.012, z * 0.012, 6, seed + 51) * 34 + 6);
      const sideHills = sstep(22, 58, Math.abs(x)) * (fbm2(x * 0.02, z * 0.02, 4, seed + 17) * 8 + 4);
      const flatWalk = sstep(0, 12, Math.hypot(x, z - 6));
      return basin + (shoreNoise + mountains + sideHills) * Math.max(0.15, flatWalk);
    },
    low: [0.38, 0.33, 0.23],     // damp pebble shore
    mid: [0.19, 0.31, 0.13],     // grassy bank
    rock: [0.34, 0.33, 0.32],
    rockDark: [0.20, 0.19, 0.19],
    snow: [0.89, 0.93, 0.98],
    snowLine: 19.0,
    snowFade: 5.5,
    texName: 'soil',
    texRep: 28,
  },
  river: {
    height(x, z, seed) {
      const meander = Math.sin(z * 0.052 + 0.4) * 7.0;
      const distR = Math.abs(x - meander);
      const channel = -2.2 * (1.0 - sstep(4.2, 8.8, distR));
      const bank = sstep(8.2, 22, distR) * (fbm2(x * 0.032, z * 0.032, 4, seed) * 4.5 + 1.8);
      const back = sstep(-22, -90, z) * (ridged2(x * 0.013, z * 0.013, 5, seed + 23) * 24 + 4);
      return channel + bank + back;
    },
    low: [0.36, 0.32, 0.24],
    mid: [0.19, 0.33, 0.13],
    rock: [0.33, 0.32, 0.30],
    rockDark: [0.19, 0.18, 0.17],
    snow: [0.88, 0.92, 0.96],
    snowLine: 18,
    snowFade: 5,
    texName: 'grass',
    texRep: 30,
  },
  snow: {
    height(x, z, seed) {
      const dist = Math.hypot(x, z);
      const flat = sstep(7, 26, dist);
      const drift = fbm2(x * 0.035, z * 0.035, 3, seed) * 2.4 * flat;
      const ridges = sstep(-12, -88, z) * (ridged2(x * 0.012, z * 0.012, 6, seed + 61) * 32 + 6);
      const side = sstep(22, 72, Math.abs(x)) * (fbm2(x * 0.018, z * 0.018, 4, seed + 13) * 9 + 2);
      // slight pond depression at (-9, -10)
      const pd = Math.hypot((x + 9) / 7.5, (z + 10) / 6.0);
      const pond = -0.8 * (1 - sstep(0.65, 1.1, pd));
      return drift + ridges + side + pond;
    },
    low: [0.82, 0.88, 0.95],
    mid: [0.88, 0.92, 0.98],
    rock: [0.27, 0.29, 0.33],
    rockDark: [0.15, 0.16, 0.19],
    snow: [0.95, 0.97, 1.0],
    snowLine: -5.0,
    snowFade: 6.0,
    texName: 'snow',
    texRep: 24,
  },
  desert: {
    height(x, z, seed) {
      const dist = Math.hypot(x, z);
      const flat = sstep(6, 22, dist);
      // Wind-swept asymmetric sand dunes
      const warp = fbm2(x * 0.018, z * 0.018, 3, seed) * 1.4;
      const duneWave = 1.0 - Math.abs(Math.sin((x * 0.036 + z * 0.018 + warp) * 1.3));
      const dunes = Math.pow(duneWave, 1.4) * 5.2 * flat;
      // Distant sandstone mesas
      const mesaNoise = warpFbm2(x * 0.01, z * 0.01, 0.4, 4, seed + 77);
      const mesa = sstep(0.32, 0.42, mesaNoise) * sstep(-24, -76, z) * 18.0;
      const mesaTerrace = mesa > 0.1 ? Math.floor(mesa / 3.5) * 3.5 + (mesa % 3.5) * 0.35 : 0;
      return dunes + mesaTerrace;
    },
    low: [0.76, 0.59, 0.37],
    mid: [0.72, 0.49, 0.29],
    rock: [0.58, 0.33, 0.21],
    rockDark: [0.40, 0.22, 0.14],
    snow: [0.85, 0.68, 0.44],
    snowLine: 99,
    snowFade: 5,
    texName: 'sand',
    texRep: 28,
  },
};

export function createTerrain({
  biome = 'alpine',
  size = 240,
  segments = null,
  seed = 42,
  customHeight = null,
} = {}) {
  const B = BIOMES[biome] || BIOMES.alpine;
  const segs = segments ?? getQuality().terrainSegs ?? 96;
  const hFn = customHeight || ((x, z) => B.height(x, z, seed));

  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, hFn(x, z));
  }
  geo.computeVertexNormals();

  // Compute height + slope + curvature vertex colors for natural geological splatting
  const nrm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp(nrm.getY(i), 0, 1);
    const slope = 1.0 - ny; // 0 = flat, 1 = vertical cliff
    const n1 = fbm2(x * 0.08, z * 0.08, 3, seed + 211) * 0.5 + 0.5;
    const strata = Math.sin(y * 1.15 + n1 * 2.4) * 0.5 + 0.5;

    let rgb = mixRgb(B.low, B.mid, clamp(sstep(0.5, 8.0, y) * 0.65 + n1 * 0.35));

    // Rock exposure on steep slopes and higher altitudes
    const rockAmt = clamp(sstep(0.16, 0.42, slope) + sstep(B.snowLine - 6, B.snowLine + 2, y) * 0.38);
    const rockCol = mixRgb(B.rockDark, B.rock, strata * 0.65 + n1 * 0.35);
    rgb = mixRgb(rgb, rockCol, rockAmt);

    // Subtle moss tint on damp mid-altitude shaded patches
    if (biome === 'alpine' || biome === 'forest' || biome === 'lake' || biome === 'river') {
      const mossMask = sstep(0.55, 0.85, n1) * (1 - sstep(0.25, 0.48, slope)) * (1 - sstep(11, 18, y));
      rgb = mixRgb(rgb, [0.16, 0.27, 0.11], mossMask * 0.45);
    }

    // Snow accumulation favors flatter higher surfaces!
    const snowAlt = sstep(B.snowLine - B.snowFade * 0.5, B.snowLine + B.snowFade, y + (n1 - 0.5) * 3.0);
    const snowSlope = 1.0 - sstep(0.28, 0.55, slope);
    const snowAmt = clamp(snowAlt * snowSlope);
    rgb = mixRgb(rgb, B.snow, snowAmt);

    // Wet shoreline darkening right near water level y = 0 for lake/river
    if (biome === 'lake' || biome === 'river') {
      const wet = 1.0 - sstep(-0.2, 1.1, y);
      rgb = rgb.map((v) => v * lerp(1.0, 0.58, wet));
    }

    // Subtle ambient occlusion in valleys / crevices
    const ao = lerp(0.76, 1.04, clamp((y + 4) / 20)) * (1.0 - slope * 0.12);
    c.setRGB(clamp(rgb[0] * ao), clamp(rgb[1] * ao), clamp(rgb[2] * ao));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const pbr = getPBRSet(B.texName, B.texRep);
  const nrmStrength = (biome === 'snow' || biome === 'alpine') ? 0.24 : 0.62;
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    map: pbr.map,
    normalMap: (biome === 'snow' || biome === 'alpine') ? null : pbr.normalMap,
    normalScale: new THREE.Vector2(nrmStrength, nrmStrength),
    roughnessMap: (biome === 'snow' || biome === 'alpine') ? null : pbr.roughnessMap,
    roughness: biome === 'snow' ? 0.84 : 0.94,
    metalness: 0,
    aoMap: (biome === 'snow' || biome === 'alpine') ? null : pbr.aoMap,
    aoMapIntensity: 0.35,
  });
  // Blend vertex albedo cleanly against the surface texture luminance (avoid double-darkening!)
  mat.map = null;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTerWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vTerWPos;
         float tHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
         float tNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
           return mix(mix(tHash(i), tHash(i+vec2(1.,0.)), f.x), mix(tHash(i+vec2(0.,1.)), tHash(i+vec2(1.,1.)), f.x), f.y); }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float micro = tNoise(vTerWPos.xz * 0.42) * 0.5 + tNoise(vTerWPos.xz * 1.65) * 0.3 + tNoise(vTerWPos.xz * 4.8) * 0.2;
         diffuseColor.rgb *= mix(0.82, 1.18, micro);
         float macro = tNoise(vTerWPos.xz * 0.055);
         diffuseColor.rgb *= mix(0.90, 1.10, macro);`
      );
  };
  mat.customProgramCacheKey = () => `bs-terrain-${biome}`;
  applyWorldDetailShader(mat, { variation: 0.08, scale: 0.05, wetSupport: biome !== 'snow' });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true; // mountains naturally block directional sunlight!

  const sampleHeight = (x, z) => hFn(x, z);
  const sampleNormal = (x, z) => {
    const e = 0.5;
    const hL = hFn(x - e, z), hR = hFn(x + e, z);
    const hD = hFn(x, z - e), hU = hFn(x, z + e);
    return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
  };

  return { mesh, sampleHeight, sampleNormal, biome: B, mat };
}

// Panoramic LOD distant mountain ring — replaces the old stretched green spheres in hills()!
export function buildMountainHorizon({
  innerRadius = 115,
  outerRadius = 310,
  height = 46,
  seed = 13,
  tint = '#5a7360',
  rockTint = '#5c606a',
  snowTint = '#e4edf7',
  snowLine = 0.62,
  arcStart = 0,
  arcLength = Math.PI * 2,
} = {}) {
  const segR = Math.max(48, Math.round((getQuality().horizonSegs || 144) * (arcLength / (Math.PI * 2))));
  const segD = 10;
  const geo = new THREE.BufferGeometry();
  const pos = [], uvs = [], colors = [], idx = [];
  const cLow = new THREE.Color(tint);
  const cRock = new THREE.Color(rockTint);
  const cSnow = new THREE.Color(snowTint);
  const cTmp = new THREE.Color();

  for (let d = 0; d <= segD; d++) {
    const dt = d / segD;
    const r = lerp(innerRadius, outerRadius, dt);
    const env = Math.sin(dt * Math.PI); // rises from 0 at inner skirt to peak in middle, drops cleanly at outer edge
    for (let a = 0; a <= segR; a++) {
      const at = a / segR;
      const ang = arcStart + at * arcLength;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const ridge = ridged2(x * 0.0085, z * 0.0085, 5, seed);
      const sec = fbm2(x * 0.02, z * 0.02, 3, seed + 41) * 0.25 + 0.25;
      const y = -2.2 + Math.pow(ridge, 1.35) * height * Math.pow(env, 0.72) + sec * height * 0.28 * env;
      pos.push(x, y, z);
      uvs.push(at * 8, dt * 2);

      const hNorm = clamp((y + 1) / (height * 0.92));
      cTmp.copy(cLow).lerp(cRock, sstep(0.24, 0.56, hNorm));
      cTmp.lerp(cSnow, sstep(snowLine, snowLine + 0.2, hNorm + (ridge - 0.5) * 0.14));
      colors.push(cTmp.r, cTmp.g, cTmp.b);
    }
  }
  const stride = segR + 1;
  for (let d = 0; d < segD; d++) {
    for (let a = 0; a < segR; a++) {
      const i0 = d * stride + a;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  m.castShadow = false;
  return m;
}

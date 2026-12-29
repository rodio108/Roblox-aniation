// Dedicated Procedural Volumetric-Style Fire, Embers, Smoke & Flickering Light System (v5).
// 100% deterministic in absolute timestamp `t` (safe for parallel offline rendering).
// Replaces static orange plastic cones with animated multi-layer GLSL flames,
// rising embers/sparks, billowing smoke plume, shimmering heat halo, and flickering firelight.
import * as THREE from 'three';
import { rng, canvasTex } from './util.js';
import { createPBRMaterial } from './materials.js';
import { createSmokePlume } from './atmosphere.js';

function makeEmberTex() {
  return canvasTex(32, 32, (g, w, h) => {
    const q = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    q.addColorStop(0, 'rgba(255,255,220,1)');
    q.addColorStop(0.35, 'rgba(255,180,60,0.9)');
    q.addColorStop(0.75, 'rgba(255,70,15,0.35)');
    q.addColorStop(1, 'rgba(255,20,0,0)');
    g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
}

function makeFlameMaterial({ seed = 1, coreBoost = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uCoreBoost: { value: coreBoost },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime, uSeed;
      varying vec2 vUv;
      varying float vHeight;
      void main() {
        vUv = uv;
        vHeight = uv.y;
        vec3 p = position;
        // Organic rising flame sway & flicker (zero static cone!)
        float sway = sin(uTime * 6.5 + uv.y * 5.2 + uSeed * 3.1) * 0.14 * uv.y;
        float sway2 = cos(uTime * 9.2 - uv.y * 6.8 + uSeed * 1.7) * 0.08 * uv.y * uv.y;
        float taper = 1.0 - smoothstep(0.2, 1.0, uv.y) * 0.55;
        p.x = p.x * taper + sway + sway2;
        p.z = p.z * taper + sin(uTime * 7.8 + uv.y * 4.4 + uSeed) * 0.09 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime, uSeed, uCoreBoost;
      varying vec2 vUv;
      varying float vHeight;
      float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float fn(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(fh(i), fh(i+vec2(1.,0.)), f.x), mix(fh(i+vec2(0.,1.)), fh(i+vec2(1.,1.)), f.x), f.y);
      }
      float fbm(vec2 p){
        float a = 0.0, amp = 0.55;
        for (int i = 0; i < 4; i++) { a += fn(p) * amp; p = p * 2.07 + 1.3; amp *= 0.48; }
        return a;
      }
      void main() {
        float x = (vUv.x - 0.5) * 2.0;
        float y = vUv.y;
        vec2 np = vec2(x * 2.4 + uSeed, y * 3.2 - uTime * 3.8);
        float n = fbm(np);
        float n2 = fbm(np * 1.9 + vec2(-uTime * 1.2, -uTime * 2.5));
        float shape = (1.0 - abs(x) * (0.9 + y * 1.35)) - y * 0.55 + (n * 0.65 + n2 * 0.35 - 0.42) * 0.92;
        float alpha = smoothstep(0.06, 0.42, shape) * smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.75, 1.0, y));
        if (alpha < 0.01) discard;

        // Physically inspired blackbody gradient: white-yellow core -> amber -> deep crimson tips
        vec3 tipCol = vec3(0.95, 0.18, 0.03);
        vec3 midCol = vec3(1.55, 0.62, 0.08);
        vec3 coreCol = vec3(2.4, 1.95, 0.95) * uCoreBoost;
        float temp = clamp(shape * 1.35 + (1.0 - y) * 0.45, 0.0, 1.0);
        vec3 col = mix(tipCol, midCol, smoothstep(0.15, 0.52, temp));
        col = mix(col, coreCol, smoothstep(0.62, 0.92, temp));
        gl_FragColor = vec4(col * alpha, alpha * 0.92);
      }
    `,
  });
}

export function createFireEffect({
  scale = 1.0,
  seed = 17,
  intensity = 14.0,
  withLogs = true,
  withLight = true,
  smokeCount = 12,
  emberCount = 26,
  lightDistance = 18,
} = {}) {
  const g = new THREE.Group();
  const r = rng(seed);

  // Optional charred logs & stone fire ring
  if (withLogs) {
    const logMat = createPBRMaterial('bark', 1, { color: '#4a3020', roughness: 0.95 });
    const stoneMat = createPBRMaterial('rock', 1, { color: '#787570' });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.14 * scale, 1.45 * scale, 8), logMat);
      log.position.set(Math.cos(a) * 0.22 * scale, 0.14 * scale, Math.sin(a) * 0.22 * scale);
      log.rotation.z = Math.PI * 0.42;
      log.rotation.y = a;
      log.castShadow = true; log.receiveShadow = true;
      g.add(log);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry((0.2 + r() * 0.08) * scale, 1), stoneMat);
      st.position.set(Math.cos(a) * 0.88 * scale, 0.12 * scale, Math.sin(a) * 0.88 * scale);
      st.scale.set(1.2, 0.65, 1.0);
      st.castShadow = true; st.receiveShadow = true;
      g.add(st);
    }
    // Glowing hot coal bed underneath flames
    const coalGeo = new THREE.CylinderGeometry(0.58 * scale, 0.68 * scale, 0.14 * scale, 16);
    const coalMat = new THREE.MeshStandardMaterial({
      color: '#1b110d', emissive: '#ff4e10', emissiveIntensity: 1.5, roughness: 0.92,
    });
    const coals = new THREE.Mesh(coalGeo, coalMat);
    coals.position.y = 0.07 * scale;
    g.add(coals);
  }

  // Crossed multi-layered flame planes for rich 360-degree volumetric depth
  const flameMats = [];
  const planes = [
    { w: 1.55, h: 2.35, ry: 0, s: seed + 1.1, cb: 1.1 },
    { w: 1.45, h: 2.2, ry: Math.PI / 3, s: seed + 3.7, cb: 1.0 },
    { w: 1.45, h: 2.15, ry: -Math.PI / 3, s: seed + 6.3, cb: 0.95 },
    { w: 0.95, h: 1.55, ry: Math.PI / 6, s: seed + 9.2, cb: 1.35 },
  ];
  for (const pl of planes) {
    const fm = makeFlameMaterial({ seed: pl.s, coreBoost: pl.cb });
    const geo = new THREE.PlaneGeometry(pl.w * scale, pl.h * scale, 8, 12);
    geo.translate(0, pl.h * 0.45 * scale, 0);
    const m = new THREE.Mesh(geo, fm);
    m.rotation.y = pl.ry;
    m.renderOrder = 4;
    g.add(m);
    flameMats.push(fm);
  }

  // Shimmering heat-glow halo
  const haloTex = makeEmberTex();
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex, color: '#ff8a34', transparent: true, opacity: 0.34,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.y = 0.85 * scale;
  halo.scale.set(2.8 * scale, 3.0 * scale, 1);
  g.add(halo);

  // Rising deterministic embers / sparks
  const eGeo = new THREE.BufferGeometry();
  const ePos = new Float32Array(emberCount * 3);
  const eSeed = [];
  for (let i = 0; i < emberCount; i++) {
    eSeed.push({
      ang: r() * Math.PI * 2,
      rad: (0.1 + r() * 0.55) * scale,
      sp: 0.65 + r() * 0.85,
      ph: r(),
      sw: r() * 6.28,
    });
  }
  eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const eMat = new THREE.PointsMaterial({
    size: 0.16 * scale, map: haloTex, color: '#ffd066',
    transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const embers = new THREE.Points(eGeo, eMat);
  g.add(embers);

  // Rising billowing smoke plume
  const smoke = smokeCount > 0 ? createSmokePlume({
    pos: [0, 1.55 * scale, 0], count: smokeCount, height: 6.2,
    color: '#9aa0a8', seed: seed + 41, scale: 0.62 * scale,
  }) : null;
  if (smoke) g.add(smoke.obj);

  // Flickering PointLight illuminating surrounding rocks, logs, and actors
  const light = withLight ? new THREE.PointLight('#ff8f3a', intensity, lightDistance * scale, 1.6) : null;
  if (light) {
    light.position.set(0, 1.2 * scale, 0);
    light.castShadow = false;
    g.add(light);
  }

  const update = (t) => {
    for (const fm of flameMats) fm.uniforms.uTime.value = t;
    const flick = 0.86 + 0.1 * Math.sin(t * 14.3 + seed) + 0.06 * Math.cos(t * 23.1 + seed * 2);
    haloMat.opacity = 0.28 + 0.08 * flick;
    halo.scale.set(2.7 * scale * (0.95 + 0.08 * flick), 2.9 * scale * (0.94 + 0.12 * flick), 1);
    if (light) {
      light.intensity = intensity * flick;
      light.position.x = Math.sin(t * 11.7 + seed) * 0.09 * scale;
      light.position.y = (1.18 + Math.cos(t * 15.2 + seed) * 0.07) * scale;
    }
    const arr = eGeo.attributes.position.array;
    for (let i = 0; i < emberCount; i++) {
      const s = eSeed[i];
      const k = (t * 0.55 * s.sp + s.ph) % 1;
      const rad = s.rad * (0.4 + k * 1.45);
      arr[i * 3] = Math.cos(s.ang + k * 2.5) * rad + Math.sin(t * 2.8 + s.sw) * 0.22 * scale;
      arr[i * 3 + 1] = (0.35 + k * 4.4) * scale;
      arr[i * 3 + 2] = Math.sin(s.ang + k * 2.5) * rad + Math.cos(t * 2.4 + s.sw) * 0.2 * scale;
    }
    eGeo.attributes.position.needsUpdate = true;
    smoke?.update(t);
  };

  update(0);
  return { obj: g, light, update };
}

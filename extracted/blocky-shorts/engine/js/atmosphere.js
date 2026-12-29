// Deterministic Atmospheric & Particle Effects System (v5 Permanent Upgrade).
// Provides height-based mist sheets, volumetric drifting dust clouds with sun-scatter tint,
// rain streaks, storms, drifting snow, golden pollen, warm sunlit dust motes, pulsing fireflies,
// billowing smoke/steam plumes, rising embers, confetti, and falling autumn leaves.
// 100% deterministic in absolute time `t`.
import * as THREE from 'three';
import { rng, canvasTex } from './util.js';
import { getQuality } from './quality.js';

function makeSoftCircleTex() {
  return canvasTex(64, 64, (g, w, h) => {
    const q = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    q.addColorStop(0, 'rgba(255,255,255,1)');
    q.addColorStop(0.35, 'rgba(255,255,255,0.68)');
    q.addColorStop(0.75, 'rgba(255,255,255,0.18)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
}

function makeMistTex() {
  return canvasTex(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(404);
    for (let i = 0; i < 16; i++) {
      const cx = w * (0.18 + r() * 0.64);
      const cy = h * (0.35 + r() * 0.35);
      const rx = 45 + r() * 68;
      const ry = 22 + r() * 34;
      const q = g.createRadialGradient(cx, cy, 4, cx, cy, rx);
      q.addColorStop(0, `rgba(255,255,255,${0.14 + r() * 0.14})`);
      q.addColorStop(1, 'rgba(255,255,255,0)');
      g.save();
      g.translate(cx, cy);
      g.scale(1, ry / rx);
      g.fillStyle = q;
      g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  });
}

export function createAtmosphereSystem(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const items = {};
  const softTex = makeSoftCircleTex();
  const mistTex = makeMistTex();

  // Layered height-based ground mist sheets
  const mistGroup = new THREE.Group();
  mistGroup.visible = false;
  const mistMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    color: '#dceaff',
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistSheets = [];
  const mr = rng(707);
  for (let i = 0; i < 9; i++) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(46 + mr() * 28, 9.0 + mr() * 5.0), mistMat);
    const sx = (mr() - 0.5) * 48;
    const sz = -6 - mr() * 54;
    const sy = 1.6 + mr() * 3.2;
    plane.position.set(sx, sy, sz);
    plane.rotation.y = (mr() - 0.5) * 0.48;
    mistGroup.add(plane);
    mistSheets.push({ plane, sx, sy, sz, sp: 0.4 + mr() * 0.65, ph: mr() * 6.28 });
  }
  group.add(mistGroup);

  // Volumetric wind-driven dust clouds (for deserts, cliffs, dusty atmospheres)
  const dustCloudGroup = new THREE.Group();
  dustCloudGroup.visible = false;
  const dustCloudMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    color: '#e6be8c',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dustClouds = [];
  const dr = rng(909);
  for (let i = 0; i < 10; i++) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(34 + dr() * 26, 7.5 + dr() * 6.5), dustCloudMat);
    const sx = (dr() - 0.5) * 58;
    const sz = -8 - dr() * 44;
    const sy = 2.0 + dr() * 6.5;
    plane.position.set(sx, sy, sz);
    plane.rotation.y = (dr() - 0.5) * 0.35;
    dustCloudGroup.add(plane);
    dustClouds.push({ plane, sx, sy, sz, sp: 1.6 + dr() * 1.4, ph: dr() * 6.28 });
  }
  group.add(dustCloudGroup);

  function getParticleSystem(kind) {
    if (items[kind]) return items[kind];
    const scale = getQuality().particlesScale || 1.0;
    const r = rng(kind.length * 1337 + 91);
    const baseN = {
      rain: 560, storm: 880, snow: 380, confetti: 240,
      embers: 170, dust: 180, pollen: 130, fireflies: 60,
      leaves: 95, smoke: 36, steam: 28,
    }[kind] || 120;
    const N = Math.max(18, Math.round(baseN * scale));

    if (kind === 'rain' || kind === 'storm') {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(N * 6);
      const seed = [];
      const windX = kind === 'storm' ? -2.8 : -0.7;
      const len = kind === 'storm' ? 1.85 : 1.3;
      for (let i = 0; i < N; i++) {
        seed.push({ sx: (r() - 0.5) * 48, sy: r() * 26, sz: (r() - 0.5) * 48, sp: 0.8 + r() * 0.55, windX, len });
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({
        color: kind === 'storm' ? '#bfd8f2' : '#cbe2ff',
        transparent: true,
        opacity: kind === 'storm' ? 0.56 : 0.44,
        depthWrite: false,
      });
      const lines = new THREE.LineSegments(geo, mat);
      lines.visible = false;
      group.add(lines);
      items[kind] = { obj: lines, geo, seed, kind, isLine: true };
      return items[kind];
    }

    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const seed = [];
    const confettiPal = ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9f1c'].map(c => new THREE.Color(c));
    const leafPal = ['#d97706', '#b45309', '#c2410c', '#eab308', '#9a3412'].map(c => new THREE.Color(c));
    for (let i = 0; i < N; i++) {
      const sx = (r() - 0.5) * (kind === 'fireflies' ? 34 : 44);
      const sy = kind === 'fireflies' ? (0.8 + r() * 5.2) : r() * 22;
      const sz = (r() - 0.5) * (kind === 'fireflies' ? 34 : 44);
      seed.push({ sx, sy, sz, sp: 0.65 + r() * 0.7, ph: r() * Math.PI * 2 });
      pos[i * 3] = sx; pos[i * 3 + 1] = sy; pos[i * 3 + 2] = sz;
      const c = kind === 'confetti' ? confettiPal[i % confettiPal.length]
        : kind === 'leaves' ? leafPal[i % leafPal.length]
        : kind === 'embers' ? new THREE.Color(r() < 0.5 ? '#ff7b29' : '#ffd166')
        : kind === 'fireflies' ? new THREE.Color(r() < 0.6 ? '#ffe875' : '#a8ff78')
        : kind === 'pollen' ? new THREE.Color('#fff2b2')
        : kind === 'dust' ? new THREE.Color('#f2d0a2')
        : new THREE.Color('#ffffff');
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: kind === 'snow' ? 0.3 : kind === 'confetti' ? 0.42 : kind === 'leaves' ? 0.48 : kind === 'fireflies' ? 0.34 : kind === 'embers' ? 0.28 : 0.24,
      vertexColors: true,
      map: softTex,
      transparent: true,
      opacity: kind === 'dust' ? 0.48 : kind === 'pollen' ? 0.58 : kind === 'fireflies' ? 0.92 : 0.88,
      depthWrite: false,
      blending: (kind === 'fireflies' || kind === 'embers') ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    group.add(pts);
    items[kind] = { obj: pts, geo, seed, kind, mat };
    return items[kind];
  }

  function update({
    kind, t, center,
    mistDensity = 0, mistColor = '#dceaff', mistHeight = 2.0,
    volumetricDust = false, dustColor = '#e8c494',
    enabled = true,
  }) {
    for (const it of Object.values(items)) it.obj.visible = false;
    if (!enabled) {
      mistGroup.visible = false;
      dustCloudGroup.visible = false;
      return;
    }

    if (mistDensity > 0.01 && getQuality().fogMist) {
      mistGroup.visible = true;
      mistMat.color.set(mistColor);
      mistMat.opacity = Math.min(0.42, mistDensity * 0.44);
      for (const ms of mistSheets) {
        ms.plane.position.x = ms.sx + Math.sin(t * 0.14 * ms.sp + ms.ph) * 6.5;
        ms.plane.position.y = mistHeight + ms.sy * 0.42 + Math.cos(t * 0.18 + ms.ph) * 0.38;
      }
    } else {
      mistGroup.visible = false;
    }

    if (volumetricDust && getQuality().volumetricDust) {
      dustCloudGroup.visible = true;
      dustCloudMat.color.set(dustColor);
      dustCloudMat.opacity = 0.22;
      for (const dc of dustClouds) {
        dc.plane.position.x = ((dc.sx + t * dc.sp + 40) % 80) - 40;
        dc.plane.position.y = dc.sy + Math.sin(t * 0.32 + dc.ph) * 0.55;
      }
    } else {
      dustCloudGroup.visible = false;
    }

    if (!kind || kind === 'none' || kind === 'clear' || kind === 'cloudy' || kind === 'foggy' || kind === 'windy' || kind === 'dusty') {
      if (kind !== 'dusty') return;
      kind = 'dust';
    }
    if (!['rain', 'storm', 'snow', 'confetti', 'dust', 'embers', 'pollen', 'fireflies', 'leaves'].includes(kind)) return;

    const it = getParticleSystem(kind);
    it.obj.visible = true;
    it.obj.position.set(center.x, 0, center.z);
    const arr = it.geo.attributes.position.array;

    if (it.isLine) {
      const fallSpeed = kind === 'storm' ? 34 : 26;
      it.seed.forEach((s, i) => {
        const y = 26 - ((t * fallSpeed * s.sp + s.sy) % 26);
        const x = s.sx + ((t * s.windX * 3.5 + s.sy) % 48 + 48) % 48 - 24;
        const idx = i * 6;
        arr[idx] = x; arr[idx + 1] = y; arr[idx + 2] = s.sz;
        arr[idx + 3] = x - s.windX * 0.08 * s.len;
        arr[idx + 4] = y + s.len;
        arr[idx + 5] = s.sz;
      });
      it.geo.attributes.position.needsUpdate = true;
      return;
    }

    if (kind === 'fireflies') it.mat.opacity = 0.65 + 0.3 * Math.sin(t * 3.2);

    it.seed.forEach((s, i) => {
      let x = s.sx, y = s.sy, z = s.sz;
      if (kind === 'snow') {
        y = 22 - ((t * 2.1 * s.sp + s.sy) % 22);
        x += Math.sin(t * 1.2 + s.ph) * 1.3;
        z += Math.cos(t * 0.95 + s.ph) * 0.9;
      } else if (kind === 'confetti') {
        y = 22 - ((t * 3.8 * s.sp + s.sy) % 22);
        x += Math.sin(t * 3.1 + s.ph) * 1.5;
        z += Math.cos(t * 2.6 + s.ph) * 1.2;
      } else if (kind === 'leaves') {
        y = 18 - ((t * 1.9 * s.sp + s.sy) % 18);
        x += Math.sin(t * 1.8 + s.ph) * 2.4 + t * 0.55;
        x = ((x + 22) % 44 + 44) % 44 - 22;
        z += Math.cos(t * 1.4 + s.ph) * 1.2;
      } else if (kind === 'embers') {
        y = ((t * 2.6 * s.sp + s.sy) % 18);
        x += Math.sin(t * 2.1 + s.ph) * 1.1;
      } else if (kind === 'fireflies') {
        y = s.sy + Math.sin(t * 1.6 * s.sp + s.ph) * 0.65;
        x = s.sx + Math.sin(t * 0.7 + s.ph * 1.3) * 1.8;
        z = s.sz + Math.cos(t * 0.6 + s.ph) * 1.8;
      } else if (kind === 'pollen') {
        y = 0.8 + ((s.sy + Math.sin(t * 0.6 + s.ph) * 1.8) % 11);
        x += Math.sin(t * 0.5 + s.ph) * 1.8;
        z += Math.cos(t * 0.4 + s.ph) * 1.4;
      } else { // wind-driven dust
        y = 0.6 + ((s.sy + Math.sin(t * 0.55 + s.ph) * 1.3) % 12);
        x = ((s.sx + t * 2.2 * s.sp + 22) % 44) - 22;
        z += Math.cos(t * 0.45 + s.ph) * 0.8;
      }
      arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
    });
    it.geo.attributes.position.needsUpdate = true;
  }

  return { group, mistGroup, dustCloudGroup, update };
}

// Reusable deterministic chimney / campfire smoke plume prop helper
export function createSmokePlume({ pos = [0, 0, 0], count = 16, height = 9, color = '#cfd6de', seed = 11, scale = 1 } = {}) {
  const g = new THREE.Group();
  g.position.set(...pos);
  const tex = makeSoftCircleTex();
  const r = rng(seed);
  const puffs = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    g.add(sp);
    puffs.push({ sp, off: i / count, sway: r() * 6.28, sz: (0.7 + r() * 0.6) * scale });
  }
  const update = (t) => {
    for (const p of puffs) {
      const k = (t * 0.14 + p.off) % 1;
      p.sp.position.set(
        Math.sin(t * 0.7 + p.sway + k * 3.5) * (0.25 + k * 1.6) * scale + k * 1.1 * scale,
        k * height * scale,
        Math.cos(t * 0.5 + p.sway) * 0.4 * k * scale
      );
      const s = p.sz * (0.6 + k * 2.8);
      p.sp.scale.set(s, s, 1);
      p.sp.material.opacity = Math.sin(k * Math.PI) * 0.32;
    }
  };
  return { obj: g, update };
}

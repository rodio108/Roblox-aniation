// New Cinematic Reusable Environment Sets (v4 Upgrade).
// Exported into SETS in sets.js: mountain, forest, lake, river, village, snow, desert, city.
// Every set is deterministic, supports mood/time-of-day switching, exposes sampleHeight(x,z)
// when built on displaced terrain, and exposes waters[] for planar reflection updates.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, PM, pbrMat, mesh, box, cyl, sph, rng, canvasTex } from './util.js';
import {
  createPBRMaterial, makeEmissiveMat, makeGlassMat, makeMetalMat,
  applySubsurfaceApprox, computeTangentsSafe, createDecalMesh,
} from './materials.js';
import { createTerrain, buildMountainHorizon } from './terrain.js';
import { createWaterSurface, applyWaterCaustics } from './water.js';
import {
  createDetailedTree, createDetailedPine, createDetailedBush,
  createFallenLog, createRockGeo, scatterGrass, scatterRocks, scatterFlowers,
} from './vegetation.js';
import { createSmokePlume } from './atmosphere.js';
import { createFireEffect } from './fire.js';
import { getQuality } from './quality.js';

function lampGlowSprite() {
  const tex = canvasTex(64, 64, (g, w, h) => {
    const q = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    q.addColorStop(0, 'rgba(255,220,150,0.85)');
    q.addColorStop(0.35, 'rgba(255,180,95,0.28)');
    q.addColorStop(1, 'rgba(255,160,60,0)');
    g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
  return new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
}

function addLanternPost(parent, x, y, z, lights) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  cyl(0.08, 0.13, 4.4, makeMetalMat('#282d33', { roughness: 0.4 }), 0, 2.2, 0, g, 10);
  box(0.55, 0.1, 0.55, makeMetalMat('#20242a', { roughness: 0.45 }), 0, 4.4, 0, g);
  const bm = makeEmissiveMat('#ffd27a', 0.35, { baseColor: '#fff2cc' });
  const bulb = sph(0.24, bm, 0, 4.18, 0, g, 12);
  bulb.castShadow = false;
  const halo = new THREE.Sprite(lampGlowSprite());
  halo.position.set(0, 4.18, 0);
  halo.scale.set(2.4, 2.4, 1);
  halo.visible = false;
  g.add(halo);
  const L = new THREE.PointLight('#ffc878', 0, 22, 1.45);
  L.position.set(0, 4.1, 0);
  g.add(L);
  lights.push({ L, bm, halo });
}

function updateLanterns(lights, mood) {
  const isNight = mood === 'night';
  const isWarm = mood === 'sunset';
  for (const { L, bm, halo } of lights) {
    L.intensity = isNight ? 18 : isWarm ? 5.5 : 0;
    bm.emissiveIntensity = isNight ? 2.4 : isWarm ? 1.25 : 0.25;
    halo.visible = isNight || isWarm;
  }
}

function buildCottage(g, x, y, z, yaw, { wallCol = '#e6d8be', roofCol = '#7c3f2e', seed = 1, snowy = false } = {}) {
  const r = rng(seed);
  const h = new THREE.Group();
  h.position.set(x, y, z);
  h.rotation.y = yaw;
  g.add(h);

  const W = 6.2 + r() * 1.4;
  const H = 4.2 + r() * 0.9;
  const D = 5.4 + r() * 0.8;

  // Stone foundation plinth
  box(W + 0.35, 0.7, D + 0.35, createPBRMaterial('stone', 2, { color: '#9c9a92' }), 0, 0.35, 0, h);
  // Textured plaster/stone walls
  box(W, H, D, createPBRMaterial('stone', 3, { color: wallCol }), 0, 0.7 + H / 2, 0, h);
  // Timber corner beams
  const beamMat = createPBRMaterial('wood', 1, { color: '#4c321e' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(0.28, H + 0.1, 0.28, beamMat, sx * (W / 2 - 0.05), 0.7 + H / 2, sz * (D / 2 - 0.05), h);
  }
  // Gabled tiled roof
  const rfMat = createPBRMaterial(snowy ? 'snow' : 'roof', 3, { color: snowy ? '#eef4fb' : roofCol });
  const rH = 2.6;
  const slopeLen = Math.hypot(D * 0.56, rH);
  const slopeAng = Math.atan2(rH, D * 0.56);
  for (const s of [-1, 1]) {
    const slab = box(W + 0.85, 0.26, slopeLen, rfMat, 0, 0.7 + H + rH * 0.48, s * (D * 0.28), h);
    slab.rotation.x = s * slopeAng;
  }
  // Chimney
  const chX = W * 0.28;
  const chY = 0.7 + H + rH * 0.8;
  box(0.95, 2.2, 0.95, createPBRMaterial('brick', 1, { color: '#8f6b58' }), chX, chY, -D * 0.18, h);
  // Door with frame & threshold step
  const doorZ = D / 2 + 0.05;
  box(1.5, 2.45, 0.14, createPBRMaterial('wood', 1, { color: '#5c3820' }), -W * 0.22, 1.9, doorZ, h);
  box(1.75, 0.16, 0.24, beamMat, -W * 0.22, 3.16, doorZ + 0.02, h);
  box(1.9, 0.35, 0.75, createPBRMaterial('stone', 1), -W * 0.22, 0.18, doorZ + 0.32, h);
  sph(0.08, makeMetalMat('#d4af37', { roughness: 0.22 }), -W * 0.22 + 0.48, 1.82, doorZ + 0.12, h, 8);

  // Recessed emissive windows with muntin mullions
  const wins = [];
  for (const wx of [W * 0.18, W * 0.34]) {
    if (wx > W * 0.38) continue;
    const wm = makeEmissiveMat('#ffbe64', 0.08, { baseColor: '#7f9fc2', roughness: 0.14 });
    const pane = mesh(new THREE.PlaneGeometry(1.15, 1.25), wm, false, false);
    pane.position.set(wx, 0.7 + H * 0.56, D / 2 + 0.03);
    h.add(pane);
    wins.push(wm);
    // Window frame + crossbars
    box(1.36, 0.12, 0.16, beamMat, wx, 0.7 + H * 0.56 - 0.68, D / 2 + 0.07, h);
    box(1.36, 0.1, 0.14, beamMat, wx, 0.7 + H * 0.56 + 0.66, D / 2 + 0.06, h);
    box(0.08, 1.26, 0.12, beamMat, wx, 0.7 + H * 0.56, D / 2 + 0.06, h);
    box(1.16, 0.08, 0.12, beamMat, wx, 0.7 + H * 0.56, D / 2 + 0.06, h);
  }
  // Chimney smoke plume positioned in world-local space
  const smokePos = new THREE.Vector3(chX, chY + 1.35, -D * 0.18);
  smokePos.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const smoke = createSmokePlume({ pos: [x + smokePos.x, y + smokePos.y, z + smokePos.z], count: 14, height: 8.5, seed: seed + 19, scale: 0.9 });
  g.add(smoke.obj);

  return { wins, smoke };
}

export const NEW_SETS = {
  // 1. Alpine Mountain Valley
  mountain(opts = {}) {
    const g = new THREE.Group();
    const season = opts.season || 'summer';
    const ter = createTerrain({ biome: 'alpine', size: 220, seed: 42 });
    g.add(ter.mesh);
    const sh = ter.sampleHeight;
    g.add(buildMountainHorizon({ innerRadius: 96, outerRadius: 270, height: 74, seed: 91, tint: '#4e6352', rockTint: '#595f6b', snowLine: 0.48 }));

    // Subtle dirt/gravel alpine trail curving into the valley
    const trail = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 36, 8, 24),
      createPBRMaterial('soil', 4, { color: '#9c8b72', worldDetail: true })
    );
    trail.rotation.x = -Math.PI / 2;
    const tp = trail.geometry.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const tx = tp.getX(i), tz = tp.getY(i) * -1;
      tp.setX(i, tx + Math.sin(tz * 0.14) * 2.2);
      tp.setZ(i, sh(tp.getX(i), tz) + 0.05);
    }
    trail.geometry.computeVertexNormals();
    trail.receiveShadow = true;
    g.add(trail);

    // Alpine pines clustered naturally on mid-slopes avoiding central camera sightline
    const r = rng(121);
    const treeMax = Math.round((getQuality().treeCount || 34) * 0.8);
    for (let i = 0; i < treeMax; i++) {
      const x = (r() - 0.5) * 95;
      const z = -8 - r() * 68;
      if (Math.abs(x) < 7 && z > -22) continue;
      const y = sh(x, z);
      if (y > 14.5) continue;
      g.add(createDetailedPine(x, z, 0.9 + r() * 0.85, { y, season, snowy: y > 10.5 || season === 'winter', seed: i * 13 }));
    }

    scatterRocks({
      parent: g, area: 80, seed: 202, sampleHeight: sh,
      scaleRange: [0.4, 2.2],
      excludeFn: (x, z) => Math.abs(x) < 3.6 && z > -8 && z < 16,
    });
    scatterGrass({
      parent: g, area: 56, seed: 303, season, sampleHeight: sh,
      excludeFn: (x, z, y) => y > 10 || (Math.abs(x) < 2.2 && z > -6 && z < 14),
    });
    scatterFlowers({
      parent: g, count: 65, area: 38, seed: 404, season, sampleHeight: sh,
      excludeFn: (x, z, y) => y > 8 || (Math.abs(x) < 2.4 && z > -6 && z < 14),
    });

    return {
      group: g, interior: false, sampleHeight: sh, waters: [],
      spots: {
        center: { pos: [0, sh(0, 6), 6] },
        trail: { pos: [0, sh(0, 2), 2] },
        overlook: { pos: [-5, sh(-5, -2), -2], yaw: 18 },
        peak: { pos: [12, sh(12, -24), -24] },
        left: { pos: [-6, sh(-6, 6), 6], yaw: 20 },
        right: { pos: [6, sh(6, 6), 6], yaw: -20 },
      },
      walkZone: { x: [-12, 12], z: [-4, 10] },
      crowd: { center: [0, sh(0, 14), 14], yaw: 180 },
      setMood() {},
    };
  },

  // 2. Dense Layered Forest
  forest(opts = {}) {
    const g = new THREE.Group();
    const season = opts.season || 'summer';
    const ter = createTerrain({ biome: 'forest', size: 180, seed: 77 });
    g.add(ter.mesh);
    const sh = ter.sampleHeight;
    g.add(buildMountainHorizon({ innerRadius: 88, outerRadius: 230, height: 34, seed: 55, tint: '#304731', rockTint: '#48524b', snowLine: 1.2 }));

    const r = rng(333);
    const treeCount = getQuality().treeCount || 36;
    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (5.2 + r() * 34);
      const z = 12 - r() * 64;
      const y = sh(x, z);
      const sc = 0.95 + r() * 0.7;
      g.add(r() < 0.58
        ? createDetailedPine(x, z, sc, { y, season, seed: i * 17 })
        : createDetailedTree(x, z, sc * 1.05, { y, season, seed: i * 19 })
      );
    }
    // Understory bushes
    for (let i = 0; i < 18; i++) {
      const x = (r() < 0.5 ? -1 : 1) * (4.2 + r() * 20);
      const z = 8 - r() * 44;
      g.add(createDetailedBush(x, z, 0.9 + r() * 0.65, { y: sh(x, z), color: season === 'autumn' ? '#9e6224' : '#2f6e28', seed: i * 23 }));
    }
    // Fallen mossy logs framing foreground & midground
    g.add(createFallenLog(-5.6, 2.5, 0.4, sh(-5.6, 2.5)));
    g.add(createFallenLog(6.8, -6.5, -0.55, sh(6.8, -6.5)));

    scatterRocks({ parent: g, area: 60, seed: 411, sampleHeight: sh, tint: '#6f7368', scaleRange: [0.3, 1.35], excludeFn: (x, z) => Math.abs(x) < 3.4 });
    scatterGrass({ parent: g, area: 64, seed: 419, season, sampleHeight: sh, excludeFn: (x) => Math.abs(x) < 2.2 });
    scatterFlowers({ parent: g, count: 80, area: 42, seed: 421, season, sampleHeight: sh, excludeFn: (x) => Math.abs(x) < 2.8 });

    return {
      group: g, interior: false, sampleHeight: sh, waters: [],
      spots: {
        center: { pos: [0, sh(0, 6), 6] },
        path: { pos: [0, sh(0, 1), 1] },
        clearing: { pos: [-1, sh(-1, -6), -6] },
        log: { pos: [-5.4, sh(-5.4, 2.8), 2.8], seat: 0.75, yaw: 60 },
        left: { pos: [-3.5, sh(-3.5, 5), 5], yaw: 20 },
        right: { pos: [3.5, sh(3.5, 5), 5], yaw: -20 },
      },
      walkZone: { x: [-4, 4], z: [-10, 8] },
      crowd: { center: [0, sh(0, 12), 12], yaw: 180 },
      setMood() {},
    };
  },

  // 3. Reflective Mountain Lake
  lake(opts = {}) {
    const g = new THREE.Group();
    const season = opts.season || 'summer';
    const ter = createTerrain({ biome: 'lake', size: 220, seed: 58 });
    g.add(ter.mesh);
    const sh = ter.sampleHeight;
    g.add(buildMountainHorizon({ innerRadius: 105, outerRadius: 270, height: 68, seed: 109, tint: '#465e54', rockTint: '#59606c', snowLine: 0.52 }));

    const water = createWaterSurface({
      mode: 'lake', width: 72, depth: 56, y: -0.15,
      shallowColor: '#489ba6', deepColor: '#0c2f4a', foamAmount: 0.3,
    });
    water.mesh.position.set(0, -0.15, -24);
    g.add(water.mesh);

    // Wooden lakeside pier / dock reaching over reflective water
    const dock = new THREE.Group();
    const plankMat = createPBRMaterial('planks', 2, { color: '#9c7856' });
    const postMat = createPBRMaterial('wood', 1, { color: '#6b4e34' });
    box(3.4, 0.22, 13.5, plankMat, 0, 0.55, -2.5, dock);
    for (const sx of [-1.45, 1.45]) for (const pz of [-8.4, -4.5, -0.5, 3.2]) {
      cyl(0.16, 0.19, 2.2, postMat, sx, -0.1, pz, dock, 10);
      cyl(0.14, 0.16, 1.15, postMat, sx, 1.1, pz, dock, 10);
    }
    g.add(dock);

    const r = rng(515);
    const treeCount = Math.round((getQuality().treeCount || 32) * 0.8);
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2;
      const rad = 28 + r() * 34;
      const x = Math.cos(ang) * rad;
      const z = -22 + Math.sin(ang) * rad;
      const y = sh(x, z);
      if (y < 0.25 || (z > 0 && Math.abs(x) < 10)) continue;
      g.add(createDetailedPine(x, z, 0.95 + r() * 0.8, { y, season, seed: i * 11 }));
    }

    scatterRocks({
      parent: g, area: 68, seed: 521, sampleHeight: sh, scaleRange: [0.35, 1.45],
      excludeFn: (x, z, y) => y < -0.6 || (Math.abs(x) < 3.6 && z > -10 && z < 10),
    });
    scatterGrass({
      parent: g, area: 64, seed: 523, season, sampleHeight: sh,
      excludeFn: (x, z, y) => y < 0.1 || (Math.abs(x) < 2.6 && z > -10 && z < 10),
    });

    return {
      group: g, interior: false, sampleHeight: (x, z) => (Math.abs(x) < 1.8 && z > -9 && z < 4 ? 0.66 : sh(x, z)),
      waters: [water],
      update(t) { water.update(t); },
      spots: {
        center: { pos: [0, 0.66, 2] },
        dock: { pos: [0, 0.66, -6.5] },
        shore: { pos: [6.5, sh(6.5, 4), 4], yaw: -35 },
        edge: { pos: [-5.5, sh(-5.5, 2.5), 2.5], yaw: 25 },
        left: { pos: [-6, sh(-6, 6), 6], yaw: 20 },
        right: { pos: [6, sh(6, 6), 6], yaw: -20 },
      },
      walkZone: { x: [-12, 12], z: [4, 10] },
      crowd: { center: [0, sh(0, 12), 12], yaw: 180 },
      setMood() {},
    };
  },

  // 4. Flowing Directional River
  river(opts = {}) {
    const g = new THREE.Group();
    const season = opts.season || 'summer';
    const ter = createTerrain({ biome: 'river', size: 200, seed: 64 });
    g.add(ter.mesh);
    const sh = ter.sampleHeight;
    g.add(buildMountainHorizon({ innerRadius: 96, outerRadius: 245, height: 52, seed: 73, tint: '#4a6650', rockTint: '#5c6066', snowLine: 0.66 }));

    const water = createWaterSurface({
      mode: 'river', width: 32, depth: 180, y: -0.35,
      flowDir: new THREE.Vector2(0, 1), foamAmount: 0.45,
    });
    g.add(water.mesh);

    // Arched wooden footbridge spanning the river at z = -2
    const br = new THREE.Group();
    br.position.set(0, 0.6, -2);
    const wood = createPBRMaterial('planks', 2, { color: '#9c724c' });
    const rail = createPBRMaterial('wood', 1, { color: '#5f422a' });
    for (let i = -5; i <= 5; i++) {
      const x = i * 1.5;
      const arch = Math.cos((i / 5.5) * Math.PI * 0.45) * 1.15;
      box(1.56, 0.22, 3.8, wood, x, arch, 0, br);
      for (const s of [-1.75, 1.75]) {
        box(0.18, 1.25, 0.18, rail, x, arch + 0.68, s, br);
      }
    }
    for (const s of [-1.75, 1.75]) {
      const rBar = box(16.6, 0.16, 0.22, rail, 0, 1.82, s, br);
      void rBar;
    }
    g.add(br);

    const r = rng(612);
    for (let i = 0; i < 24; i++) {
      const x = (i % 2 ? 1 : -1) * (10.5 + r() * 26);
      const z = 14 - r() * 68;
      g.add(r() < 0.55
        ? createDetailedPine(x, z, 0.9 + r() * 0.6, { y: sh(x, z), season, seed: i * 13 })
        : createDetailedTree(x, z, 0.9 + r() * 0.55, { y: sh(x, z), season, seed: i * 17 }));
    }
    scatterRocks({ parent: g, area: 60, seed: 617, sampleHeight: sh, scaleRange: [0.4, 1.6], excludeFn: (x, z) => Math.abs(x) < 6 && Math.abs(z + 2) < 4 });
    scatterGrass({ parent: g, area: 60, seed: 619, season, sampleHeight: sh, excludeFn: (x, z, y) => y < 0.1 });

    return {
      group: g, interior: false, sampleHeight: (x, z) => (Math.abs(z + 2) < 2.2 && Math.abs(x) < 7.8 ? 1.55 : Math.max(-0.2, sh(x, z))),
      waters: [water],
      update(t) { water.update(t); },
      spots: {
        center: { pos: [0, 1.65, -2] },
        bridge: { pos: [0, 1.65, -2] },
        bank: { pos: [-10, sh(-10, 4), 4], yaw: 55 },
        rock: { pos: [9.5, sh(9.5, 5), 5], yaw: -50 },
        left: { pos: [-10, sh(-10, 6), 6], yaw: 45 },
        right: { pos: [10, sh(10, 6), 6], yaw: -45 },
      },
      walkZone: { x: [-14, -9], z: [-8, 10] },
      crowd: { center: [0, 0.6, 12], yaw: 180 },
      setMood() {},
    };
  },

  // 5. Cozy Hillside Village (auto-glowing emissive windows & lanterns at night!)
  village(opts = {}) {
    const g = new THREE.Group();
    const lights = [];
    const winMats = [];
    const smokes = [];
    const season = opts.season || 'summer';

    // Gentle grass ground + cobblestone lane
    const gr = mesh(new THREE.PlaneGeometry(240, 240), createPBRMaterial('grass', 34, { worldDetail: true }), false, true);
    gr.rotation.x = -Math.PI / 2;
    g.add(gr);
    const lane = mesh(new THREE.PlaneGeometry(9.5, 84), createPBRMaterial('stone', 14, { color: '#bab2a2', worldDetail: true }), false, true);
    lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.03, -8); g.add(lane);
    const square = mesh(new THREE.CircleGeometry(10.5, 40), createPBRMaterial('stone', 8, { color: '#c4bcae', worldDetail: true }), false, true);
    square.rotation.x = -Math.PI / 2; square.position.set(0, 0.04, 2); g.add(square);

    g.add(buildMountainHorizon({ innerRadius: 96, outerRadius: 250, height: 48, seed: 39, tint: '#4e6b4f', rockTint: '#5c6066', snowLine: 0.72 }));

    const cottages = [
      [-12.5, -10, 0.52, '#ebd9be', '#8f3f2b', 1],
      [12.5, -10, -0.52, '#dfd4c4', '#4e5d70', 2],
      [-14.5, -26, 0.35, '#e8ceba', '#784830', 3],
      [13.5, -25, -0.4, '#e2dfd5', '#8a3d2d', 4],
      [-16, 4, 1.35, '#e8d8c2', '#6d4c38', 5],
      [16, 4, -1.35, '#e6dcd0', '#4f5a6c', 6],
    ];
    for (const [cx, cz, cyaw, wc, rc, sd] of cottages) {
      const c = buildCottage(g, cx, 0, cz, cyaw, { wallCol: wc, roofCol: rc, seed: sd });
      winMats.push(...c.wins);
      smokes.push(c.smoke);
    }

    // Central stone village well
    const well = new THREE.Group();
    well.position.set(0, 0, -4.5);
    const stM = createPBRMaterial('stone', 2);
    cyl(1.45, 1.55, 1.2, stM, 0, 0.6, 0, well, 18);
    const wm = createPBRMaterial('wood', 1, { color: '#6b472d' });
    for (const s of [-1.25, 1.25]) box(0.18, 2.8, 0.18, wm, s, 2.0, 0, well);
    const wRoof = mesh(new THREE.ConeGeometry(2.1, 1.2, 4), createPBRMaterial('roof', 2, { color: '#7a3d2c' }));
    wRoof.position.y = 3.8; wRoof.rotation.y = Math.PI / 4; well.add(wRoof);
    g.add(well);

    // Warm village lantern posts + live procedural campfire
    for (const [lx, lz] of [[-5.6, 1.5], [5.6, 1.5], [-5.2, -13], [5.2, -13], [0, -24]]) {
      addLanternPost(g, lx, 0, lz, lights);
    }
    const campfire = createFireEffect({ scale: 0.72, seed: 303, intensity: 18, withLogs: true, withLight: true, smokeCount: 10, emberCount: 22 });
    campfire.obj.position.set(-2.5, 0, -0.4);
    g.add(campfire.obj);

    const r = rng(707);
    for (let i = 0; i < 16; i++) {
      const tx = (i % 2 ? 1 : -1) * (19 + r() * 20);
      const tz = 12 - r() * 52;
      g.add(r() < 0.5
        ? createDetailedTree(tx, tz, 1.0 + r() * 0.5, { season, seed: i * 11 })
        : createDetailedPine(tx, tz, 1.0 + r() * 0.5, { season, seed: i * 13 }));
    }
    scatterGrass({ parent: g, count: 480, area: 64, seed: 711, season, excludeFn: (x, z) => Math.abs(x) < 5.5 || Math.hypot(x, z - 2) < 10.6 });
    scatterFlowers({ parent: g, count: 55, area: 46, seed: 719, season, excludeFn: (x, z) => Math.abs(x) < 6.5 || Math.hypot(x, z - 2) < 10.8 });

    return {
      group: g, interior: false, waters: [],
      update(t) { for (const s of smokes) s.update(t); campfire.update(t); },
      spots: {
        center: { pos: [0, 0, 5] },
        square: { pos: [0, 0, 2] },
        well: { pos: [0, 0, -2] },
        cottage: { pos: [-9.5, 0, -7], yaw: 30 },
        lane: { pos: [0, 0, -14] },
        left: { pos: [-5.5, 0, 5], yaw: 20 },
        right: { pos: [5.5, 0, 5], yaw: -20 },
      },
      walkZone: { x: [-4, 4], z: [-18, 8] },
      crowd: { center: [0, 0, 12], yaw: 180 },
      nightLight: { pos: [0, 6, 4], color: '#ffbb72', intensity: 14 },
      setMood(m) {
        updateLanterns(lights, m);
        const wI = m === 'night' ? 2.4 : m === 'sunset' ? 1.15 : 0.08;
        for (const w of winMats) w.emissiveIntensity = wI;
      },
    };
  },

  // 6. Winter Snow Landscape (snowy cabin, frozen pond, snow-dusted pines)
  snow(opts = {}) {
    const g = new THREE.Group();
    const lights = [];
    const winMats = [];
    const ter = createTerrain({ biome: 'snow', size: 220, seed: 88 });
    g.add(ter.mesh);
    const sh = ter.sampleHeight;
    g.add(buildMountainHorizon({ innerRadius: 100, outerRadius: 270, height: 70, seed: 112, tint: '#6f8299', rockTint: '#485263', snowLine: 0.25, snowTint: '#eef4fc' }));

    // Frozen pond
    const ice = createWaterSurface({ mode: 'ice', shape: 'circle', radius: 7.4, y: -0.05, allowReflection: false });
    ice.mesh.position.set(-9, -0.05, -10);
    g.add(ice.mesh);

    const cabin = buildCottage(g, 9.5, sh(9.5, -14), -14, -0.42, { wallCol: '#9e7552', roofCol: '#dce6f2', seed: 9, snowy: true });
    winMats.push(...cabin.wins);
    addLanternPost(g, 3.8, sh(3.8, -5), -5, lights);

    const r = rng(808);
    const tc = Math.round((getQuality().treeCount || 32) * 0.85);
    for (let i = 0; i < tc; i++) {
      const x = (r() - 0.5) * 86;
      const z = 8 - r() * 64;
      if ((Math.abs(x) < 6 && z > -16) || Math.hypot(x + 9, z + 10) < 9.5 || Math.hypot(x - 9.5, z + 14) < 8) continue;
      const y = sh(x, z);
      if (y > 14) continue;
      g.add(createDetailedPine(x, z, 0.9 + r() * 0.8, { y, snowy: true, season: 'winter', seed: i * 19 }));
    }
    scatterRocks({ parent: g, area: 72, seed: 811, sampleHeight: sh, snowy: true, scaleRange: [0.4, 1.8], excludeFn: (x, z) => Math.abs(x) < 4 || Math.hypot(x + 9, z + 10) < 8.5 });

    return {
      group: g, interior: false, sampleHeight: sh, waters: [ice],
      update(t) { cabin.smoke.update(t); ice.update(t); },
      spots: {
        center: { pos: [0, sh(0, 4), 4] },
        cabin: { pos: [6.5, sh(6.5, -8.5), -8.5], yaw: -25 },
        pond: { pos: [-9, -0.02, -10], yaw: 20 },
        trail: { pos: [0, sh(0, -2), -2] },
        left: { pos: [-5, sh(-5, 4), 4], yaw: 20 },
        right: { pos: [5, sh(5, 4), 4], yaw: -20 },
      },
      walkZone: { x: [-6, 6], z: [-4, 10] },
      crowd: { center: [0, sh(0, 12), 12], yaw: 180 },
      setMood(m) {
        updateLanterns(lights, m);
        for (const w of winMats) w.emissiveIntensity = m === 'night' ? 2.6 : m === 'sunset' ? 1.4 : 0.35;
      },
    };
  },

  // 7. Layered Sand Dunes & Mesas Desert
  desert() {
    const g = new THREE.Group();
    const ter = createTerrain({ biome: 'desert', size: 220, seed: 94 });
    g.add(ter.mesh);
    const sh = ter.sampleHeight;
    g.add(buildMountainHorizon({ innerRadius: 110, outerRadius: 275, height: 54, seed: 133, tint: '#9c643c', rockTint: '#7a4526', snowLine: 1.5 }));

    // Sculpted sandstone rocks & cacti
    scatterRocks({ parent: g, area: 80, seed: 911, sampleHeight: sh, tint: '#a8673e', scaleRange: [0.45, 2.2], excludeFn: (x, z) => Math.abs(x) < 4.5 && z > -6 && z < 14 });
    const r = rng(917);
    const cMat = createPBRMaterial('moss', 2, { color: '#45753d' });
    for (let i = 0; i < 14; i++) {
      const x = (r() - 0.5) * 68;
      const z = 8 - r() * 48;
      if (Math.abs(x) < 6 && z > -6) continue;
      const y = sh(x, z);
      const cac = new THREE.Group();
      cac.position.set(x, y, z);
      cac.scale.setScalar(0.85 + r() * 0.7);
      cyl(0.38, 0.44, 3.6, cMat, 0, 1.8, 0, cac, 12);
      sph(0.38, cMat, 0, 3.6, 0, cac, 10);
      for (const [s, ay] of [[-1, 1.9], [1, 2.4]]) {
        box(0.75, 0.34, 0.34, cMat, s * 0.62, ay, 0, cac);
        cyl(0.24, 0.24, 1.15, cMat, s * 0.96, ay + 0.55, 0, cac, 10);
        sph(0.24, cMat, s * 0.96, ay + 1.12, 0, cac, 8);
      }
      g.add(cac);
    }
    scatterGrass({ parent: g, count: 140, area: 54, seed: 929, season: 'autumn', sampleHeight: sh, scaleRange: [0.45, 0.85], excludeFn: (x, z) => Math.abs(x) < 3.5 });

    return {
      group: g, interior: false, sampleHeight: sh, waters: [],
      spots: {
        center: { pos: [0, sh(0, 5), 5] },
        dune: { pos: [-8, sh(-8, -8), -8], yaw: 20 },
        ridge: { pos: [10, sh(10, -14), -14], yaw: -25 },
        oasis: { pos: [4, sh(4, 2), 2] },
        left: { pos: [-5, sh(-5, 5), 5], yaw: 20 },
        right: { pos: [5, sh(5, 5), 5], yaw: -20 },
      },
      walkZone: { x: [-12, 12], z: [-6, 8] },
      crowd: { center: [0, sh(0, 12), 12], yaw: 180 },
      setMood() {},
    };
  },

  // 8. Urban City Avenue (glass skyscrapers, glowing windows, streetlights, cars)
  city() {
    const g = new THREE.Group();
    const lights = [];
    const winMats = [];

    // Continuous urban ground base prevents sky leaking beneath sidewalks/buildings
    const base = mesh(new THREE.PlaneGeometry(360, 360), createPBRMaterial('asphalt', 28, { color: '#383d45', worldDetail: true }), false, true);
    base.rotation.x = -Math.PI / 2; base.position.y = -0.05; g.add(base);
    // Road + curbs + sidewalks + crosswalk
    box(160, 0.08, 12, createPBRMaterial('asphalt', 20, { worldDetail: true }), 0, -0.02, 0, g).castShadow = false;
    for (let x = -56; x < 56; x += 6) box(3, 0.02, 0.28, M('#e6e6e0', { roughness: 0.78 }), x, 0.03, 0, g).castShadow = false;
    for (let i = 0; i < 6; i++) box(0.9, 0.02, 8.6, M('#eaeae4', { roughness: 0.82 }), 7 + i * 1.5, 0.03, 0, g).castShadow = false;
    for (const sz of [-8.8, 8.8]) {
      box(160, 0.28, 5.6, createPBRMaterial('concrete', 22, { worldDetail: true }), 0, 0.14, sz, g).castShadow = false;
      box(160, 0.3, 0.28, createPBRMaterial('stone', 18), 0, 0.15, sz - Math.sign(sz) * 2.8, g);
    }

    // Multi-story glass & concrete buildings lining both sides of avenue
    const bCols = ['#6c7582', '#828b96', '#5c6675', '#9aa0a8', '#786e66'];
    const r = rng(1010);
    for (const side of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        // Keep foreground camera side open around the central avenue plaza so shots never clip into walls
        if (side > 0 && Math.abs(i) <= 1) continue;
        const bx = i * 17 + (r() - 0.5) * 2;
        const bw = 12 + r() * 3.5;
        const bd = 12 + r() * 3;
        const bh = 22 + r() * 34;
        const bz = side * (17.5 + bd * 0.15);
        const body = box(bw, bh, bd, createPBRMaterial('concrete', 4, { color: bCols[(i + 6) % bCols.length] }), bx, bh / 2, bz, g);
        void body;
        // Reflective glass curtain wall facing street
        const winTex = canvasTex(256, 512, (c, w, h) => {
          c.fillStyle = '#182438'; c.fillRect(0, 0, w, h);
          const wr = rng(Math.abs(i * 31 + side * 7));
          for (let y = 16; y < h - 16; y += 28) for (let x = 14; x < w - 14; x += 26) {
            const lit = wr() < 0.42;
            c.fillStyle = lit ? (wr() < 0.7 ? '#ffda96' : '#a8d8ff') : '#24354e';
            c.fillRect(x, y, 16, 18);
          }
        });
        const wMat = new THREE.MeshPhysicalMaterial({
          map: winTex, emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 0.18,
          roughness: 0.12, metalness: 0.55, clearcoat: 0.9,
        });
        const faceZ = side < 0 ? bz + bd / 2 + 0.08 : bz - bd / 2 - 0.08;
        const pane = mesh(new THREE.PlaneGeometry(bw * 0.88, bh * 0.88), wMat, false, false);
        pane.position.set(bx, bh * 0.52, faceZ);
        if (side > 0) pane.rotation.y = Math.PI;
        g.add(pane);
        winMats.push(wMat);
        // Illuminated storefront awning on ground level
        box(bw * 0.92, 0.35, 1.4, makeGlassMat({ color: '#8ac8ff', frosted: true, opacity: 0.55 }), bx, 4.2, faceZ - side * 0.6, g);
      }
    }

    for (let x = -30; x <= 30; x += 15) {
      addLanternPost(g, x, 0.28, -6.5, lights);
      addLanternPost(g, x + 7.5, 0.28, 6.5, lights);
    }
    for (const tx of [-12, 16]) {
      g.add(createDetailedTree(tx, -8.5, 0.85, { y: 0.28, seed: tx + 100 }));
    }
    // Wet puddle decals & subtle tire tracks along the avenue (polygonOffset, zero z-fighting)
    for (const [px, pz, pw, pd, ps] of [[-4, 1.8, 5.2, 3.6, 11], [3.5, -2.4, 4.4, 3.0, 23], [-11, -1.2, 4.0, 2.8, 37], [11.5, 2.6, 3.8, 2.6, 49]]) {
      const pud = createDecalMesh({ kind: 'puddle', width: pw, depth: pd, opacity: 0.65, seed: ps });
      pud.position.set(px, 0.03, pz);
      g.add(pud);
    }
    for (const tx of [-6, 0, 6]) {
      const tr = createDecalMesh({ kind: 'tire_track', width: 6.0, depth: 2.2, opacity: 0.28, seed: tx + 55 });
      tr.rotation.y = Math.PI / 2;
      tr.position.set(tx, 0.025, 2.2);
      g.add(tr);
    }

    return {
      group: g, interior: false, waters: [],
      spots: {
        center: { pos: [0, 0, 2] },
        sidewalk: { pos: [0, 0.28, 7.6] },
        crosswalk: { pos: [10.5, 0, 0], yaw: -90 },
        alley: { pos: [-16, 0.28, -7.8] },
        left: { pos: [-6, 0.28, 7.6], yaw: 20 },
        right: { pos: [6, 0.28, 7.6], yaw: -20 },
      },
      walkZone: { x: [-24, 24], z: [-9.2, -7.6] },
      crowd: { center: [0, 0.28, 8.2], yaw: 180 },
      nightLight: { pos: [0, 8, 6], color: '#88b4ff', intensity: 16 },
      setMood(m) {
        updateLanterns(lights, m);
        const wI = m === 'night' ? 1.5 : m === 'sunset' ? 0.65 : 0.08;
        for (const w of winMats) w.emissiveIntensity = wI;
      },
    };
  },

  // 9. Dedicated Material & Lighting Validation Lab (all Addendum visual systems in one set!)
  material_lab() {
    const g = new THREE.Group();
    // Rippled sand foreground terrain vs sandstone cliffs fading into volumetric dust
    const sandGround = mesh(
      new THREE.PlaneGeometry(240, 240, 64, 64),
      createPBRMaterial('sand', 24, { worldDetail: true, worldVar: 0.14, parallax: true, parallaxScale: 0.022 }),
      false, true
    );
    sandGround.rotation.x = -Math.PI / 2;
    g.add(sandGround);

    // Towering dusty sandstone cliffs solidly grounded into the sand
    const cliffMat = createPBRMaterial('rock', 5, { color: '#c0875c', weathering: true, parallax: false });
    for (const [cx, cz, sx, sy, sz, s] of [
      [-26, -40, 15, 22, 13, 11],
      [-5, -46, 20, 30, 15, 23],
      [18, -42, 17, 25, 14, 37],
      [35, -36, 14, 20, 12, 51],
    ]) {
      const cGeo = createRockGeo(s, 3);
      const cl = mesh(cGeo, cliffMat, true, true);
      cl.position.set(cx, 0.2, cz);
      cl.scale.set(sx, sy * 0.55, sz);
      g.add(cl);
    }

    // Reflective water lagoon with recessed pool floor & submerged boulders showing ANIMATED CAUSTICS
    const poolFloorMat = createPBRMaterial('sand', 6, { color: '#c7b897', parallax: false });
    applyWaterCaustics(poolFloorMat, { waterY: 0.05, intensity: 1.55, scale: 0.9, maxDepth: 3.5, color: '#9cf4ff' });
    const poolFloor = mesh(new THREE.CircleGeometry(8.5, 48), poolFloorMat, false, true);
    poolFloor.rotation.x = -Math.PI / 2;
    poolFloor.position.set(-4.5, -0.82, -10.5);
    g.add(poolFloor);

    const water = createWaterSurface({
      mode: 'pond', shape: 'circle', radius: 8.4, y: 0.05,
      shallowColor: '#48b2be', deepColor: '#0e4c62', foamAmount: 0.25, opacityMin: 0.36,
    });
    water.mesh.position.set(-4.5, 0.05, -10.5);
    g.add(water.mesh);

    // Stone shoreline ring & submerged caustic rocks
    const bankMat = createPBRMaterial('rock', 3, { color: '#a89f92' });
    const subMat = createPBRMaterial('rock', 2, { color: '#bfb8aa', parallax: false });
    applyWaterCaustics(subMat, { waterY: 0.05, intensity: 1.65, scale: 1.0, maxDepth: 3.5, color: '#aaf6ff' });
    const r = rng(888);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = mesh(createRockGeo(600 + i, 2), bankMat, true, true);
      b.position.set(-4.5 + Math.cos(a) * 8.3, 0.05, -10.5 + Math.sin(a) * 8.3);
      b.scale.set(0.85 + r() * 0.55, 0.45 + r() * 0.35, 0.85 + r() * 0.55);
      g.add(b);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rad = 2.0 + (i % 3) * 1.4;
      const sr = mesh(createRockGeo(700 + i, 2), subMat, false, true);
      sr.position.set(-4.5 + Math.cos(a) * rad, -0.58, -10.5 + Math.sin(a) * rad);
      sr.scale.set(0.75 + r() * 0.4, 0.35, 0.75 + r() * 0.4);
      g.add(sr);
    }

    // Hero cracked normal-mapped + parallax boulder clearly visible beside the rusted orb
    const bGeo = createRockGeo(44, 3);
    computeTangentsSafe(bGeo);
    const boulder = mesh(bGeo, createPBRMaterial('rock', 2.4, { color: '#bab2a6', parallax: true, parallaxScale: 0.04, weathering: true }), true, true);
    boulder.position.set(-4.6, 0.25, 0.6);
    boulder.scale.set(1.5, 1.15, 1.35);
    g.add(boulder);

    // Chrome vs Rust metal separation sphere on stone plinth
    cyl(0.85, 0.98, 0.72, createPBRMaterial('stone', 2, { parallax: true, weathering: true }), -2.2, 0.36, 1.6, g, 20);
    const orbGeo = new THREE.SphereGeometry(1.05, 48, 36);
    computeTangentsSafe(orbGeo);
    const orb = mesh(orbGeo, makeMetalMat('#ffffff', { rusty: true }), true, true);
    orb.position.set(-2.2, 1.77, 1.6);
    g.add(orb);

    // Backlit translucent waving flag (SSS light transmission!)
    const poleMat = makeMetalMat('#c8d0da', { brushed: false });
    cyl(0.08, 0.1, 6.2, poleMat, 1.6, 3.1, -2.5, g, 12);
    const fGeo = new THREE.PlaneGeometry(3.4, 1.9, 20, 10);
    fGeo.translate(1.7, 0, 0);
    const basePos = new Float32Array(fGeo.attributes.position.array);
    const fMat = createPBRMaterial('fabric', 2, { color: '#d9382c', side: THREE.DoubleSide, roughness: 0.92, wetSupport: false, parallax: false, weathering: false });
    applySubsurfaceApprox(fMat, { color: '#ffcc66', power: 0.95, thickness: 0.12 });
    const flagMesh = new THREE.Mesh(fGeo, fMat);
    flagMesh.position.set(1.66, 4.95, -2.5);
    flagMesh.castShadow = true; flagMesh.receiveShadow = true;
    g.add(flagMesh);

    // Procedural animated campfire illuminating nearby boulder, logs & ground
    const fire = createFireEffect({ scale: 1.05, seed: 55, intensity: 24, withLogs: true, withLight: true, smokeCount: 14, emberCount: 30, lightDistance: 22 });
    fire.obj.position.set(1.4, 0, 2.2);
    g.add(fire.obj);

    // Surface weathering decals (mud, tire tracks, puddle)
    const mud = createDecalMesh({ kind: 'mud', width: 3.4, depth: 2.2, opacity: 0.72, seed: 12 });
    mud.position.set(4.8, 0.02, 2.4);
    g.add(mud);
    const crackDec = createDecalMesh({ kind: 'crack', width: 2.6, depth: 2.6, opacity: 0.65, seed: 29 });
    crackDec.position.set(-2.2, 0.02, 3.8);
    g.add(crackDec);
    const puddle = createDecalMesh({ kind: 'puddle', width: 3.8, depth: 2.4, opacity: 0.8, seed: 44 });
    puddle.position.set(4.2, 0.025, -3.2);
    g.add(puddle);

    return {
      group: g, interior: false, waters: [water],
      update(t) {
        water.update(t);
        fire.update(t);
        const arr = fGeo.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          const bx = basePos[i], by = basePos[i + 1];
          const k = Math.max(0, bx / 3.4);
          arr[i + 2] = (Math.sin(bx * 2.4 - t * 5.2 + by * 0.8) * 0.25 + Math.cos(bx * 4.5 - t * 7.8) * 0.08) * k;
          arr[i + 1] = by + Math.sin(bx * 1.9 - t * 4.1) * 0.06 * k;
        }
        fGeo.attributes.position.needsUpdate = true;
        fGeo.computeVertexNormals();
      },
      spots: {
        center: { pos: [0, 0, 4.8] },
        fire: { pos: [3.2, 0, 2.5], yaw: -65 },
        boulder: { pos: [-4.2, 0, 3.8], yaw: 20 },
        pond: { pos: [-1.5, 0, -3.2], yaw: -40 },
        left: { pos: [-6, 0, 5], yaw: 20 },
        right: { pos: [6, 0, 4], yaw: -20 },
      },
      walkZone: { x: [-10, 10], z: [1, 8] },
      crowd: { center: [0, 0, 12], yaw: 180 },
      nightLight: { pos: [1.4, 2.4, 2.2], color: '#ff9648', intensity: 12 },
      setMood() {},
    };
  },
};

// GLTF/GLB animated model loader for rigged characters, animals, vehicles, and props.
// Automatically resolves:
//   1) Custom project files: <project>/models/<name>
//   2) Bundled skill models:  "model": "samurai" or "model": "animals/dog-ginger.glb"
//   3) Full URLs / absolute paths
// Includes smart clip alias matching and subtle procedural motion for static PBR GLBs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const CACHE = new Map();
let MANIFEST = null;
let MANIFEST_MAP = null;

export async function loadManifest() {
  if (MANIFEST) return MANIFEST;
  try {
    const r = await fetch('/models/manifest.json');
    if (r.ok) {
      MANIFEST = await r.json();
      MANIFEST_MAP = new Map();
      for (const m of (MANIFEST.models || [])) {
        MANIFEST_MAP.set(m.id.toLowerCase(), m);
        MANIFEST_MAP.set(m.path.toLowerCase(), m);
        MANIFEST_MAP.set(m.path.replace(/\.glb$/i, '').toLowerCase(), m);
      }
      return MANIFEST;
    }
  } catch { }
  MANIFEST = { models: [] };
  MANIFEST_MAP = new Map();
  return MANIFEST;
}

export function lookupManifestEntry(model) {
  if (!model || !MANIFEST_MAP) return null;
  const clean = String(model).replace(/^(skill:|\/?models\/)/i, '').replace(/^\.?\//, '').toLowerCase();
  return MANIFEST_MAP.get(clean) || MANIFEST_MAP.get(clean.replace(/\.glb$/i, '')) || null;
}

export async function loadGLTF(url) {
  if (CACHE.has(url)) return CACHE.get(url);
  const gltf = await loader.loadAsync(url);
  CACHE.set(url, gltf);
  return gltf;
}

export function resolveModelUrl(model, projectUrl) {
  if (!model) return null;
  if (/^(https?:|\/)/.test(model)) return model;
  if (/^skill:/i.test(model)) {
    const sub = model.slice(6).replace(/^\.?\//, '');
    const entry = lookupManifestEntry(sub);
    return '/models/' + (entry ? entry.path : sub);
  }
  const entry = lookupManifestEntry(model);
  if (entry) return '/models/' + entry.path;
  if (/\//.test(model)) return '/models/' + model.replace(/^\.?\//, '');
  return projectUrl + 'models/' + model.replace(/^\.?\//, '');
}

const CLIP_ALIASES = {
  idle: ['idle-a', 'idle', 'standing', 'survey', 'anim_0'],
  stand: ['idle-a', 'idle', 'standing', 'survey'],
  walk: ['walk', 'walking', 'jog', 'run', 'survey'],
  run: ['jog', 'running', 'run', 'walk', 'horse_a_'],
  sprint: ['running', 'run', 'jog'],
  wave: ['greeting', 'wave', 'cheer-two-arms', 'thumbsup'],
  greet: ['greeting', 'wave', 'thumbsup'],
  talk: ['greeting', 'idle-a', 'yes', 'agree', 'idle'],
  nod: ['yes', 'agree', 'idle-a', 'idle'],
  shake: ['no', 'headshake', 'idle-a'],
  jump: ['jump-2', 'jump', 'walkjump', 'backflip'],
  flip: ['backflip', 'jump-2', 'jump'],
  dance: ['dance-charleston', 'dance', 'sambadance', 'dance-simple', 'dance-arm-pump', 'dance-body-roll', 'moonwalk'],
  cheer: ['cheer-two-arms', 'thumbsup', 'dance', 'greeting'],
  celebrate: ['cheer-two-arms', 'dance-simple', 'thumbsup', 'dance'],
  punch: ['punch-cross', 'punch', 'kick-roundhouse'],
  kick: ['kick-roundhouse', 'punch-cross', 'punch'],
  attack: ['punch-cross', 'punch', 'kick-roundhouse'],
  fight: ['punch-cross', 'kick-roundhouse', 'punch'],
  sit: ['sitting', 'idle-a', 'idle'],
  lie: ['death', 'sitting', 'idle'],
  fall: ['death', 'jump'],
  faint: ['death'],
  zombie: ['zombie-walk', 'walk'],
  sneak: ['sneak_pose', 'walk'],
  sad: ['sad_pose', 'idle-a', 'idle'],
  guitar: ['guitar-playing', 'dance-simple'],
  drum: ['drumming', 'dance-arm-pump'],
  dab: ['dab', 'cheer-two-arms'],
  moonwalk: ['moonwalk', 'dance'],
  fly: ['flamingo_flya_', 'parrot_a_', 'storkfly_b_'],
};

// Creates an actor-compatible wrapper from a loaded GLTF scene so engine.js can drive it deterministically.
export function buildGLTFActor(gltf, spec = {}, name = 'model', manifestEntry = null) {
  const root = new THREE.Group();
  root.name = name;
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  body.add(hips);
  const upper = new THREE.Group();
  hips.add(upper);
  const neck = new THREE.Group();
  upper.add(neck);

  const model = cloneSkinned(gltf.scene);
  model.traverse(m => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      if (m.material) {
        if (m.material.map) m.material.needsUpdate = true;
        // Soften overly harsh metallic plastic sheen on imported PBR scans if needed
        if (m.material.roughness != null && m.material.roughness < 0.08 && !m.material.metalness) m.material.roughness = 0.25;
      }
    }
  });

  // Auto-normalize height from the source gltf.scene box (avoids un-updated SkeletonUtils.clone SkinnedMesh box explosion!)
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const targetH = spec.height ?? manifestEntry?.defaultHeight ?? 5.2;
  const autoScale = size.y > 0.001 ? targetH / size.y : 1;
  const finalScale = spec.scale != null ? spec.scale : autoScale;
  model.scale.setScalar(finalScale);

  // Center XZ horizontally and align bottom cleanly to y = 0
  model.position.set(-center.x * finalScale, -box.min.y * finalScale, -center.z * finalScale);
  const scaledH = Math.max(0.4, size.y * finalScale);
  neck.position.set(0, scaledH * 0.78, 0);
  hips.position.set(0, scaledH * 0.42, 0);
  body.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const clips = {};
  const clipList = gltf.animations || [];
  for (const clip of clipList) {
    clips[clip.name.toLowerCase()] = clip;
  }

  function findClip(nameQuery) {
    if (!clipList.length) return null;
    if (!nameQuery) return clips['idle-a'] || clips['idle'] || clips['survey'] || clipList[0];
    const q = String(nameQuery).toLowerCase();
    if (clips[q]) return clips[q];
    // Try direct substring match
    let hit = clipList.find(c => c.name.toLowerCase().includes(q));
    if (hit) return hit;
    // Try smart alias table
    const aliases = CLIP_ALIASES[q] || [];
    for (const a of aliases) {
      if (clips[a]) return clips[a];
      hit = clipList.find(c => c.name.toLowerCase().includes(a));
      if (hit) return hit;
    }
    // Fallback to idle or first clip
    return clips['idle-a'] || clips['idle'] || clipList[0];
  }

  let activeAction = null;
  let activeClipName = null;

  function sampleAnimation(clipName, timeSec, loop = true) {
    const clip = findClip(clipName);
    if (!clip) return false;
    if (activeClipName !== clip.name) {
      if (activeAction) activeAction.stop();
      activeAction = mixer.clipAction(clip);
      activeAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      activeAction.clampWhenFinished = !loop;
      activeAction.play();
      activeClipName = clip.name;
    }
    const dur = Math.max(0.001, clip.duration);
    const t = loop ? (timeSec % dur + dur) % dur : Math.min(timeSec, dur - 0.0001);
    mixer.setTime(t);
    return true;
  }

  // Subtle living motion fallback for static unrigged PBR GLBs (no animation clips)
  function applyProceduralMotion(t, act = 'idle', moving = false) {
    if (clipList.length) return;
    const bob = moving ? Math.abs(Math.sin(t * 7.5)) * (scaledH * 0.045) : Math.sin(t * 2.2) * (scaledH * 0.008);
    const sway = moving ? Math.sin(t * 7.5) * 0.055 : Math.sin(t * 1.4) * 0.015;
    const breath = 1 + Math.sin(t * 2.2) * 0.012;
    let extraY = 0, extraZ = 0, extraX = 0;
    if (act === 'jump') { extraY = Math.abs(Math.sin(t * 5.2)) * (scaledH * 0.25); }
    else if (act === 'wave' || act === 'cheer' || act === 'dance') { extraZ = Math.sin(t * 6.0) * 0.06; extraY = Math.abs(Math.sin(t * 6.0)) * (scaledH * 0.025); }
    else if (act === 'nod' || act === 'talk') { extraX = Math.sin(t * 5.0) * 0.03; }
    body.position.y = bob + extraY;
    body.rotation.z = sway + extraZ;
    body.rotation.x = extraX;
    body.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
  }

  // Dummy arm groups so hand-projection helpers don't crash
  const armL = new THREE.Group(); armL.position.set(0.9, scaledH * 0.5, 0); upper.add(armL);
  const armR = new THREE.Group(); armR.position.set(-0.9, scaledH * 0.5, 0); upper.add(armR);

  return {
    name, spec, isGLTF: true, extras: [],
    root, body, hips, upper, neck, armL, armR,
    model, mixer, clips: clipList.map(c => c.name),
    sampleAnimation,
    applyProceduralMotion,
    scaledH,
    held: {},
    setClip(clipName, t, loop = true) { return sampleAnimation(clipName, t, loop); },
  };
}

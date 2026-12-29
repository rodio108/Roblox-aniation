// Blocky Shorts engine: reads story.json (+ build/timing.json) and renders deterministic frames.
// window.ENGINE = {
// window.ENGINE = { info(), events(), frame(i), frameAt(t), sheet(times), debugCam(t) }
import * as THREE from 'three';
import { clamp, lerp, inv, E, V, toV, deg, rng, hash, noise1, contactShadowTex, canvasTex } from './util.js';
import { makeCharacter, randomSpec, applyFace, setTint, PRESETS } from './characters.js';
import { EXPRESSIONS } from './faces.js';
import { REST, BASES, ACTIONS, blend, applyPose, applyEmotionPosture, applyEnvironmentReaction, clapTimes, slamTimes } from './poses.js';
import { SETS } from './sets.js';
import { makeProp, PROPS } from './props.js';
import * as OV from './overlays.js';
import { LOOKS, LOOK_NAMES } from './looks.js';
import { loadGLTF, loadManifest, lookupManifestEntry, resolveModelUrl, buildGLTFActor } from './gltf.js';
import { setQuality, getQuality, DEFAULT_QUALITY, DEFAULT_RESOLUTION, QUALITY_NAMES, LENS_PRESETS, TIME_OF_DAY_LOOKS, resolveEnvironmentProfile, RESOLUTION_PRESETS } from './quality.js';
import { createSkySystem } from './sky.js';
import { createAtmosphereSystem } from './atmosphere.js';
import { createPostPipeline } from './postfx.js';
import { updateVegetationWind } from './vegetation.js';
import { setGlobalWetness, setGlobalRainAmt, setGlobalMaterialTime, setGlobalSSSLightDir } from './materials.js';
import { setGlobalCausticsTime } from './water.js';
import { parseEmotionTags, resolveEmotion, EMOTION_NAMES } from './emotions.js';
import { waterRelativeBand, runSpatialQA, UNITS_PER_METER } from './world-scale.js';

const Q = new URLSearchParams(location.search);
const PROJECT = (Q.get('project') || '/project/').replace(/\/?$/, '/');
const warnings = []; const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };

async function getJSON(url, optional) { const r = await fetch(url); if (!r.ok) { if (optional) return null; throw new Error('Cannot load ' + url); } return r.json(); }
const story = await getJSON(PROJECT + 'story.json');
const timingFile = await getJSON(PROJECT + 'build/timing.json', true);
const style = story.style || {};
const SCALE_MODE = Q.get('scaleMode') || story.scaleMode || ((story.version || 0) >= 6 ? 'realistic' : 'legacy');
const CHAR_STYLE = Q.get('characterStyle') || style.characterStyle || 'stylized-realistic';
const BASIC_MODE = Q.get('mode') === 'basic';
const QUALITY = setQuality(Q.get('quality') || story.quality || style.quality || (BASIC_MODE ? 'preview' : DEFAULT_QUALITY));
const SAMPLE_OVERRIDE = Q.get('samples') != null ? Number(Q.get('samples')) : null;
const FPS = Number(Q.get('fps') || story.fps || 30);
const SCALE = Number(Q.get('scale') || 1);
const ASPECT_KEY = story.aspect || '9:16';
const RES_KEY = Q.get('resolution') || story.resolution || DEFAULT_RESOLUTION;
const ASPECT_DEFAULTS = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [720, 720] };
const [defW, defH] = (RES_KEY && RESOLUTION_PRESETS[RES_KEY]?.[ASPECT_KEY]) || ASPECT_DEFAULTS[ASPECT_KEY] || [720, 1280];
const W = Math.round((story.width && !Q.get('resolution') && !story.resolution ? story.width : defW) * SCALE);
const H = Math.round((story.height && !Q.get('resolution') && !story.resolution ? story.height : defH) * SCALE);
const ASPECT = W / H;

// ============================================================== timeline (lines + shots + emotion tags)
const normalize = s => OV.plain(String(s || '')).toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u0900-\u0d7f]+/g, ' ').trim();
const LINES = []; // {rawText, text, captionText, emotionTags, pauseTags, shot, i, start, end}
story.shots.forEach((sh, si) => {
  (sh.lines || []).forEach(l => {
    const o = typeof l === 'string' ? { text: l } : { ...l };
    const parsed = parseEmotionTags(o.taggedText || o.text || '');
    o.rawText = parsed.rawText;
    o.captionText = OV.plain(parsed.cleanText);
    o.text = o.captionText;
    o.emotionTags = [...parsed.emotionTags];
    if (o.emotion && !o.emotionTags.includes(String(o.emotion).toLowerCase())) o.emotionTags.unshift(String(o.emotion).toLowerCase());
    if (!o.emotionTags.length && sh.emotion) o.emotionTags.push(String(sh.emotion).toLowerCase());
    o.activeEmotion = o.emotionTags[0] || sh.emotion || null;
    o.pauseTags = parsed.pauseTags;
    o.shot = si;
    o.i = LINES.length;
    LINES.push(o);
  });
});
export function estimateLine(text, speed = 1, pauseTags = []) {
  const p = OV.plain(text);
  const pauseExtra = (pauseTags || []).reduce((a, x) => a + (x.dur || 0), 0);
  if (!p.trim()) return Math.max(0.35, pauseExtra || 0.5);
  const words = p.trim().split(/\s+/).length; let d = 0.14 + words * 0.30;
  if (/[.!?।]["']?$/.test(p.trim())) d += 0.15;
  if (/(\.\.\.|…)$/.test(p.trim())) d += 0.22;
  if (/,$/.test(p.trim())) d += 0.06;
  return Math.max(0.35, d / speed + pauseExtra * 0.85);
}
{
  const tl = timingFile && Array.isArray(timingFile.lines) && timingFile.lines.length === LINES.length ? timingFile.lines : null;
  if (timingFile && !tl) warn(`build/timing.json has ${timingFile.lines?.length} lines but story has ${LINES.length}; using estimated timing. Re-run bs.py align/estimate.`);
  let t = story.lead || 0;
  story.shots.forEach((sh, si) => {
    const ls = LINES.filter(l => l.shot === si);
    ls.forEach(l => {
      if (tl) { l.start = tl[l.i].start; l.end = tl[l.i].end; }
      else { l.start = t; l.end = t + (l.dur ?? estimateLine(l.captionText || '', story.speed || 1, l.pauseTags)); t = l.end + (l.pause || 0); }
    });
    if (!tl) t += ls.length ? (sh.hold || 0) : (sh.dur || 1);
  });
}
const SHOTS = story.shots.map((sh, si) => ({ ...sh, si }));
SHOTS.forEach((s, si) => { s.lines_ = LINES.filter(l => l.shot === si); });
SHOTS.forEach((s, si) => {
  s.start = si ? SHOTS[si - 1].end : 0;
  const nxt = SHOTS[si + 1], L = s.lines_;
  if (L.length) {
    if (!nxt) s.end = L[L.length - 1].end + (story.tail ?? 0.6);
    else if (nxt.lines_.length) s.end = nxt.lines_[0].start;
    else s.end = L[L.length - 1].end + (s.hold || 0);
  } else {
    const later = SHOTS.slice(si + 1).find(x => x.lines_.length);
    s.end = s.start + (s.dur || 1);
    if (timingFile && later && later === nxt) s.end = Math.max(s.start + 0.2, later.lines_[0].start);
    if (!nxt) s.end = s.start + (s.dur || 1);
  }
  s.end = Math.max(s.end, s.start + 0.1);
});
{ const last = SHOTS[SHOTS.length - 1]; if (timingFile?.total) last.end = Math.max(last.end, timingFile.total); }
const DURATION = SHOTS[SHOTS.length - 1].end;
const FRAMES = Math.round(DURATION * FPS);
SHOTS.forEach(s => s.lines_.forEach((l, k) => { l.capStart = k === 0 ? s.start : l.start; l.capEnd = k < s.lines_.length - 1 ? s.lines_[k + 1].start : s.end; }));

// time reference resolver (relative to a shot)
function T(ref, shot, def) {
  if (ref == null) return def ?? shot.start;
  if (typeof ref === 'number') return shot.start + ref;
  if (typeof ref === 'object' && ref.line != null) { const l = shot.lines_[ref.line] || LINES[ref.line]; return l ? l.start : shot.start; }
  const m = String(ref).match(/^(.*?)\s*([+-]\s*\d*\.?\d+)?$/); const key = m[1].trim(); const off = m[2] ? parseFloat(m[2].replace(/\s/g, '')) : 0;
  if (key === 'start' || key === '') return shot.start + off;
  if (key === 'end') return shot.end + off;
  if (key === 'mid') return (shot.start + shot.end) / 2 + off;
  if (/^#\d+$/.test(key)) { const l = shot.lines_[+key.slice(1)]; if (l) return l.start + off; }
  if (/^\d*\.?\d+$/.test(key)) return shot.start + parseFloat(key) + off;
  const n = normalize(key);
  let l = shot.lines_.find(x => normalize(x.text || '') === n) || shot.lines_.find(x => normalize(x.text || '').includes(n));
  if (!l) { l = LINES.find(x => normalize(x.text || '') === n); if (l) warn(`time ref "${key}" used in shot ${shot.si + 1} belongs to shot ${l.shot + 1}`); }
  if (!l) { warn(`time ref "${key}" not found in shot ${shot.si + 1}; using shot start`); return shot.start + off; }
  return l.start + off;
}
const D = (spec, shot, t0, def) => spec.until != null ? Math.max(.05, T(spec.until, shot) - t0) : spec.dur != null ? spec.dur : def;

// ============================================================== renderer / world
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = style.toneMapping === 'neutral' ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, ASPECT, .1, 2000); scene.add(camera);
const camLight = new THREE.PointLight('#9fb4ff', 0, 28, 1.35); camera.add(camLight);
const post = createPostPipeline(renderer, scene, camera, W, H, { samples: SCALE < 1 ? 0 : QUALITY.msaa });
const composer = post.composer;
const bloom = post.bloom;

// Procedural IBL environment maps (cached per look) for realistic metallic/clearcoat/glass reflections
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const ENV_CACHE = {};

// Upgraded atmospheric sky + procedural FBM layered clouds + twinkling stars + moon + sunbeams
const skySys = createSkySystem(scene, SCALE);
scene.fog = new THREE.FogExp2('#b8d8f8', 0.0028);
const hemi = new THREE.HemisphereLight('#dceeff', '#6f6b56', 0.95); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3d8', 2.45);
sun.castShadow = true;
const shSize = QUALITY.shadowSize || 4096;
sun.shadow.mapSize.set(shSize, shSize);
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.028;
sun.shadow.radius = 2.6;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight('#a8d2ff', 0.85); rim.castShadow = false; scene.add(rim, rim.target);
const nightFill = new THREE.PointLight('#6b8cff', 0, 38, 1.35); scene.add(nightFill);

// Soft ground contact shadow decal helper
const SHADOW_GEO = new THREE.PlaneGeometry(3.2, 3.2);
const SHADOW_MAT_BASE = new THREE.MeshBasicMaterial({ map: contactShadowTex(), transparent: true, opacity: 0.68, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
function attachContactShadow(c) {
  if (c.shadowDisc) return;
  const m = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT_BASE.clone());
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  m.renderOrder = 1;
  m.visible = false;
  scene.add(m);
  c.shadowDisc = m;
}

// ============================================================== sets
const SETCACHE = {};
function getSet(name, opts = {}) {
  const key = name + JSON.stringify(opts);
  if (SETCACHE[key]) return SETCACHE[key];
  const f = SETS[name]; if (!f) { warn(`unknown set "${name}" — using studio`); return getSet('studio', opts); }
  const s = f(opts); s.name = name; s.group.visible = false; scene.add(s.group); SETCACHE[key] = s; return s;
}
const spotOf = (set, name) => set.spots?.[name];

// ============================================================== GLTF model preload cache
const GLTF_MODELS = new Map();
async function preloadModels() {
  await loadManifest();
  const urls = new Set();
  for (const sp of Object.values(story.cast || {})) if (sp?.model) urls.add(resolveModelUrl(sp.model, PROJECT));
  for (const sh of story.shots || []) for (const p of (sh.props || [])) if (p?.model) urls.add(resolveModelUrl(p.model, PROJECT));
  for (const u of urls) {
    try { GLTF_MODELS.set(u, await loadGLTF(u)); }
    catch (e) { warn(`failed to load model "${u}": ${e.message}`); }
  }
}
await preloadModels();

// ============================================================== cast
const CAST = {};
function castMember(name) {
  if (CAST[name]) return CAST[name];
  let spec = story.cast?.[name];
  if (!spec) { if (PRESETS[name]) spec = { preset: name }; else spec = randomSpec(hash(name)); }
  let c;
  if (spec.model) {
    const u = resolveModelUrl(spec.model, PROJECT);
    const gltf = GLTF_MODELS.get(u);
    if (gltf) c = buildGLTFActor(gltf, spec, name, lookupManifestEntry(spec.model));
    else { warn(`missing GLTF "${spec.model}" — using smooth fallback`); c = makeCharacter({ preset: 'boy' }, name, { scaleMode: SCALE_MODE, characterStyle: CHAR_STYLE }); }
  } else {
    c = makeCharacter(spec, name, { scaleMode: SCALE_MODE, characterStyle: CHAR_STYLE });
  }
  c.root.visible = false; scene.add(c.root); attachContactShadow(c); CAST[name] = c; return c;
}
const NPCS = [];
function npc(i) { while (NPCS.length <= i) { const c = makeCharacter(randomSpec(1000 + NPCS.length * 7919 + (story.seed || 0)), 'npc' + NPCS.length, { scaleMode: SCALE_MODE, characterStyle: CHAR_STYLE }); c.root.visible = false; scene.add(c.root); attachContactShadow(c); NPCS.push(c); } return NPCS[i]; }

// ============================================================== build per-shot plans
const REALISTIC_PROP_SCALE = { car: 1.18, police_car: 1.18, ambulance: 1.24, bus: 1.38 };
const yawToward = (from, to) => Math.atan2(to.x - from.x, to.z - from.z) * 180 / Math.PI;
const FACING = { front: 0, camera: 0, back: 180, away: 180, left: -90, right: 90 };
function resolvePos(spec, set, fallback) {
  if (Array.isArray(spec)) return toV(spec);
  if (typeof spec === 'string') { const sp = spotOf(set, spec); if (sp) return toV(sp.pos); warn(`spot "${spec}" not found in set ${set.name}`); }
  return fallback ? fallback.clone() : V();
}
function makePlans() {
  for (const sh of SHOTS) {
    const sOpts = { ...(sh.setOpts || {}) };
    if (sh.set === 'classroom' && sOpts.realisticScale === undefined && SCALE_MODE === 'realistic') sOpts.realisticScale = true;
    sh.set = getSet(sh.set || 'studio', sOpts);
    sh.actors = {};
    const castEntries = Object.entries(sh.cast || {});
    // pass 1: positions
    for (const [name, a] of castEntries) {
      const c = castMember(name); const sp = typeof a.spot === 'string' ? spotOf(sh.set, a.spot) : null;
      const pos = a.at ? toV(a.at) : sp ? toV(sp.pos) : resolvePos(null, sh.set, V(0, 0, 6));
      const base = a.base || (sp?.seat != null ? 'sit' : sp?.bed != null ? 'lie' : 'idle');
      // Convert world seat height into local character rig hipY units!
      const rawSeat = a.seat ?? sp?.seat;
      const seatLocal = rawSeat != null ? rawSeat / Math.max(0.1, c.worldScale || 1) : undefined;
      sh.actors[name] = { c, a, pos, yaw: 0, base, baseOpts: { seat: rawSeat, seatLocal, bed: a.bed ?? sp?.bed, recline: a.recline ?? sp?.recline }, spotYaw: sp?.yaw, ph: (hash(name) % 1000) / 160 };
    }
    // pass 2: facing + timeline
    for (const [name, A] of Object.entries(sh.actors)) {
      const a = A.a; const f = a.face ?? (A.spotYaw != null ? A.spotYaw : 'front');
      A.yaw = faceYaw(f, A.pos, sh, A.yaw);
      // timeline events
      const startEmotion = a.emotion || sh.emotion || null;
      const startExpr = a.expr || (startEmotion ? resolveEmotion(startEmotion).expr : null) || A.c.spec.expr || 'smile';
      A.moves = []; A.turns = []; A.acts = []; A.exprs = [{ t: -1, e: startExpr }]; A.emotions = [{ t: -1, e: startEmotion || 'neutral' }]; A.bases = [{ t: -1, b: A.base, o: A.baseOpts }]; A.vis = [];
      let cur = A.pos.clone(), curYaw = A.yaw;
      const list = (a.do || []).map(d => ({ ...d, name: d.do || d.a || d.action }));
      list.forEach(d => d._t = T(d.at, sh));
      list.sort((x, y) => x._t - y._t);
      for (const d of list) {
        const t0 = d._t; const n = d.name;
        if (d.expr) A.exprs.push({ t: t0, e: d.expr });
        if (d.emotion) {
          A.emotions.push({ t: t0, e: d.emotion });
          if (!d.expr) A.exprs.push({ t: t0, e: resolveEmotion(d.emotion).expr });
        }
        if (!n) continue;
        if (['walk', 'run', 'sneak', 'move', 'slide', 'wade', 'urgent_run'].includes(n)) {
          const to = d.to ? resolveTarget(d.to, sh, cur) : cur.clone().add(V(0, 0, 3)); const dist = to.distanceTo(cur);
          const sp = (n === 'run' || n === 'urgent_run') ? 7.5 : n === 'sneak' ? 2.2 : n === 'wade' ? 2.6 : n === 'slide' ? 8 : 4.2;
          const spAdj = SCALE_MODE === 'realistic' ? sp * 0.72 : sp;
          const dur = D(d, sh, t0, Math.max(.25, dist / spAdj));
          const dir = yawToward(cur, to);
          A.moves.push({ t0, t1: t0 + dur, from: cur.clone(), to, kind: n === 'move' ? 'walk' : n === 'urgent_run' ? 'run' : n, yaw: dist > .05 ? dir : curYaw, endYaw: d.face != null ? faceYaw(d.face, to, sh, dir) : (dist > .05 ? dir : curYaw) });
          cur = to; curYaw = A.moves[A.moves.length - 1].endYaw; continue;
        }
        if (n === 'turn') { const y = faceYaw(d.to ?? d.face ?? 'front', cur, sh, curYaw); A.turns.push({ t0, t1: t0 + (d.dur ?? .3), from: curYaw, to: y }); curYaw = y; continue; }
        if (['sit', 'stand', 'lie', 'idle', 'float'].includes(n)) { A.bases.push({ t: t0, b: n === 'stand' ? 'idle' : n, o: { seat: d.seat ?? A.baseOpts.seat, seatLocal: d.seat != null ? d.seat / Math.max(0.1, A.c.worldScale || 1) : A.baseOpts.seatLocal, bed: d.bed ?? A.baseOpts.bed, recline: d.recline } }); continue; }
        if (n === 'appear' || n === 'vanish' || n === 'hide' || n === 'show') { A.vis.push({ t: t0, on: n === 'appear' || n === 'show', pop: n === 'appear' || n === 'vanish' }); continue; }
        if (n === 'expr') { A.exprs.push({ t: t0, e: d.face || d.expr || 'smile' }); continue; }
        if (!A.c.isGLTF && !ACTIONS[n]) { warn(`unknown action "${n}" for ${name} in shot ${sh.si + 1}`); continue; }
        const defDur = { clap: 1.0, wave: 1.2, bow: .6, jump: .55, slam: .5, shrug: .8, yawn: 1.4, fall: .6, faint: .7, spin: .6, nod: .6, headshake: .7, stretch: 1.2, talk: 1.5, gasp: .65, realize: .9, grab_clock: 1.1, stand_up: .65 }[n] ?? 1.0;
        A.acts.push({ n, t0, dur: D(d, sh, t0, defDur), p: d, fade: d.fade ?? (['fall', 'faint', 'spin', 'jump', 'gasp'].includes(n) ? .03 : .12), hold: !!d.hold });
      }
      A.exprs.sort((x, y) => x.t - y.t);
      A.emotions.sort((x, y) => x.t - y.t);
      if (a.hold && !A.c.isGLTF) attachHeld(A, a.hold);
    }
    // extras
    sh.walkers = 0; sh.crowd = null;
    const ex = sh.extras || {};
    if (ex.walkers) sh.walkers = ex.walkers;
    if (ex.crowd) sh.crowd = planCrowd(ex.crowd, sh);
    // props (supports built-in types, custom .glb models, and realistic auto-scaling for vehicles)
    sh.props = (sh.props || []).map(pIn => {
      const p = { ...pIn };
      if (SCALE_MODE === 'realistic' && p.scale == null && REALISTIC_PROP_SCALE[p.type]) {
        p.scale = REALISTIC_PROP_SCALE[p.type];
      }
      let pr = null;
      if (p.model) {
        const entry = lookupManifestEntry(p.model);
        const gltf = GLTF_MODELS.get(resolveModelUrl(p.model, PROJECT));
        if (gltf) {
          const w = buildGLTFActor(gltf, { height: p.height, scale: p.scale }, p.model, entry);
          const isLiving = entry && (entry.category === 'animals' || entry.category === 'characters');
          pr = {
            obj: w.root,
            update: w.clips.length
              ? (t) => w.sampleAnimation(p.clip || null, t, true)
              : (isLiving || p.bob ? (t) => w.applyProceduralMotion(t, p.act || 'idle', !!p.move) : null),
          };
        }
      }
      if (!pr) pr = makeProp(p.type, p);
      if (!pr) { warn(`unknown prop "${p.type || p.model}"`); return null; }
      pr.obj.visible = false; scene.add(pr.obj);
      const pos = resolvePos(p.at ?? p.spot, sh.set, V(0, 0, 4));
      return { pr, spec: p, pos, yaw: p.yaw || 0, mv: p.move ? { to: resolveTarget(p.move.to, sh, pos), t0: T(p.move.at ?? 0, sh), dur: p.move.dur ?? 1 } : null };
    }).filter(Boolean);
    sh.fx = (sh.fx || []).map(f => ({ ...f, _t: T(f.at, sh) }));
    sh.cam = sh.camera || {};
  }
}
function faceYaw(f, pos, sh, cur = 0) {
  if (typeof f === 'number') return f;
  if (Array.isArray(f)) return yawToward(pos, V(f[0], 0, f[f.length - 1]));
  if (FACING[f] != null) return FACING[f];
  if (typeof f === 'string' && sh.actors?.[f]) return yawToward(pos, sh.actors[f].pos);
  if (typeof f === 'string' && spotOf(sh.set, f)) return yawToward(pos, toV(spotOf(sh.set, f).pos));
  return cur;
}
function resolveTarget(to, sh, cur) {
  if (Array.isArray(to)) return toV(to);
  if (typeof to === 'string') { if (sh.actors[to]) { const p = sh.actors[to].pos.clone(); const dir = cur.clone().sub(p).setY(0).normalize(); return p.add(dir.multiplyScalar(2.6)); } const sp = spotOf(sh.set, to); if (sp) return toV(sp.pos); }
  if (to && typeof to === 'object' && to.dx != null) return cur.clone().add(V(to.dx || 0, 0, to.dz || 0));
  warn(`unknown move target ${JSON.stringify(to)}`); return cur.clone();
}
const HELD = [];
function attachHeld(A, h) {
  const spec = typeof h === 'string' ? { type: h } : h; const pr = makeProp(spec.type, spec); if (!pr) { warn(`unknown held prop ${spec.type}`); return; }
  const arm = spec.arm === 'L' ? A.c.armL : A.c.armR; const hold = pr.hold || { pos: [0, 0, .4], rot: [0, 0, 0] };
  pr.obj.position.set(...hold.pos); pr.obj.rotation.set(...hold.rot); arm.userData.hand.add(pr.obj); pr.obj.visible = false;
  HELD.push(pr); A.held = pr; A.heldArm = spec.arm === 'L' ? 'aL' : 'aR'; A.holdPose = spec.pose !== false;
}
function planCrowd(cs, sh) {
  const n = cs.n || 24, rows = cs.rows || Math.ceil(n / 7), per = Math.ceil(n / rows), sp = cs.spacing || 2.7;
  const center = toV(cs.center || sh.set.crowd?.center || [0, 0, 14]); const yaw = cs.yaw ?? sh.set.crowd?.yaw ?? 180; const r = rng(7 + (cs.seed || 0));
  const members = []; let i = 0;
  const fw = V(Math.sin(deg(yaw)), 0, Math.cos(deg(yaw))), side = V(Math.cos(deg(yaw)), 0, -Math.sin(deg(yaw)));
  for (let row = 0; row < rows; row++) for (let k = 0; k < per && i < n; k++, i++) {
    let x = (k - (per - 1) / 2) * sp + (row % 2) * sp * .45 + (r() - .5) * .5;
    if (cs.aisle !== false && Math.abs(x) < 1.7) x = Math.sign(x || 1) * 1.7 + x * .3;
    const p = center.clone().add(side.clone().multiplyScalar(x)).add(fw.clone().multiplyScalar(-row * 2.4 + (r() - .5) * .5));
    members.push({ c: npc(i + (cs.offset || 0)), pos: p, yaw: yaw + (r() - .5) * 8, ph: r() * 6 });
  }
  const acts = (Array.isArray(cs.do) ? cs.do : []).map(d => ({ n: d.do || d.a, t0: T(d.at, sh), dur: D(d, sh, T(d.at, sh), 1e3), p: d, fade: .12, expr: d.expr })).filter(a => ACTIONS[a.n] || warn(`unknown crowd action ${a.n}`));
  return { members, acts, expr: cs.expr || 'smile', tint: cs.tint };
}

function waterLevelAt(sh, t) {
  const wl = sh.waterLevel;
  if (wl == null) return null;
  if (typeof wl === 'number') return wl;
  if (typeof wl === 'object') {
    const t0 = wl.at != null ? T(wl.at, sh) : sh.start;
    const dur = wl.dur ?? Math.max(0.1, sh.end - t0);
    const k = E.linear(clamp((t - t0) / Math.max(0.01, dur)));
    const stopT = wl.stopAt != null ? T(wl.stopAt, sh) : null;
    if (stopT != null && t >= stopT) {
      const ks = clamp((stopT - t0) / Math.max(0.01, dur));
      return lerp(wl.from ?? 0, wl.to ?? 0, ks);
    }
    return lerp(wl.from ?? 0, wl.to ?? 0, k);
  }
  return null;
}

// ============================================================== per-frame actor evaluation
function evalActor(A, t, sh) {
  const c = A.c; let pos = A.pos.clone(), yaw = A.yaw, moving = null;
  for (const m of A.moves) { if (t < m.t0) break; const k = clamp((t - m.t0) / (m.t1 - m.t0)); pos = m.from.clone().lerp(m.to, m.kind === 'slide' ? E.out(k) : k); if (t < m.t1) { moving = m; yaw = m.yaw; } else yaw = m.endYaw; }
  for (const tr of A.turns) { if (t < tr.t0) break; let d = ((tr.to - tr.from + 540) % 360) - 180; yaw = tr.from + d * E.inout(clamp((t - tr.t0) / (tr.t1 - tr.t0))); }
  let bs = A.bases[0]; for (const b of A.bases) if (t >= b.t) bs = b;
  const P = REST();
  blend(P, (BASES[bs.b] || BASES.idle)(t, A.ph, bs.o || {}), 1);

  // Determine active narration/actor emotion at time t
  let activeEmotion = A.emotions[0]?.e || 'neutral';
  for (const em of A.emotions) if (t >= em.t) activeEmotion = em.e;
  const activeLine = sh.lines_?.find(l => t >= l.capStart && t < l.capEnd);
  if (!A.a.emotion && activeLine?.activeEmotion && A.emotions.length <= 1) activeEmotion = activeLine.activeEmotion;

  // Apply emotion-driven posture overlay (shoulder tension, spine lean, head pitch/tilt, breath, tremble)
  const emMeta = applyEmotionPosture(P, activeEmotion, t, A.ph, SCALE_MODE === 'realistic' ? 0.9 : 0.7);

  if (moving) {
    const baseKind = moving.kind === 'wade' ? 'wade' : (moving.kind === 'run' ? 'run' : 'walk');
    const movePose = BASES[baseKind](t, A.ph, { speedScale: emMeta.walkSpeedScale });
    blend(P, movePose, clamp(Math.min((t - moving.t0) / .12, (moving.t1 - t) / .12)) || 1);
  }
  if (moving?.kind === 'sneak') blend(P, ACTIONS.sneak(t - moving.t0, 0, {}), 1);

  let faceOverride = null, talk = false;
  for (const a of A.acts) {
    const lt = t - a.t0; if (lt < 0 || (lt > a.dur + a.fade && !a.hold)) continue;
    const w = a.hold && lt > a.dur ? 1 : Math.min(clamp(lt / Math.max(.01, a.fade)), clamp((a.dur - lt) / Math.max(.01, a.fade) + (lt > a.dur ? 0 : 0)));
    const part = ACTIONS[a.n](lt * emMeta.gestureSpeed, clamp(lt / a.dur), { ...a.p, ph: A.ph }, { t, dur: a.dur, ph: A.ph });
    blend(P, part, a.hold && lt > a.dur ? 1 : w);
    if (part._face && w > .5) faceOverride = part._face;
    if (part._talk && w > .2) talk = true;
  }

  // Apply environment-aware reactions (rain shield/umbrella, water depth band, fire heat, wind lean)
  const curWaterY = waterLevelAt(sh, t);
  const wInfo = waterRelativeBand(curWaterY, pos.y, c.heightUnits || 5.76);
  const hasUmbrella = !!(A.a.hold && ((typeof A.a.hold === 'string' && A.a.hold === 'umbrella') || A.a.hold?.type === 'umbrella'));
  applyEnvironmentReaction(P, {
    weather: sh.weather || null,
    waterBand: wInfo.band,
    waterRatio: wInfo.ratio,
    hasUmbrella,
    fireNearby: !!sh.fireHazard,
    windStrength: sh.wind ?? 0,
  }, t, A.ph);
  A.waterBand = wInfo.band;

  // Dynamic gaze & head lookAt target (e.g. "wall_clock", "door_inside", actor name, or [x,y,z])
  let gazeX = 0, gazeY = 0;
  if (A.a.lookAt) {
    let targetPos = null;
    if (Array.isArray(A.a.lookAt)) targetPos = toV(A.a.lookAt);
    else if (sh.actors[A.a.lookAt]) targetPos = sh.actors[A.a.lookAt].pos.clone().add(V(0, (sh.actors[A.a.lookAt].c.heightUnits || 3.4) * 0.85, 0));
    else if (spotOf(sh.set, A.a.lookAt)) targetPos = toV(spotOf(sh.set, A.a.lookAt).pos);
    else if (A.a.lookAt === 'clock' && sh.set.clockPos) targetPos = V(...sh.set.clockPos);
    else if (A.a.lookAt === 'door' && sh.set.doorPos) targetPos = V(...sh.set.doorPos);
    if (targetPos) {
      const headW = pos.clone().add(V(0, (c.heightUnits || 3.4) * 0.86, 0));
      const dx = targetPos.x - headW.x, dy = targetPos.y - headW.y, dz = targetPos.z - headW.z;
      const distXZ = Math.max(0.1, Math.hypot(dx, dz));
      const targetYaw = Math.atan2(dx, dz) - deg(yaw);
      const wrapY = Math.atan2(Math.sin(targetYaw), Math.cos(targetYaw));
      const pitch = -Math.atan2(dy, distXZ);
      P.neck[1] = lerp(P.neck[1], clamp(wrapY, -0.78, 0.78), 0.72);
      P.neck[0] = lerp(P.neck[0], clamp(pitch, -0.58, 0.55), 0.72);
      gazeX = clamp(wrapY * 0.9, -1, 1);
      gazeY = clamp(pitch * 0.8, -1, 1);
    }
  }

  if (A.held && A.holdPose && !hasUmbrella && !A.acts.some(a => t >= a.t0 && t <= a.t0 + a.dur)) { const arm = A.heldArm; P[arm][0] = lerp(P[arm][0], -1.0, .85); }
  if (sh.fx.some(f => f.say != null && (f.on === A.c.name) && t >= f._t && t <= f._t + (f.dur ?? 1.4))) talk = true;
  let vis = !(A.a.hidden || (A.vis.length && A.vis[0].on)), sc = 1;
  for (const v of A.vis) if (t >= v.t) { vis = v.on; if (v.pop) { const k = clamp((t - v.t) / .22); if (v.on) sc = Math.max(.001, E.back(k)); else if (k < 1) { vis = true; sc = Math.max(.001, 1 - E.in(k)); } } }
  if (c.isGLTF) {
    let activeClip = A.a.clip || (moving ? (moving.kind === 'run' ? 'run' : 'walk') : 'idle');
    let clipT = t;
    for (const a of A.acts) {
      if (t >= a.t0 && (t <= a.t0 + a.dur || a.hold)) {
        activeClip = a.p.clip || a.n;
        clipT = Math.min(t - a.t0, a.hold ? a.dur : (t - a.t0));
      }
    }
    const played = c.sampleAnimation(activeClip, clipT, true);
    if (!played && c.applyProceduralMotion) c.applyProceduralMotion(t, activeClip, !!moving);
    if (sh.set.sampleHeight && !A.a.floating) pos.y = sh.set.sampleHeight(pos.x, pos.z);
    c.root.position.copy(pos); c.root.rotation.set(0, deg(yaw), 0); c.root.scale.setScalar(Math.max(.001, sc * (c.worldScale || 1))); c.root.visible = vis;
    A.now = { pos, yaw };
    return;
  }
  if (sh.set.sampleHeight && !A.a.floating) pos.y = sh.set.sampleHeight(pos.x, pos.z);
  P.scale = sc;
  applyPose(c, P, t);
  c.root.position.copy(pos); c.root.rotation.set(0, deg(yaw), 0); c.root.visible = vis;

  // Face expression + dynamic eye gaze + emotion fallback
  let ex = A.exprs[0].e; for (const e of A.exprs) if (t >= e.t) ex = e.e;
  if (!A.a.expr && A.exprs.length <= 1 && activeEmotion && activeEmotion !== 'neutral') ex = resolveEmotion(activeEmotion).expr;
  if (faceOverride) ex = faceOverride;
  const blinkP = 2.6 + (A.ph % 1.3); const bt = (t + A.ph) % blinkP; const blink = A.a.blink !== false && bt < .1;
  const mouthOpen = talk && (Math.sin(t * 17 + A.ph) + .5 * Math.sin(t * 29) > .1);
  applyFace(c, ex, { blink, mouthOpen, gazeX, gazeY });
  const tint = EXPRESSIONS[ex]?.tint; setTint(c, tint || A.a.tint, tint ? .42 : A.a.tint ? .4 : 0);
  if (A.held) A.held.obj.visible = vis;
  A.now = { pos, yaw };
}
function evalCrowd(cr, t, set = null) {
  for (const m of cr.members) {
    const c = m.c; c.root.visible = true; const P = REST(); blend(P, BASES.idle(t, m.ph), 1); let ex = cr.expr, talk = false;
    for (const a of cr.acts) { const lt = t - a.t0 - m.ph * .012; if (lt < 0 || lt > a.dur + a.fade) continue; const w = Math.min(clamp(lt / a.fade), clamp((a.dur - lt) / a.fade)); const part = ACTIONS[a.n](lt + m.ph, clamp(lt / a.dur), a.p, {}); blend(P, part, w); if (a.expr && lt >= 0) ex = a.expr; if (part._face) ex = part._face; if (part._talk) talk = true; }
    applyPose(c, P, t);
    const py = set?.sampleHeight ? set.sampleHeight(m.pos.x, m.pos.z) : m.pos.y;
    c.root.position.set(m.pos.x, py, m.pos.z); c.root.rotation.set(0, deg(m.yaw), 0);
    applyFace(c, ex, { blink: ((t + m.ph) % 3.1) < .1, mouthOpen: talk && Math.sin(t * 15 + m.ph) > 0 });
    const tint = EXPRESSIONS[ex]?.tint || cr.tint; setTint(c, tint, tint ? .5 : 0);
  }
}
function evalWalkers(n, t, set, offset = 0) {
  const z = set.walkZone || { x: [-14, 14], z: [-10, 2] };
  for (let i = 0; i < n; i++) {
    const c = npc(i + offset); const r = rng(500 + i); const zz = z.z[0] + r() * (z.z[1] - z.z[0]); const dir = r() < .5 ? 1 : -1; const sp = 2.2 + r() * 1.2; const span = z.x[1] - z.x[0];
    const x = z.x[0] + (((r() * span + dir * sp * t) % span) + span) % span;
    const P = REST(); blend(P, BASES.walk(t, r()), 1); applyPose(c, P, t);
    const y = set.sampleHeight ? set.sampleHeight(x, zz) : (set.name === 'street' ? .3 : set.name === 'city' ? .28 : 0);
    c.root.position.set(x, y, zz); c.root.rotation.set(0, dir * Math.PI / 2, 0); c.root.visible = true; applyFace(c, 'smile', {}); setTint(c, null, 0);
  }
}

// ============================================================== camera (world-scale aware!)
const SHOTSIZE = { extreme: { S: 2.5, k: 'head', o: -.08 }, close: { S: 3.9, k: 'head', o: -.5 }, medium: { S: 6.8, k: 'head', o: -1.45 }, cowboy: { S: 8.6, k: 'head', o: -2.35 }, full: { S: 10.5, k: 'feet', o: 3.3 }, wide: { S: 16, k: 'feet', o: 4.8 }, establishing: { S: 28, k: 'feet', o: 7 } };
const FROM = { front: 0, 'front-left': -35, 'front-right': 35, left: -80, right: 80, behind: 180, back: 180, 'behind-left': -150, 'behind-right': 150 };
function anchorOf(name, sh, t) {
  const A = sh.actors[name]; if (!A) return null;
  if (!A.headOff) {
    const ws = A.c.worldScale || 1;
    evalActor(A, sh.start + .001, sh); A.c.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3();
    A.c.neck.localToWorld(hp.set(0, 1.0, 0));
    A.headOff = hp.sub(A.c.root.position);
    if (A.headOff.length() < 0.2) A.headOff.set(0, 4.9 * ws, 0);
    evalActor(A, t, sh); A.nowT = t;
  }
  const pos = A.now && A.nowT === t ? A.now.pos : null;
  const p = pos || A.pos;
  return { feet: p.clone(), head: p.clone().add(A.headOff), yaw: A.yaw, worldScale: A.c.worldScale || 1 };
}
function targetsOf(on, sh, t) {
  const list = Array.isArray(on) && typeof on[0] !== 'number' ? on : [on];
  const out = [];
  for (const o of list) {
    if (o == null) continue;
    if (Array.isArray(o)) { const p = toV(o); out.push({ feet: p.clone().setY(p.y - 2.0), head: p, yaw: 0, worldScale: 1 }); continue; }
    if (o === 'clock' && sh.set.clockPos) { const p = V(...sh.set.clockPos); out.push({ feet: p.clone().setY(p.y - 0.9), head: p, yaw: 0, worldScale: 0.72 }); continue; }
    if (o === 'door' && sh.set.doorPos) { const p = V(...sh.set.doorPos); out.push({ feet: p.clone().setY(0), head: p.clone().setY(3.4), yaw: 0, worldScale: 0.78 }); continue; }
    if (o === 'crowd' && sh.crowd) { const ms = sh.crowd.members; const c = ms.reduce((a, m) => a.add(m.pos), V()).multiplyScalar(1 / ms.length); out.push({ feet: c, head: c.clone().add(V(0, 4.0 * (SCALE_MODE === 'realistic' ? 0.6 : 1), 0)), yaw: sh.crowd.members[0].yaw, spread: 10, worldScale: SCALE_MODE === 'realistic' ? 0.6 : 1 }); continue; }
    const a = anchorOf(o, sh, t); if (a) { out.push(a); continue; }
    const sp = spotOf(sh.set, o); if (sp) { const p = toV(sp.pos); out.push({ feet: p, head: p.clone().add(V(0, 3.0, 0)), yaw: sp.yaw || 0, worldScale: SCALE_MODE === 'realistic' ? 0.65 : 1 }); continue; }
    warn(`camera target "${o}" not found in shot ${sh.si + 1}`);
  }
  if (!out.length) out.push({ feet: V(0, 0, 5), head: V(0, 3.2, 5), yaw: 0, worldScale: 1 });
  return out;
}
function frameShot(spec, sh, t, fovIn) {
  const tg = targetsOf(spec.on ?? Object.keys(sh.actors)[0] ?? 'crowd', sh, t);
  const feet = tg.reduce((a, x) => a.add(x.feet), V()).multiplyScalar(1 / tg.length);
  const head = tg.reduce((a, x) => a.add(x.head), V()).multiplyScalar(1 / tg.length);
  const avgScale = tg.reduce((a, x) => a + (x.worldScale ?? 1), 0) / tg.length;
  let spread = 0; for (const a of tg) for (const b of tg) spread = Math.max(spread, Math.hypot(a.feet.x - b.feet.x, a.feet.z - b.feet.z)); spread = Math.max(spread, tg[0].spread || 0);
  const sizeKey = spec.shot || 'full';
  const size = SHOTSIZE[sizeKey] || SHOTSIZE.full;
  // Scale close/medium/full cleanly with actor worldScale; keep wide/establishing spacious for room context!
  const sMult = (sizeKey === 'establishing' || sizeKey === 'wide') ? Math.max(0.75, avgScale) : avgScale;
  let S = size.S * sMult;
  if (tg.length > 1 || spread) S = Math.max(S, (spread + 3.2 * sMult) / ASPECT);
  const lensKey = spec.lens ? (String(spec.lens).endsWith('mm') ? String(spec.lens) : `${spec.lens}mm`) : null;
  const lensPreset = lensKey ? LENS_PRESETS[lensKey] : null;
  const fov = fovIn ?? spec.fov ?? lensPreset?.fov ?? 50;
  const d = (S / 2) / Math.tan(deg(fov / 2));
  const look = size.k === 'head' ? head.clone().add(V(0, size.o * avgScale, 0)) : feet.clone().add(V(0, Math.min(size.o * avgScale, S * .36), 0));
  if (size.k === 'head' && tg.length > 1) look.y = head.y + size.o * avgScale;
  const yaw = (spec.yaw ?? (tg.length === 1 ? tg[0].yaw : 0)) + (typeof spec.from === 'number' ? spec.from : FROM[spec.from || 'front'] ?? 0) + (spec.side ?? 10);
  const ang = spec.angle || 'eye';
  let dy = { eye: .06 * d, low: -.42 * d, high: .5 * d, top: 1.1 * d, worm: -look.y + .5 }[ang] ?? .06 * d;
  let camY = look.y + dy; if (ang === 'low') camY = Math.max(feet.y + .45, camY);
  const horiz = Math.sqrt(Math.max(d * d * .25, d * d - (camY - look.y) ** 2));
  const pos = V(look.x + Math.sin(deg(yaw)) * horiz, camY, look.z + Math.cos(deg(yaw)) * horiz);
  if (spec.ruleOfThirds === 'left' || spec.ruleOfThirds === 'right') {
    const shift = (spec.ruleOfThirds === 'left' ? 1 : -1) * S * 0.16;
    const rightVec = V(Math.cos(deg(yaw)), 0, -Math.sin(deg(yaw)));
    look.addScaledVector(rightVec, shift);
  }
  if (spec.look) look.add(toV(spec.look)); if (spec.offset) pos.add(toV(spec.offset));
  return { pos, look, fov, S, lensPreset };
}
function applyMove(F, spec, u) {
  const move = spec.move || 'push'; const a = spec.amount ?? ({ push: .22, pull: .22, static: .04, 'zoom-in': .2, 'zoom-out': .2, 'crane-up': .5, 'crane-down': .5, 'track-left': .5, 'track-right': .5, 'orbit-left': .5, 'orbit-right': .5, handheld: 1 }[move] ?? .2);
  const e = (E[spec.ease || 'inout'] || E.inout)(u); const off = F.pos.clone().sub(F.look);
  const perp = V(off.z, 0, -off.x).normalize();
  switch (move) {
    case 'push': case 'static': case 'drift': F.pos = F.look.clone().add(off.multiplyScalar(lerp(1 + a / 2, 1 - a / 2, e))); break;
    case 'pull': F.pos = F.look.clone().add(off.multiplyScalar(lerp(1 - a / 2, 1 + a / 2, e))); break;
    case 'zoom-in': F.fov *= lerp(1, 1 - a, e); break;
    case 'zoom-out': F.fov *= lerp(1 - a, 1, e); break;
    case 'crane-up': case 'crane-down': { const k = a * F.S * .5 * (move === 'crane-up' ? 1 : -1); F.pos.y += lerp(-k, k, e); F.look.y += lerp(-k, k, e) * .25; F.pos.y = Math.max(.4, F.pos.y); break; }
    case 'track-left': case 'track-right': { const k = a * F.S * .9 * (move === 'track-right' ? 1 : -1); const o = perp.multiplyScalar(lerp(-k, k, e)); F.pos.add(o); F.look.add(o); break; }
    case 'orbit-left': case 'orbit-right': { const ang = deg(a * 45) * (move === 'orbit-right' ? 1 : -1) * lerp(-1, 1, e); const c = Math.cos(ang), s = Math.sin(ang); F.pos = F.look.clone().add(V(off.x * c + off.z * s, off.y, -off.x * s + off.z * c)); break; }
    case 'handheld': break;
    default: warn(`unknown camera move "${move}"`);
  }
  return F;
}
function cameraFor(sh, t) {
  const spec = sh.cam; const u = inv(sh.start, sh.end, t);
  if (spec.raw) { const a = spec.raw.from, b = spec.raw.to || a; const k = (E[spec.ease || 'inout'])(u); const F = { pos: toV(a.pos).lerp(toV(b.pos), k), look: toV(a.look).lerp(toV(b.look), k), fov: lerp(a.fov || 50, b.fov || a.fov || 50, k), S: 6 }; return finishCam(F, sh, t, spec); }
  let F = applyMove(frameShot(spec, sh, t), spec, u);
  if (spec.whip) { const w = spec.whip, t0 = T(w.at, sh), dur = w.dur ?? .26; const B = applyMove(frameShot({ ...spec, ...w, on: w.to ?? w.on, move: w.move || 'push' }, sh, t), { ...spec, move: w.move || 'push' }, u); const k = E.inout(inv(t0, t0 + dur, t)); if (k > 0) { F.pos.lerp(B.pos, k); F.look.lerp(B.look, k); F.fov = lerp(F.fov, B.fov, k); F.fov *= 1 + .12 * Math.sin(k * Math.PI); } }
  if (spec.crash) { const c = spec.crash, t0 = T(c.at, sh), dur = c.dur ?? .36; const C = frameShot({ ...spec, on: c.on ?? spec.on, shot: c.shot || 'close', angle: 'eye', from: c.from ?? spec.from }, sh, t); const k = E.in(inv(t0, t0 + dur, t)); if (k > 0) { const y = lerp(F.pos.y, C.pos.y, Math.pow(k, 3)); F.pos.lerp(C.pos, k); F.pos.y = Math.max(y, C.pos.y); F.look.lerp(C.look, k); F.fov = lerp(F.fov, C.fov * .95, k); if (t > t0 + dur) { const st = t - t0 - dur; F.pos.add(V(0, 0, 0)); F.settle = .06 * Math.exp(-st * 10) * Math.sin(st * 60); } } }
  return finishCam(F, sh, t, spec);
}
function finishCam(F, sh, t, spec) {
  let fov = F.fov, shake = 0;
  for (const f of sh.fx) {
    if (f.punch != null && t >= f._t) fov *= 1 - (f.punch === true ? .2 : f.punch) * E.out(clamp((t - f._t) / .13));
    if (f.shake != null && t >= f._t) { const dur = f.dur ?? .28, k = (t - f._t) / dur; if (k < 1) shake += (f.shake === true ? .1 : f.shake) * Math.pow(1 - k, 2); }
  }
  if (sh.cam.move === 'handheld' || sh.cam.handheld) F.pos.add(V(noise1(t * 1.7, 1) * .08, noise1(t * 1.3, 2) * .06, 0));
  camera.position.copy(F.pos); camera.fov = fov; camera.updateProjectionMatrix();
  if (shake) { camera.position.x += Math.sin(t * 97.3) * shake + Math.sin(t * 41.1) * shake * .6; camera.position.y += Math.sin(t * 83.7 + 1) * shake; }
  if (F.settle) camera.position.y += F.settle;
  camera.lookAt(F.look); if (shake) camera.rotateZ(Math.sin(t * 61.7) * shake * .04);
  if (spec.roll) camera.rotateZ(deg(spec.roll));
  // shadows + rim backlight follow the subject
  const span = clamp(F.S * 1.6, 10, 40);
  sun.target.position.copy(F.look).setY(0);
  sun.position.copy(sun.target.position).add(curSunDir.clone().multiplyScalar(42));
  const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 125; sc.updateProjectionMatrix();
  rim.target.position.copy(F.look);
  rim.position.copy(F.look).add(V(-curSunDir.x, 0.55, -curSunDir.z).normalize().multiplyScalar(28));
  return F;
}

// ============================================================== moods & 13 cinematic looks + time-of-day aliases
let curSunDir = V(16, 26, 16).normalize(); let curMood = null, curSetForMood = null, curLook = null, curEnvProfile = null;
const MOODS = {
  day:    LOOKS['pixar-day'],
  morning: LOOKS['pixar-day'],
  noon:   LOOKS['pixar-day'],
  sunrise: LOOKS['golden-hour'],
  sunset: LOOKS['golden-hour'],
  dusk:   LOOKS['blue-hour'],
  night:  { top: '#04091c', hor: '#11224d', bot: '#060c1f', fog: ['#0a1632', 0.0052], hemi: ['#3b589c', '#0e1424', 0.68], sun: ['#9cb8f8', 0.78, [-12, 26, 12]], rim: ['#ffca88', 0.88], sunAmt: 0.0, stars: 1, clouds: 0, cloudAmt: 0, bloom: [0.28, 0.9], exp: 1.04, envI: 0.38, tint: 'rgba(40,70,150,0.04)', sat: 1.12, con: 1.08, bri: 1.0, vig: 0.36 },
  ...LOOKS,
};
function setMood(mood, set) {
  if (mood === curMood && set === curSetForMood) return; curMood = mood; curSetForMood = set;
  const resolvedMood = TIME_OF_DAY_LOOKS[mood] || mood;
  const m = MOODS[mood] || MOODS[resolvedMood] || MOODS.day;
  if (!MOODS[mood] && !TIME_OF_DAY_LOOKS[mood]) warn(`unknown mood/look "${mood}"`);
  curLook = m;
  skySys.applyLook(m, MOODS[mood] ? mood : resolvedMood, set, BASIC_MODE);
  scene.fog.color.set(m.fog[0]);
  if (BASIC_MODE) {
    renderer.shadowMap.enabled = false;
    scene.fog.density = 0.0002;
    hemi.color.set('#ffffff'); hemi.groundColor.set('#999999'); hemi.intensity = 1.45;
    sun.color.set('#ffffff'); sun.intensity = 0.85; sun.castShadow = false;
    rim.intensity = 0; scene.environment = null; scene.environmentIntensity = 0;
    bloom.strength = 0; bloom.threshold = 10; renderer.toneMappingExposure = 1.0;
    camLight.intensity = 0; nightFill.intensity = 0;
    set.setMood?.('day');
    return;
  }
  const intFactor = set.interior ? 0.52 : 1.0;
  hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2] * (set.interior ? 0.65 : 1.0);
  sun.color.set(m.sun[0]); sun.intensity = m.sun[1] * (set.interior ? 0.36 : 1.0);
  curSunDir = V(...m.sun[2]).normalize();
  setGlobalSSSLightDir(curSunDir);
  rim.color.set(m.rim[0]); rim.intensity = m.rim[1] * intFactor;
  scene.environment = skySys.buildEnvForLook(pmrem, MOODS[mood] ? mood : 'day', m, ENV_CACHE);
  scene.environmentIntensity = (set.interior ? 0.28 : 1.0) * (m.envI ?? 0.55);
  scene.background = null;
  bloom.strength = m.bloom[0]; bloom.threshold = Math.max(0.82, m.bloom[1]);
  renderer.toneMappingExposure = style.exposure ?? m.exp;
  camLight.intensity = (mood === 'night' || mood === 'horror') ? (set.interior ? 3.5 : 4.2) : 0;
  const nl = set.nightLight;
  if ((mood === 'night' || mood === 'neon-night' || mood === 'blue-hour') && nl) {
    nightFill.position.set(...nl.pos); nightFill.color.set(nl.color); nightFill.intensity = nl.intensity;
  } else nightFill.intensity = 0;
  const legacyMood = (mood === 'golden-hour' || mood === 'sunset' || mood === 'sunrise') ? 'sunset'
    : (['night', 'neon-night', 'cyberpunk', 'horror', 'blue-hour', 'dusk'].includes(mood) ? 'night' : 'day');
  set.setMood?.(legacyMood);
}
function moodAt(sh, t) {
  let m = sh.look || sh.timeOfDay || sh.mood || story.look || 'day';
  for (const f of sh.fx) {
    if (f.look && t >= f._t) m = f.look;
    if (f.mood && t >= f._t) m = f.mood;
    if (f.flicker && t >= f._t) { const until = f.until != null ? T(f.until, sh) : sh.end; if (t < until) { const seq = f.flicker, every = f.every || .22; m = seq[Math.floor((t - f._t) / every) % seq.length]; } else m = f.end || f.flicker[f.flicker.length - 1]; }
  }
  return m;
}

// ============================================================== weather / atmospheric particles (modular)
const atmoSys = createAtmosphereSystem(scene);
function weatherAt(sh, t) {
  let w = sh.weather || null;
  for (const f of sh.fx) if (f.weather && t >= f._t) { const until = f.until != null ? T(f.until, sh) : sh.end; if (t < until) w = f.weather; }
  return w;
}

// ============================================================== cinematic VFX (fireball, sparks, sunbeams)
const VFX_POOL = { fireballs: new Map(), sparks: new Map(), sunbeams: null };
const FIRE_PUFF_TEX = canvasTex(128, 128, (g, w, h) => {
  const q = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  q.addColorStop(0, 'rgba(255,255,255,1)');
  q.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  q.addColorStop(0.7, 'rgba(255,255,255,0.28)');
  q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, w, h);
});
function getFireball(key) {
  if (VFX_POOL.fireballs.has(key)) return VFX_POOL.fireballs.get(key);
  const g = new THREE.Group();
  const r = rng(hash(key) + 17);
  const puffs = [];
  for (let i = 0; i < 28; i++) {
    const isSmoke = i >= 18;
    const isCore = i < 6;
    const col = isSmoke ? '#261e1c' : isCore ? '#fff6bd' : (i % 2 ? '#ff6a14' : '#ffaa20');
    const mat = new THREE.SpriteMaterial({
      map: FIRE_PUFF_TEX, color: col, transparent: true, opacity: isSmoke ? 0.65 : 0.88,
      depthWrite: false, blending: isSmoke ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(mat);
    const dx = (r() - .5) * (isCore ? 1.2 : 2.8);
    const dy = (r() - .25) * (isSmoke ? 3.8 : 2.4);
    const dz = (r() - .5) * (isCore ? 1.2 : 2.4);
    const sz = isSmoke ? (2.6 + r() * 2.2) : isCore ? (1.8 + r() * 1.2) : (2.2 + r() * 1.8);
    g.add(sp);
    puffs.push({ sp, dx, dy, dz, sz, isSmoke, isCore, ph: r() * 6.28 });
  }
  const light = new THREE.PointLight('#ff9233', 0, 55, 1.4);
  g.add(light);
  g.visible = false; scene.add(g);
  const obj = { g, puffs, light };
  VFX_POOL.fireballs.set(key, obj); return obj;
}
function getSparks(key, count = 60) {
  if (VFX_POOL.sparks.has(key)) return VFX_POOL.sparks.get(key);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const r = rng(hash(key));
  const vel = Array.from({ length: count }, () => ({ vx: (r() - .5) * 18, vy: 4 + r() * 14, vz: (r() - .5) * 18 }));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffd166', size: .38, transparent: true, opacity: .95, depthWrite: false }));
  pts.visible = false; scene.add(pts);
  const obj = { pts, vel, geo };
  VFX_POOL.sparks.set(key, obj); return obj;
}
function getSunbeams() {
  if (VFX_POOL.sunbeams) return VFX_POOL.sunbeams;
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#ffe6b0', transparent: true, opacity: .075, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 4; i++) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(4.5 + i * 1.4, 34, 16, 1, true), mat);
    beam.position.set(-10 + i * 6.5, 11, -8 - i * 2.5);
    beam.rotation.z = -0.45;
    g.add(beam);
  }
  g.visible = false; scene.add(g);
  VFX_POOL.sunbeams = g; return g;
}

// ============================================================== scene state per frame
function syncContactShadow(c) {
  if (!c.shadowDisc) return;
  if (!c.root.visible || BASIC_MODE) { c.shadowDisc.visible = false; return; }
  const lift = Math.max(0, c.hips.position.y - 2.0 + c.body.position.y);
  const sc = clamp(1.0 - lift * 0.14, 0.45, 1.1) * c.root.scale.x;
  c.shadowDisc.visible = true;
  c.shadowDisc.position.set(c.root.position.x, c.root.position.y + 0.025, c.root.position.z);
  c.shadowDisc.scale.setScalar(sc);
  c.shadowDisc.material.opacity = clamp(0.62 - lift * 0.12, 0.15, 0.62);
}

let lastShot = null;
const bulbs = new Map();
function stageFrame(t) {
  const sh = SHOTS.find(s => t >= s.start && t < s.end) || SHOTS[SHOTS.length - 1];
  if (lastShot !== sh) {
    for (const s of SHOTS) { s.set.group.visible = false; s.props.forEach(p => p.pr.obj.visible = false); }
    for (const c of Object.values(CAST)) { c.root.visible = false; if (c.shadowDisc) c.shadowDisc.visible = false; }
    for (const c of NPCS) { c.root.visible = false; if (c.shadowDisc) c.shadowDisc.visible = false; }
    for (const b of bulbs.values()) b.obj.visible = false; for (const p of HELD) p.obj.visible = false;
    for (const fb of VFX_POOL.fireballs.values()) { fb.g.visible = false; fb.light.intensity = 0; }
    for (const sp of VFX_POOL.sparks.values()) sp.pts.visible = false;
    sh.set.group.visible = true; lastShot = sh;
  }
  for (const A of Object.values(sh.actors)) { evalActor(A, t, sh); A.nowT = t; syncContactShadow(A.c); }
  for (const c of NPCS) { c.root.visible = false; if (c.shadowDisc) c.shadowDisc.visible = false; }
  if (sh.walkers) evalWalkers(sh.walkers, t, sh.set, sh.crowd ? sh.crowd.members.length : 0);
  if (sh.crowd) evalCrowd(sh.crowd, t, sh.set);
  for (const c of NPCS) if (c.root.visible) syncContactShadow(c);
  for (const p of sh.props) {
    let pos = p.pos.clone();
    if (p.mv) { const k = E.inout(inv(p.mv.t0, p.mv.t0 + p.mv.dur, t)); pos.lerp(p.mv.to, k); }
    if (sh.set.sampleHeight && !p.spec.floating && p.spec.at == null) pos.y = sh.set.sampleHeight(pos.x, pos.z);
    p.pr.obj.position.copy(pos); p.pr.obj.rotation.y = deg(p.yaw); p.pr.obj.visible = true; p.pr.update?.(t);
  }
  sh.set.update?.(t);
  // v6.0 Interactive room controllers (water level, wall clock ticking/stop, door rattle/open)
  if (sh.set.setWaterLevel) {
    sh.set.setWaterLevel(waterLevelAt(sh, t), t);
  }
  if (sh.set.setClockState) {
    const cStopT = sh.clockStopAt != null ? T(sh.clockStopAt, sh) : null;
    const cStopped = cStopT != null && t >= cStopT;
    const effT = (sh.clockBaseTime ?? 0) + ((cStopped ? cStopT : t) * (sh.clockSpeed ?? 1.0));
    sh.set.setClockState({ effT, stopped: cStopped, highlight: sh.clockHighlight ?? 0 });
  }
  if (sh.set.setDoorState) {
    let openAngle = sh.doorOpenAngle ?? 0;
    let rattle = 0;
    if (sh.doorOpenAt != null) {
      const oT = T(sh.doorOpenAt, sh);
      if (t >= oT) {
        const k = E.out(clamp((t - oT) / (sh.doorOpenDur ?? 0.65)));
        openAngle = lerp(sh.doorOpenAngle ?? 0, sh.doorOpenTo ?? 1.15, k);
      }
    }
    if (sh.doorRattleAt != null) {
      const rT = T(sh.doorRattleAt, sh);
      if (t >= rT && t <= rT + (sh.doorRattleDur ?? 0.85)) {
        rattle = Math.sin((t - rT) * 44) * 0.045;
      }
    }
    sh.set.setDoorState({ openAngle, rattle });
  }
  for (const A of Object.values(sh.actors)) A.held?.update?.(t);
  // 3D bulbs
  for (const f of sh.fx) if (f.bulb) { const key = sh.si + ':' + f.bulb + ':' + f._t; if (!bulbs.has(key)) { const b = makeProp('bulb'); scene.add(b.obj); bulbs.set(key, b); } const b = bulbs.get(key); const A = sh.actors[f.bulb]; if (!A) { warn(`bulb target ${f.bulb} missing`); continue; } const on = t >= f._t; b.obj.visible = on; if (on) { const hp = A.c.neck.localToWorld(V(0, 2.1, 0)); const k = inv(f._t, f._t + .45, t); b.obj.position.copy(hp); b.obj.position.y += .25 * Math.sin((t - f._t) * 9) * (1 - inv(f._t, f._t + .6, t)); b.obj.scale.setScalar(Math.max(.001, E.elastic(k) * .72 * (A.c.worldScale || 1))); b.obj.rotation.z = .25 * Math.sin((t - f._t) * 14) * (1 - inv(f._t, f._t + .6, t)); } }
  // Fireball explosions (billowing fire + smoke plume)
  for (const f of sh.fx) if (f.fireball) {
    const key = sh.si + ':fb:' + f._t; const fb = getFireball(key); const dur = f.dur ?? 1.25; const lt = t - f._t;
    if (lt >= 0 && lt <= dur && !BASIC_MODE) {
      const k = lt / dur; const baseSc = f.scale ?? 1.8;
      fb.g.visible = true; fb.g.position.copy(toV(f.fireball)); fb.g.scale.setScalar(1);
      for (const p of fb.puffs) {
        const exp = 0.25 + E.out(clamp(k * (p.isSmoke ? 1.0 : 1.7))) * 2.3;
        const rise = p.isSmoke ? k * 5.2 * baseSc : k * 2.0 * baseSc;
        p.sp.position.set(p.dx * exp * baseSc, p.dy * exp * baseSc + rise, p.dz * exp * baseSc);
        const s = p.sz * baseSc * (0.45 + k * (p.isSmoke ? 1.65 : 1.1));
        p.sp.scale.set(s, s, 1);
        p.sp.material.opacity = p.isSmoke
          ? clamp(Math.sin(k * Math.PI) * 0.65, 0, 0.65)
          : clamp((1 - k * (p.isCore ? 1.35 : 1.05)) * 0.9, 0, 0.9);
      }
      fb.light.intensity = 90 * (1 - k);
    } else { fb.g.visible = false; fb.light.intensity = 0; }
  }
  // Flying sparks
  for (const f of sh.fx) if (f.sparks) {
    const key = sh.si + ':sp:' + f._t; const sp = getSparks(key, f.count || 60); const dur = f.dur ?? 0.9; const lt = t - f._t;
    if (lt >= 0 && lt <= dur && !BASIC_MODE) {
      const org = toV(f.sparks); const arr = sp.geo.attributes.position.array;
      sp.vel.forEach((v, i) => { arr[i * 3] = org.x + v.vx * lt; arr[i * 3 + 1] = org.y + v.vy * lt - 9.8 * lt * lt; arr[i * 3 + 2] = org.z + v.vz * lt; });
      sp.geo.attributes.position.needsUpdate = true;
      sp.pts.material.opacity = clamp(1 - lt / dur, 0, 1);
      sp.pts.visible = true;
    } else sp.pts.visible = false;
  }
  const activeMood = moodAt(sh, t);
  const activeWeather = weatherAt(sh, t);
  setMood(activeMood, sh.set);
  const envProf = resolveEnvironmentProfile(sh.set.name, activeMood, activeWeather, sh.setOpts || {});
  curEnvProfile = envProf;
  if (!BASIC_MODE && !sh.set.noSky && !sh.set.interior) {
    const m = curLook || MOODS.day;
    scene.fog.density = m.fog[1] * envProf.fogScale;
  } else {
    scene.fog.density = 0.0002;
  }
  const F = cameraFor(sh, t);
  const sbOn = (sh.sunbeams || sh.fx.some(f => f.sunbeams && t >= f._t) || (envProf.autoSunbeams && QUALITY.sunbeams)) && !BASIC_MODE && !sh.set.interior;
  skySys.update(t, F.look, sbOn);
  const wind = sh.wind ?? envProf.windStrength;
  const rainAmt = (activeWeather === 'rain' || activeWeather === 'storm') ? 1.0 : (envProf.rainAmt ?? 0.0);
  updateVegetationWind(t, BASIC_MODE ? 0 : wind);
  setGlobalMaterialTime(t);
  setGlobalCausticsTime(t);
  setGlobalRainAmt(BASIC_MODE ? 0 : rainAmt);
  setGlobalWetness(BASIC_MODE ? 0 : (sh.wetness ?? envProf.wetness));
  const particleKind = activeWeather || envProf.autoParticles;
  atmoSys.update({
    kind: BASIC_MODE ? null : particleKind,
    t,
    center: F.look,
    mistDensity: sh.mist ?? (envProf.autoMist ? envProf.mistDensity : 0),
    mistColor: envProf.mistColor,
    mistHeight: envProf.mistHeight,
    volumetricDust: sh.volumetricDust ?? envProf.volumetricDust,
    dustColor: envProf.dustColor,
    enabled: !BASIC_MODE && !sh.set.noSky,
  });
  if (sh.set.waters?.length) {
    for (const w of sh.set.waters) {
      w.syncAtmosphere({
        skyColor: curLook?.hor || '#9cc9ff',
        sunDir: curSunDir,
        sunColor: curLook?.sun?.[0] || '#fff4dc',
        fogColor: scene.fog.color,
        fogDensity: scene.fog.density,
        rainAmt,
      });
    }
  }
  scene.updateMatrixWorld(true);
  return { sh, F, envProf };
}

// ============================================================== compositor + multi-sample accumulation
const out = document.createElement('canvas'); out.width = W; out.height = H; const ctx = out.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const tctx = tmp.getContext('2d');
const toScreen = (v) => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H, z: p.z }; };
const handsOf = (A) => {
  const hL = A.c.armL.userData?.hand || A.c.armL;
  const hR = A.c.armR.userData?.hand || A.c.armR;
  return hL.getWorldPosition(V()).add(hR.getWorldPosition(V())).multiplyScalar(0.5);
};
const headOf = (A) => A.c.neck.localToWorld(V(0, 1.35, 0));
function blurWindows(sh) { const w = []; const c = sh.cam; if (c.whip) { const t0 = T(c.whip.at, sh); w.push([t0 - .02, t0 + (c.whip.dur ?? .26) + .02]); } if (c.crash) { const t0 = T(c.crash.at, sh); w.push([t0, t0 + (c.crash.dur ?? .36)]); } if (sh.blur) w.push([T(sh.blur[0], sh), T(sh.blur[1], sh)]); return w; }
const grainCanvas = (() => {
  const c = document.createElement('canvas'); c.width = 160; c.height = 160;
  const g = c.getContext('2d'); const id = g.createImageData(160, 160); const r = rng(404);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0); return c;
})();

function renderAccumulated(t, sh0, N, shutter, aperture, focusDist, softSun, frameIndex = 0) {
  const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
  for (let j = 0; j < N; j++) {
    const jt = N > 1 ? ((j / (N - 1)) - 0.5) * shutter : 0;
    const tj = clamp(t + jt, sh0.start, sh0.end - 1e-4);
    const { sh, F, envProf } = stageFrame(tj);
    if (N > 1 && aperture > 0) {
      const ang = j * 2.3999632;
      const rad = Math.sqrt((j + 0.5) / N) * aperture;
      camera.getWorldDirection(fwd);
      right.crossVectors(fwd, V(0, 1, 0)).normalize();
      up.crossVectors(right, fwd).normalize();
      const target = camera.position.clone().addScaledVector(fwd, focusDist);
      camera.position.addScaledVector(right, Math.cos(ang) * rad).addScaledVector(up, Math.sin(ang) * rad);
      camera.lookAt(target);
      if (sh0.cam.roll) camera.rotateZ(deg(sh0.cam.roll));
    }
    if (N > 1 && softSun > 0) {
      const ang = j * 2.3999632 + 1.1;
      const sr = Math.sqrt((j + 0.5) / N) * softSun;
      sun.position.x += Math.cos(ang) * sr;
      sun.position.z += Math.sin(ang) * sr;
    }
    if (!BASIC_MODE && sh.set.waters?.length) {
      for (const w of sh.set.waters) w.renderReflection(renderer, scene, camera);
    }
    post.configureGrade({
      look: curLook || MOODS.day,
      style,
      basicMode: BASIC_MODE,
      t: tj,
      frameIndex: frameIndex * N + j,
      heatHaze: !!envProf?.heatHaze,
      moodName: moodAt(sh, tj),
    });
    void F;
    post.render();
    ctx.globalAlpha = 1 / (j + 1);
    ctx.drawImage(renderer.domElement, 0, 0);
  }
  ctx.globalAlpha = 1;
}

function frame(i) {
  const t = i / FPS; const sh0 = SHOTS.find(s => t >= s.start && t < s.end) || SHOTS[SHOTS.length - 1];
  const blurOn = blurWindows(sh0).some(([a, b]) => t >= a && t <= b);
  const qDefSamples = BASIC_MODE ? 1 : (QUALITY.defaultSamples || 1);
  const reqSamples = BASIC_MODE ? 1 : (SAMPLE_OVERRIDE ?? sh0.cam.samples ?? style.samples ?? (blurOn && SCALE >= 1 ? (style.blurSamples || 8) : qDefSamples));
  const shutter = (sh0.cam.shutter ?? style.shutter ?? 0.9) / FPS;
  const { sh, F } = stageFrame(t);
  let focusDist = sh0.cam.focus ?? camera.position.distanceTo(F.look);
  if (sh0.cam.focusTo != null) {
    const fStart = sh0.cam.focusAt != null ? T(sh0.cam.focusAt, sh0) : sh0.start;
    const fDur = sh0.cam.focusDur ?? 0.8;
    const fk = E.inout(inv(fStart, fStart + fDur, t));
    focusDist = lerp(focusDist, sh0.cam.focusTo, fk);
  }
  const rawAp = sh0.cam.aperture ?? style.aperture ?? F.lensPreset?.aperture ?? (reqSamples > 1 ? 0.08 : 0);
  const aperture = BASIC_MODE ? 0 : (reqSamples < 12 ? Math.min(rawAp, 0.075) : rawAp);
  const softSun = BASIC_MODE ? 0 : (style.shadowSoftness ?? (reqSamples > 1 ? 1.8 : 0));
  const lk = curLook || MOODS.day;
  ctx.filter = 'none'; ctx.globalAlpha = 1;
  renderAccumulated(t, sh0, Math.max(1, Math.round(reqSamples)), shutter, aperture, focusDist, softSun, i);
  stageFrame(t);
  if (!BASIC_MODE && lk?.tint) { ctx.fillStyle = lk.tint; ctx.fillRect(0, 0, W, H); }
  const age = t - sh.start; const tin = typeof sh.in === 'string' ? { type: sh.in } : (sh.in || {});
  if (tin.type === 'zoom' && age < .18) { tctx.drawImage(out, 0, 0); const k = 1 - age / .18; for (let j = 1; j <= 5; j++) { const s = 1 + .05 * j * k; ctx.globalAlpha = .22 * k; ctx.drawImage(tmp, W / 2 - W * s / 2, H / 2 - H * s / 2, W * s, H * s); } ctx.globalAlpha = 1; }
  if (tin.type === 'whip' && age < .14) { tctx.drawImage(out, 0, 0); const k = 1 - age / .14; for (let j = 1; j <= 6; j++) { ctx.globalAlpha = .2 * k; ctx.drawImage(tmp, -j * 24 * k, 0); } ctx.globalAlpha = 1; }
  if (tin.type === 'glitch' && age < .16) { tctx.drawImage(out, 0, 0); const r = rng(Math.floor(t * 60)); for (let j = 0; j < 9; j++) { const y = r() * H, h = 10 + r() * 60, dx = (r() - .5) * 60; ctx.drawImage(tmp, 0, y, W, h, dx, y, W, h); } ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .35; ctx.drawImage(tmp, 8, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  for (const f of sh.fx) if (f.stamp != null) { const a = t - f._t; if (a >= .1 && a < .28) { tctx.drawImage(out, 0, 0); const k = 14 * Math.pow(1 - (a - .1) / .18, 2); ctx.drawImage(tmp, Math.sin(t * 190) * k - W * .02, Math.cos(t * 170) * k - H * .02, W * 1.04, H * 1.04); } }
  if (!BASIC_MODE) OV.vignette(ctx, W, H, style.vignette ?? lk.vig ?? .38);
  if (!BASIC_MODE && style.grain) { ctx.save(); ctx.globalAlpha = style.grain === true ? 0.035 : Number(style.grain); ctx.globalCompositeOperation = 'overlay'; const pat = ctx.createPattern(grainCanvas, 'repeat'); ctx.translate((i * 37) % 160, (i * 71) % 160); ctx.fillStyle = pat; ctx.fillRect(-160, -160, W + 320, H + 320); ctx.restore(); }
  const S2 = SCALE; ctx.save(); ctx.scale(S2, S2); const W2 = W / S2, H2 = H / S2; const scr = (v) => { const p = toScreen(v); return { x: p.x / S2, y: p.y / S2 }; };
  for (const A of Object.values(sh.actors)) for (const a of A.acts) { if (a.n === 'clap' && a.p.burst !== false && (a.p.burst || style.clapBursts)) for (const tt of clapTimes(a.t0, a.dur, a.p.rate || 4.5).slice(0, a.p.burst === 'all' ? 99 : 2)) OV.drawBurst(ctx, t, tt, scr(handsOf(A))); }
  for (const f of sh.fx) {
    const A = f.on ? sh.actors[f.on] : null;
    if (f.burst) { const B = sh.actors[f.burst]; if (B) OV.drawBurst(ctx, t, f._t, scr(handsOf(B))); }
    if (f.sparkle) { const B = sh.actors[f.sparkle]; const p = B ? headOf(B).add(V(0, f.sparkle && sh.fx.some(x => x.bulb === f.sparkle) ? 1.4 : .2, 0)) : toV(f.sparkle); OV.drawSparkles(ctx, t, f._t, scr(p)); }
    if (f.glint) { const B = sh.actors[f.glint]; const p = B ? B.c.neck.localToWorld(V(.5, .9, .7)) : toV(f.glint); OV.drawGlint(ctx, t, f._t, scr(p)); }
    if (f.icon && A) OV.drawFloatIcon(ctx, t, f._t, f.dur ?? 1.2, scr(headOf(A)), f.icon, f.size || 90);
    if (f.icon && !A && f.pos) OV.drawFloatIcon(ctx, t, f._t, f.dur ?? 1.2, { x: f.pos[0] * W2, y: f.pos[1] * H2 }, f.icon, f.size || 110);
    if (f.say != null && A) OV.drawBubble(ctx, W2, H2, t, f._t, f.dur ?? 1.4, scr(headOf(A)), f.say, f);
  }
  for (const f of sh.fx) if (f.stamp != null) OV.drawStamp(ctx, W2, H2, t, f._t, typeof f.stamp === 'string' ? { text: f.stamp } : f.stamp);
  for (const f of sh.fx) if (f.sign != null) { const o = typeof f.sign === 'string' ? { text: f.sign } : f.sign; const until = f.until != null ? T(f.until, sh) : 1e9; if (t < until) OV.drawSign(ctx, W2, H2, t, f.instant ? f._t - 1 : f._t, o); }
  // Tag-free captions guaranteed free of [emotion] delivery tags
  if (sh.captions !== false && style.captions !== false) {
    const l = sh.lines_.find(l => t >= l.capStart && t < l.capEnd && (l.captionText || l.text) && !l.nocap);
    if (l) OV.drawCaption(ctx, W2, H2, OV.parseCaption(l.captionText || l.text), t - l.capStart, style.caption || {});
  }
  for (const f of sh.fx) if (f.title) OV.drawTitle(ctx, W2, H2, t, f._t, f.dur ?? 1.0, typeof f.title === 'string' ? { text: f.title, style: f.style, bg: f.bg, color: f.color, size: f.size } : f.title);
  if (tin.type === 'flash') OV.flash(ctx, W2, H2, 1 - clamp(age / .15));
  if (tin.type === 'fade') OV.flash(ctx, W2, H2, 1 - clamp(age / (tin.dur || .3)), '#000');
  const tout = typeof sh.out === 'string' ? { type: sh.out } : (sh.out || {}); if (tout.type === 'fade') OV.flash(ctx, W2, H2, clamp((t - (sh.end - (tout.dur || .3))) / (tout.dur || .3)), '#000');
  for (const f of sh.fx) { if (f.flash && t >= f._t) OV.flash(ctx, W2, H2, 1 - clamp((t - f._t) / .15), f.color || '#ffffff'); if (f.fade && t >= f._t) OV.flash(ctx, W2, H2, f.fade === 'out' ? clamp((t - f._t) / (f.dur || .4)) : 1 - clamp((t - f._t) / (f.dur || .4)), '#000'); }
  if (style.progress) OV.progressBar(ctx, W2, H2, t / DURATION, style.highlight);
  ctx.restore();
  return out.toDataURL('image/jpeg', Number(Q.get('q') || .93));
}

// ============================================================== sound events (for the mixer)
function events() {
  const ev = []; const add = (t, sfx, gain = 1, why = '') => { if (sfx && t >= 0 && t <= DURATION) ev.push({ t: +t.toFixed(3), sfx, gain, why }); };
  const pick = (f, def, g = 1) => { if (f.sfx === false) return; add(f._t + (f.sfxOffset || 0), f.sfx || def, (f.gain ?? 1) * g, Object.keys(f).find(k => !k.startsWith('_') && k !== 'at') || ''); };
  SHOTS.forEach((sh, si) => {
    if (si > 0 && style.cutSfx) add(sh.start, style.cutSfx === true ? 'tick' : style.cutSfx, style.cutGain ?? .35, 'cut');
    const tin = typeof sh.in === 'string' ? sh.in : sh.in?.type; if (tin) add(sh.start, { flash: 'flash', zoom: 'whoosh', whip: 'whoosh', glitch: 'glitch', fade: null }[tin], .8, 'transition');
    let prevMood = sh.mood || 'day';
    for (const f of sh.fx) {
      if (f.mood) { pick(f, f.mood === 'night' ? 'night_hit' : 'day_chime', f.mood === 'night' ? 1 : .7); prevMood = f.mood; }
      if (f.flicker) { const until = f.until != null ? T(f.until, sh) : sh.end, every = f.every || .22; for (let tt = f._t, k = 0; tt < until - .01; tt += every, k++) add(tt, f.sfx || (f.flicker[k % f.flicker.length] === 'night' ? 'night_hit' : 'day_chime'), .55, 'flicker'); }
      if (f.punch != null) pick(f, 'swish', .7); if (f.shake != null && (f.shake === true || f.shake >= .08)) pick(f, 'impact', clamp((f.shake === true ? .1 : f.shake) * 7, .4, 1));
      if (f.sign != null && !f.instant) pick(f, 'pop'); if (f.stamp != null) pick(f, 'stamp'); if (f.bulb) pick(f, 'ding'); if (f.sparkle || f.glint) pick(f, 'sparkle', .8);
      if (f.icon) pick(f, { zzz: 'snore', exclaim: 'alert', question: 'boop', heart: 'pop_small', anger: 'grr' }[f.icon] || 'pop_small', .8);
      if (f.say != null) pick(f, 'blip', .5); if (f.title) pick(f, (f.style || f.title.style) === 'banner' ? 'pop' : 'whoosh', .8);
      if (f.flash) pick(f, 'flash'); if (f.sfx && !['mood', 'flicker', 'punch', 'shake', 'sign', 'stamp', 'bulb', 'sparkle', 'glint', 'icon', 'say', 'title', 'flash'].some(k => f[k] != null)) add(f._t, f.sfx, f.gain ?? 1, 'sfx');
    }
    void prevMood;
    if (sh.cam.whip) add(T(sh.cam.whip.at, sh), 'whoosh', 1, 'whip');
    if (sh.cam.crash) { const t0 = T(sh.cam.crash.at, sh); add(t0 - .05, 'whoosh_long', 1, 'crash'); add(t0 + (sh.cam.crash.dur ?? .36), 'impact', .8, 'crash'); }
    for (const A of Object.values(sh.actors)) {
      for (const a of A.acts) {
        if (a.p.sfx === false) continue; const g = a.p.gain ?? 1;
        if (a.n === 'clap') clapTimes(a.t0, a.dur, a.p.rate || 4.5).forEach(tt => add(tt, a.p.sfx || 'clap', .9 * g, 'clap'));
        if (a.n === 'slam') slamTimes(a.t0, a.dur, a.p.times || 1).forEach(tt => add(tt, a.p.sfx || 'impact', .9 * g, 'slam'));
        if (a.n === 'jump') add(a.t0, a.p.sfx || 'boing', .8 * g, 'jump');
        if (a.n === 'fall' || a.n === 'faint') add(a.t0 + a.dur * .62, a.p.sfx || 'thud', g, a.n);
        if (a.n === 'spin') add(a.t0, a.p.sfx || 'whoosh', .7 * g, 'spin');
        if (a.p.sfx && !['clap', 'slam', 'jump', 'fall', 'faint', 'spin'].includes(a.n)) add(a.t0, a.p.sfx, g, a.n);
      }
      for (const v of A.vis) if (v.pop) add(v.t, v.on ? 'pop' : 'poof', .8, 'appear');
      for (const m of A.moves) if (m.kind === 'slide') add(m.t0, 'whoosh', .6, 'slide');
    }
    if (sh.crowd) for (const a of sh.crowd.acts) { if (a.n === 'clap' && a.p.sfx !== false) add(a.t0, a.p.sfx || 'applause', a.p.gain ?? 1, 'crowd clap'); if (a.n === 'cheer' && a.p.sfx !== false) add(a.t0, a.p.sfx || 'applause', .8, 'crowd cheer'); if (a.p.sfx && !['clap', 'cheer'].includes(a.n)) add(a.t0, a.p.sfx, a.p.gain ?? 1, 'crowd'); }
  });
  ev.sort((a, b) => a.t - b.t); return ev;
}

// ============================================================== boot
makePlans();
for (const sh of SHOTS) { stageFrame((sh.start + sh.end) / 2); renderer.compile(scene, camera); }
lastShot = null;
const qaReport = runSpatialQA({ shots: SHOTS, cast: CAST, scaleMode: SCALE_MODE, story });
if (SCALE_MODE === 'realistic') {
  for (const iss of qaReport.issues) if (iss.severity === 'error' || iss.severity === 'warning') warn(`[QA/${iss.category}] ${iss.message}`);
}
await document.fonts.load("800 50px 'BS Bold'"); await document.fonts.load("900 50px 'BS Black'");
window.ENGINE = {
  debugCam: (t) => { const { sh, F } = stageFrame(t); return { shot: sh.si, pos: F.pos.toArray().map(v => +v.toFixed(2)), look: F.look.toArray().map(v => +v.toFixed(2)), fov: +F.fov.toFixed(1), S: F.S }; },
  info: () => ({
    version: '6.0',
    scaleMode: SCALE_MODE,
    unitsPerMeter: UNITS_PER_METER,
    characterStyle: CHAR_STYLE,
    fps: FPS, frames: FRAMES, duration: DURATION, aspect: ASPECT_KEY,
    quality: QUALITY.name, defaultQuality: DEFAULT_QUALITY, defaultResolution: DEFAULT_RESOLUTION,
    width: defW, height: defH, renderWidth: W, renderHeight: H,
    timing: timingFile ? (timingFile.source || 'file') : 'estimated',
    shots: SHOTS.map(s => ({ i: s.si, start: +s.start.toFixed(3), end: +s.end.toFixed(3), set: s.set.name, emotion: s.emotion || null, look: s.look || s.timeOfDay || story.look || s.mood || 'day', lines: s.lines_.map(l => l.captionText || l.text) })),
    lines: LINES.map(l => ({ text: l.captionText || l.text, taggedText: l.rawText, emotionTags: l.emotionTags, start: +l.start.toFixed(3), end: +l.end.toFixed(3) })),
    qa: qaReport,
    warnings,
    library: { sets: Object.keys(SETS), props: Object.keys(PROPS), actions: Object.keys(ACTIONS), expressions: Object.keys(EXPRESSIONS), emotions: EMOTION_NAMES, presets: Object.keys(PRESETS), looks: LOOK_NAMES, qualities: QUALITY_NAMES, lenses: Object.keys(LENS_PRESETS), icons: OV.ICONS },
  }),
  events, frame,
  frameAt: (t) => frame(Math.round(t * FPS)),
  sheet: (times, cols = 6, tw = 240) => {
    const th = Math.round(tw * H / W), rows = Math.ceil(times.length / cols); const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * th; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    times.forEach((tt, k) => { frame(Math.round(tt * FPS)); const x = (k % cols) * tw, y = Math.floor(k / cols) * th; g.drawImage(out, x, y, tw, th); g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x, y, 64, 22); g.fillStyle = '#ffdc1f'; g.font = "bold 15px sans-serif"; g.fillText(tt.toFixed(2) + 's', x + 5, y + 16); const sh = SHOTS.find(s => tt >= s.start && tt < s.end); if (sh && Math.abs(tt - sh.start) < .06) { g.fillStyle = '#ff3b30'; g.fillRect(x, y, 4, th); } });
    return c.toDataURL('image/jpeg', .85);
  },
};
window.READY = true;

// Pose & Animation System v6.0 — Emotion-Driven Body Language & Environment-Aware Animation
// Backward compatible with all v5.0 pose/action definitions while adding:
//   - Elbow joints (eL, eR) for natural arm bends (reaching handles, clocks, shielding face, typing)
//   - Emotion posture layer (`applyEmotionPosture`) syncing spine/shoulders/head/breathing/tremble
//   - Environment reaction layer (`applyEnvironmentReaction`) for rain, rising water, fire, and wind
//   - Dynamic gaze/lookAt offset (`neck` + eye gaze metadata)
//   - 16+ new cinematic actions (`gasp`, `whisper`, `realize`, `relieved`, `reach`, `reach_up`,
//     `pull_door`, `inspect`, `shield_rain`, `wade`, `splash_react`, `grab_clock`, `sigh`,
//     `look_down`, `urgent_run`, `sit_tense`, `stand_up`)
import { lerp, clamp, inv, E, noise1 } from './util.js';
import { resolveEmotion } from './emotions.js';

export const REST = () => ({
  hipY: 2.04, hipDY: 0,
  up: [0, 0, 0],
  neck: [0, 0, 0],
  aL: [0, 0, 0.08], aR: [0, 0, -0.08],
  eL: -0.14, eR: -0.14, // natural slight elbow bend at rest!
  lL: 0, lR: 0, kL: 0, kR: 0,
  body: [0, 0, 0], bodyY: 0, scale: 1,
});
const ARR = ['up', 'neck', 'aL', 'aR', 'body'];

export function blend(base, over, w) {
  if (!over || w <= 0) return base;
  for (const k in over) {
    if (k.startsWith('_')) continue;
    if (ARR.includes(k)) {
      for (let i = 0; i < 3; i++) if (over[k][i] != null) base[k][i] = lerp(base[k][i], over[k][i], w);
    } else if (typeof over[k] === 'number') {
      base[k] = lerp(base[k], over[k], w);
    }
  }
  return base;
}

// ---------- Emotion-driven posture overlay (syncs body language with narration emotion)
export function applyEmotionPosture(P, emotionName, t, ph = 0, weight = 0.85) {
  const em = resolveEmotion(emotionName);
  const p = em.posture;
  if (!p || weight <= 0) return { gestureAmp: 1, gestureSpeed: 1, walkSpeedScale: 1 };
  const b = Math.sin(t * p.breathRate + ph);
  const tr = p.trembleAmp > 0 ? Math.sin(t * 58 + ph * 3) * p.trembleAmp : 0;
  const tr2 = p.trembleAmp > 0 ? Math.cos(t * 47 + ph * 2) * p.trembleAmp : 0;

  P.up[0] += (p.spinePitch + 0.018 * p.breathAmp * b) * weight;
  P.up[2] += tr * weight;
  P.hipDY += (0.012 * p.breathAmp * b - Math.max(0, p.shoulderLift) * 0.04) * weight;
  P.neck[0] += (p.headPitch + 0.012 * b) * weight;
  P.neck[2] += (p.headRoll + tr2 * 1.4) * weight;

  // Shoulder tension / defensive arm guard
  if (p.shoulderLift > 0) {
    P.aL[2] += p.shoulderLift * 0.35 * weight;
    P.aR[2] -= p.shoulderLift * 0.35 * weight;
  }
  if (p.armGuard > 0.02) {
    const g = p.armGuard * weight;
    P.aL[0] = lerp(P.aL[0], -0.78 + tr * 2, g * 0.65);
    P.aR[0] = lerp(P.aR[0], -0.78 - tr * 2, g * 0.65);
    P.eL = lerp(P.eL, -1.25, g * 0.72);
    P.eR = lerp(P.eR, -1.25, g * 0.72);
  }
  return {
    gestureAmp: p.gestureAmp ?? 1.0,
    gestureSpeed: p.gestureSpeed ?? 1.0,
    walkSpeedScale: p.walkSpeedScale ?? 1.0,
  };
}

// ---------- Environment-aware character reactions (rain, water depth, fire heat, wind)
export function applyEnvironmentReaction(P, envCtx = {}, t = 0, ph = 0) {
  const { weather, waterBand, waterRatio = 0, hasUmbrella = false, fireNearby = false, windStrength = 0 } = envCtx;

  // 1. Rain reaction: hunch + raise arm to shield head (or hold umbrella steady)
  if (weather === 'rain' || weather === 'storm') {
    if (hasUmbrella) {
      P.aR[0] = lerp(P.aR[0], -1.25, 0.95);
      P.aR[1] = lerp(P.aR[1], 0.0, 0.9);
      P.aR[2] = lerp(P.aR[2], -0.06, 0.9);
      P.eR = lerp(P.eR, -0.32, 0.95);
      P.up[0] += 0.03;
    } else {
      P.up[0] += 0.14;
      P.neck[0] += 0.16;
      P.aR[0] = lerp(P.aR[0], -2.35, 0.65);
      P.aR[1] = lerp(P.aR[1], 0.45, 0.65);
      P.eR = lerp(P.eR, -1.35, 0.65);
      const shiv = Math.sin(t * 28 + ph) * 0.015;
      P.up[2] += shiv;
    }
  }

  // 2. Rising water reaction scaled to character body height!
  if (waterBand && waterBand !== 'dry') {
    if (waterBand === 'shoes' || waterBand === 'ankle') {
      // Subtle surprise recoil looking down at wet shoes
      P.neck[0] = lerp(P.neck[0], 0.36, 0.38);
      P.aL[2] += 0.16;
      P.aR[2] -= 0.16;
    } else if (waterBand === 'shin' || waterBand === 'knee') {
      // Arms spread slightly for wading balance, knees lift gently
      const sway = Math.sin(t * 3.8 + ph) * 0.045;
      P.up[2] += sway;
      P.aL[0] = lerp(P.aL[0], -0.42, 0.45);
      P.aR[0] = lerp(P.aR[0], -0.42, 0.45);
      P.aL[2] += 0.32;
      P.aR[2] -= 0.32;
      P.eL = lerp(P.eL, -0.65, 0.45);
      P.eR = lerp(P.eR, -0.65, 0.45);
    } else if (waterBand === 'thigh' || waterBand === 'waist' || waterBand === 'chest' || waterBand === 'neck') {
      // High water tension: chest lifted, arms held higher above waterline
      const k = clamp((waterRatio - 0.3) * 1.4);
      const bob = Math.sin(t * 4.5 + ph) * 0.06;
      P.hipDY += bob * 0.6;
      P.aL[0] = lerp(P.aL[0], -1.05 - k * 0.65, 0.72);
      P.aR[0] = lerp(P.aR[0], -1.05 - k * 0.65, 0.72);
      P.aL[2] += 0.42;
      P.aR[2] -= 0.42;
      P.eL = lerp(P.eL, -0.85, 0.7);
      P.eR = lerp(P.eR, -0.85, 0.7);
      P.neck[0] = lerp(P.neck[0], -0.14 - k * 0.1, 0.55);
    }
  }

  // 3. Fire heat recoil: slight lean back + protective shading forearm
  if (fireNearby) {
    P.up[0] -= 0.08;
    P.aL[0] = lerp(P.aL[0], -1.4, 0.35);
    P.eL = lerp(P.eL, -1.15, 0.35);
  }

  // 4. Wind sway: subtle lean against gusts
  if (windStrength > 0.8) {
    const gust = (windStrength - 0.8) * (0.04 + 0.03 * Math.sin(t * 2.4 + ph));
    P.up[2] += gust;
    P.neck[0] += gust * 0.5;
  }
}

// ---------- base loops: f(time, phase, opts) -> partial pose
export const BASES = {
  idle: (t, ph) => {
    const b = Math.sin(t * 2.1 + ph);
    const sway = Math.sin(t * 0.85 + ph * 1.3);
    return {
      hipDY: 0.014 * b,
      up: [0.02 * b, 0.025 * sway, 0.014 * Math.sin(t * 0.9 + ph)],
      aL: [0.03 * b, 0, 0.09 + 0.015 * b],
      aR: [-0.02 * b, 0, -0.09 - 0.015 * b],
      eL: -0.16 - 0.03 * b, eR: -0.16 + 0.03 * b,
      neck: [0.02 * Math.sin(t * 1.1 + ph), 0.07 * Math.sin(t * 0.72 + ph * 2), 0.014 * sway],
      kL: 0.02 * Math.max(0, b), kR: 0.02 * Math.max(0, -b),
    };
  },
  walk: (t, ph, o = {}) => {
    const f = (o.cadence || 1.65) * (o.speedScale || 1.0);
    const phT = (t * f + ph) * Math.PI * 2;
    const s = Math.sin(phT), c = Math.cos(phT);
    const a = o.amp || 0.56;
    const kL = Math.max(0, -Math.cos(phT - 0.35)) * 0.54;
    const kR = Math.max(0, Math.cos(phT - 0.35)) * 0.54;
    return {
      lL: a * s, lR: -a * s, kL, kR,
      aL: [-a * 0.78 * s, 0, 0.09 + 0.03 * Math.abs(s)],
      aR: [a * 0.78 * s, 0, -0.09 - 0.03 * Math.abs(s)],
      eL: -0.22 - Math.max(0, -s) * 0.32,
      eR: -0.22 - Math.max(0, s) * 0.32,
      hipDY: 0.08 * Math.abs(c) - 0.04,
      up: [0.05 + 0.02 * Math.abs(c), 0.08 * s, -0.03 * c],
      neck: [-0.02 * Math.abs(c), -0.05 * s, 0.02 * c],
    };
  },
  run: (t, ph) => {
    const phT = (t * 2.75 + ph) * Math.PI * 2;
    const s = Math.sin(phT), c = Math.cos(phT);
    const kL = Math.max(0, -Math.cos(phT - 0.4)) * 0.98 + 0.14;
    const kR = Math.max(0, Math.cos(phT - 0.4)) * 0.98 + 0.14;
    return {
      lL: 0.92 * s, lR: -0.92 * s, kL, kR,
      aL: [-1.05 * s, 0, 0.14], aR: [1.05 * s, 0, -0.14],
      eL: -1.35, eR: -1.35,
      hipDY: 0.18 * Math.abs(c) - 0.05,
      up: [0.22 + 0.04 * Math.abs(c), 0.12 * s, -0.04 * c],
      neck: [-0.14, -0.08 * s, 0],
    };
  },
  wade: (t, ph) => {
    const phT = (t * 1.15 + ph) * Math.PI * 2;
    const s = Math.sin(phT), c = Math.cos(phT);
    return {
      lL: 0.42 * s, lR: -0.42 * s,
      kL: Math.max(0, -Math.cos(phT)) * 0.72 + 0.12,
      kR: Math.max(0, Math.cos(phT)) * 0.72 + 0.12,
      aL: [-0.65 - 0.18 * s, 0, 0.42], aR: [-0.65 + 0.18 * s, 0, -0.42],
      eL: -0.68, eR: -0.68,
      hipDY: 0.06 * Math.abs(c) - 0.08,
      up: [0.12, 0.14 * s, -0.06 * c],
      neck: [-0.04, -0.08 * s, 0.02 * c],
    };
  },
  sit: (t, ph, o = {}) => {
    // Align hip directly on chair seat height with bent knees and grounded feet
    const seatLocal = o.seatLocal ?? (o.seat != null ? o.seat : 1.38);
    return {
      ...BASES.idle(t, ph),
      lL: -1.52, lR: -1.52,
      kL: 1.52, kR: 1.52,
      hipY: seatLocal + 0.24,
      aL: [-0.45, 0.18, 0.16], aR: [-0.45, -0.18, -0.16],
      eL: -0.85, eR: -0.85,
      up: [-(o.recline || 0) + 0.02 * Math.sin(t * 2.1 + ph), 0, 0],
    };
  },
  lie: (t, ph, o = {}) => ({
    body: [-Math.PI / 2, 0, 0], bodyY: (o.bed ?? 0) + 0.5, hipY: 0,
    up: [0, 0, 0], aL: [0, 0, 0.15], aR: [0, 0, -0.15], eL: -0.1, eR: -0.1,
    neck: [0.05 * Math.sin(t * 0.7 + ph), 0, 0], hipDY: 0, kL: 0, kR: 0,
  }),
  float: (t, ph) => ({ ...BASES.idle(t, ph), hipDY: 0.3 + 0.2 * Math.sin(t * 2 + ph), kL: 0.18, kR: 0.08 }),
};

const pulse = (u, a = 0.15, b = 0.85) => Math.min(inv(0, a, u), 1 - inv(b, 1, u));

// ---------- actions (all 37 v5 actions + 17 new v6.0 cinematic/interaction actions)
export const ACTIONS = {
  clap: (lt, u, p) => { const rate = p.rate || 4.5, high = !!p.high; const g = .5 + .5 * Math.cos(2 * Math.PI * rate * Math.max(0, lt - .1)); const yaw = lerp(.22, .6, g); const x = high ? -2.55 : -1.32; return { aL: [x, -yaw, 0], aR: [x, yaw, 0], eL: -.45, eR: -.45 }; },
  wave: (lt, u, p) => { const s = Math.sin(lt * 12); const arm = p.arm === 'L' ? 'aL' : 'aR', el = p.arm === 'L' ? 'eL' : 'eR', sg = p.arm === 'L' ? 1 : -1; return { [arm]: [-2.65, 0, sg * (.38 + .26 * s)], [el]: -.28, neck: [0, 0, sg * .08] }; },
  point: (lt, u, p) => { const arm = p.arm === 'L' ? 'aL' : 'aR', el = p.arm === 'L' ? 'eL' : 'eR'; const d = p.dir || 'forward'; const v = { forward: [-1.52, 0, 0], up: [-2.85, 0, 0], left: [-1.48, .9, 0], right: [-1.48, -.9, 0], down: [-.65, 0, 0], side: [0, 0, (p.arm === 'L' ? 1 : -1) * 1.5] }[d] || [-1.52, 0, 0]; return { [arm]: v, [el]: -0.06, up: [0, d === 'left' ? .15 : d === 'right' ? -.15 : 0, 0] }; },
  cheer: (lt) => { const b = Math.abs(Math.sin(lt * 9)); return { aL: [-2.88, 0, .35 + .15 * b], aR: [-2.88, 0, -.35 - .15 * b], eL: -.18, eR: -.18, hipDY: .32 * b, neck: [-.14, 0, 0] }; },
  jump: (lt, u) => { const h = Math.sin(Math.PI * u); return { hipDY: 2.1 * h, lL: -.48 * h, lR: -.28 * h, kL: .78 * h, kR: .52 * h, aL: [-2.55 * h, 0, .3], aR: [-2.55 * h, 0, -.3], eL: -.35 * h, eR: -.35 * h }; },
  dance: (lt) => { const s = Math.sin(lt * 8), c = Math.cos(lt * 8); return { aL: [-1.5 + .8 * s, 0, .36], aR: [-1.5 - .8 * s, 0, -.36], eL: -.65, eR: -.65, up: [0, .24 * c, .12 * s], hipDY: .14 * Math.abs(s), lL: .22 * s, lR: -.22 * s, neck: [0, -.18 * c, .1 * s] }; },
  bow: (lt, u) => { const k = Math.sin(Math.PI * clamp(u * 1.1)); return { up: [.8 * k, 0, 0], aL: [-.2 * k, 0, .15], aR: [-.2 * k, 0, -.15], eL: -.25, eR: -.25 }; },
  slam: (lt, u, p) => { const n = p.times || 1, seg = 1 / n, k = (u % seg) / seg; const raise = E.out(inv(0, .45, k)), down = E.in(inv(.45, .6, k)); const x = lerp(lerp(-.4, -2.7, raise), -.95, down); const arm = p.arm === 'L' ? 'aL' : 'aR', el = p.arm === 'L' ? 'eL' : 'eR'; return { [arm]: [x, p.arm === 'L' ? -.25 : .25, 0], [el]: lerp(-.4, -.08, down), neck: [.1 * down, 0, 0] }; },
  facepalm: (lt) => ({ aR: [-1.95, .38, -.15], eR: -1.45, neck: [.3, 0, 0], up: [.08, 0, 0], aL: [0, 0, .1 + .03 * Math.sin(lt * 3)] }),
  shrug: (lt, u) => { const k = Math.sin(Math.PI * clamp(u * 1.2)); return { aL: [-.4, 0, .72 * k + .1], aR: [-.4, 0, -.72 * k - .1], eL: -.85 * k, eR: -.85 * k, neck: [0, 0, .18 * k] }; },
  think: () => ({ aR: [-1.45, .42, -.1], eR: -1.55, aL: [-.75, -.55, .15], eL: -1.0, neck: [-.08, .22, .12], up: [0, .05, 0] }),
  yawn: (lt, u) => { const k = Math.sin(Math.PI * clamp(u)); return { aL: [-2.85 * k, 0, .3], aR: [-2.85 * k, 0, -.3], up: [-.16 * k, 0, 0], neck: [-.28 * k, 0, 0], _face: u > .08 && u < .85 ? 'yawn' : null }; },
  stretch: (lt, u) => { const k = Math.sin(Math.PI * clamp(u)); return { aL: [-2.95 * k, 0, .2], aR: [-2.95 * k, 0, -.2], up: [-.12 * k, 0, 0], hipDY: .1 * k }; },
  tremble: (lt) => { const j = Math.sin(lt * 70) * .035, j2 = Math.sin(lt * 57 + 1) * .03; return { up: [j2, 0, j], neck: [0, 0, j * 1.5], aL: [-.95 + j, -.15, .14], aR: [-.95 - j, .15, -.14], eL: -1.15, eR: -1.15 }; },
  shake: (lt) => { const j = Math.sin(lt * 70) * .04; return { up: [0, 0, j], neck: [0, 0, j * 1.5], body: [0, 0, j * .3] }; },
  scared: (lt) => { const j = Math.sin(lt * 55) * .032; return { aL: [-1.65 + j, -.48, .18], aR: [-1.65 - j, .48, -.18], eL: -1.35, eR: -1.35, up: [-.14, 0, j], neck: [.06, 0, j], lL: .12, lR: -.12, kL: .22, kR: .22 }; },
  cry: (lt) => { const s = Math.sin(lt * 14) * .05; return { aL: [-1.85, -.42, .1], aR: [-1.85, .42, -.1], eL: -1.48, eR: -1.48, neck: [.36, 0, 0], up: [.18 + s, 0, 0] }; },
  laugh: (lt) => { const s = Math.abs(Math.sin(lt * 11)); return { up: [-.22 - .08 * s, 0, 0], aL: [-.45, -.65, 0], aR: [-.45, .65, 0], eL: -.9, eR: -.9, neck: [-.25, 0, 0], hipDY: .05 * s }; },
  nod: (lt) => ({ neck: [.22 * Math.sin(lt * 9), 0, 0] }),
  headshake: (lt) => ({ neck: [0, .35 * Math.sin(lt * 10), 0] }),
  look: (lt, u, p) => ({ neck: [p.down || 0, p.yaw ?? .5, p.tilt || 0], up: [0, (p.yaw ?? .5) * .28, 0] }),
  talk: (lt) => { const s = Math.sin(lt * 5.3), c = Math.sin(lt * 3.1 + 1); return { aR: [-.68 - .25 * s, .25, -.14], eR: -.95 + .22 * c, aL: [-.32 + .15 * c, 0, .14], eL: -.55, neck: [.04 * Math.sin(lt * 7), .1 * c, 0], _talk: true }; },
  hold: (lt, u, p) => { const arm = p.arm === 'L' ? 'aL' : 'aR', el = p.arm === 'L' ? 'eL' : 'eR'; return { [arm]: [p.up ? -2.65 : -0.88, 0, 0], [el]: p.up ? -0.15 : -0.62 }; },
  show: () => ({ aR: [-1.45, .32, 0], aL: [-1.45, -.32, 0], eL: -.45, eR: -.45 }),
  fall: (lt, u, p) => { const k = E.in(clamp(u * 1.6)); const dir = p.dir === 'forward' ? 1 : -1; return { body: [dir * Math.PI / 2 * k, 0, 0], bodyY: .5 * k, aL: [-2.6 * k, 0, .4], aR: [-2.6 * k, 0, -.4], _face: k > .3 ? (p.face || 'dead') : null }; },
  faint: (lt, u, p) => ACTIONS.fall(lt, u, { ...p, face: 'dizzy' }),
  spin: (lt, u) => ({ body: [0, Math.PI * 2 * E.inout(u), 0] }),
  panic: (lt) => { const s = Math.sin(lt * 20), c = Math.cos(lt * 17); return { aL: [-1.95 + .5 * s, -.25, .48], aR: [-1.95 - .5 * c, .25, -.48], eL: -1.05, eR: -1.05, lL: .5 * Math.sin(lt * 18), lR: -.5 * Math.sin(lt * 18), kL: .45, kR: .45, hipDY: .1 * Math.abs(s), neck: [-.06, .35 * c, .06 * s], _face: 'panicked' }; },
  salute: () => ({ aR: [-2.25, .55, -.2], eR: -1.18, neck: [-.05, 0, 0] }),
  flex: (lt) => { const s = .1 * Math.sin(lt * 10); return { aL: [-.3, 0, 1.45 + s], aR: [-.3, 0, -1.45 - s], eL: -1.65, eR: -1.65, up: [-.05, 0, 0], neck: [-.1, 0, 0] }; },
  type: (lt) => ({ aL: [-.85 + .07 * Math.sin(lt * 26), -.2, 0], aR: [-.85 + .07 * Math.sin(lt * 26 + 2), .2, 0], eL: -1.1, eR: -1.1, neck: [.18, 0, 0] }),
  eat: (lt) => { const k = .5 + .5 * Math.sin(lt * 7); return { aR: [lerp(-1.0, -1.85, k), .42 * k, 0], eR: lerp(-.85, -1.55, k), neck: [-.05, 0, 0], _talk: true }; },
  sneak: (lt) => { const s = Math.sin(lt * 7); return { up: [.32, 0, 0], aL: [-.85, -.28, 0], aR: [-.85, .28, 0], eL: -.9, eR: -.9, hipY: 1.78, lL: -.35 + .28 * s, lR: -.35 - .28 * s, kL: .68, kR: .68 }; },
  kneel: () => ({ hipY: 1.15, lL: -1.35, lR: .25, kL: 1.35, kR: 1.1, up: [.1, 0, 0] }),
  hug: () => ({ aL: [-1.45, -.65, 0], aR: [-1.45, .65, 0], eL: -.65, eR: -.65, up: [.1, 0, 0] }),
  sleepstand: (lt) => ({ neck: [.38 + .04 * Math.sin(lt * 1.6), 0, .1], up: [.08, 0, 0], aL: [0, 0, .06], aR: [0, 0, -.06], _face: 'asleep' }),
  pose: (lt, u, p) => p.pose || {},

  // --- v6.0 NEW EMOTION & INTERACTION ACTIONS ---
  gasp: (lt, u) => { const k = Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5); return { up: [-0.14 * k, 0, 0], neck: [-0.12 * k, 0, 0], aL: [-1.45 * k, -0.35, 0.2], aR: [-1.45 * k, 0.35, -0.2], eL: -1.35 * k, eR: -1.35 * k, hipDY: -0.06 * k, _face: 'shock' }; },
  whisper: (lt) => ({ up: [0.12, 0, 0], neck: [0.06, 0.08 * Math.sin(lt * 1.8), 0.04], aR: [-1.45, 0.35, -0.15], eR: -1.25, aL: [-0.3, -0.15, 0.1], eL: -0.6, _face: 'whisper', _talk: true }),
  realize: (lt, u) => { const k = E.out(clamp(u * 2.2)); return { up: [-0.08 * k, 0, 0], neck: [-0.22 * k, 0, 0.06 * k], aR: [-1.95 * k, 0.2, -0.1], eR: -0.55, aL: [-0.55 * k, -0.2, 0.15], eL: -0.75, _face: 'realizing' }; },
  relieved: (lt, u) => { const k = E.out(clamp(u * 1.2)); const exh = Math.sin(lt * 2.1); return { up: [-0.08 * k + 0.03 * exh, 0, 0], neck: [0.06 * exh, 0, 0.04], aL: [-0.25, 0, 0.12], aR: [-0.95 * k, 0.35 * k, -0.08], eR: -1.28 * k, hipDY: -0.08 * k, _face: 'relieved' }; },
  sigh: (lt, u) => { const k = Math.sin(clamp(u) * Math.PI); return { up: [0.14 * k, 0, 0], neck: [0.22 * k, 0, 0.03], hipDY: -0.06 * k, aL: [0, 0, 0.08], aR: [0, 0, -0.08], _face: 'sighs' }; },
  look_down: (lt, u, p) => ({ neck: [p.amount ?? 0.48, p.yaw ?? 0, 0], up: [0.16, 0, 0], aL: [-0.2, 0, 0.18], aR: [-0.2, 0, -0.18] }),
  reach: (lt, u, p) => { const arm = p.arm === 'L' ? 'aL' : 'aR', el = p.arm === 'L' ? 'eL' : 'eR'; const k = E.out(clamp(u * 2.0)); return { [arm]: [-1.52 * k, p.yaw || 0, 0], [el]: -0.12, up: [0.16 * k, p.yaw ? p.yaw * 0.35 : 0, 0] }; },
  reach_up: (lt, u, p) => { const arm = p.arm === 'L' ? 'aL' : 'aR', el = p.arm === 'L' ? 'eL' : 'eR'; const k = E.out(clamp(u * 1.8)); return { [arm]: [-2.78 * k, 0, (p.arm === 'L' ? 0.12 : -0.12)], [el]: -0.08, up: [-0.14 * k, 0, 0], neck: [-0.42 * k, 0, 0], hipDY: 0.14 * k }; },
  grab_clock: (lt, u) => { const k = E.out(clamp(u * 2.0)); const pull = Math.sin(clamp(u * 2.5 - 1.0) * Math.PI * 0.5) * (u > 0.4 ? 1 : 0); return { aR: [-2.72 * k + 0.3 * pull, 0.12, -0.08], eR: -0.18 - 0.65 * pull, aL: [-1.4 * k, -0.12, 0.15], eL: -0.45, up: [-0.18 * k, 0, 0], neck: [-0.45 * k, 0, 0], hipDY: 0.25 * Math.sin(clamp(u * 1.4) * Math.PI) }; },
  pull_door: (lt) => { const tug = Math.sin(lt * 16) * 0.16; return { aR: [-1.45 + tug, 0.12, -0.05], eR: -0.35 - Math.abs(tug), aL: [-1.35 - tug * 0.6, -0.18, 0.1], eL: -0.42, up: [0.12 - tug * 0.8, 0, 0], lL: -0.18, lR: 0.22, kL: 0.25, kR: 0.15 }; },
  inspect: (lt, u) => ({ up: [0.22, 0, 0], neck: [0.26, 0.15 * Math.sin(lt * 2.2), 0.08], aR: [-1.15, 0.28, 0], eR: -0.82, aL: [-0.85, -0.25, 0.1], eL: -0.88, _face: 'curious' }),
  shield_rain: (lt) => ({ up: [0.16, 0, 0.04 * Math.sin(lt * 4)], neck: [0.2, 0, 0], aR: [-2.35, 0.45, -0.1], eR: -1.35, aL: [-0.8, -0.3, 0.1], eL: -1.1 }),
  splash_react: (lt, u) => { const j = Math.sin(clamp(u * 2.4) * Math.PI); return { hipDY: 0.35 * j, lL: -0.25 * j, lR: 0.15 * j, kL: 0.48 * j, aL: [-1.1 * j, 0, 0.45 * j], aR: [-1.1 * j, 0, -0.45 * j], eL: -0.75, eR: -0.75, neck: [0.28, 0, 0], _face: 'shock' }; },
  wade: (lt, u, p) => BASES.wade(lt, p.ph || 0),
  urgent_run: (lt, u, p) => ({ ...BASES.run(lt, p.ph || 0), up: [0.28, 0.12 * Math.sin(lt * 16), 0], _face: 'determined' }),
  sit_tense: (lt) => { const j = Math.sin(lt * 32) * 0.015; return { up: [0.14, 0, j], neck: [0.06, 0.22 * Math.sin(lt * 2.4), 0], aL: [-0.85, -0.2, 0.1], aR: [-0.85, 0.2, -0.1], eL: -1.1, eR: -1.1 }; },
  stand_up: (lt, u) => { const k = E.out(clamp(u)); return { lL: lerp(-1.45, 0, k), lR: lerp(-1.45, 0, k), kL: lerp(1.45, 0, k), kR: lerp(1.45, 0, k), hipY: lerp(1.18, 2.04, k), up: [lerp(0.28, 0, k), 0, 0] }; },
};
export const ACTION_NAMES = Object.keys(ACTIONS);

export function clapTimes(t0, dur, rate = 4.5) { const out = []; for (let k = 0; ; k++) { const tt = t0 + .1 + k / rate; if (tt > t0 + dur - .02) break; out.push(tt); } return out; }
export function slamTimes(t0, dur, times = 1) { const out = []; for (let i = 0; i < times; i++) out.push(t0 + dur * (i + .6) / times); return out; }
export { pulse, noise1 };

// apply pose to rig (supports elbowL/elbowR, kneeL/kneeR, cape secondary motion, and worldScale)
export function applyPose(c, P, t = 0) {
  c.hips.position.y = P.hipY + P.hipDY;
  c.upper.rotation.set(P.up[0], P.up[1], P.up[2]);
  c.neck.rotation.set(P.neck[0], P.neck[1], P.neck[2]);
  c.armL.rotation.set(P.aL[0], P.aL[1], P.aL[2]);
  c.armR.rotation.set(P.aR[0], P.aR[1], P.aR[2]);
  if (c.elbowL) c.elbowL.rotation.x = P.eL ?? -0.14;
  if (c.elbowR) c.elbowR.rotation.x = P.eR ?? -0.14;
  c.legL.rotation.x = P.lL; c.legR.rotation.x = P.lR;
  if (c.kneeL) c.kneeL.rotation.x = P.kL || 0;
  if (c.kneeR) c.kneeR.rotation.x = P.kR || 0;
  if (c.cape) {
    c.cape.rotation.x = 0.08 + Math.sin(t * 2.4) * 0.045 + Math.max(0, P.up[0]) * 0.28 + Math.abs(P.lL) * 0.14;
  }
  c.body.rotation.set(P.body[0], P.body[1], P.body[2]);
  c.body.position.y = P.bodyY;
  const ws = c.worldScale ?? 1.0;
  c.root.scale.setScalar(Math.max(0.001, (P.scale ?? 1.0) * ws));
}

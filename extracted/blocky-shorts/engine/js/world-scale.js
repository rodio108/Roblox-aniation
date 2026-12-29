// World-Scale & Spatial QA System (Blocky Shorts v6.0)
// Canonical convention in `scaleMode: "realistic"`:
//   1 real-world meter = 2.0 world units
//   BASE_RIG_HEIGHT (unscaled procedural character) = 5.76 world units
//
// Examples under scaleMode = "realistic":
//   - Adult (1.72 m)  -> 3.44 u  (scale ~0.597)
//   - Teen  (1.58 m)  -> 3.16 u  (scale ~0.549)
//   - Boy   (1.42 m)  -> 2.84 u  (scale ~0.493)
//   - Child (1.20 m)  -> 2.40 u  (scale ~0.417)
//   - Sedan car       -> height ~2.96 u (1.48 m), length ~8.2 u (4.1 m), width ~3.6 u (1.8 m)
//   - City bus        -> height ~5.40 u (2.7 m), length ~14.0 u (7.0 m), width ~4.6 u (2.3 m)
//   - Doorway         -> height  4.40 u (2.2 m), width  2.10 u (1.05 m), handle y = 2.00 u (1.0 m)
//   - Student desk    -> top y   1.56 u (0.78 m), chair seat y = 0.90 u (0.45 m)
//   - Room ceiling    -> height  7.00 u (3.5 m)
//   - Street lamp     -> height  8.60 u (4.3 m)
//   - Tree            -> height 10–18 u (5–9 m)
import * as THREE from 'three';

export const UNITS_PER_METER = 2.0;
export const BASE_RIG_HEIGHT = 5.76;

export const WORLD_SCALE = {
  // Humans (meters)
  adult:      { h: 1.72 },
  elder:      { h: 1.64 },
  teen:       { h: 1.58 },
  boy:        { h: 1.42 },
  girl:       { h: 1.40 },
  kid:        { h: 1.38 },
  child:      { h: 1.20 },
  // Animals (approximate shoulder/top height in meters)
  dog:        { h: 0.58 },
  cat:        { h: 0.30 },
  cow:        { h: 1.42 },
  sheep:      { h: 0.78 },
  bunny:      { h: 0.28 },
  chicken:    { h: 0.35 },
  // Vehicles (meters)
  car:        { h: 1.48, l: 4.10, w: 1.80 },
  police_car: { h: 1.56, l: 4.20, w: 1.82 },
  ambulance:  { h: 2.25, l: 4.90, w: 2.05 },
  bus:        { h: 2.70, l: 7.40, w: 2.35 },
  bike:       { h: 1.05, l: 1.72, w: 0.52 },
  // Architecture & furniture (meters)
  door:       { h: 2.20, w: 1.05, handleY: 1.00 },
  chair:      { h: 0.88, seatY: 0.45, w: 0.52, d: 0.48 },
  desk:       { h: 0.78, w: 0.88, d: 0.56 },
  table:      { h: 0.76, w: 1.50, d: 0.90 },
  bed:        { h: 0.62, l: 2.05, w: 1.15 },
  ceiling:    { h: 3.50 },
  lamp_post:  { h: 4.30 },
  tree:       { h: 6.50 },
  house:      { h: 6.20 },
  wall_clock: { r: 0.24, mountY: 2.35 },
};

const PRESET_HEIGHT_CLASS = {
  kid: 'kid', boy: 'boy', girl: 'girl', noob: 'boy',
  dad: 'adult', mom: 'adult', teacher: 'adult', mayor: 'adult', boss: 'adult',
  worker: 'adult', chef: 'adult', doctor: 'adult', dentist: 'adult', cop: 'adult',
  farmer: 'adult', gamer: 'teen', king: 'adult', robot: 'adult', villain: 'adult',
  astronaut: 'adult', ninja: 'adult', knight: 'adult', wizard: 'adult', pirate: 'adult',
  firefighter: 'adult', scientist: 'adult', athlete: 'adult', superhero: 'adult',
  zombie: 'adult', alien: 'adult', baker: 'adult', judge: 'adult', waiter: 'adult',
  mechanic: 'adult', streamer: 'teen', grandma: 'elder', grandpa: 'elder',
};

export function resolveCharacterScale(spec = {}, name = 'npc', scaleMode = 'legacy') {
  const cls = spec.ageGroup || PRESET_HEIGHT_CLASS[spec.preset] || 'adult';
  const defaultMeters = (WORLD_SCALE[cls] || WORLD_SCALE.adult).h;
  const heightMeters = Number(spec.heightMeters ?? spec.height ?? defaultMeters);
  if (spec.scale != null && scaleMode === 'legacy') {
    const s = Number(spec.scale);
    return { scale: s, heightMeters, heightUnits: BASE_RIG_HEIGHT * s, cls };
  }
  if (scaleMode === 'realistic') {
    const targetUnits = spec.scale != null ? BASE_RIG_HEIGHT * Number(spec.scale) : heightMeters * UNITS_PER_METER;
    return {
      scale: targetUnits / BASE_RIG_HEIGHT,
      heightMeters: targetUnits / UNITS_PER_METER,
      heightUnits: targetUnits,
      cls,
    };
  }
  // Legacy v5.0 backward compatibility: keep unscaled 1.0 unless explicit scale passed
  const s = Number(spec.scale ?? 1.0);
  return { scale: s, heightMeters, heightUnits: BASE_RIG_HEIGHT * s, cls };
}

export function measureObjectBounds(obj) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  return { box, size, center, minY: box.min.y, maxY: box.max.y, height: size.y, width: size.x, depth: size.z };
}

// Compute water level relative to an actor's body height (0..1 fraction + named anatomical band)
export function waterRelativeBand(waterY, actorFootY, actorHeightUnits) {
  if (waterY == null || !Number.isFinite(waterY)) return { depth: 0, ratio: 0, band: 'dry' };
  const depth = Math.max(0, waterY - actorFootY);
  const ratio = depth / Math.max(0.1, actorHeightUnits);
  let band = 'dry';
  if (ratio > 0.01 && ratio < 0.07) band = 'shoes';
  else if (ratio < 0.14) band = 'ankle';
  else if (ratio < 0.25) band = 'shin';
  else if (ratio < 0.34) band = 'knee';
  else if (ratio < 0.46) band = 'thigh';
  else if (ratio < 0.58) band = 'waist';
  else if (ratio < 0.78) band = 'chest';
  else if (ratio >= 0.78) band = 'neck';
  return { depth: +depth.toFixed(3), ratio: +ratio.toFixed(3), band };
}

// Automatic QA validator run once at check/boot time (reports honest warnings without breaking render)
export function runSpatialQA({ shots, cast, scaleMode, story }) {
  const issues = [];
  const add = (severity, category, message, shotIndex = null) => {
    issues.push({ severity, category, message, shot: shotIndex != null ? shotIndex + 1 : null });
  };

  // 1. Scale consistency checks
  const seenIdentity = new Map();
  for (const sh of shots) {
    const actors = Object.entries(sh.actors || {});
    for (const [name, A] of actors) {
      const c = A.c;
      const sig = `${c.spec?.preset || 'custom'}|${c.spec?.skin}|${c.spec?.hair}|${c.spec?.shirt}|${c.heightUnits?.toFixed(2)}`;
      if (seenIdentity.has(name) && seenIdentity.get(name) !== sig) {
        add('error', 'identity', `Character "${name}" changed appearance/scale between shots`, sh.si);
      }
      seenIdentity.set(name, sig);

      // Character vs vehicle scale check
      for (const p of (sh.props || [])) {
        if (['car', 'police_car', 'ambulance', 'bus'].includes(p.spec?.type)) {
          const b = measureObjectBounds(p.pr.obj);
          if (b.height > 0.1) {
            const ratio = c.heightUnits / b.height;
            const maxRatio = p.spec.type === 'bus' ? 0.85 : p.spec.type === 'ambulance' ? 1.05 : 1.38;
            if (ratio > maxRatio) {
              add('warning', 'scale', `Character "${name}" (${c.heightUnits.toFixed(2)}u) is too tall relative to ${p.spec.type} (${b.height.toFixed(2)}u, ratio ${ratio.toFixed(2)}x). Use scaleMode: "realistic".`, sh.si);
            }
          }
        }
        // Actor vs solid prop overlap (skip floor/water/wall-mounted clock/door frames)
        if (!['clock', 'water_plane', 'battery', 'paper', 'book', 'phone'].includes(p.spec?.type) && !p.spec?.wallMount && p.pr?.obj) {
          const dist = Math.hypot(A.pos.x - p.pos.x, A.pos.z - p.pos.z);
          if (dist < 0.75 && Math.abs(A.pos.y - p.pos.y) < 1.0 && p.spec.type === 'car') {
            add('warning', 'collision', `Character "${name}" starts very close/inside ${p.spec.type} (dist ${dist.toFixed(2)}u)`, sh.si);
          }
        }
      }

      // Character vs door height check in interior sets with doors
      if (sh.set?.doorHeight != null && c.heightUnits > sh.set.doorHeight * 0.96) {
        add('warning', 'scale', `Character "${name}" (${c.heightUnits.toFixed(2)}u) exceeds doorway height (${sh.set.doorHeight.toFixed(2)}u) in set "${sh.set.name}". Use scaleMode: "realistic".`, sh.si);
      }

      // Foot grounding check (standing actors on flat sets should have y close to 0 unless floating/bed/platform)
      if (!sh.set?.sampleHeight && !A.a.floating && A.base !== 'lie' && A.base !== 'float' && A.pos.y > 0.65 && !A.a.spot?.includes('podium') && !A.a.spot?.includes('desk')) {
        add('warning', 'grounding', `Character "${name}" y=${A.pos.y.toFixed(2)} may be floating above floor in "${sh.set?.name}"`, sh.si);
      }
    }

    // Actor-to-actor overlap check
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const [n1, a1] = actors[i], [n2, a2] = actors[j];
        const minDist = (a1.c.heightUnits + a2.c.heightUnits) * 0.14;
        const d = Math.hypot(a1.pos.x - a2.pos.x, a1.pos.z - a2.pos.z);
        if (d < Math.max(0.55, minDist)) {
          add('warning', 'collision', `Characters "${n1}" and "${n2}" overlap at shot start (dist ${d.toFixed(2)}u)`, sh.si);
        }
      }
    }

    // Caption emotion tag leak check
    for (const l of (sh.lines_ || [])) {
      const cap = l.captionText ?? l.text ?? '';
      if (/\[[^\[\]]+\]/.test(cap)) {
        add('error', 'captions', `Emotion/delivery tag leaked into caption: "${cap}"`, sh.si);
      }
    }
  }

  // Shot framing variety check (warn on 4+ consecutive identical shot sizes)
  let streak = 1;
  for (let i = 1; i < shots.length; i++) {
    const prev = shots[i - 1].cam?.shot || 'full';
    const cur = shots[i].cam?.shot || 'full';
    if (cur === prev) {
      streak++;
      if (streak === 4) {
        add('info', 'camera', `4 consecutive shots use "${cur}" framing — consider varying shot size for cinematic rhythm`, i);
      }
    } else streak = 1;
  }

  return {
    scaleMode,
    unitsPerMeter: UNITS_PER_METER,
    characters: Object.fromEntries(Object.entries(cast || {}).map(([n, c]) => [n, {
      heightMeters: +(c.heightMeters || 0).toFixed(2),
      heightUnits: +(c.heightUnits || 0).toFixed(2),
      worldScale: +(c.worldScale || 1).toFixed(3),
    }])),
    issueCount: issues.length,
    errors: issues.filter(x => x.severity === 'error').length,
    warnings: issues.filter(x => x.severity === 'warning').length,
    issues,
  };
}

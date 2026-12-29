// Emotion Intelligence & Narration Delivery Tag Dictionary (Blocky Shorts v6.0)
// Shared conceptual schema with scripts/bs.py. Maps cinematic narration tags to:
//   - facial expression (faces.js EXPRESSIONS)
//   - body-language posture modifiers (poses.js applyEmotionPosture)
//   - vocal/pause metadata (durations & ElevenLabs v3/v2 mappings)
//   - storyboard/camera/SFX hints

export const PAUSE_TAGS = {
  'micro pause': 0.25,
  'short pause': 0.45,
  'pause': 0.65,
  'beat': 0.55,
  'dramatic pause': 0.9,
  'long pause': 1.15,
  'silence': 1.0,
};

// Posture fields:
//   spinePitch (+ forward lean, - back lean), spineRoll,
//   shoulderLift (+ shrug/tension), headPitch (+ down, - up), headRoll,
//   armGuard (0..1 pulls forearms up defensively), gestureAmp (multiplier),
//   gestureSpeed (multiplier), breathRate, breathAmp, walkSpeedScale,
//   trembleAmp, gazeX, gazeY, eyeWide
export const EMOTIONS = {
  neutral: {
    expr: 'neutral',
    v3Tag: null,
    posture: { spinePitch: 0, shoulderLift: 0, headPitch: 0, headRoll: 0, armGuard: 0, gestureAmp: 1.0, gestureSpeed: 1.0, breathRate: 2.0, breathAmp: 1.0, walkSpeedScale: 1.0, trembleAmp: 0 },
    cameraHint: 'medium',
  },
  mysterious: {
    expr: 'mysterious',
    v3Tag: '[mysterious]',
    posture: { spinePitch: 0.05, shoulderLift: 0.04, headPitch: 0.06, headRoll: -0.05, armGuard: 0.1, gestureAmp: 0.55, gestureSpeed: 0.7, breathRate: 1.5, breathAmp: 0.85, walkSpeedScale: 0.72, trembleAmp: 0 },
    cameraHint: 'slow push-in',
  },
  whispers: {
    expr: 'whisper',
    v3Tag: '[whispers]',
    posture: { spinePitch: 0.09, shoulderLift: 0.05, headPitch: 0.07, headRoll: 0.04, armGuard: 0.15, gestureAmp: 0.35, gestureSpeed: 0.65, breathRate: 1.6, breathAmp: 0.7, walkSpeedScale: 0.6, trembleAmp: 0 },
    cameraHint: 'close push-in',
  },
  whisper: { alias: 'whispers' },
  whispering: { alias: 'whispers' },
  curious: {
    expr: 'curious',
    v3Tag: '[curious]',
    posture: { spinePitch: 0.07, shoulderLift: 0.02, headPitch: -0.05, headRoll: 0.12, armGuard: 0.0, gestureAmp: 0.8, gestureSpeed: 0.9, breathRate: 2.0, breathAmp: 0.95, walkSpeedScale: 0.85, trembleAmp: 0 },
    cameraHint: 'medium over-shoulder',
  },
  gasps: {
    expr: 'shock',
    v3Tag: '[gasps]',
    posture: { spinePitch: -0.14, shoulderLift: 0.18, headPitch: -0.08, headRoll: 0, armGuard: 0.55, gestureAmp: 1.25, gestureSpeed: 1.6, breathRate: 3.4, breathAmp: 1.6, walkSpeedScale: 0.5, trembleAmp: 0.012 },
    cameraHint: 'crash close-up',
  },
  gasp: { alias: 'gasps' },
  shocked: {
    expr: 'shock',
    v3Tag: '[shocked]',
    posture: { spinePitch: -0.12, shoulderLift: 0.16, headPitch: -0.06, headRoll: 0, armGuard: 0.48, gestureAmp: 1.15, gestureSpeed: 1.4, breathRate: 3.2, breathAmp: 1.45, walkSpeedScale: 0.45, trembleAmp: 0.015 },
    cameraHint: 'punch-in close',
  },
  excited: {
    expr: 'excited',
    v3Tag: '[excited]',
    posture: { spinePitch: 0.08, shoulderLift: -0.02, headPitch: -0.06, headRoll: 0.02, armGuard: 0, gestureAmp: 1.45, gestureSpeed: 1.4, breathRate: 2.9, breathAmp: 1.35, walkSpeedScale: 1.28, trembleAmp: 0 },
    cameraHint: 'dynamic medium',
  },
  nervously: {
    expr: 'nervous',
    v3Tag: '[nervously]',
    posture: { spinePitch: 0.06, shoulderLift: 0.14, headPitch: 0.05, headRoll: -0.04, armGuard: 0.28, gestureAmp: 0.72, gestureSpeed: 1.25, breathRate: 3.1, breathAmp: 1.2, walkSpeedScale: 0.92, trembleAmp: 0.014 },
    cameraHint: 'tight medium handheld',
  },
  nervous: { alias: 'nervously' },
  anxious: { alias: 'nervously' },
  panicked: {
    expr: 'panicked',
    v3Tag: '[panicked]',
    posture: { spinePitch: 0.12, shoulderLift: 0.2, headPitch: -0.04, headRoll: 0.06, armGuard: 0.52, gestureAmp: 1.55, gestureSpeed: 1.85, breathRate: 4.5, breathAmp: 1.8, walkSpeedScale: 1.48, trembleAmp: 0.028 },
    cameraHint: 'handheld tight',
  },
  panic: { alias: 'panicked' },
  shouting: {
    expr: 'furious',
    v3Tag: '[shouting]',
    posture: { spinePitch: 0.14, shoulderLift: 0.08, headPitch: -0.1, headRoll: 0, armGuard: 0.2, gestureAmp: 1.5, gestureSpeed: 1.5, breathRate: 3.2, breathAmp: 1.5, walkSpeedScale: 1.15, trembleAmp: 0.01 },
    cameraHint: 'low-angle medium',
  },
  breathless: {
    expr: 'breathless',
    v3Tag: '[breathless]',
    posture: { spinePitch: 0.16, shoulderLift: 0.1, headPitch: 0.1, headRoll: 0, armGuard: 0.18, gestureAmp: 0.65, gestureSpeed: 1.15, breathRate: 4.8, breathAmp: 2.2, walkSpeedScale: 0.7, trembleAmp: 0.012 },
    cameraHint: 'close handheld',
  },
  scared: {
    expr: 'scared',
    v3Tag: '[scared]',
    posture: { spinePitch: -0.1, shoulderLift: 0.22, headPitch: 0.08, headRoll: -0.05, armGuard: 0.68, gestureAmp: 0.9, gestureSpeed: 1.3, breathRate: 3.8, breathAmp: 1.5, walkSpeedScale: 0.78, trembleAmp: 0.026 },
    cameraHint: 'high-angle tight',
  },
  frightened: { alias: 'scared' },
  relieved: {
    expr: 'relieved',
    v3Tag: '[relieved]',
    posture: { spinePitch: -0.06, shoulderLift: -0.12, headPitch: -0.08, headRoll: 0.04, armGuard: 0, gestureAmp: 0.65, gestureSpeed: 0.72, breathRate: 1.35, breathAmp: 1.65, walkSpeedScale: 0.85, trembleAmp: 0 },
    cameraHint: 'slow pull-out',
  },
  happy: {
    expr: 'happy',
    v3Tag: '[happy]',
    posture: { spinePitch: -0.02, shoulderLift: -0.04, headPitch: -0.05, headRoll: 0.04, armGuard: 0, gestureAmp: 1.25, gestureSpeed: 1.2, breathRate: 2.2, breathAmp: 1.1, walkSpeedScale: 1.12, trembleAmp: 0 },
    cameraHint: 'warm medium',
  },
  angry: {
    expr: 'angry',
    v3Tag: '[angry]',
    posture: { spinePitch: 0.12, shoulderLift: 0.12, headPitch: 0.08, headRoll: -0.02, armGuard: 0.12, gestureAmp: 1.3, gestureSpeed: 1.35, breathRate: 3.0, breathAmp: 1.3, walkSpeedScale: 1.2, trembleAmp: 0.01 },
    cameraHint: 'low-angle close',
  },
  sad: {
    expr: 'sad',
    v3Tag: '[sad]',
    posture: { spinePitch: 0.16, shoulderLift: -0.08, headPitch: 0.24, headRoll: 0.06, armGuard: 0.04, gestureAmp: 0.42, gestureSpeed: 0.58, breathRate: 1.4, breathAmp: 0.9, walkSpeedScale: 0.68, trembleAmp: 0 },
    cameraHint: 'high-angle medium',
  },
  crying: {
    expr: 'cry',
    v3Tag: '[crying]',
    posture: { spinePitch: 0.22, shoulderLift: 0.08, headPitch: 0.3, headRoll: 0.05, armGuard: 0.5, gestureAmp: 0.6, gestureSpeed: 0.9, breathRate: 3.4, breathAmp: 1.75, walkSpeedScale: 0.55, trembleAmp: 0.022 },
    cameraHint: 'close slow push',
  },
  realizing: {
    expr: 'realizing',
    v3Tag: '[realizing]',
    posture: { spinePitch: -0.06, shoulderLift: 0.08, headPitch: -0.14, headRoll: 0.08, armGuard: 0.08, gestureAmp: 0.95, gestureSpeed: 1.15, breathRate: 2.3, breathAmp: 1.15, walkSpeedScale: 0.85, trembleAmp: 0 },
    cameraHint: 'push-in rack focus',
  },
  realize: { alias: 'realizing' },
  urgently: {
    expr: 'determined',
    v3Tag: '[urgently]',
    posture: { spinePitch: 0.18, shoulderLift: 0.12, headPitch: -0.04, headRoll: 0, armGuard: 0.22, gestureAmp: 1.45, gestureSpeed: 1.75, breathRate: 4.1, breathAmp: 1.55, walkSpeedScale: 1.42, trembleAmp: 0.012 },
    cameraHint: 'tracking push',
  },
  urgent: { alias: 'urgently' },
  ominously: {
    expr: 'mysterious',
    v3Tag: '[ominously]',
    posture: { spinePitch: 0.04, shoulderLift: 0.06, headPitch: 0.1, headRoll: -0.06, armGuard: 0.16, gestureAmp: 0.45, gestureSpeed: 0.6, breathRate: 1.4, breathAmp: 0.9, walkSpeedScale: 0.65, trembleAmp: 0.008 },
    cameraHint: 'low-angle pull-out',
  },
  sighs: {
    expr: 'sighs',
    v3Tag: '[sighs]',
    posture: { spinePitch: 0.1, shoulderLift: -0.14, headPitch: 0.18, headRoll: 0.03, armGuard: 0, gestureAmp: 0.45, gestureSpeed: 0.62, breathRate: 1.15, breathAmp: 1.85, walkSpeedScale: 0.72, trembleAmp: 0 },
    cameraHint: 'medium static',
  },
  sigh: { alias: 'sighs' },
  determined: {
    expr: 'determined',
    v3Tag: '[determined]',
    posture: { spinePitch: 0.1, shoulderLift: 0.06, headPitch: -0.05, headRoll: 0, armGuard: 0.14, gestureAmp: 1.1, gestureSpeed: 1.2, breathRate: 2.6, breathAmp: 1.2, walkSpeedScale: 1.2, trembleAmp: 0 },
    cameraHint: 'low-angle push',
  },
  confused: {
    expr: 'confused',
    v3Tag: '[confused]',
    posture: { spinePitch: 0.02, shoulderLift: 0.08, headPitch: 0.02, headRoll: 0.16, armGuard: 0.12, gestureAmp: 0.75, gestureSpeed: 0.85, breathRate: 2.0, breathAmp: 1.0, walkSpeedScale: 0.78, trembleAmp: 0 },
    cameraHint: 'medium slight angle',
  },
};

export const EMOTION_NAMES = Object.keys(EMOTIONS);

export function resolveEmotion(name) {
  if (!name) return EMOTIONS.neutral;
  const k = String(name).toLowerCase().trim().replace(/[\[\]]/g, '');
  let e = EMOTIONS[k];
  if (!e) return EMOTIONS.neutral;
  if (e.alias) e = EMOTIONS[e.alias] || EMOTIONS.neutral;
  return e;
}

// Parse bracketed tags like "[short pause] [whispers] तभी उसे एक आवाज़ सुनाई दी।"
// Preserves spoken text cleanly free of any emotion or pause tags.
const TAG_RE = /\[([^\]]{1,36})\]/g;

export function parseEmotionTags(rawText) {
  const src = String(rawText || '');
  const emotionTags = [];
  const pauseTags = [];
  const allTags = [];
  let m;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(src))) {
    const label = m[1].trim().toLowerCase();
    allTags.push({ raw: m[0], label, index: m.index });
    if (PAUSE_TAGS[label] != null) pauseTags.push({ tag: label, dur: PAUSE_TAGS[label], index: m.index });
    else emotionTags.push(label);
  }
  const cleanText = src.replace(TAG_RE, ' ').replace(/\s{2,}/g, ' ').trim();
  return { rawText: src, cleanText, emotionTags, pauseTags, allTags };
}

export function stripEmotionTags(text) {
  return String(text || '').replace(TAG_RE, ' ').replace(/\s{2,}/g, ' ').trim();
}

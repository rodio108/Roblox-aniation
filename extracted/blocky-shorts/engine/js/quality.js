// Unified quality tiers + automatic environment & weather intelligence.
// PERMANENT DEFAULT: `balanced` quality & native `720p` output resolution
// (tuned for fast ~2×–4× quicker rendering while keeping PBR, SSAO, parallax,
//  caustics, reflections, weathering, bloom & ACES grading active).
// Explicit CLI/story overrides (--quality cinematic --resolution 4k) remain available.

export const DEFAULT_QUALITY = 'balanced';
export const DEFAULT_RESOLUTION = '720p';

export const QUALITY_PROFILES = {
  preview: {
    name: 'preview',
    shadowSize: 1024,
    terrainSegs: 64,
    horizonSegs: 96,
    vegScale: 0.45,
    grassCount: 260,
    treeCount: 16,
    rockCount: 14,
    waterReflect: false,
    waterReflSize: 256,
    waterSegs: 36,
    caustics: true,
    parallax: false,
    weathering: true,
    volumetricDust: true,
    fireDynamicLight: true,
    wetnessReflections: true,
    texSize: 256,
    fogMist: false,
    sunbeams: false,
    ssao: false,
    ssaoStrength: 0.0,
    fxaa: true,
    bloom: true,
    sharpen: 0.0,
    grainDefault: 0.0,
    caDefault: 0.0,
    defaultSamples: 1,
    msaa: 0,
    particlesScale: 0.5,
    cloudsLayers: 1,
  },
  balanced: {
    name: 'balanced',
    shadowSize: 1024,
    terrainSegs: 80,
    horizonSegs: 128,
    vegScale: 0.78,
    grassCount: 600,
    treeCount: 28,
    rockCount: 24,
    waterReflect: true,
    waterReflSize: 384,
    waterSegs: 48,
    caustics: true,
    parallax: true,
    weathering: true,
    volumetricDust: true,
    fireDynamicLight: true,
    wetnessReflections: true,
    texSize: 512,
    fogMist: true,
    sunbeams: true,
    ssao: true,
    ssaoStrength: 0.26,
    fxaa: true,
    bloom: true,
    sharpen: 0.14,
    grainDefault: 0.015,
    caDefault: 0.0,
    defaultSamples: 1,
    msaa: 0,
    particlesScale: 0.75,
    cloudsLayers: 2,
  },
  high: {
    name: 'high',
    shadowSize: 2048,
    terrainSegs: 128,
    horizonSegs: 192,
    vegScale: 1.15,
    grassCount: 1300,
    treeCount: 48,
    rockCount: 42,
    waterReflect: true,
    waterReflSize: 768,
    waterSegs: 88,
    caustics: true,
    parallax: true,
    weathering: true,
    volumetricDust: true,
    fireDynamicLight: true,
    wetnessReflections: true,
    texSize: 512,
    fogMist: true,
    sunbeams: true,
    ssao: true,
    ssaoStrength: 0.36,
    fxaa: true,
    bloom: true,
    sharpen: 0.18,
    grainDefault: 0.02,
    caDefault: 0.0004,
    defaultSamples: 2,
    msaa: 4,
    particlesScale: 1.0,
    cloudsLayers: 3,
  },
  cinematic: {
    name: 'cinematic',
    shadowSize: 4096,
    terrainSegs: 160,
    horizonSegs: 224,
    vegScale: 1.45,
    grassCount: 1900,
    treeCount: 64,
    rockCount: 56,
    waterReflect: true,
    waterReflSize: 1024,
    waterSegs: 112,
    caustics: true,
    parallax: true,
    weathering: true,
    volumetricDust: true,
    fireDynamicLight: true,
    wetnessReflections: true,
    texSize: 512,
    fogMist: true,
    sunbeams: true,
    ssao: true,
    ssaoStrength: 0.42,
    fxaa: true,
    bloom: true,
    sharpen: 0.22,
    grainDefault: 0.022,
    caDefault: 0.0005,
    defaultSamples: 4,
    msaa: 4,
    particlesScale: 1.25,
    cloudsLayers: 3,
  },
};

export const QUALITY_NAMES = Object.keys(QUALITY_PROFILES);

let activeQuality = QUALITY_PROFILES[DEFAULT_QUALITY];

export function setQuality(name) {
  const key = String(name || DEFAULT_QUALITY).toLowerCase();
  activeQuality = QUALITY_PROFILES[key] || QUALITY_PROFILES[DEFAULT_QUALITY];
  return activeQuality;
}

export function getQuality() {
  return activeQuality;
}

// Cinematic lens presets mapping focal length (mm) to natural vertical FOV (35mm full-frame sensor)
export const LENS_PRESETS = {
  '18mm': { fov: 67, aperture: 0.02, label: '18mm ultra-wide' },
  '24mm': { fov: 53, aperture: 0.03, label: '24mm wide cinematic' },
  '35mm': { fov: 38, aperture: 0.055, label: '35mm natural cinematic' },
  '50mm': { fov: 27, aperture: 0.08, label: '50mm standard cinematic' },
  '85mm': { fov: 16, aperture: 0.12, label: '85mm portrait cinematic' },
  '100mm': { fov: 13.7, aperture: 0.14, label: '100mm close-up' },
};

// Map time-of-day aliases to look names so story.json can use either `look`, `mood`, or `timeOfDay`
export const TIME_OF_DAY_LOOKS = {
  sunrise: 'golden-hour',
  morning: 'pixar-day',
  noon: 'pixar-day',
  day: 'pixar-day',
  'golden-hour': 'golden-hour',
  golden: 'golden-hour',
  sunset: 'golden-hour',
  'blue-hour': 'blue-hour',
  dusk: 'blue-hour',
  night: 'night',
};

// Automatic scene-based feature intelligence (selects only appropriate effects per environment!)
export function resolveEnvironmentProfile(setName, mood = 'day', weather = null, opts = {}) {
  const isNight = ['night', 'neon-night', 'cyberpunk', 'horror', 'blue-hour'].includes(mood);
  const isWarm = ['golden-hour', 'sunset', 'sunrise', 'desert', 'teal-orange'].includes(mood);
  const isWetWeather = weather === 'rain' || weather === 'storm';

  const base = {
    envType: setName,
    autoMist: false,
    mistDensity: 0.0,
    mistColor: isNight ? '#1b2c4e' : isWarm ? '#ffd2a8' : '#dceaff',
    mistHeight: 2.2,
    autoSunbeams: false,
    autoParticles: null,
    windStrength: weather === 'storm' ? 1.85 : weather === 'windy' ? 1.35 : 0.48,
    wetness: isWetWeather ? 0.92 : 0.0,
    rainAmt: isWetWeather ? 1.0 : 0.0,
    volumetricDust: false,
    dustColor: '#e8c494',
    caustics: false,
    snowCover: 0.0,
    heatHaze: false,
    season: opts.season || 'summer',
    fogScale: 1.0,
  };

  switch (setName) {
    case 'mountain':
      base.autoMist = true;
      base.mistDensity = isNight ? 0.25 : 0.42;
      base.mistHeight = 4.5;
      base.fogScale = 0.86;
      base.windStrength *= 1.15;
      if (isWarm) base.autoSunbeams = true;
      break;
    case 'forest':
      base.autoMist = true;
      base.mistDensity = isNight ? 0.48 : 0.36;
      base.mistHeight = 2.4;
      base.autoSunbeams = !isNight;
      base.autoParticles = isNight ? 'fireflies' : (opts.season === 'autumn' ? 'leaves' : 'pollen');
      base.fogScale = 1.25;
      break;
    case 'lake':
      base.autoMist = true;
      base.mistDensity = isNight ? 0.42 : (isWarm ? 0.38 : 0.24);
      base.mistHeight = 1.6;
      base.autoParticles = isNight ? 'fireflies' : null;
      base.caustics = true;
      base.fogScale = 0.92;
      break;
    case 'river':
      base.autoMist = true;
      base.mistDensity = 0.22;
      base.mistHeight = 1.2;
      base.autoSunbeams = isWarm;
      base.autoParticles = isNight ? 'fireflies' : null;
      base.caustics = true;
      break;
    case 'snow':
      base.snowCover = 1.0;
      base.autoMist = true;
      base.mistDensity = 0.26;
      base.mistColor = isNight ? '#243a62' : '#e4f0ff';
      base.autoParticles = weather ? null : 'snow';
      base.windStrength *= 0.85;
      break;
    case 'desert':
      base.autoParticles = weather ? null : 'dust';
      base.volumetricDust = true;
      base.dustColor = isNight ? '#6e5e54' : '#e8be88';
      base.mistColor = base.dustColor;
      base.autoMist = true;
      base.mistDensity = isNight ? 0.22 : 0.44;
      base.mistHeight = 2.8;
      base.heatHaze = !isNight;
      base.windStrength *= 1.25;
      base.fogScale = 1.35;
      break;
    case 'village':
      base.autoMist = isNight || isWarm;
      base.mistDensity = isNight ? 0.32 : 0.16;
      base.autoParticles = isNight ? 'fireflies' : null;
      break;
    case 'city':
      base.fogScale = isWetWeather ? 1.35 : 1.05;
      base.autoMist = isWetWeather || isNight;
      base.mistDensity = isWetWeather ? 0.34 : 0.14;
      break;
    case 'park':
      base.autoParticles = isNight ? 'fireflies' : (isWarm ? 'pollen' : null);
      base.autoMist = isNight;
      base.mistDensity = 0.22;
      base.caustics = true;
      break;
    case 'material_lab':
      base.autoMist = true;
      base.mistDensity = 0.28;
      base.mistHeight = 2.4;
      base.mistColor = isNight ? '#1f2d47' : '#e2c9a6';
      base.volumetricDust = true;
      base.dustColor = '#e4c298';
      base.caustics = true;
      base.autoSunbeams = !isNight;
      base.windStrength = 1.05;
      break;
    case 'beach':
    case 'ocean_wave':
      base.windStrength *= 1.3;
      base.caustics = true;
      base.fogScale = 0.78;
      break;
    case 'living_room':
    case 'bedroom':
    case 'classroom':
    case 'office':
    case 'kitchen':
    case 'hallway':
    case 'clinic':
      base.windStrength = 0;
      base.wetness = 0;
      base.rainAmt = 0;
      base.autoParticles = mood === 'golden-hour' ? 'dust' : null;
      break;
    default:
      break;
  }

  if (weather === 'foggy') {
    base.autoMist = true;
    base.mistDensity = Math.max(base.mistDensity, 0.72);
    base.fogScale = Math.max(base.fogScale, 2.2);
  }
  if (weather === 'dusty') {
    base.volumetricDust = true;
    base.autoParticles = 'dust';
    base.autoMist = true;
    base.mistDensity = Math.max(base.mistDensity, 0.56);
    base.fogScale = Math.max(base.fogScale, 1.8);
  }
  return base;
}

// Resolution presets (native rendering — never claims upscaled output as native!)
export const RESOLUTION_PRESETS = {
  '720p': { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [720, 720] },
  '1080p': { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080] },
  '1440p': { '16:9': [2560, 1440], '9:16': [1440, 2560], '1:1': [1440, 1440] },
  '4k': { '16:9': [3840, 2160], '9:16': [2160, 3840], '1:1': [2160, 2160] },
};

# Blocky Shorts Visual Engine v5 — Rendering Architecture

> **v6.0 Default Update:** As of v6.0, `DEFAULT_QUALITY = 'balanced'` and `DEFAULT_RESOLUTION = '720p'` (`1280×720` 16:9, `720×1280` 9:16, `720×720` 1:1) are the active defaults for faster rendering while retaining PBR, SSAO, parallax, weathering, caustics, planar reflections, bloom, FXAA, and ACES grading. Use `--quality cinematic --resolution 4k` to invoke the historical v5.0 maximum settings described below. See [visual-engine-v6.md](./visual-engine-v6.md) for current v6.0 defaults.

The original v5.0 `cinematic` / `4k` configuration below remains available via explicit overrides.

## Core Modules (`engine/js/`)

| Module | Purpose |
|---|---|
| `quality.js` | Permanent `DEFAULT_QUALITY = 'cinematic'` & `DEFAULT_RESOLUTION = '4k'`; profiles (`preview`, `balanced`, `high`, `cinematic`), lens presets (`18mm`–`100mm`), time-of-day aliases, and automatic environment/weather intelligence (`resolveEnvironmentProfile`). |
| `noise.js` | Seeded 2D/3D FBM, ridged multifractal, Worley/Voronoi cellular noise, seamless tiling generators, and Sobel normal/AO map synthesis. |
| `materials.js` | Seamless procedural PBR library with independent **sRGB albedo**, **linear normalMap**, **linear roughnessMap**, **linear metalnessMap**, **linear heightMap**, and **linear aoMap (channel 0)**. Presets include `rock`, `sand`, `soil`, `grass`, `moss`, `snow`, `concrete`, `asphalt`, `wet_asphalt`, `stone`, `brick`, `wood`, `planks`, `bark`, `tiles`, `checker`, `marble`, `metal`, `chrome`, `worn_chrome`, `rusty_metal`, `automotive_paint`, `rubber`, `ceramic`, `fabric`, `leather`, `roof`, `skin_detail`, `hair_strand`, `water_normal`. Includes distance-gated height parallax, rain wetness/puddles/concentric ripples, slope/height weathering, backlit SSS transmission (`applySubsurfaceApprox`), tangent helper (`computeTangentsSafe`), and reusable polygon-offset decals (`createDecalMesh`). |
| `terrain.js` | Displaced multi-octave ridged terrain with height/slope material blending and distant mountain horizon rings. |
| `vegetation.js` | GPU-instanced alpha-cut leaves/pine needles, flowers, grass tufts, fallen logs, rocks, wind animation, and LOD/frustum placement. |
| `water.js` | True planar reflections with world-space clipping plane (`clipPlane`) and mirrored-camera `WebGLRenderTarget`, roughness-aware reflection blending, dual scrolling normal maps, strong grazing Schlick Fresnel, GGX sun sparkle, shoreline foam, rain ripples, shallow transparency, and **animated Voronoi water caustics** (`applyWaterCaustics`) projected onto underwater terrain and rocks. |
| `fire.js` | Dedicated deterministic GLSL fire system (`createFireEffect`): multi-layered fBM animated flame planes (white-yellow core → amber → crimson tips), rising glowing embers, billowing smoke plume, shimmering heat halo, glowing coals, logs/stone ring, and flickering `PointLight`. |
| `sky.js` | Rayleigh/Mie sky shader, sun disc, moon, stars, layered procedural FBM clouds, dynamic sunbeams, and PMREM IBL generation. |
| `atmosphere.js` | Height-based mist sheets, **volumetric wind-driven dust clouds**, rain/storm streaks, snow, pollen, fireflies, dust motes, autumn leaves, confetti, and smoke plumes. |
| `postfx.js` | `EffectComposer` with **zero-dependency depth-based SSAO** (half-res `DepthTexture` pre-pass + 12-tap Vogel disk + `rangeCheck` halo rejection), calibrated `UnrealBloomPass` (`threshold: 1.04`), ACES Filmic `OutputPass`, `ColorGradeShader` (exposure, highlight roll-off, shadow lift, split-tone, clarity sharpen, vignette, grain, CA, desert heat haze), and `FXAAShader`. |
| `environments.js` | Reusable procedural sets: `mountain`, `forest`, `lake` (with underwater caustic rocks), `river`, `village` (with animated campfire), `snow`, `desert` (with volumetric dust), `city` (with puddle & tire-track decals), and `material_lab` (dedicated validation lab). |

## Permanent Defaults

- **Quality:** `cinematic` (`shadowSize: 4096`, `terrainSegs: 160`, `waterReflect: true`, `waterReflSize: 1024`, `caustics: true`, `parallax: true`, `weathering: true`, `volumetricDust: true`, `fireDynamicLight: true`, `wetnessReflections: true`, `ssao: true`, `ssaoStrength: 0.42`, `defaultSamples: 4`, `msaa: 4`).
- **Resolution:** native `4k` (`3840×2160` for `16:9`, `2160×3840` for `9:16`, `2160×2160` for `1:1`).
- **Internal preview override:** `node scripts/render.mjs preview <project> --scale 0.2 --quality balanced` runs fast checks while preserving the exact upgraded materials and lighting architecture.
- **Note on CPU rendering:** Native 4K with `4×` MSAA + `4×` accumulation takes substantially longer on CPU-only software WebGL (SwiftShader) than on a hardware GPU. The engine supports explicit `--resolution 1080p` / `720p` and `--samples 1` internally when needed for constrained environments without altering visual defaults.

## New v5 Props & Sets

- **New Set:** `material_lab` — spots: `center`, `fire`, `boulder`, `pond`, `left`, `right`.
- **New Props:** `campfire`, `torch`, `flag` (backlit SSS + wind wave), `cracked_boulder` (tangent-space normal + parallax), `rusty_metal_orb` (independent chrome vs rust `metalnessMap`/`roughnessMap`).
- **Upgraded Vehicle Props:** `car` (supports `weathered: true`, `parked: true`), `police_car`, `ambulance` — separated clearcoat paint, worn chrome, matte vulcanized rubber tires strictly grounded at `y = 0` with wheel contact shadows, reflective Fresnel glass, headlight optics, and brake lights.

## Automatic Environment Intelligence (No User Prompting Required)

| Environment / Weather | Automatically Activated Systems |
|---|---|
| `mountain` | Displaced snow-capped ridges, rock normals/parallax, pines, height mist, `4096` shadows, warm sunbeams at golden hour |
| `forest` | Alpha-cut wind foliage, moss/bark PBR, volumetric sunbeams, mist, pollen/fireflies/autumn leaves |
| `lake` / `river` | Clipped planar reflections, strong Fresnel, animated dual normals, underwater rocks + Voronoi caustics, mist |
| `desert` | Rippled sand PBR, sandstone cliffs, **volumetric wind-driven dust clouds**, dust particles, heat haze |
| `snow` | Snow PBR + sparkles, cabin emissives, frozen pond, snowfall particles, cool atmospheric mist |
| `village` | Emissive cottage windows, lantern halos, chimney smoke, **animated campfire + flickering firelight**, fireflies at night |
| `city` + `rain` | Dark porous wet asphalt, reflective **puddle decals**, tire tracks, concentric rain ripple rings, rain streaks, mist |
| `interior` | Balanced practical lighting, depth SSAO crevices, grounded contact shadows, glass/fabric/leather PBR |
| Close-up portrait | `85mm` / `100mm` DoF bokeh, SSS skin shading, knit fabric & hair-strand PBR, high-res iris/lashes |

## Determinism

Every shader uniform (`uTime`, `uMatTime`, `uCTime`, `uRainAmt`, `uWetness`, `uGrainSeed`), flame distortion, caustic web, dust drift, ripple ring, flag wave, and particle position is a pure function of absolute timeline timestamp `t` and deterministic seeds — zero uncontrolled `Math.random()` or wall-clock calls.

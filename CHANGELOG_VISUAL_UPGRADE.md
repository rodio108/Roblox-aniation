# Blocky Shorts Visual Engine Changelog

## v5.0 — Permanent Cinematic 4K Defaults & Advanced Rendering Addendum

### Permanent Default Changes
- **`engine/js/quality.js`**: `DEFAULT_QUALITY = 'cinematic'`, `DEFAULT_RESOLUTION = '4k'`. Every profile carries explicit flags for `caustics`, `parallax`, `weathering`, `volumetricDust`, `fireDynamicLight`, `wetnessReflections`, `ssao`, and `ssaoStrength`.
- **`engine/js/engine.js`**: Permanently defaults to `cinematic` quality and native `4k` (`3840×2160` 16:9, `2160×3840` 9:16, `2160×2160` 1:1). Tightened directional shadow bias (`-0.00025`), normal bias (`0.028`), PCF radius (`2.6`), and `4096×4096` shadow maps. Drives `setGlobalMaterialTime(t)`, `setGlobalCausticsTime(t)`, `setGlobalRainAmt(r)`, `setGlobalWetness(w)`, and `volumetricDust` deterministically every frame. Calls `post.render()` for depth-based SSAO.
- **`SKILL.md` & `references/visual-engine-v4.md`**: Locked permanent automatic rendering rules. Future AI sessions never ask users which quality tier, shaders, reflections, fog, or realism effects to enable.

### Advanced Rendering Addendum Upgrades
1. **Independent PBR Separation (`engine/js/materials.js`)**:
   - Proper `SRGBColorSpace` on albedo and `NoColorSpace` on normal, roughness, metalness, height, and AO maps (`aoMap.channel = 0`).
   - Added `metalnessMap` and `heightMap` synthesis in `synthPBR` / `getPBRSet`.
   - New presets: `rusty_metal` (chrome vs oxidized rust separation), `worn_chrome`, `automotive_paint`, `rubber` (tread grooves + dust), and `wet_asphalt`.
   - Added `computeTangentsSafe(geo)` helper for tangent-space normal maps on custom meshes.
   - Refined `rock` recipe with fBM domain-warped geological fractures (eliminating artificial polygon grids).
2. **Parallax & Weathering (`engine/js/materials.js`)**:
   - Added distance-gated (`< 26m`) height-based micro-depth shading inside `applyWorldDetailShader`.
   - Added procedural ground-height dirt weathering (`uUseWeathering`).
   - Added unified wetness, low-roughness puddles, porosity darkening, and concentric deterministic rain ripple rings (`uRainAmt`, `uMatTime`).
3. **Subsurface Scattering (`engine/js/materials.js`)**:
   - Upgraded `applySubsurfaceApprox` with thickness-aware backlit transmission & edge rim glow for flags, thin fabrics, leaves, flowers, and skin.
4. **Decals (`engine/js/materials.js`)**:
   - Added reusable `createDecalMesh({ kind, width, depth, opacity, color, seed })` (`mud`, `dirt`, `puddle`, `tire_track`, `crack`, `stain`) using `polygonOffset` to prevent z-fighting.
5. **Water Caustics & Planar Reflections (`engine/js/water.js`)**:
   - Added world-space `renderer.clippingPlanes` clipping plane during mirrored planar reflection capture.
   - Added roughness-aware reflection sampling and stronger grazing Schlick Fresnel.
   - Added reusable `applyWaterCaustics()` Voronoi animated caustic web injector with depth-aware attenuation and turquoise underwater absorption.
   - Lowered shallow-water minimum alpha so submerged rocks & moving caustics stay clearly visible.
6. **Procedural Animated Fire (`engine/js/fire.js` — new)**:
   - Multi-layered curved GLSL fBM flame shader (white-yellow core → amber → crimson tips).
   - Rising deterministic embers, billowing smoke plume, shimmering heat halo, glowing coals, stone ring/logs, and flickering `PointLight`.
7. **Volumetric Dust (`engine/js/atmosphere.js`)**:
   - Added wind-driven volumetric dust cloud sheets drifting across deserts/cliffs alongside height-based mist sheets and particle systems.
8. **Zero-Dependency Depth-Based SSAO (`engine/js/postfx.js`)**:
   - Half-resolution `DepthTexture` pre-pass with 12-tap pixel-rotated Vogel disk sampling, slope-aware depth bias (eliminating horizontal banding acne on flat planes), and `rangeCheck` halo rejection before `UnrealBloomPass` and ACES Filmic `OutputPass`.
9. **Multi-Material Vehicles & New Props (`engine/js/props.js`)**:
   - Upgraded `buildCarBase`: clearcoat `automotive_paint`, matte dark lower trim, `worn_chrome` bumpers/grille/handles, `rusty_metal` rear trim when `weathered: true`, reflective Fresnel glass, headlight optics/brake lights, patterned `rubber` tires strictly touching `y = 0`, dedicated tire contact shadow decals, and underbody shadow decal.
   - Added `car` options `weathered` and `parked`.
   - New props: `campfire`, `torch`, `flag` (waving cloth + backlit SSS), `cracked_boulder`, and `rusty_metal_orb`.
10. **Environments & Validation Lab (`engine/js/environments.js`, `engine/js/vegetation.js`)**:
    - `lake`: shallow submerged boulders + `applyWaterCaustics`.
    - `village`: animated `campfire` illuminating plaza & stone well.
    - `city`: wet puddle decals and tire-track decals.
    - Added **`material_lab`** set (26th set) with rippled sand, grounded sandstone cliffs, reflective lagoon with underwater caustic rocks, hero cracked boulder, chrome-vs-rust orb on stone plinth, backlit waving flag, procedural campfire, and surface decals.
    - Grounded scattered rocks (`y - sc * 0.12`) and rejected extreme cliff slopes in `scatterRocks()`.

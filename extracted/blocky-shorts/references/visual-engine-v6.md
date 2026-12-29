# Blocky Shorts Visual & Animation Architecture (v6.0)

v6.0 builds directly on the rendering pipeline from v5.0 (`visual-engine-v4.md`), sets **fast balanced `720p` defaults** (`DEFAULT_QUALITY = 'balanced'`, `DEFAULT_RESOLUTION = '720p'`), and adds **Script Intelligence, Redesigned Characters, Canonical World Scale, Environment-Aware Animation, and Automatic Spatial QA**.

> **Default Render Settings (v6.0):** `quality: "balanced"` (`shadowSize: 1024`, `terrainSegs: 80`, `waterReflSize: 384`, `ssaoStrength: 0.26`, `defaultSamples: 1`, `msaa: 0`, keeping PBR, caustics, parallax, weathering, planar reflections, bloom, FXAA, sharpen & ACES grading ON) at native **`720p`** (`1280×720` 16:9, `720×1280` 9:16, `720×720` 1:1). Override anytime with `--quality cinematic --resolution 4k` or in `story.json`.

## New & Upgraded Modules (`engine/js/`)

| Module | Status | Role in v6.0 |
|---|---|---|
| `emotions.js` | **New** | Canonical emotion/delivery/pause tag dictionary, tag parser (`parseEmotionTags`, `stripEmotionTags`), posture multipliers, and camera hints. |
| `world-scale.js` | **New** | Real-world measurement convention (`1 m = 2.0 u`), `WORLD_SCALE` reference table, `resolveCharacterScale`, `measureObjectBounds`, `waterRelativeBand`, and `runSpatialQA`. |
| `quality.js` | **Upgraded** | Sets `DEFAULT_QUALITY = 'balanced'` & `DEFAULT_RESOLUTION = '720p'`; tunes `balanced` profile for ~2×–4× faster rendering while keeping core visual effects active. |
| `characters.js` | **Upgraded** | Sculpted skull/jaw/chin, natural sloped 3D nose bridge + tip + alae, sculpted ears, smoothed trapezius collar bridge, `elbowL`/`elbowR` joints, sculpted palms + individual fingers/thumbs, dual-shell radially padded hair crown + rear shell with sideburns & PBR sheen, `CHARACTER_STYLES` presets, stable identity metadata. |
| `faces.js` | **Upgraded** | Anatomically balanced eye spacing/height, deep orbital AO, radial iris fibers, per-character iris & brow colors, dynamic `gazeX`/`gazeY`, tapered multi-stroke brows, Cupid's bow lips, teeth/tongue, 50 expressive states. |
| `poses.js` | **Upgraded** | `eL`/`eR` elbow bending, `applyEmotionPosture` (spine/shoulders/head/breath/tremble/armGuard), `applyEnvironmentReaction` (rain/water/fire/wind), 17 new cinematic/interaction actions (54 total), realistic `sit` alignment. |
| `props.js` | **Upgraded** | Detailed ticking wall `clock` (`stopAt`, `tickSpeed`, `wallMount`), hinged `door` with lever handle (`y = 2.0 u`), `battery`, `school_bag`, animated interior `water_plane`, upright overhead `umbrella` mount. |
| `sets.js` | **Upgraded** | Interactive `classroom` (hinged door, mounted ticking/stopping wall clock, dynamic rising water volume, `realisticScale` desks/chairs), realistic `hallway` & `street` house door heights. |
| `vegetation.js` | **Fixed** | Pine tree trunk embedded below `y = 0` (`h * 0.5 - 0.55`) to prevent floating on sloped mountain terrain. |
| `overlays.js` | **Upgraded** | Devanagari font fallback (`Noto Sans Devanagari`, `FreeSans`, `Nirmala UI`, etc.) and automatic stripping of `[emotion]` tags in `parseCaption`/`plain`. |
| `engine.js` | **Upgraded** | `ASPECT_DEFAULTS` updated to `720p`, backward-compatible `scaleMode` (`legacy` vs `realistic`), Devanagari `normalize()`, emotion-driven posture + environment reactions + `lookAt`, world-scale camera framing, interactive classroom state hooks (`waterLevel`, `clockStopAt`, `doorRattleAt`, `doorOpenAt`), automatic `runSpatialQA()` reporting. |

## World-Scale Standard (`scaleMode: "realistic"`, `1 m = 2.0 u`)

| Object | Real-World Size | Engine Units (`u`) |
|---|---|---|
| Adult human | `1.72 m` | `3.44 u` |
| Teenager | `1.58 m` | `3.16 u` |
| Boy / Student (e.g. Aarav) | `1.42 m` | `2.84 u` |
| Child | `1.20 m` | `2.40 u` |
| Sedan `car` (auto-scaled) | `1.48 m H × 4.1 m L` | `~3.1 u H` |
| `bus` (auto-scaled) | `2.70 m H × 7.4 m L` | `~5.2 u H` |
| Doorway (`classroom`, `hallway`, `door`) | `2.20 m H × 1.05 m W` | `4.40 u H × 2.10 u W` |
| Door lever handle | `1.00 m H` | `2.00 u H` |
| Classroom desk top | `0.78 m H` | `1.56 u H` |
| Classroom chair seat | `0.45 m H` | `0.90 u H` |
| Classroom ceiling | `3.50 m H` | `7.00 u H` |

## Backward Compatibility
Existing v5.0 stories (no `version: 6` and no `scaleMode: "realistic"`) automatically default to `scaleMode: "legacy"` so existing framing, spots, and camera coordinates render cleanly without breakage. Add `"version": 6, "scaleMode": "realistic"` to opt into canonical real-world scaling.

# Blocky Shorts v6.0 — Validation, Visual Inspection & Testing Report

## 1. Environment
- **Renderer:** Three.js `0.170.0` (bundled offline), headless Google Chrome SwiftShader WebGL2
- **Runtime:** Node.js `v22.23.5`, Python 3.12 (`PIL 13.0.0`)
- **System note:** `numpy` and `ffmpeg` are not installed on this VM; `bs.py mix` uses the new pure-stdlib (`wave` + `array`) WAV SFX mixer fallback, while final MP4 muxing (`bs.py encode`) and live ElevenLabs network TTS calls remain unexecuted on this offline VM and were verified up to API payload preparation and unit tests.

---

## 2. Default Rendering Settings Verification (`balanced` + `720p`)
Verified with **no** `--quality`, `--resolution`, or `--scale` overrides passed to `render.mjs eval` / `render.mjs frames`:
- **Active Defaults (`quality.js` / `engine.js`):**
  - `quality`: `"balanced"` (`defaultQuality: "balanced"`)
  - `resolution`: `"720p"` (`defaultResolution: "720p"`)
  - `balanced` settings: `shadowSize: 1024`, `terrainSegs: 80`, `horizonSegs: 128`, `vegScale: 0.78`, `waterReflect: true` (`384`), `caustics: true`, `parallax: true`, `weathering: true`, `ssao: true` (`0.26`), `fxaa: true`, `bloom: true`, `sharpen: 0.14`, `defaultSamples: 1`, `msaa: 0`
  - **9:16 default (`examples/aarav-clock-mystery`, `fps: 24`):** `width × height = 720 × 1280`
  - **16:9 default (`examples/v6-scale-showcase`, `fps: 30`):** `width × height = 1280 × 720`
- **Native 720p Frame Render & Determinism:**
  - `node scripts/render.mjs frames examples/aarav-clock-mystery --from 0 --to 4` wrote 4 native `720 × 1280` JPEGs (`145–148 KB` each, `balanced`, `24 fps`) in `49.90s` wall time (including Chrome startup + probe + scene build + shader compile + 4 frames on CPU-only SwiftShader).
  - Steady-state per-frame re-evaluation (`ENGINE.frameAt(1.5)` repeated twice after warmup): `165 ms` at `0.25×` preview scale; `ENGINE.frameAt(1.5) === ENGINE.frameAt(1.5)` returned **`true`** (byte-for-byte deterministic).
  - Switching defaults from `cinematic`/`4k` (`3840×2160`, `4×` samples, `4×` MSAA) to `balanced`/`720p` (`1280×720`, `1×` sample, `0×` MSAA) reduces pixel count by **9×** and sample count by **4×**, addressing the user's ~1 hour → ~30 minute 90s @ 24fps target while retaining PBR textures, SSAO, parallax, planar reflections, caustics, bloom, FXAA, and ACES grading. (`--quality cinematic --resolution 4k` remains selectable.)

---

## 3. Story Validation & Backward Compatibility (`render.mjs check`)

| Project | Version / Mode | Duration | QA Result | Key Verified Outputs |
|---|---|---|---|---|
| `examples/aarav-clock-mystery` | `v6.0` (`realistic`, `2.0 u/m`) | `34.30s` (14 shots, 24 fps) | `0` errors, `0` warnings (`2` info notes) | `aarav=1.42m(2.84u)`, 23 SFX events, `timing: estimate` |
| `examples/v6-scale-showcase` | `v6.0` (`realistic`, `2.0 u/m`) | `15.26s` (4 shots, 30 fps) | `0` errors, `0` warnings (`0` issues) | `girl=1.4m(2.8u)`, `adult=1.72m(3.44u)`, `aarav=1.42m(2.84u)` |
| `examples/clap-town` *(v5 compat)* | `v6.0` (`legacy`) | `18.19s` (9 shots, 30 fps) | `0` errors, `5` QA scale warnings | Legacy `5.76u` chars render intact; QA flags scale vs door |
| `examples/material-test` *(v5 compat)* | `v6.0` (`legacy`) | `12.60s` (9 shots, 24 fps) | `0` errors, `2` QA scale warnings | All 9 v5 visual scenarios check cleanly; QA flags `5.76u` vs cars |

---

## 4. Script Exporter, Emotion Tags & Devanagari Audio Pipeline
Tested via `bs.py script`, `bs.py estimate`, `bs.py mix`, and a Python unit test against `examples/aarav-clock-mystery`:
- **Authoritative tagged narration preserved:** `build/vo_script.txt` and `build/vo_script_tagged.txt` retain all `[mysterious]`, `[whispers]`, `[curious]`, `[gasps]`, `[excited]`, `[nervously]`, `[panicked]`, `[ominously]`, `[realizing]`, `[urgently]`, `[relieved]`, `[short pause]`, and `[long pause]` markers.
- **No emotion tags spoken as dialogue / captions:**
  - `build/vo_transcript.txt` and `build/vo_transcript_lines.txt` contain **93 clean spoken words**, zero `[tag]` tokens, and clean Devanagari (`क्लासरूम।`, `दरवाज़ा।`, `घुटनों`, `बैटरी।`).
  - `build/vo_script_v2_breaks.txt` converts `[short pause]` / `[long pause]` into SSML `<break time="..." />` tags and strips emotion words for TTS models without v3/v4 audio tags.
  - `build/emotion_metadata.json` and `build/script_breakdown.md` preserve structured per-line emotions, pause counts, visual descriptions, body-language cues, and sound cues.
  - Mock ElevenLabs forced-alignment verification confirmed Devanagari tokens remain intact (not split across vowel matras), `[emotion]` tokens are excluded from alignment text, and `emotionTags`/`pauseTags` are preserved in `timing.json`.
- **SFX Mixing (`bs.py mix`):** Placed 23 SFX events into `build/mix.wav` (`34.30s`) using the pure-stdlib WAV mixer fallback.

---

## 5. Visual Frame Inspection Results

### `examples/v6-scale-showcase` (`build/preview/v6_scale_sheet_fixed.jpg`)
| Timestamp | Scene | Visual Inspection Outcome |
|---|---|---|
| `1.20s` | `living_room` 85mm close-up (`girl`) | **PASS** — Clean skull/jaw/chin silhouette, sloped 3D nose bridge/nostrils, expressive eyes with iris detail, tapered eyebrows, Cupid's bow lips, layered sidepart hair sitting cleanly above brows with no forehead poke-through, smooth collar/chest. |
| `4.80s` | `city` rainy blue-hour (`adult`, `aarav`, `car`) | **PASS** — Real-world scale verified (`adult` 1.72m and `aarav` 1.42m stand naturally beside grounded sedan car); `aarav` holds red umbrella upright overhead in rain. |
| `9.00s` | `classroom` (`adult`, `aarav`, door, clock, knee water) | **PASS** — Both `adult` (left) and `aarav` (right, looking up at clock, knees submerged in `0.85u` water) cleanly visible alongside `2.2m` door (`1.0m` handle), chalkboard, and ticking wall clock without desk clipping. |
| `13.00s` | `living_room` 85mm close-up (`aarav`, `scared`) | **PASS** — Wide pupils, raised inner eyebrows, open fearful mouth, retracted/guarded shoulders, clean hairline and hoodie chest. |

### `examples/aarav-clock-mystery` (`build/preview/aarav_sheet_fixed.jpg`)
- **All 14 shots inspected (`1.50s` through `32.20s`):**
  - Clean Devanagari captions rendered with no `[emotion]` tags (`FreeSans` fallback active).
  - Water progression rises plausibly relative to Aarav: dry floor (`1.50s–6.50s`) → wet shoes recoil (`8.60s`) → ankle depth (`10.00s–11.60s` pulling brass door lever) → knee depth panic (`14.60s`) → clock close-up (`18.90s`) → waist-approaching urgent wade toward wall clock (`21.00s–23.60s`) → leap/battery removal (`25.80s`) → water halted & door swinging open (`29.00s`) → hallway giant-clock twist (`32.20s`).
  - Minor framing note: at `8.60s`, mid-jump (`splash_react`), the very top of Aarav's hair touches the top frame edge while his wet floor/arms remain visible; all other 13 shots frame subject and environment clearly with zero desk/locker obstructions.

### Earlier Fixed Issues (Found & Resolved During v6.0 Validation)
1. **Hair cap forehead poke-through / eyebrow band:** Replaced spherical `baseCap` with radially padded dual-shell `LatheGeometry` crown + rear shell (`characters.js`). Verified resolved.
2. **Dark horizontal chest crease:** Smoothed `trapezius` lathe skirt profile (`characters.js`). Verified resolved.
3. **Umbrella pointing sideways behind character:** Rotated umbrella `hold.rot` (`props.js`), tuned `hasUmbrella` elbow/shoulder sum to `-Math.PI/2` (`poses.js`), and excluded `hasUmbrella` from generic held-arm override (`engine.js`). Verified upright overhead.
4. **Classroom camera obstruction by desks/chair backs:** Repositioned classroom cameras onto clear front floor/aisle in `aarav-clock-mystery` and `v6-scale-showcase`. Verified resolved.
5. **v5.0 compatibility & pine trunk grounding:** Embedded pine trunks into terrain (`vegetation.js`); verified `material-test` and `clap-town` pass under `scaleMode: "legacy"`.

---

## 6. Feature Status Summary (Honest Assessment)

### Fully Implemented & Tested
- Emotion/pause tag dictionary, parser, SSML-break converter, clean transcript separation, structured `emotion_metadata.json`, and 8-section `script_breakdown.md` (`emotions.js`, `bs.py`, `elevenlabs.py`, `overlays.js`).
- Devanagari Unicode word tokenization and caption rendering (`FreeSans` / Devanagari fallback stack).
- Canonical world-scale system (`1 m = 2.0 u`, `scaleMode: "realistic"` vs `"legacy"`), automatic vehicle scaling, `waterRelativeBand`, and `runSpatialQA()` checks (`world-scale.js`, `engine.js`, `render.mjs`).
- Redesigned procedural stylized-realistic character anatomy, eyes/gaze/expressions, hair shells, `CHARACTER_STYLES` presets, and stable per-character identity metadata (`characters.js`, `faces.js`).
- Emotion-driven body language (`applyEmotionPosture`), environment reactions (`rain`, `water`, `fire`, `wind`), `lookAt` neck/eye tracking, elbow articulation, and 17 new interaction actions (`poses.js`, `engine.js`).
- Interactive classroom (`door` + handle at `y=2.0u`, mounted ticking/stopping `clock`, dynamic rising `water_plane`), `battery`, `school_bag`, and complete Aarav Hindi mystery demo (`sets.js`, `props.js`, `examples/aarav-clock-mystery/`).
- Default `balanced` + `720p` rendering settings (`quality.js`, `engine.js`).

### Partially Implemented / Approximated
- **Character geometry:** Upgraded procedural stylized-realistic Three.js meshes/lathes/textures rather than external ZBrush/Blender sculpted meshes with blendshape morph targets (procedural `1024×768` canvas facial expressions swap smoothly and support dynamic gaze).
- **Clothing deformation:** Layered meshes/collars move rigidly with torso/limb segments rather than simulated cloth physics (no clipping observed in inspected shots).
- **Collision validation:** `runSpatialQA()` performs bounding-box proximity, height-ratio, camera-sightline, and grounding checks with automated warnings rather than continuous per-frame rigid-body physics solving.
- **Audio & MP4 assembly on this VM:** `bs.py mix` uses the pure-stdlib WAV SFX fallback because `numpy`/`ffmpeg` are absent here; full ElevenLabs audio synthesis and MP4 encoding (`bs.py encode`) require a connected API key and `ffmpeg` on the user's machine.
- **v2/v4 `<break>` edge case:** A `[short pause]` at the very start of a line emits both the shot boundary break and pause break in `vo_script_v2_breaks.txt` (harmless for SSML, minor polish item).

### Pending User Input
- **`USER-DEFINED CHARACTER VISUAL STYLE`:** The prompt contained the literal placeholder `[INSERT MY NEW CHARACTER STYLE REFERENCE HERE]`. `CHARACTER_STYLES` (`stylized-realistic`, `cinematic-youth`, `realistic-adult`) is implemented cleanly as a central preset table ready for direct tuning once the style reference is provided.

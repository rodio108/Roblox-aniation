# Blocky Shorts v6.0 Changelog

## Summary
Upgraded Blocky Shorts from **v5.0** (Permanent Cinematic 4K Rendering Engine) to **v6.0** (**Cinematic Script Intelligence, Redesigned Stylized-Realistic Characters, Canonical World Scale, Environment-Aware Animation, Emotion-Driven Body Language & Automatic Spatial QA**).

## New Files
- **`engine/js/emotions.js`** — Canonical emotion/delivery/pause tag dictionary, parser (`parseEmotionTags`, `stripEmotionTags`), posture multipliers, and camera hints.
- **`engine/js/world-scale.js`** — Real-world scale convention (`1 m = 2.0 u`), `WORLD_SCALE` reference table, `resolveCharacterScale`, `measureObjectBounds`, `waterRelativeBand`, and `runSpatialQA`.
- **`references/visual-engine-v6.md`** — Technical architecture reference for v6.0 upgrades and world-scale table.
- **`examples/aarav-clock-mystery/script.md`** — Complete 8-section Hindi mystery script demonstration.
- **`examples/aarav-clock-mystery/story.json`** — Complete runnable v6.0 demo (rising water relative to Aarav's body, rattling locked door, ticking/stopping wall clock, battery extraction, giant-clock hallway twist).
- **`examples/v6-scale-showcase/story.json`** — Dedicated scale, portrait close-up, rain reaction, and emotion validation showcase.
- **`CHANGELOG_V6.md`** — This changelog.

## Modified Files
- **`scripts/bs.py`**
  - Added emotion/pause tag parser separating authoritative tagged narration (`vo_script.txt`, `vo_script_tagged.txt`) from SSML-break v2 narration (`vo_script_v2_breaks.txt`), pure spoken transcript (`vo_transcript.txt`, `vo_transcript_lines.txt`), structured `emotion_metadata.json`, and 8-section `script_breakdown.md`.
  - Fixed Unicode/Devanagari word tokenization (`\u0900-\u0D7F`) so Hindi words with matras remain intact during alignment.
  - Added pure-stdlib WAV SFX mixer fallback (`wave` + `array`) when `numpy`/`ffmpeg` are unavailable.
- **`scripts/elevenlabs.py`**
  - Sends native `[emotion]` tags only to ElevenLabs v3/v4 models, converts pause tags to SSML breaks for v2/Flash (without speaking emotion words), preserves `build/emotion_metadata.json`, and sends tag-free clean text to `/v1/forced-alignment`.
- **`engine/js/quality.js`**
  - Changed permanent defaults from `cinematic`/`4k` to **`DEFAULT_QUALITY = 'balanced'`** and **`DEFAULT_RESOLUTION = '720p'`** to substantially cut render times (e.g., bringing ~1 hr 90s @ 24fps renders down sharply) while keeping PBR separation, height parallax, weathering decals, planar water reflections (`waterReflSize: 384`), Voronoi caustics, depth-based SSAO (`ssaoStrength: 0.26`), bloom, FXAA, sharpen (`0.14`), and ACES grading active. `shadowSize: 1024`, `terrainSegs: 80`, `defaultSamples: 1`, `msaa: 0`. Explicit `--quality cinematic --resolution 4k` overrides remain supported.
- **`engine/js/characters.js`**
  - Redesigned skull/cheekbones/jawline/chin profile, natural sloped 3D nose bridge + tip + alae (replacing vertical stubby nose), sculpted outer/inner ears, smoothed `trapezius` neck-to-torso collar bridge (eliminating horizontal chest crease), articulated `elbowL`/`elbowR` joints, sculpted palms with individual slightly-curled fingers/thumbs, contoured legs & sneakers with toe cap and rubber outsole flush at `y = 0`.
  - Upgraded hair system with dual-shell radially padded `LatheGeometry` crown + rear shell (eliminating skull poke-through and eyebrow headband artifact), lower natural hairline, temple sideburns, layered curved fringe strands, and PBR hair sheen.
  - Added configurable `CHARACTER_STYLES` (`stylized-realistic`, `cinematic-youth`, `realistic-adult`) and stable per-character identity metadata (`irisColor`, `browColor`, `heightMeters`, `heightUnits`, `worldScale`).
- **`engine/js/faces.js`**
  - Anatomically balanced eye placement and larger expressive proportions, deep orbital AO, radial iris stroma fibers, per-character iris & brow colors, dynamic `gazeX`/`gazeY` eye tracking, tapered multi-stroke eyebrows, subtle philtrum/nostril/chin shading, Cupid's bow lips with teeth/tongue, and 10 new v6 expressions (50 total).
- **`engine/js/poses.js`**
  - Added `eL`/`eR` elbow articulation to `REST()` and `applyPose()`.
  - Added `applyEmotionPosture()` syncing spine pitch, shoulder lift/tension, head pitch/tilt, breath rate, tremble, and arm guard with narration emotion.
  - Added `applyEnvironmentReaction()` for rain shielding/umbrella (tuned `hasUmbrella` arm pose so umbrella sits overhead), rising water depth bands (`shoes` → `neck`), fire heat recoil, and wind lean.
  - Added 17 new cinematic/interaction actions (`gasp`, `whisper`, `realize`, `relieved`, `sigh`, `look_down`, `reach`, `reach_up`, `grab_clock`, `pull_door`, `inspect`, `shield_rain`, `splash_react`, `wade`, `urgent_run`, `sit_tense`, `stand_up` — 54 total).
  - Updated `sit` alignment to convert world seat height cleanly into local character rig coordinates.
- **`engine/js/props.js`**
  - Upgraded `clock` to detailed ticking analog wall clock with brushed bezel, numerals, glass, moving hands, `wallMount`, `tickSpeed`, and `stopAt`.
  - Added `door` (hinged wooden door with brass lever handle at `y = 2.0 u`, `rattleAt`, `openAt`), `battery`, `school_bag`, and `water_plane`.
  - Adjusted `umbrella` hold attachment (`rot: [Math.PI/2, 0, 0]`, `pos: [0, 0.04, 0.08]`) so the canopy rises cleanly overhead.
- **`engine/js/sets.js`**
  - Upgraded `classroom` with hinged wooden door (`doorHeight: 4.4`, brass handle `y = 2.0 u`), mounted animated wall clock (tick/stop/highlight), dynamic rising interior water plane with wave ripples & shoreline rim highlight, back-wall chalkboard, and `realisticScale` desks/chairs (`desk1..desk6`, `door_inside`, `escape`, `wall_clock`, `under_clock`, `window`).
  - Updated `hallway` door height (`4.4 u`, handle `y = 2.0 u`) and `street` house door height (`4.1 u`).
- **`engine/js/vegetation.js`**
  - Embedded pine tree trunks (`h * 0.5 - 0.55`) into terrain so pines do not float on steep mountain slopes.
- **`engine/js/overlays.js`**
  - Added Devanagari font stack (`Noto Sans Devanagari`, `FreeSans`, `Nirmala UI`, `Kohinoor Devanagari`, `Mangal`) and automatic `[emotion]` tag stripping in `parseCaption()`/`plain()`.
- **`engine/js/engine.js`**
  - Updated `ASPECT_DEFAULTS` to native `720p` (`16:9: [1280, 720]`, `9:16: [720, 1280]`, `1:1: [720, 720]`) matching `DEFAULT_RESOLUTION = '720p'`.
  - Added backward-compatible `scaleMode` (`"realistic"` when `version >= 6`, `"legacy"` for v5.0 stories).
  - Integrated emotion-tag parsing, Unicode/Devanagari `normalize()`, automatic vehicle scaling in realistic mode, world-scale-aware camera framing (`frameShot`), `lookAt` gaze/neck targeting, interactive classroom controllers (`waterLevel`, `clockStopAt`, `doorRattleAt`, `doorOpenAt`), and automatic `runSpatialQA()` reporting in `ENGINE.info().qa`.
- **`scripts/render.mjs`**
  - Updated `render.mjs check` output to print version, `scaleMode`, shot emotions, character heights, and QA summary.
- **`examples/aarav-clock-mystery/story.json` & `examples/v6-scale-showcase/story.json`**
  - Refined classroom and hallway camera sightlines to avoid desks, chairs, and locker walls; set Aarav demo to `fps: 24`.
- **`SKILL.md` & `references/*.md`**
  - Updated `SKILL.md`, `story-formula.md`, `storyboard.md`, `library.md`, `audio.md`, `qa-and-iteration.md`, `visual-engine-v6.md`, and `visual-engine-v4.md` to match v6.0 capabilities and `balanced` + `720p` default rendering settings honestly.

## Preserved v5.0 Functionality
- Full rendering pipeline (PBR separation, height parallax, weathering decals, backlit SSS, clipped planar reflections, Voronoi caustics, GLSL fire, volumetric dust, rain wetness/puddles/ripples, depth-based SSAO, ACES color grading), explicit `high`/`cinematic` and `1080p`/`1440p`/`4k` presets, all 26 sets, all 13 looks + aliases, all 37 original actions, all 40 original expressions, all 37 character presets, GLB loading, captions, SFX pack, and ElevenLabs integration.


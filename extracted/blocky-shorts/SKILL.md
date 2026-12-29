---
name: blocky-shorts
description: Creates cinematic 720p balanced 3D animated story videos (16:9, 9:16, or 1:1; up to 4K cinematic via overrides) with emotion-tagged storytelling, redesigned stylized-realistic procedural 3D characters, canonical real-world scale, environment-aware animation (rising water, rain, fire, wind, lookAt), 13 cinematic looks, PBR/SSAO/caustics/SSS/fire/planar-water rendering ON by default, SFX, tag-free captions (including Hindi Devanagari), and optional GLB models. Always begin with a short guided intake for new story projects.
---
# Blocky Shorts v6.0 — Cinematic Script Intelligence, Realistic Characters & Environment-Aware Engine

Create polished **balanced 720p** (fast-rendering, optionally `1080p`/`1440p`/`4k`) 3D animated story videos (`9:16`, `16:9`, or `1:1`). The finished deliverable is one MP4 containing emotion-driven stylized-realistic 3D animation, voice-over (when provided), tag-free timed captions (Latin & Devanagari supported), sound effects normalized to `-14 LUFS`, and built-in background music that ducks under the voice.

The renderer is a custom Three.js `0.170.0` cinematic engine (**permanent defaults: `balanced` quality & native `720p` resolution** — `1280×720` 16:9, `720×1280` 9:16, `720×720` 1:1 — tuned for fast rendering while preserving PBR textures, SSAO, parallax, weathering, caustics, planar reflections, bloom, FXAA, and ACES grading; `cinematic` / `4k` remain available via `--quality cinematic --resolution 4k` or `story.json` overrides). Backward compatible with v5.0 stories via `scaleMode: "legacy"`, and **automatic real-world scaling** `1 m = 2.0 u` via `version: 6` / `scaleMode: "realistic"`.

## Key v6.0 Upgrades Over v5.0
1. **Cinematic Emotion-Tagged Script Intelligence** (`references/story-formula.md`, `engine/js/emotions.js`, `scripts/bs.py`)
   - Every script uses expressive emotional & vocal delivery tags (`[mysterious]`, `[whispers]`, `[curious]`, `[gasps]`, `[excited]`, `[nervously]`, `[panicked]`, `[realizing]`, `[urgently]`, `[relieved]`, `[short pause]`, `[long pause]`, etc.) matched to scene psychology.
   - `bs.py script` separates tagged narration (`vo_script.txt` / `vo_script_tagged.txt` for ElevenLabs v3/v4), SSML break narration (`vo_script_v2_breaks.txt` for v2/Flash — no emotion words spoken!), clean spoken transcript (`vo_transcript.txt`), structured emotion metadata (`emotion_metadata.json`), and an 8-section screenplay breakdown (`script_breakdown.md`).
   - Captions and alignment strip all `[emotion]` tags automatically (`overlays.js`, `engine.js`, `bs.py`). Full Unicode Devanagari tokenization preserves Hindi words intact.
2. **Redesigned Stylized-Realistic Character Models** (`engine/js/characters.js`, `engine/js/faces.js`)
   - Sculpted skull, cheekbones, tapered jawline, chin, natural sloped nose bridge + rounded tip + alae, sculpted ears, smooth neck-to-torso collar bridge, articulated `elbowL`/`elbowR` & `kneeL`/`kneeR` joints, sculpted palms with individual fingers/thumbs, contoured legs & sneakers grounded flush at `y = 0`.
   - Anatomically balanced eyes with orbital AO, radial iris fibers, per-character iris & brow colors, dynamic `gazeX`/`gazeY`, tapered multi-stroke eyebrows, Cupid's bow lips, teeth/tongue, and 50 expressive facial states.
   - Lower natural hairline built outside the skull dome (zero poke-through) with layered forehead fringe strands, temple sideburns, and PBR hair-strand sheen.
   - Configurable art-direction table `CHARACTER_STYLES` (`stylized-realistic`, `cinematic-youth`, `realistic-adult`) ready for custom user style references.
3. **Canonical World-Scale & Spatial Consistency** (`engine/js/world-scale.js`)
   - Real-world convention (`1 m = 2.0 u`) when `scaleMode: "realistic"` (automatic for `version: 6`): Adult `1.72 m (3.44 u)`, Teen `1.58 m (3.16 u)`, Boy/Girl `1.42 m (2.84 u)`, Child `1.20 m (2.40 u)`, Sedan car `~1.5 m (3.1 u)`, Doorway `2.2 m (4.4 u)`, Handle `1.0 m (2.0 u)`, Desk `0.78 m (1.56 u)`, Chair seat `0.45 m (0.90 u)`.
   - Vehicle props (`car`, `police_car`, `ambulance`, `bus`) auto-scale proportionally when `scaleMode: "realistic"`.
   - Camera framing (`frameShot`) automatically adapts shot sizes (`extreme`–`establishing`) to actor height.
4. **Environment-Aware & Emotion-Driven Animation** (`engine/js/poses.js`, `engine/js/engine.js`)
   - Emotion posture layer (`applyEmotionPosture`) synchronizes spine pitch, shoulder tension/lift, head pitch/tilt, breath rate, tremble, and arm guard with narration emotions.
   - Environment reaction layer (`applyEnvironmentReaction`) responds automatically to rain (shield/umbrella), rising water depth bands (`shoes`, `ankle`, `shin`, `knee`, `thigh`, `waist`, `chest`, `neck`), fire heat recoil, and wind gusts.
   - Dynamic `lookAt` head & eye gaze tracking (`"clock"`, `"door"`, actor name, spot, or `[x,y,z]`).
   - 17 new cinematic/interaction actions (`gasp`, `whisper`, `realize`, `relieved`, `reach`, `reach_up`, `pull_door`, `inspect`, `shield_rain`, `wade`, `splash_react`, `grab_clock`, `sigh`, `look_down`, `urgent_run`, `sit_tense`, `stand_up`) alongside all 37 v5 actions.
5. **Interactive Classroom & New Props** (`engine/js/sets.js`, `engine/js/props.js`)
   - `classroom` now includes a real hinged door with reachable brass handle (`y = 2.0 u`), mounted animated analog wall clock (tick/stop/highlight), dynamic rising interior water plane (`shot.waterLevel`), and realistic-scale desks/chairs.
   - New/upgraded props: `clock` (animated ticking wall clock with `stopAt`/`tickSpeed`), `door` (hinged with lever handle, `rattleAt`/`openAt`), `battery`, `school_bag`, `water_plane`.
6. **Automatic Spatial & Caption QA** (`world-scale.js`, `render.mjs check`)
   - Reports scale ratio issues (character vs car/door), foot grounding, overlaps, identity consistency, caption emotion-tag leakage, and shot-framing repetition inside `ENGINE.info().qa` and `render.mjs check`.
7. **Fast Balanced 720p Default Rendering Pipeline** (upgraded from v5.0)
   - Default `balanced` quality (`1024` PCFSoft shadows, `defaultSamples: 1`, `msaa: 0`, `waterReflSize: 384`, depth-based SSAO, PBR separation, height parallax, weathering decals, backlit SSS, clipped planar water reflections, Voronoi caustics, GLSL fire, volumetric dust, rain wetness/puddles/ripples, FXAA, bloom, and ACES Filmic color grading) at native `720p`. Explicitly pass `--quality cinematic --resolution 4k` whenever maximum quality is desired.

## PERMANENT AUTOMATIC VISUAL QUALITY — MANDATORY
Never ask the user which rendering quality tier, PBR textures, SSAO, reflections, caustics, fire, fog, mist, or eye details they want. The upgraded `balanced` `720p` engine is permanently ON by default for fast renders without sacrificing core visual features.

## BACKGROUND MUSIC — AUTOMATIC
Every video gets the built-in music in `assets/music/`. Do not ask the user about music. Priority: `--no-music` > `--music FILE` > `<project>/audio/music.mp3` > built-in default. If `bs.py mix` prints a music warning, tell the user. Details: `references/audio.md` §7.

## LANGUAGE RULE
All workflow communication must be in **English**, regardless of the language the user types in. Only the creative narration/dialogue script is written in the user's selected language (Hindi, Hinglish, English, or another requested language).

## NON-NEGOTIABLE INTERACTION RULES
1. Do not start by inventing a topic. Ask Stage 1 first.
2. Ask one stage at a time with numbered choices.
3. Never silently choose topic, format, duration, narration language, or voice-over path.
4. Show the full 8-section emotion-tagged script and wait for explicit approval before building the storyboard.
5. The user's uploaded voice-over is the timing master. Never deliver estimated timing as final when a VO is planned.
6. Never leak `[emotion]` or `[pause]` tags into on-screen captions or non-tag TTS providers.
7. Never claim a final render or feature works without checking the actual files/output.

## Guided Intake Sequence
- **Stage 1 — What does the user have?** (1. topic/idea, 2. rough idea, 3. complete script, 4. nothing yet)
- **Stage 2 — Story format** (weird rule comedy, school/classroom, family/home, superpower/fantasy, mystery/suspense/light horror, survival/challenge, social experiment/city life, other)
- **Stage 3 — Video length** (20–30s, 45–60s, 60–90s, 2–3 min)
- **Stage 4 — Language & narration** (Hindi, Hinglish, English, other)
- **Stage 5 — Write & approve 8-section emotion-tagged script** (title, premise, emotion-tagged narration, shot-by-shot breakdown, visual description, character emotion/body language, estimated duration, sound/silence cues)
- **Stage 6 — Voice-over handoff** (`python3 scripts/bs.py script <PROJECT>` → share `vo_script.txt` for ElevenLabs v3/v4 or `vo_script_v2_breaks.txt` for v2/Flash; preserve `emotion_metadata.json`; stop and wait for uploaded `audio/vo.mp3`)
- **Stage 7 — Align uploaded VO** (`python3 scripts/bs.py align <PROJECT>` — Unicode/Devanagari safe, strips emotion tags from aligned text)
- **Stage 8 — Storyboard (`story.json` v6.0)** with `"version": 6`, `"scaleMode": "realistic"`, real-world proportions, varied cinematic camera framing, `emotion` tags, `lookAt`, and environmental interaction
- **Stage 9 — Sound design & music** (built-in SFX pack + the default music in `assets/music/`, added automatically by `bs.py mix`; music needs `numpy` + `ffmpeg`)
- **Stage 10 — Render & QA** (`render.mjs check` → inspect QA report → `render.mjs preview` → inspect frames → `render.mjs frames` → `bs.py mix` → `bs.py encode`)
- **Stage 11 — Delivery** (verified MP4 path, duration, resolution, VO sync status, SFX/music status, honest limitations)

## References
- Storytelling & emotion tags: `references/story-formula.md`
- `story.json` v6.0 schema: `references/storyboard.md`
- Complete engine library & world-scale table: `references/library.md`
- Audio, emotion tags & Devanagari alignment: `references/audio.md`
- QA checks & troubleshooting: `references/qa-and-iteration.md`
- v6.0 architecture overview: `references/visual-engine-v6.md`
- v5.0 rendering pipeline details: `references/visual-engine-v4.md`
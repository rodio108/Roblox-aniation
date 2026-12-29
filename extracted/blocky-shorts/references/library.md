# Library (v2) — everything the engine can build

Names here are exact. If something you need is missing, see "Extending" at the bottom. Don't invent names: unknown names produce warnings in `render.mjs check`, and the thing silently falls back to a default.

## Contents
1. Sets and spots (14 sets)
2. Characters: presets (37), look options, add-ons, expressions (40)
3. Actions (body animation)
4. Props and animals (58+ objects)
5. Camera: shot sizes, angles, sides, moves, whip, crash
6. Moods, weather particles & transitions
7. FX: overlays and graphics
8. Sound events
9. v2 graphics options
10. Extending the engine

---

## 1. Sets and spots
Every set faces the camera from +z ("front"). A **spot** is a named place: `"spot": "sofa"`. Spots marked *(seat)* sit the actor down automatically. *(bed)* lays the actor down.

| set | what it is | spots |
|---|---|---|
| `plaza` | town square with fountain, lamps, benches, palms/pines, ocean, hills. `setOpts: {"stage": true}` adds a stone stage + wooden lectern | center, front, left, right, fountain, bench *(seat)*, podium (on stage), far |
| `street` | road, sidewalks, crosswalk, row of houses (windows light up at night), parked clearcoat cars, traffic light | sidewalk, center, road, left, right, door, crosswalk |
| `living_room` | sofa (left, facing right), TV on right wall, rug, coffee table, lamp, shelf, window | sofa *(seat)*, sofa2 *(seat)*, center, tv, window, door |
| `bedroom` | bed (head toward back wall), nightstand + alarm clock, wardrobe, window, poster | bed *(bed)*, bedside, center, window, door |
| `classroom` | 6 desks, chalkboard on the front wall (behind camera), bulletin board, windows. `setOpts: {"board": "FRACTIONS\n3/8 + 5/12 = ?"}` | desk1…desk6 *(seat)*, teacher, board, center |
| `office` | 6 desks with glowing monitors, office chairs, city-view window, water cooler | desk1…desk6 *(seat, facing monitors)*, center, cooler, window |
| `farm` | grass, red barn, fence, hay bales, trees | barn, field, center, post (top of a fence post — put a rooster there), fence |
| `clinic` | dentist/doctor room: reclined chair, overhead lamp, cabinets, poster | chair *(seat, reclined)*, doctor, center, door |
| `studio` | seamless colored backdrop (`setOpts: {"color": "#3a7bd5"}`) for talking-heads, title moments, abstract gags | center, left, right |
| `kitchen` *(v2)* | checker tile floor, marble counter, stove, metallic fridge, wood island, window | counter, island, fridge, center, left, right |
| `hallway` *(v2)* | school corridor lined with colored lockers, tiles, door at far end, overhead panels | center, far, left, right, door |
| `park` *(v2)* | winding dirt path, reflective pond with stone bank, benches, lamps, flower patches, trees | center, path, bench *(seat)*, pond, left, right |
| `beach` *(v2)* | textured sand, shimmering turquoise ocean, foam, umbrellas, towel, surfboard, palms | center, water, left, right, towel *(bed)* |
| `space` *(v2)* | cratered lunar surface, metallic launch pad, glowing Earth with atmosphere in sky | center, pad, left, right |

Positions can always be given directly: `"at": [x, y, z]`. In the plaza, the fountain is at the origin and the camera side is +z; actors usually stand around z = 6–10.

## 2. Characters

### Presets (`"preset": "..."`) — 37 total
**Original:** `kid` `girl` `boy` `dad` `mom` `grandma` `grandpa` `teacher` `mayor` `boss` `worker` `chef` `doctor` `dentist` `cop` `farmer` `gamer` `noob` `king` `robot` `villain`

**New in v2:** `astronaut` `ninja` `knight` `wizard` `pirate` `firefighter` `scientist` `athlete` `superhero` `zombie` `alien` `baker` `judge` `waiter` `mechanic` `streamer`

Any cast name that isn't defined gets a random but consistent look, which is handy for extras (`"s1"`, `"kid2"`).

### Look options (override any preset)
```json
"hero": { "preset": "kid", "skin": "#f5cd30", "shirt": "#1fbf6a", "shirtDesign": "stripe", "accent": "#ffffff",
          "pants": "#2b4fb8", "shoes": "#ffffff", "sleeves": "long|short|none", "bottom": "pants|shorts|skirt",
          "hat": "cap", "hatColor": "#e8352e", "hair": "short", "hairColor": "#2a1a0e",
          "extras": ["glasses"], "belt": "#2c1e12", "beard": "#3b2716", "expr": "smile" }
```
- **shirtDesign**: `plain` `stripe` `stripes` `number:7` `letter:A` `star` `heart` `suit` `hoodie` `overalls` `coat` `police` `chef` `tie` `skull` `tank` + *(v2)* `jacket` `jersey:10` `vest` `armor` `space` `ninja` `pirate` `wizard` `fire` `super:S` `zombie` `uniform` `lab`
- **hat**: `cap` `cap_back` `beanie` `top` `fedora` `hard` `crown` `chef` `police` `cowboy` `party` `bunny` + *(v2)* `cap_flat` `beret` `astronaut` `knight` `wizard` `pirate` `fire` `ninja` `viking` `graduation` `halo` (hats hide hair except `halo`)
- **hair**: `short` `spiky` `bob` `pony` `long` `buns` `bun` `afro` `mohawk` `bald` + *(v2)* `sidepart` `wavy` `curly` `dreads`
- **extras** (drawn on the face): `glasses` `shades` `stache` `blush` `freckles` + *(v2)* `scar` `eyepatch` `bandage`
- **body add-ons**: `"beard": color`, `"bowtie": color`, `"suspenders": color`, `"backpack": color`, `"cape": color`, `"headphones": color`, `"mask": true | color`, `"antenna": true` + *(v2)* `"belt": color`, `"apron": color`, `"scarf": color`, `"armor": color`, `"wings": color`, `"halo": true`

### Expressions (`"expr"` or `{"expr": "shock", "at": ...}`) — 40 total
`smile` `grin` `happy` `laugh` `smirk` `surprised` `shock` `scared` `sad` `cry` `angry` `furious` `sleepy` `asleep` `yawn` `strain` `sus` `love` `dead` `wink` `nervous` `blank` `evil` `cool` `disgust` `proud` `dizzy` `cringe` `talk` + *(v2)* `excited` `money` `confused` `bored` `sly` `robot` `starstruck` `hypno` `heroic` `shy` `ko`

Blinking is automatic (`"blink": false` turns it off). The mouth moves on its own during `talk`, `eat` and speech bubbles.

## 3. Actions
Put actions in an actor's `do` list: `{ "do": "clap", "at": "clap...", "dur": 0.6 }`. `at` is a time reference (see storyboard.md). `dur` is in seconds, or use `until`. Add `"hold": true` to freeze the final pose.

**Movement:** `walk` `run` `sneak` `slide` (each takes `"to": [x,y,z]` or a spot or another actor; duration comes from distance if omitted), `turn` (`"to": "front" | degrees | actor`). Actors face where they walk, then face the end direction (`"face"`).
**Base state:** `sit` `stand` `lie` `float`. Spots with seats/beds set these automatically.
**Visibility:** `appear` (pops in with a sound), `vanish` (pops out), `show`, `hide`.

| action | looks like | params |
|---|---|---|
| `clap` | hands meet repeatedly (sound on every clap) | `rate` (4.5), `high` (above head), `burst` (comic lines on the first claps; `"all"` for every clap) |
| `wave` | one arm waving | `arm`: `L`/`R` |
| `point` | arm points | `dir`: forward/up/left/right/side, `arm` |
| `cheer` | both arms up, bouncing | |
| `jump` | hop (boing sound) | |
| `dance` | arm pumps, hip sway | |
| `bow` | bends forward | |
| `slam` | raise + slam (gavel/fist, impact sound) | `times`, `arm` |
| `facepalm` `shrug` `think` `salute` `flex` `hug` `kneel` | as named | |
| `yawn` | arms up, yawn face | |
| `stretch` | arms up, rising | |
| `tremble` | holding it in, shaking with arms half up | |
| `shake` | small body shake | |
| `scared` | arms up shielding face, trembling | |
| `cry` | hands to face, sobbing | |
| `laugh` | leaning back, bouncing | |
| `nod` `headshake` | head only | |
| `look` | turns head | `yaw` (radians, + = actor's left), `down` |
| `talk` | gestures + mouth moves | |
| `hold` / `show` | arm(s) forward (combine with `"hold": "phone"` in the cast entry) | |
| `fall` / `faint` | topples over (thud), dead/dizzy face | `dir`: back/forward |
| `spin` | full spin | |
| `panic` | flailing, running in place | |
| `type` | typing on a keyboard | |
| `eat` | hand to mouth repeatedly | |
| `sleepstand` | asleep standing, head drooping | |
| `pose` | raw joint values (advanced) | `pose: { "aR": [-2.6, 0.5, 0], ... }` |

**Held items:** in a cast entry, `"hold": "phone"` or `{"type": "gavel", "arm": "R"}`.

## 4. Props and animals
Placed per shot: `"props": [{ "type": "chicken", "at": [4.5, 2.6, 2], "yaw": -30, "scale": 1, "color": "#8a3a1e" }]`
Movement: `"move": { "to": [x,y,z], "at": "line text", "dur": 1.5 }`.

- **Core:** `bulb` `phone` `book` `paper` (`text`) `cup` `coffee` `pizza` `trophy` `money` `gavel` `mic` `balloon` `cake` `alarm` `laptop` `sign` (`text`) `box` `ball` `tv` `table` `chair` `podium` `bed` `tree` `rock` `sword`
- **Vehicles *(v2 upgraded)*:** `car` `police_car` `ambulance` `bus` `bike` `skateboard` `rocket` (`faceAxis: 'x'` on wheeled vehicles; use `yaw` to steer)
- **Food & Drink *(v2)*:** `burger` `donut` `icecream` `fries` `soda` `apple`
- **Tech & Everyday *(v2)*:** `pc` `controller` `flashlight` `umbrella` `guitar` `trashcan` `clock`
- **Fantasy / Action / Sports *(v2)*:** `shield` `wand` `potion` `chest` `key` `crown` `bomb` `basketball` `soccer`
- **Animals:** `chicken` `rooster` `dog` `cat` + *(v2)* `cow` `sheep` `bunny` `bird`
- **Nature *(v2)*:** `bush` `cactus` `flower`

## 5. Camera
```json
"camera": { "on": "hero", "shot": "medium", "angle": "eye", "from": "front-right", "move": "push", "amount": 0.22 }
```
- **on**: actor name, list of actors (`["a","b"]`, framed together), `"crowd"`, a spot name, or a point `[x,y,z]`
- **shot**: `extreme` (face) · `close` (head + shoulders) · `medium` (waist up, the workhorse) · `cowboy` · `full` (whole body) · `wide` · `establishing`
- **angle**: `eye` · `low` (heroic/authority, looks up) · `high` · `top` (near overhead) · `worm`
- **from**: `front` `front-left` `front-right` `left` `right` `behind` `behind-left` `behind-right`, or degrees. `side` adds a small extra angle (default 10°).
- **move**: `push` (default) · `pull` · `static` · `zoom-in` · `zoom-out` · `crane-up` · `crane-down` · `track-left` · `track-right` · `orbit-left` · `orbit-right` · `handheld`.
- **whip** pan mid-shot with motion blur: `"whip": { "to": "b", "at": "contagious.", "dur": 0.26, "shot": "medium" }`
- **crash** zoom for endings: `"crash": { "at": "Oops.", "dur": 0.35, "shot": "close" }`
- **fine control**: `"look": [0, 0.5, 0]`, `"offset": [x,y,z]`, `"fov": 50`, `"roll": 5`, `"raw": { "from": {"pos":[],"look":[],"fov":50}, "to": {...} }`.

## 6. Moods, weather particles & transitions
- `"mood": "day" | "sunset" | "night"` per shot. Change instantly with `{"mood": "night", "at": "..."}`, or flicker with `{"flicker": ["day","night"], "at": 0, "every": 0.22, "until": "end"}`.
- **Weather particles *(v2)*:** set `"weather": "rain" | "snow" | "confetti" | "dust" | "embers"` on a shot, or trigger mid-shot via `fx: [{"weather": "confetti", "at": "...", "until": "end"}]`.
- Shot entry `"in"`: `cut` · `flash` · `fade` · `zoom` · `whip` · `glitch`. Exit: `"out": "fade"`.
- Explicit motion-blur window: `"blur": ["line text", "end"]`.

## 7. FX (overlays and graphics)
All FX live in the shot's `fx` list and take `at` (default: shot start).

| fx | what it does | sound |
|---|---|---|
| `{"punch": 0.2}` | fast zoom-in that holds (emphasis) | swish |
| `{"shake": 0.12, "dur": 0.28}` | camera shake (≥0.08 = impact) | impact |
| `{"mood": "night"}` / `{"flicker": [...]}` | lighting change | night_hit / day_chime |
| `{"weather": "rain"}` | 3D particle atmosphere (`rain`/`snow`/`confetti`/`dust`/`embers`) | — |
| `{"bulb": "hero"}` | 3D light bulb pops above the head | ding |
| `{"sparkle": "hero"}` | sparkles around the head (or bulb) | sparkle |
| `{"glint": "hero"}` | one star glint near the face (great final beat) | sparkle |
| `{"burst": "hero"}` | comic impact lines at the hands | — |
| `{"sign": {"text": "NO\nYAWNING", "icon": "yawn", "slash": true}, "until": "end"}` | pop-in warning card at the top. Add `"instant": true` to carry it into the next shot | pop |
| `{"stamp": "DENIED!"}` | rubber stamp slams in with screen shake | stamp |
| `{"icon": "zzz", "on": "hero", "dur": 1.2}` | floating icon above a head | depends on icon |
| `{"say": "Hello?", "on": "hero", "dur": 1.4}` | speech bubble; the actor's mouth moves | blip |
| `{"title": "3 YEARS LATER", "dur": 1.0, "style": "card" or "banner"}` | full-screen title card / top banner | whoosh / pop |
| `{"flash": true}` / `{"fade": "in"\|"out", "dur": 0.4}` | white flash / black fade | flash |
| `{"sfx": "boing", "gain": 0.8}` | just a sound at that moment | — |

**Icons:** `exclaim` `question` `interrobang` `zzz` `anger` `heart` `sweat` `dots` `note` `dollar` `star` `skull` `check` `cross` `stop` `fire` `bulb` `clap` `yawn` `sneeze` `laugh` `face` `sleep` `clock` `phone`.

## 8. Sound events
Lookup order: `<project>/sfx/<name>.(wav|mp3|…)` (yours win), then built-in pack in `assets/sfx/`.
Built-in names: `whoosh` `whoosh_long` `swish` `pop` `pop_small` `poof` `ding` `sparkle` `clap` (3 variants) `applause` `impact` `thud` `stamp` `night_hit` `day_chime` `flash` `boing` `blip` `alert` `boop` `snore` `grr` `tick` `glitch` `riser`.

## 9. v2 graphics options
In `story.json` -> `"style"`:
- `"toneMapping": "aces" | "neutral"` (default `"aces"` for richer highlights/contrast)
- `"exposure": 1.02` (override per-mood exposure)
- `"saturate": 1.15`, `"contrast": 1.07`, `"brightness": 1.01`, `"vignette": 0.38`
- `"grain": true | 0.035` (optional subtle film grain)

Engine v2 automatically enables:
- Procedural PBR `bumpMap` + `roughnessMap` textures (`asphalt`, `grass`, `dirt`, `concrete`, `carpet`, `stone`, `brick`, `wood`, `planks`, `tiles`, `checker`, `marble`, `sand`, `metal`, `fabric`, `roof`, `bark`)
- Procedural IBL environment maps (`PMREMGenerator`) cached per mood (`day`, `sunset`, `night`)
- Clearcoat `MeshPhysicalMaterial` for skin, vehicles, glass, water, helmets, and metals
- Rim/back directional light for crisp character separation
- Sun-disc + Mie atmospheric glow sky dome + moon halo
- Soft ground contact shadow decals beneath all actors and NPCs

## 10. v3 Cinematic Film Engine Additions
See also [looks.md](./looks.md) and [cinematic-workflow.md](./cinematic-workflow.md).

- **Aspect ratios:** `"aspect": "16:9" | "9:16" | "1:1"` (defaults: `1280×720`, `720×1280`, `1080×1080`)
- **3 New Action Sets (17 total):**
  - `ocean_wave` — giant curling turquoise wave barrel + foam spray (`board`, `barrel`, `shoulder`, `center`)
  - `cliff_road` — coastal cliffside highway above the sea with guardrail (`center`, `road_left`, `road_right`, `drums`, `edge`)
  - `cloud_deck` — high-altitude golden cloud sea for skydiving (`center`, `left`, `right`, `high`)
- **2 New Props (68 total):** `surfboard`, `drums` (stacked fuel drums)
- **3 New VFX:** `{"fireball": [x,y,z], "dur": 1.25, "scale": 1.8}`, `{"sparks": [x,y,z], "dur": 0.9, "count": 60}`, `{"sunbeams": true}`
- **12 One-Line Film Looks:** `"look": "pixar-day" | "golden-hour" | "tropical-wave" | "teal-orange" | "warm-interior" | "noir" | "neon-night" | "cyberpunk" | "horror" | "pastel" | "arctic" | "desert"`
- **Multi-Sample Accumulation:** `style.samples` / `camera.samples`, `shutter`, `aperture`, `focus`, `shadowSoftness` (plus CLI `--samples N` and `--mode basic`)
- **Rigged `.glb` Support:** drop models into `<project>/models/` and use `"model": "hero.glb"` in `cast` or `props`
- **Stage 8 Reel Presenter:** `python3 scripts/present.py <input.mp4> <reel.mp4>` (16:9 film inside a laptop frame on a 9:16 reel with handheld phone shake)

## 10b. v4.5 Cinematic Visual Engine Additions
See full technical guide in [visual-engine-v4.md](./visual-engine-v4.md).

- **8 New Reusable Environment Sets (25 total):** `mountain`, `forest`, `lake`, `river`, `village`, `snow`, `desert`, `city`
- **New Time-of-Day / Look Presets (13 looks + aliases):** `blue-hour` (`dusk`), `sunrise`, `morning`, `noon`, `golden-hour`, `sunset`, `night`
- **Quality Profiles:** `--quality preview | balanced | high | cinematic` (or `story.quality`)
- **Native Output Resolutions:** `--resolution 720p | 1080p | 1440p | 4k` (or `story.resolution`)
- **Cinematic Lens Presets:** `camera.lens`: `"18mm" | "24mm" | "35mm" | "50mm" | "85mm" | "100mm"`
- **Composition & Rack Focus:** `camera.ruleOfThirds`: `"left" | "right"`, `camera.focusTo`, `camera.focusAt`, `camera.focusDur`
- **Expanded Atmosphere/Weather:** `clear`, `cloudy`, `foggy`, `rain`, `storm`, `snow`, `windy`, `dust`, `pollen`, `fireflies`, `leaves`, `embers`, `confetti`
- **Scene-Specific Overrides:** `shot.mist`, `shot.wind`, `shot.wetness`, `shot.sunbeams`
- **Upgraded Internals:** Seamless 512×512 PBR normal/roughness/AO maps (`channel = 0`), world-space anti-tiling, wetness modulation, warm SSS wrap lighting, planar-reflective animated water, layered drifting FBM clouds, GPU-instanced alpha-cut vegetation with wind, FXAA + filmic color grading shader, articulated knee bending (`kneeL`/`kneeR`), and 1024×768 high-resolution face textures.

## 11. Extending the engine
The engine is plain JavaScript in `engine/js/`:
- new set → `sets.js` (return `group`, `spots`, `setMood`)
- new prop/animal → `props.js` · new action → `poses.js` (`ACTIONS`) · new expression → `faces.js` (`EXPRESSIONS`) · new hat/hair/shirt print → `characters.js` · new look → `looks.js` · new overlay → `overlays.js`, wired in `engine.js`.

After any engine change, run `render.mjs check` and a `preview` before rendering.

## 12. v6.0 Additions (Characters, Emotions, Interactions, Classroom)
- **New Character Style Presets (`style.characterStyle`):** `stylized-realistic`, `cinematic-youth`, `realistic-adult`. Per-character `iris`, `browColor`, `heightMeters` supported.
- **New Expressions (50 total):** `neutral`, `mysterious`, `whisper`, `curious`, `panicked`, `relieved`, `realizing`, `determined`, `sighs`, `breathless` (all 40 v5 expressions preserved).
- **Emotion Posture Tags (`emotions.js`):** `neutral`, `mysterious`, `whispers`, `curious`, `gasps`, `shocked`, `excited`, `nervously`, `panicked`, `shouting`, `breathless`, `scared`, `relieved`, `happy`, `angry`, `sad`, `crying`, `realizing`, `urgently`, `ominously`, `sighs`, `determined`, `confused`.
- **New Actions (54 total):** `gasp`, `whisper`, `realize`, `relieved`, `sigh`, `look_down`, `reach`, `reach_up`, `grab_clock`, `pull_door`, `inspect`, `shield_rain`, `splash_react`, `wade`, `urgent_run`, `sit_tense`, `stand_up` (all 37 v5 actions preserved).
- **Upgraded `classroom` spots:** `desk1`…`desk6`, `teacher`, `board`, `center`, `door_inside`, `escape`, `wall_clock`, `under_clock`, `window`. Exposes `doorHeight: 4.4`, `clockPos`, `doorPos`, `setWaterLevel()`, `setClockState()`, `setDoorState()`.
- **New / Upgraded Props:** `clock` (animated ticking/stopping wall clock with `wallMount`, `stopAt`, `tickSpeed`), `door` (hinged door with brass handle at `y=2.0`, `rattleAt`, `openAt`), `battery`, `school_bag`, `water_plane`.
- **Camera Target Aliases:** `"on": "clock"` and `"on": "door"` inside upgraded `classroom`.


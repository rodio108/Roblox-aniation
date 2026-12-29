# Cinematic 3D Film Workflow (8 Stages + GLB Support)

In addition to the voice-synced blocky Shorts workflow, the v3 engine supports **16:9 / 9:16 / 1:1 cinematic 3D films** with multi-sample accumulation, 12 one-line looks, dramatic action sets, VFX, and rigged `.glb` characters.

## The 8 Approval Stages
1. **Plan** — Ask up to 3 quick questions, then write `PLAN.md` (hook, shots, camera, look, words, sounds) for approval.
2. **Set** — Stage the environment and props (`ocean_wave`, `cliff_road`, `cloud_deck`, plus 14 PBR sets). Show stills.
3. **Camera** — Set lens, aspect (`"aspect": "16:9" | "9:16" | "1:1"`), framing, curves, and focus. Show stills.
4. **Light** — Choose one of the 12 looks (`references/looks.md`), optional `sunbeams`, and tune mood. Show before/after stills.
5. **Motion** — Animate characters/props (overshoot, recoil, camera shake, `fireball`, `sparks`, weather). Show fast preview.
6. **Sound** — Align VO (if used), add music & SFX, normalize to `-14 LUFS` (`bs.py mix`).
7. **Render** — Estimate render time first, run `render.mjs frames --samples N`, encode with `bs.py encode`, verify MP4.
8. **Present (optional)** — Wrap any 16:9 film inside a vertical 9:16 laptop reel with realistic handheld phone shake:
   ```bash
   python3 scripts/present.py <PROJECT>/out/final.mp4 <PROJECT>/out/reel.mp4
   ```

## Using Rigged `.glb` Characters & Props
Drop any CC0, Mixamo, Quaternius, Ready Player Me, or custom `.glb` file into `<PROJECT>/models/`:

```json
"cast": {
  "hero": { "model": "boy-glasses.glb", "height": 5.2, "clip": "Idle" },
  "dog":  { "model": "dog-ginger.glb", "height": 2.4, "clip": "Run" }
},
"shots": [{
  "set": "ocean_wave",
  "look": "tropical-wave",
  "cast": {
    "hero": { "spot": "board", "do": [{ "do": "Balance", "at": 0 }] }
  }
}]
```

Animation clips inside `.glb` files are matched case-insensitively and sampled deterministically per frame. If a `.glb` file is missing, the engine logs a warning and falls back gracefully.

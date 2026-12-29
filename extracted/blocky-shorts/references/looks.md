# Cinematic Looks & Multi-Sample Quality Guide (v3)

Switch the lighting, sky, fog, bloom, exposure, IBL environment reflections, and color grade for an entire film or any individual shot with one line:

```json
{ "look": "golden-hour" }
```

## The 12 Built-In Looks
| look | atmosphere |
|---|---|
| `pixar-day` | Crisp sunny sky, warm key light, cool sky bounce, vibrant balanced color |
| `golden-hour` | Low amber sun, indigo zenith, warm atmospheric haze, golden rim light |
| `tropical-wave` | Bright aqua horizon, turquoise bounce, crisp sunlit spray |
| `teal-orange` | Blockbuster teal shadows paired with warm orange key & rim |
| `warm-interior` | Cozy tungsten room light, soft amber haze, controlled highlights |
| `noir` | High-contrast monochrome silver look, strong rim separation, heavy vignette |
| `neon-night` | Deep midnight blue sky, cyan & magenta rim lights, selective bloom |
| `cyberpunk` | Dark violet fog, electric magenta key, neon cyan rim, punchy bloom |
| `horror` | Desaturated cold moonlight, thick fog, moody contrast, dark vignette |
| `pastel` | Dreamy soft pink/lavender sky, airy bright shadows, gentle contrast |
| `arctic` | Crisp icy cyan sky, cold snow bounce, bright sparkling rim |
| `desert` | Blazing sun, warm ochre haze, terracotta ground bounce |
| `blue-hour` | Deep indigo twilight, cool ambient shadows, warm amber rim & lanterns |

See also [visual-engine-v4.md](./visual-engine-v4.md) for `--quality preview|balanced|high|cinematic` and `--resolution 720p|1080p|1440p|4k`.

## Multi-Sample Accumulation (`motion blur` + `depth of field` + `soft shadows`)
Add to `story.style` or override per shot in `camera`:

```json
"style": {
  "samples": 8,
  "shutter": 0.9,
  "aperture": 0.14,
  "shadowSoftness": 1.8
}
```

Recommended tiers:
- **Preview:** `samples: 1` (instant stills & fast check)
- **Balanced (CPU / cloud):** `samples: 6–8` (smooth motion blur + gentle optical DoF)
- **Cinema (GPU / local Mac/PC):** `samples: 16–48` (creamy bokeh, silky shadows, filmic motion blur)

Compare basic vs. cinematic renders anytime:
```bash
node scripts/render.mjs preview <PROJECT> --mode basic --times 1.0 --out basic.jpg
node scripts/render.mjs preview <PROJECT> --samples 12 --times 1.0 --out cinema.jpg
```

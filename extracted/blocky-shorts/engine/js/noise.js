// Deterministic noise & procedural math helpers (zero Math.random(), repeatable by seed).
// Provides value/gradient 2D & 3D noise, multi-octave fBM, ridged multifractal, domain warp,
// and Worley/cellular distance for rock cracks, pebbles, moss patches, and caustics.

export function hash2(ix, iy, seed = 0) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function hash3(ix, iy, iz, seed = 0) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

// Smooth 2D gradient noise in roughly [-1, 1]
function grad2(ix, iy, x, y, seed) {
  const h = hash2(ix, iy, seed) * Math.PI * 2;
  return Math.cos(h) * (x - ix) + Math.sin(h) * (y - iy);
}

export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = fade(x - ix), fy = fade(y - iy);
  const n00 = grad2(ix, iy, x, y, seed);
  const n10 = grad2(ix + 1, iy, x, y, seed);
  const n01 = grad2(ix, iy + 1, x, y, seed);
  const n11 = grad2(ix + 1, iy + 1, x, y, seed);
  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fy) * 1.414;
}

// Tileable 2D value noise in [0, 1] with exact period px, py (seamless textures!)
export function tileNoise2(x, y, px, py, seed = 0) {
  const wrap = (v, p) => ((v % p) + p) % p;
  const fx0 = Math.floor(x), fy0 = Math.floor(y);
  const u = fade(x - fx0), v = fade(y - fy0);
  const x0 = wrap(fx0, px), x1 = wrap(fx0 + 1, px);
  const y0 = wrap(fy0, py), y1 = wrap(fy0 + 1, py);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function tileFbm2(u, v, baseFreq = 4, octaves = 5, seed = 0, gain = 0.5, lac = 2.0) {
  let sum = 0, amp = 0.5, norm = 0, freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    const p = Math.max(1, Math.round(freq));
    sum += tileNoise2(u * p, v * p, p, p, seed + i * 97) * amp;
    norm += amp;
    amp *= gain;
    freq *= lac;
  }
  return sum / Math.max(1e-6, norm);
}

// Tileable 2D Worley / cellular distance in [0, 1]
export function tileWorley2(u, v, cells = 6, seed = 0) {
  const wrap = (i) => ((i % cells) + cells) % cells;
  const gx = u * cells, gy = v * cells;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let d1 = 9, d2 = 9;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const cx = wrap(ix + ox), cy = wrap(iy + oy);
    const px = ix + ox + hash2(cx, cy, seed);
    const py = iy + oy + hash2(cx, cy, seed + 53);
    const d = Math.hypot(px - gx, py - gy);
    if (d < d1) { d2 = d1; d1 = d; }
    else if (d < d2) d2 = d;
  }
  return { f1: Math.min(1, d1), f2: Math.min(1, d2), edge: Math.min(1, d2 - d1) };
}

export function fbm2(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2.04) {
  let sum = 0, amp = 0.5, norm = 0, fx = x, fy = y;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(fx, fy, seed + i * 131) * amp;
    norm += amp;
    // Slight rotation between octaves kills axis-aligned artifacts
    const nx = fx * 0.866 - fy * 0.5;
    const ny = fx * 0.5 + fy * 0.866;
    fx = nx * lac + 13.7;
    fy = ny * lac - 7.3;
    amp *= gain;
  }
  return sum / Math.max(1e-6, norm);
}

// Ridged multifractal noise in [0, 1] — sharp believable alpine mountain ridges!
export function ridged2(x, y, octaves = 6, seed = 0, gain = 0.52, lac = 2.12) {
  let sum = 0, amp = 0.5, weight = 1.0, norm = 0;
  let fx = x, fy = y;
  for (let i = 0; i < octaves; i++) {
    let n = 1.0 - Math.abs(noise2(fx, fy, seed + i * 197));
    n = n * n * weight;
    weight = Math.min(1.0, Math.max(0.15, n * 1.8));
    sum += n * amp;
    norm += amp;
    const nx = fx * 0.8 - fy * 0.6;
    const ny = fx * 0.6 + fy * 0.8;
    fx = nx * lac + 11.3;
    fy = ny * lac + 5.7;
    amp *= gain;
  }
  return Math.min(1, Math.max(0, sum / Math.max(1e-6, norm)));
}

// Domain-warped fBM for organic valleys, erosion channels, cliffs, and dunes
export function warpFbm2(x, y, warpAmt = 0.65, octaves = 5, seed = 0) {
  const qx = fbm2(x, y, 3, seed + 17);
  const qy = fbm2(x + 5.2, y + 1.3, 3, seed + 43);
  return fbm2(x + qx * warpAmt, y + qy * warpAmt, octaves, seed);
}

// Soft erosion-like gully modulation (carves subtle runoff channels into slopes)
export function gully2(x, y, seed = 0) {
  const w = ridged2(x * 1.6, y * 1.6, 3, seed + 301);
  return Math.pow(1.0 - w, 2.2);
}

// Smoothstep helper
export function sstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-6)));
  return t * t * (3 - 2 * t);
}

// Convert a 2D height grid [w*h] in [0,1] into a tangent-space normal map RGBA Uint8ClampedArray
export function heightToNormalRGBA(heights, w, h, strength = 2.6, tile = true) {
  const out = new Uint8ClampedArray(w * h * 4);
  const at = (x, y) => {
    const xx = tile ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const yy = tile ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
    return heights[yy * w + xx];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel 3x3 gradient filter for clean low-noise tangent normals
      const tl = at(x - 1, y - 1), t = at(x, y - 1), tr = at(x + 1, y - 1);
      const l = at(x - 1, y), r = at(x + 1, y);
      const bl = at(x - 1, y + 1), b = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br - tl - 2 * l - bl) * strength * 0.25;
      const dy = (bl + 2 * b + br - tl - 2 * t - tr) * strength * 0.25;
      let nx = -dx, ny = -dy, nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const i = (y * w + x) * 4;
      out[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

// Compute approximate crevice Ambient Occlusion map from height grid
export function heightToAORGBA(heights, w, h, radius = 3, strength = 1.5, tile = true) {
  const out = new Uint8ClampedArray(w * h * 4);
  const at = (x, y) => {
    const xx = tile ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const yy = tile ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
    return heights[yy * w + xx];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = at(x, y);
      let acc = 0, cnt = 0;
      for (const [ox, oy] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius], [radius, radius], [-radius, -radius], [radius, -radius], [-radius, radius]]) {
        acc += Math.max(0, at(x + ox, y + oy) - c);
        cnt++;
      }
      const ao = Math.max(0.32, Math.min(1.0, 1.0 - (acc / cnt) * strength * 3.2));
      const v = Math.round(ao * 255);
      const i = (y * w + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = v;
      out[i + 3] = 255;
    }
  }
  return out;
}

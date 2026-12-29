// Face system v6.0 (Cinematic Stylized-Realistic):
// Anatomically balanced eye placement, deep orbital shading, detailed radial iris fibers,
// per-character iris & brow colors, dynamic gaze shift (look-at sync), tapered multi-stroke
// eyebrows, layered lash lines, Cupid's bow sculpted lips, philtrum/chin shading, and 50 expressive states.
import * as THREE from 'three';
import { canvasTex } from './util.js';

export const FW = 512, FH = 384;

export const EXPRESSIONS = {
  // Core v5 expressions (preserved + refined)
  smile:      { eyes: 'open',    brows: 'soft',       mouth: 'smile' },
  grin:       { eyes: 'open',    brows: 'up',         mouth: 'grin' },
  happy:      { eyes: 'closed',  brows: 'up',         mouth: 'grin' },
  laugh:      { eyes: 'closed',  brows: 'up',         mouth: 'laugh' },
  smirk:      { eyes: 'half',    brows: 'one',        mouth: 'smirk' },
  surprised:  { eyes: 'wide',    brows: 'up',         mouth: 'o' },
  shock:      { eyes: 'shock',   brows: 'scaredHigh', mouth: 'bigO', extras: ['sweat'] },
  scared:     { eyes: 'scared',  brows: 'scared',     mouth: 'scaredOpen', extras: ['sweat'] },
  sad:        { eyes: 'sad',     brows: 'sad',        mouth: 'frown' },
  cry:        { eyes: 'cry',     brows: 'sad',        mouth: 'sadOpen', extras: ['tears'] },
  angry:      { eyes: 'narrow',  brows: 'angry',      mouth: 'frown' },
  furious:    { eyes: 'narrow',  brows: 'furious',    mouth: 'teeth', extras: ['vein'], tint: '#d94d38' },
  sleepy:     { eyes: 'half',    brows: 'soft',       mouth: 'flat' },
  asleep:     { eyes: 'shut',    brows: 'soft',       mouth: 'o' },
  yawn:       { eyes: 'shut',    brows: 'up',         mouth: 'yawn' },
  strain:     { eyes: 'squeeze', brows: 'angry',      mouth: 'teeth', extras: ['sweat'], tint: '#d94d38' },
  sus:        { eyes: 'side',    brows: 'sus',        mouth: 'flat' },
  love:       { eyes: 'heart',   brows: 'up',         mouth: 'smile', extras: ['blush'] },
  dead:       { eyes: 'x',       brows: 'none',       mouth: 'wavy' },
  wink:       { eyes: 'wink',    brows: 'one',        mouth: 'grin' },
  nervous:    { eyes: 'nervous', brows: 'worried',    mouth: 'wavy', extras: ['sweat'] },
  blank:      { eyes: 'tiny',    brows: 'soft',       mouth: 'flat' },
  evil:       { eyes: 'half',    brows: 'angry',      mouth: 'smirk' },
  cool:       { eyes: 'open',    brows: 'soft',       mouth: 'smirk', extras: ['shades'] },
  disgust:    { eyes: 'half',    brows: 'angry',      mouth: 'tongue' },
  proud:      { eyes: 'closed',  brows: 'up',         mouth: 'smile', extras: ['blush'] },
  dizzy:      { eyes: 'spiral',  brows: 'sad',        mouth: 'wavy' },
  cringe:     { eyes: 'squeeze', brows: 'sad',        mouth: 'teeth' },
  talk:       { eyes: 'open',    brows: 'soft',       mouth: 'open' },
  excited:    { eyes: 'excited', brows: 'up',         mouth: 'laugh', extras: ['blush'] },
  money:      { eyes: 'dollar',  brows: 'up',         mouth: 'grin' },
  confused:   { eyes: 'open',    brows: 'one',        mouth: 'confused' },
  bored:      { eyes: 'half',    brows: 'flat',       mouth: 'flat' },
  sly:        { eyes: 'side',    brows: 'one',        mouth: 'smirk' },
  robot:      { eyes: 'led',     brows: 'none',       mouth: 'ledBar' },
  starstruck: { eyes: 'star',    brows: 'up',         mouth: 'bigO', extras: ['blush'] },
  hypno:      { eyes: 'spiral',  brows: 'up',         mouth: 'o' },
  heroic:     { eyes: 'narrow',  brows: 'determined', mouth: 'determined' },
  shy:        { eyes: 'side',    brows: 'sad',        mouth: 'smile', extras: ['blush', 'sweat'] },
  ko:         { eyes: 'x',       brows: 'sad',        mouth: 'tongue' },

  // v6.0 Emotion-driven storytelling expressions
  neutral:    { eyes: 'open',    brows: 'soft',       mouth: 'neutral' },
  mysterious: { eyes: 'narrow',  brows: 'sus',        mouth: 'neutral' },
  whisper:    { eyes: 'side',    brows: 'worried',    mouth: 'whisper' },
  curious:    { eyes: 'wide',    brows: 'one',        mouth: 'curious' },
  panicked:   { eyes: 'shock',   brows: 'scaredHigh', mouth: 'panic', extras: ['sweat'] },
  relieved:   { eyes: 'closed',  brows: 'relieved',   mouth: 'relieved' },
  realizing:  { eyes: 'wide',    brows: 'up',         mouth: 'o' },
  determined: { eyes: 'narrow',  brows: 'determined', mouth: 'determined' },
  sighs:      { eyes: 'half',    brows: 'relieved',   mouth: 'o' },
  breathless: { eyes: 'wide',    brows: 'worried',    mouth: 'breathless', extras: ['sweat'] },
};
export const EXPRESSION_NAMES = Object.keys(EXPRESSIONS);

const DARK = '#1c1512';
const DEFAULT_BROW = '#281d15';
const DEFAULT_IRIS = '#4a3222'; // warm realistic brown default (overridable per character)
const LIP_COL = '#b8625c';

function shadeColor(hex, amt) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, Math.max(0, hsl.s)), Math.min(1, Math.max(0, hsl.l + amt)));
  return '#' + c.getHexString();
}

function drawRealisticEye(g, x, y, opts = {}) {
  const {
    rx = 42, ry = 27, pupilShiftX = 0, pupilShiftY = 0,
    lidClose = 0, lowerLid = 0, pupilScale = 0.44, irisColor = DEFAULT_IRIS,
    sideDir = -1, wetHighlight = true, stress = 0,
  } = opts;
  g.save();

  // 1. Deep orbital socket ambient occlusion & brow-under shadow
  const sock = g.createRadialGradient(x, y - 3, rx * 0.25, x, y + 2, rx * 1.55);
  sock.addColorStop(0, `rgba(60,30,18,${0.32 + stress * 0.14})`);
  sock.addColorStop(0.65, 'rgba(68,36,24,0.12)');
  sock.addColorStop(1, 'rgba(68,36,24,0)');
  g.fillStyle = sock;
  g.beginPath(); g.ellipse(x, y + 2, rx * 1.55, ry * 1.62, 0, 0, 7); g.fill();

  // Subtle upper eyelid crease fold
  const creaseY = y - ry * (1.52 - lidClose * 0.72);
  g.strokeStyle = 'rgba(54,28,18,0.44)';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - rx * 0.86, creaseY + 8);
  g.quadraticCurveTo(x, creaseY - 5, x + rx * 0.88, creaseY + 9);
  g.stroke();

  // 2. Almond sclera clip with inner tear duct curve
  const topY = y - ry * (1.28 - lidClose * 0.88);
  const botY = y + ry * (1.06 - lowerLid * 0.45);
  const innerX = x - sideDir * rx;
  const outerX = x + sideDir * rx;

  g.beginPath();
  g.moveTo(innerX, y + 3);
  g.bezierCurveTo(innerX + sideDir * rx * 0.4, topY, outerX - sideDir * rx * 0.35, topY - 1, outerX, y + 1);
  g.bezierCurveTo(outerX - sideDir * rx * 0.35, botY + 2, innerX + sideDir * rx * 0.4, botY + 3, innerX, y + 3);
  g.closePath();

  // Naturally shaded wet sclera (off-white top shadow + warm inner corners)
  const sg = g.createLinearGradient(x, topY, x, botY);
  sg.addColorStop(0, '#b8bec7');
  sg.addColorStop(0.24, '#eef0f3');
  sg.addColorStop(0.75, '#f4f2ef');
  sg.addColorStop(1, '#d7d3d0');
  g.fillStyle = sg; g.fill();
  g.save(); g.clip();

  // Pink caruncle hint at inner corner
  const carG = g.createRadialGradient(innerX + sideDir * 3, y + 2, 1, innerX + sideDir * 3, y + 2, 11);
  carG.addColorStop(0, 'rgba(205,112,108,0.68)');
  carG.addColorStop(1, 'rgba(205,112,108,0)');
  g.fillStyle = carG;
  g.beginPath(); g.arc(innerX + sideDir * 3, y + 2, 11, 0, 7); g.fill();

  // 3. Detailed Iris with limbal ring, depth gradient, radial stroma fibers & pupil
  const ix = x + pupilShiftX, iy = y + 1 + pupilShiftY;
  const ir = ry * (0.94 - stress * 0.14);
  const irisDark = shadeColor(irisColor, -0.22);
  const irisLight = shadeColor(irisColor, 0.16);

  const ig = g.createRadialGradient(ix, iy - ir * 0.12, ir * 0.18, ix, iy, ir);
  ig.addColorStop(0, '#0a0b0f');
  ig.addColorStop(Math.max(0.25, pupilScale - 0.04), '#111014');
  ig.addColorStop(Math.max(0.32, pupilScale + 0.04), irisDark);
  ig.addColorStop(0.68, irisColor);
  ig.addColorStop(0.86, irisLight);
  ig.addColorStop(1, '#0e1014');
  g.fillStyle = ig; g.beginPath(); g.arc(ix, iy, ir, 0, 7); g.fill();

  // Radial iris stroma fibers
  g.lineWidth = 1.4;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.strokeStyle = i % 2 === 0 ? 'rgba(255,244,224,0.22)' : 'rgba(18,12,8,0.22)';
    g.beginPath();
    g.moveTo(ix + Math.cos(a) * ir * (pupilScale + 0.05), iy + Math.sin(a) * ir * (pupilScale + 0.05));
    g.lineTo(ix + Math.cos(a) * ir * 0.9, iy + Math.sin(a) * ir * 0.9);
    g.stroke();
  }

  // Dark crisp limbal ring
  g.strokeStyle = 'rgba(10,12,18,0.88)';
  g.lineWidth = 3.0;
  g.beginPath(); g.arc(ix, iy, ir * 0.96, 0, 7); g.stroke();

  // Deep pupil
  g.fillStyle = '#070709';
  g.beginPath(); g.arc(ix, iy, ir * pupilScale, 0, 7); g.fill();

  // Upper eyelid soft cast shadow across sclera & iris
  const lidShadow = g.createLinearGradient(x, topY, x, topY + ry * 0.72);
  lidShadow.addColorStop(0, 'rgba(16,10,12,0.52)');
  lidShadow.addColorStop(1, 'rgba(16,10,12,0)');
  g.fillStyle = lidShadow;
  g.fillRect(x - rx - 6, topY - 4, rx * 2 + 12, ry * 0.78);

  // Layered glossy cornea catchlights (gives eyes instant life!)
  if (wetHighlight) {
    g.fillStyle = 'rgba(255,255,255,0.96)';
    g.beginPath(); g.ellipse(ix - ir * 0.34, iy - ir * 0.34, ir * 0.25, ir * 0.19, -0.45, 0, 7); g.fill();
    g.fillStyle = 'rgba(220,238,255,0.72)';
    g.beginPath(); g.arc(ix + ir * 0.34, iy + ir * 0.28, ir * 0.11, 0, 7); g.fill();
  }
  g.restore();

  // 4. Crisp upper lashline + tapered outer corner lashes
  g.strokeStyle = '#140f0e'; g.lineWidth = 7.8; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(innerX, y + 3);
  g.bezierCurveTo(innerX + sideDir * rx * 0.4, topY - 0.5, outerX - sideDir * rx * 0.35, topY - 1.5, outerX + sideDir * 3, y + 1);
  g.stroke();

  g.lineWidth = 2.8;
  for (const [dx, dy, ox, oy] of [[0, -1, 10, -8], [-8, -10, 4, -18], [-18, -18, -8, -25]]) {
    g.beginPath();
    g.moveTo(outerX + sideDir * dx, y + dy);
    g.lineTo(outerX + sideDir * ox, y + oy);
    g.stroke();
  }

  // Lower lid contour + subtle under-eye tear-line highlight
  g.strokeStyle = 'rgba(62,36,26,0.46)'; g.lineWidth = 2.8;
  g.beginPath();
  g.moveTo(innerX + sideDir * 6, y + 5);
  g.bezierCurveTo(innerX + sideDir * rx * 0.42, botY + 2, outerX - sideDir * rx * 0.36, botY + 2, outerX - sideDir * 4, y + 4);
  g.stroke();
  if (stress > 0.2) {
    // Under-eye tension crease when scared/panicked
    g.strokeStyle = `rgba(60,32,24,${0.25 + stress * 0.2})`;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x - rx * 0.58, botY + 11);
    g.quadraticCurveTo(x, botY + 17, x + rx * 0.58, botY + 11);
    g.stroke();
  }
  g.restore();
}

function drawEyes(g, type, side, irisColor, gazeX = 0, gazeY = 0) {
  // Anatomically improved eye spacing (±70) & height (y = 152) aligned to 3D nose bridge
  const x = FW / 2 + side * 70, y = 152;
  const gx = gazeX * 12, gy = gazeY * 7;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = DARK; g.fillStyle = DARK;
  switch (type) {
    case 'open': case 'dot':
      drawRealisticEye(g, x, y, { rx: 41, ry: 27, pupilShiftX: gx, pupilShiftY: gy, irisColor, sideDir: side }); break;
    case 'narrow':
      drawRealisticEye(g, x, y, { rx: 41, ry: 22, lidClose: 0.32, lowerLid: 0.28, pupilShiftX: gx, pupilShiftY: gy, irisColor, sideDir: side }); break;
    case 'tiny':
      drawRealisticEye(g, x, y, { rx: 35, ry: 22, lidClose: 0.2, pupilScale: 0.32, pupilShiftX: gx, pupilShiftY: gy, irisColor, sideDir: side }); break;
    case 'sad':
      drawRealisticEye(g, x, y, { rx: 40, ry: 25, lidClose: 0.22, pupilShiftX: gx, pupilShiftY: gy + 2, irisColor, sideDir: side }); break;
    case 'closed':
      g.strokeStyle = '#18110e'; g.lineWidth = 8.5;
      g.beginPath(); g.arc(x, y + 10, 31, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); break;
    case 'shut':
      g.strokeStyle = '#18110e'; g.lineWidth = 8.0;
      g.beginPath(); g.moveTo(x - 36, y + 2); g.quadraticCurveTo(x, y + 15, x + 36, y + 2); g.stroke(); break;
    case 'half':
      drawRealisticEye(g, x, y, { rx: 41, ry: 25, lidClose: 0.52, pupilShiftX: gx, pupilShiftY: gy, irisColor, sideDir: side }); break;
    case 'wide':
      drawRealisticEye(g, x, y, { rx: 43, ry: 33, lidClose: -0.14, pupilScale: 0.40, pupilShiftX: gx, pupilShiftY: gy, irisColor, sideDir: side }); break;
    case 'shock':
      drawRealisticEye(g, x, y, { rx: 44, ry: 36, lidClose: -0.22, pupilScale: 0.28, pupilShiftX: gx, pupilShiftY: gy, irisColor, sideDir: side, stress: 0.65 }); break;
    case 'scared':
      drawRealisticEye(g, x, y, { rx: 43, ry: 34, lidClose: -0.16, pupilScale: 0.26, pupilShiftX: gx + side * -2, pupilShiftY: gy + 1, irisColor, sideDir: side, stress: 0.9 }); break;
    case 'nervous':
      drawRealisticEye(g, x, y, { rx: 40, ry: 28, lidClose: 0.08, pupilScale: 0.34, pupilShiftX: gx + 9, pupilShiftY: gy - 1, irisColor, sideDir: side, stress: 0.55 }); break;
    case 'side':
      drawRealisticEye(g, x, y, { rx: 40, ry: 25, lidClose: 0.16, pupilShiftX: gx + 12, pupilShiftY: gy, irisColor, sideDir: side }); break;
    case 'squeeze':
      g.strokeStyle = '#18110e'; g.lineWidth = 9.0;
      g.beginPath(); g.moveTo(x - side * 30, y - 14); g.lineTo(x + side * 24, y); g.lineTo(x - side * 30, y + 14); g.stroke(); break;
    case 'x':
      g.strokeStyle = '#18110e'; g.lineWidth = 9.0;
      g.beginPath(); g.moveTo(x - 22, y - 18); g.lineTo(x + 22, y + 18); g.moveTo(x + 22, y - 18); g.lineTo(x - 22, y + 18); g.stroke(); break;
    case 'heart':
      g.fillStyle = '#e8355c';
      g.beginPath(); g.moveTo(x, y + 24); g.bezierCurveTo(x - 40, y - 4, x - 20, y - 36, x, y - 12); g.bezierCurveTo(x + 20, y - 36, x + 40, y - 4, x, y + 24); g.fill(); break;
    case 'star': case 'excited':
      drawRealisticEye(g, x, y, { rx: 43, ry: 31, lidClose: -0.08, pupilScale: 0.48, irisColor: type === 'star' ? '#d49a16' : irisColor, sideDir: side, pupilShiftX: gx, pupilShiftY: gy }); break;
    case 'dollar':
      g.fillStyle = '#18a84a'; g.font = "900 58px 'BS Black', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + 2); break;
    case 'led':
      g.fillStyle = '#111922'; g.beginPath(); g.roundRect(x - 34, y - 18, 68, 36, 12); g.fill();
      g.fillStyle = '#38e8ff'; g.beginPath(); g.roundRect(x - 24, y - 9, 48, 18, 7); g.fill(); break;
    case 'cry':
      drawRealisticEye(g, x, y, { rx: 41, ry: 28, lidClose: 0.14, pupilShiftX: gx, pupilShiftY: gy + 2, irisColor, sideDir: side, stress: 0.7 });
      g.fillStyle = 'rgba(130,205,255,0.88)';
      g.beginPath(); g.ellipse(x, y + 20, 25, 8, 0, 0, Math.PI); g.fill(); break;
    case 'wink':
      if (side < 0) drawRealisticEye(g, x, y, { rx: 41, ry: 27, irisColor, sideDir: side });
      else { g.strokeStyle = '#18110e'; g.lineWidth = 8.5; g.beginPath(); g.arc(x, y + 10, 31, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); } break;
    case 'spiral':
      g.strokeStyle = '#18110e'; g.lineWidth = 5.5;
      g.beginPath(); for (let a = 0; a < Math.PI * 6; a += 0.2) { const r = 2 + a * 2.2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); break;
    default:
      drawRealisticEye(g, x, y, { rx: 41, ry: 27, pupilShiftX: gx, pupilShiftY: gy, irisColor, sideDir: side });
  }
}

function drawTaperedBrow(g, x0, y0, cx, cy, x1, y1, browColor, thick = 13) {
  g.save();
  // Soft brow fill silhouette tapering from inner head to outer tail
  g.fillStyle = browColor;
  g.beginPath();
  g.moveTo(x0, y0 - thick * 0.55);
  g.quadraticCurveTo(cx, cy - thick * 0.62, x1, y1 - thick * 0.18);
  g.quadraticCurveTo(x1 + (x1 > x0 ? 3 : -3), y1 + thick * 0.16, x1, y1 + thick * 0.2);
  g.quadraticCurveTo(cx, cy + thick * 0.34, x0, y0 + thick * 0.52);
  g.closePath();
  g.fill();
  // Fine individual eyebrow hair strokes for realism
  g.strokeStyle = shadeColor(browColor, 0.14);
  g.lineWidth = 1.6;
  const dir = x1 > x0 ? 1 : -1;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const bx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const by = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    g.beginPath();
    g.moveTo(bx, by + thick * 0.24 * (1 - t * 0.5));
    g.lineTo(bx + dir * 5, by - thick * 0.34 * (1 - t * 0.5));
    g.stroke();
  }
  g.restore();
}

function drawBrows(g, type, browColor = DEFAULT_BROW) {
  if (type === 'none') return;
  for (const s of [-1, 1]) {
    const ix = FW / 2 + s * 36;
    const mx = FW / 2 + s * 74;
    const ox = FW / 2 + s * 112;
    const y = 98;
    if (type === 'soft')            drawTaperedBrow(g, ix, y + 3,  mx, y - 9,  ox, y + 4,  browColor, 13);
    else if (type === 'up')         drawTaperedBrow(g, ix, y - 14, mx, y - 28, ox, y - 8,  browColor, 13);
    else if (type === 'scaredHigh') drawTaperedBrow(g, ix, y - 26, mx, y - 22, ox, y - 6,  browColor, 13);
    else if (type === 'scared')     drawTaperedBrow(g, ix, y - 22, mx, y - 14, ox, y + 8,  browColor, 13);
    else if (type === 'worried')    drawTaperedBrow(g, ix, y - 14, mx, y - 6,  ox, y + 8,  browColor, 13);
    else if (type === 'relieved')   drawTaperedBrow(g, ix, y - 4,  mx, y - 14, ox, y + 2,  browColor, 12);
    else if (type === 'angry')      drawTaperedBrow(g, ix, y + 16, mx, y + 2,  ox, y - 10, browColor, 15);
    else if (type === 'furious')    drawTaperedBrow(g, ix, y + 22, mx, y + 4,  ox, y - 14, browColor, 16);
    else if (type === 'determined') drawTaperedBrow(g, ix, y + 10, mx, y - 1,  ox, y - 4,  browColor, 14);
    else if (type === 'sad')        drawTaperedBrow(g, ix, y - 14, mx, y - 4,  ox, y + 12, browColor, 12);
    else if (type === 'flat')       drawTaperedBrow(g, ix, y + 4,  mx, y + 2,  ox, y + 4,  browColor, 13);
    else if (type === 'sus')        drawTaperedBrow(g, ix, s < 0 ? y + 10 : y - 6, mx, s < 0 ? y + 6 : y - 16, ox, s < 0 ? y + 4 : y - 2, browColor, 13);
    else if (type === 'one') {
      if (s < 0) drawTaperedBrow(g, ix, y + 6, mx, y + 4, ox, y + 6, browColor, 13);
      else       drawTaperedBrow(g, ix, y - 10, mx, y - 24, ox, y - 4, browColor, 13);
    }
  }
}

function drawFacialShading(g) {
  // Subtle natural philtrum groove + soft nostril under-shadow + chin crease AO
  const cx = FW / 2;
  // Soft cheek contour warmth
  for (const s of [-1, 1]) {
    const cg = g.createRadialGradient(cx + s * 108, 224, 10, cx + s * 108, 224, 58);
    cg.addColorStop(0, 'rgba(182,88,78,0.14)');
    cg.addColorStop(1, 'rgba(182,88,78,0)');
    g.fillStyle = cg; g.beginPath(); g.ellipse(cx + s * 108, 224, 58, 34, 0, 0, 7); g.fill();
  }
  // Nostril shadows under the 3D sculpted nose tip
  g.fillStyle = 'rgba(56,28,18,0.34)';
  g.beginPath();
  g.ellipse(cx - 15, 222, 10, 5.5, 0.28, 0, 7);
  g.ellipse(cx + 15, 222, 10, 5.5, -0.28, 0, 7);
  g.fill();
  // Soft nasal tip underside AO
  const ng = g.createRadialGradient(cx, 226, 4, cx, 226, 30);
  ng.addColorStop(0, 'rgba(54,28,18,0.22)');
  ng.addColorStop(1, 'rgba(54,28,18,0)');
  g.fillStyle = ng; g.beginPath(); g.ellipse(cx, 226, 30, 14, 0, 0, 7); g.fill();
  // Subtle philtrum dimple
  g.fillStyle = 'rgba(68,36,24,0.11)';
  g.beginPath(); g.ellipse(cx, 248, 8, 16, 0, 0, 7); g.fill();
  // Soft chin shadow beneath lower lip
  const chg = g.createRadialGradient(cx, 304, 6, cx, 304, 38);
  chg.addColorStop(0, 'rgba(62,32,22,0.20)');
  chg.addColorStop(1, 'rgba(62,32,22,0)');
  g.fillStyle = chg; g.beginPath(); g.ellipse(cx, 304, 38, 16, 0, 0, 7); g.fill();
}

function drawSculptedClosedLips(g, x, y, w, curveY, asym = 0) {
  // Upper lip with subtle Cupid's bow
  g.fillStyle = 'rgba(155,78,74,0.68)';
  g.beginPath();
  g.moveTo(x - w, y);
  g.quadraticCurveTo(x - w * 0.42, y - 10 + curveY * 0.25, x - 9, y - 8 + curveY * 0.15);
  g.quadraticCurveTo(x, y - 4 + curveY * 0.15, x + 9, y - 8 + asym * 0.5 + curveY * 0.15);
  g.quadraticCurveTo(x + w * 0.42, y - 10 + asym + curveY * 0.25, x + w, y + asym);
  g.quadraticCurveTo(x, y + curveY * 0.8 + 4, x - w, y);
  g.closePath();
  g.fill();
  // Lower fuller lip with subtle sheen
  const lg = g.createLinearGradient(x, y, x, y + 20);
  lg.addColorStop(0, 'rgba(176,94,90,0.62)');
  lg.addColorStop(0.55, 'rgba(218,136,128,0.48)');
  lg.addColorStop(1, 'rgba(165,86,82,0.0)');
  g.fillStyle = lg;
  g.beginPath();
  g.moveTo(x - w * 0.86, y + 2);
  g.quadraticCurveTo(x, y + curveY + 22, x + w * 0.86, y + asym + 2);
  g.quadraticCurveTo(x, y + curveY * 0.8 + 2, x - w * 0.86, y + 2);
  g.fill();
  // Lip parting crease line
  g.strokeStyle = '#6c312e'; g.lineWidth = 5.5; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - w, y);
  g.quadraticCurveTo(x, y + curveY, x + w, y + asym);
  g.stroke();
  // Subtle lower-lip catchlight
  g.strokeStyle = 'rgba(255,228,220,0.42)'; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(x - w * 0.28, y + curveY * 0.55 + 10); g.lineTo(x + w * 0.28, y + asym * 0.4 + curveY * 0.55 + 10); g.stroke();
}

function drawMouth(g, type) {
  const x = FW / 2, y = 278; g.strokeStyle = '#6c312e'; g.fillStyle = DARK; g.lineCap = 'round'; g.lineJoin = 'round';
  const openShape = (w, top, bot, tongue = true, teeth = true, lowerTeeth = false) => {
    const lipH = (bot - top) * 0.5;
    const outer = g.createRadialGradient(x, y + (top + bot) * 0.5, 4, x, y + (top + bot) * 0.5, w * 1.35);
    outer.addColorStop(0, 'rgba(182,86,80,0.34)');
    outer.addColorStop(1, 'rgba(182,86,80,0)');
    g.fillStyle = outer; g.beginPath(); g.ellipse(x, y + (top + bot) * 0.5, w * 1.35, Math.max(18, Math.abs(lipH) * 1.9), 0, 0, 7); g.fill();
    g.fillStyle = '#331115';
    g.beginPath();
    g.moveTo(x - w, y + top);
    g.quadraticCurveTo(x, y + top + 2, x + w, y + top);
    g.quadraticCurveTo(x + w * 0.92, y + bot, x, y + bot);
    g.quadraticCurveTo(x - w * 0.92, y + bot, x - w, y + top);
    g.closePath();
    g.fill();
    g.save(); g.clip();
    if (teeth) {
      g.fillStyle = '#f5f4ee';
      g.fillRect(x - w, y + Math.min(top, bot) - 2, w * 2, 16);
      g.strokeStyle = 'rgba(160,152,142,0.35)'; g.lineWidth = 1.6;
      for (let tx = x - w + 14; tx < x + w; tx += 14) { g.beginPath(); g.moveTo(tx, y + Math.min(top, bot)); g.lineTo(tx, y + Math.min(top, bot) + 14); g.stroke(); }
    }
    if (lowerTeeth) {
      g.fillStyle = '#eceae2';
      g.fillRect(x - w * 0.82, y + Math.max(top, bot) - 11, w * 1.64, 12);
    }
    if (tongue) {
      g.fillStyle = '#c85a68';
      g.beginPath(); g.ellipse(x, y + Math.max(top, bot) - 5, w * 0.54, 15, 0, 0, 7); g.fill();
    }
    g.restore();
    g.strokeStyle = LIP_COL; g.lineWidth = 6.2; g.stroke();
  };
  switch (type) {
    case 'smile':       drawSculptedClosedLips(g, x, y - 2, 48, 22); break;
    case 'neutral':     drawSculptedClosedLips(g, x, y, 36, 4); break;
    case 'whisper':     openShape(17, -9, 10, false, false); break;
    case 'curious':     drawSculptedClosedLips(g, x + 2, y, 28, 7, -5); break;
    case 'relieved':    drawSculptedClosedLips(g, x, y - 1, 44, 14); break;
    case 'determined':  drawSculptedClosedLips(g, x, y + 2, 42, -5); break;
    case 'grin':        openShape(52, -16, 28, true, true); break;
    case 'laugh':       openShape(58, -20, 42, true, true); break;
    case 'open':        openShape(28, -14, 19, true, true); break;
    case 'breathless':  openShape(32, -16, 26, true, true, true); break;
    case 'scaredOpen':  openShape(44, -22, 26, true, true, true); break;
    case 'panic':       openShape(50, -24, 34, true, true, true); break;
    case 'o':           openShape(19, -18, 20, false, false); break;
    case 'bigO':        openShape(29, -28, 36, true, true); break;
    case 'yawn':        openShape(32, -24, 38, true, false); break;
    case 'flat':        drawSculptedClosedLips(g, x, y, 36, 0); break;
    case 'frown':       drawSculptedClosedLips(g, x, y + 8, 44, -18); break;
    case 'sadOpen':     openShape(36, -6, 20, true, false); break;
    case 'confused':    drawSculptedClosedLips(g, x, y + 2, 34, -4, -10); break;
    case 'wavy':
      g.strokeStyle = '#6c312e'; g.lineWidth = 6.5;
      g.beginPath(); g.moveTo(x - 40, y + 4);
      for (let i = 1; i <= 8; i++) g.lineTo(x - 40 + i * 10, y + (i % 2 ? -5 : 5));
      g.stroke(); break;
    case 'teeth':
      openShape(48, -15, 16, false, true, true); break;
    case 'smirk':       drawSculptedClosedLips(g, x + 4, y + 2, 42, 6, -18); break;
    case 'tongue':
      drawSculptedClosedLips(g, x, y, 36, 2);
      g.fillStyle = '#d4606e'; g.beginPath(); g.ellipse(x + 8, y + 12, 16, 17, 0, 0, Math.PI); g.fill(); break;
    case 'ledBar':
      g.fillStyle = '#111922'; g.beginPath(); g.roundRect(x - 48, y - 16, 96, 32, 8); g.fill();
      g.fillStyle = '#38e8ff'; for (let i = -2; i <= 2; i++) g.fillRect(x + i * 16 - 5, y - 6, 10, 12); break;
    default:            drawSculptedClosedLips(g, x, y - 2, 44, 18);
  }
}

function drawExtras(g, list) {
  for (const e of list) {
    if (e === 'blush') {
      for (const s of [-1, 1]) {
        const bg = g.createRadialGradient(FW / 2 + s * 112, 214, 6, FW / 2 + s * 112, 214, 48);
        bg.addColorStop(0, 'rgba(232,102,108,0.34)');
        bg.addColorStop(1, 'rgba(232,102,108,0)');
        g.fillStyle = bg; g.beginPath(); g.ellipse(FW / 2 + s * 112, 214, 48, 28, 0, 0, 7); g.fill();
      }
    }
    if (e === 'freckles') {
      g.fillStyle = 'rgba(116,62,28,.45)';
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
        g.beginPath(); g.arc(FW / 2 + s * (90 + (i % 3) * 16), 208 + (i >> 1) * 12, 3.0, 0, 7); g.fill();
      }
    }
    if (e === 'sweat') {
      g.fillStyle = 'rgba(128,212,255,.9)';
      const sx = FW / 2 + 148, sy = 76;
      g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + 18, sy + 32, sx, sy + 40); g.quadraticCurveTo(sx - 18, sy + 32, sx, sy); g.fill();
    }
    if (e === 'tears') {
      g.fillStyle = 'rgba(130,208,255,.78)';
      for (const s of [-1, 1]) g.fillRect(FW / 2 + s * 70 - 6, 174, 12, 118);
    }
    if (e === 'vein') {
      g.strokeStyle = '#c0182a'; g.lineWidth = 6.5; const vx = FW / 2 + 142, vy = 64;
      g.beginPath();
      for (const [a, b, c, d] of [[-12, -4, -4, -4], [-4, -12, -4, -4], [12, 4, 4, 4], [4, 12, 4, 4]]) {
        g.moveTo(vx + a, vy + b); g.quadraticCurveTo(vx + c * 2, vy + d * 2, vx + a / 3 + c, vy + b / 3 + d);
      }
      g.stroke();
    }
    if (e === 'glasses') {
      g.strokeStyle = '#1d1d22'; g.lineWidth = 7.5;
      g.beginPath();
      for (const s of [-1, 1]) g.roundRect(FW / 2 + s * 70 - 48, 120, 96, 66, 18);
      g.moveTo(FW / 2 - 22, 150); g.lineTo(FW / 2 + 22, 150);
      g.stroke();
    }
    if (e === 'shades') {
      g.fillStyle = '#0e0f14';
      g.beginPath();
      for (const s of [-1, 1]) g.roundRect(FW / 2 + s * 70 - 52, 122, 104, 58, [8, 8, 28, 28]);
      g.fill(); g.fillRect(FW / 2 - 26, 130, 52, 10);
      g.fillStyle = 'rgba(255,255,255,.32)';
      g.fillRect(FW / 2 - 108, 132, 34, 7); g.fillRect(FW / 2 + 40, 132, 34, 7);
    }
    if (e === 'stache') {
      g.fillStyle = '#2d1d12'; const mx = FW / 2, my = 242;
      g.beginPath(); g.moveTo(mx, my);
      g.bezierCurveTo(mx - 32, my - 12, mx - 68, my - 4, mx - 78, my + 20);
      g.bezierCurveTo(mx - 50, my + 6, mx - 24, my + 16, mx, my + 9);
      g.bezierCurveTo(mx + 24, my + 16, mx + 50, my + 6, mx + 78, my + 20);
      g.bezierCurveTo(mx + 68, my - 4, mx + 32, my - 12, mx, my); g.fill();
    }
    if (e === 'scar') {
      g.strokeStyle = '#9c3a44'; g.lineWidth = 5.5;
      g.beginPath(); g.moveTo(FW / 2 - 100, 112); g.lineTo(FW / 2 - 64, 198); g.stroke();
    }
    if (e === 'eyepatch') {
      g.strokeStyle = '#111'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(FW / 2 - 180, 112); g.lineTo(FW / 2 + 180, 166); g.stroke();
      g.fillStyle = '#111'; g.beginPath(); g.ellipse(FW / 2 + 70, 152, 42, 34, 0, 0, 7); g.fill();
    }
    if (e === 'bandage') {
      g.fillStyle = '#f2e0c4'; g.beginPath(); g.roundRect(FW / 2 - 134, 196, 52, 22, 6); g.fill();
      g.strokeStyle = '#c4a882'; g.lineWidth = 3; g.stroke();
    }
  }
}

const cache = {};
export function faceMaterial(parts) {
  const iris = parts.irisColor || DEFAULT_IRIS;
  const brow = parts.browColor || DEFAULT_BROW;
  const gx = Math.round((parts.gazeX || 0) * 4) / 4;
  const gy = Math.round((parts.gazeY || 0) * 4) / 4;
  const key = [parts.eyes, parts.brows, parts.mouth, iris, brow, gx, gy, (parts.extras || []).join('+')].join('|');
  if (cache[key]) return cache[key];
  const t = canvasTex(FW * 2, FH * 2, (g) => {
    g.scale(2, 2);
    drawFacialShading(g);
    drawBrows(g, parts.brows || 'soft', brow);
    drawEyes(g, parts.eyes || 'open', -1, iris, gx, gy);
    drawEyes(g, parts.eyes || 'open', 1, iris, gx, gy);
    drawMouth(g, parts.mouth || 'smile');
    drawExtras(g, parts.extras || []);
  });
  cache[key] = new THREE.MeshStandardMaterial({
    map: t,
    transparent: true,
    alphaTest: 0.008,
    roughness: 0.68,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    depthWrite: false,
  });
  return cache[key];
}

export function faceParts(expr, actorExtras = [], opts = {}) {
  const { blink = false, mouthOpen = false, irisColor, browColor, gazeX = 0, gazeY = 0 } = opts;
  const base = EXPRESSIONS[expr] || EXPRESSIONS.smile;
  const p = {
    ...base,
    extras: [...(base.extras || []), ...actorExtras],
    irisColor: irisColor || DEFAULT_IRIS,
    browColor: browColor || DEFAULT_BROW,
    gazeX,
    gazeY,
  };
  if (p.extras.includes('shades') && blink) {
    // sunglasses hide blink
  } else if (blink && !['closed', 'shut', 'x', 'heart', 'squeeze', 'spiral', 'led'].includes(p.eyes)) {
    p.eyes = 'shut';
  }
  if (mouthOpen) {
    p.mouth = ({
      smile: 'open', neutral: 'open', whisper: 'open', curious: 'open', relieved: 'open',
      determined: 'open', grin: 'laugh', smirk: 'open', flat: 'o', frown: 'sadOpen',
      wavy: 'open', confused: 'open', teeth: 'grin', o: 'bigO', open: 'o', bigO: 'o',
      laugh: 'grin', sadOpen: 'frown', tongue: 'open', yawn: 'bigO', ledBar: 'ledBar',
      scaredOpen: 'panic', panic: 'scaredOpen', breathless: 'open',
    })[p.mouth] || 'open';
  }
  return p;
}

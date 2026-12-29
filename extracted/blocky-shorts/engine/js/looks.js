// 12 classic cinematic film looks + blue-hour/sunrise/morning presets (v4 calibrated lighting).
// Calibrated exposure, bloom threshold (>= 0.96 for crisp clean highlights), hemi bounce, key sun, rim & IBL env.
export const LOOKS = {
  'pixar-day': {
    top: '#1e5fd4', hor: '#b2d8ff', bot: '#7ab0e8', fog: ['#b8d8f8', 0.0024],
    hemi: ['#dceeff', '#6f6b56', 0.95], sun: ['#fff3d8', 2.45, [16, 26, 16]], rim: ['#a8d2ff', 0.85],
    sunAmt: 1.0, stars: 0, clouds: 1, cloudAmt: 0.72, bloom: [0.12, 1.18], exp: 0.96, envI: 0.56,
    tint: 'rgba(255,248,232,0.015)', sat: 1.1, con: 1.05, bri: 1.0, vig: 0.24,
    env: { top: '#2b6fd8', mid: '#a8d4ff', bot: '#726c58', key: '#fff4da', keyI: 2.5, keyP: [6, 8, 5], rim: '#9fc8ff', rimI: 1.1 },
  },
  'golden-hour': {
    top: '#2d3272', hor: '#ff9d5c', bot: '#a85e3c', fog: ['#e89e6e', 0.0038],
    hemi: ['#ffd4ad', '#4c3846', 0.88], sun: ['#ffb062', 2.85, [-26, 7.5, 14]], rim: ['#ffbc78', 1.25],
    sunAmt: 1.4, stars: 0, clouds: 1, cloudAmt: 0.82, bloom: [0.22, 1.02], exp: 0.98, envI: 0.54,
    tint: 'rgba(255,155,75,0.035)', sat: 1.14, con: 1.08, bri: 1.0, vig: 0.32,
    env: { top: '#3c2e78', mid: '#ff9a5c', bot: '#5c4138', key: '#ffbe82', keyI: 2.8, keyP: [-7, 3, 4], rim: '#8ea8ff', rimI: 1.0 },
  },
  'blue-hour': {
    top: '#0c1b4a', hor: '#4868a8', bot: '#1a2748', fog: ['#2d4575', 0.0046],
    hemi: ['#6a8fd6', '#24293d', 0.78], sun: ['#9db8f2', 1.05, [-18, 10, 12]], rim: ['#ffb478', 1.05],
    sunAmt: 0.15, stars: 1, clouds: 1, cloudAmt: 0.52, bloom: [0.3, 0.9], exp: 1.02, envI: 0.48,
    tint: 'rgba(40,68,140,0.04)', sat: 1.12, con: 1.08, bri: 1.0, vig: 0.36,
    env: { top: '#112255', mid: '#4868a8', bot: '#1e2438', key: '#9db8f2', keyI: 2.0, keyP: [-6, 5, 4], rim: '#ffb478', rimI: 1.1 },
  },
  'tropical-wave': {
    top: '#0f7ac4', hor: '#76dde6', bot: '#0c7c92', fog: ['#68d2d9', 0.0036],
    hemi: ['#baf4fc', '#0d6870', 1.02], sun: ['#fff4d8', 2.65, [20, 18, 14]], rim: ['#6eece4', 1.1],
    sunAmt: 1.15, stars: 0, clouds: 1, cloudAmt: 0.68, bloom: [0.16, 1.08], exp: 0.97, envI: 0.66,
    tint: 'rgba(20,210,200,0.025)', sat: 1.16, con: 1.06, bri: 1.0, vig: 0.24,
    env: { top: '#0e78c4', mid: '#6ee0e8', bot: '#08606d', key: '#fff4d4', keyI: 2.7, keyP: [6, 7, 5], rim: '#5ef2e8', rimI: 1.3 },
  },
  'teal-orange': {
    top: '#0f3654', hor: '#f59858', bot: '#123e54', fog: ['#295f75', 0.0035],
    hemi: ['#5cb4c8', '#523426', 0.88], sun: ['#ff9d52', 2.8, [18, 14, 14]], rim: ['#46c6dc', 1.25],
    sunAmt: 1.1, stars: 0, clouds: 1, cloudAmt: 0.72, bloom: [0.2, 1.02], exp: 0.97, envI: 0.56,
    tint: 'rgba(18,120,140,0.02)', sat: 1.14, con: 1.1, bri: 0.99, vig: 0.36,
    env: { top: '#0f3654', mid: '#4aa4b8', bot: '#4a3123', key: '#ff9e52', keyI: 2.8, keyP: [7, 5, 4], rim: '#3cc8e0', rimI: 1.4 },
  },
  'warm-interior': {
    top: '#382a20', hor: '#b88c66', bot: '#2e2218', fog: ['#5e4532', 0.0008],
    hemi: ['#ffe2bd', '#4a3628', 0.62], sun: ['#ffcf96', 1.55, [12, 16, 14]], rim: ['#ffd9a8', 0.75],
    sunAmt: 0.4, stars: 0, clouds: 0, cloudAmt: 0, bloom: [0.16, 1.1], exp: 0.94, envI: 0.36,
    tint: 'rgba(255,190,120,0.03)', sat: 1.08, con: 1.06, bri: 0.99, vig: 0.34,
    env: { top: '#4d3a2c', mid: '#c49870', bot: '#30241c', key: '#ffd29a', keyI: 2.0, keyP: [4, 7, 5], rim: '#ffca88', rimI: 0.8 },
  },
  'noir': {
    top: '#0c0d10', hor: '#424752', bot: '#090a0d', fog: ['#1b1e24', 0.0052],
    hemi: ['#8c95a6', '#1a1c22', 0.56], sun: ['#eef2f7', 2.6, [-16, 22, 10]], rim: ['#ffffff', 1.35],
    sunAmt: 0.35, stars: 1, clouds: 0, cloudAmt: 0, bloom: [0.16, 1.1], exp: 0.98, envI: 0.42,
    tint: 'rgba(0,0,0,0.03)', sat: 0.08, con: 1.24, bri: 0.96, vig: 0.5,
    env: { top: '#111318', mid: '#565d6a', bot: '#121318', key: '#ffffff', keyI: 2.6, keyP: [-6, 8, 4], rim: '#d8dee6', rimI: 1.3 },
  },
  'neon-night': {
    top: '#020412', hor: '#131d4f', bot: '#05081a', fog: ['#0b1030', 0.0058],
    hemi: ['#3852b0', '#160c28', 0.68], sun: ['#68a8ff', 1.0, [-12, 22, 12]], rim: ['#ff5cd6', 1.35],
    sunAmt: 0.0, stars: 1, clouds: 0, cloudAmt: 0, bloom: [0.38, 0.82], exp: 1.05, envI: 0.46,
    tint: 'rgba(55,40,140,0.04)', sat: 1.22, con: 1.1, bri: 1.0, vig: 0.4,
    env: { top: '#04091e', mid: '#203680', bot: '#1a0f33', key: '#38e8ff', keyI: 2.2, keyP: [6, 5, 4], rim: '#ff5cd6', rimI: 1.9 },
  },
  'cyberpunk': {
    top: '#120324', hor: '#4e1268', bot: '#090318', fog: ['#2a0b44', 0.0062],
    hemi: ['#6633cc', '#183854', 0.72], sun: ['#ff47b2', 1.55, [-18, 16, 12]], rim: ['#00f5ff', 1.5],
    sunAmt: 0.0, stars: 1, clouds: 0, cloudAmt: 0, bloom: [0.42, 0.8], exp: 1.06, envI: 0.52,
    tint: 'rgba(180,30,190,0.04)', sat: 1.26, con: 1.12, bri: 1.02, vig: 0.44,
    env: { top: '#18052e', mid: '#5a1a80', bot: '#0c2840', key: '#ff47b2', keyI: 2.4, keyP: [-6, 6, 4], rim: '#00f5ff', rimI: 2.2 },
  },
  'horror': {
    top: '#03080a', hor: '#182c2c', bot: '#040708', fog: ['#0f1c1c', 0.0095],
    hemi: ['#3e6664', '#090e0d', 0.52], sun: ['#9ed6cc', 1.2, [-10, 26, 8]], rim: ['#78b8a8', 1.0],
    sunAmt: 0.0, stars: 1, clouds: 0, cloudAmt: 0, bloom: [0.2, 0.96], exp: 0.95, envI: 0.3,
    tint: 'rgba(20,60,55,0.06)', sat: 0.65, con: 1.18, bri: 0.94, vig: 0.54,
    env: { top: '#061214', mid: '#203c3a', bot: '#090d0c', key: '#9ed6cc', keyI: 1.5, keyP: [-5, 7, 4], rim: '#609890', rimI: 0.9 },
  },
  'pastel': {
    top: '#8bb8f8', hor: '#ffd2e4', bot: '#ffe8d8', fog: ['#f2d6e4', 0.0024],
    hemi: ['#fff0f6', '#c4a8b8', 1.08], sun: ['#fff5e8', 1.95, [16, 22, 16]], rim: ['#c4e0ff', 0.8],
    sunAmt: 0.85, stars: 0, clouds: 1, cloudAmt: 0.78, bloom: [0.14, 1.14], exp: 0.99, envI: 0.52,
    tint: 'rgba(255,205,225,0.03)', sat: 0.96, con: 0.98, bri: 1.02, vig: 0.2,
    env: { top: '#a8c8f8', mid: '#ffd8ea', bot: '#e8d0d0', key: '#fff4ec', keyI: 2.1, keyP: [6, 8, 5], rim: '#c4e0ff', rimI: 0.95 },
  },
  'arctic': {
    top: '#2e6ec8', hor: '#d8f0ff', bot: '#9cd2f0', fog: ['#d2ebff', 0.004],
    hemi: ['#eef8ff', '#7fa8c4', 1.05], sun: ['#eef6ff', 2.3, [16, 20, 14]], rim: ['#9be4ff', 1.05],
    sunAmt: 1.0, stars: 0, clouds: 1, cloudAmt: 0.7, bloom: [0.15, 1.16], exp: 0.94, envI: 0.62,
    tint: 'rgba(130,205,255,0.03)', sat: 1.04, con: 1.06, bri: 1.0, vig: 0.26,
    env: { top: '#4a88dc', mid: '#dff4ff', bot: '#90b8d4', key: '#f0f8ff', keyI: 2.4, keyP: [6, 8, 5], rim: '#9be4ff', rimI: 1.2 },
  },
  'desert': {
    top: '#1f60be', hor: '#f5c682', bot: '#d49452', fog: ['#e4b276', 0.0045],
    hemi: ['#ffe2b8', '#a06a3c', 0.98], sun: ['#ffe2a4', 2.9, [14, 24, 12]], rim: ['#ffd28c', 0.95],
    sunAmt: 1.25, stars: 0, clouds: 1, cloudAmt: 0.45, bloom: [0.16, 1.12], exp: 0.96, envI: 0.56,
    tint: 'rgba(240,175,90,0.035)', sat: 1.12, con: 1.07, bri: 1.0, vig: 0.28,
    env: { top: '#2b6fd8', mid: '#f7cb88', bot: '#9e6a3c', key: '#ffe8b4', keyI: 2.8, keyP: [5, 9, 4], rim: '#ffbe70', rimI: 1.0 },
  },
};

export const LOOK_NAMES = Object.keys(LOOKS);

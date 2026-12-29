// Advanced Cinematic Post-Processing Pipeline (v5 Permanent Upgrade).
// Built on EffectComposer + Three.js 0.170 addons (zero external dependencies):
//   1. RenderPass (linear HDR HalfFloat buffer)
//   2. Real Depth-Based Screen-Space Ambient Occlusion (SSAO with Vogel-disk kernel & halo rangeCheck)
//   3. UnrealBloomPass (strict HDR threshold so skin/ceilings never wash out)
//   4. OutputPass (physically accurate ACES Filmic / Neutral tone mapping + linear->sRGB)
//   5. CinematicColorGradePass (highlight roll-off, shadow lift, split-tone, white balance,
//      saturation, contrast, clarity sharpening, subtle vignette, edge CA, deterministic film grain)
//   6. FXAAPass (crisp edge anti-aliasing even at samples=1)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { getQuality } from './quality.js';

const SSAOShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uNear: { value: 0.1 },
    uFar: { value: 2000.0 },
    uStrength: { value: 0.38 },
    uRadius: { value: 0.65 },
    uEnabled: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uNear, uFar, uStrength, uRadius, uEnabled;
    varying vec2 vUv;

    float linearizeDepth(float d) {
      float z = d * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      if (uEnabled < 0.5 || uStrength < 0.001) {
        gl_FragColor = base;
        return;
      }
      float rawD = texture2D(tDepth, vUv).r;
      if (rawD >= 0.9999) {
        gl_FragColor = base; // sky untouched
        return;
      }
      float centerZ = linearizeDepth(rawD);
      if (centerZ > 110.0) {
        gl_FragColor = base; // keep distant fog/mountains clean
        return;
      }
      float distFade = 1.0 - smoothstep(32.0, 96.0, centerZ);
      vec2 px = (uRadius * 16.0 / max(2.0, centerZ)) / uResolution;
      px = clamp(px, 1.5 / uResolution, 24.0 / uResolution);
      float rot = fract(sin(dot(vUv * uResolution, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
      float cr = cos(rot), sr = sin(rot);
      mat2 rotM = mat2(cr, -sr, sr, cr);

      float occ = 0.0;
      float total = 0.0;
      // Deterministic 12-tap pixel-rotated Vogel disk eliminates horizontal banding acne!
      for (int i = 0; i < 12; i++) {
        float fi = float(i) + 0.5;
        float r = sqrt(fi / 12.0);
        float a = fi * 2.3999632;
        vec2 off = (rotM * vec2(cos(a), sin(a))) * px * r;
        float sRaw = texture2D(tDepth, clamp(vUv + off, vec2(0.001), vec2(0.999))).r;
        float sZ = linearizeDepth(sRaw);
        float diff = centerZ - sZ;
        // Slope-aware bias prevents grazing flat planes from self-occluding!
        float bias = 0.16 + centerZ * 0.016;
        float rangeCheck = smoothstep(0.0, 1.0, uRadius * 1.8 / max(0.001, abs(diff)));
        float hit = smoothstep(bias, bias + 0.25, diff) * (1.0 - smoothstep(uRadius * 1.6, uRadius * 2.8, diff));
        occ += hit * rangeCheck;
        total += 1.0;
      }
      float ao = 1.0 - clamp((occ / max(1.0, total)) * uStrength * distFade * 1.25, 0.0, 0.48);
      gl_FragColor = vec4(base.rgb * ao, base.a);
    }
  `,
};

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSat: { value: 1.08 },
    uCon: { value: 1.05 },
    uBri: { value: 1.0 },
    uVig: { value: 0.28 },
    uSharpen: { value: 0.14 },
    uGrain: { value: 0.016 },
    uGrainSeed: { value: 0.0 },
    uCA: { value: 0.0 },
    uWarmShadow: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uWarmHigh: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uHeatHaze: { value: 0.0 },
    uTime: { value: 0.0 },
    uEnableGrade: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSat, uCon, uBri, uVig, uSharpen, uGrain, uGrainSeed, uCA, uHeatHaze, uTime, uEnableGrade;
    uniform vec3 uWarmShadow, uWarmHigh;
    varying vec2 vUv;

    float gHash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 sampleScene(vec2 uv) {
      if (uCA > 0.00001) {
        vec2 off = (uv - 0.5) * uCA;
        return vec3(
          texture2D(tDiffuse, uv + off).r,
          texture2D(tDiffuse, uv).g,
          texture2D(tDiffuse, uv - off).b
        );
      }
      return texture2D(tDiffuse, uv).rgb;
    }

    void main() {
      vec2 uv = vUv;
      if (uHeatHaze > 0.01) {
        float hm = smoothstep(0.28, 0.62, 1.0 - uv.y) * smoothstep(0.0, 0.25, uv.y);
        uv.x += sin(uv.y * 85.0 + uTime * 3.8) * 0.0014 * uHeatHaze * hm;
      }

      vec3 col = sampleScene(uv);
      if (uEnableGrade < 0.5) {
        gl_FragColor = vec4(col, 1.0);
        return;
      }

      vec2 px = 1.0 / uResolution;
      vec3 blur = (
        texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb +
        texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb +
        texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb +
        texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb
      ) * 0.25;
      if (uSharpen > 0.001) {
        vec3 detail = col - blur;
        col = clamp(col + detail * uSharpen, 0.0, 1.0);
      }

      col *= uBri;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shMask = 1.0 - smoothstep(0.0, 0.42, lum);
      float hiMask = smoothstep(0.55, 1.0, lum);

      col += uWarmShadow * shMask * 0.08 + uWarmHigh * hiMask * 0.07;
      col = mix(col, smoothstep(-0.04, 1.04, col), clamp((uCon - 1.0) * 1.45, 0.0, 0.55));
      col = (col - 0.5) * mix(1.0, uCon, 0.65) + 0.5;
      // Soft shoulder roll-off above 0.85 keeps highlights/clouds/faces silky
      col = mix(col, col / (1.0 + max(vec3(0.0), col - 0.85) * 0.45), 0.75);

      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, uSat);

      vec2 vc = uv - 0.5;
      float dist = length(vc * vec2(1.0, 0.92));
      float vig = 1.0 - smoothstep(0.42, 0.94, dist) * uVig;
      col *= vig;

      if (uGrain > 0.001) {
        float gn = (gHash(uv * uResolution + vec2(uGrainSeed * 17.3, uGrainSeed * 31.7)) - 0.5) * uGrain;
        col += gn;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

const FXAAShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    varying vec2 vUv;
    void main() {
      vec2 px = 1.0 / uResolution;
      vec3 cM = texture2D(tDiffuse, vUv).rgb;
      vec3 cNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * px).rgb;
      vec3 cNE = texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * px).rgb;
      vec3 cSW = texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * px).rgb;
      vec3 cSE = texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * px).rgb;

      vec3 luma = vec3(0.299, 0.587, 0.114);
      float lM  = dot(cM, luma);
      float lNW = dot(cNW, luma);
      float lNE = dot(cNE, luma);
      float lSW = dot(cSW, luma);
      float lSE = dot(cSE, luma);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));

      vec2 dir = vec2(
        -((lNW + lNE) - (lSW + lSE)),
         ((lNW + lSW) - (lNE + lSE))
      );
      float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
      dir = clamp(dir * rcpDirMin, vec2(-6.0), vec2(6.0)) * px;

      vec3 rgbA = 0.5 * (
        texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
        texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
      );
      vec3 rgbB = rgbA * 0.5 + 0.25 * (
        texture2D(tDiffuse, vUv + dir * -0.5).rgb +
        texture2D(tDiffuse, vUv + dir *  0.5).rgb
      );
      float lB = dot(rgbB, luma);
      gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
    }
  `,
};

export function createPostPipeline(renderer, scene, camera, width, height, { samples = 0 } = {}) {
  const q = getQuality();
  const msaa = samples ?? q.msaa ?? 0;

  // Lightweight non-MSAA half-res depth buffer for stable zero-dependency SSAO
  const dW = Math.max(1, width >> 1);
  const dH = Math.max(1, height >> 1);
  const depthTex = new THREE.DepthTexture(dW, dH);
  depthTex.type = THREE.UnsignedIntType;
  const depthRT = new THREE.WebGLRenderTarget(dW, dH, {
    depthTexture: depthTex,
    depthBuffer: true,
    stencilBuffer: false,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  });
  const depthOverrideMat = new THREE.MeshBasicMaterial({ colorWrite: false });

  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: msaa,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const ssaoPass = new ShaderPass(SSAOShader);
  ssaoPass.uniforms.tDepth.value = depthTex;
  ssaoPass.uniforms.uResolution.value.set(width, height);
  ssaoPass.uniforms.uNear.value = camera.near;
  ssaoPass.uniforms.uFar.value = camera.far;
  composer.addPass(ssaoPass);

  // Calibrated bloom (strict threshold >= 1.02 keeps skin/ceilings silky clean!)
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.17, 0.36, 1.04);
  composer.addPass(bloom);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const gradePass = new ShaderPass(ColorGradeShader);
  gradePass.uniforms.uResolution.value.set(width, height);
  composer.addPass(gradePass);

  const fxaaPass = new ShaderPass(FXAAShader);
  fxaaPass.uniforms.uResolution.value.set(width, height);
  fxaaPass.enabled = q.fxaa !== false;
  composer.addPass(fxaaPass);

  function renderDepthPrepass() {
    const qNow = getQuality();
    if (!qNow.ssao || (qNow.ssaoStrength ?? 0) <= 0.001) {
      ssaoPass.uniforms.uEnabled.value = 0.0;
      return;
    }
    const hidden = [];
    scene.traverse((obj) => {
      if (!obj.visible) return;
      if (obj.isSprite || obj.isPoints || obj.isLine || (obj.isMesh && obj.material?.transparent && !obj.material?.alphaTest)) {
        obj.visible = false;
        hidden.push(obj);
      }
    });
    const prevTarget = renderer.getRenderTarget();
    const prevOverride = scene.overrideMaterial;
    const prevShadow = renderer.shadowMap.autoUpdate;
    scene.overrideMaterial = depthOverrideMat;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(depthRT);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(prevTarget);
    scene.overrideMaterial = prevOverride;
    renderer.shadowMap.autoUpdate = prevShadow;
    for (const obj of hidden) obj.visible = true;

    ssaoPass.uniforms.uNear.value = camera.near;
    ssaoPass.uniforms.uFar.value = camera.far;
    ssaoPass.uniforms.uStrength.value = qNow.ssaoStrength ?? 0.38;
    ssaoPass.uniforms.uEnabled.value = 1.0;
  }

  function configureGrade({ look, style = {}, basicMode = false, t = 0, frameIndex = 0, heatHaze = false, moodName = 'day' }) {
    const qNow = getQuality();
    if (basicMode) {
      ssaoPass.uniforms.uEnabled.value = 0.0;
      bloom.enabled = false;
      gradePass.uniforms.uEnableGrade.value = 0.0;
      fxaaPass.enabled = false;
      return;
    }
    bloom.enabled = qNow.bloom !== false;
    gradePass.uniforms.uEnableGrade.value = 1.0;
    fxaaPass.enabled = qNow.fxaa !== false && msaa === 0;
    gradePass.uniforms.uSat.value = style.saturate ?? look.sat ?? 1.08;
    gradePass.uniforms.uCon.value = style.contrast ?? look.con ?? 1.06;
    gradePass.uniforms.uBri.value = style.brightness ?? look.bri ?? 1.0;
    gradePass.uniforms.uVig.value = style.vignette ?? look.vig ?? 0.28;
    gradePass.uniforms.uSharpen.value = style.sharpen ?? qNow.sharpen ?? 0.16;
    gradePass.uniforms.uGrain.value = style.grain === true ? 0.026 : (typeof style.grain === 'number' ? style.grain : (qNow.grainDefault ?? 0.0));
    gradePass.uniforms.uGrainSeed.value = (frameIndex % 256) * 1.17;
    gradePass.uniforms.uCA.value = style.chromaticAberration ?? qNow.caDefault ?? 0.0;
    gradePass.uniforms.uHeatHaze.value = heatHaze ? 1.0 : 0.0;
    gradePass.uniforms.uTime.value = t;

    const warmSh = gradePass.uniforms.uWarmShadow.value;
    const warmHi = gradePass.uniforms.uWarmHigh.value;
    if (moodName === 'teal-orange') { warmSh.set(-0.22, 0.06, 0.22); warmHi.set(0.24, 0.08, -0.14); }
    else if (moodName === 'golden-hour' || moodName === 'sunset') { warmSh.set(0.06, -0.02, 0.12); warmHi.set(0.22, 0.08, -0.12); }
    else if (moodName === 'blue-hour' || moodName === 'night') { warmSh.set(-0.1, -0.02, 0.22); warmHi.set(0.06, 0.08, 0.14); }
    else if (moodName === 'arctic' || moodName === 'snow') { warmSh.set(-0.1, 0.0, 0.16); warmHi.set(0.04, 0.06, 0.08); }
    else { warmSh.set(-0.04, 0.0, 0.06); warmHi.set(0.06, 0.03, -0.02); }
  }

  function render() {
    renderDepthPrepass();
    composer.render();
  }

  function dispose() {
    depthRT.dispose();
    depthTex.dispose();
    depthOverrideMat.dispose();
    rt.dispose();
  }

  return { composer, bloom, ssaoPass, gradePass, fxaaPass, configureGrade, render, dispose };
}

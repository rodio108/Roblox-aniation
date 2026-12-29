// Dedicated Cinematic Water & Caustics Rendering System (v5 Permanent Upgrade).
// Supports:
//   - True planar reflections with world-space clipping plane & mirrored camera RenderTarget
//   - Dual scrolling seamless animated normal maps (no repeating pattern)
//   - Multi-frequency directional wave displacement (Gerstner-inspired, deterministic in t)
//   - Strong view-dependent Schlick Fresnel reflections + crisp GGX sun sparkle
//   - Shallow-water transparency revealing real submerged rocks/beds + animated water caustics
//   - Reusable `applyWaterCaustics()` shader injector for underwater rocks, terrain, and pool floors
//   - Rain ripple rings injected automatically when weather is rain/storm
//   - Modes: 'lake' | 'river' | 'pond' | 'ocean' | 'fountain' | 'ice'
import * as THREE from 'three';
import { getWaterNormalTex } from './materials.js';
import { getQuality } from './quality.js';

const waterRegistry = new Set();
const causticUniforms = new Set();

export function setGlobalCausticsTime(t) {
  for (const u of causticUniforms) u.value = t;
}

// Reusable animated water-caustics shader injection for underwater terrain, rocks, and pool floors.
export function applyWaterCaustics(mat, {
  waterY = 0.0,
  intensity = 0.85,
  scale = 0.65,
  maxDepth = 4.2,
  color = '#a8f0ff',
} = {}) {
  const timeU = { value: 0.0 };
  const yU = { value: waterY };
  causticUniforms.add(timeU);
  mat.userData.causticsTimeU = timeU;
  mat.userData.causticsWaterYU = yU;
  const col = new THREE.Color(color);
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  const hasCustomKey = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey;

  mat.onBeforeCompile = (shader, r) => {
    if (prevCompile) prevCompile.call(mat, shader, r);
    shader.uniforms.uCTime = timeU;
    shader.uniforms.uCWaterY = yU;
    shader.uniforms.uCIntensity = { value: intensity };
    shader.uniforms.uCScale = { value: scale };
    shader.uniforms.uCMaxDepth = { value: maxDepth };
    shader.uniforms.uCColor = { value: col };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCWPos;\nvarying vec3 vCWNrm;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvCWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCWNrm = normalize(mat3(modelMatrix) * objectNormal);'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vCWPos;
         varying vec3 vCWNrm;
         uniform float uCTime, uCWaterY, uCIntensity, uCScale, uCMaxDepth;
         uniform vec3 uCColor;
         float cHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
         float cVoronoi(vec2 x, float ph) {
           vec2 n = floor(x), f = fract(x);
           float md = 8.0;
           for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
             vec2 g = vec2(float(i), float(j));
             float h = cHash(n + g);
             vec2 o = 0.5 + 0.42 * sin(ph + 6.2831 * vec2(h, fract(h * 17.3)));
             vec2 r = g + o - f;
             md = min(md, dot(r, r));
           }
           return sqrt(md);
         }`
      )
      .replace(
        '#include <opaque_fragment>',
        `float cDepth = uCWaterY - vCWPos.y;
         if (cDepth > -0.05 && cDepth < uCMaxDepth) {
           float dMask = smoothstep(-0.05, 0.22, cDepth) * (1.0 - smoothstep(uCMaxDepth * 0.45, uCMaxDepth, cDepth));
           float upMask = clamp(vCWNrm.y * 0.8 + 0.3, 0.0, 1.0);
           vec2 p1 = vCWPos.xz * uCScale + vec2(uCTime * 0.14, -uCTime * 0.11);
           vec2 p2 = vCWPos.xz * (uCScale * 1.38) - vec2(uCTime * 0.1, uCTime * 0.13);
           float v1 = pow(clamp(cVoronoi(p1, uCTime * 1.55), 0.0, 1.2), 3.1);
           float v2 = pow(clamp(cVoronoi(p2, -uCTime * 1.28), 0.0, 1.2), 3.1);
           float web = clamp((v1 + v2) * 1.35, 0.0, 1.6);
           // Slight turquoise depth absorption under water surface
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.78, 0.92), smoothstep(0.0, uCMaxDepth * 0.8, cDepth) * 0.65);
           outgoingLight += uCColor * web * dMask * upMask * uCIntensity;
         }
         #include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `${hasCustomKey ? prevKey.call(mat) + '|' : ''}bs-caust-${waterY.toFixed(2)}-${scale.toFixed(2)}-${intensity.toFixed(2)}`;
  return mat;
}

export function createWaterSurface({
  mode = 'lake',
  width = 80,
  depth = 80,
  shape = 'plane', // 'plane' | 'circle'
  radius = 40,
  y = 0,
  shallowColor = null,
  deepColor = null,
  skyColor = '#9cc9ff',
  sunDir = new THREE.Vector3(0.5, 0.7, 0.5).normalize(),
  sunColor = '#fff4dc',
  flowDir = new THREE.Vector2(0, 1),
  foamAmount = null,
  allowReflection = true,
  roughness = null,
  opacityMin = null,
} = {}) {
  const q = getQuality();
  const presets = {
    lake:     { shallow: '#3996a8', deep: '#0b2d47', waveAmp: 0.075, waveFreq: 0.55, speed: 0.55, foam: 0.34, rough: 0.055, reflectAmt: 0.92, nrmScale: 0.38, opMin: 0.44 },
    river:    { shallow: '#3f9fa4', deep: '#0f3c4e', waveAmp: 0.11,  waveFreq: 0.85, speed: 1.55, foam: 0.52, rough: 0.075, reflectAmt: 0.78, nrmScale: 0.56, opMin: 0.52 },
    pond:     { shallow: '#369186', deep: '#0f2c34', waveAmp: 0.038, waveFreq: 0.92, speed: 0.42, foam: 0.24, rough: 0.045, reflectAmt: 0.94, nrmScale: 0.3,  opMin: 0.42 },
    ocean:    { shallow: '#2498b4', deep: '#072a4f', waveAmp: 0.32,  waveFreq: 0.28, speed: 0.95, foam: 0.65, rough: 0.09,  reflectAmt: 0.82, nrmScale: 0.55, opMin: 0.68 },
    fountain: { shallow: '#4bb5e8', deep: '#1766a8', waveAmp: 0.05,  waveFreq: 2.2,  speed: 1.25, foam: 0.55, rough: 0.04,  reflectAmt: 0.85, nrmScale: 0.44, opMin: 0.46 },
    ice:      { shallow: '#b7daf0', deep: '#5c8fb5', waveAmp: 0.0,   waveFreq: 0.5,  speed: 0.0,  foam: 0.15, rough: 0.12,  reflectAmt: 0.68, nrmScale: 0.14, opMin: 1.0  },
  };
  const P = presets[mode] || presets.lake;

  const segs = q.waterSegs || 64;
  const geo = shape === 'circle'
    ? new THREE.CircleGeometry(radius, Math.max(32, segs))
    : new THREE.PlaneGeometry(width, depth, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const normalTex = getWaterNormalTex(mode === 'ocean' ? 12 : mode === 'fountain' ? 3 : 5);
  const usePlanar = allowReflection && q.waterReflect && mode !== 'ice';
  const reflSize = q.waterReflSize || 512;
  const reflRT = usePlanar ? new THREE.WebGLRenderTarget(reflSize, reflSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType,
  }) : null;
  const reflCam = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);

  const uniforms = {
    uTime: { value: 0 },
    uNormalMap: { value: normalTex },
    uReflMap: { value: reflRT ? reflRT.texture : null },
    uUseRefl: { value: usePlanar ? 1.0 : 0.0 },
    uTexMatrix: { value: textureMatrix },
    uShallow: { value: new THREE.Color(shallowColor || P.shallow) },
    uDeep: { value: new THREE.Color(deepColor || P.deep) },
    uSkyCol: { value: new THREE.Color(skyColor) },
    uSunDir: { value: sunDir.clone().normalize() },
    uSunCol: { value: new THREE.Color(sunColor) },
    uFlowDir: { value: flowDir.clone().normalize() },
    uWaveAmp: { value: P.waveAmp },
    uWaveFreq: { value: P.waveFreq },
    uSpeed: { value: P.speed },
    uFoam: { value: foamAmount ?? P.foam },
    uRough: { value: roughness ?? P.rough },
    uReflAmt: { value: P.reflectAmt },
    uNrmScale: { value: P.nrmScale },
    uOpMin: { value: opacityMin ?? P.opMin },
    uRainAmt: { value: 0.0 },
    uMode: { value: mode === 'river' ? 1 : mode === 'fountain' ? 2 : mode === 'ice' ? 3 : 0 },
    uFogCol: { value: new THREE.Color('#a8d0ff') },
    uFogDensity: { value: 0.003 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: mode !== 'ice',
    depthWrite: mode === 'ice',
    vertexShader: `
      uniform float uTime, uWaveAmp, uWaveFreq, uSpeed;
      uniform vec2 uFlowDir;
      uniform mat4 uTexMatrix;
      varying vec3 vWorldPos;
      varying vec4 vReflCoord;
      varying vec2 vUv;
      varying float vFoamHint;
      void main() {
        vUv = uv;
        vec3 p = position;
        float t = uTime * uSpeed;
        vec2 wp = (modelMatrix * vec4(p, 1.0)).xz;
        float w1 = sin(dot(wp, vec2(0.8, 0.5)) * uWaveFreq + t * 1.45);
        float w2 = sin(dot(wp, vec2(-0.55, 0.85)) * uWaveFreq * 1.63 - t * 1.9);
        float w3 = cos(dot(wp, uFlowDir) * uWaveFreq * 2.4 - t * 2.6);
        float h = (w1 * 0.5 + w2 * 0.32 + w3 * 0.18) * uWaveAmp;
        p.y += h;
        vFoamHint = clamp((w1 + w2) * 0.5, 0.0, 1.0);
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorldPos = world.xyz;
        vReflCoord = uTexMatrix * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float uTime, uSpeed, uFoam, uRough, uReflAmt, uNrmScale, uOpMin, uRainAmt, uUseRefl, uFogDensity;
      uniform int uMode;
      uniform sampler2D uNormalMap, uReflMap;
      uniform vec3 uShallow, uDeep, uSkyCol, uSunDir, uSunCol, uFogCol;
      uniform vec2 uFlowDir;
      varying vec3 vWorldPos;
      varying vec4 vReflCoord;
      varying vec2 vUv;
      varying float vFoamHint;

      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y); }

      void main() {
        float t = uTime * max(0.05, uSpeed);
        vec2 wp = vWorldPos.xz;
        vec2 uv1 = wp * 0.065 + uFlowDir * (t * (uMode == 1 ? 0.16 : 0.032)) + vec2(t * 0.015, -t * 0.011);
        vec2 uv2 = wp * 0.115 - uFlowDir * (t * (uMode == 1 ? -0.09 : 0.024)) + vec2(-t * 0.021, t * 0.017);
        vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;
        vec3 n = normalize(vec3((n1.x + n2.x) * uNrmScale, 1.0, (n1.y + n2.y) * uNrmScale));

        if (uMode == 2) {
          float rd = length(vUv - 0.5) * 2.0;
          float rip = sin(rd * 28.0 - uTime * 7.0) * 0.28 * (1.0 - smoothstep(0.5, 1.0, rd));
          vec2 dir = normalize(vUv - 0.5 + 0.0001);
          n = normalize(n + vec3(dir.x * rip, 0.0, dir.y * rip));
        }

        if (uRainAmt > 0.01 && uMode != 3) {
          vec2 cell = floor(wp * 0.72);
          vec2 local = fract(wp * 0.72) - 0.5;
          float phase = fract(uTime * 1.48 + h21(cell) * 6.28);
          float d = length(local);
          float ring = sin((d - phase * 0.55) * 42.0) * exp(-abs(d - phase * 0.55) * 14.0) * (1.0 - phase);
          vec2 rdir = normalize(local + 0.0001);
          n = normalize(n + vec3(rdir.x, 0.0, rdir.y) * ring * 0.5 * uRainAmt);
        }

        vec3 V = normalize(cameraPosition - vWorldPos);
        float NoV = clamp(dot(n, V), 0.001, 1.0);
        // Stronger physical grazing Schlick Fresnel (F0 = 0.025 for water)
        float fresnel = 0.025 + 0.975 * pow(1.0 - NoV, 4.2);
        fresnel = clamp(fresnel * uReflAmt, 0.05, 0.96);

        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float depthFac = smoothstep(0.0, 0.26, edgeDist);
        if (uMode == 2) depthFac = 1.0 - smoothstep(0.15, 0.95, length(vUv - 0.5) * 2.0);
        vec3 baseCol = mix(uShallow, uDeep, depthFac);

        // Subtle surface caustic hint (paired with real underwater projected caustics on bed/rocks)
        if (uMode != 3) {
          float caust = vnoise(wp * 0.48 + vec2(t * 0.42, -t * 0.34));
          baseCol += vec3(0.45, 0.85, 0.95) * pow(caust, 3.2) * (1.0 - depthFac * 0.65) * 0.28;
        }

        vec3 R = reflect(-V, n);
        float skyGrad = smoothstep(-0.08, 0.65, R.y);
        vec3 reflCol = mix(uSkyCol * 1.12, uSkyCol * vec3(0.44, 0.62, 0.92), skyGrad);
        if (uUseRefl > 0.5 && vReflCoord.w > 0.001) {
          vec2 projUv = vReflCoord.xy / vReflCoord.w;
          float distAmt = (uMode == 1 ? 0.042 : 0.024) * (1.0 + uRough * 2.5);
          projUv += n.xz * distAmt;
          projUv = clamp(projUv, vec2(0.002), vec2(0.998));
          vec3 rtCol = texture2D(uReflMap, projUv).rgb;
          if (uRough > 0.07) {
            vec2 o = vec2(0.003 * uRough * 10.0, 0.002 * uRough * 10.0);
            rtCol = (rtCol * 2.0 + texture2D(uReflMap, clamp(projUv + o, 0.002, 0.998)).rgb + texture2D(uReflMap, clamp(projUv - o, 0.002, 0.998)).rgb) * 0.25;
          }
          reflCol = mix(reflCol, rtCol, 0.9);
        }

        vec3 col = mix(baseCol, reflCol, fresnel);

        // Crisp sun GGX-like specular sparkle
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);
        float NoH = max(dot(n, H), 0.0);
        float specSharp = pow(NoH, mix(460.0, 42.0, uRough));
        float specBroad = pow(NoH, 28.0) * 0.14;
        col += uSunCol * (specSharp * 2.3 + specBroad);

        if (uMode == 3) {
          float crack = smoothstep(0.76, 0.92, vnoise(wp * 0.32));
          col = mix(col, vec3(0.86, 0.93, 0.99), crack * 0.55 + 0.12);
        }

        if (uFoam > 0.01 && uMode != 3) {
          float fn = vnoise(wp * 0.9 + uFlowDir * t * 0.5);
          float shoreFoam = (1.0 - smoothstep(0.0, 0.055, edgeDist + (fn - 0.5) * 0.032)) * uFoam;
          float riverStreak = (uMode == 1) ? smoothstep(0.56, 0.82, vnoise(vec2(wp.x * 0.8, wp.y * 0.18 - t * 1.1))) * 0.34 * uFoam : 0.0;
          float crestFoam = smoothstep(0.66, 0.96, vFoamHint * fn) * uFoam * 0.22;
          float fTotal = clamp(shoreFoam + riverStreak + crestFoam, 0.0, 0.82);
          col = mix(col, mix(vec3(0.86, 0.94, 0.98), uSunCol, 0.15), fTotal);
        }

        float fogDist = length(cameraPosition - vWorldPos);
        float fogFac = 1.0 - exp(-uFogDensity * uFogDensity * fogDist * fogDist);
        col = mix(col, uFogCol, clamp(fogFac, 0.0, 1.0));

        // Shallow/top-down views stay transparent so submerged rocks & caustics shine clearly!
        float alpha = (uMode == 3) ? 1.0 : clamp(mix(uOpMin, 0.95, clamp(depthFac * 0.42 + fresnel * 0.78, 0.0, 1.0)), uOpMin, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.renderOrder = 2;

  const waterObj = {
    mesh,
    mat,
    uniforms,
    mode,
    reflRT,
    update(t) {
      uniforms.uTime.value = t;
    },
    syncAtmosphere({ skyColor: sc, sunDir: sd, sunColor: sCol, fogColor, fogDensity, rainAmt }) {
      if (sc) uniforms.uSkyCol.value.set(sc);
      if (sd) uniforms.uSunDir.value.copy(sd).normalize();
      if (sCol) uniforms.uSunCol.value.set(sCol);
      if (fogColor) uniforms.uFogCol.value.set(fogColor);
      if (fogDensity != null) uniforms.uFogDensity.value = fogDensity;
      if (rainAmt != null) uniforms.uRainAmt.value = rainAmt;
    },
    renderReflection(renderer, scene, camera) {
      if (!usePlanar || !reflRT || !mesh.visible) return;
      const worldY = mesh.getWorldPosition(new THREE.Vector3()).y;
      if (camera.position.y <= worldY + 0.05) return;

      reflCam.fov = camera.fov;
      reflCam.aspect = camera.aspect;
      reflCam.near = camera.near;
      reflCam.far = camera.far;
      reflCam.updateProjectionMatrix();

      reflCam.position.set(camera.position.x, 2 * worldY - camera.position.y, camera.position.z);
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      lookDir.y = -lookDir.y;
      reflCam.up.set(0, 1, 0);
      reflCam.lookAt(reflCam.position.clone().add(lookDir));
      reflCam.updateMatrixWorld(true);

      textureMatrix.set(
        0.5, 0.0, 0.0, 0.5,
        0.0, 0.5, 0.0, 0.5,
        0.0, 0.0, 0.5, 0.5,
        0.0, 0.0, 0.0, 1.0
      );
      textureMatrix.multiply(reflCam.projectionMatrix);
      textureMatrix.multiply(reflCam.matrixWorldInverse);

      clipPlane.set(new THREE.Vector3(0, 1, 0), -(worldY - 0.04));

      const prevTarget = renderer.getRenderTarget();
      const prevShadow = renderer.shadowMap.autoUpdate;
      const prevClips = renderer.clippingPlanes;
      const prevVisible = mesh.visible;
      mesh.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.clippingPlanes = [clipPlane];
      renderer.setRenderTarget(reflRT);
      renderer.clear();
      renderer.render(scene, reflCam);
      renderer.setRenderTarget(prevTarget);
      renderer.clippingPlanes = prevClips;
      renderer.shadowMap.autoUpdate = prevShadow;
      mesh.visible = prevVisible;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      if (reflRT) reflRT.dispose();
      waterRegistry.delete(waterObj);
    },
  };

  waterRegistry.add(waterObj);
  return waterObj;
}

export function getActiveWaters() {
  return [...waterRegistry];
}

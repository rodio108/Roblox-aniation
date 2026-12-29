// Upgraded Atmospheric Sky, Volumetric-Style Procedural Cloud Layers, Moon & Starfield System.
// Deterministic in absolute time t (zero Math.random()).
// Replaces flat gradient + white sphere blob clouds with FBM layered clouds, warm silver-lining scattering,
// Rayleigh/Mie horizon glow, twinkling stars, subtle Milky Way band, and soft moon halo.
import * as THREE from 'three';
import { rng, canvasTex } from './util.js';

export function createSkySystem(scene, scale = 1) {
  const skyU = {
    uTop: { value: new THREE.Color('#1854dc') },
    uHor: { value: new THREE.Color('#a8d8ff') },
    uBot: { value: new THREE.Color('#7db8f6') },
    uSunDir: { value: new THREE.Vector3(14, 26, 18).normalize() },
    uSunCol: { value: new THREE.Color('#fff2d0') },
    uSunAmt: { value: 1.0 },
    uCloudAmt: { value: 0.72 },
    uCloudCol: { value: new THREE.Color('#ffffff') },
    uCloudShadow: { value: new THREE.Color('#7c98be') },
    uTime: { value: 0.0 },
    uNightAmt: { value: 0.0 },
    uMoonDir: { value: new THREE.Vector3(-0.4, 0.45, -0.8).normalize() },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyU,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop, uHor, uBot, uSunDir, uSunCol, uCloudCol, uCloudShadow, uMoonDir;
      uniform float uSunAmt, uCloudAmt, uTime, uNightAmt;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          s += a * vnoise(p);
          p = m * p * 2.06 + vec2(11.3, 7.1);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 sDir = normalize(uSunDir);

        // Smooth Rayleigh-inspired vertical sky gradient
        vec3 c = h > 0.0
          ? mix(uHor, uTop, pow(clamp(h * 1.55, 0.0, 1.0), 0.55))
          : mix(uHor, uBot, clamp(-h * 4.2, 0.0, 1.0));

        // Atmospheric horizon haze band (stronger near sun azimuth for Mie scatter!)
        float sd = max(dot(d, sDir), 0.0);
        float horBand = pow(1.0 - clamp(abs(h) * 2.8, 0.0, 1.0), 2.6);
        c = mix(c, mix(uHor * 1.06, uSunCol, clamp(pow(sd, 3.0) * 0.45 * uSunAmt, 0.0, 0.55)), horBand * 0.42);

        // Subtle Milky Way dust band at night
        if (uNightAmt > 0.05 && h > 0.0) {
          float mwAxis = abs(dot(d, normalize(vec3(0.42, 0.58, -0.7))));
          float mw = exp(-mwAxis * mwAxis * 18.0) * fbm(d.xz * 4.5 + d.y * 2.2);
          c += vec3(0.14, 0.19, 0.34) * mw * uNightAmt * smoothstep(0.05, 0.35, h) * 0.55;
        }

        // Solar Mie glow + crisp disc
        if (uSunAmt > 0.01) {
          float glow = pow(sd, 8.0) * 0.24 + pow(sd, 48.0) * 0.38 + pow(sd, 220.0) * 0.65;
          float disc = smoothstep(0.9986, 0.99945, sd) * 2.1;
          c += uSunCol * (glow + disc) * uSunAmt;
        }

        // Subtle lunar atmospheric scatter
        if (uNightAmt > 0.1 && h > -0.05) {
          float md = max(dot(d, normalize(uMoonDir)), 0.0);
          c += vec3(0.45, 0.58, 0.85) * (pow(md, 14.0) * 0.18 + pow(md, 90.0) * 0.28) * uNightAmt;
        }

        // Multi-layer volumetric-style procedural FBM clouds (soft, sunlit, silver-lined!)
        if (uCloudAmt > 0.02 && h > 0.025) {
          float fadeHor = smoothstep(0.025, 0.22, h);
          vec2 drift = vec2(uTime * 0.0085, uTime * 0.0032);
          // Lower cumulus layer
          vec2 p1 = (d.xz / (h + 0.18)) * 1.15 + drift;
          float n1 = fbm(p1);
          float cov1 = smoothstep(0.46 - uCloudAmt * 0.08, 0.78, n1);
          // Directional self-shadow approximation offset toward sun
          vec2 sunOff = sDir.xz * 0.095;
          float n1Sun = fbm(p1 + sunOff);
          float lit = clamp(1.0 - (n1Sun - n1) * 3.8, 0.25, 1.0);
          float silver = pow(sd, 6.0) * (1.0 - cov1 * 0.55) * 0.58 * uSunAmt;
          vec3 col1 = mix(uCloudShadow, uCloudCol, lit * 0.82 + 0.18) + uSunCol * silver;

          // Higher wispy cirrus layer
          vec2 p2 = (d.xz / (h + 0.32)) * 2.4 + drift * 0.45 + vec2(3.7, -2.1);
          float n2 = fbm(p2 * vec2(1.4, 0.7));
          float cov2 = smoothstep(0.56, 0.86, n2) * 0.36;
          vec3 col2 = mix(uCloudCol, uSunCol, 0.2 * uSunAmt);

          // Blend clouds into sky with gentle atmospheric distance fade at horizon
          c = mix(c, col2, cov2 * fadeHor * clamp(uCloudAmt, 0.0, 1.0));
          c = mix(c, col1, cov1 * fadeHor * 0.92 * clamp(uCloudAmt, 0.0, 1.0));
        }

        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });

  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 28), skyMat);
  sky.renderOrder = -2;
  scene.add(sky);

  // Deterministic twinkling starfield with subtle color temperature variation
  const starGeo = new THREE.BufferGeometry();
  const r = rng(77);
  const N = 2400;
  const sPos = new Float32Array(N * 3);
  const sCol = new Float32Array(N * 3);
  const sBase = [];
  for (let i = 0; i < N; i++) {
    const th = r() * Math.PI * 2;
    const ph = Math.acos(r() * 0.92);
    const rad = 820;
    sPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
    sPos[i * 3 + 1] = rad * Math.cos(ph);
    sPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
    const temp = r();
    const bri = 0.45 + Math.pow(r(), 2.2) * 0.55;
    const col = temp < 0.25 ? new THREE.Color('#b8d4ff') : temp > 0.8 ? new THREE.Color('#ffe5bd') : new THREE.Color('#f4f7ff');
    col.multiplyScalar(bri);
    sCol[i * 3] = col.r; sCol[i * 3 + 1] = col.g; sCol[i * 3 + 2] = col.b;
    sBase.push({ bri, ph: r() * 6.28, sp: 1.2 + r() * 2.4 });
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    vertexColors: true,
    size: 2.4 * Math.max(0.75, scale),
    sizeAttenuation: false,
    fog: false,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  }));
  scene.add(stars);

  // Detailed soft moon with subtle cratered texture and atmospheric halo
  const moonGroup = new THREE.Group();
  moonGroup.position.set(-280, 310, -560);
  scene.add(moonGroup);
  skyU.uMoonDir.value.copy(moonGroup.position).normalize();

  const moonTex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w * 0.44, h * 0.44, 12, w * 0.5, h * 0.5, w * 0.5);
    gr.addColorStop(0, '#fffce8');
    gr.addColorStop(0.75, '#e8e4c8');
    gr.addColorStop(1, '#c7c6b6');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const mr = rng(313);
    for (let i = 0; i < 24; i++) {
      const cx = mr() * w, cy = mr() * h, rad = 8 + mr() * 28;
      g.fillStyle = `rgba(110,115,130,${0.08 + mr() * 0.12})`;
      g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
    }
  });
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(22, 28, 20),
    new THREE.MeshBasicMaterial({ map: moonTex, color: '#faf6dc', fog: false })
  );
  moonGroup.add(moon);

  const moonHaloTex = canvasTex(128, 128, (g, w, h) => {
    const q = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    q.addColorStop(0, 'rgba(215,230,255,0.62)');
    q.addColorStop(0.35, 'rgba(155,190,255,0.22)');
    q.addColorStop(0.7, 'rgba(115,155,255,0.06)');
    q.addColorStop(1, 'rgba(100,140,255,0)');
    g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: moonHaloTex, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  moonHalo.scale.set(175, 175, 1);
  moonGroup.add(moonHalo);

  // Subtle volumetric light-shaft group aligned dynamically to the active sun direction
  const sunbeamGroup = new THREE.Group();
  const beamTex = canvasTex(128, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.22, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.82, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // horizontal soft fade
    g.globalCompositeOperation = 'destination-in';
    const hg = g.createLinearGradient(0, 0, w, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.5, 'rgba(0,0,0,1)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg; g.fillRect(0, 0, w, h);
  });
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: '#ffe6b0',
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const beams = [];
  for (let i = 0; i < 6; i++) {
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(7.5 + (i % 3) * 2.2, 46), beamMat);
    bm.position.set(-14 + i * 5.6, 15, -10 - (i % 3) * 4.5);
    beams.push(bm);
    sunbeamGroup.add(bm);
  }
  sunbeamGroup.visible = false;
  scene.add(sunbeamGroup);

  function applyLook(m, moodName, set, basicMode = false) {
    skyU.uTop.value.set(m.top);
    skyU.uHor.value.set(m.hor);
    skyU.uBot.value.set(m.bot);
    const sd = new THREE.Vector3(...m.sun[2]).normalize();
    skyU.uSunDir.value.copy(sd);
    skyU.uSunCol.value.set(m.sun[0]);
    skyU.uSunAmt.value = (set.noSky || basicMode) ? 0 : (m.sunAmt ?? 1.0);

    const isNight = !!m.stars || ['night', 'neon-night', 'cyberpunk', 'horror'].includes(moodName);
    const isWarm = ['golden-hour', 'sunset', 'sunrise', 'teal-orange', 'desert'].includes(moodName);
    skyU.uNightAmt.value = isNight ? 1.0 : moodName === 'blue-hour' ? 0.55 : 0.0;
    skyU.uCloudAmt.value = (set.noSky || basicMode || !m.clouds) ? 0.0 : (m.cloudAmt ?? (isNight ? 0.0 : 0.72));
    skyU.uCloudCol.value.set(isWarm ? '#ffd7b0' : moodName === 'pastel' ? '#ffeef6' : moodName === 'blue-hour' ? '#8c9ec4' : '#f7faff');
    skyU.uCloudShadow.value.set(isWarm ? '#8c5d63' : moodName === 'arctic' ? '#7a9ec2' : '#6d84a6');

    sky.visible = !set.noSky;
    stars.visible = (!!m.stars || moodName === 'blue-hour') && !set.noSky && !basicMode;
    stars.material.opacity = moodName === 'blue-hour' ? 0.45 : 0.92;
    moonGroup.visible = (['night', 'horror', 'neon-night', 'blue-hour'].includes(moodName)) && !set.noSky && !basicMode;
    beamMat.color.set(m.sun[0]);
    beamMat.opacity = isWarm ? 0.095 : isNight ? 0.04 : 0.068;

    // Align god rays with active directional light angle
    const angle = Math.atan2(sd.x, sd.y);
    for (let i = 0; i < beams.length; i++) {
      beams[i].rotation.z = -angle * 0.65;
    }
  }

  function update(t, center = null, sunbeamsOn = false) {
    skyU.uTime.value = t;
    sunbeamGroup.visible = !!sunbeamsOn;
    if (sunbeamsOn && center) {
      sunbeamGroup.position.set(center.x, Math.max(0, center.y), center.z);
    }
    if (stars.visible) {
      // subtle deterministic star twinkle
      stars.rotation.y = t * 0.0025;
    }
  }

  // Generate matching PMREM environment map directly from the look colors for consistent IBL reflections!
  function buildEnvForLook(pmrem, key, m, cache) {
    if (cache[key]) return cache[key];
    const cfg = m.env || { top: m.top, mid: m.hor, bot: m.bot, key: m.sun[0], keyI: 2.8, keyP: m.sun[2], rim: m.rim[0], rimI: 1.2 };
    const es = new THREE.Scene();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(24, 24, 14),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: { top: { value: new THREE.Color(cfg.top) }, mid: { value: new THREE.Color(cfg.mid) }, bot: { value: new THREE.Color(cfg.bot) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform vec3 top,mid,bot; varying vec3 vP; void main(){ float h=vP.y; vec3 c = h>0. ? mix(mid,top,pow(clamp(h*1.35,0.,1.),.6)) : mix(mid,bot,clamp(-h*2.2,0.,1.)); gl_FragColor=vec4(c,1.); }',
      })
    );
    es.add(dome);
    const panel = (col, inten, pos, sz = [6, 4]) => {
      const pm = new THREE.Mesh(
        new THREE.PlaneGeometry(sz[0], sz[1]),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(inten), side: THREE.DoubleSide })
      );
      pm.position.set(...pos);
      pm.lookAt(0, 0, 0);
      es.add(pm);
    };
    panel(cfg.key, Math.min(3.4, cfg.keyI), cfg.keyP, [7, 5]);
    panel(cfg.rim, Math.min(2.0, cfg.rimI), [-cfg.keyP[0], 5, -cfg.keyP[2]], [8, 4]);
    panel('#ffffff', m.stars ? 0.25 : 0.65, [0, 12, 0], [12, 12]);
    const rt = pmrem.fromScene(es, 0.04);
    cache[key] = rt.texture;
    return rt.texture;
  }

  return { sky, stars, moonGroup, sunbeamGroup, uniforms: skyU, applyLook, update, buildEnvForLook };
}

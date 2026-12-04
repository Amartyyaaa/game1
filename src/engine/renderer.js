// Scene setup: a painted sky with a glowing sun, wispy high clouds and stars,
// image-based lighting taken from that sky (so shiny blocks reflect it), sun
// shadows, fog, puffy drifting clouds, a sea of clouds far below, distant
// islands, drifting particles, and (on Pretty quality) bloom and a colour
// grade.
import * as THREE from 'three';
import { PostFX } from './post.js';
import { Ambient } from './ambient.js';
import { WATER } from '../world/blocks.js';

export const THEMES = {
  day: {
    top: 0x2f7cf6, horizon: 0xbfe3ff, bottom: 0xf2f8ff, fog: 0xc9e7ff, cloudSky: 0xffffff,
    hemiSky: 0xdcefff, hemiGround: 0x8d7a5a, hemi: 0.4, env: 0.72, exposure: 0.96,
    sun: 2.7, sunColor: 0xfff1d6, sunDir: [0.45, 0.8, 0.35], disc: 16, stars: 0, wisps: 0.55,
    cloud: 0xffffff, cloudEmissive: 0x6a7480, sea: 0xffffff, fogNear: 80, fogFar: 330,
    ambient: 'day', post: { bloom: 0.4, threshold: 1.0, vignette: 0.26, saturation: 1.12, tint: [1, 1, 1] },
  },
  sunset: {
    top: 0x4f5fe0, horizon: 0xffbd8f, bottom: 0xffe2cc, fog: 0xffc4a0, cloudSky: 0xffd9c2,
    hemiSky: 0xffe0cc, hemiGround: 0x7a5a4a, hemi: 0.4, env: 0.7, exposure: 0.97,
    sun: 2.5, sunColor: 0xffbf80, sunDir: [-0.6, 0.38, 0.4], disc: 12, stars: 0, wisps: 0.7,
    cloud: 0xffe6d6, cloudEmissive: 0x8a5a48, sea: 0xffdcc8, fogNear: 80, fogFar: 330,
    ambient: 'sunset', post: { bloom: 0.5, threshold: 0.95, vignette: 0.3, saturation: 1.15, tint: [1.03, 1, 0.96] },
  },
  night: {
    top: 0x050920, horizon: 0x23265a, bottom: 0x0f1029, fog: 0x1b1d47, cloudSky: 0x2a2f60,
    hemiSky: 0x5d6fb0, hemiGround: 0x1b1b30, hemi: 0.35, env: 0.55, exposure: 1.1,
    sun: 0.55, sunColor: 0xa9bcff, sunDir: [-0.35, 0.85, -0.3], disc: 4, stars: 1, wisps: 0.25,
    cloud: 0x4a4f86, cloudEmissive: 0x0d1024, sea: 0x2c2f66, fogNear: 45, fogFar: 230,
    ambient: 'night', post: { bloom: 0.6, threshold: 0.9, vignette: 0.36, saturation: 1.08, tint: [0.96, 0.98, 1.06] },
  },
  storm: {
    top: 0x2a3240, horizon: 0x7c8794, bottom: 0x9aa3ad, fog: 0x76818d, cloudSky: 0x55606c,
    hemiSky: 0xb7c3d0, hemiGround: 0x4a4a48, hemi: 0.45, env: 0.6, exposure: 0.95,
    sun: 1.1, sunColor: 0xd6dde8, sunDir: [0.3, 0.75, -0.4], disc: 0, stars: 0, wisps: 0.9,
    cloud: 0x7d8792, cloudEmissive: 0x1d222a, sea: 0x8f99a3, fogNear: 40, fogFar: 200,
    ambient: 'storm', post: { bloom: 0.45, threshold: 1.0, vignette: 0.4, saturation: 0.9, tint: [0.97, 1, 1.04] },
  },
};

const linear = (hex) => {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
};

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uCloudCol;
  uniform vec3 uSunDir; uniform vec3 uSunColor;
  uniform float uStars; uniform float uTime; uniform float uDisc; uniform float uWisps;
  varying vec3 vDir;
  float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float n2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  void main() {
    vec3 d = normalize(vDir);
    float y = d.y;
    vec3 col = y > 0.0 ? mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.5))
                       : mix(uHorizon, uBottom, pow(clamp(-y, 0.0, 1.0), 0.4));
    float sd = max(dot(d, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sd, 7.0) * 0.22 * (1.0 - abs(y));
    if (y > 0.0 && uWisps > 0.0) {
      vec2 uv = d.xz / (y + 0.18) * 1.1 + vec2(uTime * 0.008, uTime * 0.003);
      float c = smoothstep(0.48, 0.86, fbm(uv * vec2(1.0, 2.4)));
      col = mix(col, uCloudCol * (0.9 + 0.25 * pow(sd, 4.0)), c * uWisps * smoothstep(0.0, 0.3, y));
    }
    col += uSunColor * (smoothstep(0.99935, 0.9997, sd) * uDisc + pow(sd, 300.0) * 0.08 * uDisc + pow(sd, 22.0) * 0.16);
    if (uStars > 0.0 && y > 0.0) {
      vec3 cell = floor(d * 240.0);
      float st = step(0.9968, h31(cell));
      float tw = 0.55 + 0.45 * sin(uTime * 2.0 + h31(cell + 7.0) * 30.0);
      col += vec3(st * tw * uStars * smoothstep(0.0, 0.25, y)) * 1.6;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function skyUniforms() {
  return {
    uTop: { value: new THREE.Vector3() },
    uHorizon: { value: new THREE.Vector3() },
    uBottom: { value: new THREE.Vector3() },
    uCloudCol: { value: new THREE.Vector3(1, 1, 1) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Vector3(1, 1, 1) },
    uStars: { value: 0 },
    uTime: { value: 0 },
    uDisc: { value: 10 },
    uWisps: { value: 0.5 },
  };
}

function applyThemeToSky(u, t) {
  u.uTop.value.copy(linear(t.top));
  u.uHorizon.value.copy(linear(t.horizon));
  u.uBottom.value.copy(linear(t.bottom));
  u.uCloudCol.value.copy(linear(t.cloudSky));
  u.uSunColor.value.copy(linear(t.sunColor));
  u.uSunDir.value.set(...t.sunDir).normalize();
  u.uStars.value = t.stars;
  u.uDisc.value = t.disc;
  u.uWisps.value = t.wisps;
}

/** A puff of cloud: a smooth ball, a little darker underneath. */
function puffGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = 0.74 + 0.26 * THREE.MathUtils.smoothstep(pos.getY(i), -0.7, 0.6);
    col[i * 3] = k * 0.97;
    col[i * 3 + 1] = k * 0.98;
    col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export class Renderer {
  constructor(container) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    this.maxPixelRatio = 1.5;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.domElement.id = 'game-canvas';
    container.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 1200);
    this.scene.fog = new THREE.Fog(0xc4e6ff, 70, 300);
    this.center = new THREE.Vector3(32, 20, 32);
    this.time = 0;
    this.high = true;
    this.flashT = 0;
    this.envCache = new Map();
    this.underwater = false;

    this.buildSky();
    this.buildLights();
    this.buildClouds();
    this.buildCloudSea();
    this.buildDistantIslands();
    this.ambient = new Ambient(this.scene);
    try {
      this.post = new PostFX(r, this.scene, this.camera);
    } catch (e) {
      console.warn('Post-processing unavailable', e);
      this.post = null;
    }
    this.setTheme('day');

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.post?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setQuality(high) {
    this.high = high;
    this.renderer.shadowMap.enabled = high;
    this.sun.castShadow = high;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? this.maxPixelRatio : 1));
    this.resize();
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }

  buildSky() {
    this.skyUniforms = skyUniforms();
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), mat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    // a second, tiny sky that only exists to light the world (image-based lighting)
    this.envUniforms = skyUniforms();
    this.envScene = new THREE.Scene();
    const envMat = new THREE.ShaderMaterial({
      uniforms: this.envUniforms, side: THREE.BackSide, depthWrite: false,
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    });
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), envMat));
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
  }

  environmentFor(name, t) {
    if (this.envCache.has(name)) return this.envCache.get(name);
    applyThemeToSky(this.envUniforms, t);
    // a soft sun in the lighting: a sharp one makes sparkly reflections
    this.envUniforms.uDisc.value = Math.min(t.disc, 3);
    this.envUniforms.uStars.value = 0;
    let tex = null;
    try {
      tex = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 1000).texture;
    } catch (e) {
      console.warn('Could not build sky lighting', e);
    }
    this.envCache.set(name, tex);
    return tex;
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xdcefff, 0x9c8a66, 0.55);
    this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 2.9));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const S = 44;
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 260 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 2;
    this.shadowSpan = S * 2;
    this.scene.add(sun, sun.target);
    this.sunDir = new THREE.Vector3(0.45, 0.8, 0.35).normalize();
  }

  buildClouds() {
    this.cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: 0x6a7480 });
    const N = 30, PER = 7;
    this.cloudMesh = new THREE.InstancedMesh(puffGeometry(), this.cloudMat, N * PER);
    this.cloudMesh.frustumCulled = false;
    this.clouds = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = 50 + rnd() * 230;
      const below = i % 4 === 0;
      const c = {
        x: Math.cos(ang) * dist, z: Math.sin(ang) * dist,
        y: below ? -16 - rnd() * 20 : 30 + rnd() * 38,
        speed: 0.5 + rnd() * 1.1,
        parts: [],
      };
      const size = 0.8 + rnd() * 0.9;
      for (let p = 0; p < PER; p++) {
        const t = p / (PER - 1) - 0.5;
        const big = 1 - Math.abs(t) * 1.3;
        const r = (2.4 + big * 3.4 + rnd() * 1.6) * size;
        c.parts.push({
          ox: t * 15 * size + (rnd() - 0.5) * 2, oy: big * 1.6 * size + (rnd() - 0.2) * 1.2, oz: (rnd() - 0.5) * 6 * size,
          sx: r * 1.15, sy: r * 0.72, sz: r,
        });
      }
      this.clouds.push(c);
    }
    this.scene.add(this.cloudMesh);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
  }

  updateClouds(dt) {
    const R = 290;
    let i = 0;
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > R) c.x -= R * 2;
      for (const p of c.parts) {
        this._p.set(this.center.x + c.x + p.ox, this.center.y + c.y + p.oy, this.center.z + c.z + p.oz);
        this._s.set(p.sx, p.sy, p.sz);
        this._m.compose(this._p, this._q, this._s);
        this.cloudMesh.setMatrixAt(i++, this._m);
      }
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  buildCloudSea() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 80; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 18 + rnd() * 44;
      for (const ox of [-256, 0, 256])
        for (const oy of [-256, 0, 256]) {
          const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          grd.addColorStop(0, 'rgba(255,255,255,0.6)');
          grd.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = grd;
          g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 10);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.seaTex = tex;
    this.seaMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xffffff });
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), this.seaMat);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.renderOrder = -5;
    // a second, slower layer gives the sea some depth
    this.sea2Tex = tex.clone();
    this.sea2Tex.repeat.set(6, 6);
    this.sea2Mat = new THREE.MeshBasicMaterial({ map: this.sea2Tex, transparent: true, depthWrite: false, color: 0xffffff, opacity: 0.7 });
    this.sea2 = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), this.sea2Mat);
    this.sea2.rotation.x = -Math.PI / 2;
    this.sea2.renderOrder = -6;
    this.scene.add(this.sea, this.sea2);
  }

  buildDistantIslands() {
    this.farIslands = new THREE.Group();
    const top = new THREE.MeshStandardMaterial({ color: 0x77c25a, flatShading: true, roughness: 0.9 });
    const rock = new THREE.MeshStandardMaterial({ color: 0x8b6b4e, flatShading: true, roughness: 0.95 });
    const leaf = new THREE.MeshStandardMaterial({ color: 0x3f9e4a, flatShading: true, roughness: 0.8 });
    const trunk = new THREE.MeshStandardMaterial({ color: 0x7a4f2e, flatShading: true, roughness: 0.9 });
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const r = 6 + rnd() * 12;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 2.2, 9), top);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, r * 1.7, 9), rock);
      cone.rotation.x = Math.PI;
      cone.position.y = -1.1 - r * 0.85;
      g.add(cap, cone);
      const trees = 1 + Math.floor(rnd() * 5);
      for (let t = 0; t < trees; t++) {
        const x = (rnd() - 0.5) * r, z = (rnd() - 0.5) * r, s = 0.8 + rnd() * 0.8;
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.45 * s, 2.4 * s, 6), trunk);
        tr.position.set(x, 1.1 + 1.2 * s, z);
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7 * s, 0), leaf);
        crown.position.set(x, 1.1 + 3.1 * s, z);
        g.add(tr, crown);
      }
      const ang = (i / 10) * Math.PI * 2 + rnd() * 0.4;
      const dist = 170 + rnd() * 130;
      g.position.set(Math.cos(ang) * dist, -10 + rnd() * 50, Math.sin(ang) * dist);
      g.userData.bob = rnd() * 6;
      g.userData.baseY = g.position.y;
      this.farIslands.add(g);
    }
    this.scene.add(this.farIslands);
  }

  setTheme(name) {
    const t = THEMES[name] || THEMES.day;
    this.themeName = THEMES[name] ? name : 'day';
    this.theme = t;
    applyThemeToSky(this.skyUniforms, t);
    this.sunDir.set(...t.sunDir).normalize();
    this.scene.fog.color.setHex(t.fog);
    this.scene.fog.near = t.fogNear;
    this.scene.fog.far = t.fogFar;
    this.fogBase = { color: this.scene.fog.color.clone(), near: t.fogNear, far: t.fogFar };
    this.hemi.color.setHex(t.hemiSky);
    this.hemi.groundColor.setHex(t.hemiGround);
    this.hemi.intensity = t.hemi;
    this.sun.color.setHex(t.sunColor);
    this.sun.intensity = t.sun;
    this.cloudMat.color.setHex(t.cloud);
    this.cloudMat.emissive.setHex(t.cloudEmissive);
    this.seaMat.color.setHex(t.sea);
    this.sea2Mat.color.setHex(t.sea);
    this.renderer.toneMappingExposure = t.exposure;
    this.scene.environment = this.environmentFor(this.themeName, t);
    this.scene.environmentIntensity = t.env;
    this.ambient.setMode(t.ambient);
    this.post?.setLook(t.post);
    this.underwater = false;
  }

  /** A lightning flash (or any bright burst): k = how strong. */
  flash(k = 1) {
    this.flashT = Math.max(this.flashT, k);
  }

  /** Centre the decorative scenery on an island. */
  setCenter(x, y, z, seaDepth = 40) {
    this.center.set(x, y, z);
    this.sea.position.set(x, y - seaDepth, z);
    this.sea2.position.set(x, y - seaDepth - 6, z);
    this.farIslands.position.set(x, y, z);
  }

  update(dt, focus, world = null) {
    this.time += dt;
    this.skyUniforms.uTime.value = this.time;
    this.sky.position.copy(this.camera.position);
    this.updateClouds(dt);
    this.seaTex.offset.x += dt * 0.004;
    this.seaTex.offset.y += dt * 0.002;
    this.sea2Tex.offset.x -= dt * 0.0025;
    this.sea2Tex.offset.y += dt * 0.0012;
    for (const g of this.farIslands.children) g.position.y = g.userData.baseY + Math.sin(this.time * 0.3 + g.userData.bob) * 1.2;
    this.ambient.update(dt, this.camera.position, this.renderer.domElement.clientHeight || window.innerHeight);

    // lightning flashes brighten everything for a moment
    const t = this.theme;
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 3.5);
      this.hemi.intensity = t.hemi + this.flashT * 3;
      this.renderer.toneMappingExposure = t.exposure + this.flashT * 0.5;
    } else if (this.hemi.intensity !== t.hemi) {
      this.hemi.intensity = t.hemi;
      this.renderer.toneMappingExposure = t.exposure;
    }

    // under water: blue, murky fog
    const c = this.camera.position;
    const wet = !!(world && WATER[world.get(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z))]);
    if (wet !== this.underwater) {
      this.underwater = wet;
      const fog = this.scene.fog;
      if (wet) {
        fog.color.setRGB(0.02, 0.16, 0.24);
        fog.near = 0.5;
        fog.far = 18;
      } else {
        fog.color.copy(this.fogBase.color);
        fog.near = this.fogBase.near;
        fog.far = this.fogBase.far;
      }
    }

    // keep the shadow map centred on the player, snapped to texels to avoid shimmering
    const d = this.sunDir;
    const zx = d, xx = this._xx || (this._xx = new THREE.Vector3());
    const yy = this._yy || (this._yy = new THREE.Vector3());
    xx.set(0, 1, 0).cross(zx).normalize();
    yy.copy(zx).cross(xx);
    const texel = this.shadowSpan / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.dot(xx) / texel) * texel;
    const fy = Math.round(focus.dot(yy) / texel) * texel;
    const fz = focus.dot(zx);
    const target = this._tgt || (this._tgt = new THREE.Vector3());
    target.set(0, 0, 0).addScaledVector(xx, fx).addScaledVector(yy, fy).addScaledVector(zx, fz);
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(d, 120);
  }

  render(dt = 0.016) {
    if (this.high && this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}

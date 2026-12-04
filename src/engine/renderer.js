// Scene setup: sky dome, sun and shadows, fog, drifting blocky clouds, a sea
// of clouds far below and a few distant islands for depth.
import * as THREE from 'three';

const THEMES = {
  day: {
    top: 0x3a86ff, horizon: 0xc4e6ff, bottom: 0xeaf6ff, fog: 0xc4e6ff,
    hemiSky: 0xdcefff, hemiGround: 0x9c8a66, hemi: 1.9,
    sun: 2.6, sunColor: 0xfff0d4, sunDir: [0.45, 0.8, 0.35], stars: 0,
    cloud: 0xffffff, sea: 0xffffff, fogNear: 70, fogFar: 300,
  },
  sunset: {
    top: 0x5b6cff, horizon: 0xffc6a0, bottom: 0xffe7d4, fog: 0xffc9a8,
    hemiSky: 0xffe0cc, hemiGround: 0x8a6a5a, hemi: 1.6,
    sun: 2.3, sunColor: 0xffc890, sunDir: [-0.6, 0.45, 0.4], stars: 0,
    cloud: 0xffeee4, sea: 0xffe4d4, fogNear: 70, fogFar: 300,
  },
  night: {
    top: 0x060a22, horizon: 0x25265a, bottom: 0x10112a, fog: 0x1c1d48,
    hemiSky: 0x5d6fb0, hemiGround: 0x1b1b30, hemi: 0.6,
    sun: 0.45, sunColor: 0x9fb6ff, sunDir: [-0.35, 0.85, -0.3], stars: 1,
    cloud: 0x4a4f86, sea: 0x2c2f66, fogNear: 40, fogFar: 220,
  },
};

const srgbVec = (hex) => {
  const c = new THREE.Color().setHex(hex, THREE.SRGBColorSpace);
  const out = new THREE.Color();
  c.getRGB(out, THREE.SRGBColorSpace);
  return new THREE.Vector3(out.r, out.g, out.b);
};

export class Renderer {
  constructor(container) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    this.maxPixelRatio = 2;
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

    this.buildSky();
    this.buildLights();
    this.buildClouds();
    this.buildCloudSea();
    this.buildDistantIslands();
    this.setTheme('day');

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setQuality(high) {
    this.renderer.shadowMap.enabled = high;
    this.sun.castShadow = high;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? this.maxPixelRatio : 1));
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }

  buildSky() {
    this.skyUniforms = {
      uTop: { value: new THREE.Vector3() },
      uHorizon: { value: new THREE.Vector3() },
      uBottom: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Vector3(1, 1, 1) },
      uStars: { value: 0 },
      uTime: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      // Colours are written as sRGB so the horizon matches the fog exactly.
      fragmentShader: /* glsl */ `
        uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom;
        uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uStars; uniform float uTime;
        varying vec3 vDir;
        float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        void main() {
          vec3 d = normalize(vDir);
          float y = d.y;
          vec3 col = y > 0.0 ? mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.55))
                             : mix(uHorizon, uBottom, pow(clamp(-y, 0.0, 1.0), 0.45));
          float s = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(s, 900.0) * 1.6 + pow(s, 14.0) * 0.22);
          if (uStars > 0.0 && y > 0.0) {
            vec3 cell = floor(d * 220.0);
            float st = step(0.9965, h31(cell));
            float tw = 0.6 + 0.4 * sin(uTime * 2.0 + h31(cell + 7.0) * 30.0);
            col += vec3(st * tw * uStars * smoothstep(0.0, 0.25, y));
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), mat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xdcefff, 0x9c8a66, 1.9);
    this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 2.6));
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
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x707a88 });
    const N = 34, PER = 5;
    this.cloudMesh = new THREE.InstancedMesh(box, this.cloudMat, N * PER);
    this.cloudMesh.frustumCulled = false;
    this.clouds = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = 40 + rnd() * 220;
      const below = i % 4 === 0;
      const c = {
        x: Math.cos(ang) * dist, z: Math.sin(ang) * dist,
        y: below ? -18 - rnd() * 20 : 26 + rnd() * 36,
        speed: 0.6 + rnd() * 1.2,
        parts: [],
      };
      const w = 6 + rnd() * 10;
      for (let p = 0; p < PER; p++) {
        c.parts.push({
          ox: (rnd() - 0.5) * w, oy: (rnd() - 0.3) * 2.5, oz: (rnd() - 0.5) * w * 0.6,
          sx: 4 + rnd() * 7, sy: 2 + rnd() * 2.5, sz: 3 + rnd() * 5,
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
    const R = 280;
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
    g.fillStyle = 'rgba(255,255,255,0.0)';
    g.fillRect(0, 0, 256, 256);
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 18 + rnd() * 40;
      for (const ox of [-256, 0, 256])
        for (const oy of [-256, 0, 256]) {
          const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          grd.addColorStop(0, 'rgba(255,255,255,0.55)');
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
    this.scene.add(this.sea);
  }

  buildDistantIslands() {
    this.farIslands = new THREE.Group();
    const top = new THREE.MeshLambertMaterial({ color: 0x77c25a, flatShading: true });
    const rock = new THREE.MeshLambertMaterial({ color: 0x8b6b4e, flatShading: true });
    const leaf = new THREE.MeshLambertMaterial({ color: 0x3f9e4a, flatShading: true });
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const r = 6 + rnd() * 12;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 2.2, 7), top);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, r * 1.7, 7), rock);
      cone.rotation.x = Math.PI;
      cone.position.y = -1.1 - r * 0.85;
      g.add(cap, cone);
      const trees = 1 + Math.floor(rnd() * 4);
      for (let t = 0; t < trees; t++) {
        const tr = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), leaf);
        tr.position.set((rnd() - 0.5) * r, 2.6 + rnd(), (rnd() - 0.5) * r);
        g.add(tr);
      }
      const ang = (i / 9) * Math.PI * 2 + rnd() * 0.4;
      const dist = 170 + rnd() * 120;
      g.position.set(Math.cos(ang) * dist, -10 + rnd() * 50, Math.sin(ang) * dist);
      g.userData.bob = rnd() * 6;
      this.farIslands.add(g);
    }
    this.scene.add(this.farIslands);
  }

  setTheme(name) {
    const t = THEMES[name] || THEMES.day;
    this.themeName = name;
    this.skyUniforms.uTop.value.copy(srgbVec(t.top));
    this.skyUniforms.uHorizon.value.copy(srgbVec(t.horizon));
    this.skyUniforms.uBottom.value.copy(srgbVec(t.bottom));
    this.skyUniforms.uSunColor.value.copy(srgbVec(t.sunColor));
    this.skyUniforms.uStars.value = t.stars;
    this.sunDir.set(...t.sunDir).normalize();
    this.skyUniforms.uSunDir.value.copy(this.sunDir);
    this.scene.fog.color.setHex(t.fog);
    this.scene.fog.near = t.fogNear;
    this.scene.fog.far = t.fogFar;
    this.hemi.color.setHex(t.hemiSky);
    this.hemi.groundColor.setHex(t.hemiGround);
    this.hemi.intensity = t.hemi;
    this.sun.color.setHex(t.sunColor);
    this.sun.intensity = t.sun;
    this.cloudMat.color.setHex(t.cloud);
    this.cloudMat.emissive.setHex(name === 'night' ? 0x101225 : 0x707a88);
    this.seaMat.color.setHex(t.sea);
  }

  /** Centre the decorative scenery on an island. */
  setCenter(x, y, z, seaDepth = 40) {
    this.center.set(x, y, z);
    this.sea.position.set(x, y - seaDepth, z);
    this.farIslands.position.set(x, y, z);
  }

  update(dt, focus) {
    this.time += dt;
    this.skyUniforms.uTime.value = this.time;
    this.sky.position.copy(this.camera.position);
    this.updateClouds(dt);
    this.seaTex.offset.x += dt * 0.004;
    this.seaTex.offset.y += dt * 0.002;
    for (const g of this.farIslands.children) g.position.y += Math.sin(this.time * 0.3 + g.userData.bob) * 0.004;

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

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

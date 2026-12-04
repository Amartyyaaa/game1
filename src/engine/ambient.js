// Atmosphere: little particles that drift around the camera. Pollen on sunny
// days, warm motes at sunset, glowing fireflies at night, rain in a storm.
import * as THREE from 'three';

const N = 220;
const BOX = 34; // size of the box of air around the camera they live in

const MODES = {
  day: { color: [1.0, 0.97, 0.85], size: 0.07, glow: 0.35, count: 90, blink: 0, fall: 0.05, drift: 0.35 },
  sunset: { color: [1.0, 0.72, 0.4], size: 0.08, glow: 0.7, count: 120, blink: 0, fall: 0.02, drift: 0.3 },
  night: { color: [0.75, 1.0, 0.45], size: 0.13, glow: 2.6, count: 140, blink: 1, fall: 0, drift: 0.5 },
  storm: { color: [0.75, 0.82, 0.95], size: 0.05, glow: 0.4, count: 220, blink: 0, fall: 16, drift: 0.2 },
  acid: { color: [0.6, 1.0, 0.3], size: 0.07, glow: 0.9, count: 220, blink: 0, fall: 13, drift: 0.2 },
  off: { color: [1, 1, 1], size: 0, glow: 0, count: 0, blink: 0, fall: 0, drift: 0 },
};

export class Ambient {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.pos[i * 3] = Math.random() * BOX;
      this.pos[i * 3 + 1] = Math.random() * BOX * 0.6;
      this.pos[i * 3 + 2] = Math.random() * BOX;
      seed[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.uniforms = {
      uTime: { value: 0 },
      uOrigin: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Vector3(1, 1, 1) },
      uSize: { value: 0.1 },
      uGlow: { value: 1 },
      uBlink: { value: 0 },
      uFall: { value: 0 },
      uDrift: { value: 0.3 },
      uCount: { value: N },
      uScale: { value: 600 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime, uSize, uFall, uDrift, uCount, uScale, uBlink;
        uniform vec3 uOrigin;
        varying float vAlpha;
        void main() {
          float box = ${BOX.toFixed(1)};
          vec3 p = position;
          p.x += sin(uTime * 0.4 + aSeed * 40.0) * 2.0 * uDrift + uTime * 0.25 * uDrift;
          p.z += cos(uTime * 0.33 + aSeed * 23.0) * 2.0 * uDrift;
          p.y += sin(uTime * 0.5 + aSeed * 17.0) * 1.2 * uDrift - uTime * uFall * (0.8 + aSeed * 0.4);
          // wrap the particle into the box around the camera
          vec3 rel = mod(p - uOrigin + box * 0.5, vec3(box, box * 0.6, box)) - vec3(box * 0.5, box * 0.3, box * 0.5);
          vec4 mv = modelViewMatrix * vec4(uOrigin + rel, 1.0);
          gl_Position = projectionMatrix * mv;
          float on = step(aSeed * ${N.toFixed(1)}, uCount);
          float tw = uBlink > 0.5 ? smoothstep(0.2, 1.0, sin(uTime * (1.3 + aSeed * 2.0) + aSeed * 60.0)) : 1.0;
          float edge = 1.0 - smoothstep(box * 0.32, box * 0.5, length(rel));
          vAlpha = on * tw * edge;
          gl_PointSize = uSize * uScale / max(0.5, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uGlow;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor * uGlow * a, a);
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    this.setMode('day');
  }

  setMode(name) {
    const m = MODES[name] || MODES.day;
    this.mode = name;
    const u = this.uniforms;
    u.uColor.value.set(...m.color);
    u.uSize.value = m.size;
    u.uGlow.value = m.glow;
    u.uBlink.value = m.blink;
    u.uFall.value = m.fall;
    u.uDrift.value = m.drift;
    u.uCount.value = m.count;
    this.points.visible = m.count > 0;
  }

  update(dt, cameraPos, viewportHeight) {
    const u = this.uniforms;
    u.uTime.value += dt;
    u.uOrigin.value.copy(cameraPos);
    u.uScale.value = viewportHeight * 0.9;
  }
}

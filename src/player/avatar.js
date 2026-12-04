// The blocky player character: built from boxes, animated procedurally,
// dressed with cosmetics (face, hair, hat, back item, colours).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeTextSprite, disposeSprite } from '../engine/sprites.js';
import { DEFAULT_LOOK, sanitizeLook } from '../game/cosmetics.js';

// smooth, toy-like body parts with softly rounded edges
const G = {
  pants: new RoundedBoxGeometry(0.26, 0.46, 0.28, 2, 0.05),
  shoe: new RoundedBoxGeometry(0.28, 0.14, 0.32, 2, 0.05),
  torso: new RoundedBoxGeometry(0.62, 0.6, 0.36, 3, 0.08),
  sleeve: new RoundedBoxGeometry(0.2, 0.44, 0.24, 2, 0.06),
  hand: new RoundedBoxGeometry(0.2, 0.14, 0.24, 2, 0.05),
  head: new RoundedBoxGeometry(0.62, 0.58, 0.58, 3, 0.09),
};
const SHOE_MAT = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.6 });

/** Plastic-like material; `shininess` > 50 makes it glossy, `metal` makes it metallic. */
const phong = (color, extra = {}) => {
  const { shininess = 22, specular, metal = 0, ...rest } = extra;
  return new THREE.MeshStandardMaterial({ color, roughness: shininess > 50 ? 0.25 : 0.55, metalness: metal, ...rest });
};
const lerp = (a, b, k) => a + (b - a) * k;

// ---------------------------------------------------------------- faces
function drawFace(g, face, skin) {
  const ink = '#2a1d1a';
  g.fillStyle = skin;
  g.fillRect(0, 0, 128, 128);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const fill = (c) => (g.fillStyle = c);
  const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const eye = (x, y, w = 11, h = 17) => {
    fill(ink);
    g.beginPath();
    g.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    g.fill();
    fill('#fff');
    circle(x - 2, y - 4, 2.7);
  };
  const cheeks = () => { fill('rgba(255,105,105,0.32)'); circle(28, 80, 9); circle(100, 80, 9); };
  const arc = (x, y, r, a0, a1, w = 5) => {
    g.strokeStyle = ink; g.lineWidth = w;
    g.beginPath(); g.arc(x, y, r, a0 * Math.PI, a1 * Math.PI); g.stroke();
  };
  const line = (x0, y0, x1, y1, w = 5, c = ink) => {
    g.strokeStyle = c; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  };
  switch (face) {
    case 'grin':
      arc(44, 66, 9, 1.15, 1.85);
      arc(84, 66, 9, 1.15, 1.85);
      fill('#7a1f2b');
      g.beginPath(); g.moveTo(46, 78); g.quadraticCurveTo(64, 106, 82, 78); g.closePath(); g.fill();
      fill('#fff'); g.fillRect(50, 78, 28, 5);
      cheeks();
      break;
    case 'wink':
      eye(44, 60);
      arc(84, 64, 8, 1.1, 1.9);
      arc(64, 76, 14, 0.2, 0.8);
      cheeks();
      break;
    case 'wow':
      fill('#fff'); circle(44, 60, 12); circle(84, 60, 12);
      fill(ink); circle(45, 61, 6); circle(85, 61, 6);
      fill('#7a1f2b'); circle(64, 88, 7);
      break;
    case 'sleepy':
      arc(44, 58, 9, 0.1, 0.9);
      arc(84, 58, 9, 0.1, 0.9);
      line(56, 86, 72, 86, 4);
      g.fillStyle = '#5b7bd5'; g.font = '700 18px sans-serif'; g.fillText('z', 102, 34); g.font = '700 13px sans-serif'; g.fillText('z', 113, 22);
      break;
    case 'determined':
      line(32, 44, 54, 52, 6);
      line(96, 44, 74, 52, 6);
      fill(ink); circle(44, 62, 6); circle(84, 62, 6);
      line(52, 88, 76, 86, 5);
      break;
    case 'cat':
      eye(44, 58, 10, 16);
      eye(84, 58, 10, 16);
      fill('#ff8fa3');
      g.beginPath(); g.moveTo(58, 72); g.lineTo(70, 72); g.lineTo(64, 78); g.closePath(); g.fill();
      arc(58, 80, 6, 0, 1, 4);
      arc(70, 80, 6, 0, 1, 4);
      line(14, 74, 36, 78, 3); line(14, 86, 36, 84, 3);
      line(114, 74, 92, 78, 3); line(114, 86, 92, 84, 3);
      break;
    case 'cool':
      fill('#11131a');
      g.beginPath(); g.roundRect(26, 48, 34, 22, 7); g.fill();
      g.beginPath(); g.roundRect(68, 48, 34, 22, 7); g.fill();
      line(58, 54, 70, 54, 5, '#11131a');
      line(32, 54, 40, 54, 3, 'rgba(255,255,255,0.8)');
      line(74, 54, 82, 54, 3, 'rgba(255,255,255,0.8)');
      g.strokeStyle = ink; g.lineWidth = 5;
      g.beginPath(); g.moveTo(52, 88); g.quadraticCurveTo(68, 94, 80, 82); g.stroke();
      break;
    case 'robot':
      g.shadowColor = '#22d3ee'; g.shadowBlur = 12;
      fill('#22d3ee');
      g.fillRect(30, 50, 26, 14);
      g.fillRect(72, 50, 26, 14);
      g.shadowBlur = 0;
      fill('#1f2937'); g.fillRect(42, 80, 44, 16);
      fill('#94a3b8'); for (let i = 0; i < 4; i++) g.fillRect(48 + i * 10, 83, 4, 10);
      break;
    case 'happy':
    default:
      eye(44, 60);
      eye(84, 60);
      arc(64, 76, 14, 0.2, 0.8);
      cheeks();
  }
}

// ------------------------------------------------------------- the avatar
export class Avatar {
  constructor(look = DEFAULT_LOOK) {
    this.root = new THREE.Group();
    this.root.name = 'avatar';
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.t = Math.random() * 10;
    this.phase = 0;
    this.squash = 0;
    this.squashV = 0;
    this.extras = [];
    this.spinners = [];
    this.swingT = 0;
    this.swingDur = 0.32;

    this.skinMat = phong(0xffffff);
    this.shirtMat = phong(0xffffff);
    this.pantsMat = phong(0xffffff);
    this.hairMat = phong(0xffffff);

    this.faceCanvas = document.createElement('canvas');
    this.faceCanvas.width = this.faceCanvas.height = 128;
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;
    this.faceMat = phong(0xffffff, { map: this.faceTex });

    const mk = (geo, mat, x, y, z, parent) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    // legs pivot at the hips
    this.legL = new THREE.Group(); this.legL.position.set(-0.15, 0.6, 0);
    this.legR = new THREE.Group(); this.legR.position.set(0.15, 0.6, 0);
    for (const leg of [this.legL, this.legR]) {
      mk(G.pants, this.pantsMat, 0, -0.23, 0, leg);
      mk(G.shoe, SHOE_MAT, 0, -0.53, 0.02, leg);
      this.body.add(leg);
    }
    this.torso = mk(G.torso, this.shirtMat, 0, 0.9, 0, this.body);
    // arms pivot at the shoulders
    this.armL = new THREE.Group(); this.armL.position.set(-0.42, 1.14, 0);
    this.armR = new THREE.Group(); this.armR.position.set(0.42, 1.14, 0);
    for (const arm of [this.armL, this.armR]) {
      mk(G.sleeve, this.shirtMat, 0, -0.16, 0, arm);
      mk(G.hand, this.skinMat, 0, -0.45, 0, arm);
      this.body.add(arm);
    }
    this.head = new THREE.Group();
    this.head.position.set(0, 1.2, 0);
    const headMats = [this.skinMat, this.skinMat, this.skinMat, this.skinMat, this.faceMat, this.skinMat];
    mk(G.head, headMats, 0, 0.29, 0, this.head);
    this.body.add(this.head);
    this.backAnchor = new THREE.Group();
    this.body.add(this.backAnchor);

    this.setLook(look);
  }

  setLook(look) {
    this.look = sanitizeLook(look);
    const L = this.look;
    this.skinMat.color.set(L.skin);
    this.shirtMat.color.set(L.shirt);
    this.pantsMat.color.set(L.pants);
    this.hairMat.color.set(L.hairColor);
    drawFace(this.faceCanvas.getContext('2d'), L.face, L.skin);
    this.faceTex.needsUpdate = true;
    this.buildExtras();
  }

  clearExtras() {
    for (const e of this.extras) {
      e.removeFromParent();
      e.traverse((o) => {
        if (o.isMesh) {
          o.geometry.dispose();
          if (o.material !== this.hairMat && o.material !== this.skinMat) o.material.dispose?.();
        }
      });
    }
    this.extras = [];
    this.spinners = [];
    this.cape = this.wings = this.flames = this.halo = this.antenna = null;
  }

  add(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  group(parent, x = 0, y = 0, z = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    this.extras.push(g);
    return g;
  }

  buildExtras() {
    this.clearExtras();
    const L = this.look;
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const H = this.head; // head-local: top of head at y = 0.58, face at z = +0.29

    // hair
    if (L.hair !== 'none') {
      const g = this.group(H);
      const m = this.hairMat;
      this.add(g, B(0.66, 0.1, 0.62), m, 0, 0.61, -0.01);
      if (L.hair === 'short' || L.hair === 'spiky' || L.hair === 'bun') {
        this.add(g, B(0.66, 0.3, 0.08), m, 0, 0.44, -0.3);
        this.add(g, B(0.66, 0.08, 0.06), m, 0, 0.54, 0.3);
      }
      if (L.hair === 'spiky') {
        for (let i = 0; i < 5; i++) this.add(g, B(0.15, 0.15, 0.15), m, -0.24 + i * 0.12, 0.7, -0.05 + (i % 2) * 0.1, 0.6, 0.7, 0);
      }
      if (L.hair === 'bob' || L.hair === 'long') {
        this.add(g, B(0.06, 0.4, 0.6), m, -0.33, 0.37, 0);
        this.add(g, B(0.06, 0.4, 0.6), m, 0.33, 0.37, 0);
        this.add(g, B(0.66, L.hair === 'long' ? 0.78 : 0.42, 0.08), m, 0, L.hair === 'long' ? 0.21 : 0.36, -0.31);
        this.add(g, B(0.66, 0.1, 0.06), m, 0, 0.53, 0.3);
      }
      if (L.hair === 'bun') this.add(g, B(0.24, 0.24, 0.24), m, 0, 0.72, -0.24, 0.3, 0.4, 0);
    }

    // hats
    const hat = this.group(H, 0, 0.58, 0);
    switch (L.hat) {
      case 'cap': {
        const m = phong(0xef4444);
        this.add(hat, B(0.68, 0.2, 0.64), m, 0, 0.08, -0.01);
        this.add(hat, B(0.62, 0.05, 0.32), m, 0, 0.0, 0.44);
        break;
      }
      case 'beanie': {
        const m = phong(0x2563eb);
        this.add(hat, B(0.7, 0.24, 0.66), m, 0, 0.1, 0);
        this.add(hat, B(0.72, 0.08, 0.68), phong(0xf1f5f9), 0, 0.0, 0);
        this.add(hat, B(0.16, 0.16, 0.16), phong(0xf1f5f9), 0, 0.28, 0);
        break;
      }
      case 'party': {
        this.add(hat, new THREE.ConeGeometry(0.22, 0.5, 14), phong(0xec4899), 0.04, 0.25, 0, 0, 0, -0.12);
        this.add(hat, new THREE.SphereGeometry(0.07, 10, 8), phong(0xfacc15), 0.07, 0.52, 0);
        break;
      }
      case 'antenna': {
        this.antenna = this.group(hat);
        this.add(this.antenna, new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6), phong(0x94a3b8), 0, 0.18, 0);
        this.add(this.antenna, new THREE.SphereGeometry(0.08, 12, 8), phong(0xef4444, { emissive: 0x551111 }), 0, 0.4, 0);
        break;
      }
      case 'cat': {
        const m = this.hairMat;
        this.add(hat, new THREE.ConeGeometry(0.12, 0.24, 4), m, -0.2, 0.1, 0, 0, Math.PI / 4, 0.15);
        this.add(hat, new THREE.ConeGeometry(0.12, 0.24, 4), m, 0.2, 0.1, 0, 0, Math.PI / 4, -0.15);
        break;
      }
      case 'tophat': {
        const m = phong(0x1f2330);
        this.add(hat, new THREE.CylinderGeometry(0.24, 0.24, 0.42, 16), m, 0, 0.23, 0);
        this.add(hat, new THREE.CylinderGeometry(0.4, 0.4, 0.04, 20), m, 0, 0.03, 0);
        this.add(hat, new THREE.CylinderGeometry(0.245, 0.245, 0.08, 16), phong(0xdc2626), 0, 0.09, 0);
        break;
      }
      case 'horns': {
        const m = phong(0xf3ead6);
        this.add(hat, new THREE.ConeGeometry(0.08, 0.32, 8), m, -0.36, -0.06, 0, 0, 0, 0.9);
        this.add(hat, new THREE.ConeGeometry(0.08, 0.32, 8), m, 0.36, -0.06, 0, 0, 0, -0.9);
        break;
      }
      case 'wizard': {
        const m = phong(0x6d28d9);
        this.add(hat, new THREE.ConeGeometry(0.34, 0.78, 16), m, 0, 0.4, -0.02, -0.12, 0, 0);
        this.add(hat, new THREE.CylinderGeometry(0.48, 0.48, 0.04, 20), m, 0, 0.02, 0);
        this.add(hat, new THREE.OctahedronGeometry(0.07), phong(0xfacc15, { emissive: 0x553300 }), 0.13, 0.34, 0.21);
        break;
      }
      case 'propeller': {
        this.add(hat, new THREE.SphereGeometry(0.34, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), phong(0x3b82f6), 0, -0.04, 0);
        this.add(hat, new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6), phong(0x94a3b8), 0, 0.33, 0);
        const spin = this.group(hat, 0, 0.4, 0);
        this.add(spin, B(0.72, 0.02, 0.09), phong(0xef4444), 0, 0, 0);
        this.add(spin, B(0.09, 0.02, 0.72), phong(0xfacc15), 0, 0, 0);
        this.spinners.push(spin);
        break;
      }
      case 'crown': {
        const m = phong(0xfbbf24, { emissive: 0x3d2a00, shininess: 80, metal: 0.8 });
        this.add(hat, new THREE.CylinderGeometry(0.3, 0.3, 0.14, 16, 1, true), m, 0, 0.07, 0);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          this.add(hat, new THREE.ConeGeometry(0.06, 0.16, 6), m, Math.sin(a) * 0.28, 0.22, Math.cos(a) * 0.28);
        }
        this.add(hat, new THREE.OctahedronGeometry(0.06), phong(0xef4444, { emissive: 0x440000 }), 0, 0.08, 0.31);
        break;
      }
      case 'halo': {
        this.halo = this.group(hat, 0, 0.3, 0);
        const m = new THREE.MeshBasicMaterial({ color: 0xfff1a8 });
        const torus = this.add(this.halo, new THREE.TorusGeometry(0.26, 0.04, 8, 28), m, 0, 0, 0, Math.PI / 2, 0, 0);
        torus.castShadow = false;
        break;
      }
      default:
        break;
    }

    // back items (body-local: torso back at z = -0.18)
    const back = this.group(this.backAnchor);
    switch (L.back) {
      case 'backpack': {
        this.add(back, B(0.46, 0.5, 0.2), phong(0xf97316), 0, 0.88, -0.28);
        this.add(back, B(0.44, 0.16, 0.22), phong(0xc2410c), 0, 1.06, -0.29);
        break;
      }
      case 'cape': {
        this.cape = this.group(back, 0, 1.18, -0.19);
        this.add(this.cape, B(0.6, 0.92, 0.04), phong(0xdc2626, { side: THREE.DoubleSide }), 0, -0.46, -0.02);
        break;
      }
      case 'jetpack': {
        const m = phong(0x94a3b8, { shininess: 60, metal: 0.6 });
        const tip = phong(0xef4444);
        for (const x of [-0.13, 0.13]) {
          this.add(back, new THREE.CylinderGeometry(0.1, 0.1, 0.48, 12), m, x, 0.9, -0.31);
          this.add(back, new THREE.ConeGeometry(0.1, 0.14, 12), tip, x, 1.2, -0.31);
        }
        this.flames = this.group(back);
        const fm = new THREE.MeshBasicMaterial({ color: 0xffa62b, transparent: true, opacity: 0.85 });
        for (const x of [-0.13, 0.13]) {
          const f = this.add(this.flames, new THREE.ConeGeometry(0.08, 0.32, 10), fm, x, 0.5, -0.31, Math.PI, 0, 0);
          f.castShadow = false;
        }
        break;
      }
      case 'wings': {
        this.wings = [];
        const m = phong(0xffffff, { side: THREE.DoubleSide, emissive: 0x222222 });
        for (const s of [-1, 1]) {
          const pivot = this.group(back, s * 0.1, 1.02, -0.22);
          this.add(pivot, B(0.7, 0.34, 0.03), m, s * 0.36, 0.05, 0);
          this.add(pivot, B(0.5, 0.2, 0.03), m, s * 0.3, -0.2, 0);
          pivot.userData.side = s;
          this.wings.push(pivot);
        }
        break;
      }
      default:
        break;
    }
  }

  setName(name) {
    disposeSprite(this.nameTag);
    this.nameTag = null;
    if (!name) return;
    this.nameTag = makeTextSprite(name, { height: 0.3, px: 40 });
    this.nameTag.position.set(0, 2.02, 0);
    this.root.add(this.nameTag);
  }

  say(text) {
    disposeSprite(this.bubble);
    this.bubble = makeTextSprite(text, { height: 0.26, px: 38, bg: 'rgba(255,255,255,0.95)', color: '#1d2433', maxWidth: 460, tail: true });
    this.bubble.position.set(0, this.nameTag ? 2.4 : 2.05, 0);
    this.root.add(this.bubble);
    this.bubbleTime = 6;
  }

  landed(fallSpeed) {
    this.squashV -= Math.min(4, fallSpeed * 0.18);
  }

  /** Swing the right arm (bop, mine, cast). */
  swing(dur = 0.32) {
    this.swingT = this.swingDur = dur;
  }

  /**
   * st: { speed, grounded, vy, gliding, climbing, flying, emote }
   */
  animate(dt, st) {
    this.t += dt;
    const t = this.t;
    const k = 1 - Math.exp(-dt * 14);
    const sp = Math.min(1, st.speed / 6.5);
    let legL = 0, legR = 0, armLx = 0, armRx = 0, armLz = 0.06, armRz = -0.06, bob = 0, lean = 0, headX = 0;

    if (st.grounded && st.speed > 0.3) this.phase += dt * (3.5 + st.speed * 1.4);

    if (this.swingT > 0) this.swingT = Math.max(0, this.swingT - dt);
    if (st.swimming) {
      const c = Math.sin(t * 6);
      armLx = -1.6 + c * 1.2; armRx = -1.6 - c * 1.2;
      armLz = 0.5; armRz = -0.5;
      legL = 0.3 + c * 0.5; legR = 0.3 - c * 0.5;
      lean = 0.35 + sp * 0.5;
      bob = Math.sin(t * 3) * 0.05;
    } else if (st.flying) {
      legL = legR = 0.2;
      armLx = armRx = 0.45;
      armLz = 0.25; armRz = -0.25;
      lean = 0.18 * sp;
      bob = Math.sin(t * 2.5) * 0.04;
    } else if (st.climbing) {
      const c = Math.sin(t * 9) * 0.5;
      armLx = -2.7 + c; armRx = -2.7 - c;
      legL = 0.4 + c * 0.6; legR = 0.4 - c * 0.6;
    } else if (st.gliding) {
      armLz = 1.45; armRz = -1.45;
      legL = legR = 0.35;
      lean = 0.35;
      bob = Math.sin(t * 3) * 0.03;
    } else if (!st.grounded) {
      if (st.vy > 0) { armLx = -2.5; armRx = -2.3; legL = -0.6; legR = 0.35; }
      else { armLx = armRx = -0.5; armLz = 0.7; armRz = -0.7; legL = 0.3; legR = -0.2; }
    } else if (st.speed > 0.3) {
      const s = Math.sin(this.phase);
      legL = s * 0.95 * sp;
      legR = -legL;
      armLx = -legL * 0.85;
      armRx = legL * 0.85;
      bob = Math.abs(Math.cos(this.phase)) * 0.07 * sp;
      lean = 0.08 * sp;
    } else {
      bob = Math.sin(t * 2.2) * 0.012;
      armLz = 0.06 + Math.sin(t * 2.2) * 0.02;
      armRz = -armLz;
      headX = Math.sin(t * 0.7) * 0.05;
      if (st.emote === 'wave') {
        armRz = -2.7 + Math.sin(t * 10) * 0.35;
      } else if (st.emote === 'dance') {
        const d = Math.sin(t * 8);
        armLx = -2.6 + d; armRx = -2.6 - d;
        legL = d * 0.3; legR = -d * 0.3;
        bob = Math.abs(d) * 0.12;
        this.body.rotation.y = Math.sin(t * 4) * 0.5;
      } else if (st.emote === 'cheer') {
        armLx = armRx = -2.9;
        armLz = 0.3; armRz = -0.3;
        bob = Math.abs(Math.sin(t * 9)) * 0.22;
      } else if (st.emote === 'sit') {
        legL = legR = -1.5;
        armLx = armRx = -0.4;
        bob = -0.46;
      }
    }
    if (st.emote !== 'dance') this.body.rotation.y *= 1 - k;
    // an action swing (bop, pickaxe, fishing cast) overrides the right arm
    if (this.swingT > 0) {
      const f = this.swingT / this.swingDur;
      armRx = f > 0.55 ? -2.6 : -2.6 + (0.55 - f) / 0.55 * 3.4;
      armRz = -0.15;
    }

    this.legL.rotation.x = lerp(this.legL.rotation.x, legL, k);
    this.legR.rotation.x = lerp(this.legR.rotation.x, legR, k);
    this.armL.rotation.x = lerp(this.armL.rotation.x, armLx, k);
    this.armR.rotation.x = lerp(this.armR.rotation.x, armRx, k);
    this.armL.rotation.z = lerp(this.armL.rotation.z, armLz, k);
    this.armR.rotation.z = lerp(this.armR.rotation.z, armRz, k);
    this.head.rotation.x = lerp(this.head.rotation.x, headX, k);
    this.body.rotation.x = lerp(this.body.rotation.x, lean, k);

    // squash & stretch spring
    this.squashV += (-this.squash * 180 - this.squashV * 14) * dt;
    this.squash += this.squashV * dt;
    const sq = Math.max(-0.3, Math.min(0.3, this.squash));
    this.body.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
    this.body.position.y = lerp(this.body.position.y, bob, k);

    // accessories
    for (const s of this.spinners) s.rotation.y += dt * (st.grounded ? 3 : 22);
    if (this.cape) {
      const lift = 0.08 + sp * 0.85 + (!st.grounded ? 0.5 : 0) + (st.gliding || st.flying ? 0.4 : 0);
      this.cape.rotation.x = lerp(this.cape.rotation.x, Math.min(1.4, lift) + Math.sin(t * 11) * 0.06 * (sp + 0.2), k);
    }
    if (this.wings) {
      const flap = !st.grounded || st.flying ? Math.sin(t * (st.gliding ? 6 : 14)) * 0.5 : Math.sin(t * 2) * 0.05;
      for (const w of this.wings) w.rotation.y = w.userData.side * (-0.45 + flap);
    }
    if (this.flames) {
      const on = !st.grounded && (st.vy > 0.5 || st.flying || st.gliding);
      this.flames.visible = on;
      if (on) this.flames.scale.y = 0.8 + Math.random() * 0.5;
    }
    if (this.halo) this.halo.position.y = 0.3 + Math.sin(t * 2) * 0.04;
    if (this.antenna) this.antenna.rotation.z = Math.sin(t * 5) * 0.12 * (sp + 0.3);

    if (this.bubble) {
      this.bubbleTime -= dt;
      if (this.bubbleTime <= 0) {
        disposeSprite(this.bubble);
        this.bubble = null;
      }
    }
  }

  dispose() {
    this.clearExtras();
    disposeSprite(this.nameTag);
    disposeSprite(this.bubble);
    this.faceTex.dispose();
    for (const m of [this.skinMat, this.shirtMat, this.pantsMat, this.hairMat, this.faceMat]) m.dispose();
    this.root.removeFromParent();
  }
}

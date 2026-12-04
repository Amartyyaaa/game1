// Third-person orbit camera. Drag (or move the mouse while locked) to turn,
// wheel / pinch to zoom. It slides forward instead of clipping into walls,
// and zooming all the way in switches to first person.
import * as THREE from 'three';
import { raycast } from '../world/raycast.js';
import { OPAQUE } from '../world/blocks.js';

export class OrbitCamera {
  constructor(camera) {
    this.camera = camera;
    this.yaw = Math.PI;      // 0 = looking towards -Z
    this.pitch = -0.32;      // negative = looking down
    this.dist = 9;
    this.wantDist = 9;
    this.minDist = 0;
    this.maxDist = 22;
    this.sensitivity = 1;
    this.target = new THREE.Vector3();
    this.smoothTarget = new THREE.Vector3();
    this.firstPerson = false;
    this._dir = new THREE.Vector3();
    this.shake = 0;
  }

  /** Unit vector the camera looks along. */
  forward(out = this._dir) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  handleInput(input, allowZoom = true) {
    const look = input.consumeLook();
    const s = 0.0042 * this.sensitivity;
    this.yaw -= look.dx * s;
    this.pitch -= look.dy * s;
    this.pitch = Math.max(-1.45, Math.min(1.2, this.pitch));
    if (allowZoom) {
      const w = input.consumeWheel();
      if (w) {
        this.wantDist = Math.max(this.minDist, Math.min(this.maxDist, this.wantDist * Math.pow(1.15, w)));
        if (this.wantDist < 1.2 && w > 0) this.wantDist = 1.6; // leave first person smoothly
        if (this.wantDist < 1.2) this.wantDist = 0;
      }
    }
    // keyboard turning (Q/E or , .) for people without a mouse
    if (input.isDown('KeyQ') || input.isDown('Comma')) this.yaw += 0.035;
    if (input.isDown('KeyE') || input.isDown('Period')) this.yaw -= 0.035;
  }

  snapTo(pos) {
    this.target.copy(pos);
    this.smoothTarget.copy(pos);
  }

  update(dt, headPos, world) {
    this.target.copy(headPos);
    // smooth follow, but never lag far behind fast movement
    const k = 1 - Math.exp(-dt * 18);
    this.smoothTarget.lerp(this.target, k);
    if (this.smoothTarget.distanceTo(this.target) > 3) this.smoothTarget.copy(this.target);
    this.dist += (this.wantDist - this.dist) * (1 - Math.exp(-dt * 12));
    this.firstPerson = this.dist < 0.6;

    const f = this.forward();
    const t = this.smoothTarget;
    let d = this.dist;
    if (!this.firstPerson && world) {
      const hit = raycast(world, t.x, t.y, t.z, -f.x, -f.y, -f.z, d + 0.3, (id) => OPAQUE[id] === 1);
      if (hit) d = Math.max(0.4, hit.t - 0.3);
    }
    this.camera.position.set(t.x - f.x * d, t.y - f.y * d, t.z - f.z * d);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.5);
      const s = this.shake * 0.25;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }
    this.camera.lookAt(t.x + f.x, t.y + f.y, t.z + f.z);
  }
}

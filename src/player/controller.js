// Turns input into movement: running, jumping (with coyote time and jump
// buffering so it feels fair), double jump, gliding, climbing, flying in
// build mode, and the physical side of smart blocks (bounce, boost, ice,
// conveyors), swimming in water, and knockback / wind for the minigames.
import * as THREE from 'three';
import { Body, stepBody, supportCells } from './physics.js';
import { BLOCKS, WATER, solidNow } from '../world/blocks.js';

export const MOVE = {
  speed: 6.4,
  jump: 9.3,
  gravity: 30,
  accelGround: 16,
  accelAir: 5.5,
  accelIce: 1.5,
  conveyor: 3.4,
  flySpeed: 11,
};

const NORMAL_SIZE = { w: 0.6, h: 1.75 };
// what a frozen player "presses": nothing
const FROZEN_INPUT = { moveAxis: () => ({ x: 0, z: 0 }), jumpPressed: () => false, jumpHeld: () => false, downHeld: () => false, isDown: () => false };
const TINY_SIZE = { w: 0.34, h: 0.86 };

function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

export class PlayerController {
  constructor() {
    this.body = new Body(NORMAL_SIZE.w, NORMAL_SIZE.h);
    this.facing = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.jumps = 0;
    this.jumping = false;
    this.boostTime = 0;
    this.gliding = false;
    this.climbing = false;
    this.fly = false;
    this.noclip = false;
    this.support = 0;
    this.supportCell = null;
    this.mods = { speed: 1, gravity: 1, jump: 1, doubleJump: false, glider: false, tiny: false };
    this.events = [];
    this.moveInput = { x: 0, z: 0 };
    this.inWater = false;
    this.headUnder = false;
    this.stun = 0;                       // knocked back: hardly any control for a moment
    this.force = new THREE.Vector3();    // wind / updrafts, cleared every frame
    this.frozen = false;                 // minigames can hold a player still (countdowns)
  }

  /** Knock the body: add velocity and take away control for `stun` seconds. */
  impulse(vx, vy, vz, stun = 0.4) {
    const b = this.body;
    b.vel.x += vx;
    b.vel.z += vz;
    if (vy) {
      b.vel.y = Math.max(b.vel.y, 0) + vy;
      b.onGround = false;
    }
    this.stun = Math.max(this.stun, stun);
  }

  setMods(mods) {
    this.mods = { speed: 1, gravity: 1, jump: 1, doubleJump: false, glider: false, tiny: false, ...mods };
    const s = this.mods.tiny ? TINY_SIZE : NORMAL_SIZE;
    this.body.w = s.w;
    this.body.h = s.h;
  }

  teleport(x, y, z, facing = null) {
    this.body.pos.set(x, y, z);
    this.body.vel.set(0, 0, 0);
    this.body.onGround = false;
    this.boostTime = 0;
    this.jumps = 0;
    this.stun = 0;
    this.force.set(0, 0, 0);
    this.gliding = this.climbing = false;
    if (facing !== null) this.facing = facing;
  }

  get speed() {
    return Math.hypot(this.body.vel.x, this.body.vel.z);
  }

  update(dt, input, camYaw, world, time, firstPerson = false) {
    const b = this.body;
    if (this.frozen) input = FROZEN_INPUT;
    const ax = input.moveAxis();
    this.moveInput = ax;
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const mx = fx * ax.z + rx * ax.x;
    const mz = fz * ax.z + rz * ax.x;
    const moving = Math.hypot(mx, mz) > 0.05;

    if (firstPerson) this.facing = camYaw + Math.PI;
    else if (moving) this.facing = lerpAngle(this.facing, Math.atan2(mx, mz), 1 - Math.exp(-dt * 14));

    if (this.fly) return this.updateFly(dt, input, mx, mz, world, time);

    // water: are we in it, and is our head under?
    const px = Math.floor(b.pos.x), pz = Math.floor(b.pos.z);
    const feetW = WATER[world.get(px, Math.floor(b.pos.y + 0.15), pz)] === 1;
    const midW = WATER[world.get(px, Math.floor(b.pos.y + b.h * 0.5), pz)] === 1;
    this.headUnder = WATER[world.get(px, Math.floor(b.pos.y + b.h * 0.9), pz)] === 1;
    const wasIn = this.inWater;
    this.inWater = feetW || midW;
    if (this.inWater && !wasIn) {
      if (b.vel.y < -4) this.events.push({ type: 'splash', speed: -b.vel.y });
      b.vel.y *= 0.35;
      this.gliding = false;
    }

    const support = BLOCKS[this.support];
    const onIce = b.onGround && support?.slippery;
    const boost = this.boostTime > 0 ? 1.75 : 1;
    this.boostTime -= dt;
    const swim = this.inWater && !b.onGround;
    const maxSpeed = MOVE.speed * this.mods.speed * boost * (this.gliding ? 1.3 : 1) * (this.mods.tiny ? 0.85 : 1) * (this.inWater ? 0.62 : 1);
    let accel = b.onGround ? (onIce ? MOVE.accelIce : MOVE.accelGround) : swim ? 7 : MOVE.accelAir;
    if (this.stun > 0) accel *= 0.08;
    this.stun -= dt;
    const k = 1 - Math.exp(-accel * dt);
    b.vel.x += (mx * maxSpeed - b.vel.x) * k;
    b.vel.z += (mz * maxSpeed - b.vel.z) * k;
    b.vel.addScaledVector(this.force, dt);
    this.force.set(0, 0, 0);

    // vines: climb instead of falling
    this.climbing = b.forEachCell((x, y, z) => BLOCKS[world.get(x, y, z)]?.climb === true, 0.06, 0);

    // jumping
    const g = MOVE.gravity * this.mods.gravity;
    if (input.jumpPressed()) this.jumpBuffer = 0.14;
    else this.jumpBuffer -= dt;
    if (b.onGround) {
      this.coyote = 0.11;
      this.jumps = 0;
    } else this.coyote -= dt;

    if (this.climbing) {
      const up = input.jumpHeld() || ax.z > 0.3;
      const down = input.downHeld();
      b.vel.y = up ? 4.8 : down ? -4.8 : Math.max(b.vel.y - g * dt, -1.6);
      this.jumps = 0;
    } else if (this.inWater && !b.onGround) {
      // swimming: hold Jump to rise, Down to dive, otherwise sink slowly
      this.jumps = 0;
      this.gliding = false;
      const target = input.jumpHeld() ? 4.6 : input.downHeld() ? -4.5 : -1.8;
      b.vel.y += (target - b.vel.y) * (1 - Math.exp(-dt * (input.jumpHeld() || input.downHeld() ? 5 : 2.5)));
      // bobbing at the surface: a jump lifts you out onto the bank
      if (!midW && input.jumpPressed()) {
        b.vel.y = MOVE.jump * 0.85 * this.mods.jump;
        this.jumping = true;
        this.events.push({ type: 'jump' });
      }
    } else {
      if (this.jumpBuffer > 0 && (b.onGround || this.coyote > 0)) {
        b.vel.y = MOVE.jump * this.mods.jump;
        this.jumpBuffer = 0;
        this.coyote = 0;
        this.jumps = 1;
        this.jumping = true;
        this.events.push({ type: 'jump' });
      } else if (input.jumpPressed() && this.mods.doubleJump && !b.onGround && this.coyote <= 0 && this.jumps < 2) {
        b.vel.y = MOVE.jump * 0.95 * this.mods.jump;
        this.jumps = 2;
        this.jumpBuffer = 0;
        this.jumping = true;
        this.events.push({ type: 'doublejump' });
      }
      // let go early for a short hop
      if (this.jumping && !input.jumpHeld() && b.vel.y > 0) {
        b.vel.y *= 0.5;
        this.jumping = false;
      }
      b.vel.y -= g * dt;
      this.gliding = this.mods.glider && !b.onGround && b.vel.y < 0 && input.jumpHeld();
      if (this.gliding) b.vel.y = Math.max(b.vel.y, -2.3);
      b.vel.y = Math.max(b.vel.y, -48);
    }

    // conveyors carry you along
    let cx = 0, cz = 0;
    if (b.onGround && support?.conveyor) {
      cx = support.conveyor[0] * MOVE.conveyor;
      cz = support.conveyor[1] * MOVE.conveyor;
    }

    const solid = (x, y, z) => solidNow(world.get(x, y, z), time);
    const res = stepBody(b, dt, solid, cx, cz);

    // what are we standing on?
    this.support = 0;
    this.supportCell = null;
    if (b.onGround) {
      for (const c of supportCells(b, world)) {
        if (solidNow(c[3], time)) {
          this.support = c[3];
          this.supportCell = c;
          break;
        }
      }
    }
    if (res.landed) {
      this.jumping = false;
      this.events.push({ type: 'land', speed: res.fallSpeed });
    }
    const sdef = BLOCKS[this.support];
    if (sdef?.bounce) {
      b.vel.y = sdef.bounce * (this.mods.gravity < 1 ? 0.75 : 1);
      b.onGround = false;
      this.jumps = 1;
      this.jumping = false;
      this.events.push({ type: 'bounce' });
    }
    if (sdef?.boost) {
      if (this.boostTime <= 0) this.events.push({ type: 'boost' });
      this.boostTime = 0.9;
    }
    return res;
  }

  updateFly(dt, input, mx, mz, world, time) {
    const b = this.body;
    const fast = input.isDown('ControlLeft') || input.isDown('ControlRight');
    const sp = MOVE.flySpeed * (fast ? 2 : 1);
    const my = input.jumpHeld() ? 1 : input.downHeld() ? -1 : 0;
    const k = 1 - Math.exp(-dt * 10);
    b.vel.x += (mx * sp - b.vel.x) * k;
    b.vel.y += (my * sp - b.vel.y) * k;
    b.vel.z += (mz * sp - b.vel.z) * k;
    this.gliding = this.climbing = false;
    if (this.noclip) {
      b.pos.addScaledVector(b.vel, dt);
      b.onGround = false;
    } else {
      stepBody(b, dt, (x, y, z) => solidNow(world.get(x, y, z), time));
    }
    // keep builders inside a sensible box around the island
    b.pos.x = Math.max(-20, Math.min(world.sx + 20, b.pos.x));
    b.pos.z = Math.max(-20, Math.min(world.sz + 20, b.pos.z));
    b.pos.y = Math.max(-10, Math.min(world.sy + 30, b.pos.y));
    this.support = 0;
    return { landed: false };
  }

  animState(emote) {
    const b = this.body;
    return {
      speed: this.speed,
      grounded: b.onGround,
      vy: b.vel.y,
      gliding: this.gliding,
      climbing: this.climbing,
      flying: this.fly,
      swimming: this.inWater && !b.onGround,
      emote,
    };
  }
}

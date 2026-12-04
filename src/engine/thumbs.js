// Little pictures of each game for the Games panel: the island is built and
// rendered off-screen once, then kept for the rest of the visit. Pictures
// are made one at a time in the background so the panel opens instantly.
import * as THREE from 'three';
import { WorldMesh } from '../world/mesher.js';
import { THEMES } from './renderer.js';

const W = 384, H = 216;
const cache = new Map();
const waiting = new Map();
let queue = [];
let busy = false;

function skyTexture(t) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128);
  const hex = (v) => '#' + v.toString(16).padStart(6, '0');
  grd.addColorStop(0, hex(t.top));
  grd.addColorStop(0.75, hex(t.horizon));
  grd.addColorStop(1, hex(t.bottom));
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function render(renderer, game) {
  const made = game.make();
  const world = made.world;
  const themeName = made.theme || 'day';
  const t = THEMES[themeName] || THEMES.day;
  const scene = new THREE.Scene();
  scene.background = skyTexture(t);
  scene.environment = renderer.environmentFor(themeName, t);
  scene.environmentIntensity = t.env;
  scene.add(new THREE.HemisphereLight(t.hemiSky, t.hemiGround, t.hemi + 0.2));
  const sun = new THREE.DirectionalLight(t.sunColor, t.sun);
  sun.position.set(...t.sunDir);
  scene.add(sun);
  const mesh = new WorldMesh(world, scene);
  const { lo, hi } = world.verticalExtent();
  const cx = world.sx / 2, cz = world.sz / 2, cy = (lo + hi) / 2;
  const span = Math.max(world.sx, world.sz, (hi - lo) * 1.3);
  const cam = new THREE.PerspectiveCamera(42, W / H, 0.5, 2000);
  const dir = new THREE.Vector3(0.9, 0.75, 1.15).normalize();
  cam.position.set(cx, cy, cz).addScaledVector(dir, span * 1.05);
  cam.lookAt(cx, cy - span * 0.04, cz);
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const r = renderer.renderer;
  const prev = r.getRenderTarget();
  const shadows = r.shadowMap.enabled;
  r.shadowMap.enabled = false;
  r.setRenderTarget(rt);
  r.render(scene, cam);
  const px = new Uint8Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  r.setRenderTarget(prev);
  r.shadowMap.enabled = shadows;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  g.putImageData(img, 0, 0);
  mesh.dispose();
  rt.dispose();
  scene.background.dispose();
  return canvas.toDataURL('image/jpeg', 0.86);
}

function pump(renderer) {
  if (busy || !queue.length) return;
  busy = true;
  setTimeout(() => {
    const game = queue.shift();
    let url = null;
    try {
      url = render(renderer, game);
    } catch (e) {
      console.warn('Could not draw a picture of', game.id, e);
    }
    cache.set(game.id, url);
    for (const fn of waiting.get(game.id) || []) fn(url);
    waiting.delete(game.id);
    busy = false;
    pump(renderer);
  }, 40);
}

/** The picture of a game if it is ready; otherwise null, and onReady(url) is called later. */
export function thumbnail(renderer, game, onReady) {
  if (cache.has(game.id)) return cache.get(game.id);
  if (!waiting.has(game.id)) {
    waiting.set(game.id, []);
    queue.push(game);
  }
  waiting.get(game.id).push(onReady);
  pump(renderer);
  return null;
}

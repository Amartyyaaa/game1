// Text drawn on canvases and shown as camera-facing sprites (name tags,
// chat bubbles, portal signs).
import * as THREE from 'three';

export const UI_FONT = 'Fredoka, "Trebuchet MS", "Segoe UI", sans-serif';

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function wrap(g, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (g.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

/**
 * @param {string} text  (drawn on a canvas, so it can never be HTML)
 */
export function makeTextSprite(text, opts = {}) {
  const {
    height = 0.34, color = '#ffffff', bg = 'rgba(16,20,38,0.62)', weight = 600,
    px = 44, pad = 20, maxWidth = 520, border = null, depthTest = true, tail = false,
  } = opts;
  const font = `${weight} ${px}px ${UI_FONT}`;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = font;
  const lines = wrap(g, text, maxWidth - pad * 2);
  const textW = Math.max(...lines.map((l) => g.measureText(l).width), 10);
  const lineH = px * 1.2;
  const tailH = tail ? 16 : 0;
  const w = Math.ceil(textW + pad * 2);
  const h = Math.ceil(lines.length * lineH + pad * 1.1 + tailH);
  c.width = w;
  c.height = h;
  g.font = font;
  if (bg) {
    g.fillStyle = bg;
    roundRect(g, 2, 2, w - 4, h - 4 - tailH, Math.min(24, (h - tailH) / 2));
    g.fill();
    if (tail) {
      g.beginPath();
      g.moveTo(w / 2 - 12, h - tailH - 3);
      g.lineTo(w / 2, h - 2);
      g.lineTo(w / 2 + 12, h - tailH - 3);
      g.fill();
    }
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 4;
      roundRect(g, 2, 2, w - 4, h - 4 - tailH, Math.min(24, (h - tailH) / 2));
      g.stroke();
    }
  }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, w / 2, pad * 0.55 + lineH * (i + 0.5) + 2));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest });
  const s = new THREE.Sprite(mat);
  const scale = height / px;
  s.scale.set(w * scale, h * scale, 1);
  s.center.set(0.5, 0);
  s.renderOrder = 20;
  s.userData.dispose = () => {
    tex.dispose();
    mat.dispose();
  };
  return s;
}

export function disposeSprite(s) {
  if (!s) return;
  s.removeFromParent();
  s.userData.dispose?.();
}

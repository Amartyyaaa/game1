// Little isometric block icons for the hotbar and the palette, drawn once on
// a canvas and cached as images.
import { B, BLOCKS, PAT } from '../world/blocks.js';

const cache = new Map();

function shade(hex, k) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  const f = (c) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

const FACES = {
  top: [26, -13, 26, 13, 6, 19],
  left: [26, 13, 0, 28, 6, 19],
  right: [26, -13, 0, 28, 32, 32],
};

function face(g, which, fill, pattern) {
  g.save();
  g.setTransform(...FACES[which]);
  g.fillStyle = fill;
  g.fillRect(0, 0, 1, 1);
  g.beginPath();
  g.rect(0, 0, 1, 1);
  g.clip();
  if (pattern) pattern(g, which);
  g.restore();
}

function patternFor(def) {
  const P = def.pat;
  const line = (g, x0, y0, x1, y1, w, c) => {
    g.strokeStyle = c; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  };
  switch (P) {
    case PAT.GRASS:
      return (g, f) => { if (f !== 'top') { g.fillStyle = '#7a4f2e'; g.fillRect(0, 0.28, 1, 0.72); } };
    case PAT.PLANKS:
      return (g) => { for (let i = 1; i < 4; i++) line(g, 0, i / 4, 1, i / 4, 0.05, 'rgba(0,0,0,0.25)'); };
    case PAT.BRICK:
      return (g) => {
        for (let i = 1; i < 4; i++) line(g, 0, i / 4, 1, i / 4, 0.06, '#e8dccb');
        for (let r = 0; r < 4; r++) line(g, r % 2 ? 0.25 : 0.75, r / 4, r % 2 ? 0.25 : 0.75, (r + 1) / 4, 0.06, '#e8dccb');
      };
    case PAT.LOG:
      return (g, f) => {
        if (f === 'top') { g.fillStyle = '#d8a868'; g.beginPath(); g.arc(0.5, 0.5, 0.36, 0, 7); g.fill(); }
        else for (let i = 1; i < 4; i++) line(g, i / 4, 0, i / 4, 1, 0.05, 'rgba(0,0,0,0.25)');
      };
    case PAT.BOUNCE:
      return (g, f) => {
        if (f === 'top') { g.strokeStyle = '#fff'; g.lineWidth = 0.09; g.beginPath(); g.arc(0.5, 0.5, 0.3, 0, 7); g.stroke(); g.beginPath(); g.arc(0.5, 0.5, 0.12, 0, 7); g.stroke(); }
        else { line(g, 0, 0.45, 1, 0.45, 0.12, 'rgba(0,0,0,0.3)'); line(g, 0, 0.75, 1, 0.75, 0.12, 'rgba(0,0,0,0.3)'); }
      };
    case PAT.BOOST:
      return (g) => { for (let i = -1; i < 3; i++) line(g, i * 0.5, 0, i * 0.5 + 1, 1, 0.16, 'rgba(0,0,0,0.35)'); };
    case PAT.ICE:
      return (g) => { line(g, 0.1, 0.9, 0.9, 0.1, 0.08, 'rgba(255,255,255,0.9)'); line(g, 0.5, 0.95, 0.95, 0.5, 0.05, 'rgba(255,255,255,0.7)'); };
    case PAT.LAVA:
      return (g) => { g.fillStyle = '#ffd166'; g.beginPath(); g.arc(0.35, 0.4, 0.16, 0, 7); g.fill(); g.beginPath(); g.arc(0.7, 0.7, 0.1, 0, 7); g.fill(); };
    case PAT.CRUMBLE:
      return (g) => { g.strokeStyle = 'rgba(60,30,10,0.7)'; g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.2, 0); g.lineTo(0.45, 0.4); g.lineTo(0.3, 0.7); g.lineTo(0.55, 1); g.moveTo(0.45, 0.4); g.lineTo(0.9, 0.5); g.stroke(); };
    case PAT.BLINK_A:
    case PAT.BLINK_B:
      return (g) => { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 0.1; g.strokeRect(0.2, 0.2, 0.6, 0.6); };
    case PAT.CONV_N:
      return (g, f) => {
        if (f !== 'top') { line(g, 0, 0.12, 1, 0.12, 0.2, '#ffd23f'); return; }
        g.fillStyle = '#ffd23f';
        g.beginPath(); g.moveTo(0.85, 0.2); g.lineTo(0.5, 0.5); g.lineTo(0.85, 0.8); g.lineTo(0.7, 0.5); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(0.45, 0.2); g.lineTo(0.1, 0.5); g.lineTo(0.45, 0.8); g.lineTo(0.3, 0.5); g.closePath(); g.fill();
      };
    case PAT.CHECKPOINT:
      return (g, f) => {
        if (f === 'top') { g.strokeStyle = '#fff'; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0.5, 0.2); g.lineTo(0.8, 0.5); g.lineTo(0.5, 0.8); g.lineTo(0.2, 0.5); g.closePath(); g.stroke(); }
        else { g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 0.2); }
      };
    case PAT.FINISH:
      return (g, f) => {
        if (f !== 'top') { g.fillStyle = '#20242e'; g.fillRect(0, 0.3, 1, 0.7); g.fillStyle = '#ffc83d'; g.fillRect(0, 0, 1, 0.3); return; }
        g.fillStyle = '#20242e';
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) g.fillRect(x / 4, y / 4, 0.25, 0.25);
      };
    case PAT.SPAWN:
      return (g, f) => { if (f === 'top') { g.strokeStyle = '#0b84ef'; g.lineWidth = 0.1; g.beginPath(); g.arc(0.5, 0.5, 0.32, 0, 7); g.stroke(); g.fillStyle = '#0b84ef'; g.beginPath(); g.arc(0.5, 0.5, 0.1, 0, 7); g.fill(); } };
    case PAT.LAMP:
      return (g) => { g.fillStyle = '#fff6d5'; g.fillRect(0.15, 0.15, 0.7, 0.7); };
    case PAT.VINE:
      return (g) => { g.fillStyle = 'rgba(20,80,30,0.6)'; for (let i = 0; i < 6; i++) g.fillRect((i * 37 % 10) / 10, (i * 53 % 10) / 10, 0.2, 0.2); };
    case PAT.LEAVES:
      return (g) => { g.fillStyle = 'rgba(0,60,20,0.35)'; for (let i = 0; i < 7; i++) g.fillRect((i * 41 % 10) / 10, (i * 67 % 10) / 10, 0.2, 0.2); };
    case PAT.GLASS:
      return (g) => { g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 0.1; g.strokeRect(0.05, 0.05, 0.9, 0.9); line(g, 0.25, 0.75, 0.6, 0.4, 0.07, 'rgba(255,255,255,0.8)'); };
    case PAT.STONE:
      return (g) => { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0.1, 0.2, 0.3, 0.25); g.fillRect(0.55, 0.6, 0.3, 0.2); };
    default:
      return null;
  }
}

/** A data URL with an isometric picture of block `id`. */
export function blockIcon(id) {
  if (cache.has(id)) return cache.get(id);
  const def = BLOCKS[id];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!def) return '';
  if (id === B.COIN) {
    const grd = g.createRadialGradient(28, 26, 4, 32, 32, 24);
    grd.addColorStop(0, '#fff1a8');
    grd.addColorStop(1, '#f2a516');
    g.fillStyle = grd;
    g.beginPath(); g.arc(32, 32, 22, 0, 7); g.fill();
    g.strokeStyle = '#b86e00'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = '#ffe28a'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 12, 0, 7); g.stroke();
  } else {
    const pat = patternFor(def);
    const base = def.color;
    if (def.group === 'glass') g.globalAlpha = 0.75;
    face(g, 'left', shade(base, -0.12), pat);
    face(g, 'right', shade(base, -0.3), pat);
    face(g, 'top', shade(base, 0.12), pat);
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(20,24,40,0.55)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(32, 6); g.lineTo(58, 19); g.lineTo(58, 47); g.lineTo(32, 60); g.lineTo(6, 47); g.lineTo(6, 19); g.closePath();
    g.moveTo(6, 19); g.lineTo(32, 32); g.lineTo(58, 19); g.moveTo(32, 32); g.lineTo(32, 60);
    g.stroke();
  }
  const url = c.toDataURL();
  cache.set(id, url);
  return url;
}

import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import './style.css';
import { Game } from './game/game.js';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function fail(title, text) {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('failed');
  boot.replaceChildren();
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = text;
  boot.append(h, p);
}

async function main() {
  if (!webglAvailable()) {
    fail('3D graphics are switched off', 'Isleforge needs WebGL. Try another browser, or turn on hardware acceleration in your browser settings.');
    return;
  }
  const game = new Game(document.getElementById('app'), document.getElementById('ui'));
  window.isleforge = game; // handy for debugging from the console
  await game.boot();
  document.getElementById('boot')?.remove();
}

main().catch((e) => {
  console.error(e);
  fail('Isleforge could not start', String(e?.message || e));
});

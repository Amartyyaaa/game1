// The modal panels. Every exported function becomes a method of the UI
// object (see ui.js), so `this` is the UI here.
import { h, clear, icon, fmtTime, timeAgo } from './dom.js';
import { blockIcon } from './icons.js';
import { B, BLOCKS, PALETTE_GROUPS } from '../world/blocks.js';
import { RULES, objectiveFor, sanitizeRules } from '../game/rules.js';
import { SLOTS, SKIN_TONES, CLOTH_COLORS, HAIR_COLORS } from '../game/cosmetics.js';
import { FEATURED, KINDS } from '../game/islands.js';
import { cleanName } from '../game/profile.js';
import { thumbnail } from '../engine/thumbs.js';

const PANTS_COLORS = ['#1f2937', '#475569', '#3b82f6', '#1e3a8a', '#7c4a2d', '#14b8a6', '#f1f5f9', '#ef4444', '#22c55e', '#8b5cf6'];

function hueFor(s) {
  let x = 0;
  for (const ch of String(s)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${x % 360} 72% 55%)`;
}

function ruleChips(rules) {
  return h('div', { class: 'rule-chips small' },
    RULES.filter((r) => r.id in (rules || {})).map((r) => h('span', { class: 'rule-chip', style: { '--c': r.color }, title: `${r.name}: ${r.desc}`, html: r.icon })));
}

function islandCard({ name, by, sub, rules, color, actions, extra }) {
  return h('div', { class: 'icard', style: { '--c': color || '#3b82f6' } },
    h('div', { class: 'icard-name' }, name),
    by ? h('div', { class: 'icard-by' }, 'by ', by) : null,
    sub ? h('div', { class: 'icard-sub' }, sub) : null,
    ruleChips(rules),
    h('div', { class: 'icard-actions' },
      actions.map(([label, ic, fn, cls]) => h('button', { class: 'btn small ' + (cls || 'ghost'), onclick: fn }, icon(ic), label)),
      extra || null));
}

// ------------------------------------------------------------------- menu
export function openMenu() {
  const g = this.game;
  const st = g.state;
  if (st === 'title' || st === 'boot') return;
  const close = () => this.closeModal('menu');
  const item = (label, ic, fn, cls = '') =>
    h('button', { class: 'menu-item ' + cls, onclick: () => { g.sound.play('click'); close(); fn(); } }, icon(ic), h('span', null, label));
  const items = [item('Resume', 'play', () => {}, 'primary')];
  if (st === 'hub' || st === 'play') items.push(item(st === 'hub' ? 'Play a game' : 'Play another game', 'games', () => this.openGames()));
  if (st === 'hub') {
    items.push(
      item('Wardrobe', 'shirt', () => this.openWardrobe()),
      item('My Islands', 'build', () => this.openMyIslands()),
      item('Community Islands', 'globe', () => this.openGallery()),
      item('Create a new island', 'plus', () => g.createIsland()));
  } else if (st === 'play') {
    items.push(
      item('Restart island', 'undo', () => g.session?.restartRun()),
      item('Remix this island', 'remix', () => g.remixCurrent()),
      item('Back to hub', 'home', () => g.goHub()));
  } else if (st === 'build') {
    items.push(
      item('Test your island', 'play', () => g.startTest()),
      item('Share and publish', 'share', () => this.openShare()),
      item('Back to hub', 'home', () => g.goHub()));
  } else if (st === 'test') {
    items.push(
      item('Back to building', 'hammer', () => g.stopTest()),
      item('Restart test', 'undo', () => g.session?.restartRun()));
  }
  items.push(item('Settings', 'gear', () => this.openSettings()), item('How to play', 'help', () => this.openHelp()));
  this.openModal('menu', { title: 'Menu', body: h('div', { class: 'menu-list' }, items), cls: 'narrow' });
}

// --------------------------------------------------------------- settings
export function openSettings() {
  const g = this.game;
  const st = g.profile.settings;
  const row = (label, control, note) =>
    h('div', { class: 'set-row' }, h('div', { class: 'set-lbl' }, label, note ? h('small', null, note) : null), control);
  const range = (key, min, max, step, fmt) => {
    const out = h('output', null, fmt(st[key]));
    const inp = h('input', { type: 'range', min, max, step, value: String(st[key]), 'aria-label': key });
    inp.addEventListener('input', () => {
      st[key] = Number(inp.value);
      out.textContent = fmt(st[key]);
      g.applySettings();
    });
    return h('div', { class: 'range' }, inp, out);
  };
  const toggle = (key) => {
    const btn = h('button', { class: 'toggle', role: 'switch' });
    const sync = () => {
      btn.classList.toggle('on', !!st[key]);
      btn.setAttribute('aria-checked', String(!!st[key]));
      btn.textContent = st[key] ? 'On' : 'Off';
    };
    btn.addEventListener('click', () => {
      st[key] = !st[key];
      sync();
      g.applySettings();
      g.sound.play('click');
    });
    sync();
    return btn;
  };
  const seg = (key, options) => {
    const wrap = h('div', { class: 'seg' });
    const sync = () => { for (const b of wrap.children) b.classList.toggle('active', b.dataset.v === String(st[key])); };
    for (const [label, v] of options) {
      wrap.append(h('button', { 'data-v': String(v), onclick: () => { st[key] = v; if (key === 'quality') st.qualityLocked = true; sync(); g.applySettings(); g.sound.play('click'); } }, label));
    }
    sync();
    return wrap;
  };
  const name = h('input', { class: 'text', maxLength: 16, value: g.profile.name, 'aria-label': 'Name', spellcheck: 'false', autocomplete: 'off' });
  name.addEventListener('change', () => {
    const n = cleanName(name.value);
    if (n) g.setName(n);
    else {
      name.value = g.profile.name;
      this.toast('Names need 2 to 16 letters or numbers', 'warn');
    }
  });
  const body = h('div', { class: 'settings' },
    row('Name', name),
    row('Look speed', range('sensitivity', 0.3, 2.5, 0.1, (v) => v.toFixed(1) + 'x')),
    row('Volume', range('volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%')),
    row('Music', toggle('music')),
    row('Graphics', seg('quality', [['Pretty', 'high'], ['Fast', 'low']]), 'Pretty adds glow, shadows and reflections. Fast runs better on older devices.'),
    g.isTouch ? null : row('Capture mouse', toggle('lockMouse'), 'Click the game to hide the cursor and look around without dragging. Esc gives it back.'));
  this.openModal('settings', { title: 'Settings', body, cls: 'narrow', onClose: () => g.saveProfileSoon() });
}

// ------------------------------------------------------------------- help
export function openHelp() {
  const k = (...keys) => h('span', null, keys.map((x, i) => [i ? ' ' : null, h('kbd', null, x)]));
  const table = (rows) => h('table', null, h('tbody', null, rows.map(([a, b]) => h('tr', null, h('td', null, a), h('td', null, b)))));
  const smart = [...PALETTE_GROUPS[0].blocks, ...PALETTE_GROUPS[1].blocks];
  const body = h('div', { class: 'help' },
    h('h3', null, 'Playing'),
    table([
      ['Move', k('W', 'A', 'S', 'D')],
      ['Jump', k('Space')],
      ['Look around', 'Drag with the mouse (or turn on Capture mouse in Settings)'],
      ['Zoom / first person', h('span', null, 'Mouse wheel, or ', h('kbd', null, 'V'))],
      ['Turn the camera', k('Q', 'E')],
      ['Back to your checkpoint', k('R')],
      ['Game action (bop, dig, cast...)', h('span', null, h('kbd', null, 'F'), ' or click')],
      ['Swim up / dive', h('span', null, 'Hold ', h('kbd', null, 'Space'), ' / ', h('kbd', null, 'Shift'), ' in water')],
      ['All games', k('G')],
      ['Chat / emotes', h('span', null, h('kbd', null, 'T'), ' and ', h('kbd', null, '1'), ' to ', h('kbd', null, '4'))],
      ['Menu', k('Esc')],
    ]),
    h('h3', null, 'Building'),
    table([
      ['Place / remove', 'Left click / right click'],
      ['Copy a block', 'Alt + click (or middle click)'],
      ['Fly up / down', k('Space', 'Shift')],
      ['Pick a block', h('span', null, h('kbd', null, '1'), ' to ', h('kbd', null, '9'), ', or ', h('kbd', null, 'Tab'), ' for all blocks')],
      ['Tools', h('span', null, h('kbd', null, 'X'), ' erase, ', h('kbd', null, 'P'), ' paint, ', h('kbd', null, 'G'), ' box fill')],
      ['Undo / redo', k('Ctrl+Z', 'Ctrl+Y')],
      ['Rule cards', k('R')],
      ['Play-test', k('Enter')],
    ]),
    h('h3', null, 'On a phone or tablet'),
    h('p', null, 'Use the stick on the left to move and drag anywhere to look. Pinch to zoom. Games with an action (Bop, Mine, Cast) show a yellow button for it. In build mode, tap to use the tool and use the arrow buttons to fly.'),
    h('h3', null, 'Smart blocks'),
    h('p', { class: 'lead' }, 'Blocks that already know what to do. Mix them to make a game without writing code.'),
    h('div', { class: 'blist' }, smart.map((id) => h('div', { class: 'bl' }, h('img', { src: blockIcon(id), alt: '' }), h('div', null, h('b', null, BLOCKS[id].name), h('br'), h('small', null, BLOCKS[id].desc || ''))))),
    h('h3', null, 'Rule cards'),
    h('p', { class: 'lead' }, 'Stack cards on your island to change how it plays.'),
    h('div', { class: 'blist' }, RULES.map((r) => h('div', { class: 'bl' }, h('span', { class: 'rule-chip big', style: { '--c': r.color }, html: r.icon }), h('div', null, h('b', null, r.name), h('br'), h('small', null, r.desc))))));
  this.openModal('help', { title: 'How to play', body, cls: 'wide' });
}

// --------------------------------------------------------------- wardrobe
export function openWardrobe() {
  const g = this.game;
  if (g.state !== 'hub' || this.isOpen('wardrobe')) return;
  this.wardrobeTab ||= 'colors';
  this.tryOn = null;
  this.wardrobeBody = h('div', { class: 'wardrobe' });
  g.beginWardrobeCamera();
  this.openModal('wardrobe', {
    title: 'Wardrobe', body: this.wardrobeBody, cls: 'side', backdrop: false, pause: false,
    onClose: () => {
      this.tryOn = null;
      this.wardrobeBody = null;
      g.avatar.setLook(g.profile.look);
      g.endWardrobeCamera();
      g.saveProfileSoon();
    },
  });
  this.refreshWardrobe();
}

export function refreshWardrobe() {
  const g = this.game;
  const body = this.wardrobeBody;
  if (!body) return;
  clear(body);
  const look = g.profile.look;
  const showLook = (extra) => g.avatar.setLook({ ...look, ...(extra || {}) });
  const tabs = [['colors', 'Colours'], ...SLOTS.map((s) => [s.key, s.name])];
  body.append(
    h('div', { class: 'wallet-row' }, icon('coin'), h('b', null, String(g.profile.coins)), h('span', null, 'coins')),
    h('div', { class: 'tabs' }, tabs.map(([id, name]) => h('button', {
      class: 'tab' + (this.wardrobeTab === id ? ' active' : ''),
      onclick: () => { this.wardrobeTab = id; this.tryOn = null; showLook(); g.sound.play('click'); this.refreshWardrobe(); },
    }, name))));

  if (this.wardrobeTab === 'colors') {
    const group = (label, key, colors) => h('div', { class: 'sw-group' },
      h('div', { class: 'sw-label' }, label),
      h('div', { class: 'swatches' }, colors.map((c) => h('button', {
        class: 'swatch' + (look[key] === c ? ' active' : ''), style: { background: c }, 'aria-label': `${label} colour ${c}`,
        onclick: () => { g.setLook({ ...g.profile.look, [key]: c }); g.sound.play('click'); this.refreshWardrobe(); },
      }))));
    body.append(
      group('Skin', 'skin', SKIN_TONES),
      group('Shirt', 'shirt', CLOTH_COLORS),
      group('Trousers', 'pants', PANTS_COLORS),
      group('Hair', 'hairColor', HAIR_COLORS),
      h('p', { class: 'hint' }, 'Colours are free. Drag the view to look around your avatar.'));
    return;
  }

  const slot = SLOTS.find((s) => s.key === this.wardrobeTab);
  const owned = g.profile.owned[slot.key] || [];
  const grid = h('div', { class: 'items' });
  for (const it of slot.items) {
    const has = owned.includes(it.id);
    const wearing = look[slot.key] === it.id;
    const trying = this.tryOn?.slot === slot.key && this.tryOn.id === it.id;
    const card = h('button', { class: 'item' + (wearing ? ' wearing' : '') + (trying ? ' trying' : '') },
      h('span', { class: 'item-name' }, it.name),
      wearing ? h('span', { class: 'badge' }, 'Wearing')
        : has ? h('span', { class: 'badge soft' }, 'Owned')
          : h('span', { class: 'price' }, icon('coin'), String(it.price)));
    card.addEventListener('mouseenter', () => { if (!wearing) showLook({ [slot.key]: it.id }); });
    card.addEventListener('mouseleave', () => showLook(this.tryOn ? { [this.tryOn.slot]: this.tryOn.id } : null));
    card.addEventListener('click', () => {
      g.sound.play('click');
      if (has) {
        this.tryOn = null;
        g.setLook({ ...g.profile.look, [slot.key]: it.id });
      } else if (trying) {
        buy(it);
        return;
      } else {
        this.tryOn = { slot: slot.key, id: it.id };
        showLook({ [slot.key]: it.id });
      }
      this.refreshWardrobe();
    });
    grid.append(card);
  }
  const buy = (it) => {
    if (g.buy(slot.key, it.id)) {
      this.tryOn = null;
      g.setLook({ ...g.profile.look, [slot.key]: it.id });
      this.toast(`${it.name} unlocked!`, 'good');
    }
    this.refreshWardrobe();
  };
  body.append(grid);
  if (this.tryOn?.slot === slot.key) {
    const it = slot.items.find((i) => i.id === this.tryOn.id);
    const short = it.price - g.profile.coins;
    body.append(h('div', { class: 'buy-bar' },
      h('div', null, h('b', null, it.name), h('br'), h('small', null, short > 0 ? `You need ${short} more coins` : 'Looks good on you!')),
      h('button', { class: 'btn green', disabled: short > 0, onclick: () => buy(it) }, 'Buy ', icon('coin'), String(it.price))));
  }
  body.append(h('p', { class: 'hint' }, 'Point at an item to try it on. Earn coins by grabbing coins and clearing islands made by others.'));
}

// ---------------------------------------------------------------- gallery
export function openGallery() {
  this.galleryBody = h('div', { class: 'gallery' });
  this.openModal('gallery', { title: 'Community Islands', body: this.galleryBody, cls: 'wide', onClose: () => (this.galleryBody = null) });
  this.refreshGallery();
}

export function refreshGallery() {
  const body = this.galleryBody;
  if (!body) return;
  const g = this.game;
  const pf = g.platform;
  clear(body);
  const go = (fn) => () => { g.sound.play('click'); this.closeModal('gallery'); fn(); };
  body.append(h('p', { class: 'lead' }, 'Play islands, or remix one: you get your own copy to change however you like.'));
  body.append(h('h3', null, 'Made by the Isleforge team'), h('div', { class: 'cards' }, FEATURED.filter((f) => !f.mg).map((f) => islandCard({
    name: f.name, sub: f.blurb, rules: f.rules, color: f.color,
    actions: [['Play', 'play', go(() => g.playFeatured(f.id)), 'green'], ['Remix', 'remix', go(() => g.remixFeatured(f.id))]],
  }))));
  body.append(h('h3', null, 'Built by players'));
  const state = pf.galleryState || 'off';
  if (state === 'off') {
    body.append(h('div', { class: 'empty' }, 'The shared gallery is not available here. You can still swap islands with codes: open My Islands and press Share.'));
    return;
  }
  if (!pf.gallery.length && state !== 'ready') {
    body.append(h('div', { class: 'empty' }, state === 'loading' ? 'Loading player islands...' : 'Can\'t reach the gallery right now. Islands will appear here when it connects.'));
    return;
  }
  if (!pf.gallery.length) {
    body.append(h('div', { class: 'empty' }, 'Nothing here yet. Build an island, press Share, then Publish, and be the first!'));
    return;
  }
  body.append(h('div', { class: 'cards' }, pf.gallery.map((item) => {
    const actions = [['Play', 'play', go(() => g.playGallery(item)), 'green'], ['Remix', 'remix', go(() => g.remixGallery(item))]];
    let extra = null;
    if (item.mine) {
      extra = h('button', { class: 'btn small ghost danger', onclick: async () => {
        extra.disabled = true;
        try {
          await pf.unpublish(item.id);
          this.toast('Removed from the gallery');
        } catch {
          this.toast('Could not unpublish right now', 'warn');
        }
        this.refreshGallery();
      } }, icon('trash'), 'Unpublish');
    }
    return islandCard({ name: item.name, by: item.mine ? 'you' : item.author || 'someone', sub: item.updatedAt ? timeAgo(item.updatedAt) : '', rules: item.rules, color: hueFor(item.id), actions, extra });
  })));
}

// ------------------------------------------------------------- my islands
export function openMyIslands() {
  this.mineBody = h('div', { class: 'mine' });
  this.openModal('mine', { title: 'My Islands', body: this.mineBody, cls: 'wide', onClose: () => (this.mineBody = null) });
  this.refreshMyIslands();
}

export async function refreshMyIslands() {
  const body = this.mineBody;
  if (!body) return;
  const g = this.game;
  const list = await g.platform.listIslands();
  if (this.mineBody !== body) return;
  clear(body);
  body.append(h('div', { class: 'toolbar' },
    h('button', { class: 'btn green', onclick: () => { this.closeModal('mine'); g.createIsland(); } }, icon('plus'), 'New island'),
    h('button', { class: 'btn ghost', onclick: () => this.openImport() }, icon('download'), 'Import a code')));
  if (!list.length) {
    body.append(h('div', { class: 'empty' }, 'No islands yet. Press New island and you get a little starter island to build on.'));
    return;
  }
  const published = new Set(g.platform.gallery.filter((i) => i.mine).map((i) => i.id));
  const cards = h('div', { class: 'cards' });
  for (const m of list) {
    let armed = false;
    const label = h('span', null, 'Delete');
    const del = h('button', { class: 'btn small ghost danger', onclick: async () => {
      if (!armed) {
        armed = true;
        label.textContent = 'Sure?';
        setTimeout(() => { armed = false; label.textContent = 'Delete'; }, 3000);
        return;
      }
      await g.platform.deleteIsland(m.id);
      g.sound.play('break');
      this.toast(`Deleted ${m.name}`);
      this.refreshMyIslands();
    } }, icon('trash'), label);
    cards.append(islandCard({
      name: m.name,
      sub: `Edited ${timeAgo(m.updatedAt || Date.now())}${published.has(m.id) ? ' · in the gallery' : ''}`,
      rules: m.rules, color: hueFor(m.id),
      actions: [
        ['Play', 'play', () => { this.closeModal('mine'); g.playMine(m.id); }, 'green'],
        ['Edit', 'build', () => { this.closeModal('mine'); g.editById(m.id); }, 'blue'],
        ['Share', 'share', () => this.openShareById(m.id)],
      ],
      extra: del,
    }));
  }
  body.append(cards);
}

// ------------------------------------------------------------ share/import
export async function openShareById(id) {
  const isl = await this.game.loadIsland(id);
  if (isl) this.openShare(isl);
}

export async function openShare(island) {
  const g = this.game;
  island ||= g.build?.island;
  if (!island) return;
  if (g.build && island === g.build.island && g.build.dirty) await g.build.save();
  const ta = h('textarea', { class: 'code', readOnly: true, rows: 4, spellcheck: 'false', 'aria-label': 'Island code' });
  ta.value = 'Making your code...';
  const status = h('div', { class: 'share-status' });
  const copyBtn = h('button', { class: 'btn blue', disabled: true }, icon('copy'), h('span', null, 'Copy code'));
  const pubLabel = h('span', null, 'Publish to the gallery');
  const pubBtn = h('button', { class: 'btn green', disabled: true }, icon('upload'), pubLabel);
  const body = h('div', { class: 'share' },
    h('p', { class: 'lead' }, 'This code is your whole island. A friend can paste it into ', h('b', null, 'My Islands > Import a code'), ' to play it or remix it.'),
    ta,
    h('div', { class: 'row' }, copyBtn, pubBtn),
    status);
  this.openModal('share', { title: `Share ${island.name}`, body, cls: 'narrow' });
  let code;
  try {
    code = await g.encodeIsland(island);
  } catch (e) {
    ta.value = '';
    status.textContent = 'Could not make a code: ' + (e?.message || 'unknown error');
    return;
  }
  ta.value = code;
  ta.addEventListener('focus', () => ta.select());
  copyBtn.disabled = false;
  copyBtn.onclick = async () => {
    ta.focus();
    ta.select();
    let ok = false;
    try {
      await navigator.clipboard.writeText(code);
      ok = true;
    } catch {
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    this.toast(ok ? 'Code copied!' : 'Press Ctrl+C (or Cmd+C) to copy the selected code', ok ? 'good' : 'warn');
  };
  const pf = g.platform;
  if (!pf.canPublish) {
    status.textContent = pf.kind === 'local'
      ? 'The shared gallery needs the online version. Codes work everywhere!'
      : 'You can share codes, but publishing to the gallery is not available for you on this page.';
    return;
  }
  const isPublished = () => pf.gallery.some((i) => i.mine && i.id === island.id);
  if (isPublished()) pubLabel.textContent = 'Update in the gallery';
  pubBtn.disabled = false;
  pubBtn.onclick = async () => {
    pubBtn.disabled = true;
    status.textContent = 'Publishing...';
    try {
      await pf.publish({ id: island.id, name: island.name, author: g.profile.name, rules: island.rules, code, updatedAt: Date.now() });
      status.textContent = 'Published! Everyone can find it at the Community Islands portal.';
      pubLabel.textContent = 'Update in the gallery';
      g.sound.play('win');
      this.toast('Island published!', 'good');
    } catch (e) {
      status.textContent = e?.message || 'Could not publish right now.';
      g.sound.play('error');
    }
    pubBtn.disabled = false;
  };
}

export function openImport() {
  const g = this.game;
  const ta = h('textarea', { class: 'code', rows: 4, placeholder: 'Paste an island code here. It starts with ISLE', spellcheck: 'false', 'aria-label': 'Island code' });
  const out = h('div', { class: 'import-out' });
  const load = h('button', { class: 'btn blue' }, icon('download'), 'Open code');
  load.onclick = async () => {
    clear(out);
    const code = ta.value.trim();
    if (!code) return;
    try {
      const isl = await g.decodeCode(code);
      out.append(islandCard({
        name: isl.name, by: isl.author || null, rules: isl.rules, color: hueFor(isl.name),
        actions: [
          ['Play', 'play', () => { this.closeAll(); g.playCode(isl, code); }, 'green'],
          ['Save a copy', 'download', () => { this.closeAll(); g.remixFrom({ name: isl.name, rules: isl.rules, world: isl.world, remixOf: 'code' }, 'Saved to My Islands'); }, 'blue'],
        ],
      }));
    } catch (e) {
      out.append(h('div', { class: 'error' }, e?.message || 'That code did not work'));
      g.sound.play('error');
    }
  };
  this.openModal('import', { title: 'Import an island', body: h('div', { class: 'import' }, ta, h('div', { class: 'row' }, load), out), cls: 'narrow' });
  setTimeout(() => ta.focus(), 60);
}

// ------------------------------------------------------- build: palette
export function togglePalette() {
  if (this.isOpen('palette')) return this.closeModal('palette');
  const g = this.game;
  const b = g.build;
  if (!b) return;
  const info = h('div', { class: 'pal-info' }, `Choose a block for slot ${b.slot + 1}. Point at one to see what it does.`);
  const body = h('div', { class: 'palette' },
    PALETTE_GROUPS.map((gr) => h('section', null,
      h('h3', null, gr.name),
      h('div', { class: 'pal-grid' }, gr.blocks.map((id) => {
        const d = BLOCKS[id];
        const btn = h('button', {
          class: 'pal-item' + (id === b.current ? ' active' : ''),
          onclick: () => {
            b.setSlotBlock(b.slot, id);
            if (b.tool === 'erase') b.setTool('place');
            g.sound.play('click');
            this.closeModal('palette');
          },
        }, h('img', { src: blockIcon(id), alt: '' }), h('span', null, d.name));
        btn.addEventListener('mouseenter', () => { info.textContent = d.desc ? `${d.name}: ${d.desc}` : d.name; });
        return btn;
      })))),
    info);
  this.openModal('palette', { title: 'All blocks', body, cls: 'wide', pause: false });
}

// --------------------------------------------------------- build: rules
export function toggleRules() {
  if (this.isOpen('rules')) return this.closeModal('rules');
  if (!this.game.build) return;
  this.rulesBody = h('div', { class: 'rules' });
  this.openModal('rules', { title: 'Rule cards', body: this.rulesBody, cls: 'wide', pause: false, onClose: () => (this.rulesBody = null) });
  this.renderRules();
}

export function renderRules() {
  const body = this.rulesBody;
  const g = this.game;
  const b = g.build;
  if (!body || !b) return;
  clear(body);
  const isl = b.island;
  const rules = isl.rules;
  const counts = { coins: b.world.count(B.COIN), finish: b.world.count(B.FINISH) };
  const obj = objectiveFor(rules, counts);
  const how = {
    coins: `Players win by collecting all ${counts.coins} coins.`,
    finish: 'Players win by touching a Finish block.',
    survive: `Players win by surviving for ${obj.seconds} seconds.`,
    explore: 'No goal yet. Add a Finish block, or turn on Coin Rush or Countdown.',
  }[obj.type];
  body.append(h('div', { class: 'goal' }, icon('star'), h('div', null, h('b', null, `Goal: ${obj.text}`), h('br'), h('span', null, how))));
  if (rules.coins && !counts.coins) body.append(h('div', { class: 'warn-box' }, 'Coin Rush is on, but there are no coins yet. Place some Coin blocks!'));
  if (!b.world.count(B.SPAWN)) body.append(h('div', { class: 'warn-box' }, 'There is no Spawn block, so players start in the middle of the island.'));

  const set = (next) => {
    isl.rules = sanitizeRules(next);
    b.markDirty();
    g.renderer.setTheme(isl.rules.night ? 'night' : 'day');
    g.sound.play('click');
    this.renderRules();
  };
  const grid = h('div', { class: 'rgrid' });
  for (const r of RULES) {
    const on = r.id in rules;
    const card = h('div', { class: 'rcard' + (on ? ' on' : ''), style: { '--c': r.color }, role: 'switch', 'aria-checked': String(on), tabindex: '0' },
      h('div', { class: 'rcard-icon', html: r.icon }),
      h('div', { class: 'rcard-text' }, h('b', null, r.name), h('span', null, r.desc)),
      h('div', { class: 'switch' }));
    const flip = () => {
      const next = { ...rules };
      if (on) delete next[r.id];
      else next[r.id] = r.param ? r.param.default : true;
      set(next);
    };
    card.addEventListener('click', flip);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    if (r.param && on) {
      const segEl = h('div', { class: 'seg' }, h('span', { class: 'seg-lbl' }, r.param.label));
      for (const [label, v] of r.param.options) {
        segEl.append(h('button', { class: rules[r.id] === v ? 'active' : '', onclick: (e) => { e.stopPropagation(); set({ ...rules, [r.id]: v }); } }, label));
      }
      card.append(segEl);
    }
    grid.append(card);
  }
  body.append(grid);
}

// ---------------------------------------------------------------- results
export function showResult(r) {
  const g = this.game;
  const s = r.session;
  const test = s.mode === 'test';
  const stats = h('div', { class: 'stats' });
  const stat = (label, value, cls = '') => stats.append(h('div', { class: 'stat ' + cls }, h('span', null, label), h('b', null, value)));
  if (r.won) {
    stat('Time', fmtTime(r.time));
    if (r.best != null && !test) stat('Best', fmtTime(r.best), r.newBest ? 'hl' : '');
    if (r.reward) stat(r.first ? 'First clear' : 'Reward', h('span', { class: 'coins-val' }, icon('coin'), `+${r.reward}`), 'coins');
  }
  if (!r.won && r.reward) stat('Reward', h('span', { class: 'coins-val' }, icon('coin'), `+${r.reward}`), 'coins');
  for (const [label, value] of r.stats || []) stat(label, String(value));
  if (s.coinsThisRun) stat('Coins grabbed', String(s.coinsThisRun));
  if (s.deaths && !s.mg) stat('Falls', String(s.deaths));
  const btn = (label, ic, fn, cls = '') => h('button', { class: 'btn ' + cls, onclick: () => { g.sound.play('click'); fn(); } }, icon(ic), label);
  const actions = [];
  if (test) {
    actions.push(btn('Keep building', 'hammer', () => g.stopTest(), 'green'), btn(r.won ? 'Play again' : 'Try again', 'undo', () => s.restartRun(), 'ghost'));
  } else {
    actions.push(btn(r.won ? 'Play again' : 'Try again', 'undo', () => s.restartRun(), r.won ? 'ghost' : 'green'));
    if (r.won && !s.mg) actions.push(btn('Remix it', 'remix', () => g.remixCurrent(), 'purple'));
    actions.push(btn('Back to hub', 'home', () => g.goHub(), r.won ? 'green' : 'ghost'));
  }
  let note = null;
  if (test && r.won) note = 'It can be beaten! Press Share when you are happy with it.';
  else if (!r.won && s.rules.lava) note = 'Tip: keep climbing. The lava never stops.';
  else if (r.won && !s.rewardable && !test) note = 'Coins are only paid out on islands built by other players.';
  const body = h('div', { class: 'result ' + (r.won ? 'won' : 'lost') },
    h('div', { class: 'result-title' }, r.title),
    r.subtitle ? h('div', { class: 'result-sub' }, r.subtitle) : null,
    r.newBest ? h('div', { class: 'ribbon' }, 'New best time!') : null,
    stats,
    note ? h('p', { class: 'lead' }, note) : null,
    h('div', { class: 'actions' }, actions));
  this.openModal('result', { body, cls: 'result-modal', closable: false, pause: false });
}

export function hideResult() {
  this.closeModal('result');
}

// ------------------------------------------------------------------ games
const KIND_ICON = { obby: 'flag', party: 'party', survival: 'flame', adventure: 'globe', racing: 'zap', tycoon: 'cake', chill: 'fish' };

export function openGames(tab) {
  this.gamesTab = tab || this.gamesTab || 'all';
  this.gamesBody = h('div', { class: 'games' });
  this.openModal('games', { title: 'Games', body: this.gamesBody, cls: 'wide', onClose: () => (this.gamesBody = null) });
  this.refreshGames();
}

export function refreshGames() {
  const body = this.gamesBody;
  if (!body) return;
  const g = this.game;
  clear(body);
  const counts = g.platform?.lobbyCounts || {};
  const tabs = [['all', 'All games'], ...KINDS.filter((k) => FEATURED.some((f) => f.kind === k.id)).map((k) => [k.id, k.name])];
  body.append(h('div', { class: 'tabs' }, tabs.map(([id, name]) => h('button', {
    class: 'tab' + (this.gamesTab === id ? ' active' : ''),
    onclick: () => { this.gamesTab = id; g.sound.play('click'); this.refreshGames(); },
  }, name))));
  const list = FEATURED.filter((f) => this.gamesTab === 'all' || f.kind === this.gamesTab);
  const play = (f) => () => { g.sound.play('click'); this.closeAll(); g.playFeatured(f.id); };
  body.append(h('div', { class: 'gcards' }, list.map((f) => {
    const kind = KINDS.find((k) => k.id === f.kind);
    const rec = g.profile.cleared['featured:' + f.id];
    const n = counts['w-f-' + f.id] || 0;
    const meta = [];
    if (rec?.wins) meta.push(h('span', { class: 'gwin' }, icon('trophy'), rec.best != null && !f.mg ? `Best ${fmtTime(rec.best)}` : `Won ${rec.wins}x`));
    else meta.push(h('span', { class: 'gnew' }, 'Not won yet'));
    for (const t of f.tags || []) meta.push(h('span', { class: 'gtag' }, t));
    const cover = h('button', { class: 'gcover', 'aria-label': `Play ${f.name}`, onclick: play(f) },
        h('span', { class: 'gicon' }, icon(KIND_ICON[f.kind] || 'play')),
        h('span', { class: 'gkind', style: { '--k': kind?.color || '#3b82f6' } }, kind?.name || ''),
        n ? h('span', { class: 'gplayers' }, icon('users'), `${n} playing`) : null);
    // a real picture of the island, drawn in the background the first time
    const pic = (url) => { if (url) { cover.style.backgroundImage = `url("${url}")`; cover.classList.add('pic'); } };
    pic(thumbnail(g.renderer, f, pic));
    return h('div', { class: 'gcard', style: { '--c': f.color } },
      cover,
      h('div', { class: 'gbody' },
        h('div', { class: 'gname' }, f.name),
        h('div', { class: 'gblurb' }, f.blurb),
        h('div', { class: 'gmeta' }, meta),
        h('div', { class: 'gactions' },
          h('button', { class: 'btn small green', onclick: play(f) }, icon('play'), 'Play'),
          f.mg ? null : h('button', { class: 'btn small ghost', onclick: () => { this.closeAll(); g.remixFeatured(f.id); } }, icon('remix'), 'Remix'))));
  })));
  body.append(h('p', { class: 'hint' }, 'Every game also has a portal in the hub. Party games are on the east side, obbies to the north, adventures to the south.'));
}

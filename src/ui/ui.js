// The 2D interface: title screen, HUD, chat, toasts, the build bar and a
// stack of modal panels. The panels themselves live in panels.js.
import { h, clear, icon, fmtTime } from './dom.js';
import { blockIcon } from './icons.js';
import { BLOCKS } from '../world/blocks.js';
import { cleanName, randomName } from '../game/profile.js';
import { TouchControls } from './touch.js';
import * as panels from './panels.js';

const EMOTES = [
  ['wave', 'Wave', 'wave'],
  ['dance', 'Dance', 'music'],
  ['cheer', 'Cheer', 'party'],
  ['sit', 'Sit', 'chair'],
];

export class UI {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.stack = [];
    this.chatOpen = false;
    this.cache = new Map();
    root.dataset.mode = 'boot';

    this.layer = h('div', { class: 'modal-layer' });
    this.toasts = h('div', { class: 'toasts', 'aria-live': 'polite' });
    this.fader = h('div', { class: 'fader on' });
    root.append(
      this.buildHud(),
      this.buildBuildBar(),
      this.buildTestBanner(),
      this.buildChat(),
      this.buildTitle(),
      this.toasts,
      this.layer,
      this.fader,
    );
    this.touch = new TouchControls(game, root);
    // panels.js adds openWardrobe, openGallery, openMyIslands ... to this object
    for (const [name, fn] of Object.entries(panels)) if (typeof fn === 'function') this[name] = fn.bind(this);
  }

  // ------------------------------------------------------------ helpers
  set(el, key, value, prop = 'textContent') {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    el[prop] = value;
  }

  setMode(mode) {
    this.root.dataset.mode = mode;
    this.cache.clear();
    const g = this.game;
    if (mode === 'play' || mode === 'test' || mode === 'hub') this.setRuleChips(g.session?.ruleCards || []);
    if (mode === 'build') this.refreshBuildBar();
    if (mode === 'test') this.testName.textContent = g.build?.island.name || 'your island';
    this.touch.setMode(mode);
    this.closePlayerList();
  }

  fade(on) {
    return new Promise((res) => {
      this.fader.classList.toggle('on', on);
      setTimeout(res, 230);
    });
  }

  toast(text, kind = '') {
    const t = h('div', { class: 'toast ' + kind }, text);
    this.toasts.append(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3100);
  }

  /** A big message in the middle of the screen ("Round 3!", "Knocked out!"). */
  announce(text, { color = '#ffffff', sub = '', duration = 1.8 } = {}) {
    const el = this.announceEl;
    el.firstChild.textContent = text;
    el.lastChild.textContent = sub;
    el.style.setProperty('--ac', color);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._annT);
    this._annT = setTimeout(() => el.classList.remove('show'), duration * 1000);
  }

  /** Minigame extras on the HUD: badges, hearts and a progress bar. */
  updateExtras(info, mg) {
    const badges = info.badges || [];
    const bk = JSON.stringify(badges);
    if (bk !== this._badgeKey) {
      this._badgeKey = bk;
      clear(this.hudBadges);
      for (const b of badges) this.hudBadges.append(h('span', { class: 'badge-pill', style: { '--bc': b.color || '#3b82f6' } }, b.icon ? icon(b.icon) : null, b.text));
    }
    const hk = info.hearts ? `${info.hearts.n}/${info.hearts.max}` : '';
    if (hk !== this._heartKey) {
      this._heartKey = hk;
      clear(this.hudHearts);
      if (info.hearts) for (let i = 0; i < info.hearts.max; i++) this.hudHearts.append(icon(i < info.hearts.n ? 'heart' : 'heartEmpty'));
    }
    const bar = info.bar;
    this.hudBar.classList.toggle('on', !!bar);
    if (bar) {
      const [label, track] = this.hudBar.children;
      this.set(label, 'barLabel', bar.label || '');
      const [zone, fill, mark] = track.children;
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, bar.value)) * 1000) / 10}%`;
      fill.style.background = bar.color || '#22c55e';
      zone.style.display = bar.zone ? 'block' : 'none';
      if (bar.zone) {
        zone.style.left = `${bar.zone[0] * 100}%`;
        zone.style.width = `${(bar.zone[1] - bar.zone[0]) * 100}%`;
        zone.style.background = bar.zoneColor || '';
      }
      mark.style.display = bar.mark != null ? 'block' : 'none';
      if (bar.mark != null) mark.style.left = `${bar.mark * 100}%`;
    }
    const act = mg?.actionLabel || null;
    if (this.touch.actionLabel !== act) this.touch.setAction(act);
  }

  // ------------------------------------------------------------- modals
  openModal(id, { title = '', body, cls = '', pause = true, closable = true, backdrop = true, onClose = null } = {}) {
    this.closeModal(id, true);
    const head = h('header', null,
      h('h2', null, title),
      closable ? h('button', { class: 'icon-btn x', title: 'Close (Esc)', 'aria-label': 'Close', icon: 'close', onclick: () => this.closeModal(id) }) : null);
    const box = h('div', { class: 'modal ' + cls, role: 'dialog', 'aria-label': title || id }, title || closable ? head : null, h('div', { class: 'body' }, body));
    const wrap = h('div', { class: 'modal-wrap' + (backdrop ? ' dim' : ''), 'data-id': id }, box);
    if (closable && backdrop) wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) this.closeModal(id); });
    this.layer.append(wrap);
    const m = { id, wrap, box, pause, closable, onClose };
    this.stack.push(m);
    this.game.input.clear();
    this.game.input.unlockPointer();
    requestAnimationFrame(() => wrap.classList.add('open'));
    return m;
  }

  closeModal(id, silent = false) {
    const i = this.stack.findIndex((m) => m.id === id);
    if (i < 0) return;
    const [m] = this.stack.splice(i, 1);
    m.wrap.remove();
    if (!silent) m.onClose?.();
  }

  closeTop() {
    const m = this.topModal();
    if (m && m.closable) this.closeModal(m.id);
  }

  closeAll() {
    while (this.stack.length) this.closeModal(this.stack[this.stack.length - 1].id);
  }

  topModal() {
    return this.stack[this.stack.length - 1] || null;
  }

  isOpen(id) {
    return this.stack.some((m) => m.id === id);
  }

  get modalOpen() {
    return this.stack.length > 0;
  }

  /** Should the island stop while a panel is open? (Only menus, not results.) */
  get paused() {
    return this.stack.some((m) => m.pause);
  }

  // --------------------------------------------------------------- title
  buildTitle() {
    const g = this.game;
    this.nameInput = h('input', { class: 'name-input', maxLength: 16, placeholder: 'Your name', 'aria-label': 'Your name', spellcheck: 'false', autocomplete: 'off' });
    this.nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.onPlay(); });
    this.statusPill = h('div', { class: 'status-pill' });
    this.playBtn = h('button', { class: 'btn big green play-btn', onclick: () => this.onPlay() }, icon('play'), 'Play');
    this.title = h('div', { class: 'title-screen' },
      h('div', { class: 'title-inner' },
        h('h1', { class: 'logo', 'aria-label': 'Isleforge' }, h('span', { class: 'l1' }, 'Isle'), h('span', { class: 'l2' }, 'forge')),
        h('p', { class: 'tagline' }, 'Hop between floating islands. Every island is a game, and you can build your own.'),
        h('div', { class: 'title-card' },
          h('label', { class: 'lbl' }, 'Your name'),
          h('div', { class: 'row' }, this.nameInput,
            h('button', { class: 'icon-btn dice', title: 'Random name', 'aria-label': 'Random name', icon: 'dice', onclick: () => { this.nameInput.value = randomName(); g.sound.unlock(); g.sound.play('click'); } })),
          this.playBtn,
          this.statusPill),
        h('div', { class: 'features' },
          h('div', { class: 'feat' }, icon('games'), h('b', null, 'Play'), h('span', null, 'Party games, obbies, races, disasters, a tycoon, mining, fishing and more')),
          h('div', { class: 'feat' }, icon('blocks'), h('b', null, 'Build'), h('span', null, 'Smart blocks and rule cards turn your build into a game. No code')),
          h('div', { class: 'feat' }, icon('shirt'), h('b', null, 'Style'), h('span', null, 'Earn coins and dress up your avatar')))));
    return this.title;
  }

  showTitle() {
    this.nameInput.value = this.game.profile.name;
    this.updateStatus();
    this.setMode('title');
    setTimeout(() => { if (!this.game.isTouch) this.nameInput.focus(); }, 300);
  }

  onPlay() {
    const name = cleanName(this.nameInput.value);
    if (!name) {
      this.nameInput.classList.remove('shake');
      void this.nameInput.offsetWidth;
      this.nameInput.classList.add('shake');
      this.toast('Pick a name with 2 to 16 letters or numbers', 'warn');
      return;
    }
    this.nameInput.blur();
    this.game.start(name);
  }

  updateStatus() {
    const pf = this.game.platform;
    if (!pf) return;
    const text = pf.statusText;
    this.statusPill.textContent = text;
    this.statusPill.classList.toggle('online', !!pf.online);
    this.hubStatus.textContent = text;
  }

  // ----------------------------------------------------------------- HUD
  buildHud() {
    const g = this.game;
    this.hudTitle = h('div', { class: 'hud-title' });
    this.hudObj = h('div', { class: 'hud-obj' });
    this.hudCoins = h('span', { class: 'hud-run-coins' });
    this.hudHearts = h('div', { class: 'hud-hearts' });
    this.hudBadges = h('div', { class: 'hud-badges' });
    this.announceEl = h('div', { class: 'announce', 'aria-live': 'polite' }, h('div', { class: 'ann-main' }), h('div', { class: 'ann-sub' }));
    this.hudBar = h('div', { class: 'hud-bar' }, h('span', { class: 'hb-label' }),
      h('div', { class: 'hb-track' }, h('div', { class: 'hb-zone' }), h('div', { class: 'hb-fill' }), h('div', { class: 'hb-mark' })));
    this.hubStatus = h('div', { class: 'hud-sub' });
    this.ruleChips = h('div', { class: 'rule-chips' });
    this.timerEl = h('div', { class: 'hud-timer' });
    this.lavaEl = h('div', { class: 'hud-lava' }, icon('flame'), h('span'));
    this.walletEl = h('span', { class: 'num' }, '0');
    this.playersEl = h('span', { class: 'num' }, '1');
    this.playerList = h('div', { class: 'player-list' });
    this.wallet = h('button', { class: 'chip wallet', title: 'Your coins. Spend them in the Wardrobe', onclick: () => g.state === 'hub' && this.openWardrobe() }, icon('coin'), this.walletEl);
    this.hud = h('div', { class: 'hud' },
      h('div', { class: 'hud-tl card' }, this.hudTitle, this.hubStatus, h('div', { class: 'hud-obj-row' }, this.hudObj, this.hudCoins), this.hudHearts, this.hudBadges, this.ruleChips),
      this.announceEl,
      this.hudBar,
      h('div', { class: 'hud-tc' }, this.timerEl, this.lavaEl),
      h('div', { class: 'hud-tr' },
        h('button', { class: 'chip games-btn', title: 'All games (G)', onclick: () => this.openGames() }, icon('games'), h('span', { class: 'lbl' }, 'Games')),
        this.wallet,
        h('button', { class: 'chip players', title: 'Players here', onclick: () => this.togglePlayerList() }, icon('users'), this.playersEl),
        h('button', { class: 'icon-btn menu-btn', title: 'Menu (Esc)', 'aria-label': 'Menu', icon: 'menu', onclick: () => this.openMenu() }),
        this.playerList),
      h('div', { class: 'emotes' }, EMOTES.map(([id, name, ic], i) =>
        h('button', { class: 'emote-btn', title: `${name} (${i + 1})`, 'aria-label': name, onclick: () => g.toggleEmote(id) }, icon(ic), h('kbd', null, String(i + 1))))),
      h('div', { class: 'hud-hint' }));
    this.hudHint = this.hud.lastChild;
    return this.hud;
  }

  setRuleChips(cards) {
    clear(this.ruleChips);
    const session = this.game.session;
    for (const r of cards) {
      const val = session?.rules[r.id];
      const opt = r.param?.options.find(([, v]) => v === val);
      const chip = h('span', { class: 'rule-chip', style: { '--c': r.color }, title: `${r.name}${opt ? ` (${opt[0]})` : ''}: ${r.desc}`, html: r.icon });
      this.ruleChips.append(chip);
    }
  }

  updateWallet(bump = false) {
    this.walletEl.textContent = String(this.game.profile.coins);
    if (bump) {
      this.wallet.classList.remove('bump');
      void this.wallet.offsetWidth;
      this.wallet.classList.add('bump');
    }
    if (this.isOpen('wardrobe')) this.refreshWardrobe?.();
  }

  updateHud() {
    const g = this.game;
    const mode = g.state;
    if (mode !== 'play' && mode !== 'test' && mode !== 'hub') return;
    const s = g.session;
    if (!s) return;
    this.set(this.playersEl, 'players', String(g.remotes.count + 1));
    if (mode === 'hub') {
      this.set(this.hudTitle, 'title', 'Isleforge Hub');
      this.set(this.hudObj, 'obj', 'Walk into a portal to play');
      this.set(this.hudCoins, 'coins', '');
      this.set(this.timerEl, 'timer', '');
      this.lavaEl.style.display = 'none';
      const online = Object.values(g.platform.lobbyCounts || {}).reduce((a, b) => a + b, 0);
      this.set(this.hubStatus, 'status', online > 1 ? `${online} players online` : g.platform.statusText);
      this.set(this.hudHint, 'hint', g.isTouch ? '' : 'WASD move · Space jump · Drag to look · T chat · 1-4 emotes · G games');
      this.updateExtras({}, null);
      return;
    }
    const info = s.hud();
    this.set(this.hudTitle, 'title', s.opts.name || 'Island');
    this.set(this.hubStatus, 'status', '');
    this.set(this.hudObj, 'obj', info.objective);
    this.set(this.hudCoins, 'coins', info.coins ? info.coins : '');
    this.hudCoins.style.display = info.coins ? '' : 'none';
    let timer = '';
    let urgent = false;
    if (info.timer != null) {
      timer = fmtClock(info.timer);
      urgent = info.timer <= 10;
    } else if (info.elapsed != null) timer = fmtClock(info.elapsed, true);
    this.set(this.timerEl, 'timer', timer);
    this.timerEl.classList.toggle('urgent', urgent);
    this.timerEl.classList.toggle('stopwatch', info.timer == null);
    if (info.lava != null) {
      this.lavaEl.style.display = '';
      const d = Math.max(0, info.lava);
      this.set(this.lavaEl.lastChild, 'lava', d < 0.5 ? 'Lava!' : `Lava ${d.toFixed(0)} m below`);
      this.lavaEl.classList.toggle('danger', d < 4);
    } else this.lavaEl.style.display = 'none';
    const act = s.mg?.actionLabel;
    const hint = mode === 'test'
      ? 'Testing · Enter: back to building · R: last checkpoint'
      : (g.isTouch ? '' : s.mg ? `${act ? `F or click: ${act} · ` : ''}${s.mg.hint || 'R: restart · Esc: menu'}` : 'R: back to checkpoint · V: first person · Esc: menu');
    this.set(this.hudHint, 'hint', hint);
    this.updateExtras(info, s.mg);
  }

  togglePlayerList() {
    if (this.playerList.classList.contains('open')) return this.closePlayerList();
    const g = this.game;
    clear(this.playerList);
    this.playerList.append(h('div', { class: 'pl-head' }, 'Players here'));
    this.playerList.append(h('div', { class: 'pl-row me' }, g.profile.name, h('small', null, ' (you)')));
    for (const r of g.remotes.map.values()) this.playerList.append(h('div', { class: 'pl-row' }, r.name));
    if (!g.remotes.count) this.playerList.append(h('div', { class: 'pl-empty' }, g.platform.online ? 'Nobody else is here right now.' : 'Multiplayer is off in this version.'));
    this.playerList.classList.add('open');
  }

  closePlayerList() {
    this.playerList?.classList.remove('open');
  }

  // ----------------------------------------------------------------- chat
  buildChat() {
    this.chatLog = h('div', { class: 'chat-log', 'aria-live': 'polite' });
    this.chatInput = h('input', { class: 'chat-input', maxLength: 120, placeholder: 'Say something nice (Enter to send)', 'aria-label': 'Chat message', autocomplete: 'off' });
    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const t = this.chatInput.value;
        this.chatInput.value = '';
        this.closeChat();
        if (t.trim()) this.game.sendChat(t);
      } else if (e.key === 'Escape') this.closeChat();
    });
    this.chatInput.addEventListener('blur', () => setTimeout(() => this.closeChat(), 0));
    this.chat = h('div', { class: 'chat' }, this.chatLog, this.chatInput,
      h('button', { class: 'icon-btn chat-btn', title: 'Chat (T)', 'aria-label': 'Chat', icon: 'chat', onclick: () => this.openChat() }));
    return this.chat;
  }

  openChat() {
    if (this.chatOpen) return;
    this.chatOpen = true;
    this.chat.classList.add('open');
    this.game.input.clear();
    this.game.input.unlockPointer();
    setTimeout(() => this.chatInput.focus(), 0);
  }

  closeChat() {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.chat.classList.remove('open');
    this.chatInput.blur();
  }

  chatLine(name, text, me = false) {
    this.addLine(h('div', { class: 'line' + (me ? ' me' : '') }, h('b', null, name), ' ', text));
  }

  chatSystem(text) {
    this.addLine(h('div', { class: 'line sys' }, text));
  }

  addLine(el) {
    this.chatLog.append(el);
    while (this.chatLog.children.length > 40) this.chatLog.firstChild.remove();
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }

  // ------------------------------------------------------------ build bar
  buildBuildBar() {
    const g = this.game;
    const tool = (id, label, ic, key) =>
      h('button', { class: 'tool-btn', 'data-tool': id, title: `${label} (${key})`, onclick: () => g.build?.setTool(id) }, icon(ic), h('span', { class: 'lbl' }, label));
    this.islandName = h('input', { class: 'island-name', maxLength: 32, 'aria-label': 'Island name', spellcheck: 'false', autocomplete: 'off' });
    this.islandName.addEventListener('change', () => {
      const b = g.build;
      if (!b) return;
      b.island.name = this.islandName.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 32) || 'Untitled island';
      this.islandName.value = b.island.name;
      b.markDirty();
    });
    this.islandName.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.islandName.blur(); });
    this.toolBtns = h('div', { class: 'group tools' },
      tool('place', 'Place', 'cursor', 'click'), tool('erase', 'Erase', 'erase', 'X'), tool('paint', 'Paint', 'paint', 'P'), tool('box', 'Box', 'box', 'G'));
    this.buildbar = h('div', { class: 'buildbar' },
      h('div', { class: 'group' },
        h('button', { class: 'icon-btn', title: 'Back to hub', 'aria-label': 'Back to hub', icon: 'home', onclick: () => g.goHub() }),
        this.islandName),
      this.toolBtns,
      h('div', { class: 'group' },
        h('button', { class: 'icon-btn', title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', icon: 'undo', onclick: () => g.build?.undo() }),
        h('button', { class: 'icon-btn', title: 'Redo (Ctrl+Y)', 'aria-label': 'Redo', icon: 'redo', onclick: () => g.build?.redo() })),
      h('div', { class: 'group' },
        h('button', { class: 'btn small', title: 'All blocks (Tab)', onclick: () => this.togglePalette() }, icon('blocks'), h('span', { class: 'lbl' }, 'Blocks')),
        h('button', { class: 'btn small purple', title: 'Rule cards (R)', onclick: () => this.toggleRules() }, icon('cards'), h('span', { class: 'lbl' }, 'Rules'))),
      h('div', { class: 'group' },
        h('button', { class: 'btn small green', title: 'Play-test (Enter)', onclick: () => g.startTest() }, icon('play'), h('span', { class: 'lbl' }, 'Test')),
        h('button', { class: 'btn small blue', title: 'Share and publish', onclick: () => this.openShare() }, icon('share'), h('span', { class: 'lbl' }, 'Share')),
        h('button', { class: 'icon-btn', title: 'Menu (Esc)', 'aria-label': 'Menu', icon: 'menu', onclick: () => this.openMenu() })));

    this.slots = [];
    const bar = h('div', { class: 'hotbar' });
    for (let i = 0; i < 9; i++) {
      const img = h('img', { alt: '', draggable: 'false' });
      const s = h('button', { class: 'slot', onclick: () => g.build?.selectSlot(i), 'aria-label': `Slot ${i + 1}` }, img, h('kbd', null, String(i + 1)));
      this.slots.push({ el: s, img, id: -1 });
      bar.append(s);
    }
    bar.append(h('button', { class: 'slot more', title: 'All blocks (Tab)', 'aria-label': 'All blocks', onclick: () => this.togglePalette(), icon: 'plus' }));
    this.blockInfo = h('div', { class: 'block-info' }, h('b'), h('span'));
    this.buildHint = h('div', { class: 'build-hint' });
    this.hotbar = h('div', { class: 'hotbar-wrap' }, this.blockInfo, bar, this.buildHint);
    return h('div', { class: 'build-ui' }, this.buildbar, this.hotbar);
  }

  refreshBuildBar() {
    const b = this.game.build;
    if (!b) return;
    this.islandName.value = b.island.name;
    this.updateHotbar(b);
    this.buildHint.textContent = this.game.isTouch
      ? 'Tap to use the tool · Drag to look · Jump / Down buttons to fly'
      : 'Click: place · Right-click: erase · Alt+click: copy a block · Space / Shift: fly up / down · Enter: test';
  }

  updateHotbar(b) {
    b.hotbar.forEach((id, i) => {
      const s = this.slots[i];
      if (s.id !== id) {
        s.id = id;
        s.img.src = blockIcon(id);
        s.el.title = `${BLOCKS[id]?.name || ''} (${i + 1})`;
      }
      s.el.classList.toggle('active', i === b.slot && b.tool !== 'erase');
    });
    for (const btn of this.toolBtns.children) btn.classList.toggle('active', btn.dataset.tool === b.tool);
    const def = BLOCKS[b.current];
    const toolText = { erase: 'Erase: click blocks to remove them', paint: 'Paint: click blocks to recolour them', box: 'Box: click two corners to fill' }[b.tool];
    this.blockInfo.firstChild.textContent = b.tool === 'erase' ? 'Erase' : def?.name || '';
    this.blockInfo.lastChild.textContent = toolText || def?.desc || '';
  }

  buildTestBanner() {
    this.testName = h('b');
    return h('div', { class: 'test-banner' },
      h('span', null, 'Testing ', this.testName),
      h('button', { class: 'btn small', onclick: () => this.game.stopTest() }, icon('hammer'), 'Back to building'));
  }
}

function fmtClock(t, tenths = false) {
  if (tenths) {
    const m = Math.floor(t / 60);
    const s = Math.floor((t - m * 60) * 10) / 10;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }
  const total = Math.ceil(t);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export { fmtTime };

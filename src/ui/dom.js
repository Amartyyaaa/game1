// Tiny DOM helpers. Text always goes in as text nodes, so names, chat and
// island titles from other players can never inject markup. Only the
// static icons below are set as HTML.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, sv);
        else el.style[sk] = sv;
      }
    }
    else if (k === 'icon') el.insertAdjacentHTML('afterbegin', ICONS[v] || '');
    else if (k === 'html') el.innerHTML = v; // trusted, static markup only
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (['value', 'checked', 'disabled', 'selected', 'readOnly', 'maxLength'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const clear = (el) => {
  while (el.firstChild) el.firstChild.remove();
  return el;
};

const svg = (body, filled = false) =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  coin: `<svg class="ico coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffc83d" stroke="#b86e00" stroke-width="2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#fff1a8" stroke-width="2"/></svg>`,
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  play: svg('<path d="M7 4.5v15l12.5-7.5z"/>', true),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>', true),
  build: svg('<path d="M14.5 5.5l4 4L8 20H4v-4z"/><path d="M12.5 7.5l4 4"/>'),
  hammer: svg('<path d="M14 6l4 4M3.5 20.5l9-9M12 4l3-1.5 6.5 6.5L20 12l-3-1-3 3-4-4 3-3z"/>'),
  share: svg('<circle cx="18" cy="5.5" r="2.8"/><circle cx="6" cy="12" r="2.8"/><circle cx="18" cy="18.5" r="2.8"/><path d="M8.5 10.7l7-3.9M8.5 13.3l7 3.9"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  cards: svg('<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M8 3.5h11a2 2 0 0 1 2 2V17"/>'),
  blocks: svg('<path d="M12 2.8l8 4.4v9.6l-8 4.4-8-4.4V7.2z"/><path d="M4 7.2l8 4.4 8-4.4M12 11.6v9.6"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  chat: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  home: svg('<path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  star: svg('<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z"/>', true),
  trash: svg('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>'),
  copy: svg('<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>'),
  upload: svg('<path d="M12 16V4M7 9l5-5 5 5M4.5 15v4.5h15V15"/>'),
  download: svg('<path d="M12 4v12M7 11l5 5 5-5M4.5 15v4.5h15V15"/>'),
  sparkle: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>'),
  erase: svg('<path d="M8.5 20H20M4.6 14.6l9.3-9.3a2 2 0 0 1 2.8 0l3 3a2 2 0 0 1 0 2.8L12 18.8 8.5 20 4.6 16a1 1 0 0 1 0-1.4z"/><path d="M9.5 9.7l5.8 5.8"/>'),
  paint: svg('<path d="M18.5 3.5a2.1 2.1 0 0 1 3 3L11 17l-4-4z"/><path d="M7 13c-2 0-3.5 1.5-3.5 3.5 0 1.5-.8 2.5-1.5 3 3.5.6 7-.5 7-4.5"/>'),
  box: svg('<rect x="4" y="4" width="16" height="16" rx="1.5" stroke-dasharray="3 3"/><path d="M4 4l4 4M20 20l-4-4"/>'),
  cursor: svg('<path d="M5 3.5l13 6.5-5.6 1.9L10.5 18z"/><path d="M12.6 12l5.4 5.4"/>'),
  check: svg('<path d="M4.5 12.5l5 5 10-11"/>'),
  timer: svg('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5"/>'),
  flame: svg('<path d="M12 2.5c1 3.5 6 6 6 11.5a6 6 0 0 1-12 0c0-3 1.7-4.9 3-6.6.2 2 1.2 3.1 2.3 3.1 0-3.2-.9-5.3.7-8z"/>', true),
  shirt: svg('<path d="M8 3.5L3.5 6.5 6 11l2-1v10.5h8V10l2 1 2.5-4.5L16 3.5c-.5 1.6-2 2.5-4 2.5s-3.5-.9-4-2.5z"/>'),
  gear: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
  help: svg('<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.3a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2 1-1.2 1.9v.7"/><circle cx="12" cy="17.6" r=".6" fill="currentColor"/>'),
  globe: svg('<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.8 3.8 6 3.8 9.5S14.6 18.7 12 21.5C9.4 18.7 8.2 15.5 8.2 12S9.4 5.3 12 2.5z"/>'),
  dice: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  remix: svg('<path d="M4 7h9a4 4 0 0 1 0 8H8"/><path d="M7 4L4 7l3 3M17 20l3-3-3-3"/><path d="M20 17h-9"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  wave: svg('<path d="M7 11.5V6a1.5 1.5 0 0 1 3 0v4.5M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V13M16 9.5a1.5 1.5 0 0 1 3 0V14c0 4-2.7 7-6.5 7-2.7 0-4.4-1.3-5.8-3.4L4 13.5a1.5 1.5 0 0 1 2.4-1.8L7 12.5"/>'),
  music: svg('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  party: svg('<path d="M4 20l4.5-12 7.5 7.5z"/><path d="M14 4.5c.5 1.5 0 3-1.5 3.5M19.5 10c-1.5-.5-3 0-3.5 1.5M17 3l.5 1.5M21 7l-1.5.5"/>'),
  chair: svg('<path d="M7 3.5v17M7 12h10v8.5M7 12V3.5h8.5V12"/>'),
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  heart: `<svg class="ico heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-8-5.2-8-10.8A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.7c0 5.6-8 10.8-8 10.8z" fill="#ff4d6d" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  heartEmpty: `<svg class="ico heart heart-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-8-5.2-8-10.8A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.7c0 5.6-8 10.8-8 10.8z" fill="rgba(0,0,0,0.35)" stroke="rgba(255,255,255,0.7)" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 20.5h8M9.5 17h5v3.5h-5z"/>'),
  flag: svg('<path d="M5 21V4M5 4.5c4-2 7 2 11 0v8c-4 2-7-2-11 0"/>'),
  gem: svg('<path d="M6 3.5h12l3.5 5L12 21 2.5 8.5z"/><path d="M2.5 8.5h19M9 3.5l-1.5 5L12 21l4.5-12.5-1.5-5"/>'),
  fish: svg('<path d="M3 12c3-4.5 8-6 12.5-3.5L21 5v14l-5.5-3.5C11 18 6 16.5 3 12z"/><circle cx="8.5" cy="11" r="0.9" fill="currentColor"/>'),
  pick: svg('<path d="M4 9c4-5 12-5 16 0M12 7L5 20.5"/><path d="M10.5 9.5l3 1.6"/>'),
  up: svg('<path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/>'),
  target: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>'),
  zap: svg('<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>', true),
  cake: svg('<path d="M4 20.5h16v-7H4zM4 15.5c2 1.5 4-1.5 6 0s4-1.5 6 0 2 1 4 0M12 13.5v-4M12 6.5c1-1 1-2 0-3-1 1-1 2 0 3z"/>'),
  ghost: svg('<path d="M5 20.5V11a7 7 0 0 1 14 0v9.5l-2.3-1.8-2.4 1.8-2.3-1.8-2.3 1.8-2.4-1.8z"/><circle cx="9.5" cy="11" r="1" fill="currentColor"/><circle cx="14.5" cy="11" r="1" fill="currentColor"/>'),
  games: svg('<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11.5" r="1" fill="currentColor"/><circle cx="17.5" cy="13.5" r="1" fill="currentColor"/>'),
  medal: svg('<circle cx="12" cy="15" r="5.5"/><path d="M8.5 10.5L5.5 3h4l2.5 5 2.5-5h4l-3 7.5"/><path d="M12 12.5v5"/>'),
};

export const icon = (name) => {
  const s = document.createElement('span');
  s.className = 'icon-wrap';
  s.innerHTML = ICONS[name] || '';
  return s;
};

export function fmtTime(t) {
  if (t == null || !Number.isFinite(t)) return '-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}s`;
}

export function timeAgo(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

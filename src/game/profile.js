// The player's profile: name, coins, what they own and wear, settings.
import { DEFAULT_LOOK, randomLook, sanitizeLook, SLOTS } from './cosmetics.js';
import { DEFAULT_HOTBAR } from './editor.js';
import { BLOCKS } from '../world/blocks.js';

const ADJ = ['Sunny', 'Bouncy', 'Brave', 'Cosmic', 'Fuzzy', 'Jolly', 'Lucky', 'Mighty', 'Pixel', 'Rapid', 'Snappy', 'Turbo', 'Zippy', 'Cozy', 'Witty', 'Breezy'];
const NOUN = ['Fox', 'Otter', 'Comet', 'Panda', 'Gecko', 'Rocket', 'Badger', 'Koala', 'Falcon', 'Bean', 'Yeti', 'Squid', 'Tiger', 'Llama', 'Robin', 'Moth'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const randomName = () => pick(ADJ) + pick(NOUN) + Math.floor(10 + Math.random() * 90);

export function cleanName(s) {
  const n = String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return n.length >= 2 ? n : '';
}

export function defaultProfile() {
  const owned = {};
  for (const s of SLOTS) owned[s.key] = s.items.filter((i) => i.price === 0).map((i) => i.id);
  return {
    v: 1,
    name: randomName(),
    coins: 30,
    owned,
    look: randomLook(),
    hotbar: [...DEFAULT_HOTBAR],
    settings: { sensitivity: 1, volume: 0.8, music: true, quality: 'high', tutorial: true },
    cleared: {},
    stats: { coins: 0, wins: 0, deaths: 0, blocks: 0 },
    updatedAt: Date.now(),
  };
}

/** Merge saved data over defaults, dropping anything malformed. */
export function sanitizeProfile(p) {
  const d = defaultProfile();
  if (!p || typeof p !== 'object') return d;
  const out = { ...d };
  out.name = cleanName(p.name) || d.name;
  out.coins = Number.isFinite(p.coins) ? Math.max(0, Math.floor(p.coins)) : d.coins;
  out.look = sanitizeLook(p.look || DEFAULT_LOOK);
  for (const s of SLOTS) {
    const ids = Array.isArray(p.owned?.[s.key]) ? p.owned[s.key] : [];
    out.owned[s.key] = [...new Set([...d.owned[s.key], ...ids.filter((id) => s.items.some((i) => i.id === id))])];
  }
  if (Array.isArray(p.hotbar) && p.hotbar.length === 9 && p.hotbar.every((id) => BLOCKS[id])) out.hotbar = p.hotbar;
  out.settings = { ...d.settings, ...(p.settings || {}) };
  out.cleared = p.cleared && typeof p.cleared === 'object' ? p.cleared : {};
  out.stats = { ...d.stats, ...(p.stats || {}) };
  out.updatedAt = Number(p.updatedAt) || d.updatedAt;
  return out;
}

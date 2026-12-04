// Everything a player can wear, and what it costs in coins.
// Add a new hat by listing it here and drawing it in player/avatar.js.

export const SKIN_TONES = [
  '#f7d9b9', '#eebf92', '#d9a06b', '#b97a4c', '#8d5a36', '#5c3a22',
  '#ffe066', '#9be7ff', '#b4f0a0', '#d9c2ff', '#ffadc0', '#e7ebf0',
];

export const CLOTH_COLORS = [
  '#ef4444', '#f97316', '#facc15', '#84cc16', '#22c55e', '#14b8a6',
  '#22d3ee', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#f1f5f9',
  '#94a3b8', '#475569', '#1f2937', '#7c4a2d',
];

export const HAIR_COLORS = ['#2b1d14', '#5b3a21', '#a0662f', '#e8c170', '#f2f2f2', '#e2483d', '#7c5cff', '#2ec4b6', '#ff7ab6', '#1f2937'];

export const FACES = [
  { id: 'happy', name: 'Happy', price: 0 },
  { id: 'grin', name: 'Grin', price: 0 },
  { id: 'wink', name: 'Wink', price: 20 },
  { id: 'wow', name: 'Wow', price: 30 },
  { id: 'sleepy', name: 'Sleepy', price: 30 },
  { id: 'determined', name: 'Focused', price: 40 },
  { id: 'cat', name: 'Kitty', price: 50 },
  { id: 'cool', name: 'Shades', price: 60 },
  { id: 'robot', name: 'Robot', price: 80 },
];

export const HAIRS = [
  { id: 'none', name: 'None', price: 0 },
  { id: 'short', name: 'Short', price: 0 },
  { id: 'bob', name: 'Bob', price: 20 },
  { id: 'spiky', name: 'Spiky', price: 30 },
  { id: 'long', name: 'Long', price: 30 },
  { id: 'bun', name: 'Bun', price: 40 },
];

export const HATS = [
  { id: 'none', name: 'None', price: 0 },
  { id: 'cap', name: 'Cap', price: 0 },
  { id: 'beanie', name: 'Beanie', price: 25 },
  { id: 'party', name: 'Party Hat', price: 30 },
  { id: 'antenna', name: 'Antenna', price: 40 },
  { id: 'cat', name: 'Cat Ears', price: 60 },
  { id: 'tophat', name: 'Top Hat', price: 80 },
  { id: 'horns', name: 'Horns', price: 90 },
  { id: 'wizard', name: 'Wizard Hat', price: 100 },
  { id: 'propeller', name: 'Propeller', price: 120 },
  { id: 'crown', name: 'Crown', price: 250 },
  { id: 'halo', name: 'Halo', price: 300 },
];

export const BACKS = [
  { id: 'none', name: 'None', price: 0 },
  { id: 'backpack', name: 'Backpack', price: 40 },
  { id: 'cape', name: 'Cape', price: 90 },
  { id: 'jetpack', name: 'Jetpack', price: 180 },
  { id: 'wings', name: 'Wings', price: 220 },
];

export const SLOTS = [
  { key: 'face', name: 'Face', items: FACES },
  { key: 'hair', name: 'Hair', items: HAIRS },
  { key: 'hat', name: 'Hat', items: HATS },
  { key: 'back', name: 'Back', items: BACKS },
];

export const DEFAULT_LOOK = {
  skin: '#eebf92', shirt: '#3b82f6', pants: '#1f2937', hairColor: '#5b3a21',
  face: 'happy', hair: 'short', hat: 'none', back: 'none',
};

export function itemPrice(slot, id) {
  const s = SLOTS.find((x) => x.key === slot);
  return s?.items.find((i) => i.id === id)?.price ?? 0;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function randomLook() {
  return {
    skin: pick(SKIN_TONES.slice(0, 6)),
    shirt: pick(CLOTH_COLORS),
    pants: pick(['#1f2937', '#475569', '#3b82f6', '#7c4a2d', '#14b8a6']),
    hairColor: pick(HAIR_COLORS.slice(0, 5)),
    face: pick(['happy', 'grin']),
    hair: pick(['short', 'none']),
    hat: pick(['none', 'cap']),
    back: 'none',
  };
}

/** Keep only known values, so data from other players can't break anything. */
export function sanitizeLook(l) {
  const out = { ...DEFAULT_LOOK };
  if (!l || typeof l !== 'object') return out;
  const isColor = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
  for (const k of ['skin', 'shirt', 'pants', 'hairColor']) if (isColor(l[k])) out[k] = l[k];
  for (const s of SLOTS) if (s.items.some((i) => i.id === l[s.key])) out[s.key] = l[s.key];
  return out;
}

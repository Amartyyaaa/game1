// Rule Cards: stack them on an island to turn a build into a game mode.
// Rising Lava + Double Jump = a tower escape. Coin Rush + Countdown = a
// treasure hunt. Moon Gravity + Night = a dreamy parkour run. No code needed.
//
// An island stores its rules as a small object, e.g.
//   { lava: 'normal', double: true, timer: 90 }
// A key that is present means the card is on; the value is its setting.

const icon = (body, filled = false) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const RULES = [
  {
    id: 'lava', name: 'Rising Lava', color: '#ff5a1f',
    desc: 'Lava creeps up from below. Keep climbing!',
    icon: icon('<path d="M12 2.5c1 3.5 6 6 6 11.5a6 6 0 0 1-12 0c0-3 1.7-4.9 3-6.6.2 2 1.2 3.1 2.3 3.1 0-3.2-.9-5.3.7-8z"/>', true),
    param: { label: 'Speed', options: [['Slow', 'slow'], ['Normal', 'normal'], ['Fast', 'fast']], default: 'normal' },
  },
  {
    id: 'double', name: 'Double Jump', color: '#22c55e',
    desc: 'Press Jump again in mid-air.',
    icon: icon('<path d="M6 13l6-6 6 6M6 19l6-6 6 6"/>'),
  },
  {
    id: 'glider', name: 'Glider', color: '#06b6d4',
    desc: 'Hold Jump while falling to glide.',
    icon: icon('<path d="M2.5 10.5c5.5-5.5 13.5-5.5 19 0M5 10l7 10 7-10M12 6.5V20"/>'),
  },
  {
    id: 'moon', name: 'Moon Gravity', color: '#8b5cf6',
    desc: 'Floaty, sky-high jumps.',
    icon: icon('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5z"/>', true),
  },
  {
    id: 'speed', name: 'Speed Up', color: '#84cc16',
    desc: 'Everyone runs 50% faster.',
    icon: icon('<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>', true),
  },
  {
    id: 'tiny', name: 'Tiny', color: '#ec4899',
    desc: 'Shrink to half size: squeeze through 1-block gaps.',
    icon: icon('<path d="M4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/>'),
  },
  {
    id: 'coins', name: 'Coin Rush', color: '#eab308',
    desc: 'Collect every coin to win.',
    icon: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/>'),
  },
  {
    id: 'timer', name: 'Countdown', color: '#f59e0b',
    desc: 'Beat the clock. With no finish, survive until it runs out.',
    icon: icon('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 2.5h5"/>'),
    param: { label: 'Time', options: [['60s', 60], ['90s', 90], ['2 min', 120], ['3 min', 180], ['4 min', 240]], default: 90 },
  },
  {
    id: 'night', name: 'Night', color: '#4f46e5',
    desc: 'Darkness falls. Lamps and lava glow.',
    icon: icon('<path d="M12 3l2.5 5.4 5.9.7-4.4 4 1.2 5.9L12 16.3 6.8 19l1.2-5.9-4.4-4 5.9-.7z"/>', true),
  },
  {
    id: 'hardcore', name: 'One Life', color: '#ef4444',
    desc: 'No checkpoints. Fall once and start over.',
    icon: icon('<path d="M12 20.5s-8-5.2-8-10.8A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.7c0 5.6-8 10.8-8 10.8z"/>', true),
  },
];

export const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

export const LAVA_SPEEDS = { slow: 0.35, normal: 0.6, fast: 0.95 };

/** Keep only valid rules (islands can come from other players). */
export function sanitizeRules(rules) {
  const out = {};
  if (!rules || typeof rules !== 'object') return out;
  for (const r of RULES) {
    if (!(r.id in rules) || rules[r.id] === false || rules[r.id] == null) continue;
    if (r.param) {
      const ok = r.param.options.some(([, v]) => v === rules[r.id]);
      out[r.id] = ok ? rules[r.id] : r.param.default;
    } else out[r.id] = true;
  }
  return out;
}

/** Movement modifiers for the player controller. */
export function rulesToMods(rules) {
  return {
    gravity: rules.moon ? 0.42 : 1,
    speed: rules.speed ? 1.5 : 1,
    jump: 1,
    doubleJump: !!rules.double,
    glider: !!rules.glider,
    tiny: !!rules.tiny,
  };
}

/** What you have to do to win, given the rules and what's on the island. */
export function objectiveFor(rules, counts) {
  if (rules.coins && counts.coins > 0) return { type: 'coins', total: counts.coins, text: 'Collect every coin' };
  if (counts.finish > 0) return { type: 'finish', text: 'Reach the finish' };
  if (rules.timer || rules.lava) return { type: 'survive', seconds: rules.timer || 60, text: 'Survive' };
  return { type: 'explore', text: 'Explore' };
}

export function ruleNames(rules) {
  return RULES.filter((r) => r.id in rules).map((r) => r.name);
}

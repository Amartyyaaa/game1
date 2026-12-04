// Every minigame, by the type name islands use in their `minigame` config.
const REGISTRY = {};

export function registerMinigame(type, cls) {
  REGISTRY[type] = cls;
}

export function createMinigame(cfg, session) {
  const Cls = REGISTRY[cfg?.type];
  if (!Cls) {
    console.warn('Unknown minigame', cfg?.type);
    return null;
  }
  return new Cls(session, cfg);
}

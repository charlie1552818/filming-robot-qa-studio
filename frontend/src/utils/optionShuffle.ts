export interface ShuffledOptionEntry<T> {
  item: T;
  originalKey: string;
  displayKey: string;
}

export interface ShuffledOptionResult<T> {
  entries: ShuffledOptionEntry<T>[];
  isShuffled: boolean;
  origToDisplay: Record<string, string>;
  displayToOrig: Record<string, string>;
}

const SESSION_SALT_KEY = 'filming-qa-shuffle-salt-v1';
const DISPLAY_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function getSessionShuffleSalt(): number {
  try {
    const existing = window.sessionStorage.getItem(SESSION_SALT_KEY);
    if (existing && /^\d+$/.test(existing)) return Number(existing);
    const fresh = Math.floor(Math.random() * 899999) + 100000;
    window.sessionStorage.setItem(SESSION_SALT_KEY, String(fresh));
    return fresh;
  } catch {
    return 246813;
  }
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildShuffledOptions<T>(
  items: T[],
  getKey: (item: T) => string,
  seedKey: string,
  roundNumber: number,
  retryNonce: number,
  sessionSalt: number,
  enabled = true,
): ShuffledOptionResult<T> {
  let ordered = [...items];
  let isShuffled = false;

  if (enabled && ordered.length >= 2) {
    const seed = hashSeed(`${seedKey}|r=${roundNumber}|n=${retryNonce}|s=${sessionSalt}`);
    const rng = mulberry32(seed);
    for (let i = ordered.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = ordered[i];
      ordered[i] = ordered[j];
      ordered[j] = tmp;
    }
    const sameAsOrig = ordered.every((it, idx) => getKey(it) === getKey(items[idx]));
    if (sameAsOrig) {
      const shift = 1 + (seed % (ordered.length - 1));
      ordered = [...ordered.slice(shift), ...ordered.slice(0, shift)];
    }
    isShuffled = !ordered.every((it, idx) => getKey(it) === getKey(items[idx]));
  }

  const origToDisplay: Record<string, string> = {};
  const displayToOrig: Record<string, string> = {};
  const entries: ShuffledOptionEntry<T>[] = ordered.map((item, idx) => {
    const originalKey = getKey(item);
    const displayKey = DISPLAY_LETTERS[idx] ?? originalKey;
    origToDisplay[originalKey] = displayKey;
    displayToOrig[displayKey] = originalKey;
    return { item, originalKey, displayKey };
  });

  return { entries, isShuffled, origToDisplay, displayToOrig };
}

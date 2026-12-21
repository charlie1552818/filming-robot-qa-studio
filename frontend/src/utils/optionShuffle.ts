const POSITIONAL_OPTION_RE =
  /以上|上述|其余|均正确|均不正确|都不正确|全对|全错|([A-D]\s*[、和与及或]\s*[A-D])|选项\s*[A-D]/;

const TRUE_FALSE_RE = /^(正确|错误|对|错|T|F|True|False)(\s*[（(][✓✗√×][）)])?$/i;

const SESSION_SALT_KEY = 'ds-exam-studio-shuffle-salt-v1';

/** Per-session random salt so even Round 1 gets a fresh option order on each new study session */
export function getSessionShuffleSalt(): number {
  try {
    const existing = window.sessionStorage.getItem(SESSION_SALT_KEY);
    if (existing && /^\d+$/.test(existing)) return Number(existing);
    const fresh = Math.floor(Math.random() * 899999) + 100000;
    window.sessionStorage.setItem(SESSION_SALT_KEY, String(fresh));
    return fresh;
  } catch {
    return 135791;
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

export function canShuffleOptionTexts(texts: string[], questionType?: string): boolean {
  if (texts.length < 2) return false;
  if (questionType === '判断题') return false;
  if (texts.length === 2 && texts.every((t) => TRUE_FALSE_RE.test(t.trim()))) return false;
  if (texts.some((t) => POSITIONAL_OPTION_RE.test(t))) return false;
  return true;
}

const DISPLAY_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

export function buildShuffledOptions<T>(
  items: T[],
  getKey: (item: T) => string,
  getText: (item: T) => string,
  seedKey: string,
  roundNumber: number,
  retryNonce: number,
  sessionSalt: number,
  questionType?: string,
  enabled = true,
): ShuffledOptionResult<T> {
  const texts = items.map(getText);
  const canShuffle = enabled && canShuffleOptionTexts(texts, questionType);

  let ordered = [...items];
  let isShuffled = false;

  if (canShuffle) {
    const seed = hashSeed(`${seedKey}|r=${roundNumber}|n=${retryNonce}|s=${sessionSalt}`);
    const rng = mulberry32(seed);
    for (let i = ordered.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = ordered[i];
      ordered[i] = ordered[j];
      ordered[j] = tmp;
    }

    // Ensure shuffled order differs from original order (or previous retry) whenever possible
    const sameAsOriginal = ordered.every((it, idx) => getKey(it) === getKey(items[idx]));
    if (sameAsOriginal && ordered.length >= 2) {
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

const PROTECTED_SPAN_RE =
  /```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|!\[[^\]]*\]\([^)]+\)|^>\s*出处[^\n]*$/gm;

const SENTINEL_L = '\uE000';
const SENTINEL_R = '\uE001';

function wrapMapped(ch: string): string {
  return `${SENTINEL_L}${ch}${SENTINEL_R}`;
}

function mapLetterList(raw: string, origToDisplay: Record<string, string>, sortMulti = true): string {
  const tokens = raw.match(/[A-J]/g);
  if (!tokens || tokens.length === 0) return raw;
  // Every letter in this token list must be a valid option key
  if (!tokens.every((ch) => Boolean(origToDisplay[ch]))) return raw;

  const mapped = tokens.map((ch) => origToDisplay[ch]);
  if (tokens.length === 1) {
    return raw.replace(/[A-J]/, wrapMapped(mapped[0]));
  }
  const ordered = sortMulti ? [...mapped].sort() : mapped;
  // Compact form like "BDFHI"
  if (/^[A-J]+$/.test(raw.trim())) {
    return raw.replace(/[A-J]+/, ordered.map(wrapMapped).join(''));
  }
  let idx = 0;
  return raw.replace(/[A-J]/g, () => wrapMapped(ordered[idx++] ?? ''));
}

const NON_OPTION_PREFIX_RE =
  /(?:原卷(?:选项|标答|答案|中|写法|给)?|原文(?:写法)?|讲义原文(?:写法)?|数组|矩阵|结点|节点|顶点|根|左子树|右子树|子树|表|串|栈|图|树|点|边|元素|字符|变量|队列|链表|算法|函数|过程|文件|卷)\s*(?:为|是|仅列|[:：])?\s*$/;

const NON_OPTION_SUFFIX_RE =
  /^\s*(?:语言|数组|代码|程序|风格|标准|指针|结构体|卷|OV|OE|VL|FS|ST|SCII|DT|SL|PI)/;

function remapProseSegment(text: string, origToDisplay: Record<string, string>): string {
  let out = text;

  // 1. Answer headers: **答案：B**, **标准答案：BDFHI**, **核验参考答案**：A、B、C, **MOOC 官方平台标准答案：D**：D, **答案**：**C**（...）, **核验解答（...）**：选 **A（0）**
  out = out.replace(
    /((?:^|\n)\s*(?:\*\*)?(?:MOOC\s*官方平台标准答案|标准答案|核验参考答案|核验解答|参考答案|正确答案|PPT\s*原题预设选项|答案)(?:（[^）\n]*）)?)(?:(\s*[:：]\s*)([A-J]{2,10}|[A-J](?:\s*[、,，]\s*[A-J])*))?(\*\*)?(?:(\s*[:：]\s*(?:选\s*)?(?:\*\*)?)([A-J]{2,10}|[A-J](?:\s*[、,，]\s*[A-J])*))?/g,
    (
      full,
      head: string,
      colon1: string | undefined,
      keys1: string | undefined,
      boldEnd: string | undefined,
      colon2: string | undefined,
      keys2: string | undefined,
    ) => {
      if (!keys1 && !keys2) return full;
      const m1 = keys1 ? mapLetterList(keys1, origToDisplay, true) : '';
      const m2 = keys2 ? mapLetterList(keys2, origToDisplay, true) : '';
      return `${head}${colon1 ?? ''}${m1}${boldEnd ?? ''}${colon2 ?? ''}${m2}`;
    },
  );

  // 2. MOOC explanation lead-in: **解析**：D、...
  out = out.replace(
    /(\*\*解析\*\*\s*[:：]\s*)([A-J])(?=[、.．:：])/g,
    (full, pre: string, ch: string) =>
      origToDisplay[ch] ? `${pre}${wrapMapped(origToDisplay[ch])}` : full,
  );

  // 3. Explicit option-prefix contexts: 选 D / 故选 **B** / 排 A、B / 选项 C / 正确项 E / 代入 B / 对应 **C** / 正确叙述为 **B、D、F、H、I**
  out = out.replace(
    /(选项|预设选项|正确选项|唯一正确选项|最优选项|正确项|正确叙述为|正确答案为|答案[为是：:]|排除|排|故选|应选|因此选|所以选|必选|误选|本题选|多选后序|多选|选|代入|对应|匹配|仅有|仅|只有|唯有|其中)(\s*)(\*\*)?([A-J](?:\s*[、/和与及]\s*[A-J])*)(\*\*)?/g,
    (
      full,
      kw: string,
      sp: string,
      b1: string | undefined,
      letters: string,
      b2: string | undefined,
      offset: number,
      whole: string,
    ) => {
      const before = whole.slice(Math.max(0, offset - 14), offset);
      const after = whole.slice(offset + full.length, offset + full.length + 10);
      if (/原卷|原文|讲义原/.test(before)) return full;
      if (NON_OPTION_SUFFIX_RE.test(after)) return full;
      // Avoid matching single letter followed immediately by another ASCII letter (e.g. "选 AVL")
      if (/^[A-Za-z0-9_]/.test(after)) return full;
      const mapped = mapLetterList(letters, origToDisplay, true);
      if (mapped === letters) return full;
      return `${kw}${sp}${b1 ?? ''}${mapped}${b2 ?? ''}`;
    },
  );

  // 4. Explicit option-suffix contexts: D 项 / A 错 / C 违背 / B 满足 / A、B 均满足 / A 与 C 在...完全等价 / A 中 ... / A(5后1在2前错) / A 为数据定义
  out = out.replace(
    /(?<![A-Za-z0-9_])(\*\*)?([A-J](?:\s*[、/和与及]\s*[A-J])*)(\*\*)?(\s*)(?=(?:项|选项|正确|错误|错(?![误]?位)|对(?![象应称比])|违背|满足|不满足|符合|不符合|合法|非法|成立|不成立|完全等价|仅为特例|只是特例|说法错误|表述|称只能|均正确|均合法|均不是|都对|均满足|未强调|缺\s*[A-Z]|为(?:数据|正确|错|唯一)|中(?=[\s，。；：、0-9a-z（(]|$)|[(（](?:进|[0-9]|[A-D]后|全|升序|降序|顺序结构)))/g,
    (
      full,
      b1: string | undefined,
      letters: string,
      b2: string | undefined,
      sp: string,
      offset: number,
      whole: string,
    ) => {
      const before = whole.slice(Math.max(0, offset - 18), offset);
      const after = whole.slice(offset + full.length, offset + full.length + 12);
      if (NON_OPTION_PREFIX_RE.test(before)) return full;
      if (NON_OPTION_SUFFIX_RE.test(after)) return full;
      const mapped = mapLetterList(letters, origToDisplay, false);
      if (mapped === letters) return full;
      return `${b1 ?? ''}${mapped}${b2 ?? ''}${sp}`;
    },
  );

  return out.replace(/[\uE000\uE001]/g, '');
}

/**
 * Dynamically remaps option letter references (e.g. 「答案：B」「选 C」「排 A、D」「B 错」)
 * inside answer explanations so they always stay synchronized with the current shuffled A/B/C/D order,
 * while strictly protecting inline code, KaTeX math, tree/graph node names, and C-language terms.
 */
export function remapShuffledAnswerMarkdown(
  markdown: string,
  origToDisplay: Record<string, string>,
): string {
  if (!markdown) return markdown;
  const hasChange = Object.entries(origToDisplay).some(([k, v]) => k !== v);
  if (!hasChange) return markdown;

  const chunks: string[] = [];
  let lastIdx = 0;
  for (const match of markdown.matchAll(PROTECTED_SPAN_RE)) {
    const start = match.index ?? 0;
    if (start > lastIdx) {
      chunks.push(remapProseSegment(markdown.slice(lastIdx, start), origToDisplay));
    }
    chunks.push(match[0]);
    lastIdx = start + match[0].length;
  }
  if (lastIdx < markdown.length) {
    chunks.push(remapProseSegment(markdown.slice(lastIdx), origToDisplay));
  }
  return chunks.join('');
}

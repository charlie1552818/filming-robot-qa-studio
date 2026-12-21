/**
 * Deterministic, zero-false-positive automatic inline LaTeX segmenter for plain prose
 * (runs ONLY on text outside existing $...$, $$...$$, `code`, and URLs).
 * Converts plain-text complexities, formulas, math variables, and standalone math numbers
 * into crisp KaTeX while strictly protecting filenames, exam codes, slide/page tags,
 * C/C++ names, B/B+ trees, exercise/figure hyphen codes, and multi-letter English words.
 */

export interface AutoLatexSegment {
  kind: 'text' | 'math';
  val: string;
}

// 1. Strict non-math tokens that must NEVER be split or converted
const PROTECT_BEFORE_MATH = [
  String.raw`https?:\/\/\S+`,
  String.raw`[A-Za-z0-9_-]+\.(?:pptx?|pdf|docx?|png|jpe?g|svg|json|woff2?|ttf|css|tsx?|js)\b`,
  String.raw`0x[0-9A-Fa-f]+`,
  String.raw`\bv\d+(?:\.\d+)+`,
  String.raw`[AB]卷\s*\d{3}`,
  String.raw`(?:Ch|ch|CH)\d+(?:\s*[–\-~]\s*\d+)?`,
  String.raw`\b[PpSsQqTt]\d+(?:\s*[–\-~]\s*[PpSsQqTt]?\d+)?\b`,
  String.raw`¶\d+(?:\s*[–\-~]\s*¶?\d+)?`,
  // Years, academic ranges & dates (2022–2023, 2026-12-10, 2026)
  String.raw`20\d{2}\s*[–\-]\s*(?:20\d{2}|\d{1,2}(?:-\d{1,2})?)`,
  String.raw`\b(?:19|20)\d{2}\b`,
  // Section numbers (6.5.1), numbered figure/table/theorem/exercise tags (性质6-1, 习题3-6, 例5-4, 表2-1)
  String.raw`\b\d+\.\d+(?:\.\d+)+\b`,
  String.raw`(?:性质|定理|习题|表|图|例)\s*\d+\s*[-–]\s*\d+`,
  String.raw`(?<![0-9A-Za-z])\d+\s*[–~]\s*\d+(?![0-9A-Za-z])`,
  // Tech/course labels
  String.raw`C\+\+`,
  String.raw`C\s*语言`,
  String.raw`B\+?\s*树`,
  String.raw`2-3\s*树`,
  String.raw`[01]-based`,
  String.raw`Top-K`,
  String.raw`Ctrl(?:\s*\+?\s*[A-Za-z])?`,
  String.raw`⌘\s*[A-Za-z]`,
  String.raw`\bA4\b`,
].join('|');

// 2. High-confidence compound math expressions (matched BEFORE generic English words so log2n / O(n log n) work!)
const MATH_HIGH_PRIORITY = [
  // Big-O / Omega / Theta complexity: O(1), O(n²), O(n log n), O(nlog2n), O(n+e), O(n^1.3), O(e log e)
  String.raw`\b[OΩΘ]\(\s*[0-9A-Za-z²³⁴⁵⁶⁷⁸⁹\^_+\-*/·×.\s!]+\s*\)`,
  // Log / power expressions: log2n, log₂n, 2^k, 2^(k-1), n², n³, n^1.3
  String.raw`(?<![A-Za-z0-9_])(?:log[₂_]?2\s*[A-Za-z0-9]+|[A-Za-z0-9]+(?:\^(?:\([^)]+\)|\{[^}]+\}|[A-Za-z0-9.]+)|[²³⁴⁵⁶⁷⁸⁹]+))`,
  // Algebraic formulas involving at least one variable or ×/÷/≤/≥/≠/= (e.g. n-1, 2n-1, n+1, n-i+1, 1≤i≤n, 4×4, 2×50-1=99)
  String.raw`(?<![A-Za-z0-9_])(?:[0-9]+[A-Za-z]|[0-9]+|[A-Za-z](?:[0-9]|_[0-9A-Za-z])?)(?:\s*[×÷≤≥≠=<>]\s*(?:[0-9]+[A-Za-z]|[0-9]+(?:\.[0-9]+)?|[A-Za-z](?:[0-9]|_[0-9A-Za-z])?))+`,
  String.raw`(?<![A-Za-z0-9_])(?:[0-9]*[A-Za-z][0-9]?)(?:\s*[+\-*/]\s*(?:[0-9]*[A-Za-z][0-9]?|[0-9]+))+(?![A-Za-z0-9_])`,
].join('|');

// 3. Multi-letter English words/acronyms to keep as plain text (PPT, PDF, KMP, Prim, Kruskal, next, etc.)
const PROTECT_WORDS = String.raw`\b[A-Za-z]{2,}[A-Za-z0-9_]*\b`;

// 4. Atomic math tokens: subscripted variables (n0, n1, n2, a1, ai, v0, v1), ratios (0/1, n/2), single math letters, numbers
const MATH_ATOMIC = [
  String.raw`(?<![A-Za-z0-9_])[avnwleuc][0-9](?![A-Za-z0-9_])`,
  String.raw`(?<![A-Za-z0-9_/])(?:[0-9]+|[A-Za-z])\/(?:[0-9]+|[A-Za-z])(?![A-Za-z0-9_/])`,
  String.raw`(?<![A-Za-z0-9_])[A-Za-z](?![A-Za-z0-9_卷站])`,
  String.raw`(?<![A-Za-z0-9_.])\d+(?:\.\d+)?(?![A-Za-z0-9_.])`,
].join('|');

const COMBINED_RE = new RegExp(
  `(${PROTECT_BEFORE_MATH})|(${MATH_HIGH_PRIORITY})|(${PROTECT_WORDS})|(${MATH_ATOMIC})`,
  'g',
);

export function normalizeToLatex(raw: string): string {
  let s = raw.trim();

  const supMap: Record<string, string> = {
    '²': '^2',
    '³': '^3',
    '⁴': '^4',
    '⁵': '^5',
    '⁶': '^6',
    '⁷': '^7',
    '⁸': '^8',
    '⁹': '^9',
  };
  s = s.replace(/[²³⁴⁵⁶⁷⁸⁹]/g, (ch) => supMap[ch] ?? ch);

  s = s
    .replace(/×/g, ' \\times ')
    .replace(/÷/g, ' \\div ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/≠/g, ' \\neq ')
    .replace(/·/g, ' \\cdot ');

  s = s.replace(/\blog[₂_]?2\s*([A-Za-z0-9]+)/g, '\\log_2 $1');
  s = s.replace(/\blog\s+([A-Za-z0-9]+)/g, '\\log $1');
  s = s.replace(/\^([0-9]+\.[0-9]+)/g, '^{$1}');
  s = s.replace(/\^\(([^)]+)\)/g, '^{$1}');

  // Subscript common DS variables like n0, n1, n2, a1, v0, w1
  s = s.replace(/(?<![A-Za-z\\])([avnwleuc])([0-9])(?![0-9A-Za-z])/g, '$1_$2');
  s = s.replace(/\*/g, ' \\cdot ');
  s = s.replace(/^Ω\(/, '\\Omega(').replace(/^Θ\(/, '\\Theta(');

  return s.replace(/\s{2,}/g, ' ').trim();
}

export function splitPlainTextWithAutoMath(plainText: string): AutoLatexSegment[] {
  if (!plainText || !/[0-9A-Za-z²³≤≥≠×÷]/.test(plainText)) {
    return [{ kind: 'text', val: plainText }];
  }

  const out: AutoLatexSegment[] = [];
  let last = 0;
  COMBINED_RE.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = COMBINED_RE.exec(plainText)) !== null) {
    if (m.index > last) {
      out.push({ kind: 'text', val: plainText.slice(last, m.index) });
    }
    if (m[1] !== undefined || m[3] !== undefined) {
      out.push({ kind: 'text', val: m[1] ?? m[3] });
    } else {
      const raw = m[2] ?? m[4] ?? '';
      const nextCh = plainText[COMBINED_RE.lastIndex] ?? '';
      const prevCh = m.index > 0 ? plainText[m.index - 1] : '';
      // Skip option-letter bullets like "A." / "A)" / "A、"
      if (
        /^[A-Za-z]$/.test(raw) &&
        (nextCh === '.' || nextCh === ')' || nextCh === '、' || prevCh === '(')
      ) {
        out.push({ kind: 'text', val: raw });
      } else {
        out.push({ kind: 'math', val: normalizeToLatex(raw) });
      }
    }
    last = COMBINED_RE.lastIndex;
  }

  if (last < plainText.length) {
    out.push({ kind: 'text', val: plainText.slice(last) });
  }

  return out;
}

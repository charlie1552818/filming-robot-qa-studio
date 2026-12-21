import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import { BookOpen, Check, ChevronDown, Copy, X } from 'lucide-react';
import type { TextbookLocator, VerbatimCitation } from '../types';
import { splitPlainTextWithAutoMath } from '../utils/autoLatex';

function safeRenderKatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      throwOnError: false,
      displayMode,
      strict: 'ignore',
    });
  } catch {
    return expr;
  }
}

type InlineToken =
  | { kind: 'text'; val: string }
  | { kind: 'math'; val: string; display: boolean }
  | { kind: 'code'; val: string }
  | { kind: 'bold'; val: string };

function tokenizeInline(segment: string): InlineToken[] {
  const out: InlineToken[] = [];
  const re =
    /\$\$([^$]+)\$\$|\$([^$\n]+)\$|`([^`\n]+)`|\*\*([^*\n]+)\*\*|(\\(?:sum(?:_\{[^{}]+\})?(?:\^\{[^{}]+\})?|prod(?:_\{[^{}]+\})?(?:\^\{[^{}]+\})?|frac\{[^{}]+\}\{[^{}]+\}|(?:text|mathrm|operatorname|mathbf)\{[^{}]+\}|(?:times|cdot|sim|le|leq|ge|geq|neq|ne|approx|pm|infty|dots|cdots|ldots|to|rightarrow|leftarrow|Rightarrow|in|notin|subset|cup|cap|lfloor|rfloor|lceil|rceil|log_2|log|quad|qquad)\b|[{},;]))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(segment)) !== null) {
    if (m.index > last) {
      for (const seg of splitPlainTextWithAutoMath(segment.slice(last, m.index))) {
        if (seg.kind === 'math') {
          out.push({ kind: 'math', val: seg.val, display: false });
        } else {
          out.push({ kind: 'text', val: seg.val });
        }
      }
    }
    if (m[1] !== undefined) {
      out.push({ kind: 'math', val: m[1], display: true });
    } else if (m[2] !== undefined) {
      out.push({ kind: 'math', val: m[2], display: false });
    } else if (m[3] !== undefined) {
      out.push({ kind: 'code', val: m[3] });
    } else if (m[4] !== undefined) {
      out.push({ kind: 'bold', val: m[4] });
    } else if (m[5] !== undefined) {
      out.push({ kind: 'math', val: m[5], display: false });
    }
    last = re.lastIndex;
  }
  if (last < segment.length) {
    for (const seg of splitPlainTextWithAutoMath(segment.slice(last))) {
      if (seg.kind === 'math') {
        out.push({ kind: 'math', val: seg.val, display: false });
      } else {
        out.push({ kind: 'text', val: seg.val });
      }
    }
  }
  return out;
}

function renderTokens(tokens: InlineToken[]) {
  return tokens.map((tok, i) => {
    if (tok.kind === 'math') {
      return (
        <span
          key={i}
          className={tok.display ? 'katex-display-wrap' : 'katex-inline-wrap'}
          dangerouslySetInnerHTML={{ __html: safeRenderKatex(tok.val, tok.display) }}
        />
      );
    }
    if (tok.kind === 'code') {
      return (
        <code key={i} className="inline-code">
          {tok.val}
        </code>
      );
    }
    if (tok.kind === 'bold') {
      return <strong key={i}>{tok.val}</strong>;
    }
    return <Fragment key={i}>{tok.val}</Fragment>;
  });
}

function cleanSnippetRaw(text: string, stripBoxDrawing: boolean): string {
  let out = text;
  if (stripBoxDrawing) {
    out = out
      .replace(/[┌┐└┘├┤┬┴┼─━═]{2,}/g, ' ')
      .replace(/\s*[│┃║]\s*/g, ' · ')
      .replace(/^\s*·\s*|\s*·\s*$/g, '')
      .replace(/(\s*·\s*){2,}/g, ' · ')
      .replace(/\s{2,}/g, ' ');
  }
  return out;
}

interface HighlightSlice {
  text: string;
  marked: boolean;
}

/**
 * Splits full raw text by one or more `||`-separated highlight phrases BEFORE math/code tokenization,
 * so golden-orange <mark> works cleanly even when the highlighted key sentence spans $...$ formulas or `code`.
 */
function splitByHighlights(raw: string, highlight?: string): HighlightSlice[] {
  if (!highlight || !highlight.trim()) {
    return [{ text: raw, marked: false }];
  }
  const phrases = highlight
    .split('||')
    .map((p) => p.trim())
    .filter(Boolean);
  if (phrases.length === 0) {
    return [{ text: raw, marked: false }];
  }

  const lowerRaw = raw.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const phrase of phrases) {
    const lowerP = phrase.toLowerCase();
    let pos = lowerRaw.indexOf(lowerP, 0);
    while (pos !== -1) {
      ranges.push([pos, pos + phrase.length]);
      pos = lowerRaw.indexOf(lowerP, pos + phrase.length);
    }
  }
  if (ranges.length === 0) {
    return [{ text: raw, marked: false }];
  }

  // Protect $$...$$ and $...$ math spans so a highlight never splits math delimiters in half
  const mathSpans: Array<[number, number]> = [];
  const mathRe = /\$\$[^$]+\$\$|\$[^$\n]+\$/g;
  let mm: RegExpExecArray | null;
  while ((mm = mathRe.exec(raw)) !== null) {
    mathSpans.push([mm.index, mm.index + mm[0].length]);
  }
  const snappedRanges: Array<[number, number]> = ranges.map(([s, e]) => {
    let ns = s;
    let ne = e;
    for (const [ms, me] of mathSpans) {
      if (ns < me && ne > ms) {
        ns = Math.min(ns, ms);
        ne = Math.max(ne, me);
      }
    }
    return [ns, ne];
  });

  // Sort and merge overlapping intervals
  snappedRanges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [snappedRanges[0]];
  for (let i = 1; i < snappedRanges.length; i += 1) {
    const prev = merged[merged.length - 1];
    if (snappedRanges[i][0] <= prev[1]) {
      prev[1] = Math.max(prev[1], snappedRanges[i][1]);
    } else {
      merged.push(snappedRanges[i]);
    }
  }

  const slices: HighlightSlice[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      slices.push({ text: raw.slice(cursor, start), marked: false });
    }
    slices.push({ text: raw.slice(start, end), marked: true });
    cursor = end;
  }
  if (cursor < raw.length) {
    slices.push({ text: raw.slice(cursor), marked: false });
  }
  return slices;
}

/**
 * Renders verbatim textbook quotes and search snippets cleanly:
 * - Preserves golden-orange <mark className="verbatim-mark"> across formulas, code spans, and bold text
 * - Supports single highlight phrase or `||`-separated multi-phrase highlights
 * - Parses $$...$$, $...$, `code`, **bold**, and bare LaTeX commands via KaTeX
 */
export function HighlightedText({
  text,
  highlight,
  cleanBoxDrawing = false,
}: {
  text: string;
  highlight?: string;
  cleanBoxDrawing?: boolean;
}) {
  const renderedSlices = useMemo(() => {
    const cleaned = cleanSnippetRaw(text, cleanBoxDrawing);
    return splitByHighlights(cleaned, highlight).map((sl) => ({
      marked: sl.marked,
      tokens: tokenizeInline(sl.text),
    }));
  }, [text, highlight, cleanBoxDrawing]);

  return (
    <>
      {renderedSlices.map((sl, idx) =>
        sl.marked ? (
          <mark key={idx} className="verbatim-mark">
            {renderTokens(sl.tokens)}
          </mark>
        ) : (
          <Fragment key={idx}>{renderTokens(sl.tokens)}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * Compact book-margin citation chip matching the warm editorial textbook ledger:
 * e.g. `📖 P2 · 1.1 数据结构的基础概念 · ¶27 ⌄`
 * Clicking opens a crisp popover with full Word file name, Ctrl+F prefix, Copy & Open Context.
 */
export function LocatorBar({
  locator,
  onOpenContext,
  compactParaOnly = false,
  hideContextBtn = false,
}: {
  locator: TextbookLocator;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  compactParaOnly?: boolean;
  hideContextBtn?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(locator.searchPrefix);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = locator.searchPrefix;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const pageLabel = locator.page || '教材';
  const cleanSection = (locator.section || locator.chapter)
    .replace(/\s*[•·]\s*\d+\s*[•·]?\s*$/, '')
    .replace(/\s*\*\(注：[^)]*\)\*\s*/g, '')
    .trim();
  const shortDoc = locator.docFile.replace('Data_Structures_Textbook_', '');
  const chipText = compactParaOnly
    ? `¶${locator.paraIndex}`
    : `${pageLabel} · ${cleanSection} · ¶${locator.paraIndex}`;

  return (
    <div ref={wrapRef} className="cite-chip-wrap">
      <div className="cite-chip-row">
        <button
          type="button"
          className="cite-chip"
          aria-expanded={open}
          title={`${shortDoc}（${pageLabel} · ${cleanSection}）— 点击查看段首与原书上下文`}
          onClick={() => setOpen((v) => !v)}
        >
          <BookOpen size={13} aria-hidden="true" />
          <span className="cite-chip__label num">{chipText}</span>
          <ChevronDown size={13} aria-hidden="true" />
        </button>

        {!hideContextBtn && (
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            onClick={() => onOpenContext(locator.corpusId)}
          >
            <span>原书上下文</span>
          </button>
        )}
      </div>

      {open && (
        <div className="cite-popover" role="dialog" aria-label="教材逐字定位详情">
          <div className="cite-popover__head">
            <span className="cite-popover__title num">
              教材 Word · {pageLabel} · 第 {locator.paraIndex} 段
            </span>
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="关闭定位气泡"
              onClick={() => setOpen(false)}
            >
              <X size={13} aria-hidden="true" />
            </button>
          </div>

          <div className="cite-popover__meta">
            <span>{locator.chapter}</span>
            <span aria-hidden="true">›</span>
            <span>{cleanSection}</span>
          </div>

          <div className="cite-popover__file">
            <span>原件：</span>
            <code className="inline-code">{shortDoc}</code>
          </div>

          <div className="cite-popover__prefix">
            <span className="cite-popover__prefix-lbl">Word Ctrl+F 搜索段首</span>
            <code className="inline-code">{locator.searchPrefix}</code>
          </div>

          <div className="cite-popover__actions">
            <button type="button" className="btn btn--secondary btn--sm" onClick={handleCopy}>
              {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              <span>{copied ? '已复制段首' : '复制搜索段首'}</span>
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                setOpen(false);
                onOpenContext(locator.corpusId);
              }}
            >
              <BookOpen size={13} aria-hidden="true" />
              <span>打开原书上下文</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function VerbatimCitationBlock({
  citation,
  onOpenContext,
}: {
  citation: VerbatimCitation;
  onOpenContext: (corpusId: string, highlight?: string) => void;
}) {
  return (
    <div className="verbatim-cite-block">
      <div className="verbatim-cite-quote">
        「<HighlightedText text={citation.quote} />」
      </div>
      <LocatorBar
        locator={citation}
        onOpenContext={(id) => onOpenContext(id, citation.quote)}
      />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronUp, Copy, Highlighter } from 'lucide-react';
import type {
  CardAnchor,
  KnowledgeCard,
  QuestionTextbookRef,
  UserAnnotationState,
} from '../types';
import { HighlightedText, LocatorBar } from './VerbatimLocatorBar';
import { RichInline } from './RichExamContent';

export interface LedgerAnchorEntry {
  anchor: CardAnchor;
  noteKey: string;
  cardId: string;
  cardTitle: string;
  syllabusTag: string;
}

/** Build a fast O(1) lookup map from corpusId -> curated verbatim textbook ledger entry */
export function buildLedgerAnchorMap(cards: KnowledgeCard[]): Map<string, LedgerAnchorEntry> {
  const map = new Map<string, LedgerAnchorEntry>();
  for (const card of cards) {
    card.anchors.forEach((anchor, idx) => {
      if (!map.has(anchor.corpusId)) {
        map.set(anchor.corpusId, {
          anchor,
          noteKey: `${card.id}-a-${idx}`,
          cardId: card.id,
          cardTitle: card.title,
          syllabusTag: card.syllabusTag,
        });
      }
    });
  }
  return map;
}

async function copyPrefixToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
}

interface FolioCardProps {
  id?: string;
  anchor: CardAnchor;
  noteKey: string;
  indexBadge?: string;
  topicTag?: string;
  priorityTag?: string;
  marginNoteOverride?: string;
  highlightOverride?: string;
  isChecked: boolean;
  customNote: string;
  compactParaOnly?: boolean;
  compactLayout?: boolean;
  cardBadge?: { syllabusTag: string; title: string; onClick: () => void };
  nextActionLabel?: string;
  onCompleteAndNext?: () => void;
  onToggleChecked: (key: string) => void;
  onUpdateCustomNote: (key: string, note: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
}

/**
 * Unified two-column golden-orange textbook highlight + `[批] 建议写在该段书旁` card.
 * Shared across 考点精读, 真题精讲 (26 problems), and 在线刷题 (all 1,084 questions).
 */
export function TextbookFolioCard({
  id,
  anchor,
  noteKey,
  indexBadge,
  topicTag,
  priorityTag,
  marginNoteOverride,
  highlightOverride,
  isChecked,
  customNote,
  compactParaOnly = false,
  compactLayout = false,
  cardBadge,
  nextActionLabel,
  onCompleteAndNext,
  onToggleChecked,
  onUpdateCustomNote,
  onOpenContext,
}: FolioCardProps) {
  const [copiedPrefix, setCopiedPrefix] = useState(false);
  const [touchedSaved, setTouchedSaved] = useState(false);

  const effectiveHighlight = highlightOverride || anchor.highlight;
  const trimmedOverride = marginNoteOverride?.trim() || '';
  const trimmedBase = anchor.marginNote?.trim() || '';
  const hasDualMarginNote = Boolean(trimmedOverride && trimmedBase && trimmedOverride !== trimmedBase);
  const effectiveMarginNote = trimmedOverride || trimmedBase;
  const effectivePriority = priorityTag || anchor.priorityTag || '★ 必背核心';
  const isSaved = touchedSaved || customNote.trim().length > 0;
  const pageText = anchor.page || '教材';

  const handleCopyPrefix = async () => {
    await copyPrefixToClipboard(anchor.searchPrefix);
    setCopiedPrefix(true);
    window.setTimeout(() => setCopiedPrefix(false), 1600);
  };

  return (
    <article
      id={id}
      className={[
        'folio-pair',
        isChecked ? 'folio-pair--done' : '',
        compactLayout ? 'folio-pair--compact' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Left Column: Verbatim Textbook Quote with Golden-Orange Highlight */}
      <div className="role-card role-card--textbook folio-pair__quote">
        <header className="folio-quote-head">
          <div className="folio-quote-head__left">
            {indexBadge && <span className="folio-index-pill num">{indexBadge}</span>}
            <span className="folio-page-pill num">
              {pageText} · ¶{anchor.paraIndex}
            </span>
            <span className="folio-priority-pill">{effectivePriority}</span>
            {topicTag && (
              <span
                className={
                  topicTag.startsWith('跨章')
                    ? 'folio-topic-pill folio-topic-pill--cross'
                    : 'folio-topic-pill'
                }
              >
                {topicTag}
              </span>
            )}
          </div>

          <button
            type="button"
            className="folio-copy-btn"
            onClick={handleCopyPrefix}
            title={`复制 Word Ctrl+F 搜索段首：${anchor.searchPrefix}`}
          >
            {copiedPrefix ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            <span>{copiedPrefix ? '已复制段首' : '复制段首'}</span>
          </button>
        </header>

        {cardBadge && (
          <div className="folio-pair__top-meta">
            <button
              type="button"
              className="folio-card-link"
              onClick={cardBadge.onClick}
              title="切到该考点卡片查看课件要点与关联真题"
            >
              <span>{cardBadge.syllabusTag}</span>
              <span aria-hidden="true">·</span>
              <RichInline text={cardBadge.title} />
              <ArrowUpRight size={12} aria-hidden="true" />
            </button>
          </div>
        )}

        <p className="textbook-quote-body">
          <HighlightedText text={anchor.fullText} highlight={effectiveHighlight} />
        </p>

        <LocatorBar
          locator={anchor}
          compactParaOnly={compactParaOnly}
          hideContextBtn
          onOpenContext={(cid) => onOpenContext(cid, effectiveHighlight.split('||')[0])}
        />
      </div>

      {/* Right Column: [批] Copy-Ready Margin Annotation + Synced Personal Note */}
      <aside className="folio-pair__note" aria-label="教材书旁批注">
        <div className="folio-pair__note-head">
          <span className="folio-pair__note-title">
            <span className="margin-badge-char" aria-hidden="true">
              批
            </span>
            <span>建议写在该段书旁</span>
          </span>
          <label className={isChecked ? 'check-pill check-pill--checked' : 'check-pill'}>
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => onToggleChecked(noteKey)}
            />
            <span className="check-pill__box" aria-hidden="true">
              {isChecked && <Check size={12} />}
            </span>
            <span>{isChecked ? '已勾到书上' : '标记已勾'}</span>
          </label>
        </div>

        <p className="margin-note-body">
          <RichInline text={effectiveMarginNote} />
        </p>

        {hasDualMarginNote && (
          <p className="margin-note-general">
            <strong className="margin-note-general__lbl">教材通则：</strong>
            <RichInline text={trimmedBase} />
          </p>
        )}

        <div className="note-editor">
          <label htmlFor={`note-${id ?? noteKey}`} className="visually-hidden">
            补充我自己的易错提醒或纸质书页码记号
          </label>
          <textarea
            id={`note-${id ?? noteKey}`}
            className="textarea folio-textarea"
            rows={2}
            placeholder="补充我自己的易错提醒或纸质书页码记号…"
            value={customNote}
            onChange={(e) => {
              onUpdateCustomNote(noteKey, e.target.value);
              setTouchedSaved(true);
            }}
          />
          <div className="note-editor__foot">
            {isSaved ? (
              <span className="autosave-badge">
                <Check size={12} aria-hidden="true" />
                已自动保存到本机
              </span>
            ) : (
              <span className="autosave-hint">输入即自动保存到本机</span>
            )}

            {onCompleteAndNext ? (
              <button
                type="button"
                className="folio-next-btn"
                onClick={() => {
                  if (!isChecked) onToggleChecked(noteKey);
                  onCompleteAndNext();
                }}
              >
                <span>{nextActionLabel ?? '勾完跳下一处'}</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="folio-next-btn"
                onClick={() => onOpenContext(anchor.corpusId, effectiveHighlight.split('||')[0])}
              >
                <BookOpen size={13} aria-hidden="true" />
                <span>原书上下文</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </article>
  );
}

interface AnswerFolioSectionProps {
  scopeId: string;
  refs?: QuestionTextbookRef[];
  anchorMap: Map<string, LedgerAnchorEntry>;
  userState: UserAnnotationState;
  heading?: string;
  compactLayout?: boolean;
  onToggleChecked: (key: string) => void;
  onUpdateCustomNote: (key: string, note: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onNextQuestion?: () => void;
}

/**
 * Renders the complete Golden-Orange Textbook Highlight + Margin Annotation block
 * directly inside any question's Standard Answer / Explanation panel.
 */
export function AnswerTextbookFolioSection({
  scopeId,
  refs,
  anchorMap,
  userState,
  heading = '本题对应教材金橙原句与书旁批注',
  compactLayout = false,
  onToggleChecked,
  onUpdateCustomNote,
  onOpenContext,
  onNextQuestion,
}: AnswerFolioSectionProps) {
  // Default ALL expanded (zero truncation); offer fold toggle only when > 4 citations
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(false);
  }, [scopeId]);

  if (!refs || refs.length === 0 || anchorMap.size === 0) return null;

  const resolved = refs
    .map((ref) => {
      const entry = anchorMap.get(ref.corpusId);
      if (!entry) return null;
      return { ref, entry };
    })
    .filter((x): x is { ref: QuestionTextbookRef; entry: LedgerAnchorEntry } => Boolean(x));

  if (resolved.length === 0) return null;

  const doneCount = resolved.filter(({ entry }) => Boolean(userState.checkedIds[entry.noteKey])).length;
  const canFold = resolved.length > 4;
  const visible = canFold && collapsed ? resolved.slice(0, 4) : resolved;

  return (
    <section className="answer-folio-section" aria-label={heading}>
      <div className="answer-folio-section__head">
        <div className="answer-folio-section__title-row">
          <span className="book-mark-pill">
            <Highlighter size={13} aria-hidden="true" />
            <span>教材金橙勾画 · 书旁批注</span>
          </span>
          <h4 className="answer-folio-section__title">{heading}</h4>
        </div>
        <div className="answer-folio-section__actions">
          <span className="badge num">
            已勾 {doneCount} / {resolved.length} 处（与考点精读实时同步）
          </span>
          {canFold && (
            <button
              type="button"
              className="answer-folio-toggle"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? (
                <>
                  <ChevronDown size={13} aria-hidden="true" />
                  <span>展开全部 {resolved.length} 处</span>
                </>
              ) : (
                <>
                  <ChevronUp size={13} aria-hidden="true" />
                  <span>收起至前 4 处</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="folio-stack">
        {visible.map(({ ref, entry }, idx) => {
          const domId = `ans-folio-${scopeId}-${idx}`;
          const nextDomId = idx < visible.length - 1 ? `ans-folio-${scopeId}-${idx + 1}` : null;
          const handleNext = nextDomId
            ? () => {
                document.getElementById(nextDomId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            : onNextQuestion;
          const nextLabel = nextDomId ? '勾完跳下一处' : onNextQuestion ? '勾完看下一题' : undefined;

          return (
            <TextbookFolioCard
              key={`${scopeId}-${entry.anchor.corpusId}-${idx}`}
              id={domId}
              anchor={entry.anchor}
              noteKey={entry.noteKey}
              indexBadge={resolved.length > 1 ? `考点 ${idx + 1}/${resolved.length}` : undefined}
              topicTag={ref.topicTag}
              priorityTag={ref.priorityTag ?? entry.anchor.priorityTag}
              marginNoteOverride={ref.marginNote}
              highlightOverride={ref.highlightOverride}
              isChecked={Boolean(userState.checkedIds[entry.noteKey])}
              customNote={userState.customNotes[entry.noteKey] ?? ''}
              compactLayout={compactLayout}
              nextActionLabel={nextLabel}
              onCompleteAndNext={handleNext}
              onToggleChecked={onToggleChecked}
              onUpdateCustomNote={onUpdateCustomNote}
              onOpenContext={onOpenContext}
            />
          );
        })}
      </div>

      {canFold && collapsed && (
        <button
          type="button"
          className="answer-folio-expand-bar"
          onClick={() => setCollapsed(false)}
        >
          <ChevronDown size={14} aria-hidden="true" />
          <span>展开其余 {resolved.length - 4} 处教材金橙原句与书旁批注（共 {resolved.length} 处）</span>
        </button>
      )}
    </section>
  );
}

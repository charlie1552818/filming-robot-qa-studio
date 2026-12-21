import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Highlighter,
  Layers,
  ListFilter,
  Network,
  Presentation,
  Search,
  X,
} from 'lucide-react';
import type { CardAnchor, Chapter, KnowledgeCard, Problem, UserAnnotationState } from '../types';
import type { MindMapHotspot } from '../utils/vaultRuntimeStore';
import { TextbookFolioCard } from './TextbookFolioCard';
import { RichInline } from './RichExamContent';
import { parsePptRefChips } from '../utils/pptRefParser';
import { EmptyState, MobileSheet, ScrollStrip } from './UiPrimitives';

interface Props {
  chapters: Chapter[];
  cards: KnowledgeCard[];
  problems: Problem[];
  selectedChapter: string;
  selectedCardId: string;
  focusedTopic: MindMapHotspot | null;
  userState: UserAnnotationState;
  onSelectChapter: (chId: string) => void;
  onSelectCard: (cardId: string) => void;
  onClearFocusedTopic: () => void;
  onReturnToMindMap: (mapId: string) => void;
  onToggleChecked: (key: string) => void;
  onUpdateCustomNote: (key: string, note: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
  onJumpToProblem: (problemId: string) => void;
}

type StudioMode = 'walkthrough' | 'cards';
type MarkFilter = 'all' | 'todo' | 'done';

interface WalkthroughItem {
  noteKey: string;
  card: KnowledgeCard;
  anchor: CardAnchor;
  anchorIdx: number;
  pageNum: number;
  bookChapterNum: number;
  bookChapterLabel: string;
}

function parsePageNum(page?: string): number {
  if (!page) return 9999;
  const m = page.match(/\d+/);
  return m ? Number(m[0]) : 9999;
}

function resolveBookChapter(_pageNum: number, cardChapterId: string): { num: number; label: string } {
  const map: Record<string, { num: number; label: string }> = {
    ch1: { num: 1, label: '模块 1 · 空间标定与 6.1 接手' },
    ch2: { num: 2, label: '模块 2 · 3D 机械臂与 ESP32' },
    ch3: { num: 3, label: '模块 3 · 双机 HTTP/UDP 通信' },
    ch4: { num: 4, label: '模块 4 · 端侧视觉与 MP4 解码' },
    ch5: { num: 5, label: '模块 5 · 独立评测与学长评审' },
    ch6: { num: 6, label: '模块 6 · 顶会论文与系统课程计划' },
  };
  return map[cardChapterId] ?? { num: 6, label: '项目综合模块' };
}

export function KnowledgeStudio({
  chapters,
  cards,
  problems,
  selectedChapter,
  selectedCardId,
  focusedTopic,
  userState,
  onSelectChapter,
  onSelectCard,
  onClearFocusedTopic,
  onReturnToMindMap,
  onToggleChecked,
  onUpdateCustomNote,
  onOpenContext,
  onOpenPptRef,
  onJumpToProblem,
}: Props) {
  const [studioMode, setStudioMode] = useState<StudioMode>(() => {
    if (focusedTopic) return 'walkthrough';
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('mode') === 'cards') return 'cards';
    } catch {
      // ignore
    }
    return 'walkthrough';
  });
  const [markFilter, setMarkFilter] = useState<MarkFilter>('all');
  const [filterText, setFilterText] = useState('');
  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  // Whenever user jumps in from a Mind Map node, ensure we land cleanly in full walkthrough mode showing all highlights for that node
  useEffect(() => {
    if (focusedTopic) {
      setStudioMode('walkthrough');
      setMarkFilter('all');
      setFilterText('');
    }
  }, [focusedTopic?.id]);

  const focusedCorpusSet = useMemo(
    () => (focusedTopic ? new Set(focusedTopic.corpusIds) : null),
    [focusedTopic],
  );

  // Build full-book page-ordered ledger (P1 -> P357) across all cards
  const allWalkthroughItems = useMemo<WalkthroughItem[]>(() => {
    const out: WalkthroughItem[] = [];
    for (const card of cards) {
      card.anchors.forEach((anchor, anchorIdx) => {
        const pageNum = parsePageNum(anchor.page);
        const bc = resolveBookChapter(pageNum, card.chapterId);
        out.push({
          noteKey: `${card.id}-a-${anchorIdx}`,
          card,
          anchor,
          anchorIdx,
          pageNum,
          bookChapterNum: bc.num,
          bookChapterLabel: bc.label,
        });
      });
    }
    out.sort(
      (a, b) =>
        a.pageNum - b.pageNum ||
        a.anchor.paraIndex - b.anchor.paraIndex ||
        a.noteKey.localeCompare(b.noteKey),
    );
    return out;
  }, [cards]);

  const totalBookAnchors = allWalkthroughItems.length;
  const totalBookChecked = useMemo(
    () => allWalkthroughItems.filter((it) => Boolean(userState.checkedIds[it.noteKey])).length,
    [allWalkthroughItems, userState.checkedIds],
  );
  const bookProgressPct =
    totalBookAnchors > 0 ? Math.round((totalBookChecked / totalBookAnchors) * 100) : 0;

  const scopeWalkthroughItems = useMemo(() => {
    if (focusedCorpusSet) {
      return allWalkthroughItems.filter((it) => focusedCorpusSet.has(it.anchor.corpusId));
    }
    return allWalkthroughItems.filter(
      (it) => selectedChapter === 'all' || it.card.chapterId === selectedChapter,
    );
  }, [allWalkthroughItems, focusedCorpusSet, selectedChapter]);

  const filteredWalkthroughItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return scopeWalkthroughItems.filter((it) => {
      const done = Boolean(userState.checkedIds[it.noteKey]);
      if (markFilter === 'todo' && done) return false;
      if (markFilter === 'done' && !done) return false;
      if (!q) return true;
      return (
        it.anchor.fullText.toLowerCase().includes(q) ||
        it.anchor.highlight.toLowerCase().includes(q) ||
        it.anchor.marginNote.toLowerCase().includes(q) ||
        it.anchor.page.toLowerCase().includes(q) ||
        it.anchor.section.toLowerCase().includes(q) ||
        it.card.title.toLowerCase().includes(q)
      );
    });
  }, [scopeWalkthroughItems, markFilter, filterText, userState.checkedIds]);

  const focusedTopicMeta = useMemo(() => {
    if (!focusedTopic) return null;
    const total = scopeWalkthroughItems.length;
    const done = scopeWalkthroughItems.filter((it) => Boolean(userState.checkedIds[it.noteKey])).length;
    const firstP = scopeWalkthroughItems[0]?.anchor.page;
    const lastP = scopeWalkthroughItems[total - 1]?.anchor.page;
    const pageSpan = firstP && lastP ? (firstP === lastP ? firstP : `${firstP}–${lastP}`) : '';
    const chTotal =
      focusedTopic.chapterId === 'all'
        ? totalBookAnchors
        : allWalkthroughItems.filter((it) => it.card.chapterId === focusedTopic.chapterId).length;
    return { total, done, pageSpan, chTotal };
  }, [focusedTopic, scopeWalkthroughItems, userState.checkedIds, totalBookAnchors, allWalkthroughItems]);

  const walkthroughGroups = useMemo(() => {
    const map = new Map<
      number,
      {
        bookChapterNum: number;
        label: string;
        items: WalkthroughItem[];
        doneCount: number;
      }
    >();
    for (const it of filteredWalkthroughItems) {
      let g = map.get(it.bookChapterNum);
      if (!g) {
        g = {
          bookChapterNum: it.bookChapterNum,
          label: it.bookChapterLabel,
          items: [],
          doneCount: 0,
        };
        map.set(it.bookChapterNum, g);
      }
      g.items.push(it);
      if (userState.checkedIds[it.noteKey]) g.doneCount += 1;
    }
    return Array.from(map.values()).sort((a, b) => a.bookChapterNum - b.bookChapterNum);
  }, [filteredWalkthroughItems, userState.checkedIds]);

  const visibleCards = useMemo(() => {
    return cards.filter((c) => {
      if (selectedChapter !== 'all' && c.chapterId !== selectedChapter) return false;
      if (!filterText.trim()) return true;
      const q = filterText.trim().toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.syllabusTag.toLowerCase().includes(q) ||
        c.pptPriority.points.some((p) => p.toLowerCase().includes(q)) ||
        c.anchors.some(
          (a) =>
            a.fullText.toLowerCase().includes(q) ||
            a.highlight.toLowerCase().includes(q) ||
            a.marginNote.toLowerCase().includes(q),
        )
      );
    });
  }, [cards, selectedChapter, filterText]);

  const activeIndex = useMemo(() => {
    const idx = visibleCards.findIndex((c) => c.id === selectedCardId);
    return idx >= 0 ? idx : 0;
  }, [visibleCards, selectedCardId]);

  const activeCard = visibleCards[activeIndex] ?? null;

  const activeChapterObj = activeCard
    ? chapters.find((ch) => ch.id === activeCard.chapterId)
    : chapters.find((ch) => ch.id === selectedChapter);

  const groupedByChapter = useMemo(() => {
    const groups: Array<{
      chapter: Chapter;
      cards: KnowledgeCard[];
      doneAnchors: number;
      totalAnchors: number;
    }> = [];
    for (const ch of chapters) {
      const chCards = visibleCards.filter((c) => c.chapterId === ch.id);
      if (chCards.length === 0) continue;
      let doneAnchors = 0;
      let totalAnchors = 0;
      for (const c of chCards) {
        totalAnchors += c.anchors.length;
        doneAnchors += c.anchors.filter((_, idx) => Boolean(userState.checkedIds[`${c.id}-a-${idx}`])).length;
      }
      groups.push({ chapter: ch, cards: chCards, doneAnchors, totalAnchors });
    }
    return groups;
  }, [chapters, visibleCards, userState.checkedIds]);

  const problemMap = useMemo(() => {
    const m = new Map<string, Problem>();
    problems.forEach((p) => m.set(p.id, p));
    return m;
  }, [problems]);

  const handleJumpNextUnchecked = () => {
    const nextTodo = filteredWalkthroughItems.find((it) => !userState.checkedIds[it.noteKey]);
    if (!nextTodo) return;
    const el = document.getElementById(`folio-${nextTodo.noteKey}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const renderFolioRow = (
    anc: CardAnchor,
    noteKey: string,
    opts?: {
      compactParaOnly?: boolean;
      cardBadge?: KnowledgeCard;
      nextDomId?: string;
    },
  ) => {
    const isChecked = !!userState.checkedIds[noteKey];
    const customNote = userState.customNotes[noteKey] ?? '';
    return (
      <TextbookFolioCard
        key={noteKey}
        id={`folio-${noteKey}`}
        anchor={anc}
        noteKey={noteKey}
        priorityTag={anc.priorityTag}
        isChecked={isChecked}
        customNote={customNote}
        compactParaOnly={opts?.compactParaOnly}
        cardBadge={
          opts?.cardBadge
            ? {
                syllabusTag: opts.cardBadge.syllabusTag,
                title: opts.cardBadge.title,
                onClick: () => {
                  onClearFocusedTopic();
                  onSelectCard(opts.cardBadge!.id);
                  setStudioMode('cards');
                },
              }
            : undefined
        }
        nextActionLabel={opts?.nextDomId ? '勾完跳下一处' : undefined}
        onCompleteAndNext={
          opts?.nextDomId
            ? () => {
                document
                  .getElementById(opts.nextDomId!)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            : undefined
        }
        onToggleChecked={onToggleChecked}
        onUpdateCustomNote={onUpdateCustomNote}
        onOpenContext={onOpenContext}
      />
    );
  };

  const renderSidebarBody = (onPicked?: () => void) => (
    <>
      <div className="rail-search">
        <div className="search-field">
          <Search size={14} className="search-field__icon" aria-hidden="true" />
          <label htmlFor="kc-search" className="visually-hidden">
            筛选考纲知识点或关键词
          </label>
          <input
            id="kc-search"
            type="search"
            className="search-field__input"
            placeholder="搜考点、页码或教材原词…"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
          {filterText && (
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="清空考点搜索"
              onClick={() => setFilterText('')}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {visibleCards.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={20} />}
          title="无匹配考点卡"
          description="试试重置章节或关键词筛选。"
          action={
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setFilterText('');
                onSelectChapter('all');
              }}
            >
              重置筛选
            </button>
          }
        />
      ) : (
        <div className="rail-groups">
          {groupedByChapter.map(({ chapter, cards: chCards, doneAnchors, totalAnchors }) => {
            const pct = totalAnchors > 0 ? Math.round((doneAnchors / totalAnchors) * 100) : 0;
            return (
              <div key={chapter.id} className="rail-group">
                <div className="rail-group__head">
                  <span className="rail-group__title">
                    {chapter.num === 8 ? '第8–9章' : `第${chapter.num}章`} · {chapter.title}
                  </span>
                  <span className="rail-group__pct num">
                    {doneAnchors}/{totalAnchors}
                  </span>
                </div>
                <div className="mini-progress" aria-hidden="true">
                  <span className="mini-progress__fill book-progress__fill" style={{ width: `${pct}%` }} />
                </div>

                <ul className="rail-list">
                  {chCards.map((card) => {
                    const doneCount = card.anchors.filter(
                      (_, idx) => userState.checkedIds[`${card.id}-a-${idx}`],
                    ).length;
                    const mastered = card.anchors.length > 0 && doneCount === card.anchors.length;
                    const active = activeCard?.id === card.id;
                    return (
                      <li key={card.id} className="rail-item">
                        <button
                          type="button"
                          className={active ? 'rail-item__btn rail-item__btn--active' : 'rail-item__btn'}
                          aria-current={active ? 'true' : undefined}
                          onClick={() => {
                            onSelectCard(card.id);
                            onPicked?.();
                          }}
                        >
                          <div className="rail-item__top">
                            <span className="rail-item__title">
                              <RichInline text={card.title} />
                            </span>
                            {mastered && (
                              <CheckCircle2
                                size={15}
                                className="rail-item__check"
                                aria-label="本卡已全部抄到书上"
                              />
                            )}
                          </div>
                          <span className="rail-item__sub num">
                            已抄批注 {doneCount}/{card.anchors.length}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const todoCountInScope = useMemo(
    () => scopeWalkthroughItems.filter((it) => !userState.checkedIds[it.noteKey]).length,
    [scopeWalkthroughItems, userState.checkedIds],
  );
  const doneCountInScope = useMemo(
    () => scopeWalkthroughItems.filter((it) => Boolean(userState.checkedIds[it.noteKey])).length,
    [scopeWalkthroughItems, userState.checkedIds],
  );

  return (
    <div className="studio-page">
      {/* Guided Full-Book Highlighting Header Bar */}
      <section className="book-walkthrough-bar" aria-label="带过教材勾画总控">
        <div className="book-walkthrough-bar__main">
          <div className="book-walkthrough-bar__title-row">
            <span className="book-mark-pill">
              <Highlighter size={14} aria-hidden="true" />
              <span>金橙色勾教材工作台</span>
            </span>
            <h1 className="book-walkthrough-bar__title">完整带过教材 · 第 1–9 章（P1–P357）</h1>
          </div>
          <p className="book-walkthrough-bar__desc">
            左栏原书逐字正文并用<mark className="verbatim-mark">金橙色荧光笔</mark>标出核心必考句，右栏附「建议写在该段书旁」速记批注；拿着纸质教材从第 1 页顺着勾到第 357 页，每勾完一段勾选「标记已抄」。
          </p>
          <div className="book-walkthrough-bar__meter">
            <div className="book-progress" aria-label={`全书勾画进度 ${bookProgressPct}%`}>
              <span
                className="book-progress__fill"
                style={{ width: `${bookProgressPct}%` }}
              />
            </div>
            <span className="book-walkthrough-bar__stat num">
              全书已抄 <strong>{totalBookChecked}</strong> / {totalBookAnchors} 处（{bookProgressPct}%）
            </span>
          </div>
        </div>

        <div className="book-walkthrough-bar__controls">
          <div className="segmented segmented--book-mode" role="group" aria-label="切换勾教材视图">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studioMode === 'walkthrough'}
              onClick={() => setStudioMode('walkthrough')}
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>全书逐页带过（P1→P357）</span>
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studioMode === 'cards'}
              onClick={() => {
                onClearFocusedTopic();
                setStudioMode('cards');
              }}
            >
              <Layers size={14} aria-hidden="true" />
              <span>按考点卡片精读（{cards.length}卡）</span>
            </button>
          </div>
        </div>
      </section>

      <div className="toolbar-row">
        {studioMode === 'cards' && (
          <button
            type="button"
            className="btn btn--secondary btn--sm mobile-only-btn"
            onClick={() => setMobileRailOpen(true)}
          >
            <ListFilter size={15} aria-hidden="true" />
            <span>目录（{visibleCards.length}）</span>
          </button>
        )}

        <ScrollStrip role="group" ariaLabel="按章节筛选教材考点" className="toolbar-row__strip">
          <button
            type="button"
            className={!focusedTopic && selectedChapter === 'all' ? 'chip chip--active' : 'chip'}
            aria-pressed={!focusedTopic && selectedChapter === 'all'}
            onClick={() => {
              onClearFocusedTopic();
              onSelectChapter('all');
            }}
          >
            全书 1–9 章 <span className="chip__count num">{totalBookAnchors}</span>
          </button>
          {chapters.map((ch) => {
            const chTotal = cards
              .filter((c) => c.chapterId === ch.id)
              .reduce((acc, c) => acc + c.anchors.length, 0);
            const activeChip = !focusedTopic && selectedChapter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                className={activeChip ? 'chip chip--active' : 'chip'}
                aria-pressed={activeChip}
                onClick={() => {
                  onClearFocusedTopic();
                  onSelectChapter(ch.id);
                }}
              >
                {ch.num === 8 ? '第8–9章' : `第${ch.num}章`} {ch.title}{' '}
                <span className="chip__count num">{chTotal}</span>
              </button>
            );
          })}
        </ScrollStrip>
      </div>

      {/* Focused Mind-Map Node Banner (when jumping directly from any of the 164 vector mind map boxes) */}
      {focusedTopic && focusedTopicMeta && studioMode === 'walkthrough' && (
        <section className="topic-focus-banner" aria-label="思维导图节点直达批注">
          <div className="topic-focus-banner__top">
            <div className="topic-focus-banner__eyebrow">
              <span className="book-mark-pill">
                <Network size={13} aria-hidden="true" />
                <span>思维导图框格直达 · 无死角教材金橙批注</span>
              </span>
              {focusedTopic.badge && (
                <span className="badge badge--accent">{focusedTopic.badge}</span>
              )}
              <span className="badge num">
                本节点共 {focusedTopicMeta.total} 处（已抄 {focusedTopicMeta.done}/{focusedTopicMeta.total}）
                {focusedTopicMeta.pageSpan ? ` · ${focusedTopicMeta.pageSpan}` : ''}
              </span>
            </div>

            <div className="btn-group">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onReturnToMindMap(focusedTopic.mapId)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>返回原思维导图</span>
              </button>
              {focusedTopic.chapterId !== 'all' && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    onClearFocusedTopic();
                    onSelectChapter(focusedTopic.chapterId);
                  }}
                >
                  <span>展开本章全部（{focusedTopicMeta.chTotal} 处）</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  onClearFocusedTopic();
                  onSelectChapter('all');
                }}
              >
                <span>查看全书 1–9 章</span>
              </button>
            </div>
          </div>

          <h2 className="topic-focus-banner__title">「{focusedTopic.label}」</h2>

          {(focusedTopic.linkedProblemId || focusedTopic.pptRef) && (
            <div className="topic-focus-banner__links">
              <span className="topic-focus-banner__links-label">关联实战资源：</span>
              {focusedTopic.linkedProblemId && (
                <button
                  type="button"
                  className="btn btn--primary btn--xs"
                  onClick={() => onJumpToProblem(focusedTopic.linkedProblemId!)}
                >
                  <ClipboardCheck size={13} aria-hidden="true" />
                  <span>直达关联广工 A 卷真题精讲</span>
                </button>
              )}
              {focusedTopic.pptRef && (
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() =>
                    onOpenPptRef(focusedTopic.pptRef!.docFile, focusedTopic.pptRef!.slideNum)
                  }
                >
                  <Presentation size={13} aria-hidden="true" />
                  <span>查看原版课件（{focusedTopic.pptRef.label}）</span>
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {studioMode === 'walkthrough' ? (
        <section className="book-walkthrough-flow" aria-label="全书逐页金橙高亮勾画清单">
          <div className="walkthrough-filter-bar">
            <div className="search-field walkthrough-filter-bar__search">
              <Search size={14} className="search-field__icon" aria-hidden="true" />
              <label htmlFor="wb-search" className="visually-hidden">
                按页码、节名、原文或批注检索
              </label>
              <input
                id="wb-search"
                type="search"
                className="search-field__input"
                placeholder="搜页码（如 P158）、关键词（如 哈夫曼 / 循环队列 / KMP）…"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
              />
              {filterText && (
                <button
                  type="button"
                  className="icon-btn icon-btn--xs"
                  aria-label="清空搜索"
                  onClick={() => setFilterText('')}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="btn-group">
              <button
                type="button"
                className={markFilter === 'all' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                onClick={() => setMarkFilter('all')}
              >
                全部 <span className="num">{todoCountInScope + doneCountInScope}</span>
              </button>
              <button
                type="button"
                className={markFilter === 'todo' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                onClick={() => setMarkFilter('todo')}
              >
                只看未抄 <span className="num">{todoCountInScope}</span>
              </button>
              <button
                type="button"
                className={markFilter === 'done' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                onClick={() => setMarkFilter('done')}
              >
                已抄到书上 <span className="num">{doneCountInScope}</span>
              </button>
              {todoCountInScope > 0 && markFilter !== 'done' && (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={handleJumpNextUnchecked}
                >
                  <ArrowDown size={14} aria-hidden="true" />
                  <span>跳到下一处未抄</span>
                </button>
              )}
            </div>
          </div>

          {walkthroughGroups.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={24} />}
              title={markFilter === 'todo' ? '当前范围已全部勾画并抄完！' : '没有匹配的教材原段'}
              description={
                markFilter === 'todo'
                  ? '这一章的教材重点已全部打卡完成，可以切换到下一章或去在线刷题检验。'
                  : '试试清空关键词或切换筛选状态。'
              }
              action={
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    onClearFocusedTopic();
                    setFilterText('');
                    setMarkFilter('all');
                    onSelectChapter('all');
                  }}
                >
                  显示全书全部考点
                </button>
              }
            />
          ) : (
            <div className="walkthrough-chapters">
              {walkthroughGroups.map((grp) => {
                const grpPct =
                  grp.items.length > 0 ? Math.round((grp.doneCount / grp.items.length) * 100) : 0;
                return (
                  <div key={grp.bookChapterNum} className="walkthrough-chapter-section">
                    <div className="book-chapter-band">
                      <div className="book-chapter-band__left">
                        <span className="book-chapter-band__num num">CH {grp.bookChapterNum}</span>
                        <h2 className="book-chapter-band__title">{grp.label}</h2>
                      </div>
                      <div className="book-chapter-band__right">
                        <span className="badge num">
                          已抄 {grp.doneCount} / {grp.items.length} 处（{grpPct}%）
                        </span>
                      </div>
                    </div>

                    <div className="folio-stack">
                      {grp.items.map((it, i) => {
                        const prev = i > 0 ? grp.items[i - 1] : null;
                        const samePageSec =
                          Boolean(prev) &&
                          prev!.anchor.page === it.anchor.page &&
                          prev!.anchor.section === it.anchor.section;
                        const flatIdx = filteredWalkthroughItems.findIndex(
                          (x) => x.noteKey === it.noteKey,
                        );
                        const nextItem =
                          flatIdx >= 0 && flatIdx < filteredWalkthroughItems.length - 1
                            ? filteredWalkthroughItems[flatIdx + 1]
                            : null;
                        return renderFolioRow(it.anchor, it.noteKey, {
                          compactParaOnly: samePageSec,
                          cardBadge: it.card,
                          nextDomId: nextItem ? `folio-${nextItem.noteKey}` : undefined,
                        });
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <div className="two-pane">
          <aside className="sticky-rail desktop-only-rail" aria-label="考纲精读目录">
            {renderSidebarBody()}
          </aside>

          <section className="pane-main" aria-label="教材精读与旁批注区">
            {!activeCard ? (
              <EmptyState
                icon={<BookOpen size={24} />}
                title="选择一组考点卡片开始精读"
                description="从左侧目录挑选任意章节的考纲卡片，核对课件重点与教材原句。"
              />
            ) : (
              <div className="reading-flow">
                <header className="detail-card-head">
                  <div className="detail-card-head__row">
                    <div className="badge-row">
                      <span className="badge badge--accent">{activeCard.syllabusTag}</span>
                      <span className="badge num">含 {activeCard.anchors.length} 处教材金橙勾画定位</span>
                    </div>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={activeIndex <= 0}
                        onClick={() => onSelectCard(visibleCards[activeIndex - 1].id)}
                      >
                        <ArrowLeft size={14} aria-hidden="true" />
                        <span>上一卡</span>
                      </button>
                      <span className="pager-count num">
                        {activeIndex + 1} / {visibleCards.length}
                      </span>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={activeIndex >= visibleCards.length - 1}
                        onClick={() => onSelectCard(visibleCards[activeIndex + 1].id)}
                      >
                        <span>下一卡</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <h2 className="detail-card-head__title">
                    <RichInline text={activeCard.title} />
                  </h2>
                  {activeChapterObj?.recommendedExercises && (
                    <p className="detail-card-head__ref">{activeChapterObj.recommendedExercises}</p>
                  )}
                </header>

                {/* Section 1: Tutor / Syllabus Key Points */}
                <section className="content-section" aria-label="课件考纲要点">
                  <div className="content-section__head">
                    <h3>一、课件考纲要点</h3>
                    <div className="btn-group">
                      {parsePptRefChips(activeCard.pptPriority.source, activeCard.chapterId).map(
                        (chip) => (
                          <button
                            key={`${chip.docFile}-${chip.slideNum}`}
                            type="button"
                            className="source-chip"
                            onClick={() => onOpenPptRef(chip.docFile, chip.slideNum)}
                          >
                            <Presentation size={13} aria-hidden="true" />
                            <span>{chip.label}</span>
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="role-card role-card--guide">
                    <div className="role-card__meta">
                      <span className="badge badge--accent">辅导精讲 · 考纲提炼</span>
                      <span className="role-card__source">{activeCard.pptPriority.source}</span>
                    </div>
                    <ul className="bullet-list">
                      {activeCard.pptPriority.points.map((pt, i) => (
                        <li key={i}>
                          <RichInline text={pt} />
                        </li>
                      ))}
                    </ul>
                    <div className="callout callout--warning" style={{ marginTop: 'var(--space-4)' }}>
                      <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
                      <div className="callout__body">
                        <strong>考场避坑：</strong>
                        <RichInline text={activeCard.pptPriority.diffNote} />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Section 2: Textbook Verbatim Side-by-Side */}
                <section className="content-section" aria-label="教材原文勾画与旁批注">
                  <div className="content-section__head">
                    <h3>二、带你找教材精确原句并写旁批注</h3>
                    <span className="section-hint">
                      左栏金橙色荧光笔勾出必考原句，右栏手把手写书旁批注与打卡
                    </span>
                  </div>

                  <div className="folio-stack">
                    {activeCard.anchors.map((anc, idx) => {
                      const prev = idx > 0 ? activeCard.anchors[idx - 1] : null;
                      const samePageSec =
                        Boolean(prev) &&
                        prev!.page === anc.page &&
                        prev!.section === anc.section;
                      const nextKey =
                        idx < activeCard.anchors.length - 1
                          ? `folio-${activeCard.id}-a-${idx + 1}`
                          : undefined;
                      return renderFolioRow(anc, `${activeCard.id}-a-${idx}`, {
                        compactParaOnly: samePageSec,
                        nextDomId: nextKey,
                      });
                    })}
                  </div>
                </section>

                {/* Section 3: Linked Real Exam Problems */}
                {activeCard.linkedProblems.length > 0 && (
                  <section className="content-section" aria-label="关联历年真题精讲">
                    <div className="content-section__head">
                      <h3>三、立刻结合历年真题深化理解</h3>
                    </div>
                    <div className="linked-problem-row">
                      {activeCard.linkedProblems.map((pid) => {
                        const p = problemMap.get(pid);
                        if (!p) return null;
                        const solved = !!userState.solvedProblems[p.id];
                        return (
                          <button
                            key={pid}
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => onJumpToProblem(p.id)}
                          >
                            {solved && <Check size={14} className="text-success" aria-hidden="true" />}
                            <span>
                              {p.typeLabel}：<RichInline text={p.title} />
                            </span>
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      <MobileSheet
        open={mobileRailOpen}
        title={`考点精读目录（${visibleCards.length}）`}
        onClose={() => setMobileRailOpen(false)}
      >
        {renderSidebarBody(() => setMobileRailOpen(false))}
      </MobileSheet>
    </div>
  );
}

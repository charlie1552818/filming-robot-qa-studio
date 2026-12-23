import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  History,
  ListFilter,
  Presentation,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  StepForward,
  X,
  XCircle,
} from 'lucide-react';
import type { Chapter, KnowledgeCard, Problem, UserAnnotationState } from '../types';
import { DiagramRenderer } from './InteractiveDiagrams';
import { LocatorBar, VerbatimCitationBlock } from './VerbatimLocatorBar';
import { AnswerTextbookFolioSection, buildLedgerAnchorMap } from './TextbookFolioCard';
import { RichExamContent, RichInline, stripMarkdownPlain } from './RichExamContent';
import { parsePptRefChips } from '../utils/pptRefParser';
import {
  buildShuffledOptions,
  getSessionShuffleSalt,
  remapShuffledAnswerMarkdown,
} from '../utils/optionShuffle';
import { EmptyState, MobileSheet, ScrollStrip, ToastNotice } from './UiPrimitives';
import {
  QuestionScreenshotButton,
  type QuestionScreenshotPayload,
} from './QuestionScreenshotButton';

type SelfRating = 'mastered' | 'fuzzy' | 'missed';
const RATING_LABELS: Record<SelfRating, string> = {
  mastered: '已掌握',
  fuzzy: '有点模糊',
  missed: '不会（需重刷）',
};

function formatTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

interface Props {
  chapters: Chapter[];
  cards: KnowledgeCard[];
  problems: Problem[];
  selectedChapter: string;
  selectedProblemId: string;
  studyMode: 'practice' | 'guided' | 'blind';
  userState: UserAnnotationState;
  onSelectChapter: (chId: string) => void;
  onSelectProblem: (pid: string) => void;
  onChangeStudyMode: (mode: 'practice' | 'guided' | 'blind') => void;
  onToggleChecked: (key: string) => void;
  onUpdateCustomNote: (key: string, note: string) => void;
  onToggleSolved: (pid: string) => void;
  onPracticeMcqPick: (pid: string, label: string, isCorrect: boolean) => void;
  onPracticeDraftChange: (pid: string, draft: string) => void;
  onPracticeRate: (pid: string, rating: SelfRating) => void;
  onPracticeReset: (pid: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
}

type TypeFilter = 'all' | 'mcq' | 'short_answer' | 'calculation' | 'comprehensive' | 'exam654' | 'exam592';

async function copyText(str: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(str);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = str;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  return true;
}

export function ProblemWalkthrough({
  chapters,
  cards,
  problems,
  selectedChapter,
  selectedProblemId,
  studyMode,
  userState,
  onSelectChapter,
  onSelectProblem,
  onChangeStudyMode,
  onToggleChecked,
  onUpdateCustomNote,
  onToggleSolved,
  onPracticeMcqPick,
  onPracticeDraftChange,
  onPracticeRate,
  onPracticeReset,
  onOpenContext,
  onOpenPptRef,
}: Props) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [revealedCount, setRevealedCount] = useState<number>(99);
  const [showAnswerInBlind, setShowAnswerInBlind] = useState(false);
  const [practiceSubmittedMap, setPracticeSubmittedMap] = useState<Record<string, boolean>>({});
  const [practiceShowFullMap, setPracticeShowFullMap] = useState<Record<string, boolean>>({});
  const [historyOpenMap, setHistoryOpenMap] = useState<Record<string, boolean>>({});
  const [sessionSalt] = useState<number>(() => getSessionShuffleSalt());
  const [retryNonceMap, setRetryNonceMap] = useState<Record<string, number>>({});
  const [copiedWhich, setCopiedWhich] = useState<string | null>(null);
  const [shotToast, setShotToast] = useState<string | null>(null);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  const flashShotToast = (msg: string) => {
    setShotToast(msg);
    window.setTimeout(() => setShotToast(null), 2400);
  };

  const buildWalkthroughSnapshot = (prob: Problem): QuestionScreenshotPayload => {
    const isMcq = prob.type === 'mcq' && Boolean(prob.options?.length);
    const pickedOrig = userState.problemMcqPicks[prob.id] ?? '';
    const draft = userState.problemDrafts[prob.id] ?? '';

    if (isMcq && prob.options) {
      if (studyMode === 'practice' && practiceShuffled) {
        const pickedDisplay = pickedOrig
          ? practiceShuffled.origToDisplay[pickedOrig] ?? pickedOrig
          : '';
        return {
          id: prob.id,
          typeLabel: prob.typeLabel,
          sourceLabel: prob.sourceBadge,
          title: prob.title,
          stemMarkdown: prob.stem,
          options: practiceShuffled.entries.map(({ item, originalKey, displayKey }) => ({
            displayKey,
            text: item.optionText,
            selected: pickedOrig === originalKey,
          })),
          selectedDisplayKeys: pickedDisplay ? [pickedDisplay] : [],
          userAnswerText: draft,
        };
      }
      return {
        id: prob.id,
        typeLabel: prob.typeLabel,
        sourceLabel: prob.sourceBadge,
        title: prob.title,
        stemMarkdown: prob.stem,
        options: prob.options.map((opt) => ({
          displayKey: opt.label,
          text: opt.optionText,
          selected: pickedOrig === opt.label,
        })),
        selectedDisplayKeys: pickedOrig ? [pickedOrig] : [],
        userAnswerText: draft,
      };
    }

    return {
      id: prob.id,
      typeLabel: prob.typeLabel,
      sourceLabel: prob.sourceBadge,
      title: prob.title,
      stemMarkdown: prob.stem,
      options: [],
      selectedDisplayKeys: [],
      userAnswerText: draft,
    };
  };

  // Step-by-step walkthrough player state (guided mode)
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [stepPlayerFocused, setStepPlayerFocused] = useState<boolean>(false);

  const ledgerAnchorMap = useMemo(() => buildLedgerAnchorMap(cards), [cards]);

  const visibleProblems = useMemo(() => {
    return problems.filter((p) => {
      if (selectedChapter !== 'all' && p.chapterId !== selectedChapter) return false;
      if (typeFilter === 'mcq' && p.type !== 'mcq') return false;
      if (typeFilter === 'short_answer' && p.type !== 'short_answer') return false;
      if (typeFilter === 'calculation' && p.type !== 'calculation') return false;
      if (typeFilter === 'comprehensive' && p.type !== 'comprehensive') return false;
      if (typeFilter === 'exam654' && !p.sourceBadge.includes('学长')) return false;
      if (typeFilter === 'exam592' && !p.sourceBadge.includes('实战')) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.trim().toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.stem.toLowerCase().includes(q) ||
        p.sourceBadge.toLowerCase().includes(q) ||
        p.typeLabel.toLowerCase().includes(q)
      );
    });
  }, [problems, selectedChapter, typeFilter, searchTerm]);

  const activeIndex = useMemo(() => {
    const idx = visibleProblems.findIndex((p) => p.id === selectedProblemId);
    return idx >= 0 ? idx : 0;
  }, [visibleProblems, selectedProblemId]);

  const activeProblem = visibleProblems[activeIndex] ?? null;

  const practiceShuffled = useMemo(() => {
    if (
      studyMode !== 'practice' ||
      !activeProblem ||
      activeProblem.type !== 'mcq' ||
      !activeProblem.options
    ) {
      return null;
    }
    return buildShuffledOptions(
      activeProblem.options,
      (o) => o.label,
      (o) => o.optionText,
      `prob:${activeProblem.id}`,
      1,
      retryNonceMap[activeProblem.id] ?? 0,
      sessionSalt,
      '单选题',
    );
  }, [studyMode, activeProblem, retryNonceMap, sessionSalt]);

  const totalUnits = activeProblem
    ? activeProblem.type === 'mcq'
      ? activeProblem.options?.length ?? 0
      : activeProblem.steps.length
    : 0;

  useEffect(() => {
    setCopiedWhich(null);
    setActiveStepIdx(0);
    setStepPlayerFocused(false);
    if (studyMode === 'blind') {
      setRevealedCount(0);
      setShowAnswerInBlind(false);
    } else {
      setRevealedCount(99);
      setShowAnswerInBlind(true);
    }
  }, [activeProblem?.id, studyMode]);

  const handleCopyBlock = async (id: string, text: string) => {
    await copyText(text);
    setCopiedWhich(id);
    window.setTimeout(() => setCopiedWhich(null), 1800);
  };

  const renderDirectLocateBar = (prob: Problem) => {
    const pptChips = parsePptRefChips(prob.pptRef, prob.chapterId);
    const tbLocators = prob.triggers.slice(0, 2).map((t) => t.locator);
    if (pptChips.length === 0 && tbLocators.length === 0) return null;

    return (
      <div className="source-chip-row" aria-label="本题直达 PPT 与教材定位">
        <span className="source-chip-row__label">直达原件：</span>
        {pptChips.map((chip) => (
          <button
            key={`${chip.docFile}-${chip.slideNum}`}
            type="button"
            className="source-chip"
            onClick={() => onOpenPptRef(chip.docFile, chip.slideNum)}
          >
            <Presentation size={13} aria-hidden="true" />
            <span>PPT {chip.label}</span>
          </button>
        ))}
        {tbLocators.map((loc, idx) => (
          <button
            key={`${loc.corpusId}-${idx}`}
            type="button"
            className="source-chip source-chip--muted"
            onClick={() => onOpenContext(loc.corpusId)}
          >
            <BookOpen size={13} aria-hidden="true" />
            <span>
              教材 {loc.section || loc.chapter} {loc.page}
            </span>
          </button>
        ))}
      </div>
    );
  };

  const renderProblemHistory = (prob: Problem) => {
    const attempts = userState.problemAttempts[prob.id] ?? [];
    const isOpen = Boolean(historyOpenMap[prob.id]);
    if (attempts.length === 0) return null;

    return (
      <div className="history-box">
        <button
          type="button"
          className="btn btn--ghost btn--xs"
          onClick={() =>
            setHistoryOpenMap((prev) => ({ ...prev, [prob.id]: !prev[prob.id] }))
          }
        >
          <History size={13} aria-hidden="true" />
          <span>{isOpen ? '收起历史作答' : `历史作答（${attempts.length} 次）`}</span>
        </button>

        {isOpen && (
          <ul className="attempt-list">
            {attempts.map((a, idx) => (
              <li key={`${a.ts}-${idx}`} className="attempt-list__row">
                <span className="attempt-list__time num">{formatTime(a.ts)}</span>
                {a.selected && (
                  <span className={a.isCorrect ? 'badge badge--success' : 'badge badge--error'}>
                    选 {a.selected} · {a.isCorrect ? '正确 ✓' : '错误 ✕'}
                  </span>
                )}
                {a.selfRating && (
                  <span className="badge">自评：{RATING_LABELS[a.selfRating]}</span>
                )}
                {a.draft && <span className="attempt-list__draft">草稿：{a.draft}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const renderSidebarBody = (onPicked?: () => void) => (
    <>
      <div className="rail-search">
        <div className="search-field">
          <Search size={14} className="search-field__icon" aria-hidden="true" />
          <label htmlFor="prob-search" className="visually-hidden">
            筛选真题标题或题干
          </label>
          <input
            id="prob-search"
            type="search"
            className="search-field__input"
            placeholder="搜真题（KMP、AOE、哈夫曼）…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="清空真题搜索"
              onClick={() => setSearchTerm('')}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {visibleProblems.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={20} />}
          title="无匹配真题"
          description="试试重置题型、试卷或章节筛选。"
          action={
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setTypeFilter('all');
                setSearchTerm('');
                onSelectChapter('all');
              }}
            >
              重置筛选
            </button>
          }
        />
      ) : (
        <ul className="rail-list">
          {visibleProblems.map((p) => {
            const solved = Boolean(userState.solvedProblems[p.id]);
            const rating = userState.problemRatings[p.id];
            const hasDraft =
              (userState.problemDrafts[p.id]?.trim().length ?? 0) > 0 ||
              Boolean(practiceSubmittedMap[p.id]) ||
              Boolean(userState.problemMcqPicks[p.id]);
            const active = activeProblem?.id === p.id;
            const paperTag = p.sourceBadge.split(' ')[0];
            return (
              <li key={p.id} className="rail-item">
                <button
                  type="button"
                  className={active ? 'rail-item__btn rail-item__btn--active' : 'rail-item__btn'}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => {
                    onSelectProblem(p.id);
                    onPicked?.();
                  }}
                >
                  <div className="rail-item__badges">
                    <span className="badge badge--xs">{p.typeLabel}</span>
                    <span className="badge badge--xs badge--accent">{paperTag}</span>
                    {solved || rating === 'mastered' ? (
                      <CheckCircle2
                        size={14}
                        className="rail-item__check"
                        aria-label="已掌握"
                      />
                    ) : rating === 'fuzzy' ? (
                      <span className="rail-item__status rail-item__status--fuzzy">~ 模糊</span>
                    ) : rating === 'missed' ? (
                      <span className="rail-item__status rail-item__status--missed">✕ 不会</span>
                    ) : hasDraft ? (
                      <span className="rail-item__status rail-item__status--done">✎ 已作答</span>
                    ) : null}
                  </div>
                  <span className="rail-item__title">
                    <RichInline text={p.title} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );

  const showWalkthrough =
    studyMode === 'guided' ||
    (studyMode === 'practice' &&
      activeProblem &&
      (Boolean(userState.problemMcqPicks[activeProblem.id]) ||
        Boolean(practiceSubmittedMap[activeProblem.id]) ||
        Boolean(practiceShowFullMap[activeProblem.id]))) ||
    studyMode === 'blind';

  const isBlindMasked = studyMode === 'blind' && !showAnswerInBlind && revealedCount === 0;

  return (
    <div className="problems-page">
      {/* Single-row Toolbar: Type/Paper Chips + Chapter Select + Mode Segmented */}
      <div className="toolbar-row toolbar-row--problems">
        <button
          type="button"
          className="btn btn--secondary btn--sm mobile-only-btn"
          onClick={() => setMobileRailOpen(true)}
        >
          <ListFilter size={15} aria-hidden="true" />
          <span>目录（{visibleProblems.length}）</span>
        </button>

        <ScrollStrip role="group" ariaLabel="按题型与试卷筛选" className="toolbar-row__strip">
          {(
            [
              ['all', `全部 ${problems.length}`],
              ['mcq', '选择题'],
              ['short_answer', '代码与填空'],
              ['calculation', '计算与画图'],
              ['comprehensive', '算法设计'],
              ['exam654', '学长评审'],
              ['exam592', '工程实战'],
            ] as Array<[TypeFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={typeFilter === id ? 'chip chip--active' : 'chip'}
              aria-pressed={typeFilter === id}
              onClick={() => setTypeFilter(id)}
            >
              {label}
            </button>
          ))}
        </ScrollStrip>

        <div className="toolbar-row__right">
          <label htmlFor="prob-chapter-select" className="visually-hidden">
            按章节筛选真题
          </label>
          <select
            id="prob-chapter-select"
            className="select-input"
            value={selectedChapter}
            onChange={(e) => onSelectChapter(e.target.value)}
          >
            <option value="all">全部章节</option>
            {chapters
              .filter((ch) => problems.some((p) => p.chapterId === ch.id))
              .map((ch) => (
                <option key={ch.id} value={ch.id}>
                  第{ch.num}章 {ch.title}
                </option>
              ))}
          </select>

          <div className="segmented segmented--mode-row" role="group" aria-label="真题复习模式">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studyMode === 'practice'}
              onClick={() => onChangeStudyMode('practice')}
            >
              实战自测
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studyMode === 'guided'}
              onClick={() => onChangeStudyMode('guided')}
            >
              完整精讲
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studyMode === 'blind'}
              onClick={() => onChangeStudyMode('blind')}
            >
              盲测遮挡
            </button>
          </div>
        </div>
      </div>

      <div className="two-pane">
        <aside className="sticky-rail desktop-only-rail" aria-label="真题精讲目录">
          {renderSidebarBody()}
        </aside>

        <section className="pane-main" aria-label="真题精讲主工作区">
          {!activeProblem ? (
            <EmptyState
              icon={<ClipboardCheck size={24} />}
              title="请选择一道真题"
              description="从左侧目录挑选真题，支持分步演练、实战自测与盲测遮挡。"
            />
          ) : (
            <div className="reading-flow">
              {/* Problem Header */}
              <header className="detail-card-head">
                <div className="detail-card-head__row">
                  <div className="badge-row">
                    <span className="badge badge--accent">{activeProblem.sourceBadge}</span>
                    <span className="badge">{activeProblem.typeLabel}</span>
                    {activeProblem.diagramType && (
                      <span className="badge badge--info">含交互图解</span>
                    )}
                  </div>

                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={activeIndex <= 0}
                      onClick={() => onSelectProblem(visibleProblems[activeIndex - 1].id)}
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                      <span>上一题</span>
                    </button>
                    <span className="pager-count num">
                      {activeIndex + 1} / {visibleProblems.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={activeIndex >= visibleProblems.length - 1}
                      onClick={() => onSelectProblem(visibleProblems[activeIndex + 1].id)}
                    >
                      <span>下一题</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={
                        userState.solvedProblems[activeProblem.id]
                          ? 'btn btn--success btn--sm'
                          : 'btn btn--secondary btn--sm'
                      }
                      aria-pressed={Boolean(userState.solvedProblems[activeProblem.id])}
                      onClick={() => onToggleSolved(activeProblem.id)}
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      <span>{userState.solvedProblems[activeProblem.id] ? '已掌握' : '标记掌握'}</span>
                    </button>
                  </div>
                </div>
                <h2 className="detail-card-head__title">
                  <RichInline text={activeProblem.title} />
                </h2>
              </header>

              {/* Original Question Card (原题 role) */}
              <section className="role-card role-card--question" aria-label="真题原题题面">
                <div className="role-card__meta">
                  <span className="badge badge--ink">原题</span>
                  <div className="btn-group">
                    <QuestionScreenshotButton
                      getPayload={() => buildWalkthroughSnapshot(activeProblem)}
                      label="截图复制题目"
                      onStatus={flashShotToast}
                    />
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() =>
                        handleCopyBlock('stem', `${activeProblem.title}\n\n${activeProblem.stem}`)
                      }
                    >
                      {copiedWhich === 'stem' ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedWhich === 'stem' ? '已复制题面' : '复制题面'}</span>
                    </button>
                  </div>
                </div>

                <RichExamContent markdown={activeProblem.stem} />
                {renderDirectLocateBar(activeProblem)}
                <DiagramRenderer type={activeProblem.diagramType} />
              </section>

              {/* Practice Mode Interactive Area */}
              {studyMode === 'practice' && (
                <section className="surface-card" aria-label="实战自测区">
                  <div className="content-section__head">
                    <div className="badge-row">
                      <h3>实战自测</h3>
                      {activeProblem.type === 'mcq' && activeProblem.options && (
                        <span className="badge">
                          <Shuffle size={12} aria-hidden="true" />
                          每次乱序
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        onPracticeReset(activeProblem.id);
                        setRetryNonceMap((m) => ({
                          ...m,
                          [activeProblem.id]: (m[activeProblem.id] ?? 0) + 1,
                        }));
                        setPracticeSubmittedMap((m) => ({ ...m, [activeProblem.id]: false }));
                        setPracticeShowFullMap((m) => ({ ...m, [activeProblem.id]: false }));
                      }}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      <span>重置重刷（重新乱序）</span>
                    </button>
                  </div>

                  {activeProblem.type === 'mcq' && activeProblem.options && practiceShuffled ? (() => {
                    const shuffled = practiceShuffled;
                    const picked = userState.problemMcqPicks[activeProblem.id];
                    const isAnswered = Boolean(picked);
                    const pickedCorrect =
                      isAnswered &&
                      Boolean(activeProblem.options.find((o) => o.label === picked)?.isCorrect);
                    const correctEntry = shuffled.entries.find((e) => e.item.isCorrect);
                    const pickedDisplay = picked ? shuffled.origToDisplay[picked] ?? picked : '';

                    return (
                      <div className="option-list">
                        {shuffled.entries.map(({ item: opt, originalKey, displayKey }) => {
                          const isPicked = picked === originalKey;
                          let cls = 'option-card';
                          if (isAnswered) cls += ' option-card--locked';
                          if (isAnswered && opt.isCorrect) cls += ' option-card--correct';
                          else if (isAnswered && isPicked && !opt.isCorrect) cls += ' option-card--wrong';
                          return (
                            <button
                              key={`${originalKey}-${displayKey}`}
                              type="button"
                              className={cls}
                              disabled={isAnswered}
                              onClick={() =>
                                onPracticeMcqPick(activeProblem.id, originalKey, opt.isCorrect)
                              }
                            >
                              <span className="option-card__bubble">{displayKey}</span>
                              <span className="option-card__text">
                                <RichInline text={opt.optionText} />
                              </span>
                              {isAnswered && opt.isCorrect && (
                                <span className="option-card__status option-card__status--ok">
                                  <CheckCircle2 size={18} aria-hidden="true" />
                                </span>
                              )}
                              {isAnswered && isPicked && !opt.isCorrect && (
                                <span className="option-card__status option-card__status--err">
                                  <XCircle size={18} aria-hidden="true" />
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {isAnswered && (
                          <div className="option-lock-bar" role="status">
                            <span
                              className={
                                pickedCorrect ? 'badge badge--success' : 'badge badge--error'
                              }
                            >
                              {pickedCorrect
                                ? `本题已判对锁定（本轮选 ${pickedDisplay}${
                                    shuffled.isShuffled && correctEntry
                                      ? ` · 原卷 ${correctEntry.originalKey}`
                                      : ''
                                  }）`
                                : `本题已判错锁定（你选 ${pickedDisplay} · 正确为本轮 ${
                                    correctEntry?.displayKey ?? ''
                                  }${
                                    shuffled.isShuffled && correctEntry
                                      ? ` / 原卷 ${correctEntry.originalKey}`
                                      : ''
                                  }）`}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="practice-draft-wrap">
                      <label htmlFor={`draft-${activeProblem.id}`} className="visually-hidden">
                        写下你的解题草稿或伪代码
                      </label>
                      <textarea
                        id={`draft-${activeProblem.id}`}
                        className="textarea"
                        rows={5}
                        placeholder="先在这里写出关键公式、填空代码、栈状态表或伪代码思路，再点「提交核对标准答案」…"
                        value={userState.problemDrafts[activeProblem.id] ?? ''}
                        onChange={(e) => onPracticeDraftChange(activeProblem.id, e.target.value)}
                      />
                      <div className="practice-draft-actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => {
                            setPracticeSubmittedMap((m) => ({ ...m, [activeProblem.id]: true }));
                            setPracticeShowFullMap((m) => ({ ...m, [activeProblem.id]: true }));
                          }}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>提交并核对标准解答</span>
                        </button>
                        <div className="btn-group">
                          <span className="section-hint">自评：</span>
                          {(['mastered', 'fuzzy', 'missed'] as SelfRating[]).map((r) => (
                            <button
                              key={r}
                              type="button"
                              className={
                                userState.problemRatings[activeProblem.id] === r
                                  ? 'chip chip--active chip--sm'
                                  : 'chip chip--sm'
                              }
                              onClick={() => onPracticeRate(activeProblem.id, r)}
                            >
                              {RATING_LABELS[r]}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {renderProblemHistory(activeProblem)}
                </section>
              )}

              {/* Blind Mode Controls */}
              {studyMode === 'blind' && (
                <div className="blind-bar" role="region" aria-label="盲测揭晓控制">
                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={revealedCount >= totalUnits}
                      onClick={() => setRevealedCount((c) => Math.min(totalUnits, c + 1))}
                    >
                      <StepForward size={14} aria-hidden="true" />
                      <span>
                        逐步揭晓（{Math.min(revealedCount, totalUnits)}/{totalUnits}）
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => {
                        setRevealedCount(99);
                        setShowAnswerInBlind(true);
                      }}
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>全部显示</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setRevealedCount(0);
                        setShowAnswerInBlind(false);
                      }}
                    >
                      <EyeOff size={14} aria-hidden="true" />
                      <span>重新遮挡</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Walkthrough & Answers */}
              {showWalkthrough && (
                <div className={isBlindMasked ? 'blind-shell blind-shell--masked' : 'blind-shell'}>
                  {isBlindMasked && (
                    <div className="blind-overlay">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          setRevealedCount(1);
                          setShowAnswerInBlind(false);
                        }}
                      >
                        <Eye size={16} aria-hidden="true" />
                        <span>点击显示解析与答案</span>
                      </button>
                    </div>
                  )}

                  <div className={isBlindMasked ? 'blind-content blind-content--blur' : 'blind-content'}>
                    {/* 1. Triggers */}
                    {activeProblem.triggers.length > 0 && (
                      <section className="content-section" aria-label="审题触发信号">
                        <div className="content-section__head">
                          <h3>审题触发信号</h3>
                        </div>
                        <div className="trigger-grid">
                          {activeProblem.triggers.map((t, idx) => (
                            <div key={idx} className="trigger-card">
                              <div className="trigger-pair">
                                <span className="trigger-pair__cue">「{t.stemClause}」</span>
                                <ArrowRight size={13} className="trigger-pair__arrow" aria-hidden="true" />
                                <span className="badge badge--accent">{t.knowledgePoint}</span>
                              </div>
                              <p className="trigger-card__why">
                                <RichInline text={t.why} />
                              </p>
                              <LocatorBar locator={t.locator} onOpenContext={onOpenContext} />
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* 2. Option-by-option Elimination (MCQ) */}
                    {activeProblem.type === 'mcq' && activeProblem.options && (
                      <section className="content-section" aria-label="逐项排除与考点拆解">
                        <div className="content-section__head">
                          <h3>逐项排除</h3>
                          {practiceShuffled?.isShuffled && (
                            <span className="badge badge--accent">已按本轮乱序同步选项字母</span>
                          )}
                        </div>
                        <div className="elim-stack">
                          {(practiceShuffled?.isShuffled
                            ? practiceShuffled.entries.map((e) => ({
                                opt: e.item,
                                displayLabel: e.displayKey,
                                origLabel: e.originalKey,
                              }))
                            : activeProblem.options.map((opt) => ({
                                opt,
                                displayLabel: opt.label,
                                origLabel: opt.label,
                              }))
                          )
                            .slice(0, Math.max(1, revealedCount))
                            .map(({ opt, displayLabel, origLabel }) => {
                              const verdictText = practiceShuffled?.isShuffled
                                ? remapShuffledAnswerMarkdown(
                                    opt.examReadyVerdict,
                                    practiceShuffled.origToDisplay,
                                  )
                                : opt.examReadyVerdict;
                              const walkthroughText = practiceShuffled?.isShuffled
                                ? remapShuffledAnswerMarkdown(
                                    opt.teacherWalkthrough,
                                    practiceShuffled.origToDisplay,
                                  )
                                : opt.teacherWalkthrough;
                              const marginText = practiceShuffled?.isShuffled
                                ? remapShuffledAnswerMarkdown(
                                    opt.marginNote,
                                    practiceShuffled.origToDisplay,
                                  )
                                : opt.marginNote;
                              return (
                                <article
                                  key={opt.label}
                                  className={
                                    opt.isCorrect ? 'elim-card elim-card--correct' : 'elim-card'
                                  }
                                >
                                  <header className="elim-card__head">
                                    <div className="elim-card__title">
                                      <span className="option-card__bubble option-card__bubble--sm">
                                        {displayLabel}
                                      </span>
                                      <strong>
                                        <RichInline text={opt.optionText} />
                                      </strong>
                                      {practiceShuffled?.isShuffled && displayLabel !== origLabel && (
                                        <span className="badge badge--xs">原卷 {origLabel}</span>
                                      )}
                                    </div>
                                    <span
                                      className={
                                        opt.isCorrect ? 'badge badge--success' : 'badge badge--error'
                                      }
                                    >
                                      {opt.isCorrect ? '正确 ✓' : '排除 ✕'} · {verdictText}
                                    </span>
                                  </header>
                                  <p className="elim-card__body">
                                    <RichInline text={walkthroughText} />
                                  </p>
                                  <div className="margin-callout">
                                    <strong>旁批：</strong>
                                    <RichInline text={marginText} />
                                  </div>
                                  {opt.citations.map((c, ci) => (
                                    <VerbatimCitationBlock
                                      key={ci}
                                      citation={c}
                                      onOpenContext={onOpenContext}
                                    />
                                  ))}
                                </article>
                              );
                            })}
                        </div>
                      </section>
                    )}

                    {/* 3. Step-by-step Walkthrough with Interactive Step Player */}
                    {activeProblem.steps.length > 0 && (
                      <section className="content-section" aria-label="分步解题精讲">
                        <div className="stepper-bar">
                          <div className="stepper-bar__left">
                            <span className="badge badge--accent">辅导精讲</span>
                            <h3>{activeProblem.type === 'mcq' ? '核心推导逻辑' : '分步解题精讲'}</h3>
                            {activeProblem.steps.length > 1 && (
                              <div className="stepper-dots" role="tablist" aria-label="步骤进度指示">
                                {activeProblem.steps.map((s, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    role="tab"
                                    aria-selected={stepPlayerFocused && activeStepIdx === idx}
                                    aria-label={`跳至第 ${idx + 1} 步：${stripMarkdownPlain(s.title)}`}
                                    title={`第 ${idx + 1} 步：${stripMarkdownPlain(s.title)}`}
                                    className={
                                      stepPlayerFocused
                                        ? idx === activeStepIdx
                                          ? 'stepper-dot stepper-dot--active'
                                          : idx < activeStepIdx
                                            ? 'stepper-dot stepper-dot--done'
                                            : 'stepper-dot'
                                        : 'stepper-dot stepper-dot--done'
                                    }
                                    onClick={() => {
                                      setStepPlayerFocused(true);
                                      setActiveStepIdx(idx);
                                    }}
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {activeProblem.steps.length > 1 && (
                            <div className="btn-group">
                              <span className="pager-count num">
                                步骤 {stepPlayerFocused ? activeStepIdx + 1 : activeProblem.steps.length} /{' '}
                                {activeProblem.steps.length}
                              </span>
                              <button
                                type="button"
                                className="btn btn--secondary btn--xs"
                                disabled={!stepPlayerFocused || activeStepIdx <= 0}
                                onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                              >
                                <ArrowLeft size={13} aria-hidden="true" />
                                <span>上一步</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn--secondary btn--xs"
                                disabled={
                                  stepPlayerFocused && activeStepIdx >= activeProblem.steps.length - 1
                                }
                                onClick={() => {
                                  if (!stepPlayerFocused) {
                                    setStepPlayerFocused(true);
                                    setActiveStepIdx(0);
                                  } else {
                                    setActiveStepIdx((i) =>
                                      Math.min(activeProblem.steps.length - 1, i + 1),
                                    );
                                  }
                                }}
                              >
                                <span>下一步</span>
                                <ArrowRight size={13} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="btn btn--ghost btn--xs"
                                onClick={() => {
                                  if (stepPlayerFocused && activeStepIdx === 0) {
                                    setStepPlayerFocused(false);
                                  } else {
                                    setStepPlayerFocused(true);
                                    setActiveStepIdx(0);
                                  }
                                }}
                              >
                                <RotateCcw size={13} aria-hidden="true" />
                                <span>{stepPlayerFocused ? '显示全部' : '从头演练'}</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="step-stack">
                          {activeProblem.steps
                            .slice(0, studyMode === 'blind' ? Math.max(1, revealedCount) : activeProblem.steps.length)
                            .map((st, idx) => {
                              const isCurrent = stepPlayerFocused && idx === activeStepIdx;
                              const isFinished = stepPlayerFocused && idx < activeStepIdx;
                              const isFuture = stepPlayerFocused && idx > activeStepIdx;
                              return (
                                <article
                                  key={idx}
                                  className={[
                                    'role-card role-card--guide step-card',
                                    isCurrent ? 'step-card--current' : '',
                                    isFinished ? 'step-card--done' : '',
                                    isFuture ? 'step-card--upcoming' : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' ')}
                                  onClick={() => {
                                    if (stepPlayerFocused) setActiveStepIdx(idx);
                                  }}
                                >
                                  <header className="step-card__head">
                                    <div className="step-card__title-wrap">
                                      <span className="step-index num">{idx + 1}</span>
                                      <strong>
                                        <RichInline text={st.title} />
                                      </strong>
                                    </div>
                                    <span className="badge">
                                      {st.kind === 'textbook'
                                        ? '教材原话'
                                        : st.kind === 'ppt_priority'
                                          ? 'PPT 核心'
                                          : st.derivedFromDefinition ?? '严格推导'}
                                    </span>
                                  </header>
                                  <div className="step-card__body">
                                    <RichExamContent markdown={st.teacherWalkthrough} />
                                  </div>
                                  <div className="margin-callout">
                                    <Sparkles size={13} aria-hidden="true" />
                                    <span>
                                      <strong>考场速记：</strong>
                                      <RichInline text={st.marginNote} />
                                    </span>
                                  </div>
                                  {st.citations.map((c, ci) => (
                                    <VerbatimCitationBlock
                                      key={ci}
                                      citation={c}
                                      onOpenContext={onOpenContext}
                                    />
                                  ))}
                                </article>
                              );
                            })}
                        </div>
                      </section>
                    )}

                    {/* 4. Exam-Ready Model Answer (Success-Soft Card) */}
                    {(studyMode !== 'blind' || showAnswerInBlind || revealedCount >= totalUnits) && (() => {
                      const displayedExamAnswer = practiceShuffled?.isShuffled
                        ? remapShuffledAnswerMarkdown(
                            activeProblem.examReadyAnswer,
                            practiceShuffled.origToDisplay,
                          )
                        : activeProblem.examReadyAnswer;
                      const correctEntry = practiceShuffled?.entries.find((e) => e.item.isCorrect);
                      return (
                      <section className="content-section" aria-label="考场标准满分答案">
                        <div className="role-card role-card--answer">
                          <div className="role-card__meta">
                            <div className="badge-row">
                              <span className="badge badge--success">标准答案 · 考场满分模板</span>
                              {practiceShuffled?.isShuffled && correctEntry && (
                                <span className="badge badge--success num">
                                  本轮对应正确选项：{correctEntry.displayKey}（原卷 {correctEntry.originalKey}）
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => handleCopyBlock('ans', displayedExamAnswer)}
                            >
                              {copiedWhich === 'ans' ? <Check size={13} /> : <Copy size={13} />}
                              <span>{copiedWhich === 'ans' ? '已复制答案' : '复制标准答案'}</span>
                            </button>
                          </div>

                          <RichExamContent markdown={displayedExamAnswer} />
                        </div>

                        <div className="recap-grid">
                          <div className="recap-item">
                            <span className="recap-item__label">一句话核心</span>
                            <p>
                              <RichInline text={activeProblem.closingRecap.oneSentenceCore} />
                            </p>
                          </div>
                          <div className="recap-item">
                            <span className="recap-item__label">防坑条件</span>
                            <p>
                              <RichInline text={activeProblem.closingRecap.keyConditions} />
                            </p>
                          </div>
                          <div className="recap-item">
                            <span className="recap-item__label">触发情景</span>
                            <p>
                              <RichInline text={activeProblem.closingRecap.whyTriggered} />
                            </p>
                          </div>
                        </div>

                        <AnswerTextbookFolioSection
                          scopeId={activeProblem.id}
                          refs={activeProblem.textbookRefs}
                          anchorMap={ledgerAnchorMap}
                          userState={userState}
                          heading="本题对应教材金橙原句与书旁批注"
                          onToggleChecked={onToggleChecked}
                          onUpdateCustomNote={onUpdateCustomNote}
                          onOpenContext={onOpenContext}
                          onNextQuestion={
                            activeIndex < visibleProblems.length - 1
                              ? () => onSelectProblem(visibleProblems[activeIndex + 1].id)
                              : undefined
                          }
                        />
                      </section>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <MobileSheet
        open={mobileRailOpen}
        title={`真题精讲目录（${visibleProblems.length}）`}
        onClose={() => setMobileRailOpen(false)}
      >
        {renderSidebarBody(() => setMobileRailOpen(false))}
      </MobileSheet>

      {shotToast && <ToastNotice message={shotToast} />}
    </div>
  );
}

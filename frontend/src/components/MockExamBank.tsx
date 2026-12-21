import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Grid2x2,
  History,
  Image as ImageIcon,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Shuffle,
  Star,
  Timer,
  TrendingUp,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  getQuizBankDataset,
  type QuizQuestion,
  type QuizQuestionType,
} from '../data/mockBankBuilder';
import {
  computeNextSrsDue,
  type QuizPracticeState,
  type SelfRating,
} from '../utils/quizStorage';
import { buildShuffledOptions, getSessionShuffleSalt } from '../utils/optionShuffle';
import {
  DeckCombobox,
  MobileSheet,
  ScrollStrip,
  ToggleSwitch,
  UsageTipPopover,
} from './UiPrimitives';

type BankTab = 'decks' | 'custom' | 'srs' | 'wrong' | 'bookmarks' | 'search';
type GradingMode = 'instant' | 'exam';

interface MockExamBankProps {
  practice: QuizPracticeState;
  onChangePractice: (updater: (prev: QuizPracticeState) => QuizPracticeState) => void;
  onToast: (msg: string) => void;
  jumpQuestionId?: string | null;
  onClearJump?: () => void;
  jumpTab?: 'srs' | null;
  onClearJumpTab?: () => void;
  onQuizFocusChange?: (active: boolean) => void;
}

function isWrongQuestion(q: QuizQuestion, state: QuizPracticeState): boolean {
  if (q.type === '单选题') {
    if (!state.submittedKeys[q.id]) return false;
    return Boolean(state.selectedOptions[q.id]) && state.selectedOptions[q.id] !== q.answerKey;
  }
  return state.selfRatings[q.id] === 'missed' || state.selfRatings[q.id] === 'fuzzy';
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function shufflePool<T>(arr: T[], seed = Date.now()): T[] {
  const copy = [...arr];
  let s = seed >>> 0;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function MockExamBank({
  practice,
  onChangePractice,
  onToast,
  jumpQuestionId,
  onClearJump,
  jumpTab,
  onClearJumpTab,
  onQuizFocusChange,
}: MockExamBankProps) {
  const dataset = useMemo(() => getQuizBankDataset(), []);
  const [tab, setTab] = useState<BankTab>('decks');
  const [selectedDeckId, setSelectedDeckId] = useState<string>(dataset.decks[0]?.id ?? 'D01');
  const [mode, setMode] = useState<GradingMode>('instant');
  const [typeFilter, setTypeFilter] = useState<'ALL' | QuizQuestionType>('ALL');
  const [shuffleOpts, setShuffleOpts] = useState(true);
  const [showSlideImg, setShowSlideImg] = useState(true);
  const [showTrend, setShowTrend] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [retryNonceMap, setRetryNonceMap] = useState<Record<string, number>>({});
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});
  const [showHistoryMap, setShowHistoryMap] = useState<Record<string, boolean>>({});
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [zoomSlide, setZoomSlide] = useState<{ src: string; title: string } | null>(null);

  const [customMcqOnly, setCustomMcqOnly] = useState(false);
  const [customCount, setCustomCount] = useState(20);
  const [customIds, setCustomIds] = useState<string[]>([]);
  const [adhocIds, setAdhocIds] = useState<string[] | null>(null);
  const [searchText, setSearchText] = useState('');

  const [timerDurationMin, setTimerDurationMin] = useState(30);
  const [timerRemainingSec, setTimerRemainingSec] = useState(30 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const sessionSalt = useMemo(() => getSessionShuffleSalt(), []);
  const importRef = useRef<HTMLInputElement | null>(null);

  const qById = useMemo(() => {
    const m = new Map<string, QuizQuestion>();
    dataset.questions.forEach((q) => m.set(q.id, q));
    return m;
  }, [dataset.questions]);

  useEffect(() => {
    if (!jumpTab) return;
    setTab(jumpTab);
    setAdhocIds(null);
    setCurrentIdx(0);
    onClearJumpTab?.();
  }, [jumpTab, onClearJumpTab]);

  useEffect(() => {
    if (!jumpQuestionId) return;
    const found = qById.get(jumpQuestionId);
    if (found) {
      setTab('decks');
      setSelectedDeckId(found.deckId);
      setTypeFilter('ALL');
      setAdhocIds(null);
      const d = dataset.decks.find((x) => x.id === found.deckId);
      const idx = d ? d.questionIds.indexOf(found.id) : 0;
      setCurrentIdx(Math.max(0, idx));
    }
    onClearJump?.();
  }, [jumpQuestionId, qById, dataset.decks, onClearJump]);

  const generateCustom = (mcqOnly = customMcqOnly, cnt = customCount) => {
    let pool = dataset.questions.filter((q) => !mcqOnly || q.type === '单选题');
    pool = shufflePool(pool, Date.now());
    const sliced = cnt === 0 ? pool : pool.slice(0, cnt);
    setCustomIds(sliced.map((q) => q.id));
    setAdhocIds(null);
    setCurrentIdx(0);
  };

  useEffect(() => {
    if (tab === 'custom' && customIds.length === 0) {
      generateCustom();
    }
  }, [tab, customIds.length]);

  const nowTs = Date.now();
  const stats = useMemo(() => {
    let doneCount = 0;
    let objSubmitted = 0;
    let objCorrect = 0;
    let wrongCount = 0;
    let bookmarkCount = 0;
    let srsDueCount = 0;
    for (const q of dataset.questions) {
      if (practice.doneKeys[q.id]) doneCount++;
      if (practice.bookmarkedKeys[q.id]) bookmarkCount++;
      if (isWrongQuestion(q, practice)) wrongCount++;
      if (q.type === '单选题' && practice.submittedKeys[q.id]) {
        objSubmitted++;
        if (practice.selectedOptions[q.id] === q.answerKey) objCorrect++;
      }
      const due = practice.srsNextDue[q.id];
      if (due !== undefined && due <= nowTs) srsDueCount++;
    }
    const accuracyPct = objSubmitted > 0 ? Math.round((objCorrect / objSubmitted) * 100) : null;
    return { doneCount, objSubmitted, objCorrect, accuracyPct, wrongCount, bookmarkCount, srsDueCount };
  }, [dataset.questions, practice, nowTs]);

  const activeDeck = dataset.decks.find((d) => d.id === selectedDeckId) || dataset.decks[0];
  const deckIdx = dataset.decks.findIndex((d) => d.id === activeDeck.id);
  const activeRound = practice.deckRounds[activeDeck.id] || 1;

  const baseQueue = useMemo(() => {
    if (adhocIds && adhocIds.length > 0) {
      return adhocIds.map((id) => qById.get(id)).filter((x): x is QuizQuestion => Boolean(x));
    }
    if (tab === 'decks') {
      return activeDeck.questionIds
        .map((id) => qById.get(id))
        .filter((x): x is QuizQuestion => Boolean(x));
    }
    if (tab === 'custom') {
      return customIds.map((id) => qById.get(id)).filter((x): x is QuizQuestion => Boolean(x));
    }
    if (tab === 'wrong') {
      return dataset.questions.filter((q) => isWrongQuestion(q, practice));
    }
    if (tab === 'bookmarks') {
      return dataset.questions.filter((q) => Boolean(practice.bookmarkedKeys[q.id]));
    }
    if (tab === 'srs') {
      return dataset.questions
        .filter((q) => {
          const due = practice.srsNextDue[q.id];
          return due !== undefined && due <= nowTs;
        })
        .sort((a, b) => (practice.srsNextDue[a.id] || 0) - (practice.srsNextDue[b.id] || 0));
    }
    const kw = searchText.trim().toLowerCase();
    if (!kw) return dataset.questions;
    return dataset.questions.filter((q) =>
      `${q.id} ${q.title} ${q.stem} ${q.answerText} ${q.tag} ${q.sourceLabel}`
        .toLowerCase()
        .includes(kw),
    );
  }, [adhocIds, tab, activeDeck, customIds, dataset.questions, practice, nowTs, searchText, qById]);

  const visibleQuestions = useMemo(
    () => (typeFilter === 'ALL' ? baseQueue : baseQueue.filter((q) => q.type === typeFilter)),
    [baseQueue, typeFilter],
  );

  useEffect(() => {
    if (currentIdx >= visibleQuestions.length && visibleQuestions.length > 0) {
      setCurrentIdx(0);
    }
  }, [visibleQuestions.length, currentIdx]);

  useEffect(() => {
    onQuizFocusChange?.(tab !== 'search' && visibleQuestions.length > 0);
    return () => onQuizFocusChange?.(false);
  }, [tab, visibleQuestions.length, onQuizFocusChange]);

  useEffect(() => {
    if (!timerRunning || mode !== 'exam') return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, mode]);

  const currentQ = tab !== 'search' ? visibleQuestions[currentIdx] || null : null;

  const shuffledBundle = useMemo(() => {
    if (!currentQ || currentQ.type !== '单选题') return null;
    return buildShuffledOptions(
      currentQ.options,
      (o) => o.key,
      currentQ.id,
      activeRound,
      retryNonceMap[currentQ.id] || 0,
      sessionSalt,
      shuffleOpts,
    );
  }, [currentQ, activeRound, retryNonceMap, sessionSalt, shuffleOpts]);

  const isLockedInstant =
    Boolean(currentQ) &&
    currentQ!.type === '单选题' &&
    mode === 'instant' &&
    Boolean(practice.submittedKeys[currentQ!.id]) &&
    tab !== 'wrong' &&
    tab !== 'srs';

  const handleSelectMcq = (q: QuizQuestion, origKey: string) => {
    if (mode === 'instant' && practice.submittedKeys[q.id] && tab !== 'wrong' && tab !== 'srs') {
      return;
    }
    onChangePractice((prev) => {
      const next: QuizPracticeState = {
        ...prev,
        selectedOptions: { ...prev.selectedOptions, [q.id]: origKey },
      };
      if (mode === 'instant') {
        const correct = origKey === q.answerKey;
        const srs = computeNextSrsDue(correct ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
        next.submittedKeys = { ...prev.submittedKeys, [q.id]: true };
        next.doneKeys = { ...prev.doneKeys, [q.id]: true };
        next.srsNextDue = { ...prev.srsNextDue, [q.id]: srs.nextDue };
        next.srsStreak = { ...prev.srsStreak, [q.id]: srs.nextStreak };
        next.attemptHistory = {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            {
              ts: Date.now(),
              mode: 'instant' as const,
              round: activeRound,
              selectedKey: origKey,
              isCorrect: correct,
            },
          ].slice(-12),
        };
      }
      return next;
    });
  };

  const handleRateOpen = (q: QuizQuestion, rating: SelfRating) => {
    setRevealedMap((prev) => ({ ...prev, [q.id]: true }));
    onChangePractice((prev) => {
      const outcome = rating === 'mastered' ? 'correct' : rating === 'fuzzy' ? 'fuzzy' : 'wrong';
      const srs = computeNextSrsDue(outcome, prev.srsStreak[q.id] || 0);
      return {
        ...prev,
        selfRatings: { ...prev.selfRatings, [q.id]: rating },
        doneKeys: { ...prev.doneKeys, [q.id]: true },
        srsNextDue: { ...prev.srsNextDue, [q.id]: srs.nextDue },
        srsStreak: { ...prev.srsStreak, [q.id]: srs.nextStreak },
        attemptHistory: {
          ...prev.attemptHistory,
          [q.id]: [
            ...(prev.attemptHistory[q.id] || []),
            { ts: Date.now(), mode, round: activeRound, selfRating: rating },
          ].slice(-12),
        },
      };
    });
  };

  const handleRedoCurrent = () => {
    if (!currentQ) return;
    onChangePractice((prev) => {
      const nextSub = { ...prev.submittedKeys };
      const nextSel = { ...prev.selectedOptions };
      const nextRate = { ...prev.selfRatings };
      const nextDone = { ...prev.doneKeys };
      delete nextSub[currentQ.id];
      delete nextSel[currentQ.id];
      delete nextRate[currentQ.id];
      delete nextDone[currentQ.id];
      return {
        ...prev,
        submittedKeys: nextSub,
        selectedOptions: nextSel,
        selfRatings: nextRate,
        doneKeys: nextDone,
      };
    });
    setRetryNonceMap((prev) => ({ ...prev, [currentQ.id]: (prev[currentQ.id] || 0) + 1 }));
    setRevealedMap((prev) => ({ ...prev, [currentQ.id]: false }));
    onToast('已重置当前题目并重新乱序选项');
  };

  const handleSettleQueue = () => {
    if (visibleQuestions.length === 0) return;
    onChangePractice((prev) => {
      const nextSub = { ...prev.submittedKeys };
      const nextDone = { ...prev.doneKeys };
      const nextDue = { ...prev.srsNextDue };
      const nextStreak = { ...prev.srsStreak };
      let objCorrect = 0;
      let objTotal = 0;
      let openMastered = 0;
      let openRated = 0;
      const wrongIds: string[] = [];

      for (const q of visibleQuestions) {
        if (q.type === '单选题') {
          objTotal++;
          const picked = prev.selectedOptions[q.id];
          nextSub[q.id] = true;
          if (picked) nextDone[q.id] = true;
          const ok = picked === q.answerKey;
          if (ok) objCorrect++;
          else wrongIds.push(q.id);
          const srs = computeNextSrsDue(ok ? 'correct' : 'wrong', prev.srsStreak[q.id] || 0);
          nextDue[q.id] = srs.nextDue;
          nextStreak[q.id] = srs.nextStreak;
        } else {
          const rt = prev.selfRatings[q.id];
          if (rt) {
            openRated++;
            if (rt === 'mastered') openMastered++;
            else wrongIds.push(q.id);
          }
        }
      }

      const denom = objTotal + openRated;
      const acc = denom > 0 ? Math.round(((objCorrect + openMastered) / denom) * 100) : 0;
      const sub = {
        id: `sub-${Date.now()}`,
        deckId: tab === 'decks' ? activeDeck.id : tab,
        deckTitle: tab === 'decks' ? activeDeck.code : '冲刺卷',
        round: activeRound,
        ts: Date.now(),
        objectiveCorrect: objCorrect,
        objectiveTotal: objTotal,
        openMastered,
        openRated,
        accuracyPct: acc,
        wrongQuestionIds: wrongIds,
      };
      return {
        ...prev,
        submittedKeys: nextSub,
        doneKeys: nextDone,
        srsNextDue: nextDue,
        srsStreak: nextStreak,
        submissions: [...prev.submissions, sub],
      };
    });

    const rev: Record<string, boolean> = {};
    visibleQuestions.forEach((q) => {
      rev[q.id] = true;
    });
    setRevealedMap((prev) => ({ ...prev, ...rev }));
    onToast('已结算并记入历次正确率曲线');
  };

  const handleStartNextRound = () => {
    if (visibleQuestions.length === 0) return;
    const ids = new Set(visibleQuestions.map((q) => q.id));
    onChangePractice((prev) => {
      const prune = <T,>(rec: Record<string, T>) => {
        const next: Record<string, T> = {};
        for (const [k, v] of Object.entries(rec)) {
          if (!ids.has(k)) next[k] = v;
        }
        return next;
      };
      const nextRounds = { ...prev.deckRounds };
      if (tab === 'decks') {
        nextRounds[activeDeck.id] = (nextRounds[activeDeck.id] || 1) + 1;
      }
      return {
        ...prev,
        doneKeys: prune(prev.doneKeys),
        selectedOptions: prune(prev.selectedOptions),
        submittedKeys: prune(prev.submittedKeys),
        selfRatings: prune(prev.selfRatings),
        deckRounds: nextRounds,
      };
    });
    setRevealedMap({});
    setCurrentIdx(0);
    onToast(`已开启第 ${activeRound + 1} 轮重刷`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tab === 'search') return;
      if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(Math.max(0, visibleQuestions.length - 1), i + 1));
      } else if (currentQ && currentQ.type === '单选题' && shuffledBundle) {
        const map: Record<string, number> = {
          a: 0,
          b: 1,
          c: 2,
          d: 3,
          '1': 0,
          '2': 1,
          '3': 2,
          '4': 3,
        };
        const idx = map[e.key.toLowerCase()];
        if (idx !== undefined && shuffledBundle.entries[idx]) {
          handleSelectMcq(currentQ, shuffledBundle.entries[idx].originalKey);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, visibleQuestions.length, currentQ, shuffledBundle, mode, practice.submittedKeys]);

  const queueStats = useMemo(() => {
    let done = 0;
    let correct = 0;
    let wrong = 0;
    let fuzzy = 0;
    let mcqDone = 0;
    let mcqTotal = 0;
    let openDone = 0;
    let openTotal = 0;
    for (const q of visibleQuestions) {
      if (q.type === '单选题') {
        mcqTotal++;
        if (practice.submittedKeys[q.id]) {
          done++;
          mcqDone++;
          if (practice.selectedOptions[q.id] === q.answerKey) correct++;
          else wrong++;
        }
      } else {
        openTotal++;
        const rt = practice.selfRatings[q.id];
        if (rt) {
          done++;
          openDone++;
          if (rt === 'mastered') correct++;
          else if (rt === 'fuzzy') fuzzy++;
          else wrong++;
        }
      }
    }
    const liveAcc = done > 0 ? Math.round((correct / done) * 100) : null;
    const totalPct = visibleQuestions.length > 0 ? Math.round((done / visibleQuestions.length) * 100) : 0;
    return { done, correct, wrong, fuzzy, mcqDone, mcqTotal, openDone, openTotal, liveAcc, totalPct };
  }, [visibleQuestions, practice]);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(practice, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `filming-robot-quiz-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    onToast('已导出答辩刷题进度');
  };

  const handleImport: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<QuizPracticeState>;
        onChangePractice((prev) => ({ ...prev, ...parsed }));
        onToast('已导入刷题进度备份');
      } catch {
        onToast('备份文件格式错误');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyPrompt = async () => {
    if (!currentQ) return;
    const text = `请结合拍片机器人项目实测数据精讲以下答辩题目：\n题号：${currentQ.id}（${currentQ.sourceLabel}）\n题干：${currentQ.stem}\n参考要点：${currentQ.answerText}`;
    try {
      await navigator.clipboard.writeText(text);
      onToast('已复制 AI 精讲提问词');
    } catch {
      // ignore
    }
  };

  const recentSubmissions = practice.submissions.slice(-8);
  const totalMcq = dataset.questions.filter((q) => q.type === '单选题').length;
  const totalOpen = dataset.questions.length - totalMcq;

  const renderAnswerSheet = (onAfterSelect?: () => void) => (
    <div className="sheet-card">
      <div className="sheet-card__head">
        <div>
          <strong>答题卡</strong>
          <span className="sheet-card__sub mono">
            {visibleQuestions.length} 题 · 第 {activeRound} 轮
          </span>
        </div>
        <span className="badge badge--accent mono">
          已做 {queueStats.done}/{visibleQuestions.length}
        </span>
      </div>

      <div className="sheet-live-acc mono">
        <span className="sheet-live-acc__ok">对 {queueStats.correct}</span>
        <span>·</span>
        <span className="sheet-live-acc__err">错 {queueStats.wrong}</span>
        {queueStats.fuzzy > 0 && (
          <>
            <span>·</span>
            <span className="sheet-live-acc__fuzzy">模糊 {queueStats.fuzzy}</span>
          </>
        )}
        <strong
          className={
            queueStats.liveAcc === null
              ? 'sheet-live-acc__pct'
              : queueStats.liveAcc >= 80
                ? 'sheet-live-acc__pct sheet-live-acc__pct--good'
                : queueStats.liveAcc >= 60
                  ? 'sheet-live-acc__pct sheet-live-acc__pct--mid'
                  : 'sheet-live-acc__pct sheet-live-acc__pct--bad'
          }
        >
          实时 {queueStats.liveAcc !== null ? `${queueStats.liveAcc}%` : '—'}
        </strong>
      </div>

      <div className="sheet-progress">
        <div className="mini-progress">
          <span className="mini-progress__fill" style={{ width: `${queueStats.totalPct}%` }} />
        </div>
        <div className="sheet-progress__meta mono">
          <span>
            单选 {queueStats.mcqDone}/{queueStats.mcqTotal}
          </span>
          <span>
            答辩问答 {queueStats.openDone}/{queueStats.openTotal}
          </span>
        </div>
      </div>

      <div className="sheet-grid">
        {visibleQuestions.map((q, idx) => {
          const picked = practice.selectedOptions[q.id];
          const submitted = Boolean(practice.submittedKeys[q.id]);
          const rt = practice.selfRatings[q.id];
          const hasDraft = Boolean(practice.selfDrafts[q.id]?.trim());
          const isOk = q.type === '单选题' ? submitted && picked === q.answerKey : rt === 'mastered';
          const isWrong = q.type === '单选题' ? submitted && picked !== q.answerKey : rt === 'missed';
          const isFuzzy = q.type !== '单选题' && rt === 'fuzzy';
          const isPending = q.type === '单选题' && !submitted && Boolean(picked);
          const isDraftOnly = !isOk && !isWrong && !isFuzzy && !isPending && hasDraft;
          const isCur = idx === currentIdx;

          let cls = 'sheet-cell mono';
          if (isCur) cls += ' sheet-cell--active';
          if (isOk) cls += ' sheet-cell--ok';
          else if (isWrong) cls += ' sheet-cell--wrong';
          else if (isFuzzy) cls += ' sheet-cell--fuzzy';
          else if (isPending) cls += ' sheet-cell--picked';
          else if (isDraftOnly) cls += ' sheet-cell--done';

          return (
            <button
              key={q.id}
              type="button"
              className={cls}
              title={`${q.id} · ${q.title}`}
              onClick={() => {
                setCurrentIdx(idx);
                onAfterSelect?.();
              }}
            >
              <span>{idx + 1}</span>
              {isOk && <Check size={10} className="sheet-cell__mark" aria-hidden="true" />}
              {isWrong && <X size={10} className="sheet-cell__mark" aria-hidden="true" />}
              {isFuzzy && <span className="sheet-cell__glyph">~</span>}
              {isDraftOnly && <span className="sheet-cell__glyph">✎</span>}
              {isPending && <span className="sheet-cell__dot" />}
            </button>
          );
        })}
      </div>

      <div className="sheet-legend" aria-label="答题卡状态图例">
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--ok">✓</span>正确
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--wrong">✕</span>错误
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--fuzzy">~</span>模糊
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--picked">•</span>待交
        </span>
        <span className="sheet-legend__item">
          <span className="sheet-legend__dot sheet-legend__dot--cur" />当前
        </span>
      </div>

      <div className="sheet-actions">
        <button
          type="button"
          className="btn btn--primary btn--full"
          onClick={() => {
            handleSettleQueue();
            onAfterSelect?.();
          }}
        >
          <Send size={14} aria-hidden="true" />
          <span>{mode === 'exam' ? '整卷交卷并计分' : '结算并记入正确率'}</span>
        </button>

        {queueStats.wrong > 0 && (
          <button
            type="button"
            className="btn btn--accent-outline btn--full"
            onClick={() => {
              const ids = visibleQuestions
                .filter((q) => isWrongQuestion(q, practice))
                .map((q) => q.id);
              if (ids.length > 0) {
                setAdhocIds(ids);
                setCurrentIdx(0);
                onAfterSelect?.();
              }
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>重做错题 {queueStats.wrong} 题</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn--secondary btn--full"
          onClick={() => {
            handleStartNextRound();
            onAfterSelect?.();
          }}
        >
          <Play size={14} aria-hidden="true" />
          <span>开第 {activeRound + 1} 轮重刷</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="mock-page">
      {/* Page Header */}
      <header className="page-header">
        <div className="page-header__main">
          <h1>答辩刷题工作台</h1>
          <p className="page-header__sub">
            基于项目真实术语词典、W2 真机 7 项故障用例、10 页汇报数据出处与全部 41 道评委追问构建，共{' '}
            {dataset.decks.length} 套专题 {dataset.questions.length} 题（单选 {totalMcq} + 答辩问答{' '}
            {totalOpen}）。
          </p>
        </div>
        <div className="page-header__meta">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setShowTrend((v) => !v)}
          >
            <TrendingUp size={14} aria-hidden="true" />
            <span>{showTrend ? '收起曲线' : `正确率曲线 ${practice.submissions.length}`}</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleExport}>
            <Download size={14} aria-hidden="true" />
            <span>导出进度</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => importRef.current?.click()}
          >
            <Upload size={14} aria-hidden="true" />
            <span>导入备份</span>
          </button>
          <UsageTipPopover
            summary="单题刷题卡片配合右侧常驻答题卡，支持即时判分与整卷模考计时双模式。键盘 A–D 或 1–4 快速作答，左右方向键切换题目，点击配图可放大查看对应汇报页原图。"
            meta={`${dataset.decks.length} 套专题 · ${dataset.questions.length} 题 · 全本地离线可用`}
          />
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="visually-hidden"
            onChange={handleImport}
          />
        </div>
      </header>

      {/* 5-KPI Strip */}
      <section className="mock-kpi-grid" aria-label="答辩刷题统计">
        <div className="mock-kpi-card">
          <span className="mock-kpi-card__label">题库总规模</span>
          <strong className="mock-kpi-card__val mono">{dataset.questions.length}</strong>
          <span className="mock-kpi-card__sub">
            {dataset.decks.length} 套卷 · 单选 {totalMcq} · 问答 {totalOpen}
          </span>
        </div>
        <div className="mock-kpi-card">
          <span className="mock-kpi-card__label">已练习进度</span>
          <strong className="mock-kpi-card__val mono">
            {stats.doneCount} / {dataset.questions.length}
          </strong>
          <span className="mock-kpi-card__sub">
            完成率 {Math.round((stats.doneCount / Math.max(1, dataset.questions.length)) * 100)}%
          </span>
        </div>
        <div className="mock-kpi-card">
          <span className="mock-kpi-card__label">客观题正确率</span>
          <strong className="mock-kpi-card__val mono">
            {stats.accuracyPct !== null ? `${stats.accuracyPct}%` : '—'}
          </strong>
          <span className="mock-kpi-card__sub">
            已判 {stats.objSubmitted} 题 · 答对 {stats.objCorrect} 题
          </span>
        </div>
        <div className="mock-kpi-card">
          <span className="mock-kpi-card__label">错题与待复习</span>
          <strong className="mock-kpi-card__val mono">{stats.wrongCount}</strong>
          <span className="mock-kpi-card__sub">
            SRS 到期 {stats.srsDueCount} · 收藏 {stats.bookmarkCount}
          </span>
        </div>
        <div className="mock-kpi-card">
          <span className="mock-kpi-card__label">汇报页图联动</span>
          <strong className="mock-kpi-card__val mono">10 页</strong>
          <span className="mock-kpi-card__sub">每题直连汇报原图与出处说明</span>
        </div>
      </section>

      {/* Collapsible Trend Chart */}
      {showTrend && (
        <section className="surface-card trend-panel">
          <div className="trend-panel__head">
            <strong>历次结算正确率走势</strong>
            <span className="mono section-hint">
              {recentSubmissions.length > 0 ? `最近 ${recentSubmissions.length} 次交卷` : '结算后自动生成曲线'}
            </span>
          </div>
          {recentSubmissions.length > 0 ? (
            <svg className="trend-svg" viewBox="0 0 560 92" role="img" aria-label="正确率走势图">
              <line x1="28" y1="16" x2="544" y2="16" stroke="var(--color-border)" strokeDasharray="3 3" />
              <line x1="28" y1="46" x2="544" y2="46" stroke="var(--color-border)" strokeDasharray="3 3" />
              <line x1="28" y1="76" x2="544" y2="76" stroke="var(--color-border)" />
              {recentSubmissions.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2"
                  points={recentSubmissions
                    .map((s, i) => {
                      const x = 42 + (i * 488) / Math.max(1, recentSubmissions.length - 1);
                      const y = 76 - (s.accuracyPct / 100) * 60;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
              )}
              {recentSubmissions.map((s, i) => {
                const x =
                  recentSubmissions.length === 1
                    ? 286
                    : 42 + (i * 488) / Math.max(1, recentSubmissions.length - 1);
                const y = 76 - (s.accuracyPct / 100) * 60;
                return (
                  <g key={s.id}>
                    <circle cx={x} cy={y} r="4" fill="var(--color-accent)" />
                    <text x={x} y={y - 8} textAnchor="middle" fill="var(--color-text)" fontSize="10">
                      {s.deckTitle}:{s.accuracyPct}%
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <p className="section-hint">完成作答并点击右侧答题卡“结算并记入正确率”即可生成走势。</p>
          )}
        </section>
      )}

      {/* Underline Sub-tabs + Segmented Mode Toggle */}
      <div className="subtabs-bar">
        <ScrollStrip role="tablist" ariaLabel="刷题模式切换" className="underline-tabs-strip">
          {(
            [
              { id: 'decks', label: '按专题套卷', count: dataset.decks.length },
              { id: 'custom', label: '自由组卷冲刺', count: customIds.length || null },
              { id: 'srs', label: 'SRS 复习', count: stats.srsDueCount },
              { id: 'wrong', label: '错题本', count: stats.wrongCount },
              { id: 'bookmarks', label: '收藏夹', count: stats.bookmarkCount },
              { id: 'search', label: '全库检索', count: dataset.questions.length },
            ] as Array<{ id: BankTab; label: string; count: number | null }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className="underline-tab"
              onClick={() => {
                setTab(t.id);
                setAdhocIds(null);
                setCurrentIdx(0);
              }}
            >
              <span>{t.label}</span>
              {t.count !== null && <span className="underline-tab__count mono">{t.count}</span>}
            </button>
          ))}
        </ScrollStrip>

        {tab !== 'search' && (
          <div className="segmented" role="group" aria-label="判分方式">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={mode === 'instant'}
              onClick={() => setMode('instant')}
            >
              即时判分
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={mode === 'exam'}
              onClick={() => setMode('exam')}
            >
              整卷模考
            </button>
          </div>
        )}
      </div>

      {/* Deck Picker Bar */}
      {tab === 'decks' && (
        <div className="paper-picker-bar">
          <div className="paper-picker-nav">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={deckIdx <= 0}
              onClick={() => {
                if (deckIdx > 0) {
                  setSelectedDeckId(dataset.decks[deckIdx - 1].id);
                  setAdhocIds(null);
                  setCurrentIdx(0);
                }
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>上一套</span>
            </button>
            <div className="paper-picker-bar__combo">
              <DeckCombobox
                decks={dataset.decks}
                selectedDeckId={activeDeck.id}
                deckRounds={practice.deckRounds}
                onSelectDeck={(id) => {
                  setSelectedDeckId(id);
                  setAdhocIds(null);
                  setCurrentIdx(0);
                }}
              />
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={deckIdx >= dataset.decks.length - 1}
              onClick={() => {
                if (deckIdx < dataset.decks.length - 1) {
                  setSelectedDeckId(dataset.decks[deckIdx + 1].id);
                  setAdhocIds(null);
                  setCurrentIdx(0);
                }
              }}
            >
              <span>下一套</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Custom Sprint Controls */}
      {tab === 'custom' && (
        <section className="surface-card custom-bar">
          <div className="btn-group">
            <ToggleSwitch
              checked={customMcqOnly}
              onChange={(v) => {
                setCustomMcqOnly(v);
                generateCustom(v, customCount);
              }}
              label="仅抽单选题"
            />
            {[10, 20, 30, 0].map((cnt) => (
              <button
                key={cnt}
                type="button"
                className={customCount === cnt ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                onClick={() => {
                  setCustomCount(cnt);
                  generateCustom(customMcqOnly, cnt);
                }}
              >
                {cnt === 0 ? '全部' : `${cnt} 题`}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => generateCustom()}>
            <Shuffle size={14} aria-hidden="true" />
            <span>重新随机组卷</span>
          </button>
        </section>
      )}

      {/* Exam Countdown Timer */}
      {tab !== 'search' && mode === 'exam' && (
        <div className="exam-timer-bar" role="region" aria-label="整卷模考计时器">
          <div className="exam-timer-bar__left">
            <Timer size={16} aria-hidden="true" />
            <strong>模拟答辩倒计时</strong>
            <span
              className={
                timerRemainingSec <= 300
                  ? 'exam-timer-readout exam-timer-readout--warn mono'
                  : 'exam-timer-readout mono'
              }
            >
              {formatCountdown(timerRemainingSec)}
            </span>
          </div>
          <div className="btn-group">
            <select
              className="select-input"
              aria-label="选择模考时长"
              value={timerDurationMin}
              disabled={timerRunning}
              onChange={(e) => {
                const mins = Number(e.target.value);
                setTimerDurationMin(mins);
                setTimerRemainingSec(mins * 60);
              }}
            >
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m} 分钟
                </option>
              ))}
            </select>
            <button
              type="button"
              className={timerRunning ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm'}
              onClick={() => setTimerRunning((r) => !r)}
            >
              {timerRunning ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              <span>{timerRunning ? '暂停' : '开始计时'}</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setTimerRunning(false);
                setTimerRemainingSec(timerDurationMin * 60);
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>重置</span>
            </button>
          </div>
        </div>
      )}

      {/* Type Filter & Switches */}
      {tab !== 'search' && (
        <div className="type-filter-bar">
          <ScrollStrip role="group" ariaLabel="按题型筛选" className="type-filter-bar__strip">
            {(['ALL', '单选题', '答辩问答题'] as const).map((t) => {
              const cnt =
                t === 'ALL' ? baseQueue.length : baseQueue.filter((q) => q.type === t).length;
              return (
                <button
                  key={t}
                  type="button"
                  className={typeFilter === t ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  onClick={() => {
                    setTypeFilter(t);
                    setCurrentIdx(0);
                  }}
                >
                  <span>{t === 'ALL' ? '全部题型' : t}</span>
                  <span className="chip__count mono">{cnt}</span>
                </button>
              );
            })}
          </ScrollStrip>
          <div className="type-filter-bar__right">
            <ToggleSwitch
              id="fr-shuffle-switch"
              checked={shuffleOpts}
              onChange={setShuffleOpts}
              label="选项自动乱序"
            />
            <ToggleSwitch
              id="fr-slide-switch"
              checked={showSlideImg}
              onChange={setShowSlideImg}
              label="显示汇报原图"
            />
          </div>
        </div>
      )}

      {/* Search Tab vs Single-Question Quiz Workbench */}
      {tab === 'search' ? (
        <section className="surface-card search-section">
          <input
            type="search"
            className="search-input"
            placeholder="输入关键词检索全库术语、故障用例与 41 道答辩问答，例如：VitTrack、U2Netp、409、17.35ms、SmolVLA…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <div className="section-hint mono">匹配共 {visibleQuestions.length} 题</div>
          <div className="search-result-list">
            {visibleQuestions.map((q) => (
              <div key={q.id} className="role-card role-card--question">
                <div className="role-card__meta">
                  <div className="badge-row">
                    <span className="badge badge--ink mono">{q.id}</span>
                    <span className="badge badge--accent mono">{q.deckCode}</span>
                    <span className="badge">{q.type}</span>
                    <span className="badge">{q.tag}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary btn--xs"
                    onClick={() => {
                      setTab('decks');
                      setSelectedDeckId(q.deckId);
                      setTypeFilter('ALL');
                      setAdhocIds(null);
                      const d = dataset.decks.find((x) => x.id === q.deckId);
                      setCurrentIdx(Math.max(0, d ? d.questionIds.indexOf(q.id) : 0));
                    }}
                  >
                    单题卡片刷此题
                  </button>
                </div>
                <strong>{q.title}</strong>
                <p className="stem-paragraph">{q.stem}</p>
              </div>
            ))}
          </div>
        </section>
      ) : visibleQuestions.length === 0 || !currentQ ? (
        <div className="surface-card empty-state">
          <p>
            {tab === 'wrong'
              ? '当前错题本为空。'
              : tab === 'bookmarks'
                ? '尚未收藏任何题目。'
                : tab === 'srs'
                  ? '今日到期的 SRS 复习题已全部完成。'
                  : '当前筛选下没有题目。'}
          </p>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setTab('decks');
              setTypeFilter('ALL');
              setAdhocIds(null);
            }}
          >
            返回按专题套卷刷题
          </button>
        </div>
      ) : (
        <div className="quiz-layout">
          <section className="quiz-main" aria-label="当前答辩刷题作答区">
            <header className="quiz-card-head">
              <div className="badge-row">
                {adhocIds && <span className="badge badge--warning">错题定向重刷</span>}
                <span className="badge badge--ink mono">{currentQ.id}</span>
                <span className="badge badge--accent mono">{currentQ.deckCode}</span>
                <span className="badge mono">第 {activeRound} 轮</span>
                <span className="badge">{currentQ.type}</span>
                <span className="badge">{currentQ.tag}</span>
                <span className="badge">{currentQ.sourceLabel}</span>
              </div>

              <div className="btn-group">
                <button
                  type="button"
                  className={practice.bookmarkedKeys[currentQ.id] ? 'icon-btn icon-btn--active' : 'icon-btn'}
                  aria-pressed={Boolean(practice.bookmarkedKeys[currentQ.id])}
                  title={practice.bookmarkedKeys[currentQ.id] ? '取消收藏' : '收藏此题'}
                  onClick={() =>
                    onChangePractice((prev) => ({
                      ...prev,
                      bookmarkedKeys: {
                        ...prev.bookmarkedKeys,
                        [currentQ.id]: !prev.bookmarkedKeys[currentQ.id],
                      },
                    }))
                  }
                >
                  <Star
                    size={16}
                    fill={practice.bookmarkedKeys[currentQ.id] ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="重做此题并重新乱序选项"
                  onClick={handleRedoCurrent}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="role-card role-card--question">
              <div className="role-card__meta">
                <div className="badge-row">
                  <span className="badge badge--ink mono">
                    原题 · 第 {currentIdx + 1} / {visibleQuestions.length} 题
                  </span>
                  {currentQ.type === '单选题' && (
                    <span className="badge">
                      <Shuffle size={12} aria-hidden="true" />
                      {shuffledBundle?.isShuffled ? '选项已自动乱序' : '原题选项顺序'}
                    </span>
                  )}
                </div>
                <span className="kbd-tip">快捷键：A–D / 1–4 作答 · ← / → 切题</span>
              </div>
              <h2 className="quiz-q-title">{currentQ.title}</h2>
              <p className="stem-paragraph">{currentQ.stem}</p>
            </div>

            {currentQ.type === '单选题' && shuffledBundle && (() => {
              const picked = practice.selectedOptions[currentQ.id];
              const submitted = Boolean(practice.submittedKeys[currentQ.id]);
              const isCorrect = submitted && picked === currentQ.answerKey;
              const showGraded =
                (mode === 'instant' && submitted) || Boolean(revealedMap[currentQ.id]);
              const displayAnswerKey =
                (currentQ.answerKey && shuffledBundle.origToDisplay[currentQ.answerKey]) ||
                currentQ.answerKey ||
                'A';
              const displayPickedKey = (picked && shuffledBundle.origToDisplay[picked]) || picked || '';

              return (
                <div className="option-list" role="group" aria-label="题目选项">
                  {shuffledBundle.entries.map((entry) => {
                    const isChosen = picked === entry.originalKey;
                    const isRightOpt = entry.originalKey === currentQ.answerKey;
                    let cls = 'option-card';
                    if (showGraded && isRightOpt) cls += ' option-card--correct';
                    else if (showGraded && isChosen && !isRightOpt) cls += ' option-card--wrong';
                    else if (isChosen) cls += ' option-card--selected';

                    return (
                      <button
                        key={entry.displayKey}
                        type="button"
                        className={cls}
                        disabled={isLockedInstant}
                        aria-pressed={isChosen}
                        onClick={() => handleSelectMcq(currentQ, entry.originalKey)}
                      >
                        <span className="option-card__bubble">{entry.displayKey}</span>
                        <span className="option-card__text">{entry.item.text}</span>
                        {showGraded && isRightOpt && (
                          <span className="option-card__status option-card__status--ok">
                            <CheckCircle2 size={18} aria-hidden="true" />
                          </span>
                        )}
                        {showGraded && isChosen && !isRightOpt && (
                          <span className="option-card__status option-card__status--err">
                            <XCircle size={18} aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {isLockedInstant && (
                    <div className="option-lock-bar" role="status">
                      <span className={isCorrect ? 'badge badge--success' : 'badge badge--error'}>
                        {isCorrect
                          ? `已判正确锁定 · 选 ${displayPickedKey}`
                          : `已判错锁定 · 选 ${displayPickedKey} · 正确 ${displayAnswerKey}`}
                      </span>
                      <button type="button" className="btn btn--ghost btn--xs" onClick={handleRedoCurrent}>
                        <RotateCcw size={13} aria-hidden="true" />
                        <span>重做并乱序</span>
                      </button>
                    </div>
                  )}

                  {!showGraded && (
                    <div>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() =>
                          setRevealedMap((prev) => ({ ...prev, [currentQ.id]: true }))
                        }
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>提前查看参考解析</span>
                      </button>
                    </div>
                  )}

                  {showGraded && (
                    <div className="role-card role-card--answer">
                      <div className="role-card__meta">
                        <span className="badge badge--success">标准解析与项目出处</span>
                        <span className="badge badge--success mono">正确选项 {displayAnswerKey}</span>
                      </div>
                      <p className="answer-paragraph">{currentQ.answerText}</p>
                    </div>
                  )}
                </div>
              );
            })()}

            {currentQ.type === '答辩问答题' && (
              <div className="practice-draft-wrap">
                <div className="practice-draft-head">
                  <span className="section-hint">口述答辩要点草稿 · 自动保存于本地</span>
                  {practice.selfRatings[currentQ.id] === 'mastered' ? (
                    <span className="badge badge--success">✓ 已掌握</span>
                  ) : practice.selfRatings[currentQ.id] === 'fuzzy' ? (
                    <span className="badge badge--warning">~ 有点模糊</span>
                  ) : practice.selfRatings[currentQ.id] === 'missed' ? (
                    <span className="badge badge--error">✕ 不会，已入错题</span>
                  ) : null}
                </div>

                <textarea
                  className="textarea"
                  rows={4}
                  placeholder="先默写面对评委时的核心回答提纲、真实数据出处与诚实回应要点，再核对下方标准答辩参考…"
                  value={practice.selfDrafts[currentQ.id] || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    onChangePractice((prev) => ({
                      ...prev,
                      selfDrafts: { ...prev.selfDrafts, [currentQ.id]: val },
                    }));
                  }}
                />

                <div className="practice-draft-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() =>
                      setRevealedMap((prev) => ({
                        ...prev,
                        [currentQ.id]: !prev[currentQ.id],
                      }))
                    }
                  >
                    {revealedMap[currentQ.id] ? (
                      <EyeOff size={14} aria-hidden="true" />
                    ) : (
                      <Eye size={14} aria-hidden="true" />
                    )}
                    <span>{revealedMap[currentQ.id] ? '收起答辩参考答案' : '查看答辩参考答案'}</span>
                  </button>

                  <div className="btn-group">
                    {(
                      [
                        { id: 'mastered', label: '已掌握' },
                        { id: 'fuzzy', label: '有点模糊' },
                        { id: 'missed', label: '不会，加入错题' },
                      ] as Array<{ id: SelfRating; label: string }>
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className={
                          practice.selfRatings[currentQ.id] === g.id
                            ? 'chip chip--active chip--sm'
                            : 'chip chip--sm'
                        }
                        onClick={() => handleRateOpen(currentQ, g.id)}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                {revealedMap[currentQ.id] && (
                  <div className="role-card role-card--answer">
                    <div className="role-card__meta">
                      <span className="badge badge--success">标准答辩参考</span>
                    </div>
                    <p className="answer-paragraph">{currentQ.answerText}</p>
                  </div>
                )}
              </div>
            )}

            {/* Grounded Slide Image Evidence Card */}
            {currentQ.slideImage && (
              <div className="role-card role-card--textbook">
                <div className="role-card__meta">
                  <span className="badge badge--warning">
                    <ImageIcon size={12} aria-hidden="true" />
                    关联汇报原页 · {currentQ.sourceLabel}
                  </span>
                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn--secondary btn--xs"
                      onClick={() => void handleCopyPrompt()}
                    >
                      <Copy size={13} aria-hidden="true" />
                      <span>复制 AI 精讲词</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--xs"
                      onClick={() =>
                        setZoomSlide({ src: currentQ.slideImage!, title: currentQ.sourceLabel })
                      }
                    >
                      <Maximize2 size={13} aria-hidden="true" />
                      <span>放大查看整页</span>
                    </button>
                  </div>
                </div>
                {currentQ.evidenceQuote && (
                  <p className="slide-evidence-quote">{currentQ.evidenceQuote}</p>
                )}
                {showSlideImg && (
                  <button
                    type="button"
                    className="slide-evidence-thumb"
                    onClick={() =>
                      setZoomSlide({ src: currentQ.slideImage!, title: currentQ.sourceLabel })
                    }
                  >
                    <img src={currentQ.slideImage} alt={currentQ.sourceLabel} loading="lazy" />
                  </button>
                )}
              </div>
            )}

            {/* Collapsible Attempt History */}
            {(practice.attemptHistory[currentQ.id]?.length || 0) > 0 && (
              <div className="history-box">
                <button
                  type="button"
                  className="history-spoiler-btn"
                  aria-expanded={Boolean(showHistoryMap[currentQ.id])}
                  onClick={() =>
                    setShowHistoryMap((prev) => ({
                      ...prev,
                      [currentQ.id]: !prev[currentQ.id],
                    }))
                  }
                >
                  <span className="history-spoiler-btn__left mono">
                    <History size={13} aria-hidden="true" />
                    <span>
                      历史作答 {practice.attemptHistory[currentQ.id].length} 次 ·{' '}
                      {showHistoryMap[currentQ.id] ? '点击收起' : '默认折叠防剧透'}
                    </span>
                  </span>
                  {showHistoryMap[currentQ.id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {showHistoryMap[currentQ.id] && (
                  <ul className="attempt-list">
                    {practice.attemptHistory[currentQ.id].map((h, i) => (
                      <li key={i} className="attempt-list__row">
                        <span className="attempt-list__time mono">
                          {new Date(h.ts).toLocaleTimeString()}
                        </span>
                        <span className="badge badge--xs mono">第 {h.round} 轮</span>
                        {h.selectedKey && (
                          <span
                            className={`badge badge--xs ${h.isCorrect ? 'badge--success' : 'badge--error'}`}
                          >
                            原卷 {h.selectedKey} · {h.isCorrect ? '✓' : '✕'}
                          </span>
                        )}
                        {h.selfRating && (
                          <span className="badge badge--xs">
                            {h.selfRating === 'mastered'
                              ? '已掌握'
                              : h.selfRating === 'fuzzy'
                                ? '有点模糊'
                                : '不会'}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <footer className="quiz-nav-footer">
              <button
                type="button"
                className="btn btn--secondary"
                disabled={currentIdx <= 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>上一题</span>
              </button>
              <span className="pager-count mono">
                {currentIdx + 1} / {visibleQuestions.length}
              </span>
              <button
                type="button"
                className="btn btn--primary"
                disabled={currentIdx >= visibleQuestions.length - 1}
                onClick={() => setCurrentIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
              >
                <span>下一题</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </footer>
          </section>

          <aside className="quiz-rail desktop-only-rail" aria-label="题号答题卡">
            {renderAnswerSheet()}
          </aside>

          <div className="mobile-quiz-bar">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={currentIdx <= 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>上一题</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setMobileSheetOpen(true)}
            >
              <Grid2x2 size={15} aria-hidden="true" />
              <span className="mono">
                {currentIdx + 1} / {visibleQuestions.length} · 答题卡
              </span>
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={currentIdx >= visibleQuestions.length - 1}
              onClick={() => setCurrentIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
            >
              <span>下一题</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>

          <MobileSheet
            open={mobileSheetOpen}
            title={`答题卡（${visibleQuestions.length} 题）`}
            onClose={() => setMobileSheetOpen(false)}
          >
            {renderAnswerSheet(() => setMobileSheetOpen(false))}
          </MobileSheet>
        </div>
      )}

      {/* Slide Lightbox */}
      {zoomSlide && (
        <div
          className="ppt-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={zoomSlide.title}
          onClick={() => setZoomSlide(null)}
        >
          <div className="ppt-lightbox__inner" onClick={(e) => e.stopPropagation()}>
            <div className="ppt-lightbox__bar">
              <strong>{zoomSlide.title}</strong>
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="关闭大图"
                onClick={() => setZoomSlide(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <img src={zoomSlide.src} alt={zoomSlide.title} className="ppt-lightbox__img" />
          </div>
        </div>
      )}
    </div>
  );
}

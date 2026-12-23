import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  Eye,
  FileDown,
  FileText,
  Grid2x2,
  History,
  Layers,
  List,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  Sparkles,
  Star,
  Timer,
  TrendingUp,
  Upload,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  Chapter,
  ContextDrawerTarget,
  KnowledgeCard,
  MockExamDataset,
  MockPaper,
  MockPaperSubmission,
  MockPracticeState,
  MockQuestion,
  MockQuestionType,
  UserAnnotationState,
} from '../types';
import type { SrsStateMap } from '../utils/srsStore';
import { formatSrsStatus, isSrsDue } from '../utils/srsStore';
import type { ResumeState } from '../utils/resumeStore';
import { expandSearchQuery, scoreSmartText } from '../utils/smartSearch';
import {
  buildShuffledOptions,
  getSessionShuffleSalt,
  remapShuffledAnswerMarkdown,
} from '../utils/optionShuffle';
import {
  EXAM_100_PRESET_META,
  appendReinforcementForMisses,
  buildAiTutorPrompt,
  buildStandardExam100,
  buildStandardExam100Markdown,
  buildWrongBookMarkdown,
  downloadTextFile,
  getPaperPdfTarget,
  hydrateReinforceEntries,
  loadStoredReinforcementMap,
  saveStoredReinforcementMap,
  serializeReinforceEntries,
  type Exam100Preset,
  type ReinforceAttemptState,
  type ReinforceEntry,
  type StandardExam100Deck,
} from '../utils/quizBankTools';
import type { DsClassificationProfile } from '../utils/dsReinforcementEngine';
import { RichExamContent, RichInline } from './RichExamContent';
import { DiagramRenderer } from './InteractiveDiagrams';
import { AnswerTextbookFolioSection, buildLedgerAnchorMap } from './TextbookFolioCard';
import {
  QuestionScreenshotButton,
  type QuestionScreenshotPayload,
} from './QuestionScreenshotButton';
import {
  EmptyState,
  MobileSheet,
  PaperCombobox,
  ScrollStrip,
  SkeletonCards,
  ToastNotice,
  ToggleSwitch,
  UsageTipPopover,
} from './UiPrimitives';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;
type BankTab = 'paper' | 'teacher' | 'exam100' | 'custom' | 'srs' | 'wrong' | 'bookmark' | 'browse';
type TeacherScope = 'written_hw' | 'all' | 'ppt_end_hw' | 'class_exam';
type QuizRuleMode = 'instant' | 'exam';
type SelfRating = 'mastered' | 'fuzzy' | 'missed';
type TypeFilter = 'all' | MockQuestionType;

interface DisplaySlot {
  uid: string;
  question: MockQuestion;
  isReinforce: boolean;
  reinforceEntry?: ReinforceEntry;
}

const SHUFFLE_STORAGE_KEY = 'ds-exam-studio-shuffle-v1';
const MARKDOWN_IMAGE_RE = /!\[[^\]]*\]\([^)]+\)/;

function hasQuestionVisual(q: MockQuestion): boolean {
  return (
    Boolean(q.diagramType) ||
    MARKDOWN_IMAGE_RE.test(q.stemMarkdown) ||
    MARKDOWN_IMAGE_RE.test(q.answerMarkdown)
  );
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const RATING_LABELS: Record<SelfRating, string> = {
  mastered: '已掌握',
  fuzzy: '有点模糊',
  missed: '不会（加入错题）',
};

function formatTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

function isExactMatch(selected: string[], answerKeys?: string[]): boolean {
  if (!answerKeys || answerKeys.length === 0 || selected.length === 0) return false;
  return [...selected].sort().join('') === [...answerKeys].sort().join('');
}

function getGradeResult(
  q: MockQuestion,
  practiceState: MockPracticeState,
): 'ungraded' | 'correct' | 'wrong' {
  if (!q.answerKeys || q.answerKeys.length === 0) return 'ungraded';
  const sel = practiceState.selectedOptions[q.dedupeKey] ?? [];
  const submitted = Boolean(practiceState.submittedKeys[q.dedupeKey]);
  if (sel.length === 0 || !submitted) return 'ungraded';
  return isExactMatch(sel, q.answerKeys) ? 'correct' : 'wrong';
}

function isCurrentlyWrong(q: MockQuestion, practiceState: MockPracticeState): boolean {
  if (getGradeResult(q, practiceState) === 'wrong') return true;
  if (practiceState.selfRatings[q.dedupeKey] === 'missed') return true;
  const hist = practiceState.attemptHistory[q.dedupeKey];
  if (!hist || hist.length === 0) return false;
  const latest = hist[0];
  return latest.isCorrect === false || latest.selfRating === 'missed';
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function AccuracyTrendChart({
  submissions,
  onStartFirstRound,
}: {
  submissions: MockPaperSubmission[];
  onStartFirstRound: () => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const ordered = [...submissions].reverse().slice(-15);

  if (ordered.length === 0) {
    return (
      <EmptyState
        icon={<TrendingUp size={22} />}
        title="还没有交卷记录"
        description="完成任意一轮刷题并点击「结算并记入历次正确率」，即可在这里追踪每次提升曲线。"
        action={
          <button type="button" className="btn btn--primary btn--sm" onClick={onStartFirstRound}>
            <Play size={14} aria-hidden="true" />
            <span>开始第一轮</span>
          </button>
        }
      />
    );
  }

  const W = 720;
  const H = 204;
  const padL = 44;
  const padR = 24;
  const padT = 26;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xOf = (idx: number) =>
    ordered.length === 1 ? padL + innerW / 2 : padL + (idx / (ordered.length - 1)) * innerW;
  const yOf = (pct: number) => padT + innerH * (1 - Math.max(0, Math.min(100, pct)) / 100);

  const pts = ordered.map((s, i) => ({ x: xOf(i), y: yOf(s.accuracyPct), sub: s, idx: i + 1 }));
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';
  const hovered = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="accuracy-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="accuracy-chart-svg" role="img" aria-label="历次刷题正确率走势图">
        <defs>
          <linearGradient id="accAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 60, 85, 100].map((v) => {
          const y = yOf(v);
          const stroke =
            v === 85
              ? 'var(--color-success)'
              : v === 60
                ? 'var(--color-warning)'
                : 'var(--color-border)';
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke={stroke}
                strokeWidth={v === 60 || v === 85 ? 1.1 : 0.9}
                strokeDasharray={v === 60 || v === 85 ? '4 4' : undefined}
                opacity={v === 60 || v === 85 ? 0.65 : 0.9}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10.5"
                fill="var(--color-text-3)"
                fontFamily="var(--font-mono)"
              >
                {v}%
              </text>
            </g>
          );
        })}

        <text x={W - padR} y={yOf(85) - 5} textAnchor="end" fontSize="10" fill="var(--color-success)">
          优秀线 85%
        </text>
        <text x={W - padR} y={yOf(60) - 5} textAnchor="end" fontSize="10" fill="var(--color-warning)">
          及格线 60%
        </text>

        {areaPath && <path d={areaPath} fill="url(#accAreaGrad)" />}
        {pts.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pts.map((p, i) => {
          const isHover = hoverIdx === i;
          return (
            <g
              key={p.sub.id}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={isHover ? 7 : 5}
                fill="var(--color-accent)"
                stroke="var(--color-surface)"
                strokeWidth="2.2"
              />
              <text
                x={p.x}
                y={Math.max(14, p.y - 11)}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--color-text)"
                fontFamily="var(--font-mono)"
              >
                {p.sub.accuracyPct}%
              </text>
              <text x={p.x} y={H - 12} textAnchor="middle" fontSize="10" fill="var(--color-text-3)">
                第{p.idx}次
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="chart-tooltip num">
          <strong>{hovered.sub.paperTitle ?? `套卷 ${hovered.sub.paperId}`}</strong>
          <span>
            第 {hovered.sub.round} 轮 · {hovered.sub.objectiveCorrect}/{hovered.sub.objectiveTotal} 题正确（
            {hovered.sub.accuracyPct}%） · {formatTime(hovered.sub.ts)}
          </span>
        </div>
      )}
    </div>
  );
}

interface MockExamBankProps {
  dataset: MockExamDataset | null;
  loading: boolean;
  error: string | null;
  onRetryLoad: () => void;
  chapters: Chapter[];
  cards: KnowledgeCard[];
  userState: UserAnnotationState;
  initialChapterFilter?: string;
  initialPaperId?: number;
  initialQuestionIdx?: number;
  initialTab?: BankTab;
  initialJumpNonce?: number;
  externalDrill?: { nonce: number; title: string; questionIds: string[] } | null;
  practiceState: MockPracticeState;
  srsState: SrsStateMap;
  resumeState: ResumeState;
  onTrackQuizProgress: (paperId: number, paperTitle: string, questionIdx: number) => void;
  onQuizFocusChange: (focused: boolean) => void;
  onToggleChecked: (key: string) => void;
  onUpdateCustomNote: (key: string, note: string) => void;
  onToggleDone: (dedupeKey: string) => void;
  onToggleBookmark: (dedupeKey: string) => void;
  onRecordOptionSelect: (
    dedupeKey: string,
    optionKey: string,
    isMulti: boolean,
    instantGrade: boolean,
    answerKeys: string[] | undefined,
    round: number,
    allowOverwrite?: boolean,
  ) => void;
  onSubmitMultiOption: (
    dedupeKey: string,
    answerKeys: string[] | undefined,
    round: number,
    allowOverwrite?: boolean,
  ) => void;
  onRecordSubjective: (
    dedupeKey: string,
    rating: SelfRating,
    mode: 'exam' | 'instant',
    round: number,
  ) => void;
  onMarkSubjectiveDone: (dedupeKey: string) => void;
  onResetQuestionRound: (dedupeKey: string) => void;
  onSubmitExamRound: (
    paperId: number,
    paperTitle: string,
    round: number,
    questions: MockQuestion[],
  ) => MockPaperSubmission;
  onStartNewRound: (paperId: number, dedupeKeys: string[]) => void;
  onUpdateSelfNote: (dedupeKey: string, note: string) => void;
  onExportUnifiedBackup: () => void;
  onImportUnifiedBackup: (rawText: string) => { ok: boolean; message: string };
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
  onJumpToDeepProblem: (problemId: string) => void;
}

export function MockExamBank({
  dataset,
  loading,
  error,
  onRetryLoad,
  chapters,
  cards,
  userState,
  initialChapterFilter,
  initialPaperId,
  initialQuestionIdx,
  initialTab,
  initialJumpNonce,
  externalDrill,
  practiceState,
  srsState,
  resumeState,
  onTrackQuizProgress,
  onQuizFocusChange,
  onToggleChecked,
  onUpdateCustomNote,
  onToggleBookmark,
  onRecordOptionSelect,
  onSubmitMultiOption,
  onRecordSubjective,
  onMarkSubjectiveDone,
  onResetQuestionRound,
  onSubmitExamRound,
  onStartNewRound,
  onUpdateSelfNote,
  onExportUnifiedBackup,
  onImportUnifiedBackup,
  onOpenContext,
  onOpenPptRef,
  onOpenPdf,
  onJumpToDeepProblem,
}: MockExamBankProps) {
  const [bankTab, setBankTab] = useState<BankTab>(initialTab ?? 'paper');
  const [selectedPaperId, setSelectedPaperId] = useState<number>(initialPaperId ?? 1);
  const [quizRuleMode, setQuizRuleMode] = useState<QuizRuleMode>('instant');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [shuffleEnabled, setShuffleEnabled] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(SHUFFLE_STORAGE_KEY);
      return raw === null ? true : raw === '1';
    } catch {
      return true;
    }
  });
  const [curIndex, setCurIndex] = useState<number>(initialQuestionIdx ?? 0);
  const [showAnswerMap, setShowAnswerMap] = useState<Record<string, boolean>>({});
  const [showDashboard, setShowDashboard] = useState<boolean>(
    () => practiceState.paperSubmissions.length > 0,
  );
  const [lastSubmission, setLastSubmission] = useState<MockPaperSubmission | null>(null);
  const [lastSubmissionElapsedSec, setLastSubmissionElapsedSec] = useState<number | null>(null);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sessionSalt] = useState<number>(() => getSessionShuffleSalt());
  const [retryNonceMap, setRetryNonceMap] = useState<Record<string, number>>({});

  // Standard 100-point exam generator state
  const [exam100Preset, setExam100Preset] = useState<Exam100Preset>('tree_graph_65');
  const [exam100Deck, setExam100Deck] = useState<StandardExam100Deck | null>(null);
  const [exam100Seq, setExam100Seq] = useState<number>(3001);

  // Teacher-picked must-know homework & PPT end-of-chapter exercises state
  const [teacherScope, setTeacherScope] = useState<TeacherScope>('written_hw');
  const [teacherChapter, setTeacherChapter] = useState<string>('all');

  // Dynamic wrong-question reinforcement queue (persisted per deck/round; ALL slots isolated)
  const [reinforceQueue, setReinforceQueue] = useState<ReinforceEntry[]>([]);
  const [reinforceRetryMap, setReinforceRetryMap] = useState<Record<string, ReinforceAttemptState>>(
    {},
  );
  const reinforceQueueRef = useRef<ReinforceEntry[]>(reinforceQueue);
  reinforceQueueRef.current = reinforceQueue;
  const reinforceRetryMapRef = useRef<Record<string, ReinforceAttemptState>>(reinforceRetryMap);
  reinforceRetryMapRef.current = reinforceRetryMap;
  const reinfSeqRef = useRef<number>(0);
  const reinfProfileCacheRef = useRef<Map<string, DsClassificationProfile>>(new Map());
  const practiceStateRef = useRef<MockPracticeState>(practiceState);
  practiceStateRef.current = practiceState;
  const hydratedReinfKeyRef = useRef<string | null>(null);

  // Wrong-book / SRS review redo session state (auto-unlocks wrong questions & prevents mid-answer vanishing)
  const [retainedReviewKeys, setRetainedReviewKeys] = useState<string[]>([]);
  const [tabRedoAnswered, setTabRedoAnswered] = useState<Record<string, boolean>>({});
  const [reviewRedoRoundNonce, setReviewRedoRoundNonce] = useState<number>(0);

  // Anti-spoiler attempt history collapse state (auto-resets per question)
  const [historyExpandedKey, setHistoryExpandedKey] = useState<string | null>(null);
  // Single-question drill launched from 全库检索 (shows 「← 返回全库检索」 button)
  const [browseReturnActive, setBrowseReturnActive] = useState<boolean>(false);

  // Exam mode countdown timer (default 120 min)
  const [timerDurationMin, setTimerDurationMin] = useState<number>(120);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(120 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const autoSubmitRef = useRef<() => void>(() => undefined);

  // Custom quiz generator state
  const [customChapters, setCustomChapters] = useState<string[]>([
    'ch1',
    'ch2',
    'ch3',
    'ch4',
    'ch5',
    'ch6',
    'ch7',
    'ch8',
  ]);
  const [customOnlyObj, setCustomOnlyObj] = useState<boolean>(true);
  const [customCount, setCustomCount] = useState<number>(20);
  const [customShuffle, setCustomShuffle] = useState<boolean>(true);
  const [customSessionIds, setCustomSessionIds] = useState<string[]>([]);
  const [customSessionId, setCustomSessionId] = useState<number>(1001);
  const [customSessionTitle, setCustomSessionTitle] = useState<string>('自由组卷冲刺 #1');

  // Browse search state (+ 5-dimension filters)
  const [browseChapter, setBrowseChapter] = useState<string>('all');
  const [browseType, setBrowseType] = useState<'all' | MockQuestionType>('all');
  const [browseQuery, setBrowseQuery] = useState<string>('');
  const [browseExactOnly, setBrowseExactOnly] = useState<boolean>(false);
  const [browseOnlyWrong, setBrowseOnlyWrong] = useState<boolean>(false);
  const [browseOnlyErrata, setBrowseOnlyErrata] = useState<boolean>(false);
  const [browseOnlyDiagram, setBrowseOnlyDiagram] = useState<boolean>(false);
  const [browseOnlyBookmarked, setBrowseOnlyBookmarked] = useState<boolean>(false);
  const [browseOnlyDeep, setBrowseOnlyDeep] = useState<boolean>(false);
  const [browsePage, setBrowsePage] = useState<number>(1);
  const [browseFolioOpen, setBrowseFolioOpen] = useState<Record<string, boolean>>({});
  const ledgerAnchorMap = useMemo(() => buildLedgerAnchorMap(cards), [cards]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const quizAreaRef = useRef<HTMLDivElement | null>(null);
  const lastExternalDrillNonceRef = useRef<number>(0);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2400);
  };

  const handleToggleShuffle = (next: boolean) => {
    setShuffleEnabled(next);
    try {
      window.localStorage.setItem(SHUFFLE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage quota errors
    }
    showToast(next ? '已开启选项自动乱序（每轮重排 A/B/C/D）' : '已关闭乱序，恢复原卷 A/B/C/D 顺序');
  };

  // React to custom sprint drills launched from 「公式与专题」 (65% Tree+Graph / per-topic)
  useEffect(() => {
    if (!externalDrill || !dataset) return;
    if (externalDrill.nonce === lastExternalDrillNonceRef.current) return;
    lastExternalDrillNonceRef.current = externalDrill.nonce;

    const byId = new Map<string, MockQuestion>();
    dataset.questions.forEach((q) => byId.set(q.id, q));
    const picked = externalDrill.questionIds
      .map((id) => byId.get(id))
      .filter((x): x is MockQuestion => Boolean(x));
    if (picked.length === 0) return;

    const nextSid = 2000 + (externalDrill.nonce % 9000);
    onStartNewRound(nextSid, picked.map((q) => q.dedupeKey));
    setCustomSessionId(nextSid);
    setCustomSessionIds(picked.map((q) => q.id));
    setCustomSessionTitle(externalDrill.title);
    setTypeFilter('all');
    setBrowseReturnActive(false);
    setReinforceQueue([]);
    setReinforceRetryMap({});
    setBankTab('custom');
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
    showToast(`已载入：${externalDrill.title}`);
    window.setTimeout(() => {
      quizAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }, [externalDrill, dataset, onStartNewRound]);

  // React to deep jumps from KnowledgeFramework / Topbar SRS badge / Resume
  useEffect(() => {
    if (!initialJumpNonce) return;
    setBrowseReturnActive(false);
    setTypeFilter('all');
    if (initialTab === 'srs') {
      setBankTab('srs');
      setCurIndex(0);
      setLastSubmission(null);
      return;
    }
    if (initialTab === 'teacher') {
      setBankTab('teacher');
      setTeacherScope('written_hw');
      setTeacherChapter('all');
      setCurIndex(0);
      setLastSubmission(null);
      return;
    }
    if (initialPaperId !== undefined) {
      setSelectedPaperId(initialPaperId);
      setBankTab('paper');
      setCurIndex(initialQuestionIdx ?? 0);
      setLastSubmission(null);
    } else if (initialChapterFilter && initialChapterFilter !== 'all') {
      setCustomChapters([initialChapterFilter]);
      setCustomOnlyObj(true);
      setCustomCount(30);
      setBankTab('custom');
      if (dataset) {
        const pool = dataset.questions.filter(
          (q) => q.chapterId === initialChapterFilter && Boolean(q.answerKeys?.length),
        );
        const picked = shuffleArray(pool).slice(0, 30);
        const chObj = chapters.find((c) => c.id === initialChapterFilter);
        setCustomSessionIds(picked.map((q) => q.id));
        setCustomSessionId((n) => n + 1);
        setCustomSessionTitle(`${chObj?.title ?? initialChapterFilter} 客观题冲刺（${picked.length}题）`);
        setCurIndex(0);
        setLastSubmission(null);
      }
    }
  }, [initialJumpNonce, initialTab, initialPaperId, initialQuestionIdx, initialChapterFilter, dataset, chapters]);

  const qById = useMemo(() => {
    const m = new Map<string, MockQuestion>();
    dataset?.questions.forEach((q) => m.set(q.id, q));
    return m;
  }, [dataset]);

  const wrongQuestions = useMemo(() => {
    if (!dataset) return [];
    return dataset.questions.filter((q) => isCurrentlyWrong(q, practiceState));
  }, [dataset, practiceState]);

  const srsDueQuestions = useMemo(() => {
    if (!dataset) return [];
    const now = Date.now();
    return dataset.questions.filter((q) => isSrsDue(srsState[q.dedupeKey], now));
  }, [dataset, srsState]);

  const srsScheduledCount = useMemo(() => {
    if (!dataset) return 0;
    return dataset.questions.filter((q) => {
      const it = srsState[q.dedupeKey];
      return it && it.stage !== 3;
    }).length;
  }, [dataset, srsState]);

  const bookmarkedQuestions = useMemo(() => {
    if (!dataset) return [];
    return dataset.questions.filter((q) => Boolean(practiceState.bookmarkedKeys[q.dedupeKey]));
  }, [dataset, practiceState]);

  const teacherPools = useMemo(() => {
    if (!dataset) {
      return {
        all: [] as MockQuestion[],
        written_hw: [] as MockQuestion[],
        ppt_end_hw: [] as MockQuestion[],
        class_exam: [] as MockQuestion[],
      };
    }
    const written_hw = dataset.questions.filter((q) => q.isTeacherPicked && q.teacherPickGroup === 'written_hw');
    const ppt_end_hw = dataset.questions.filter((q) => q.isTeacherPicked && q.teacherPickGroup === 'ppt_end_hw');
    const class_exam = dataset.questions.filter((q) => q.isTeacherPicked && q.teacherPickGroup === 'class_exam');
    // Put explicit written homework (练习 7/9/10 + P207 3-1..3-8) first in 'all'
    const all = [...written_hw, ...class_exam, ...ppt_end_hw];
    return { all, written_hw, ppt_end_hw, class_exam };
  }, [dataset]);

  const handleGenerateExam100 = (preset: Exam100Preset, notify = true) => {
    if (!dataset) return;
    const nextId = exam100Seq + 1;
    const deck = buildStandardExam100(dataset.questions, practiceState, preset, nextId);
    const pickedQs = deck.questionIds
      .map((id) => qById.get(id))
      .filter((x): x is MockQuestion => Boolean(x));
    onStartNewRound(nextId, pickedQs.map((q) => q.dedupeKey));
    setExam100Seq(nextId);
    setExam100Preset(preset);
    setExam100Deck(deck);
    setReinforceQueue([]);
    setReinforceRetryMap({});
    setBrowseReturnActive(false);
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
    if (notify) {
      showToast(`已生成 100 分标准卷：${deck.presetLabel}（共 ${pickedQs.length} 题）`);
    }
  };

  // Auto-build the first 100-pt exam when entering 「考场100分组卷」
  useEffect(() => {
    if (bankTab === 'exam100' && dataset && !exam100Deck) {
      handleGenerateExam100(exam100Preset, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankTab, dataset, exam100Deck]);

  // Unfiltered deck before typeFilter so live type counts stay accurate
  const rawDeckInfo = useMemo<{
    deckId: number;
    title: string;
    questions: MockQuestion[];
  }>(() => {
    if (!dataset) return { deckId: 1, title: '', questions: [] };
    if (bankTab === 'paper') {
      const paper: MockPaper | undefined =
        dataset.papers.find((p) => p.id === selectedPaperId) ?? dataset.papers[0];
      if (!paper) return { deckId: 1, title: '', questions: [] };
      const qs = paper.questionIds
        .map((id) => qById.get(id))
        .filter((x): x is MockQuestion => Boolean(x));
      return { deckId: paper.id, title: paper.title, questions: qs };
    }
    if (bankTab === 'teacher') {
      const basePool = teacherPools[teacherScope];
      const filtered =
        teacherChapter === 'all'
          ? basePool
          : basePool.filter((q) => q.chapterId === teacherChapter);
      const scopeDeckId =
        teacherScope === 'written_hw'
          ? 4001
          : teacherScope === 'all'
            ? 4002
            : teacherScope === 'ppt_end_hw'
              ? 4003
              : 4004;
      const scopeTitle =
        teacherScope === 'written_hw'
          ? '★ 老师勾画课后书面作业（Ch3 练习7/9/10 · P207 3-1~3-8）'
          : teacherScope === 'all'
            ? '★ 全部老师勾画与各章 PPT 末尾必考题'
            : teacherScope === 'ppt_end_hw'
              ? '★ 各章 PPT 末尾习题与随堂练习'
              : '★ 2026 课堂实拍随堂考题';
      return { deckId: scopeDeckId, title: scopeTitle, questions: filtered };
    }
    if (bankTab === 'exam100') {
      if (!exam100Deck) return { deckId: exam100Seq, title: '考场 100 分全真模拟卷', questions: [] };
      const qs = exam100Deck.questionIds
        .map((id) => qById.get(id))
        .filter((x): x is MockQuestion => Boolean(x));
      return { deckId: exam100Deck.id, title: exam100Deck.title, questions: qs };
    }
    if (bankTab === 'custom') {
      const qs = customSessionIds
        .map((id) => qById.get(id))
        .filter((x): x is MockQuestion => Boolean(x));
      return { deckId: customSessionId, title: customSessionTitle, questions: qs };
    }
    if (bankTab === 'srs') {
      const dueKeys = new Set(srsDueQuestions.map((q) => q.dedupeKey));
      const retainedExtra = retainedReviewKeys
        .filter((dk) => !dueKeys.has(dk))
        .map((dk) => dataset.questions.find((q) => q.dedupeKey === dk))
        .filter((x): x is MockQuestion => Boolean(x));
      const merged = [...srsDueQuestions, ...retainedExtra];
      return {
        deckId: -902,
        title: `今日错题间隔复习（${srsDueQuestions.length} 题到期）`,
        questions: merged,
      };
    }
    if (bankTab === 'wrong') {
      const wrongKeySet = new Set(wrongQuestions.map((q) => q.dedupeKey));
      const retainedExtra = retainedReviewKeys
        .filter((dk) => !wrongKeySet.has(dk))
        .map((dk) => dataset.questions.find((q) => q.dedupeKey === dk))
        .filter((x): x is MockQuestion => Boolean(x));
      const merged = [...wrongQuestions, ...retainedExtra];
      return {
        deckId: -900,
        title: `错题本重做（${wrongQuestions.length} 题待消灭）`,
        questions: merged,
      };
    }
    if (bankTab === 'bookmark') {
      return {
        deckId: -901,
        title: `收藏夹复习（${bookmarkedQuestions.length} 题）`,
        questions: bookmarkedQuestions,
      };
    }
    return { deckId: 0, title: '', questions: [] };
  }, [
    dataset,
    bankTab,
    selectedPaperId,
    teacherPools,
    teacherScope,
    teacherChapter,
    exam100Deck,
    exam100Seq,
    qById,
    customSessionIds,
    customSessionId,
    customSessionTitle,
    srsDueQuestions,
    wrongQuestions,
    bookmarkedQuestions,
    retainedReviewKeys,
  ]);

  const typeFilterCounts = useMemo(() => {
    const qs = rawDeckInfo.questions;
    const map: Record<TypeFilter, number> = {
      all: qs.length,
      选择题: 0,
      解答题: 0,
    };
    for (const q of qs) {
      map[q.type] = (map[q.type] ?? 0) + 1;
    }
    return map;
  }, [rawDeckInfo.questions]);

  const activeDeckInfo = useMemo(() => {
    if (bankTab === 'exam100' || typeFilter === 'all') {
      return rawDeckInfo;
    }
    const filtered = rawDeckInfo.questions.filter((q) => q.type === typeFilter);
    return { ...rawDeckInfo, questions: filtered };
  }, [rawDeckInfo, bankTab, typeFilter]);

  const activeQuestions = activeDeckInfo.questions;
  const currentRound = practiceState.paperRounds[activeDeckInfo.deckId] ?? 1;
  const isReviewRedoTab = bankTab === 'wrong' || bankTab === 'srs';
  const deckReinfKey = `${bankTab}:${activeDeckInfo.deckId}:r${currentRound}:${typeFilter}`;

  // Clear review-redo retention only when switching main sub-tabs
  useEffect(() => {
    setRetainedReviewKeys([]);
    setTabRedoAnswered({});
  }, [bankTab]);

  const persistReinforceState = (
    deckKey: string,
    entries: ReinforceEntry[],
    attempts: Record<string, ReinforceAttemptState>,
    cleared = false,
  ) => {
    const map = loadStoredReinforcementMap();
    map[deckKey] = {
      cleared,
      seq: reinfSeqRef.current,
      entries: serializeReinforceEntries(entries),
      attempts,
    };
    saveStoredReinforcementMap(map);
  };

  const clearStoredReinforceForDeck = (tab: BankTab, deckId: number) => {
    const map = loadStoredReinforcementMap();
    const prefix = `${tab}:${deckId}:`;
    let changed = false;
    for (const k of Object.keys(map)) {
      if (k.startsWith(prefix)) {
        delete map[k];
        changed = true;
      }
    }
    if (changed) saveStoredReinforcementMap(map);
    hydratedReinfKeyRef.current = null;
  };

  const updateReinforceAttempts = (
    updater: (
      prev: Record<string, ReinforceAttemptState>,
    ) => Record<string, ReinforceAttemptState>,
  ) => {
    const next = updater(reinforceRetryMapRef.current);
    reinforceRetryMapRef.current = next;
    setReinforceRetryMap(next);
    persistReinforceState(deckReinfKey, reinforceQueueRef.current, next, false);
  };

  const deckWrongQuestions = useMemo(() => {
    return activeQuestions.filter((q) => {
      if (getGradeResult(q, practiceState) === 'wrong') return true;
      if (practiceState.selfRatings[q.dedupeKey] === 'missed') return true;
      return false;
    });
  }, [activeQuestions, practiceState]);

  // Hydrate persisted reinforcement tail OR auto-backfill from already-wrong questions in the active round
  useEffect(() => {
    if (!dataset || bankTab === 'browse' || activeQuestions.length === 0) {
      reinforceQueueRef.current = [];
      reinforceRetryMapRef.current = {};
      setReinforceQueue([]);
      setReinforceRetryMap({});
      hydratedReinfKeyRef.current = null;
      return;
    }

    const allowAutoBackfill =
      !isReviewRedoTab &&
      (quizRuleMode === 'instant' ||
        Boolean(lastSubmission && lastSubmission.paperId === activeDeckInfo.deckId));
    const hydrationToken = `${deckReinfKey}|${allowAutoBackfill ? '1' : '0'}`;
    if (hydratedReinfKeyRef.current === hydrationToken) return;
    hydratedReinfKeyRef.current = hydrationToken;

    const storedMap = loadStoredReinforcementMap();
    const stored = storedMap[deckReinfKey];

    if (stored?.cleared) {
      reinforceQueueRef.current = [];
      reinforceRetryMapRef.current = {};
      setReinforceQueue([]);
      setReinforceRetryMap({});
      return;
    }

    let curQueue = stored?.entries ? hydrateReinforceEntries(stored.entries, qById) : [];
    const curAttempts: Record<string, ReinforceAttemptState> = stored?.attempts
      ? { ...stored.attempts }
      : {};
    reinfSeqRef.current = Math.max(reinfSeqRef.current, stored?.seq ?? 0);

    if (allowAutoBackfill) {
      const curState = practiceStateRef.current;
      const missingWrong = activeQuestions.filter((q) => {
        const isWrongNow =
          getGradeResult(q, curState) === 'wrong' || curState.selfRatings[q.dedupeKey] === 'missed';
        if (!isWrongNow) return false;
        return !curQueue.some((e) => e.originDedupeKey === q.dedupeKey && e.role === 'retry');
      });

      if (missingWrong.length > 0) {
        const res = appendReinforcementForMisses({
          missedList: missingWrong,
          allQuestions: dataset.questions,
          baseDeckDedupeKeys: new Set(activeQuestions.map((q) => q.dedupeKey)),
          existingQueue: curQueue,
          attemptMap: curAttempts,
          seqStart: reinfSeqRef.current,
          allowRetrigger: false,
          profileCache: reinfProfileCacheRef.current,
        });
        curQueue = res.nextQueue;
        reinfSeqRef.current = res.nextSeq;
        if (res.addedRepeats + res.addedRelated > 0) {
          persistReinforceState(deckReinfKey, curQueue, curAttempts, false);
        }
      }
    }

    reinforceQueueRef.current = curQueue;
    reinforceRetryMapRef.current = curAttempts;
    setReinforceQueue(curQueue);
    setReinforceRetryMap(curAttempts);
  }, [
    dataset,
    bankTab,
    isReviewRedoTab,
    deckReinfKey,
    activeDeckInfo.deckId,
    activeQuestions,
    quizRuleMode,
    lastSubmission,
    qById,
  ]);

  // Unified queue: main deck questions + dynamically appended reinforcement slots
  const displaySlots = useMemo<DisplaySlot[]>(() => {
    const base: DisplaySlot[] = activeQuestions.map((q, idx) => ({
      uid: `base-${idx}-${q.id}`,
      question: q,
      isReinforce: false,
    }));
    const extra: DisplaySlot[] = reinforceQueue.map((entry) => ({
      uid: entry.uid,
      question: entry.question,
      isReinforce: true,
      reinforceEntry: entry,
    }));
    return [...base, ...extra];
  }, [activeQuestions, reinforceQueue]);

  const safeIndex = Math.max(0, Math.min(displaySlots.length - 1, curIndex));
  const currentSlot = displaySlots[safeIndex] ?? null;
  const currentQ = currentSlot?.question ?? null;
  // Isolate ALL reinforcement slots (both retry AND related) so none are ever pre-locked by prior papers
  const isReinforceSlot = Boolean(currentSlot?.isReinforce);
  const retryLocal: ReinforceAttemptState | null =
    isReinforceSlot && currentSlot
      ? reinforceRetryMap[currentSlot.uid] ?? { selected: [], submitted: false }
      : null;
  const isFreshRedoSlot = Boolean(
    isReviewRedoTab && !isReinforceSlot && currentQ && !tabRedoAnswered[currentQ.dedupeKey],
  );

  // Auto-collapse attempt history whenever moving to another slot (anti-spoiler)
  useEffect(() => {
    setHistoryExpandedKey(null);
  }, [currentSlot?.uid]);

  // Paper prev / next navigation + source PDF target for 「按套卷刷题」
  const paperNavInfo = useMemo(() => {
    if (!dataset || bankTab !== 'paper') {
      return { prevPaper: null as MockPaper | null, nextPaper: null as MockPaper | null, pdfTarget: null as PdfOpenTarget | null };
    }
    const idx = dataset.papers.findIndex((p) => p.id === selectedPaperId);
    const safePaperIdx = idx >= 0 ? idx : 0;
    const curPaper = dataset.papers[safePaperIdx];
    return {
      prevPaper: safePaperIdx > 0 ? dataset.papers[safePaperIdx - 1] : null,
      nextPaper: safePaperIdx < dataset.papers.length - 1 ? dataset.papers[safePaperIdx + 1] : null,
      pdfTarget: getPaperPdfTarget(curPaper, rawDeckInfo.questions),
    };
  }, [dataset, bankTab, selectedPaperId, rawDeckInfo.questions]);

  // Deterministic per-round + per-retry option shuffle (respects visible 「选项自动乱序」 switch)
  const currentShuffled = useMemo(() => {
    if (!currentQ || currentQ.options.length === 0) return null;
    const baseNonce = retryNonceMap[currentQ.dedupeKey] ?? 0;
    const retryNonce = isReinforceSlot
      ? baseNonce + 101 + safeIndex * 7
      : isReviewRedoTab
        ? baseNonce + 53 + reviewRedoRoundNonce * 11
        : baseNonce;
    return buildShuffledOptions(
      currentQ.options,
      (o) => o.key,
      (o) => o.text,
      `${activeDeckInfo.deckId}:${currentQ.dedupeKey}`,
      currentRound,
      retryNonce,
      sessionSalt,
      currentQ.type,
      shuffleEnabled,
    );
  }, [
    currentQ,
    activeDeckInfo.deckId,
    currentRound,
    retryNonceMap,
    sessionSalt,
    shuffleEnabled,
    isReinforceSlot,
    isReviewRedoTab,
    reviewRedoRoundNonce,
    safeIndex,
  ]);

  // Trigger persistent interleaved reinforcement queue on misses (3 repeats + ALL matching same-knowledge-point questions)
  const triggerReinforcementForMisses = (
    missedList: MockQuestion[],
    allowRetrigger = false,
    silent = false,
  ) => {
    if (!dataset || missedList.length === 0) return;
    const pinnedQueueIndex = safeIndex >= activeQuestions.length ? safeIndex - activeQuestions.length : undefined;
    const res = appendReinforcementForMisses({
      missedList,
      allQuestions: dataset.questions,
      baseDeckDedupeKeys: new Set(activeQuestions.map((q) => q.dedupeKey)),
      existingQueue: reinforceQueueRef.current,
      attemptMap: reinforceRetryMapRef.current,
      seqStart: reinfSeqRef.current,
      pinnedQueueIndex,
      allowRetrigger,
      profileCache: reinfProfileCacheRef.current,
    });
    if (res.addedRepeats + res.addedRelated === 0) return;

    reinfSeqRef.current = res.nextSeq;
    reinforceQueueRef.current = res.nextQueue;
    setReinforceQueue(res.nextQueue);
    persistReinforceState(deckReinfKey, res.nextQueue, reinforceRetryMapRef.current, false);

    if (!silent) {
      const catHint =
        res.triggerCategories.length > 0 ? `【${res.triggerCategories.slice(0, 2).join(' / ')}】` : '';
      showToast(
        `全量强化已追加${catHint}：+${res.addedRepeats} 遍原题重刷${res.addedRelated > 0 ? ` + 全库 ${res.addedRelated} 道同知识点题` : ''}（已防连续交错排布）`,
      );
    }
  };

  const retainCurrentInReviewTab = (dedupeKey: string) => {
    if (!isReviewRedoTab) return;
    setRetainedReviewKeys((prev) => (prev.includes(dedupeKey) ? prev : [...prev, dedupeKey]));
  };

  const handlePickOption = (originalKey: string) => {
    if (!currentQ || !currentSlot) return;
    const isMulti = (currentQ.answerKeys?.length ?? 0) > 1;
    if (isReinforceSlot) {
      const cur = reinforceRetryMapRef.current[currentSlot.uid] ?? {
        selected: [],
        submitted: false,
      };
      if (cur.submitted) return;
      if (isMulti) {
        const exists = cur.selected.includes(originalKey);
        const nextSel = exists
          ? cur.selected.filter((k) => k !== originalKey)
          : [...cur.selected, originalKey];
        updateReinforceAttempts((prev) => ({
          ...prev,
          [currentSlot.uid]: { ...cur, selected: nextSel },
        }));
        return;
      }
      const nextState: ReinforceAttemptState = {
        ...cur,
        selected: [originalKey],
        submitted: true,
      };
      updateReinforceAttempts((prev) => ({
        ...prev,
        [currentSlot.uid]: nextState,
      }));
      if (
        currentQ.answerKeys?.length &&
        !isExactMatch([originalKey], currentQ.answerKeys)
      ) {
        triggerReinforcementForMisses([currentQ], true);
      }
      return;
    }

    const alreadySubmitted = isFreshRedoSlot
      ? false
      : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
    if (alreadySubmitted) return;

    const isInstantNow = quizRuleMode === 'instant' || isReviewRedoTab;
    const willBeWrong =
      !isMulti &&
      isInstantNow &&
      Boolean(currentQ.answerKeys?.length) &&
      !isExactMatch([originalKey], currentQ.answerKeys);

    if (isReviewRedoTab) {
      retainCurrentInReviewTab(currentQ.dedupeKey);
      if (!isMulti) {
        setTabRedoAnswered((prev) => ({ ...prev, [currentQ.dedupeKey]: true }));
      }
    }

    onRecordOptionSelect(
      currentQ.dedupeKey,
      originalKey,
      isMulti,
      isInstantNow,
      currentQ.answerKeys,
      currentRound,
      isFreshRedoSlot,
    );

    if (willBeWrong) {
      triggerReinforcementForMisses([currentQ], isReviewRedoTab);
    } else if (isReviewRedoTab && !isMulti && currentQ.answerKeys?.length) {
      showToast('错题重做答对！本题已标记消灭（离开本页后移出待消灭列表）');
    }
  };

  const handleSubmitMulti = () => {
    if (!currentQ || !currentSlot) return;
    if (isReinforceSlot) {
      const cur = reinforceRetryMapRef.current[currentSlot.uid] ?? {
        selected: [],
        submitted: false,
      };
      if (cur.selected.length === 0 || cur.submitted) return;
      updateReinforceAttempts((prev) => ({
        ...prev,
        [currentSlot.uid]: { ...cur, submitted: true },
      }));
      if (currentQ.answerKeys?.length && !isExactMatch(cur.selected, currentQ.answerKeys)) {
        triggerReinforcementForMisses([currentQ], true);
      }
      return;
    }
    const sel = practiceState.selectedOptions[currentQ.dedupeKey] ?? [];
    const alreadySubmitted = isFreshRedoSlot
      ? false
      : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
    if (alreadySubmitted || sel.length === 0) return;

    const willBeWrong =
      Boolean(currentQ.answerKeys?.length) && !isExactMatch(sel, currentQ.answerKeys);

    if (isReviewRedoTab) {
      retainCurrentInReviewTab(currentQ.dedupeKey);
      setTabRedoAnswered((prev) => ({ ...prev, [currentQ.dedupeKey]: true }));
    }

    onSubmitMultiOption(currentQ.dedupeKey, currentQ.answerKeys, currentRound, isFreshRedoSlot);
    if (willBeWrong) {
      triggerReinforcementForMisses([currentQ], isReviewRedoTab);
    } else if (isReviewRedoTab && currentQ.answerKeys?.length) {
      showToast('错题重做答对！本题已标记消灭');
    }
  };

  const handleRateSubjective = (rating: SelfRating) => {
    if (!currentQ || !currentSlot) return;
    if (isReinforceSlot) {
      const cur = reinforceRetryMapRef.current[currentSlot.uid] ?? {
        selected: [],
        submitted: false,
      };
      updateReinforceAttempts((prev) => ({
        ...prev,
        [currentSlot.uid]: { ...cur, rating, submitted: true },
      }));
      if (rating === 'missed') {
        triggerReinforcementForMisses([currentQ], true);
      }
      return;
    }
    if (isReviewRedoTab) {
      retainCurrentInReviewTab(currentQ.dedupeKey);
      setTabRedoAnswered((prev) => ({ ...prev, [currentQ.dedupeKey]: true }));
    }
    onRecordSubjective(currentQ.dedupeKey, rating, quizRuleMode, currentRound);
    if (rating === 'missed') {
      triggerReinforcementForMisses([currentQ], isReviewRedoTab);
    } else if (isReviewRedoTab && rating === 'mastered') {
      showToast('主观错题已标记掌握！');
    }
  };

  const handleResetCurrentQuestion = () => {
    if (!currentQ || !currentSlot) return;
    if (isReinforceSlot) {
      updateReinforceAttempts((prev) => {
        const next = { ...prev };
        delete next[currentSlot.uid];
        return next;
      });
      setRetryNonceMap((prev) => ({
        ...prev,
        [currentQ.dedupeKey]: (prev[currentQ.dedupeKey] ?? 0) + 1,
      }));
      showToast('已重置本道强化题并重新乱序选项，请重新作答');
      return;
    }
    onResetQuestionRound(currentQ.dedupeKey);
    if (isReviewRedoTab) {
      setTabRedoAnswered((prev) => {
        const next = { ...prev };
        delete next[currentQ.dedupeKey];
        return next;
      });
    }
    setRetryNonceMap((prev) => ({
      ...prev,
      [currentQ.dedupeKey]: (prev[currentQ.dedupeKey] ?? 0) + 1,
    }));
    setShowAnswerMap((m) => ({ ...m, [currentQ.dedupeKey]: false }));
    showToast('已重置本题并重新乱序选项，请重新作答');
  };

  const handleCopyTutorPrompt = async () => {
    if (!currentQ) return;
    const shuffledNote = currentShuffled?.isShuffled ? '当前页已开启选项乱序' : undefined;
    const text = buildAiTutorPrompt(currentQ, practiceState, shuffledNote);
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制精讲提问词，可直接粘贴给 AI 助教深挖本题');
    } catch {
      showToast('复制失败，请检查浏览器剪贴板权限');
    }
  };

  const handleExportWrongBook = () => {
    if (wrongQuestions.length === 0) {
      showToast('错题本目前为空，暂无可导出的错题');
      return;
    }
    const md = buildWrongBookMarkdown(wrongQuestions, practiceState, chapters);
    const today = new Date().toISOString().slice(0, 10);
    downloadTextFile(`gdut-ds-wrong-book-${today}.md`, md);
    showToast(`已导出错题本 Markdown（共 ${wrongQuestions.length} 题）`);
  };

  const handleExportExam100 = () => {
    if (!exam100Deck || activeQuestions.length === 0) {
      showToast('请先生成一套 100 分试卷');
      return;
    }
    const md = buildStandardExam100Markdown(exam100Deck, activeQuestions);
    const today = new Date().toISOString().slice(0, 10);
    downloadTextFile(`gdut-ds-100pt-exam-${exam100Deck.preset}-${today}.md`, md);
    showToast(`已导出 100 分标准试卷与答案（${activeQuestions.length} 题 / ${exam100Deck.totalScore} 分）`);
  };

  const handleDrillSingleFromBrowse = (q: MockQuestion) => {
    const nextSid = customSessionId + 1;
    setCustomSessionId(nextSid);
    setCustomSessionIds([q.id]);
    setCustomSessionTitle(`单题精练 · ${q.id}`);
    setTypeFilter('all');
    setReinforceQueue([]);
    setReinforceRetryMap({});
    setBrowseReturnActive(true);
    setBankTab('custom');
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
    window.setTimeout(() => {
      quizAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Report phone quiz focus mode so bottom tab bar hides while actively answering
  useEffect(() => {
    onQuizFocusChange(bankTab !== 'browse' && displaySlots.length > 0);
  }, [bankTab, displaySlots.length, onQuizFocusChange]);

  // Track resume progress on paper mode
  useEffect(() => {
    if (bankTab === 'paper' && activeDeckInfo.deckId > 0 && activeDeckInfo.title) {
      onTrackQuizProgress(activeDeckInfo.deckId, activeDeckInfo.title, Math.min(safeIndex, Math.max(0, activeQuestions.length - 1)));
    }
  }, [bankTab, activeDeckInfo.deckId, activeDeckInfo.title, safeIndex, activeQuestions.length, onTrackQuizProgress]);

  // Countdown tick for 整卷模考 mode
  useEffect(() => {
    if (quizRuleMode !== 'exam' || !timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimerRunning(false);
          autoSubmitRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [quizRuleMode, timerRunning]);

  // Keyboard shortcuts: A-D / 1-4 to pick option, Left/Right to navigate questions
  useEffect(() => {
    if (bankTab === 'browse' || !currentQ || !currentSlot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1));
        return;
      }

      if (currentQ.options.length > 0 && currentShuffled) {
        const lockedNow = isReinforceSlot
          ? Boolean(retryLocal?.submitted)
          : isFreshRedoSlot
            ? false
            : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
        if (lockedNow) return;
        const upper = e.key.toUpperCase();
        const numMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
        let origKey: string | null = null;
        if (upper in { A: 1, B: 1, C: 1, D: 1 }) {
          if (currentShuffled.displayToOrig[upper]) {
            origKey = currentShuffled.displayToOrig[upper];
          }
        } else if (e.key in numMap) {
          const entry = currentShuffled.entries[numMap[e.key]];
          if (entry) origKey = entry.originalKey;
        }
        if (origKey) {
          e.preventDefault();
          handlePickOption(origKey);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bankTab,
    currentQ,
    currentSlot,
    currentShuffled,
    isReinforceSlot,
    isFreshRedoSlot,
    retryLocal,
    practiceState.submittedKeys,
    displaySlots.length,
    quizRuleMode,
    currentRound,
  ]);

  const dashboardStats = useMemo(() => {
    const subs = practiceState.paperSubmissions;
    const totalRounds = subs.length;
    const avgAcc =
      totalRounds > 0
        ? Math.round(subs.reduce((sum, s) => sum + s.accuracyPct, 0) / totalRounds)
        : null;
    const bestAcc = totalRounds > 0 ? Math.max(...subs.map((s) => s.accuracyPct)) : null;
    const latestAcc = totalRounds > 0 ? subs[0].accuracyPct : null;

    let totalAttemptedUnique = 0;
    if (dataset) {
      for (const q of dataset.questions) {
        const touched =
          Boolean(practiceState.doneKeys[q.dedupeKey]) ||
          Boolean(practiceState.submittedKeys[q.dedupeKey]) ||
          Boolean(practiceState.selfRatings[q.dedupeKey]) ||
          (practiceState.attemptHistory[q.dedupeKey]?.length ?? 0) > 0;
        if (touched) totalAttemptedUnique += 1;
      }
    }

    let deckObjTotal = 0;
    let deckObjDone = 0;
    let deckObjCorrect = 0;
    let deckObjWrong = 0;
    let deckObjPending = 0;
    let deckSubjTotal = 0;
    let deckSubjDone = 0;
    let deckSubjMastered = 0;
    let deckSubjFuzzy = 0;
    let deckSubjMissed = 0;
    let deckSubjUnrated = 0;
    for (const q of activeQuestions) {
      const isFreshRedo = isReviewRedoTab && !tabRedoAnswered[q.dedupeKey];
      if (q.answerKeys && q.answerKeys.length > 0) {
        deckObjTotal += 1;
        if (!isFreshRedo) {
          const g = getGradeResult(q, practiceState);
          const picked = (practiceState.selectedOptions[q.dedupeKey]?.length ?? 0) > 0;
          if (g === 'correct') {
            deckObjDone += 1;
            deckObjCorrect += 1;
          } else if (g === 'wrong') {
            deckObjDone += 1;
            deckObjWrong += 1;
          } else if (picked) {
            deckObjPending += 1;
          }
        }
      } else {
        deckSubjTotal += 1;
        if (!isFreshRedo) {
          const r = practiceState.selfRatings[q.dedupeKey];
          const hasNote = (practiceState.selfNotes[q.dedupeKey]?.trim().length ?? 0) > 0;
          const markedDone =
            Boolean(r) ||
            Boolean(practiceState.doneKeys[q.dedupeKey]) ||
            Boolean(practiceState.submittedKeys[q.dedupeKey]) ||
            hasNote ||
            Boolean(showAnswerMap[q.dedupeKey]);
          if (markedDone) deckSubjDone += 1;
          if (r === 'mastered') deckSubjMastered += 1;
          else if (r === 'fuzzy') deckSubjFuzzy += 1;
          else if (r === 'missed') deckSubjMissed += 1;
          else if (markedDone) deckSubjUnrated += 1;
        }
      }
    }
    const deckGradedCorrect = deckObjCorrect + deckSubjMastered;
    const deckGradedWrong = deckObjWrong + deckSubjMissed;
    const deckGradedFuzzy = deckSubjFuzzy;
    const deckGradedTotal = deckGradedCorrect + deckGradedWrong + deckGradedFuzzy;
    const deckLiveAccPct =
      deckGradedTotal > 0 ? Math.round((deckGradedCorrect / deckGradedTotal) * 100) : null;
    const deckTotalDone = deckObjDone + deckObjPending + deckSubjDone;
    return {
      totalRounds,
      avgAcc,
      bestAcc,
      latestAcc,
      totalAttemptedUnique,
      deckObjTotal,
      deckObjDone,
      deckObjCorrect,
      deckObjWrong,
      deckObjPending,
      deckGradedCorrect,
      deckGradedWrong,
      deckGradedFuzzy,
      deckGradedTotal,
      deckLiveAccPct,
      deckSubjTotal,
      deckSubjDone,
      deckSubjMastered,
      deckSubjFuzzy,
      deckSubjMissed,
      deckSubjUnrated,
      deckTotalDone,
    };
  }, [dataset, practiceState, activeQuestions, showAnswerMap, isReviewRedoTab, tabRedoAnswered]);

  // Weak-spot analysis by question type & chapter (with 「专练这一类」)
  const weakSpotStats = useMemo(() => {
    if (!dataset) return { byType: [], byChapter: [] };
    type Bucket = {
      key: string;
      label: string;
      total: number;
      attempted: number;
      correct: number;
      wrong: number;
      accPct: number | null;
      questionIds: string[];
      wrongIds: string[];
    };

    const typeMap = new Map<string, Bucket>();
    const chMap = new Map<string, Bucket>();

    const getBucket = (map: Map<string, Bucket>, key: string, label: string): Bucket => {
      let b = map.get(key);
      if (!b) {
        b = { key, label, total: 0, attempted: 0, correct: 0, wrong: 0, accPct: null, questionIds: [], wrongIds: [] };
        map.set(key, b);
      }
      return b;
    };

    for (const q of dataset.questions) {
      const chObj = chapters.find((c) => c.id === q.chapterId);
      const chLabel = chObj
        ? chObj.num === 8
          ? `第8–9章 ${chObj.title}`
          : `第${chObj.num}章 ${chObj.title}`
        : q.chapterId;

      const tb = getBucket(typeMap, q.type, q.type);
      const cb = getBucket(chMap, q.chapterId, chLabel);

      const grade = getGradeResult(q, practiceState);
      const rating = practiceState.selfRatings[q.dedupeKey];
      const isOk = grade === 'correct' || rating === 'mastered';
      const isErr = grade === 'wrong' || rating === 'missed' || rating === 'fuzzy';

      for (const b of [tb, cb]) {
        b.total += 1;
        b.questionIds.push(q.id);
        if (isOk) {
          b.attempted += 1;
          b.correct += 1;
        } else if (isErr) {
          b.attempted += 1;
          b.wrong += 1;
          b.wrongIds.push(q.id);
        }
      }
    }

    const finalize = (map: Map<string, Bucket>) =>
      Array.from(map.values())
        .map((b) => ({
          ...b,
          accPct: b.attempted > 0 ? Math.round((b.correct / b.attempted) * 100) : null,
        }))
        .sort((a, b) => {
          if (a.accPct !== null && b.accPct !== null) return a.accPct - b.accPct;
          if (a.accPct !== null) return -1;
          if (b.accPct !== null) return 1;
          return b.total - a.total;
        });

    return {
      byType: finalize(typeMap),
      byChapter: finalize(chMap),
    };
  }, [dataset, chapters, practiceState]);

  const handleDrillCategory = (label: string, wrongIds: string[], allIds: string[]) => {
    const rest = shuffleArray(allIds.filter((id) => !wrongIds.includes(id)));
    const pickedIds = [...wrongIds, ...rest].slice(0, 20);
    handleDrillWrongIds(pickedIds, `专练 · ${label}（${pickedIds.length}题）`);
  };

  const browseExpanded = useMemo(
    () => expandSearchQuery(browseQuery, { exactOnly: browseExactOnly }),
    [browseQuery, browseExactOnly],
  );

  const browseFilterCounts = useMemo(() => {
    if (!dataset) {
      return { wrong: 0, errata: 0, diagram: 0, bookmarked: 0, deep: 0 };
    }
    let wrong = 0;
    let errata = 0;
    let diagram = 0;
    let bookmarked = 0;
    let deep = 0;
    for (const q of dataset.questions) {
      if (isCurrentlyWrong(q, practiceState)) wrong += 1;
      if (q.errata) errata += 1;
      if (hasQuestionVisual(q)) diagram += 1;
      if (practiceState.bookmarkedKeys[q.dedupeKey]) bookmarked += 1;
      if (q.relatedProblemId) deep += 1;
    }
    return { wrong, errata, diagram, bookmarked, deep };
  }, [dataset, practiceState]);

  const browseList = useMemo(() => {
    if (!dataset) return [];
    const t3: MockQuestion[] = [];
    const t2: MockQuestion[] = [];
    const t1: MockQuestion[] = [];
    for (const item of dataset.questions) {
      if (browseChapter !== 'all' && item.chapterId !== browseChapter) continue;
      if (browseType !== 'all' && item.type !== browseType) continue;
      if (browseOnlyWrong && !isCurrentlyWrong(item, practiceState)) continue;
      if (browseOnlyErrata && !item.errata) continue;
      if (browseOnlyDiagram && !hasQuestionVisual(item)) continue;
      if (browseOnlyBookmarked && !practiceState.bookmarkedKeys[item.dedupeKey]) continue;
      if (browseOnlyDeep && !item.relatedProblemId) continue;
      const sc = scoreSmartText(
        `${item.stemMarkdown} ${item.answerMarkdown} ${item.options.map((o) => o.text).join(' ')}`,
        browseExpanded,
      );
      if (sc === 3) t3.push(item);
      else if (sc === 2) t2.push(item);
      else if (sc === 1) t1.push(item);
    }
    return [...t3, ...t2, ...t1];
  }, [
    dataset,
    browseChapter,
    browseType,
    browseOnlyWrong,
    browseOnlyErrata,
    browseOnlyDiagram,
    browseOnlyBookmarked,
    browseOnlyDeep,
    practiceState,
    browseExpanded,
  ]);

  const handleGenerateCustomQuiz = () => {
    if (!dataset) return;
    const chSet = new Set(customChapters);
    let pool = dataset.questions.filter((q) => chSet.has(q.chapterId));
    if (customOnlyObj) {
      pool = pool.filter((q) => Boolean(q.answerKeys && q.answerKeys.length > 0));
    }
    if (customShuffle) {
      pool = shuffleArray(pool);
    }
    const picked = customCount > 0 ? pool.slice(0, customCount) : pool;
    const nextSid = customSessionId + 1;
    const chTag =
      customChapters.length === chapters.length
        ? '全书随机'
        : customChapters.map((c) => (c === 'ch8' ? 'Ch8-9' : c.toUpperCase())).join('+');
    const title = `自由组卷（${chTag} · ${picked.length}题）`;

    onStartNewRound(nextSid, picked.map((q) => q.dedupeKey));
    setCustomSessionId(nextSid);
    setCustomSessionIds(picked.map((q) => q.id));
    setCustomSessionTitle(title);
    setTypeFilter('all');
    setBrowseReturnActive(false);
    setReinforceQueue([]);
    setReinforceRetryMap({});
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
  };

  const handleDrillWrongIds = (ids: string[], label: string) => {
    const picked = ids.map((id) => qById.get(id)).filter((x): x is MockQuestion => Boolean(x));
    if (picked.length === 0) return;
    const nextSid = customSessionId + 1;
    onStartNewRound(nextSid, picked.map((q) => q.dedupeKey));
    setCustomSessionId(nextSid);
    setCustomSessionIds(picked.map((q) => q.id));
    setCustomSessionTitle(label);
    setTypeFilter('all');
    setBrowseReturnActive(false);
    setReinforceQueue([]);
    setReinforceRetryMap({});
    setBankTab('custom');
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
  };

  const handleSubmitRoundNow = () => {
    if (activeQuestions.length === 0) return;
    const elapsed =
      quizRuleMode === 'exam' ? Math.max(1, timerDurationMin * 60 - timerRemainingSec) : null;
    setTimerRunning(false);
    const sub = onSubmitExamRound(
      activeDeckInfo.deckId,
      activeDeckInfo.title,
      currentRound,
      activeQuestions,
    );
    setLastSubmission(sub);
    setLastSubmissionElapsedSec(elapsed);
    setShowDashboard(true);
    const rev: Record<string, boolean> = {};
    const missedInRound: MockQuestion[] = [];
    activeQuestions.forEach((q) => {
      rev[q.dedupeKey] = true;
      const sel = practiceState.selectedOptions[q.dedupeKey] ?? [];
      if (q.answerKeys?.length) {
        if (sel.length > 0 && !isExactMatch(sel, q.answerKeys)) {
          missedInRound.push(q);
        }
      } else if (practiceState.selfRatings[q.dedupeKey] === 'missed') {
        missedInRound.push(q);
      }
    });
    setShowAnswerMap((prev) => ({ ...prev, ...rev }));
    if (missedInRound.length > 0 && !isReviewRedoTab) {
      triggerReinforcementForMisses(missedInRound, false, true);
      showToast(
        `已结算第 ${sub.round} 轮（正确率 ${sub.accuracyPct}%），已为 ${missedInRound.length} 道错题追加强化巩固队列`,
      );
    } else {
      showToast(`已结算第 ${sub.round} 轮 · 正确率 ${sub.accuracyPct}%`);
    }
  };
  autoSubmitRef.current = handleSubmitRoundNow;

  const handleExportBackup = () => {
    onExportUnifiedBackup();
    showToast('已导出全站学习进度与笔记备份（JSON v2）');
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportUnifiedBackup(String(reader.result ?? ''));
      showToast(res.message);
    };
    reader.onerror = () => {
      showToast('读取备份文件失败，请重试');
    };
    reader.readAsText(file);
  };

  const renderAnswerSheet = (onSelectCell?: () => void) => {
    const totalPct =
      activeQuestions.length > 0
        ? Math.round((dashboardStats.deckTotalDone / activeQuestions.length) * 100)
        : 0;

    const renderBaseCell = (q: MockQuestion, idx: number) => {
      const isObj = q.options.length > 0;
      const isFreshRedoCell = isReviewRedoTab && !tabRedoAnswered[q.dedupeKey];
      const grade = isFreshRedoCell ? 'ungraded' : getGradeResult(q, practiceState);
      const picked = isFreshRedoCell
        ? false
        : (practiceState.selectedOptions[q.dedupeKey]?.length ?? 0) > 0;
      const rating = isFreshRedoCell ? undefined : practiceState.selfRatings[q.dedupeKey];
      const hasNote = (practiceState.selfNotes[q.dedupeKey]?.trim().length ?? 0) > 0;
      const isViewed = Boolean(showAnswerMap[q.dedupeKey]);
      const isSubjDoneRaw =
        !isObj &&
        !isFreshRedoCell &&
        (Boolean(practiceState.doneKeys[q.dedupeKey]) ||
          Boolean(practiceState.submittedKeys[q.dedupeKey]) ||
          hasNote ||
          isViewed);

      const isOk = grade === 'correct' || rating === 'mastered';
      const isWrong = grade === 'wrong' || rating === 'missed';
      const isFuzzy = !isOk && !isWrong && rating === 'fuzzy';
      const isSubjDone = !isOk && !isWrong && !isFuzzy && isSubjDoneRaw;
      const isPending = !isOk && !isWrong && !isFuzzy && !isSubjDone && picked;
      const isCurrent = idx === safeIndex;

      let cls = 'sheet-cell num';
      if (isCurrent) cls += ' sheet-cell--active';
      if (isOk) cls += ' sheet-cell--ok';
      else if (isWrong) cls += ' sheet-cell--wrong';
      else if (isFuzzy) cls += ' sheet-cell--fuzzy';
      else if (isSubjDone) cls += ' sheet-cell--done';
      else if (isPending) cls += ' sheet-cell--picked';

      const statusLabel = isOk
        ? isObj
          ? '正确'
          : '主观已掌握'
        : isWrong
          ? isObj
            ? '错误'
            : '主观不会'
          : isFuzzy
            ? '主观模糊'
            : isSubjDone
              ? hasNote
                ? '主观已作答（已写草稿）'
                : '主观已看解析（待自评）'
              : isPending
                ? '已选待交'
                : '未作答';

      return (
        <button
          key={`${q.id}-${idx}`}
          type="button"
          className={cls}
          onClick={() => {
            setCurIndex(idx);
            onSelectCell?.();
          }}
          aria-label={`第 ${idx + 1} 题（${q.type}，${statusLabel}）`}
          title={`第 ${idx + 1} 题（${q.type}）· ${statusLabel}`}
        >
          <span className="sheet-cell__num">{idx + 1}</span>
          {isOk && <Check size={10} className="sheet-cell__mark" aria-hidden="true" />}
          {isWrong && <X size={10} className="sheet-cell__mark" aria-hidden="true" />}
          {isFuzzy && (
            <span className="sheet-cell__glyph" aria-hidden="true">
              ~
            </span>
          )}
          {isSubjDone && (
            <span className="sheet-cell__glyph sheet-cell__glyph--done" aria-hidden="true">
              ✎
            </span>
          )}
          {isPending && <span className="sheet-cell__dot" aria-hidden="true" />}
        </button>
      );
    };

    return (
      <div className="sheet-card">
        <div className="sheet-card__head">
          <div>
            <strong>答题卡</strong>
            <span className="sheet-card__sub num">
              {activeQuestions.length} 题
              {reinforceQueue.length > 0 ? ` + ${reinforceQueue.length} 强化` : ''} · 第 {currentRound} 轮
            </span>
          </div>
          {activeQuestions.length > 0 && (
            <span className="badge badge--accent num">
              已做 {dashboardStats.deckTotalDone}/{activeQuestions.length}
            </span>
          )}
        </div>

        {/* Prominent Live Accuracy Strip (syncs BOTH objective grades AND subjective self-ratings) */}
        {activeQuestions.length > 0 && (
          <div className="sheet-live-acc num" aria-label="本卷实时正确率">
            <span className="sheet-live-acc__ok">对 {dashboardStats.deckGradedCorrect} 题</span>
            <span className="sheet-live-acc__sep">·</span>
            <span className="sheet-live-acc__err">错 {dashboardStats.deckGradedWrong} 题</span>
            {dashboardStats.deckGradedFuzzy > 0 && (
              <>
                <span className="sheet-live-acc__sep">·</span>
                <span className="sheet-live-acc__fuzzy">模糊 {dashboardStats.deckGradedFuzzy}</span>
              </>
            )}
            <strong
              className={
                dashboardStats.deckLiveAccPct === null
                  ? 'sheet-live-acc__pct'
                  : dashboardStats.deckLiveAccPct >= 80
                    ? 'sheet-live-acc__pct sheet-live-acc__pct--good'
                    : dashboardStats.deckLiveAccPct >= 60
                      ? 'sheet-live-acc__pct sheet-live-acc__pct--mid'
                      : 'sheet-live-acc__pct sheet-live-acc__pct--bad'
              }
            >
              实时 {dashboardStats.deckLiveAccPct !== null ? `${dashboardStats.deckLiveAccPct}%` : '—'}
            </strong>
          </div>
        )}

        {activeQuestions.length > 0 && (
          <div className="sheet-progress">
            <div className="mini-progress mini-progress--md">
              <span className="mini-progress__fill" style={{ width: `${totalPct}%` }} />
            </div>
            {(dashboardStats.deckSubjTotal > 0 || dashboardStats.deckObjPending > 0) && (
              <div className="sheet-progress__meta num">
                {dashboardStats.deckObjTotal > 0 && (
                  <span>
                    选择 {dashboardStats.deckObjDone + dashboardStats.deckObjPending}/{dashboardStats.deckObjTotal}
                    {dashboardStats.deckObjDone > 0 || dashboardStats.deckObjPending > 0
                      ? `（对${dashboardStats.deckObjCorrect} 错${dashboardStats.deckObjWrong}${dashboardStats.deckObjPending > 0 ? ` 待交${dashboardStats.deckObjPending}` : ''}）`
                      : ''}
                  </span>
                )}
                {dashboardStats.deckSubjTotal > 0 && (
                  <span>
                    解答 {dashboardStats.deckSubjDone}/{dashboardStats.deckSubjTotal}
                    {dashboardStats.deckSubjDone > 0
                      ? `（掌握${dashboardStats.deckSubjMastered} 模糊${dashboardStats.deckSubjFuzzy} 不会${dashboardStats.deckSubjMissed}${dashboardStats.deckSubjUnrated > 0 ? ` 待评${dashboardStats.deckSubjUnrated}` : ''}）`
                      : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Section-split grid for 「考场100分组卷」, standard grid otherwise */}
        {bankTab === 'exam100' && exam100Deck ? (
          <div className="sheet-sections-wrap">
            {exam100Deck.sections.map((sec) => {
              const slice = activeQuestions.slice(sec.startIdx, sec.endIdx + 1);
              if (slice.length === 0) return null;
              return (
                <div key={sec.key} className="sheet-section-group">
                  <div className="sheet-section-head num">
                    <span>{sec.title}</span>
                    <span>{sec.count * sec.scoreEach} 分</span>
                  </div>
                  <div className="sheet-grid sheet-grid--unbounded">
                    {slice.map((q, localIdx) => renderBaseCell(q, sec.startIdx + localIdx))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="sheet-grid">
            {activeQuestions.map((q, idx) => renderBaseCell(q, idx))}
          </div>
        )}

        {/* Dynamic Wrong-Question Reinforcement Queue Section */}
        {reinforceQueue.length > 0 && (() => {
          const retryTotal = reinforceQueue.filter((e) => e.role === 'retry').length;
          const relTotal = reinforceQueue.length - retryTotal;
          let reinfDone = 0;
          let reinfOk = 0;
          let reinfWrong = 0;
          let reinfFuzzy = 0;
          for (const entry of reinforceQueue) {
            const st = reinforceRetryMap[entry.uid];
            if (!st) continue;
            if (st.submitted) {
              reinfDone += 1;
              if (entry.question.answerKeys?.length) {
                if (isExactMatch(st.selected, entry.question.answerKeys)) reinfOk += 1;
                else reinfWrong += 1;
              } else if (st.rating === 'mastered') {
                reinfOk += 1;
              } else if (st.rating === 'missed') {
                reinfWrong += 1;
              } else if (st.rating === 'fuzzy') {
                reinfFuzzy += 1;
              }
            } else if (st.note && st.note.trim().length > 0) {
              reinfDone += 1;
            }
          }
          let relCounter = 0;
          return (
            <div className="sheet-reinforce-block" aria-label="错题强化追加题号">
              <div className="sheet-reinforce-block__head">
                <span className="sheet-reinforce-block__title num">
                  <Zap size={12} aria-hidden="true" />
                  错题强化追加（重 {retryTotal} · 关 {relTotal}）
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => {
                    reinforceQueueRef.current = [];
                    reinforceRetryMapRef.current = {};
                    setReinforceQueue([]);
                    setReinforceRetryMap({});
                    persistReinforceState(deckReinfKey, [], {}, true);
                    if (safeIndex >= activeQuestions.length) {
                      setCurIndex(Math.max(0, activeQuestions.length - 1));
                    }
                    showToast('已清空本轮错题强化追加队列');
                  }}
                >
                  清空
                </button>
              </div>
              <div className="sheet-reinforce-block__meta num">
                <span>强化已做 {reinfDone}/{reinforceQueue.length}</span>
                {reinfOk + reinfWrong + reinfFuzzy > 0 && (
                  <span>
                    对 {reinfOk} · 错 {reinfWrong}
                    {reinfFuzzy > 0 ? ` · 模糊 ${reinfFuzzy}` : ''}
                  </span>
                )}
              </div>
              <div
                className={
                  reinforceQueue.length > 15
                    ? 'sheet-grid-tray sheet-grid-tray--reinf'
                    : 'sheet-grid-tray'
                }
              >
                <div className="sheet-grid sheet-grid--unbounded">
                  {reinforceQueue.map((entry, rIdx) => {
                    const slotIndex = activeQuestions.length + rIdx;
                    const q = entry.question;
                    const isCurrent = slotIndex === safeIndex;
                    let isOk = false;
                    let isWrong = false;
                    let isFuzzy = false;
                    let isDone = false;

                    const st = reinforceRetryMap[entry.uid];
                    if (st?.submitted) {
                      if (q.answerKeys?.length) {
                        isOk = isExactMatch(st.selected, q.answerKeys);
                        isWrong = !isOk;
                      } else if (st.rating === 'mastered') {
                        isOk = true;
                      } else if (st.rating === 'missed') {
                        isWrong = true;
                      } else if (st.rating === 'fuzzy') {
                        isFuzzy = true;
                      } else {
                        isDone = true;
                      }
                    } else if (st?.note && st.note.trim().length > 0) {
                      isDone = true;
                    }

                    const isRetryEntry = entry.role === 'retry';
                    if (!isRetryEntry) relCounter += 1;
                    const badgeLabel = isRetryEntry
                      ? entry.repeatIndex
                        ? `重${entry.repeatIndex}`
                        : '重'
                      : `关${relCounter}`;

                    let cls = `sheet-cell sheet-cell--reinforce ${
                      isRetryEntry ? 'sheet-cell--reinf-retry' : 'sheet-cell--reinf-rel'
                    } num`;
                    if (isCurrent) cls += ' sheet-cell--active';
                    if (isOk) cls += ' sheet-cell--ok';
                    else if (isWrong) cls += ' sheet-cell--wrong';
                    else if (isFuzzy) cls += ' sheet-cell--fuzzy';
                    else if (isDone) cls += ' sheet-cell--done';

                    const reasonSummary = entry.reasons.length > 0 ? entry.reasons.join(' · ') : entry.tag;
                    return (
                      <button
                        key={entry.uid}
                        type="button"
                        className={cls}
                        onClick={() => {
                          setCurIndex(slotIndex);
                          onSelectCell?.();
                        }}
                        aria-label={`强化第 ${rIdx + 1} 题（${badgeLabel} · ${reasonSummary}）`}
                        title={`强化 +${rIdx + 1}（${badgeLabel}）· ${reasonSummary}（${q.id}）`}
                      >
                        <span className="sheet-cell__num">{badgeLabel}</span>
                        {isOk && <Check size={10} className="sheet-cell__mark" aria-hidden="true" />}
                        {isWrong && <X size={10} className="sheet-cell__mark" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              {reinforceQueue.length > 15 && (
                <div className="sheet-reinf-tray-foot num">
                  <span>共追加 {reinforceQueue.length} 题（重刷 {retryTotal} + 同考点 {relTotal}）</span>
                  <span>↕ 框内滚动查看</span>
                </div>
              )}
            </div>
          );
        })()}

        <div className="sheet-legend" aria-label="答题卡状态图例">
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--ok">✓</span>正确/掌握
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--wrong">✕</span>错误/不会
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--fuzzy">~</span>模糊
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--done">✎</span>已作答
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--picked">•</span>待交
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--reinf-retry">重</span>原题重刷
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--reinf-rel">关</span>同考点题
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
              handleSubmitRoundNow();
              onSelectCell?.();
            }}
          >
            <Send size={15} aria-hidden="true" />
            <span>{quizRuleMode === 'exam' ? '整卷交卷并计分' : '结算并记入历次正确率'}</span>
          </button>
          {!isReviewRedoTab && deckWrongQuestions.length > 0 && (
            <button
              type="button"
              className="btn btn--accent-outline btn--full"
              onClick={() => {
                handleDrillWrongIds(
                  deckWrongQuestions.map((q) => q.id),
                  `错题重做 · ${activeDeckInfo.title}（${deckWrongQuestions.length} 题）`,
                );
                onSelectCell?.();
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>重做本卷错题（{deckWrongQuestions.length} 题）</span>
            </button>
          )}
          {!isReviewRedoTab && deckWrongQuestions.length > 0 && reinforceQueue.length === 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={() => {
                triggerReinforcementForMisses(deckWrongQuestions, false);
                onSelectCell?.();
              }}
            >
              <Zap size={14} aria-hidden="true" />
              <span>恢复本卷错题强化追加</span>
            </button>
          )}
          {isReviewRedoTab ? (
            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={() => {
                setTabRedoAnswered({});
                setRetainedReviewKeys([]);
                setShowAnswerMap({});
                setReviewRedoRoundNonce((n) => n + 1);
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
                setCurIndex(0);
                onSelectCell?.();
                showToast('已重置本页错题重做队列并重新乱序全部选项');
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>重刷本页全部错题（重新乱序）</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={() => {
                onStartNewRound(
                  activeDeckInfo.deckId,
                  activeQuestions.map((q) => q.dedupeKey),
                );
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
                setLastSubmission(null);
                setShowAnswerMap({});
                setCurIndex(0);
                onSelectCell?.();
              }}
            >
              <Play size={14} aria-hidden="true" />
              <span>开第 {currentRound + 1} 轮重刷</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="mock-page">
        <header className="page-header">
          <div className="page-header__main">
            <h1>在线刷题</h1>
            <p className="page-header__sub">正在载入 31 套试卷与 1,084 道题库…</p>
          </div>
        </header>
        <SkeletonCards count={4} label="正在加载飞触学习自测题库" />
      </div>
    );
  }

  if (error || !dataset) {
    return (
      <EmptyState
        icon={<AlertTriangle size={24} />}
        title="题库加载失败"
        description={error ?? '数据为空，请重试。'}
        action={
          <button type="button" className="btn btn--primary btn--sm" onClick={onRetryLoad}>
            重新加载题库
          </button>
        }
      />
    );
  }

  return (
    <div className="mock-page">
      <ToastNotice message={toastMsg} />

      {/* Page Header */}
      <header className="page-header">
        <div className="page-header__main">
          <h1>在线刷题</h1>
          <p className="page-header__sub">
            {dataset.papers.length} 套完整试卷共 {dataset.summary.totalQuestions} 题（
            {dataset.summary.gradableCount} 道自动判分 · {dataset.summary.errataCount} 处原卷勘误），支持多轮重刷与错题消灭。
          </p>
        </div>
        <div className="page-header__meta">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setShowDashboard((v) => !v)}
          >
            <TrendingUp size={14} aria-hidden="true" />
            <span>{showDashboard ? '收起曲线' : `正确率曲线（${dashboardStats.totalRounds}）`}</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportWrongBook}
            title="将当前错题本按章节整理为 Markdown 文档下载"
          >
            <FileDown size={14} aria-hidden="true" />
            <span>导出错题 (.md)</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportBackup}
            title="导出本地刷题进度与错题记录"
          >
            <Download size={14} aria-hidden="true" />
            <span>导出进度</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => fileInputRef.current?.click()}
            title="导入之前导出的 JSON 进度备份"
          >
            <Upload size={14} aria-hidden="true" />
            <span>导入备份</span>
          </button>
          <UsageTipPopover
            summary="支持「即时判分」和「整卷模考」双模式；键盘 A–D 或 1–4 可快速作答，← / → 切换上一题与下一题。即时模式下答错会自动在文末追加「原题重刷 + 同考点强化」，支持 100 分全真组卷与一键导出。"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="visually-hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* First-visit Slim Bar OR Full 5-KPI + Chart Dashboard */}
      {dashboardStats.totalRounds === 0 && !showDashboard ? (
        <div className="slim-stats-bar" aria-label="刷题进度摘要">
          <div className="slim-stats-bar__info num">
            <TrendingUp size={15} aria-hidden="true" />
            <span>
              已刷覆盖 <strong>{dashboardStats.totalAttemptedUnique}</strong> /{' '}
              <strong>{dataset.summary.totalQuestions}</strong> 题 · 错题本{' '}
              <strong>{wrongQuestions.length}</strong> 题
              {srsDueQuestions.length > 0 ? ` · 今日待复习 ${srsDueQuestions.length} 题` : ''}
            </span>
          </div>
          <div className="btn-group">
            {resumeState.paperId &&
              (resumeState.paperId !== selectedPaperId || bankTab !== 'paper') && (
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => {
                    setBankTab('paper');
                    setSelectedPaperId(resumeState.paperId!);
                    setCurIndex(resumeState.questionIdx ?? 0);
                  }}
                >
                  继续上次（套卷 {resumeState.paperId}）
                </button>
              )}
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => setShowDashboard(true)}
            >
              展开统计与走势图
            </button>
          </div>
        </div>
      ) : (
        <section className="dashboard-panel" aria-label="刷题统计与正确率走势">
        <div className="kpi-grid kpi-grid--5">
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--info" aria-hidden="true">
              <ClipboardCheck size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">
                {dashboardStats.totalAttemptedUnique} / {dataset.summary.totalQuestions}
              </span>
              <span className="kpi-tile__label">已刷总覆盖</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--accent" aria-hidden="true">
              <Layers size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{dashboardStats.totalRounds}</span>
              <span className="kpi-tile__label">已交卷刷题轮次</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--success" aria-hidden="true">
              <CheckCircle2 size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">
                {dashboardStats.latestAcc !== null ? `${dashboardStats.latestAcc}%` : '—'}
              </span>
              <span className="kpi-tile__label">最近一次正确率</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--info" aria-hidden="true">
              <TrendingUp size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">
                {dashboardStats.avgAcc !== null
                  ? `${dashboardStats.avgAcc}% / ${dashboardStats.bestAcc}%`
                  : '—'}
              </span>
              <span className="kpi-tile__label">历史平均 / 最高</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--warn" aria-hidden="true">
              <AlertTriangle size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{wrongQuestions.length}</span>
              <span className="kpi-tile__label">当前错题本待消灭</span>
            </div>
          </div>
        </div>

        {showDashboard && (
          <div className="dashboard-panel__chart">
            <AccuracyTrendChart
              submissions={practiceState.paperSubmissions}
              onStartFirstRound={() => {
                setBankTab('paper');
                quizAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />

            {/* Weak-Spot Analysis by Question Type & Chapter */}
            <div className="weak-analysis-grid" aria-label="题型与章节弱项分析">
              <div className="weak-panel">
                <div className="weak-panel__head">
                  <strong>按题型正确率分析</strong>
                  <span className="weak-panel__hint">优先专练薄弱题型</span>
                </div>
                <div className="weak-panel__list">
                  {weakSpotStats.byType.map((row) => (
                    <div key={row.key} className="weak-row">
                      <div className="weak-row__main">
                        <span className="weak-row__label">{row.label}</span>
                        <span className="weak-row__meta num">
                          {row.attempted > 0
                            ? `对 ${row.correct}/${row.attempted}（${row.accPct}%）· 共 ${row.total} 题`
                            : `未作答 · 共 ${row.total} 题`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => handleDrillCategory(row.label, row.wrongIds, row.questionIds)}
                      >
                        专练这一类
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="weak-panel">
                <div className="weak-panel__head">
                  <strong>按章节正确率分析</strong>
                  <span className="weak-panel__hint">按正确率从低到高排序</span>
                </div>
                <div className="weak-panel__list">
                  {weakSpotStats.byChapter.map((row) => (
                    <div key={row.key} className="weak-row">
                      <div className="weak-row__main">
                        <span className="weak-row__label">{row.label}</span>
                        <span className="weak-row__meta num">
                          {row.attempted > 0
                            ? `对 ${row.correct}/${row.attempted}（${row.accPct}%）· 共 ${row.total} 题`
                            : `未作答 · 共 ${row.total} 题`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => handleDrillCategory(row.label, row.wrongIds, row.questionIds)}
                      >
                        专练这一类
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {practiceState.paperSubmissions.length > 0 && (
              <div className="table-scroll" style={{ marginTop: 'var(--space-4)' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>时间</th>
                      <th>套卷 / 自由组卷</th>
                      <th>轮次</th>
                      <th>答对 / 总题</th>
                      <th>正确率</th>
                      <th>错题</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {practiceState.paperSubmissions.slice(0, 12).map((sub) => {
                      const pctCls =
                        sub.accuracyPct >= 85
                          ? 'badge badge--success'
                          : sub.accuracyPct >= 60
                            ? 'badge badge--accent'
                            : 'badge badge--error';
                      const isExpanded = expandedSubId === sub.id;
                      return (
                        <tr key={sub.id}>
                          <td className="num">{formatTime(sub.ts)}</td>
                          <td>
                            <strong>{sub.paperTitle ?? `套卷 ${sub.paperId}`}</strong>
                          </td>
                          <td className="num">第 {sub.round} 轮</td>
                          <td className="num">
                            {sub.objectiveCorrect} / {sub.objectiveTotal}
                            {(sub.subjectiveRated ?? 0) > 0
                              ? ` · 解答 ${sub.subjectiveMastered ?? 0}/${sub.subjectiveRated}`
                              : ''}
                          </td>
                          <td>
                            <span className={`${pctCls} num`}>{sub.accuracyPct}%</span>
                          </td>
                          <td className="num">{sub.wrongQuestionIds.length} 题</td>
                          <td>
                            <div className="btn-group">
                              {sub.wrongQuestionIds.length > 0 && (
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--xs"
                                  onClick={() =>
                                    handleDrillWrongIds(
                                      sub.wrongQuestionIds,
                                      `重刷错题（${sub.paperTitle ?? '历史轮次'} 第${sub.round}轮）`,
                                    )
                                  }
                                >
                                  重刷 {sub.wrongQuestionIds.length} 错题
                                </button>
                              )}
                              {sub.wrongQuestionIds.length > 0 && (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--xs"
                                  onClick={() => setExpandedSubId(isExpanded ? null : sub.id)}
                                >
                                  {isExpanded ? '收起' : '预览'}
                                </button>
                              )}
                            </div>
                            {isExpanded && (
                              <div className="sub-wrong-preview">
                                {sub.wrongQuestionIds.slice(0, 8).map((wid) => {
                                  const wq = qById.get(wid);
                                  if (!wq) return null;
                                  return (
                                    <div key={wid} className="sub-wrong-item">
                                      <span>
                                        [{wq.id}] {wq.stemMarkdown.slice(0, 48)}…
                                      </span>
                                      <span className="badge badge--success">
                                        标答 {wq.answerKeys?.join('') ?? '见解析'}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        </section>
      )}

      {/* Underline Sub-tabs + Mode Segmented Control */}
      <div className="subtabs-bar" ref={quizAreaRef}>
        <ScrollStrip role="tablist" ariaLabel="刷题入口模式" className="underline-tabs-strip">
          {(
            [
              ['paper', '按套卷刷题', dataset.papers.length],
              ['teacher', '★ 老师勾画题', teacherPools.all.length],
              ['exam100', '考场100分组卷', 26],
              ['custom', '自由组卷冲刺', null],
              ['srs', '今日复习', srsDueQuestions.length],
              ['wrong', '错题本', wrongQuestions.length],
              ['bookmark', '收藏夹', bookmarkedQuestions.length],
              ['browse', '全库检索', dataset.summary.totalQuestions],
            ] as Array<[BankTab, string, number | null]>
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              className="underline-tab"
              aria-selected={bankTab === id}
              onClick={() => {
                setBankTab(id);
                setBrowseReturnActive(false);
                if (id !== 'browse') {
                  setTypeFilter('all');
                  setCurIndex(0);
                  setLastSubmission(null);
                }
              }}
            >
              <span>{label}</span>
              {count !== null && <span className="underline-tab__count num">{count}</span>}
            </button>
          ))}
        </ScrollStrip>

        {bankTab !== 'browse' && (
          <div className="segmented" role="group" aria-label="判分方式">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={quizRuleMode === 'instant'}
              onClick={() => setQuizRuleMode('instant')}
            >
              即时判分
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={quizRuleMode === 'exam'}
              onClick={() => setQuizRuleMode('exam')}
            >
              整卷模考
            </button>
          </div>
        )}
      </div>

      {/* Mode A: Paper Selector with Prev/Next Buttons + Direct In-Site Source PDF */}
      {bankTab === 'paper' && (
        <div className="paper-picker-bar">
          <div className="paper-picker-nav">
            <button
              type="button"
              className="btn btn--secondary btn--sm paper-picker-nav__step"
              disabled={!paperNavInfo.prevPaper}
              title={paperNavInfo.prevPaper ? `切到上一套：${paperNavInfo.prevPaper.title}` : '已是第一套'}
              onClick={() => {
                if (!paperNavInfo.prevPaper) return;
                setSelectedPaperId(paperNavInfo.prevPaper.id);
                setCurIndex(0);
                setLastSubmission(null);
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>上一套</span>
            </button>
            <div className="paper-picker-bar__combo">
              <PaperCombobox
                papers={dataset.papers}
                selectedPaperId={selectedPaperId}
                paperRounds={practiceState.paperRounds}
                onSelectPaper={(id) => {
                  setSelectedPaperId(id);
                  setCurIndex(0);
                  setLastSubmission(null);
                }}
              />
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm paper-picker-nav__step"
              disabled={!paperNavInfo.nextPaper}
              title={paperNavInfo.nextPaper ? `切到下一套：${paperNavInfo.nextPaper.title}` : '已是最后一套'}
              onClick={() => {
                if (!paperNavInfo.nextPaper) return;
                setSelectedPaperId(paperNavInfo.nextPaper.id);
                setCurIndex(0);
                setLastSubmission(null);
              }}
            >
              <span>下一套</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          {paperNavInfo.pdfTarget && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onOpenPdf(paperNavInfo.pdfTarget!)}
              title={`站内翻阅：${paperNavInfo.pdfTarget.title}`}
            >
              <FileText size={14} aria-hidden="true" />
              <span>查看本套原卷/课件 PDF</span>
            </button>
          )}
        </div>
      )}

      {/* Mode A1: Dedicated Teacher-Picked Homework & PPT End-of-Chapter Panel */}
      {bankTab === 'teacher' && (() => {
        const scopePool = teacherPools[teacherScope];
        const chCountMap = new Map<string, number>();
        for (const q of scopePool) {
          chCountMap.set(q.chapterId, (chCountMap.get(q.chapterId) ?? 0) + 1);
        }
        return (
          <section className="surface-card exam100-panel" aria-label="老师勾画与各章 PPT 末尾必考题专练">
            <div className="exam100-panel__head">
              <div>
                <h3 className="exam100-panel__title">
                  <Sparkles size={15} aria-hidden="true" />
                  <span>★ 老师勾画必考题与各章 PPT 末尾作业专练</span>
                </h3>
                <p className="exam100-panel__sub">
                  汇总 Ch3 PPT 第 102 页练习 7/9/10（教材 P109–110 手写 ✓）、Ch6 PPT 第 131 页书面作业 P207 3-1/3-2/3-3/3-4/3-6/3-8，以及 Ch1–Ch7 各章 PPT 末尾习题与 2026 课堂实拍考题。
                </p>
              </div>
              <div className="btn-group">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() =>
                    onOpenPdf({
                      kind: 'pdf',
                      pdfUrl: 'materials/ppt-pdf/ch03.pdf',
                      title: '第 3 章 PPT 第 102 页 · 练习 7、9、10',
                      subtitle: 'ch03-stack-queue.ppt',
                      pageNum: 102,
                      totalPages: 102,
                    })
                  }
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>看 Ch3 PPT P102</span>
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() =>
                    onOpenPdf({
                      kind: 'pdf',
                      pdfUrl: 'materials/ppt-pdf/ch06.pdf',
                      title: '第 6 章 PPT 第 131 页 · 书面作业 P207',
                      subtitle: 'ch06-tree.ppt',
                      pageNum: 131,
                      totalPages: 218,
                    })
                  }
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>看 Ch6 PPT P131</span>
                </button>
              </div>
            </div>

            <ScrollStrip role="group" ariaLabel="选择老师勾画题范围" className="exam100-panel__presets">
              {(
                [
                  ['written_hw', '课后书面作业必考（练习7/9/10 · P207 3-1~3-8）', teacherPools.written_hw.length],
                  ['all', '全部老师勾画题', teacherPools.all.length],
                  ['ppt_end_hw', '各章 PPT 末尾习题', teacherPools.ppt_end_hw.length],
                  ['class_exam', '2026 课堂实拍考题', teacherPools.class_exam.length],
                ] as Array<[TeacherScope, string, number]>
              ).map(([sid, label, cnt]) => (
                <button
                  key={sid}
                  type="button"
                  className={teacherScope === sid ? 'chip chip--active' : 'chip'}
                  aria-pressed={teacherScope === sid}
                  onClick={() => {
                    setTeacherScope(sid);
                    setTeacherChapter('all');
                    setTypeFilter('all');
                    setCurIndex(0);
                    setLastSubmission(null);
                  }}
                >
                  <span>{label}</span>
                  <span className="chip__count num">{cnt}</span>
                </button>
              ))}
            </ScrollStrip>

            {chCountMap.size > 1 && (
              <ScrollStrip role="group" ariaLabel="按章节筛选老师勾画题" className="exam100-panel__presets">
                <button
                  type="button"
                  className={teacherChapter === 'all' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  aria-pressed={teacherChapter === 'all'}
                  onClick={() => {
                    setTeacherChapter('all');
                    setCurIndex(0);
                  }}
                >
                  <span>全部章节</span>
                  <span className="chip__count num">{scopePool.length}</span>
                </button>
                {chapters
                  .filter((ch) => (chCountMap.get(ch.id) ?? 0) > 0)
                  .map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={teacherChapter === ch.id ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                      aria-pressed={teacherChapter === ch.id}
                      onClick={() => {
                        setTeacherChapter(ch.id);
                        setCurIndex(0);
                      }}
                    >
                      <span>{ch.num === 8 ? '第8–9章' : `第${ch.num}章`} {ch.title}</span>
                      <span className="chip__count num">{chCountMap.get(ch.id)}</span>
                    </button>
                  ))}
              </ScrollStrip>
            )}
          </section>
        );
      })()}

      {/* Mode A2: Standard 100-Point GDUT Exam Panel */}
      {bankTab === 'exam100' && (
        <section className="surface-card exam100-panel" aria-label="考场 100 分全真组卷设置">
          <div className="exam100-panel__head">
            <div>
              <h3 className="exam100-panel__title">
                <Sparkles size={15} aria-hidden="true" />
                <span>飞触综合能力模拟卷（选择题 + 工程实操解答题）</span>
              </h3>
              <p className="exam100-panel__sub">
                {EXAM_100_PRESET_META.find((p) => p.id === exam100Preset)?.desc}
              </p>
            </div>
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => handleGenerateExam100(exam100Preset, true)}
              >
                <Shuffle size={14} aria-hidden="true" />
                <span>重新随机组一套</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={handleExportExam100}
              >
                <FileDown size={14} aria-hidden="true" />
                <span>导出 100 分试卷 (.md)</span>
              </button>
            </div>
          </div>

          <ScrollStrip role="group" ariaLabel="选择 100 分组卷策略" className="exam100-panel__presets">
            {EXAM_100_PRESET_META.map((p) => (
              <button
                key={p.id}
                type="button"
                className={exam100Preset === p.id ? 'chip chip--active' : 'chip'}
                aria-pressed={exam100Preset === p.id}
                onClick={() => handleGenerateExam100(p.id, true)}
              >
                {p.label}
              </button>
            ))}
          </ScrollStrip>
        </section>
      )}

      {/* Permanent Type Filter Bar + Visible Option Shuffle Switch */}
      {bankTab !== 'browse' && (
        <div className="type-filter-bar" aria-label="题型筛选与选项乱序控制">
          {bankTab === 'exam100' ? (
            <div className="type-filter-bar__exam-meta num">
              <span className="badge badge--accent">满分 {exam100Deck?.totalScore ?? 100} 分</span>
              <span>选择题 20×2分 · 解答题 6×10分（共 26 题 · 保持整卷结构完整）</span>
            </div>
          ) : (
            <ScrollStrip role="group" ariaLabel="按题型筛选当前队列" className="type-filter-bar__strip">
              {(
                [
                  ['all', '全部题型'],
                  ['选择题', '选择题'],
                  ['解答题', '解答题'],
                ] as Array<[TypeFilter, string]>
              )
                .filter(([key]) => key === 'all' || typeFilterCounts[key] > 0 || typeFilter === key)
                .map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={typeFilter === key ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                    aria-pressed={typeFilter === key}
                    onClick={() => {
                      setTypeFilter(key);
                      setCurIndex(0);
                    }}
                  >
                    <span>{label}</span>
                    <span className="chip__count num">{typeFilterCounts[key]}</span>
                  </button>
                ))}
            </ScrollStrip>
          )}
          <div className="type-filter-bar__right">
            <ToggleSwitch
              id="option-shuffle-switch"
              checked={shuffleEnabled}
              onChange={handleToggleShuffle}
              label="选项自动乱序"
            />
          </div>
        </div>
      )}

      {/* Mode B: Custom Quiz Generator */}
      {bankTab === 'custom' && (
        <section className="surface-card custom-gen-card" aria-label="自由组卷设置">
          <div className="content-section__head">
            <h3>自定义章节与题量冲刺卷</h3>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleGenerateCustomQuiz}>
              <Shuffle size={14} aria-hidden="true" />
              <span>生成新一轮冲刺卷</span>
            </button>
          </div>

          <ScrollStrip role="group" ariaLabel="选择抽题章节" className="custom-gen-card__chips">
            <button
              type="button"
              className={customChapters.length === chapters.length ? 'chip chip--active' : 'chip'}
              aria-pressed={customChapters.length === chapters.length}
              onClick={() => setCustomChapters(chapters.map((c) => c.id))}
            >
              全选 8 章
            </button>
            {chapters.map((ch) => {
              const on = customChapters.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  className={on ? 'chip chip--active' : 'chip'}
                  aria-pressed={on}
                  onClick={() =>
                    setCustomChapters((prev) =>
                      on
                        ? prev.length > 1
                          ? prev.filter((x) => x !== ch.id)
                          : prev
                        : [...prev, ch.id],
                    )
                  }
                >
                  {ch.num === 8 ? '第8–9章' : `第${ch.num}章`} {ch.title}
                </button>
              );
            })}
          </ScrollStrip>

          <div className="custom-quiz-controls">
            <ToggleSwitch
              checked={customOnlyObj}
              onChange={setCustomOnlyObj}
              label="仅抽选择题（自动判分）"
            />
            <ToggleSwitch
              checked={customShuffle}
              onChange={setCustomShuffle}
              label="随机打乱题序"
            />
            <div className="btn-group">
              <span className="section-hint">题量：</span>
              {[10, 20, 30, 50, 0].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  className={customCount === cnt ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  onClick={() => setCustomCount(cnt)}
                >
                  {cnt === 0 ? '全部' : `${cnt} 题`}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Exam Mode Countdown Timer Bar */}
      {bankTab !== 'browse' && quizRuleMode === 'exam' && (
        <div className="exam-timer-bar" role="region" aria-label="整卷模考计时器">
          <div className="exam-timer-bar__left">
            <Timer size={16} aria-hidden="true" />
            <strong>整卷模考倒计时</strong>
            <span
              className={
                timerRemainingSec <= 300
                  ? 'exam-timer-readout exam-timer-readout--warn num'
                  : 'exam-timer-readout num'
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
              {[30, 60, 90, 120].map((m) => (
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

      {/* Submission Result Banner */}
      {lastSubmission && bankTab !== 'browse' && (
        <section className="role-card role-card--answer submission-banner" aria-label="本轮交卷成绩单">
          <div className="submission-banner__top">
            <div className="submission-banner__title">
              <Award size={18} aria-hidden="true" />
              <strong>
                {lastSubmission.paperTitle} · 第 {lastSubmission.round} 轮成绩单
              </strong>
            </div>
            <div className="badge-row">
              <span
                className={
                  lastSubmission.accuracyPct >= 85
                    ? 'badge badge--success num'
                    : lastSubmission.accuracyPct >= 60
                      ? 'badge badge--accent num'
                      : 'badge badge--error num'
                }
              >
                正确率 {lastSubmission.accuracyPct}%（
                {lastSubmission.objectiveTotal > 0
                  ? `选择 ${lastSubmission.objectiveCorrect}/${lastSubmission.objectiveTotal}`
                  : ''}
                {lastSubmission.objectiveTotal > 0 && (lastSubmission.subjectiveRated ?? 0) > 0
                  ? ' · '
                  : ''}
                {(lastSubmission.subjectiveRated ?? 0) > 0 || lastSubmission.objectiveTotal === 0
                  ? `解答掌握 ${lastSubmission.subjectiveMastered ?? 0}/${lastSubmission.subjectiveRated || lastSubmission.subjectiveTotal || lastSubmission.totalQuestions}`
                  : ''}
                ）
              </span>
              {lastSubmissionElapsedSec !== null && (
                <span className="badge num">
                  <Clock size={12} aria-hidden="true" />
                  用时 {formatCountdown(lastSubmissionElapsedSec)}（均题{' '}
                  {Math.max(1, Math.round(lastSubmissionElapsedSec / Math.max(1, lastSubmission.totalQuestions)))}s）
                </span>
              )}
            </div>
          </div>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                onStartNewRound(
                  activeDeckInfo.deckId,
                  activeQuestions.map((q) => q.dedupeKey),
                );
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
                setLastSubmission(null);
                setShowAnswerMap({});
                setCurIndex(0);
              }}
            >
              <Play size={14} aria-hidden="true" />
              <span>开第 {currentRound + 1} 轮再刷一遍</span>
            </button>
            {lastSubmission.wrongQuestionIds.length > 0 && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() =>
                  handleDrillWrongIds(
                    lastSubmission.wrongQuestionIds,
                    `消灭本轮错题（${lastSubmission.wrongQuestionIds.length} 题）`,
                  )
                }
              >
                重刷本轮 {lastSubmission.wrongQuestionIds.length} 道错题
              </button>
            )}
          </div>
        </section>
      )}

      {/* Wrong-Book / SRS Unlocked Redo Control Bar */}
      {isReviewRedoTab && activeQuestions.length > 0 && (
        <div className="reinforce-banner wrong-redo-banner" role="region" aria-label="错题重做控制栏">
          <div className="reinforce-banner__main">
            <RotateCcw size={16} aria-hidden="true" />
            <span>
              <strong>错题重做模式已自动解锁：</strong>
              所有选项已自动解锁并重新乱序，直接点击选项即可重做；本次已重做{' '}
              <strong className="num">
                {Object.keys(tabRedoAnswered).length}/{activeQuestions.length}
              </strong>{' '}
              题（答对后离开本页自动移出待消灭列表，答错将继续触发强化追加）。
            </span>
          </div>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn--primary btn--xs"
              onClick={() => {
                setTabRedoAnswered({});
                setRetainedReviewKeys([]);
                setShowAnswerMap({});
                setReviewRedoRoundNonce((n) => n + 1);
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
                setCurIndex(0);
                showToast('已重置本页错题重做队列并重新乱序全部选项');
              }}
            >
              重新乱序再刷一轮
            </button>
          </div>
        </div>
      )}

      {/* Interactive Quiz Workbench */}
      {bankTab !== 'browse' && (
        <>
          {displaySlots.length === 0 ? (
            <EmptyState
              icon={bankTab === 'wrong' ? <CheckCircle2 size={24} /> : <Layers size={24} />}
              title={
                typeFilter !== 'all'
                  ? `当前队列下暂无「${typeFilter}」`
                  : bankTab === 'custom'
                    ? '还未生成本轮冲刺卷'
                    : bankTab === 'srs'
                      ? '今日待复习错题已全部清空'
                      : bankTab === 'wrong'
                        ? '太棒了，错题本目前为空'
                        : bankTab === 'bookmark'
                          ? '收藏夹暂无题目'
                          : '当前筛选下暂无题目'
              }
              description={
                typeFilter !== 'all'
                  ? '可切回「全部题型」查看本卷完整题目。'
                  : bankTab === 'custom'
                    ? '选择章节与题量后，一键抽取一套可自动计分的随机冲刺卷。'
                    : bankTab === 'srs'
                      ? srsScheduledCount > 0
                        ? `当前有 ${srsScheduledCount} 道错题已按 1 / 3 / 7 天遗忘曲线排期，到期后会自动提醒。`
                        : '刷题答错的题目会自动进入 1 / 3 / 7 天间隔复习队列。'
                      : bankTab === 'wrong'
                        ? '去套卷或自由组卷中挑战一轮，答错的题目会自动归集到这里。'
                        : '可切回「全部题型」或切换其他套卷。'
              }
              action={
                typeFilter !== 'all' ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      setTypeFilter('all');
                      setCurIndex(0);
                    }}
                  >
                    显示全部题型
                  </button>
                ) : bankTab === 'custom' ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={handleGenerateCustomQuiz}
                  >
                    <Shuffle size={14} aria-hidden="true" />
                    <span>快速生成 20 题全书随机客观卷</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setBankTab('paper');
                      setTypeFilter('all');
                    }}
                  >
                    返回套卷刷题
                  </button>
                )
              }
            />
          ) : (
            <div className="quiz-layout">
              {currentQ && currentSlot && (
                <section className="quiz-main" aria-label="当前刷题作答区">
                  {/* Question Meta Header */}
                  <header className="quiz-card-head">
                    <div className="badge-row">
                      {browseReturnActive && bankTab === 'custom' && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--xs"
                          onClick={() => {
                            setBrowseReturnActive(false);
                            setBankTab('browse');
                          }}
                        >
                          <ArrowLeft size={13} aria-hidden="true" />
                          <span>返回全库检索</span>
                        </button>
                      )}
                      {currentSlot.isReinforce && currentSlot.reinforceEntry && (
                        <span
                          className={
                            currentSlot.reinforceEntry.role === 'retry'
                              ? 'badge badge--reinf-retry'
                              : 'badge badge--reinf-rel'
                          }
                          title={currentSlot.reinforceEntry.reasons.join(' · ')}
                        >
                          <Zap size={11} aria-hidden="true" />
                          {currentSlot.reinforceEntry.role === 'retry' ? '原题重刷' : '同考点关联'} ·{' '}
                          {currentSlot.reinforceEntry.tag}
                        </span>
                      )}
                      <span className="badge badge--accent">{activeDeckInfo.title}</span>
                      {currentQ.isTeacherPicked && (
                        <span className="badge badge--warning">
                          ★ {currentQ.teacherPickBadge ?? '老师勾画必考'}
                        </span>
                      )}
                      <span className="badge num">第 {currentRound} 轮</span>
                      <span className="badge">{currentQ.type}</span>
                      {(currentQ.answerKeys?.length ?? 0) > 1 && (
                        <span className="badge badge--accent">多选</span>
                      )}
                      <span className="badge num">
                        {bankTab === 'exam100' && exam100Deck && !currentSlot.isReinforce
                          ? `${exam100Deck.sections.find((s) => safeIndex >= s.startIdx && safeIndex <= s.endIdx)?.scoreEach ?? (currentQ.type === '选择题' ? 2 : 10)}分`
                          : currentQ.score}
                      </span>
                      {currentQ.sourceLabel && <span className="badge">{currentQ.sourceLabel}</span>}
                      {formatSrsStatus(srsState[currentQ.dedupeKey]) && (
                        <span className="badge badge--warning num">
                          <Clock size={11} aria-hidden="true" />
                          {formatSrsStatus(srsState[currentQ.dedupeKey])}
                        </span>
                      )}
                    </div>
                    <div className="btn-group">
                      <QuestionScreenshotButton
                        getPayload={(): QuestionScreenshotPayload => {
                          const isMulti = (currentQ.answerKeys?.length ?? 0) > 1;
                          const sel = isReinforceSlot
                            ? retryLocal?.selected ?? []
                            : isFreshRedoSlot && Boolean(practiceState.submittedKeys[currentQ.dedupeKey])
                              ? []
                              : practiceState.selectedOptions[currentQ.dedupeKey] ?? [];
                          const noteText = isReinforceSlot
                            ? retryLocal?.note ?? ''
                            : practiceState.selfNotes[currentQ.dedupeKey] ?? '';
                          const entries = currentShuffled
                            ? currentShuffled.entries
                            : currentQ.options.map((opt) => ({
                                item: opt,
                                originalKey: opt.key,
                                displayKey: opt.key,
                              }));
                          const selectedDisplayKeys = sel
                            .map((k) => currentShuffled?.origToDisplay[k] ?? k)
                            .sort();
                          return {
                            id: currentQ.id,
                            typeLabel: isMulti ? '多选题' : currentQ.type,
                            sourceLabel: currentQ.sourceLabel,
                            stemMarkdown: currentQ.stemMarkdown,
                            options: entries.map(({ item: opt, originalKey, displayKey }) => ({
                              displayKey,
                              text: opt.text,
                              selected: sel.includes(originalKey),
                            })),
                            selectedDisplayKeys,
                            userAnswerText: noteText,
                          };
                        }}
                        label="截图复制题目"
                        onStatus={showToast}
                      />
                      <button
                        type="button"
                        className={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey]
                            ? 'icon-btn icon-btn--active'
                            : 'icon-btn'
                        }
                        aria-pressed={Boolean(practiceState.bookmarkedKeys[currentQ.dedupeKey])}
                        aria-label={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey] ? '取消收藏本题' : '收藏本题'
                        }
                        title={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey] ? '已收藏（点击取消）' : '收藏本题'
                        }
                        onClick={() => onToggleBookmark(currentQ.dedupeKey)}
                      >
                        <Star
                          size={17}
                          fill={
                            practiceState.bookmarkedKeys[currentQ.dedupeKey] ? 'currentColor' : 'none'
                          }
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="重做本题并重新乱序选项"
                        title="重做本题（重新乱序选项）"
                        onClick={handleResetCurrentQuestion}
                      >
                        <RotateCcw size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </header>

                  {/* Original Stem Card */}
                  <div className="role-card role-card--question">
                    <div className="role-card__meta">
                      <div className="badge-row">
                        <span className="badge badge--ink">
                          {currentSlot.isReinforce
                            ? `强化 +${safeIndex - activeQuestions.length + 1} / ${reinforceQueue.length}`
                            : `原题 · 第 ${safeIndex + 1} / ${activeQuestions.length} 题`}
                        </span>
                        {currentShuffled && (
                          <span className="badge">
                            <Shuffle size={12} aria-hidden="true" />
                            {currentShuffled.isShuffled ? '选项已自动乱序' : '原卷选项顺序'}
                          </span>
                        )}
                      </div>
                      <span className="kbd-tip">快捷键：A–D / 1–4 作答 · ← / → 切题</span>
                    </div>
                    <RichExamContent markdown={currentQ.stemMarkdown} />
                  </div>

                  {/* Errata Callout */}
                  {currentQ.errata && (
                    <div className="callout callout--warning">
                      <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
                      <div className="callout__body">
                        <strong>{currentQ.errata.tag}：</strong>
                        <RichInline text={currentQ.errata.note} />
                      </div>
                    </div>
                  )}

                  <DiagramRenderer type={currentQ.diagramType} />

                  {/* Selectable Option Cards (auto-shuffled per round/retry & locked once graded) */}
                  {currentQ.options.length > 0 && currentShuffled && (() => {
                    const isMulti = (currentQ.answerKeys?.length ?? 0) > 1;
                    const sel = isReinforceSlot
                      ? retryLocal?.selected ?? []
                      : isFreshRedoSlot && Boolean(practiceState.submittedKeys[currentQ.dedupeKey])
                        ? []
                        : practiceState.selectedOptions[currentQ.dedupeKey] ?? [];
                    const submitted = isReinforceSlot
                      ? Boolean(retryLocal?.submitted)
                      : isFreshRedoSlot
                        ? false
                        : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
                    const gradeNow: 'ungraded' | 'correct' | 'wrong' = isReinforceSlot
                      ? !submitted || sel.length === 0 || !currentQ.answerKeys?.length
                        ? 'ungraded'
                        : isExactMatch(sel, currentQ.answerKeys)
                          ? 'correct'
                          : 'wrong'
                      : isFreshRedoSlot
                        ? 'ungraded'
                        : getGradeResult(currentQ, practiceState);
                    const showGraded =
                      submitted ||
                      (isReinforceSlot
                        ? Boolean(retryLocal?.showAns)
                        : Boolean(showAnswerMap[currentQ.dedupeKey]));
                    const selDisplayLabels = sel
                      .map((k) => currentShuffled.origToDisplay[k] ?? k)
                      .sort();
                    const answerDisplayLabels = (currentQ.answerKeys ?? [])
                      .map((k) => currentShuffled.origToDisplay[k] ?? k)
                      .sort();

                    return (
                      <div className="option-list" role="group" aria-label="题目选项">
                        {currentShuffled.entries.map(({ item: opt, originalKey, displayKey }) => {
                          const picked = sel.includes(originalKey);
                          const isKey = currentQ.answerKeys?.includes(originalKey) ?? false;
                          let cls = 'option-card';
                          if (submitted) cls += ' option-card--locked';
                          if (showGraded && isKey) cls += ' option-card--correct';
                          else if (showGraded && picked && !isKey) cls += ' option-card--wrong';
                          else if (picked) cls += ' option-card--selected';

                          return (
                            <button
                              key={`${originalKey}-${displayKey}`}
                              type="button"
                              className={cls}
                              disabled={submitted}
                              aria-pressed={picked}
                              onClick={() => handlePickOption(originalKey)}
                            >
                              <span className="option-card__bubble">{displayKey}</span>
                              <span className="option-card__text">
                                <RichInline text={opt.text} />
                              </span>
                              {showGraded && isKey && (
                                <span className="option-card__status option-card__status--ok">
                                  <CheckCircle2 size={18} aria-hidden="true" />
                                  <span className="visually-hidden">正确答案</span>
                                </span>
                              )}
                              {showGraded && picked && !isKey && (
                                <span className="option-card__status option-card__status--err">
                                  <XCircle size={18} aria-hidden="true" />
                                  <span className="visually-hidden">错误选项</span>
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {submitted && (
                          <div className="option-lock-bar" role="status">
                            <span
                              className={
                                gradeNow === 'correct'
                                  ? 'badge badge--success'
                                  : gradeNow === 'wrong'
                                    ? 'badge badge--error'
                                    : 'badge'
                              }
                            >
                              {isReinforceSlot
                                ? gradeNow === 'correct'
                                  ? `强化巩固答对！（你选了 ${selDisplayLabels.join('')} · 独立计分不改写原卷）`
                                  : gradeNow === 'wrong'
                                    ? `强化巩固仍错（你选 ${selDisplayLabels.join('')} · 正确 ${answerDisplayLabels.join('')} · 文末已再追加 1 遍重刷）`
                                    : '强化题已提交'
                                : gradeNow === 'correct'
                                  ? isReviewRedoTab
                                    ? `错题重做答对！（你选了 ${selDisplayLabels.join('')} · 本题已消灭）`
                                    : `本轮已判对锁定（你选了 ${selDisplayLabels.join('')}）`
                                  : gradeNow === 'wrong'
                                    ? `本轮已判错锁定（你选 ${selDisplayLabels.join('')} · 正确 ${answerDisplayLabels.join('')}，已入错题本并触发强化追加）`
                                    : '本题本轮已提交锁定'}
                            </span>
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={handleResetCurrentQuestion}
                            >
                              <RotateCcw size={13} aria-hidden="true" />
                              <span>重做本题（重新乱序）</span>
                            </button>
                          </div>
                        )}

                        {isMulti && !submitted && (quizRuleMode === 'instant' || isReinforceSlot || isReviewRedoTab) && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            style={{ alignSelf: 'flex-start' }}
                            disabled={sel.length === 0}
                            onClick={handleSubmitMulti}
                          >
                            提交多选答案（已选：{selDisplayLabels.join('') || '无'}）
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* Subjective / Fill-in-the-blank Input */}
                  {currentQ.options.length === 0 && (() => {
                    const subjRating = isReinforceSlot
                      ? retryLocal?.rating
                      : isFreshRedoSlot
                        ? undefined
                        : practiceState.selfRatings[currentQ.dedupeKey];
                    const subjNoteValue = isReinforceSlot
                      ? retryLocal?.note ?? ''
                      : practiceState.selfNotes[currentQ.dedupeKey] ?? '';
                    const subjShowAns = isReinforceSlot
                      ? Boolean(retryLocal?.showAns)
                      : Boolean(showAnswerMap[currentQ.dedupeKey]);
                    const subjHasNote = subjNoteValue.trim().length > 0;
                    const subjDone = isReinforceSlot
                      ? Boolean(subjRating) || Boolean(retryLocal?.submitted) || subjHasNote || subjShowAns
                      : !isFreshRedoSlot &&
                        (Boolean(subjRating) ||
                          Boolean(practiceState.doneKeys[currentQ.dedupeKey]) ||
                          Boolean(practiceState.submittedKeys[currentQ.dedupeKey]) ||
                          subjHasNote ||
                          subjShowAns);
                    return (
                      <div className="practice-draft-wrap">
                        <div className="practice-draft-head">
                          <span className="section-hint">
                            {isReinforceSlot
                              ? '强化巩固草稿区（自评不会覆盖原卷历史记录）'
                              : isFreshRedoSlot
                                ? '错题重做草稿区（可重新回忆作答后点下方自评掌握度）'
                                : '主观题作答区（输入即自动在右侧答题卡标注「✎ 已作答」）'}
                          </span>
                          {subjRating === 'mastered' ? (
                            <span className="badge badge--success">✓ 已掌握（答题卡已标绿）</span>
                          ) : subjRating === 'fuzzy' ? (
                            <span className="badge badge--warning">~ 有点模糊（答题卡已标黄）</span>
                          ) : subjRating === 'missed' ? (
                            <span className="badge badge--error">✕ 不会（已标红并入错题本）</span>
                          ) : subjDone ? (
                            <span className="badge badge--accent">✎ 已作答（答题卡已标灰 · 可点下方自评）</span>
                          ) : null}
                        </div>
                        <textarea
                          className="textarea"
                          rows={3}
                          placeholder="可先写下你的填空答案或解题步骤，再点「查看标准答案与解析」自评掌握度…"
                          value={subjNoteValue}
                          onChange={(e) => {
                            if (isReinforceSlot) {
                              const val = e.target.value;
                              updateReinforceAttempts((prev) => ({
                                ...prev,
                                [currentSlot.uid]: {
                                  ...(prev[currentSlot.uid] ?? { selected: [], submitted: false }),
                                  note: val,
                                },
                              }));
                            } else {
                              onUpdateSelfNote(currentQ.dedupeKey, e.target.value);
                            }
                          }}
                        />
                        <div className="practice-draft-actions">
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => {
                              const willOpen = !subjShowAns;
                              if (isReinforceSlot) {
                                updateReinforceAttempts((prev) => ({
                                  ...prev,
                                  [currentSlot.uid]: {
                                    ...(prev[currentSlot.uid] ?? { selected: [], submitted: false }),
                                    showAns: willOpen,
                                    submitted: willOpen ? true : Boolean(prev[currentSlot.uid]?.submitted),
                                  },
                                }));
                              } else {
                                setShowAnswerMap((m) => ({
                                  ...m,
                                  [currentQ.dedupeKey]: willOpen,
                                }));
                                if (willOpen) {
                                  onMarkSubjectiveDone(currentQ.dedupeKey);
                                }
                              }
                            }}
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>{subjShowAns ? '隐藏标准答案' : '查看标准答案与解析'}</span>
                          </button>
                          <div className="btn-group">
                            {(['mastered', 'fuzzy', 'missed'] as SelfRating[]).map((r) => (
                              <button
                                key={r}
                                type="button"
                                className={subjRating === r ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                                onClick={() => handleRateSubjective(r)}
                              >
                                {RATING_LABELS[r]}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Peek Answer Ghost Button */}
                  {currentQ.options.length > 0 &&
                    !(isReinforceSlot
                      ? retryLocal?.submitted
                      : !isFreshRedoSlot && practiceState.submittedKeys[currentQ.dedupeKey]) &&
                    !(isReinforceSlot ? retryLocal?.showAns : showAnswerMap[currentQ.dedupeKey]) && (
                      <div>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => {
                            if (isReinforceSlot) {
                              updateReinforceAttempts((prev) => ({
                                ...prev,
                                [currentSlot.uid]: {
                                  ...(prev[currentSlot.uid] ?? { selected: [], submitted: false }),
                                  showAns: true,
                                },
                              }));
                            } else {
                              setShowAnswerMap((m) => ({ ...m, [currentQ.dedupeKey]: true }));
                            }
                          }}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>提前偷看解析</span>
                        </button>
                      </div>
                    )}

                  {/* Revealed Answer & Explanation + Rewritten Golden-Orange Textbook Folio Cards */}
                  {((isReinforceSlot
                    ? Boolean(retryLocal?.showAns) || (currentQ.options.length > 0 && Boolean(retryLocal?.submitted))
                    : Boolean(showAnswerMap[currentQ.dedupeKey]) ||
                      (!isFreshRedoSlot &&
                        currentQ.options.length > 0 &&
                        Boolean(practiceState.submittedKeys[currentQ.dedupeKey])))) && (() => {
                    const isOfficial = currentQ.answerMarkdown.includes('MOOC 官方平台标准答案');
                    const displayedAnswerMarkdown = currentShuffled?.isShuffled
                      ? remapShuffledAnswerMarkdown(
                          currentQ.answerMarkdown,
                          currentShuffled.origToDisplay,
                        )
                      : currentQ.answerMarkdown;
                    return (
                      <div className="revealed-answer-bundle">
                        <div
                          className={
                            isOfficial ? 'role-card role-card--answer' : 'role-card role-card--guide'
                          }
                        >
                          <div className="role-card__meta">
                            <span className={isOfficial ? 'badge badge--success' : 'badge badge--accent'}>
                              {isOfficial ? 'MOOC 官方标答与解析' : '标准答案与辅导解析'}
                            </span>
                            {currentShuffled?.isShuffled && currentQ.answerKeys && currentQ.answerKeys.length > 0 && (
                              <span className="badge badge--success num">
                                本轮对应正确选项：
                                {currentQ.answerKeys
                                  .map((k) => currentShuffled.origToDisplay[k] ?? k)
                                  .sort()
                                  .join('')}
                                （原卷 {currentQ.answerKeys.join('')}）
                              </span>
                            )}
                          </div>
                          <RichExamContent markdown={displayedAnswerMarkdown} />
                        </div>

                        <AnswerTextbookFolioSection
                          scopeId={currentQ.id}
                          refs={currentQ.textbookRefs}
                          anchorMap={ledgerAnchorMap}
                          userState={userState}
                          compactLayout
                          heading="本题对应教材金橙原句与书旁批注"
                          onToggleChecked={onToggleChecked}
                          onUpdateCustomNote={onUpdateCustomNote}
                          onOpenContext={onOpenContext}
                          onNextQuestion={
                            safeIndex < displaySlots.length - 1
                              ? () => setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1))
                              : undefined
                          }
                        />
                      </div>
                    );
                  })()}

                  {/* Source Chips, Deep Walkthrough Link & AI Tutor Prompt Copy */}
                  <div className="source-chip-row">
                    <span className="source-chip-row__label">溯源与工具：</span>
                    {currentQ.sourcePdf && (
                      <button
                        type="button"
                        className="source-chip source-chip--muted"
                        onClick={() =>
                          onOpenPdf({
                            kind: 'pdf',
                            pdfUrl: currentQ.sourcePdf!.pdfUrl,
                            title: currentQ.sourceLabel ?? currentQ.sourcePdf!.docFile,
                            subtitle: currentQ.sourcePdf!.docFile,
                            pageNum: currentQ.sourcePdf!.pageNum,
                            totalPages: currentQ.sourcePdf!.totalPages,
                          })
                        }
                      >
                        <FileText size={13} aria-hidden="true" />
                        <span>原卷 PDF P{currentQ.sourcePdf.pageNum}</span>
                      </button>
                    )}
                    {currentQ.pptAnchors?.slice(0, 1).map((pa) => (
                      <button
                        key={pa.pptId}
                        type="button"
                        className="source-chip"
                        onClick={() => onOpenPptRef(pa.docFile, pa.slideNum)}
                      >
                        <Presentation size={13} aria-hidden="true" />
                        <span>
                          PPT {pa.title.slice(0, 14)}（P{pa.slideNum}）
                        </span>
                      </button>
                    ))}
                    {currentQ.anchors.slice(0, 1).map((a) => (
                      <button
                        key={a.corpusId}
                        type="button"
                        className="source-chip source-chip--muted"
                        onClick={() => onOpenContext(a.corpusId)}
                      >
                        <BookOpen size={13} aria-hidden="true" />
                        <span>
                          教材 {a.section.slice(0, 14)} {a.page}
                        </span>
                      </button>
                    ))}
                    {currentQ.relatedProblemId && (
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => onJumpToDeepProblem(currentQ.relatedProblemId!)}
                      >
                        <ClipboardCheck size={13} aria-hidden="true" />
                        <span>打开本题深度精讲</span>
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--secondary btn--xs"
                      onClick={() => void handleCopyTutorPrompt()}
                      title="复制结构化题干、选项与教材出处提问词，直接粘贴给 AI 深度讲透"
                    >
                      <Copy size={13} aria-hidden="true" />
                      <span>复制精讲提问词</span>
                    </button>
                  </div>

                  {/* Per-question Attempt History (Default Collapsed Anti-Spoiler) */}
                  {(practiceState.attemptHistory[currentQ.dedupeKey]?.length ?? 0) > 0 && (() => {
                    const hist = practiceState.attemptHistory[currentQ.dedupeKey];
                    const isOpen = historyExpandedKey === currentSlot.uid;
                    return (
                      <div className="history-box">
                        <button
                          type="button"
                          className="history-spoiler-btn"
                          aria-expanded={isOpen}
                          onClick={() => setHistoryExpandedKey(isOpen ? null : currentSlot.uid)}
                        >
                          <span className="history-spoiler-btn__left num">
                            <History size={13} aria-hidden="true" />
                            <span>
                              历史作答 {hist.length} 次 · {isOpen ? '点击收起' : '默认折叠防剧透'}
                            </span>
                          </span>
                          {isOpen ? (
                            <ChevronUp size={14} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={14} aria-hidden="true" />
                          )}
                        </button>
                        {isOpen && (
                          <ul className="attempt-list">
                            {hist.slice(0, 6).map((h, i) => (
                              <li key={i} className="attempt-list__row">
                                <span className="attempt-list__time num">{formatTime(h.ts)}</span>
                                <span className="badge badge--xs num">第 {h.round} 轮</span>
                                {h.selected && (
                                  <span
                                    className={
                                      h.isCorrect ? 'badge badge--xs badge--success' : 'badge badge--xs badge--error'
                                    }
                                  >
                                    {currentShuffled?.isShuffled ? '原卷选' : '选'} {h.selected.join('')} ·{' '}
                                    {h.isCorrect ? '✓' : '✕'}
                                  </span>
                                )}
                                {h.selfRating && (
                                  <span className="badge badge--xs">{RATING_LABELS[h.selfRating]}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })()}

                  {/* Desktop Prev / Next Footer */}
                  <footer className="quiz-nav-footer">
                    <button
                      type="button"
                      className="btn btn--secondary"
                      disabled={safeIndex <= 0}
                      onClick={() => setCurIndex((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                      <span>上一题</span>
                    </button>
                    <span className="pager-count num">
                      {safeIndex + 1} / {displaySlots.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={safeIndex >= displaySlots.length - 1}
                      onClick={() => setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1))}
                    >
                      <span>下一题</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </footer>
                </section>
              )}

              {/* Desktop Sticky Right Rail */}
              <aside className="quiz-rail desktop-only-rail" aria-label="本轮题号答题卡">
                {renderAnswerSheet()}
              </aside>

              {/* Mobile Sticky Bottom Bar + Sheet */}
              <div className="mobile-quiz-bar">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={safeIndex <= 0}
                  onClick={() => setCurIndex((i) => Math.max(0, i - 1))}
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
                  <span className="num">
                    {safeIndex + 1} / {displaySlots.length} · 答题卡
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={safeIndex >= displaySlots.length - 1}
                  onClick={() => setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1))}
                >
                  <span>下一题</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>

              <MobileSheet
                open={mobileSheetOpen}
                title={`答题卡（${displaySlots.length} 题）`}
                variant="sheet"
                onClose={() => setMobileSheetOpen(false)}
              >
                {renderAnswerSheet(() => setMobileSheetOpen(false))}
              </MobileSheet>
            </div>
          )}
        </>
      )}

      {/* Mode E: Full Bank Search & Browse */}
      {bankTab === 'browse' && (
        <div className="browse-section">
          <div className="toolbar-row">
            <ScrollStrip role="group" ariaLabel="按章节筛选题库" className="toolbar-row__strip">
              <button
                type="button"
                className={browseChapter === 'all' ? 'chip chip--active' : 'chip'}
                aria-pressed={browseChapter === 'all'}
                onClick={() => {
                  setBrowseChapter('all');
                  setBrowsePage(1);
                }}
              >
                全部章节
              </button>
              {chapters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className={browseChapter === ch.id ? 'chip chip--active' : 'chip'}
                  aria-pressed={browseChapter === ch.id}
                  onClick={() => {
                    setBrowseChapter(ch.id);
                    setBrowsePage(1);
                  }}
                >
                  {ch.num === 8 ? '第8–9章' : `第${ch.num}章`}
                </button>
              ))}
            </ScrollStrip>

            <div className="toolbar-row__right">
              <select
                className="select-input"
                aria-label="按题型筛选"
                value={browseType}
                onChange={(e) => {
                  setBrowseType(e.target.value as 'all' | MockQuestionType);
                  setBrowsePage(1);
                }}
              >
                <option value="all">全部题型</option>
                <option value="选择题">选择题</option>
                <option value="解答题">解答题</option>
              </select>

              <div className="search-field" style={{ width: '230px' }}>
                <Search size={14} className="search-field__icon" aria-hidden="true" />
                <input
                  type="search"
                  className="search-field__input"
                  placeholder="搜题干或答案关键词…"
                  value={browseQuery}
                  onChange={(e) => {
                    setBrowseQuery(e.target.value);
                    setBrowsePage(1);
                  }}
                />
                {browseQuery && (
                  <button
                    type="button"
                    className="icon-btn icon-btn--xs"
                    aria-label="清空搜索"
                    onClick={() => {
                      setBrowseQuery('');
                      setBrowsePage(1);
                    }}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 5-Dimension Quick Filter Toggles for 全库检索 */}
          <div className="browse-toggle-bar" role="group" aria-label="全库检索 5 维过滤开关">
            <button
              type="button"
              className={browseOnlyWrong ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyWrong}
              onClick={() => {
                setBrowseOnlyWrong((v) => !v);
                setBrowsePage(1);
              }}
            >
              <span>仅错题</span>
              <span className="chip__count num">{browseFilterCounts.wrong}</span>
            </button>
            <button
              type="button"
              className={browseOnlyErrata ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyErrata}
              onClick={() => {
                setBrowseOnlyErrata((v) => !v);
                setBrowsePage(1);
              }}
            >
              <span>勘误核对</span>
              <span className="chip__count num">{browseFilterCounts.errata}</span>
            </button>
            <button
              type="button"
              className={browseOnlyDiagram ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyDiagram}
              onClick={() => {
                setBrowseOnlyDiagram((v) => !v);
                setBrowsePage(1);
              }}
            >
              <span>仅含图</span>
              <span className="chip__count num">{browseFilterCounts.diagram}</span>
            </button>
            <button
              type="button"
              className={browseOnlyBookmarked ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyBookmarked}
              onClick={() => {
                setBrowseOnlyBookmarked((v) => !v);
                setBrowsePage(1);
              }}
            >
              <span>仅收藏</span>
              <span className="chip__count num">{browseFilterCounts.bookmarked}</span>
            </button>
            <button
              type="button"
              className={browseOnlyDeep ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyDeep}
              onClick={() => {
                setBrowseOnlyDeep((v) => !v);
                setBrowsePage(1);
              }}
            >
              <span>直连精讲</span>
              <span className="chip__count num">{browseFilterCounts.deep}</span>
            </button>
            {(browseOnlyWrong ||
              browseOnlyErrata ||
              browseOnlyDiagram ||
              browseOnlyBookmarked ||
              browseOnlyDeep) && (
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => {
                  setBrowseOnlyWrong(false);
                  setBrowseOnlyErrata(false);
                  setBrowseOnlyDiagram(false);
                  setBrowseOnlyBookmarked(false);
                  setBrowseOnlyDeep(false);
                  setBrowsePage(1);
                }}
              >
                清空维度筛选
              </button>
            )}
          </div>

          {browseExpanded.availableAliases.length > 0 && (
            <div className="smart-alias-hint" style={{ marginBottom: 'var(--space-3)' }}>
              {browseExactOnly ? (
                <span>已开启「仅搜原词」（未展开同义词）</span>
              ) : (
                <>
                  <span>已启用同义词扩展（优先匹配全称）：</span>
                  {browseExpanded.expandedAliases.slice(0, 4).map((al) => (
                    <span key={al} className="badge badge--accent badge--xs">
                      {al}
                    </span>
                  ))}
                </>
              )}
              <button
                type="button"
                className={browseExactOnly ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                aria-pressed={browseExactOnly}
                onClick={() => {
                  setBrowseExactOnly((v) => !v);
                  setBrowsePage(1);
                }}
              >
                {browseExactOnly ? '恢复同义词扩展' : '仅搜原词'}
              </button>
            </div>
          )}

          <div className="results-summary-bar">
            <span className="badge num">
              <List size={13} aria-hidden="true" />
              匹配 {browseList.length} 题 · 第 {browsePage} /{' '}
              {Math.max(1, Math.ceil(browseList.length / 20))} 页
            </span>
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={browsePage <= 1}
                onClick={() => setBrowsePage((p) => p - 1)}
              >
                上一页
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={browsePage >= Math.ceil(browseList.length / 20)}
                onClick={() => setBrowsePage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          </div>

          {browseList.length === 0 ? (
            <EmptyState
              icon={<Bookmark size={22} />}
              title="没有找到匹配的题目"
              description="试试清空关键词或放宽章节、题型与维度开关条件。"
              action={
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    setBrowseChapter('all');
                    setBrowseType('all');
                    setBrowseQuery('');
                    setBrowseOnlyWrong(false);
                    setBrowseOnlyErrata(false);
                    setBrowseOnlyDiagram(false);
                    setBrowseOnlyBookmarked(false);
                    setBrowseOnlyDeep(false);
                    setBrowsePage(1);
                  }}
                >
                  重置筛选
                </button>
              }
            />
          ) : (
            <div className="result-stack">
              {browseList.slice((browsePage - 1) * 20, browsePage * 20).map((q) => (
                <article key={q.id} className="result-card">
                  <div className="browse-card-head">
                    <div className="badge-row">
                      <span className="badge badge--accent num">{q.id}</span>
                      {q.isTeacherPicked && (
                        <span className="badge badge--warning">
                          ★ {q.teacherPickBadge ?? '老师勾画'}
                        </span>
                      )}
                      <span className="badge">{q.type}</span>
                      <span className="badge">{q.sourceLabel}</span>
                      {q.answerKeys && (
                        <span className="badge badge--success">标答 {q.answerKeys.join('')}</span>
                      )}
                      {q.errata && <span className="badge badge--warning">勘误核对</span>}
                      {hasQuestionVisual(q) && <span className="badge">含图</span>}
                      {isCurrentlyWrong(q, practiceState) && (
                        <span className="badge badge--error">错题</span>
                      )}
                    </div>
                    <div className="btn-group">
                      <QuestionScreenshotButton
                        getPayload={(): QuestionScreenshotPayload => {
                          const sel = practiceState.selectedOptions[q.dedupeKey] ?? [];
                          const noteText = practiceState.selfNotes[q.dedupeKey] ?? '';
                          const isMulti = (q.answerKeys?.length ?? 0) > 1;
                          return {
                            id: q.id,
                            typeLabel: isMulti ? '多选题' : q.type,
                            sourceLabel: q.sourceLabel,
                            stemMarkdown: q.stemMarkdown,
                            options: q.options.map((o) => ({
                              displayKey: o.key,
                              text: o.text,
                              selected: sel.includes(o.key),
                            })),
                            selectedDisplayKeys: [...sel].sort(),
                            userAnswerText: noteText,
                          };
                        }}
                        label="截图复制题目"
                        onStatus={showToast}
                      />
                      {q.relatedProblemId && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--xs"
                          onClick={() => onJumpToDeepProblem(q.relatedProblemId!)}
                        >
                          <span>深度精讲</span>
                          <ArrowUpRight size={12} aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn--primary btn--xs"
                        onClick={() => handleDrillSingleFromBrowse(q)}
                      >
                        <Play size={12} aria-hidden="true" />
                        <span>单题刷本题</span>
                      </button>
                    </div>
                  </div>
                  <RichExamContent markdown={q.stemMarkdown} />
                  {q.options.length > 0 && (
                    <div className="browse-opts">
                      {q.options.map((o) => (
                        <span key={o.key} className="browse-opt-pill">
                          <strong>{o.key}.</strong> <RichInline text={o.text} />
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="role-card role-card--guide" style={{ marginTop: 'var(--space-2)' }}>
                    <RichExamContent markdown={q.answerMarkdown} />
                  </div>
                  {q.textbookRefs && q.textbookRefs.length > 0 && (
                    <div className="browse-folio-wrap">
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        aria-expanded={Boolean(browseFolioOpen[q.id])}
                        onClick={() =>
                          setBrowseFolioOpen((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                      >
                        <BookOpen size={13} aria-hidden="true" />
                        <span>
                          {browseFolioOpen[q.id]
                            ? '收起教材金橙原句与书旁批注'
                            : `查看本题教材金橙原句与书旁批注（${q.textbookRefs.length} 处）`}
                        </span>
                      </button>
                      {browseFolioOpen[q.id] && (
                        <AnswerTextbookFolioSection
                          scopeId={`browse-${q.id}`}
                          refs={q.textbookRefs}
                          anchorMap={ledgerAnchorMap}
                          userState={userState}
                          heading="本题对应教材金橙原句与书旁批注"
                          onToggleChecked={onToggleChecked}
                          onUpdateCustomNote={onUpdateCustomNote}
                          onOpenContext={onOpenContext}
                        />
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

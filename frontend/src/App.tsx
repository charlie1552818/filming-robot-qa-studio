import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  CloudMoon,
  Cpu,
  FileText,
  Flame,
  Keyboard,
  Layers,
  Lock,
  Moon,
  Network,
  RefreshCw,
  Search,
  Sigma,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import type {
  ContextDrawerTarget,
  CorpusRecord,
  MaterialsManifest,
  MockAttemptRecord,
  MockExamDataset,
  MockPaperSubmission,
  MockPracticeState,
  MockQuestion,
  NotesCorpusRecord,
  PptCorpusRecord,
  ProblemAttemptRecord,
  StudyData,
  UserAnnotationState,
} from './types';
import type { WorkspaceView as LabSubView } from './types.qa';
import {
  clearVaultRuntimeStore,
  setDecryptedCorpusBundle,
  setDecryptedQaBundle,
  setDecryptedStudyBundle,
  type CramCategoryId,
  type DecryptedCorpusBundle,
  type DecryptedQaBundle,
  type DecryptedStudyBundle,
  type MindMapHotspot,
} from './utils/vaultRuntimeStore';
import {
  fetchEncryptedJson,
  lockVault,
  tryAutoUnlockVault,
  type VaultHeader,
} from './utils/vaultCrypto';
import { VaultLockScreen } from './components/VaultLockScreen';
import { SkeletonCards, ToastNotice, UsageTipPopover } from './components/UiPrimitives';
import type { FormulasSubTab, TopicDrillSpec } from './components/FormulasTopicsHub';
import { loadCramProgress, saveCramProgress } from './utils/cramStore';
import type { CramProgressState } from './utils/cramStore';
import { WeChatNoticeBanner } from './components/WeChatNoticeBanner';
import { ExamCountdownPopover } from './components/ExamCountdownWidget';
import { applySrsOutcome, isSrsDue, loadSrsState, saveSrsState } from './utils/srsStore';
import type { SrsStateMap } from './utils/srsStore';
import { clearResumeState, loadResumeState, saveResumeState } from './utils/resumeStore';
import type { ResumeState } from './utils/resumeStore';
import {
  BACKUP_SCHEMA_VERSION,
  loadBackupMeta,
  saveBackupMeta,
  validateBackupJson,
} from './utils/backupMeta';
import type { BackupMetaState } from './utils/backupMeta';
import { loadExamDate, saveExamDate } from './utils/examPlanStore';
import { isWeChatBrowser } from './utils/wechat';
import {
  THEME_CYCLE,
  THEME_META,
  cycleThemeManually,
  loadEffectiveTheme,
  type EffectiveThemeResult,
} from './utils/themeSchedule';

const KnowledgeFramework = lazy(() =>
  import('./components/KnowledgeFramework').then((m) => ({ default: m.KnowledgeFramework })),
);
const KnowledgeStudio = lazy(() =>
  import('./components/KnowledgeStudio').then((m) => ({ default: m.KnowledgeStudio })),
);
const FormulasTopicsHub = lazy(() =>
  import('./components/FormulasTopicsHub').then((m) => ({ default: m.FormulasTopicsHub })),
);
const ExamCramVault = lazy(() =>
  import('./components/ExamCramVault').then((m) => ({ default: m.ExamCramVault })),
);
const ProblemWalkthrough = lazy(() =>
  import('./components/ProblemWalkthrough').then((m) => ({ default: m.ProblemWalkthrough })),
);
const MockExamBank = lazy(() =>
  import('./components/MockExamBank').then((m) => ({ default: m.MockExamBank })),
);
const TextbookReader = lazy(() =>
  import('./components/TextbookReader').then((m) => ({ default: m.TextbookReader })),
);
const FeichuLabHub = lazy(() =>
  import('./components/FeichuLabHub').then((m) => ({ default: m.FeichuLabHub })),
);
const ContextDrawer = lazy(() =>
  import('./components/ContextDrawer').then((m) => ({ default: m.ContextDrawer })),
);
const CommandPaletteModal = lazy(() =>
  import('./components/StudyOverlays').then((m) => ({ default: m.CommandPaletteModal })),
);
const ShortcutsHelpModal = lazy(() =>
  import('./components/StudyOverlays').then((m) => ({ default: m.ShortcutsHelpModal })),
);

const STORAGE_KEY = 'feichu-study-studio-annotations-v1';
const MOCK_STORAGE_KEY = 'feichu-study-studio-quiz-v1';

type WorkspaceView =
  | 'framework'
  | 'knowledge'
  | 'formulas'
  | 'cram'
  | 'problems'
  | 'mockbank'
  | 'reader'
  | 'lab';

const LEGACY_LAB_VIEWS: LabSubView[] = [
  'overview',
  'slides',
  'spec',
  'evaluator',
  'faults',
  'compare',
  'planner',
  'blindtest',
];

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  shortLabel: string;
  title: string;
  icon: typeof Network;
}> = [
  {
    id: 'framework',
    label: '导图总览',
    shortLabel: '导图',
    title: '6 张可点矢量导图、六大模块蓝图、硬件与模型速查表',
    icon: Network,
  },
  {
    id: 'knowledge',
    label: '知识精读',
    shortLabel: '精读',
    title: '六大工程模块知识卡、任务书与聊天原话锚点对照笔记',
    icon: BookOpen,
  },
  {
    id: 'formulas',
    label: '公式专题',
    shortLabel: '专题',
    title: '空间标定、双机协议与端侧视觉公式总览 + 关键代码挖空练习',
    icon: Sigma,
  },
  {
    id: 'cram',
    label: '课程速查',
    shortLabel: '课程',
    title: '深蓝 15 门 + 粤嵌 27 门共 1,468 节四大专题逐节课表与导出 + 学长评审速查',
    icon: Flame,
  },
  {
    id: 'problems',
    label: '追问精讲',
    shortLabel: '追问',
    title: '学长评审追问、6.1 空间标定与实战排错分步精讲（支持纯作答截图复制）',
    icon: ClipboardCheck,
  },
  {
    id: 'mockbank',
    label: '在线刷题',
    shortLabel: '刷题',
    title: '6 套专项自测卷、即时判分、纯作答截图复制、错题本与间隔复习曲线',
    icon: Layers,
  },
  {
    id: 'reader',
    label: '资料归档',
    shortLabel: '资料',
    title: '全文检索全部本地聊天记录、任务书、35 页评审、100 篇顶会与 PDF/PPT 原件',
    icon: Search,
  },
  {
    id: 'lab',
    label: '工程实战',
    shortLabel: '实战',
    title: '第 1 周 10 页 PPT 逐图精讲、4 仓 Diff、10 类故障测试与 5 轮盲测台',
    icon: Cpu,
  },
];

function readUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view') || '';
  let view: WorkspaceView = 'framework';
  let labSub: LabSubView = 'slides';

  if (
    rawView === 'framework' ||
    rawView === 'knowledge' ||
    rawView === 'formulas' ||
    rawView === 'cram' ||
    rawView === 'problems' ||
    rawView === 'mockbank' ||
    rawView === 'reader' ||
    rawView === 'lab'
  ) {
    view = rawView;
  } else if (LEGACY_LAB_VIEWS.includes(rawView as LabSubView)) {
    view = 'lab';
    labSub = rawView as LabSubView;
  }

  const rawLabTab = params.get('lab');
  if (rawLabTab && LEGACY_LAB_VIEWS.includes(rawLabTab as LabSubView)) {
    labSub = rawLabTab as LabSubView;
  }

  const rawCramCat = params.get('cat');
  const cramCat: 'all' | CramCategoryId =
    rawCramCat === 'instructor' ||
    rawCramCat === 'formulas' ||
    rawCramCat === 'units' ||
    rawCramCat === 'corollaries' ||
    rawCramCat === 'conclusions' ||
    rawCramCat === 'templates' ||
    rawCramCat === 'playbooks'
      ? rawCramCat
      : 'all';

  const chapter = params.get('chapter') || 'all';
  const card = params.get('card') || '';
  const problem = params.get('problem') || '';
  const rawMode = params.get('mode');
  const mode: 'practice' | 'guided' | 'blind' =
    rawMode === 'practice' || rawMode === 'blind' ? rawMode : 'guided';
  const rawTopic = params.get('topic') || '';
  const spec = params.get('spec') || '';
  const rawSub = params.get('sub');
  const formulasSub: FormulasSubTab = rawSub === 'formulas' ? 'formulas' : 'topics';
  const rawTab = params.get('tab');
  const readerTab: 'search' | 'ppt' | 'notesPdf' | 'materials' | 'notes' | undefined =
    rawTab === 'search' ||
    rawTab === 'ppt' ||
    rawTab === 'notesPdf' ||
    rawTab === 'materials' ||
    rawTab === 'notes'
      ? rawTab
      : undefined;
  const mockTab:
    | 'paper'
    | 'teacher'
    | 'exam100'
    | 'custom'
    | 'srs'
    | 'wrong'
    | 'bookmark'
    | 'browse'
    | undefined =
    rawTab === 'paper' ||
    rawTab === 'teacher' ||
    rawTab === 'exam100' ||
    rawTab === 'custom' ||
    rawTab === 'srs' ||
    rawTab === 'wrong' ||
    rawTab === 'bookmark' ||
    rawTab === 'browse'
      ? rawTab
      : undefined;

  return { view, labSub, chapter, card, problem, mode, rawTopic, spec, formulasSub, cramCat, readerTab, mockTab };
}

function loadUserState(): UserAnnotationState {
  const empty: UserAnnotationState = {
    checkedIds: {},
    customNotes: {},
    solvedProblems: {},
    problemDrafts: {},
    problemMcqPicks: {},
    problemRatings: {},
    problemAttempts: {},
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<UserAnnotationState>;
    return {
      checkedIds: parsed.checkedIds ?? {},
      customNotes: parsed.customNotes ?? {},
      solvedProblems: parsed.solvedProblems ?? {},
      problemDrafts: parsed.problemDrafts ?? {},
      problemMcqPicks: parsed.problemMcqPicks ?? {},
      problemRatings: parsed.problemRatings ?? {},
      problemAttempts: parsed.problemAttempts ?? {},
    };
  } catch {
    return empty;
  }
}

function loadMockPracticeState(): MockPracticeState {
  const empty: MockPracticeState = {
    doneKeys: {},
    bookmarkedKeys: {},
    selectedOptions: {},
    submittedKeys: {},
    selfNotes: {},
    selfRatings: {},
    attemptHistory: {},
    paperRounds: {},
    paperSubmissions: [],
  };
  try {
    const raw = window.localStorage.getItem(MOCK_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<MockPracticeState>;
    return {
      doneKeys: parsed.doneKeys ?? {},
      bookmarkedKeys: parsed.bookmarkedKeys ?? {},
      selectedOptions: parsed.selectedOptions ?? {},
      submittedKeys: parsed.submittedKeys ?? {},
      selfNotes: parsed.selfNotes ?? {},
      selfRatings: parsed.selfRatings ?? {},
      attemptHistory: parsed.attemptHistory ?? {},
      paperRounds: parsed.paperRounds ?? {},
      paperSubmissions: Array.isArray(parsed.paperSubmissions) ? parsed.paperSubmissions : [],
    };
  } catch {
    return empty;
  }
}

export default function App() {
  const initialParams = useMemo(() => readUrlParams(), []);

  // Theme engine (4 themes, Beijing time auto-schedule — active even on VaultLockScreen!)
  const [themeState, setThemeState] = useState<EffectiveThemeResult>(() => loadEffectiveTheme());
  const theme = themeState.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', THEME_META[theme].themeColor);
  }, [theme]);

  useEffect(() => {
    const sync = () => setThemeState(loadEffectiveTheme());
    const id = window.setInterval(sync, 60_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    setThemeState((prev) => cycleThemeManually(prev.theme));
  }, []);

  // Private Vault Auth & Decrypted Data State
  const [authStatus, setAuthStatus] = useState<'checking' | 'locked' | 'loading' | 'unlocked'>('checking');
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [studyBundle, setStudyBundle] = useState<DecryptedStudyBundle | null>(null);
  const [corpusBundle, setCorpusBundle] = useState<DecryptedCorpusBundle | null>(null);
  const [corpusLoading, setCorpusLoading] = useState(false);
  const [corpusError, setCorpusError] = useState<string | null>(null);

  const hydrateUnlockedVault = useCallback(async (_header?: VaultHeader) => {
    setAuthStatus('loading');
    setVaultError(null);
    try {
      const [study, qa] = await Promise.all([
        fetchEncryptedJson<DecryptedStudyBundle>('vault/study-bundle.enc'),
        fetchEncryptedJson<DecryptedQaBundle>('vault/qa-bundle.enc'),
      ]);
      setDecryptedStudyBundle(study);
      setDecryptedQaBundle(qa);
      setStudyBundle(study);
      setAuthStatus('unlocked');

      // Eagerly decrypt corpus in background right after unlock so search & context drawer are instant
      setCorpusLoading(true);
      setCorpusError(null);
      try {
        const corp = await fetchEncryptedJson<DecryptedCorpusBundle>('vault/corpus-bundle.enc');
        setDecryptedCorpusBundle(corp);
        setCorpusBundle(corp);
      } catch (cerr) {
        setCorpusError(cerr instanceof Error ? cerr.message : '语料解密失败');
      } finally {
        setCorpusLoading(false);
      }
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : '加密学习库解密失败');
      setAuthStatus('locked');
    }
  }, []);

  useEffect(() => {
    let active = true;
    void tryAutoUnlockVault().then((hdr) => {
      if (!active) return;
      if (hdr) {
        void hydrateUnlockedVault(hdr);
      } else {
        setAuthStatus('locked');
      }
    });
    return () => {
      active = false;
    };
  }, [hydrateUnlockedVault]);

  const handleLockVault = useCallback(() => {
    lockVault();
    clearVaultRuntimeStore();
    setStudyBundle(null);
    setCorpusBundle(null);
    setAuthStatus('locked');
  }, []);

  const retryLoadCorpus = useCallback(async () => {
    setCorpusLoading(true);
    setCorpusError(null);
    try {
      const corp = await fetchEncryptedJson<DecryptedCorpusBundle>('vault/corpus-bundle.enc');
      setDecryptedCorpusBundle(corp);
      setCorpusBundle(corp);
    } catch (err) {
      setCorpusError(err instanceof Error ? err.message : '语料解密失败');
    } finally {
      setCorpusLoading(false);
    }
  }, []);

  // Workspace view & navigation state
  const [activeView, setActiveView] = useState<WorkspaceView>(initialParams.view);
  const [labSubView, setLabSubView] = useState<LabSubView>(initialParams.labSub);
  const [selectedChapter, setSelectedChapter] = useState<string>(initialParams.chapter);
  const [selectedCardId, setSelectedCardId] = useState<string>(initialParams.card);
  const [selectedProblemId, setSelectedProblemId] = useState<string>(initialParams.problem);
  const [studyMode, setStudyMode] = useState<'practice' | 'guided' | 'blind'>(initialParams.mode);
  const [focusedTopicId, setFocusedTopicId] = useState<string | null>(initialParams.rawTopic || null);
  const [mindMapReturnId, setMindMapReturnId] = useState<string | undefined>(undefined);
  const [mindMapReturnNonce, setMindMapReturnNonce] = useState<number>(0);
  const [formulasSubTab, setFormulasSubTab] = useState<FormulasSubTab>(initialParams.formulasSub);
  const [selectedSpecialTopicId, setSelectedSpecialTopicId] = useState<string>(initialParams.spec);
  const [cramCategory, setCramCategory] = useState<'all' | CramCategoryId>(initialParams.cramCat);

  const [readerSeedQuery, setReaderSeedQuery] = useState<string>('');
  const [readerSeedSubTab, setReaderSeedSubTab] = useState<
    'search' | 'ppt' | 'notesPdf' | 'materials' | 'notes' | undefined
  >(initialParams.readerTab);
  const [readerSeedDoc, setReaderSeedDoc] = useState<string | undefined>(undefined);
  const [readerFocusNonce, setReaderFocusNonce] = useState<number>(0);

  const [mockSeedChapter, setMockSeedChapter] = useState<string | undefined>(undefined);
  const [mockSeedPaperId, setMockSeedPaperId] = useState<number | undefined>(undefined);
  const [mockSeedQuestionIdx, setMockSeedQuestionIdx] = useState<number | undefined>(undefined);
  const [mockSeedTab, setMockSeedTab] = useState<
    'paper' | 'teacher' | 'exam100' | 'custom' | 'srs' | 'wrong' | 'bookmark' | 'browse' | undefined
  >(initialParams.mockTab);
  const [mockJumpNonce, setMockJumpNonce] = useState<number>(0);
  const [externalDrill, setExternalDrill] = useState<{
    nonce: number;
    title: string;
    questionIds: string[];
  } | null>(null);
  const [mobileQuizFocus, setMobileQuizFocus] = useState<boolean>(false);

  const [drawerTarget, setDrawerTarget] = useState<ContextDrawerTarget | null>(null);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [scrolled, setScrolled] = useState<boolean>(false);
  const [globalToast, setGlobalToast] = useState<string | null>(null);
  const [swWaitingWorker, setSwWaitingWorker] = useState<ServiceWorker | null>(null);
  const [inWeChat] = useState<boolean>(() => isWeChatBrowser());
  const [wechatDismissed, setWechatDismissed] = useState<boolean>(false);

  const [userState, setUserState] = useState<UserAnnotationState>(loadUserState);
  const [mockPractice, setMockPractice] = useState<MockPracticeState>(loadMockPracticeState);
  const [srsState, setSrsState] = useState<SrsStateMap>(loadSrsState);
  const [cramState, setCramState] = useState<CramProgressState>(loadCramProgress);
  const [resumeState, setResumeState] = useState<ResumeState>(loadResumeState);
  const [backupMeta, setBackupMeta] = useState<BackupMetaState>(loadBackupMeta);
  const [examDate, setExamDate] = useState<string>(loadExamDate);

  const flashToast = useCallback((msg: string) => {
    setGlobalToast(msg);
    window.setTimeout(() => setGlobalToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  // Seed default card/problem/topic once studyBundle decrypts
  useEffect(() => {
    if (!studyBundle) return;
    setSelectedCardId((prev) => prev || studyBundle.studyIndex.cardIndex[0]?.id || '');
    setSelectedProblemId((prev) => prev || studyBundle.studyIndex.problemIndex[0]?.id || '');
    setSelectedSpecialTopicId((prev) => prev || studyBundle.specialTopics[0]?.id || '');
    if (focusedTopicId && !studyBundle.mindMapHotspotById[focusedTopicId]) {
      setFocusedTopicId(null);
    }
  }, [studyBundle, focusedTopicId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch {
      // ignore
    }
  }, [userState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(mockPractice));
    } catch {
      // ignore
    }
  }, [mockPractice]);

  useEffect(() => {
    saveSrsState(srsState);
  }, [srsState]);

  useEffect(() => {
    saveCramProgress(cramState);
  }, [cramState]);

  useEffect(() => {
    saveBackupMeta(backupMeta);
  }, [backupMeta]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onSw = (e: Event) => {
      const detail = (e as CustomEvent<{ worker?: ServiceWorker }>).detail;
      if (detail?.worker) setSwWaitingWorker(detail.worker);
    };
    window.addEventListener('feichu-sw-update', onSw);
    return () => window.removeEventListener('feichu-sw-update', onSw);
  }, []);

  // Global keyboard shortcuts (Ctrl+K, ?)
  useEffect(() => {
    if (authStatus !== 'unlocked') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authStatus]);

  // Keep URL query synchronized cleanly
  useEffect(() => {
    if (authStatus !== 'unlocked') return;
    const params = new URLSearchParams();
    params.set('view', activeView);
    if (activeView === 'lab') params.set('lab', labSubView);
    if (activeView === 'knowledge' && selectedCardId) params.set('card', selectedCardId);
    if (activeView === 'problems' && selectedProblemId) params.set('problem', selectedProblemId);
    if (activeView === 'formulas') {
      params.set('sub', formulasSubTab);
      if (selectedSpecialTopicId) params.set('spec', selectedSpecialTopicId);
    }
    if (activeView === 'cram' && cramCategory !== 'all') params.set('cat', cramCategory);
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [
    authStatus,
    activeView,
    labSubView,
    selectedCardId,
    selectedProblemId,
    formulasSubTab,
    selectedSpecialTopicId,
    cramCategory,
  ]);

  const bumpActivity = useCallback(() => {
    setBackupMeta((prev) => ({
      ...prev,
      firstActivityAt: prev.firstActivityAt ?? Date.now(),
      answersSinceBackup: prev.answersSinceBackup + 1,
    }));
  }, []);

  const updateResume = useCallback((patch: Partial<ResumeState>) => {
    setResumeState((prev) => {
      const next: ResumeState = { ...prev, ...patch, updatedAt: Date.now() };
      saveResumeState(next);
      return next;
    });
  }, []);

  // User annotation & problem handlers
  const handleToggleChecked = useCallback(
    (key: string) => {
      setUserState((prev) => ({
        ...prev,
        checkedIds: { ...prev.checkedIds, [key]: !prev.checkedIds[key] },
      }));
      bumpActivity();
    },
    [bumpActivity],
  );

  const handleUpdateCustomNote = useCallback((key: string, note: string) => {
    setUserState((prev) => ({
      ...prev,
      customNotes: { ...prev.customNotes, [key]: note },
    }));
  }, []);

  const handleToggleSolved = useCallback(
    (pid: string) => {
      setUserState((prev) => ({
        ...prev,
        solvedProblems: { ...prev.solvedProblems, [pid]: !prev.solvedProblems[pid] },
      }));
      bumpActivity();
    },
    [bumpActivity],
  );

  const handlePracticeMcqPick = useCallback(
    (pid: string, label: string, isCorrect: boolean) => {
      const rec: ProblemAttemptRecord = { ts: Date.now(), selected: label, isCorrect };
      setUserState((prev) => ({
        ...prev,
        problemMcqPicks: { ...prev.problemMcqPicks, [pid]: label },
        solvedProblems: isCorrect ? { ...prev.solvedProblems, [pid]: true } : prev.solvedProblems,
        problemAttempts: {
          ...prev.problemAttempts,
          [pid]: [rec, ...(prev.problemAttempts[pid] ?? [])].slice(0, 20),
        },
      }));
      bumpActivity();
    },
    [bumpActivity],
  );

  const handlePracticeDraftChange = useCallback((pid: string, draft: string) => {
    setUserState((prev) => ({
      ...prev,
      problemDrafts: { ...prev.problemDrafts, [pid]: draft },
    }));
  }, []);

  const handlePracticeRate = useCallback(
    (pid: string, rating: 'mastered' | 'fuzzy' | 'missed') => {
      const rec: ProblemAttemptRecord = { ts: Date.now(), selfRating: rating };
      setUserState((prev) => ({
        ...prev,
        problemRatings: { ...prev.problemRatings, [pid]: rating },
        solvedProblems:
          rating === 'mastered' ? { ...prev.solvedProblems, [pid]: true } : prev.solvedProblems,
        problemAttempts: {
          ...prev.problemAttempts,
          [pid]: [rec, ...(prev.problemAttempts[pid] ?? [])].slice(0, 20),
        },
      }));
      bumpActivity();
    },
    [bumpActivity],
  );

  const handlePracticeReset = useCallback((pid: string) => {
    setUserState((prev) => {
      const nextPicks = { ...prev.problemMcqPicks };
      delete nextPicks[pid];
      const nextRatings = { ...prev.problemRatings };
      delete nextRatings[pid];
      return {
        ...prev,
        problemMcqPicks: nextPicks,
        problemRatings: nextRatings,
      };
    });
  }, []);

  // Cram handlers
  const handleToggleCramMemorized = useCallback(
    (id: string) => {
      setCramState((prev) => ({
        ...prev,
        memorizedIds: { ...prev.memorizedIds, [id]: !prev.memorizedIds[id] },
      }));
      bumpActivity();
    },
    [bumpActivity],
  );

  const handleToggleCramStarred = useCallback((id: string) => {
    setCramState((prev) => ({
      ...prev,
      starredIds: { ...prev.starredIds, [id]: !prev.starredIds[id] },
    }));
  }, []);

  const handleResetCramProgress = useCallback(() => {
    setCramState((prev) => ({ ...prev, memorizedIds: {} }));
  }, []);

  // Mock bank handlers
  const handleTrackQuizProgress = useCallback(
    (paperId: number, paperTitle: string, questionIdx: number) => {
      updateResume({
        lastView: 'mockbank',
        paperId,
        paperTitle,
        questionIdx,
        paperUpdatedAt: Date.now(),
      });
    },
    [updateResume],
  );

  const handleToggleMockDone = useCallback((dedupeKey: string) => {
    setMockPractice((prev) => ({
      ...prev,
      doneKeys: { ...prev.doneKeys, [dedupeKey]: !prev.doneKeys[dedupeKey] },
    }));
  }, []);

  const handleToggleMockBookmark = useCallback((dedupeKey: string) => {
    setMockPractice((prev) => ({
      ...prev,
      bookmarkedKeys: { ...prev.bookmarkedKeys, [dedupeKey]: !prev.bookmarkedKeys[dedupeKey] },
    }));
  }, []);

  const handleRecordOptionSelect = useCallback(
    (
      dedupeKey: string,
      optionKey: string,
      isMulti: boolean,
      instantGrade: boolean,
      answerKeys: string[] | undefined,
      round: number,
      allowOverwrite = false,
    ) => {
      if (mockPractice.submittedKeys[dedupeKey] && !allowOverwrite) return;
      const curNow =
        mockPractice.submittedKeys[dedupeKey] && allowOverwrite
          ? []
          : (mockPractice.selectedOptions[dedupeKey] ?? []);
      const nextNow = isMulti
        ? curNow.includes(optionKey)
          ? curNow.filter((k) => k !== optionKey)
          : [...curNow, optionKey].sort()
        : [optionKey];
      const srsGrade =
        !isMulti && instantGrade && answerKeys && answerKeys.length > 0
          ? [...nextNow].sort().join('') === [...answerKeys].sort().join('')
          : undefined;

      setMockPractice((prev) => {
        if (prev.submittedKeys[dedupeKey] && !allowOverwrite) return prev;
        const cur =
          prev.submittedKeys[dedupeKey] && allowOverwrite
            ? []
            : (prev.selectedOptions[dedupeKey] ?? []);
        const next = isMulti
          ? cur.includes(optionKey)
            ? cur.filter((k) => k !== optionKey)
            : [...cur, optionKey].sort()
          : [optionKey];

        if (!isMulti && instantGrade) {
          const ok =
            answerKeys && answerKeys.length > 0
              ? [...next].sort().join('') === [...answerKeys].sort().join('')
              : undefined;
          const rec: MockAttemptRecord = {
            ts: Date.now(),
            mode: 'instant',
            round,
            selected: next,
            isCorrect: ok,
          };
          return {
            ...prev,
            selectedOptions: { ...prev.selectedOptions, [dedupeKey]: next },
            submittedKeys: { ...prev.submittedKeys, [dedupeKey]: true },
            doneKeys: { ...prev.doneKeys, [dedupeKey]: true },
            attemptHistory: {
              ...prev.attemptHistory,
              [dedupeKey]: [rec, ...(prev.attemptHistory[dedupeKey] ?? [])].slice(0, 30),
            },
          };
        }
        return {
          ...prev,
          selectedOptions: { ...prev.selectedOptions, [dedupeKey]: next },
          submittedKeys: { ...prev.submittedKeys, [dedupeKey]: false },
        };
      });
      if (srsGrade !== undefined) {
        setSrsState((prev) => applySrsOutcome(prev, dedupeKey, srsGrade));
      }
      bumpActivity();
    },
    [bumpActivity, mockPractice.selectedOptions, mockPractice.submittedKeys],
  );

  const handleSubmitMultiOption = useCallback(
    (
      dedupeKey: string,
      answerKeys: string[] | undefined,
      round: number,
      allowOverwrite = false,
    ) => {
      if (mockPractice.submittedKeys[dedupeKey] && !allowOverwrite) return;
      const selNow = mockPractice.selectedOptions[dedupeKey] ?? [];
      if (selNow.length === 0) return;
      const srsGrade =
        answerKeys && answerKeys.length > 0
          ? [...selNow].sort().join('') === [...answerKeys].sort().join('')
          : undefined;

      setMockPractice((prev) => {
        if (prev.submittedKeys[dedupeKey] && !allowOverwrite) return prev;
        const sel = prev.selectedOptions[dedupeKey] ?? [];
        if (sel.length === 0) return prev;
        const ok =
          answerKeys && answerKeys.length > 0
            ? [...sel].sort().join('') === [...answerKeys].sort().join('')
            : undefined;
        const rec: MockAttemptRecord = {
          ts: Date.now(),
          mode: 'instant',
          round,
          selected: sel,
          isCorrect: ok,
        };
        return {
          ...prev,
          submittedKeys: { ...prev.submittedKeys, [dedupeKey]: true },
          doneKeys: { ...prev.doneKeys, [dedupeKey]: true },
          attemptHistory: {
            ...prev.attemptHistory,
            [dedupeKey]: [rec, ...(prev.attemptHistory[dedupeKey] ?? [])].slice(0, 30),
          },
        };
      });
      if (srsGrade !== undefined) {
        setSrsState((prev) => applySrsOutcome(prev, dedupeKey, srsGrade));
      }
      bumpActivity();
    },
    [bumpActivity, mockPractice.selectedOptions, mockPractice.submittedKeys],
  );

  const handleRecordSubjective = useCallback(
    (
      dedupeKey: string,
      rating: 'mastered' | 'fuzzy' | 'missed',
      mode: 'exam' | 'instant',
      round: number,
    ) => {
      setMockPractice((prev) => {
        const noteText = prev.selfNotes[dedupeKey]?.trim();
        const rec: MockAttemptRecord = {
          ts: Date.now(),
          mode,
          round,
          selfRating: rating,
          note: noteText ? noteText.slice(0, 80) : undefined,
        };
        return {
          ...prev,
          selfRatings: { ...prev.selfRatings, [dedupeKey]: rating },
          submittedKeys: { ...prev.submittedKeys, [dedupeKey]: true },
          doneKeys: { ...prev.doneKeys, [dedupeKey]: true },
          attemptHistory: {
            ...prev.attemptHistory,
            [dedupeKey]: [rec, ...(prev.attemptHistory[dedupeKey] ?? [])].slice(0, 30),
          },
        };
      });
      if (rating === 'missed') {
        setSrsState((prev) => applySrsOutcome(prev, dedupeKey, false));
      } else if (rating === 'mastered') {
        setSrsState((prev) => applySrsOutcome(prev, dedupeKey, true));
      }
      bumpActivity();
    },
    [bumpActivity],
  );

  const handleMarkSubjectiveDone = useCallback((dedupeKey: string) => {
    setMockPractice((prev) => ({
      ...prev,
      doneKeys: { ...prev.doneKeys, [dedupeKey]: true },
      submittedKeys: { ...prev.submittedKeys, [dedupeKey]: true },
    }));
  }, []);

  const handleResetQuestionRound = useCallback((dedupeKey: string) => {
    setMockPractice((prev) => {
      const nextSel = { ...prev.selectedOptions };
      const nextSub = { ...prev.submittedKeys };
      const nextRate = { ...prev.selfRatings };
      const nextDone = { ...prev.doneKeys };
      delete nextSel[dedupeKey];
      delete nextSub[dedupeKey];
      delete nextRate[dedupeKey];
      delete nextDone[dedupeKey];
      return {
        ...prev,
        selectedOptions: nextSel,
        submittedKeys: nextSub,
        selfRatings: nextRate,
        doneKeys: nextDone,
      };
    });
  }, []);

  const handleSubmitExamRound = useCallback(
    (
      paperId: number,
      paperTitle: string,
      round: number,
      questions: MockQuestion[],
    ): MockPaperSubmission => {
      const now = Date.now();
      let answeredCount = 0;
      let objectiveCorrect = 0;
      let objectiveTotal = 0;
      let subjectiveMastered = 0;
      let subjectiveRated = 0;
      let subjectiveTotal = 0;
      const wrongQuestionIds: string[] = [];
      const answersSnapshot: Record<string, string[]> = {};
      const srsBatch: Array<{ key: string; ok: boolean }> = [];

      for (const q of questions) {
        const sel = mockPractice.selectedOptions[q.dedupeKey] ?? [];
        const note = mockPractice.selfNotes[q.dedupeKey]?.trim() ?? '';
        const rating = mockPractice.selfRatings[q.dedupeKey];
        const hasObj = Boolean(q.answerKeys && q.answerKeys.length > 0);
        if (hasObj) {
          objectiveTotal += 1;
          if (sel.length > 0) {
            answeredCount += 1;
            answersSnapshot[q.id] = sel;
            const ok = [...sel].sort().join('') === [...(q.answerKeys ?? [])].sort().join('');
            srsBatch.push({ key: q.dedupeKey, ok });
            if (ok) objectiveCorrect += 1;
            else wrongQuestionIds.push(q.id);
          } else {
            wrongQuestionIds.push(q.id);
          }
        } else {
          subjectiveTotal += 1;
          if (rating || note.length > 0 || mockPractice.doneKeys[q.dedupeKey]) answeredCount += 1;
          if (rating) subjectiveRated += 1;
          if (rating === 'mastered') subjectiveMastered += 1;
          else if (rating === 'missed') wrongQuestionIds.push(q.id);
        }
      }

      const denom =
        objectiveTotal > 0
          ? objectiveTotal + subjectiveRated
          : Math.max(1, subjectiveRated > 0 ? subjectiveRated : subjectiveTotal);
      const numer = objectiveTotal > 0 ? objectiveCorrect + subjectiveMastered : subjectiveMastered;
      const accuracyPct = Math.round((numer / denom) * 100);

      const submission: MockPaperSubmission = {
        id: `sub-${paperId}-r${round}-${now}`,
        paperId,
        paperTitle,
        round,
        ts: now,
        answeredCount,
        totalQuestions: questions.length,
        objectiveCorrect,
        objectiveTotal,
        subjectiveMastered,
        subjectiveRated,
        subjectiveTotal,
        accuracyPct,
        wrongQuestionIds,
        answersSnapshot,
      };

      setMockPractice((prev) => {
        const nextSub = { ...prev.submittedKeys };
        const nextDone = { ...prev.doneKeys };
        const nextHist = { ...prev.attemptHistory };
        for (const q of questions) {
          const sel = prev.selectedOptions[q.dedupeKey] ?? [];
          const hasObj = Boolean(q.answerKeys && q.answerKeys.length > 0);
          if (hasObj && sel.length > 0) {
            const already = Boolean(prev.submittedKeys[q.dedupeKey]);
            nextSub[q.dedupeKey] = true;
            nextDone[q.dedupeKey] = true;
            if (!already) {
              const ok = [...sel].sort().join('') === [...(q.answerKeys ?? [])].sort().join('');
              const rec: MockAttemptRecord = {
                ts: now,
                mode: 'exam',
                round,
                selected: sel,
                isCorrect: ok,
              };
              nextHist[q.dedupeKey] = [rec, ...(nextHist[q.dedupeKey] ?? [])].slice(0, 30);
            }
          }
        }
        return {
          ...prev,
          submittedKeys: nextSub,
          doneKeys: nextDone,
          attemptHistory: nextHist,
          paperSubmissions: [submission, ...prev.paperSubmissions].slice(0, 80),
        };
      });

      if (srsBatch.length > 0) {
        setSrsState((prev) => {
          let cur = prev;
          for (const item of srsBatch) {
            cur = applySrsOutcome(cur, item.key, item.ok, now);
          }
          return cur;
        });
      }
      bumpActivity();
      return submission;
    },
    [mockPractice, bumpActivity],
  );

  const handleStartNewRound = useCallback((paperId: number, dedupeKeys: string[]) => {
    setMockPractice((prev) => {
      const nextSel = { ...prev.selectedOptions };
      const nextSub = { ...prev.submittedKeys };
      const nextRate = { ...prev.selfRatings };
      const nextDone = { ...prev.doneKeys };
      dedupeKeys.forEach((k) => {
        delete nextSel[k];
        delete nextSub[k];
        delete nextRate[k];
        delete nextDone[k];
      });
      return {
        ...prev,
        selectedOptions: nextSel,
        submittedKeys: nextSub,
        selfRatings: nextRate,
        doneKeys: nextDone,
        paperRounds: { ...prev.paperRounds, [paperId]: (prev.paperRounds[paperId] ?? 1) + 1 },
      };
    });
  }, []);

  const handleUpdateMockSelfNote = useCallback((dedupeKey: string, note: string) => {
    setMockPractice((prev) => ({
      ...prev,
      selfNotes: { ...prev.selfNotes, [dedupeKey]: note },
    }));
  }, []);

  // Backup, Import & Markdown Notes Export
  const handleExportUnifiedBackup = useCallback(() => {
    const payload = {
      app: 'feichu-study-studio',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      practiceState: mockPractice,
      userState,
      srsState,
      cramState,
      examDate,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `feichu-study-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMeta((prev) => ({
      ...prev,
      lastBackupAt: Date.now(),
      answersSinceBackup: 0,
      dismissedUntil: null,
    }));
    flashToast('已导出飞触学习个人进度统一备份 (.json)');
  }, [mockPractice, userState, srsState, cramState, examDate, flashToast]);

  const handleImportUnifiedBackup = useCallback(
    (rawText: string): { ok: boolean; message: string } => {
      const res = validateBackupJson(rawText);
      if (!res.ok) {
        flashToast(res.error);
        return { ok: false, message: res.error };
      }
      if (res.data.practiceState) setMockPractice(res.data.practiceState);
      if (res.data.userState) setUserState((prev) => ({ ...prev, ...res.data.userState }));
      if (res.data.srsState) setSrsState(res.data.srsState);
      if (res.data.cramState) setCramState(res.data.cramState);
      if (res.data.examDate !== undefined) {
        const nextDate = res.data.examDate ?? '';
        setExamDate(nextDate);
        saveExamDate(nextDate);
      }
      const message = '已恢复飞触学习个人进度与笔记备份';
      flashToast(message);
      return { ok: true, message };
    },
    [flashToast],
  );

  const buildNotesOutput = useCallback(async () => {
    const { buildPersonalNotesMarkdown } = await import('./utils/notesExport');
    const studyData: StudyData | undefined = studyBundle?.studyData;
    const mockDataset: MockExamDataset | undefined = studyBundle?.mockExamDataset;
    const wrongQuestions = (mockDataset?.questions ?? []).filter((q) => {
      if (mockPractice.selfRatings[q.dedupeKey] === 'missed') return true;
      const latest = mockPractice.attemptHistory[q.dedupeKey]?.[0];
      return Boolean(latest && (latest.isCorrect === false || latest.selfRating === 'missed'));
    });
    return buildPersonalNotesMarkdown({
      chapters: studyData?.chapters ?? [],
      cards: studyData?.knowledgeCards ?? [],
      problems: studyData?.problems ?? [],
      userState,
      wrongQuestions,
    });
  }, [studyBundle, mockPractice, userState]);

  const handleExportNotesMd = useCallback(async () => {
    const { downloadMarkdownFile } = await import('./utils/notesExport');
    const { markdown } = await buildNotesOutput();
    downloadMarkdownFile(`feichu-study-notes-${new Date().toISOString().slice(0, 10)}.md`, markdown);
    flashToast('已导出飞触学习个人笔记 (.md)');
  }, [buildNotesOutput, flashToast]);

  const handlePrintNotes = useCallback(async () => {
    const { openPrintableNotesWindow } = await import('./utils/notesExport');
    const { markdown } = await buildNotesOutput();
    openPrintableNotesWindow(markdown);
  }, [buildNotesOutput]);

  // Cross-view jumps
  const handleJumpToCard = useCallback(
    (cardId: string) => {
      const c = studyBundle?.studyIndex.cardIndex.find((x) => x.id === cardId);
      setSelectedChapter(c?.chapterId ?? 'all');
      setSelectedCardId(cardId);
      setFocusedTopicId(null);
      setActiveView('knowledge');
      if (c) {
        updateResume({
          lastView: 'knowledge',
          knowledgeCardId: c.id,
          knowledgeCardTitle: c.title,
          knowledgeCardUpdatedAt: Date.now(),
        });
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [studyBundle, updateResume],
  );

  const handleJumpToProblem = useCallback(
    (problemId: string) => {
      const p = studyBundle?.studyIndex.problemIndex.find((x) => x.id === problemId);
      setSelectedChapter(p?.chapterId ?? 'all');
      setSelectedProblemId(problemId);
      setActiveView('problems');
      if (p) {
        updateResume({
          lastView: 'problems',
          problemId: p.id,
          problemTitle: p.title,
          problemUpdatedAt: Date.now(),
        });
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [studyBundle, updateResume],
  );

  const handleJumpToChapterCards = useCallback(
    (chapterId: string) => {
      const first = studyBundle?.studyIndex.cardIndex.find((c) => c.chapterId === chapterId);
      setSelectedChapter(chapterId);
      if (first) setSelectedCardId(first.id);
      setFocusedTopicId(null);
      setActiveView('knowledge');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [studyBundle],
  );

  const handleJumpToChapterProblems = useCallback(
    (chapterId: string) => {
      const first = studyBundle?.studyIndex.problemIndex.find((p) => p.chapterId === chapterId);
      setSelectedChapter(chapterId);
      if (first) setSelectedProblemId(first.id);
      setActiveView('problems');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [studyBundle],
  );

  const handleJumpToChapterQuiz = useCallback((chapterId: string) => {
    setExternalDrill(null);
    setMockSeedChapter(chapterId);
    setMockSeedPaperId(undefined);
    setMockSeedQuestionIdx(undefined);
    setMockSeedTab('custom');
    setMockJumpNonce((n) => n + 1);
    setActiveView('mockbank');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToPaper = useCallback((paperId: number, questionIdx?: number) => {
    setExternalDrill(null);
    setMockSeedChapter(undefined);
    setMockSeedPaperId(paperId);
    setMockSeedQuestionIdx(questionIdx);
    setMockSeedTab('paper');
    setMockJumpNonce((n) => n + 1);
    setActiveView('mockbank');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToSrsReview = useCallback(() => {
    setExternalDrill(null);
    setMockSeedTab('srs');
    setMockJumpNonce((n) => n + 1);
    setActiveView('mockbank');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToTeacherPicked = useCallback(() => {
    setExternalDrill(null);
    setMockSeedTab('teacher');
    setMockJumpNonce((n) => n + 1);
    setActiveView('mockbank');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToReaderDoc = useCallback((docFile: string, isPpt: boolean) => {
    setReaderSeedDoc(docFile);
    setReaderSeedSubTab(isPpt ? 'ppt' : 'search');
    setReaderSeedQuery('');
    setActiveView('reader');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToReaderQuery = useCallback((q: string) => {
    setReaderSeedDoc('all');
    setReaderSeedSubTab('search');
    setReaderSeedQuery(q);
    setReaderFocusNonce((n) => n + 1);
    setActiveView('reader');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToMaterials = useCallback(() => {
    setReaderSeedSubTab('materials');
    setActiveView('reader');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenFormulasView = useCallback((sub: FormulasSubTab, topicId?: string) => {
    setFormulasSubTab(sub);
    if (topicId) setSelectedSpecialTopicId(topicId);
    setActiveView('formulas');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenCramView = useCallback((cat?: 'all' | CramCategoryId) => {
    setCramCategory(cat ?? 'all');
    setActiveView('cram');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleSelectMindMapNode = useCallback((hotspot: MindMapHotspot) => {
    setSelectedChapter(hotspot.chapterId || 'all');
    setFocusedTopicId(hotspot.id);
    setActiveView('knowledge');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleReturnToMindMap = useCallback((mapId: string) => {
    setMindMapReturnId(mapId);
    setMindMapReturnNonce((n) => n + 1);
    setActiveView('framework');
  }, []);

  const handleOpenContext = useCallback((corpusId: string, highlight?: string) => {
    setDrawerTarget({ kind: 'textbook', corpusId, highlight });
  }, []);

  const handleOpenPptRef = useCallback((docFile: string, slideNum: number, highlight?: string) => {
    setDrawerTarget({ kind: 'ppt', docFile, slideNum, highlight });
  }, []);

  const handleOpenPdf = useCallback((target: Extract<ContextDrawerTarget, { kind: 'pdf' }>) => {
    setDrawerTarget(target);
  }, []);

  const handleLaunchTopicDrill = useCallback(
    (spec: TopicDrillSpec) => {
      const dataset = studyBundle?.mockExamDataset;
      if (!dataset) return;
      let picked: MockQuestion[] = [];
      let title = '专题强化练习';
      if (spec.mode === 'tree_graph_65') {
        picked = dataset.questions.filter((q) => ['ch1', 'ch3', 'ch4'].includes(q.chapterId)).slice(0, 24);
        title = '核心实战专练（标定 + 通信 + 视觉）';
      } else if (spec.mode === 'tree_graph_100') {
        picked = dataset.questions.filter((q) => ['ch1', 'ch2', 'ch3', 'ch4'].includes(q.chapterId)).slice(0, 24);
        title = '纯硬件与视觉实操专练';
      } else {
        const topic = studyBundle?.specialTopics.find((t) => t.id === spec.topicId);
        if (topic) {
          const chSet = new Set(topic.drillRule.chapters);
          let rx: RegExp | null = null;
          try {
            rx = new RegExp(topic.drillRule.pattern, 'i');
          } catch {
            rx = null;
          }
          picked = dataset.questions
            .filter((q) => {
              if (!chSet.has(q.chapterId)) return false;
              if (!rx) return true;
              return rx.test(`${q.stemMarkdown} ${q.answerMarkdown}`);
            })
            .slice(0, topic.drillRule.maxCount);
          if (picked.length === 0) {
            picked = dataset.questions.filter((q) => chSet.has(q.chapterId)).slice(0, topic.drillRule.maxCount);
          }
          title = `专题专练 · ${topic.shortTitle}`;
        }
      }
      if (picked.length === 0) {
        flashToast('当前专题暂无匹配题目');
        return;
      }
      setExternalDrill({ nonce: Date.now(), title, questionIds: picked.map((q) => q.id) });
      setActiveView('mockbank');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [studyBundle, flashToast],
  );

  // Derived metrics
  const solvedCount = useMemo(
    () => Object.values(userState.solvedProblems).filter(Boolean).length,
    [userState.solvedProblems],
  );
  const dueSrsCount = useMemo(() => {
    const now = Date.now();
    return Object.values(srsState).filter((item) => isSrsDue(item, now)).length;
  }, [srsState]);
  const latestRoundAcc =
    mockPractice.paperSubmissions.length > 0
      ? `${mockPractice.paperSubmissions[0].accuracyPct}%`
      : '待测';

  const planMetrics = useMemo(() => {
    const chapters = studyBundle?.studyIndex.chapters ?? [];
    const cards = studyBundle?.studyIndex.cardIndex ?? [];
    const problems = studyBundle?.studyIndex.problemIndex ?? [];
    let weakCount = 0;
    let weakestId = chapters[0]?.id ?? 'ch1';
    let weakestLabel = chapters[0] ? `模块 ${chapters[0].num} ${chapters[0].title}` : '模块 1';
    let minScore = 999;

    for (const ch of chapters) {
      const chCards = cards.filter((c) => c.chapterId === ch.id);
      let aTot = 0;
      let aDone = 0;
      for (const c of chCards) {
        aTot += c.anchorCount;
        for (let i = 0; i < c.anchorCount; i += 1) {
          if (userState.checkedIds[`${c.id}-a-${i}`]) aDone += 1;
        }
      }
      const chProbs = problems.filter((p) => p.chapterId === ch.id);
      const pDone = chProbs.filter((p) => Boolean(userState.solvedProblems[p.id])).length;
      const pct =
        chProbs.length > 0
          ? Math.round(((aTot > 0 ? (aDone / aTot) * 100 : 0) + (pDone / chProbs.length) * 100) / 2)
          : aTot > 0
            ? Math.round((aDone / aTot) * 100)
            : 0;
      if (pct < 80) weakCount += 1;
      if (pct < minScore) {
        minScore = pct;
        weakestId = ch.id;
        weakestLabel = `模块 ${ch.num} ${ch.title}`;
      }
    }
    const totalPapers = studyBundle?.mockExamDataset.papers.length ?? 6;
    const donePapers = new Set(mockPractice.paperSubmissions.map((s) => s.paperId)).size;
    return {
      weakCount,
      weakestId,
      weakestLabel,
      remainingSets: Math.max(0, totalPapers - donePapers),
    };
  }, [studyBundle, userState.checkedIds, userState.solvedProblems, mockPractice.paperSubmissions]);

  const isMac =
    typeof navigator !== 'undefined' &&
    /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

  // Auth Gate Renders
  if (authStatus === 'checking' || authStatus === 'loading') {
    return (
      <div className="vault-gate">
        <main className="vault-gate__main">
          <div className="vault-card">
            <SkeletonCards
              count={3}
              label={authStatus === 'checking' ? '正在检查本地登录会话…' : '正在本地解密飞触学习个人库…'}
            />
          </div>
        </main>
      </div>
    );
  }

  if (authStatus === 'locked' || !studyBundle) {
    return (
      <>
        {vaultError && <ToastNotice message={vaultError} />}
        <VaultLockScreen
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onUnlocked={(hdr) => void hydrateUnlockedVault(hdr)}
        />
      </>
    );
  }

  const STUDY_INDEX = studyBundle.studyIndex;
  const fullStudyData = studyBundle.studyData;
  const mockDataset = studyBundle.mockExamDataset;
  const manifest: MaterialsManifest = studyBundle.materialsManifest;
  const corpus: CorpusRecord[] | null = corpusBundle?.corpus ?? null;
  const pptCorpus: PptCorpusRecord[] | null = corpusBundle?.pptCorpus ?? null;
  const notesCorpus: NotesCorpusRecord[] | null = corpusBundle?.notesCorpus ?? null;

  return (
    <div className={mobileQuizFocus ? 'app-shell app-shell--quiz-focus' : 'app-shell'}>
      <ToastNotice message={globalToast} />

      <a className="skip-link" href="#main-workspace">
        跳至飞触学习工作区
      </a>

      <WeChatNoticeBanner
        visible={inWeChat && !wechatDismissed}
        onDismiss={() => setWechatDismissed(true)}
        onExportBackup={handleExportUnifiedBackup}
      />

      <header className={scrolled ? 'topbar topbar--scrolled' : 'topbar'}>
        <div className="topbar__inner">
          <a
            href="?view=framework"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('framework');
            }}
          >
            <span className="brand__mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
                <rect x="11" y="42" width="16" height="11" fill="currentColor" />
                <path d="M19 42V27M23 23H33" stroke="currentColor" strokeWidth="4.5" />
                <rect x="15" y="19" width="8" height="8" stroke="currentColor" strokeWidth="4.5" />
                <rect x="33" y="13" width="20" height="20" stroke="currentColor" strokeWidth="4.5" />
                <rect x="40" y="20" width="6" height="6" fill="currentColor" />
                <path d="M33 43H53M33 50H46" stroke="currentColor" strokeWidth="4.5" />
              </svg>
            </span>
            <span className="brand__name">飞触学习</span>
          </a>

          <nav className="primary-tabs" role="tablist" aria-label="飞触学习主视图">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const selected = activeView === item.id;
              return (
                <button
                  key={item.id}
                  id={`tab-${item.id}`}
                  type="button"
                  role="tab"
                  className="primary-tab"
                  aria-selected={selected}
                  aria-controls={`panel-${item.id}`}
                  title={item.title}
                  onClick={() => {
                    if (item.id === 'reader') setReaderSeedSubTab(undefined);
                    setActiveView(item.id);
                  }}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span className="primary-tab__full">{item.label}</span>
                  <span className="primary-tab__short">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className="topbar-search-btn"
              onClick={() => setPaletteOpen(true)}
              aria-label="打开全局快搜与直达（Ctrl+K）"
              title="打开全局快搜与直达（Ctrl/⌘ K）"
            >
              <Search size={15} aria-hidden="true" />
              <span className="topbar-search-btn__label">搜索</span>
              <kbd className="kbd-hint">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            </button>

            {dueSrsCount > 0 && (
              <button
                type="button"
                className="srs-due-pill num"
                onClick={handleJumpToSrsReview}
                title="点击前往今日待复习错题"
              >
                待复习 {dueSrsCount} 题
              </button>
            )}

            <ExamCountdownPopover
              solvedCount={solvedCount}
              totalProblems={STUDY_INDEX.problemIndex.length}
              latestRoundAcc={latestRoundAcc}
              examDate={examDate}
              onChangeExamDate={(d) => {
                setExamDate(d);
                saveExamDate(d);
              }}
              weakChaptersCount={planMetrics.weakCount}
              weakestChapterLabel={planMetrics.weakestLabel}
              remainingSetsCount={planMetrics.remainingSets}
              dueSrsCount={dueSrsCount}
              onJumpToWeakest={() => handleJumpToChapterCards(planMetrics.weakestId)}
              onJumpToProblems={() => setActiveView('problems')}
              onExportNotesMd={() => void handleExportNotesMd()}
              onPrintNotes={() => void handlePrintNotes()}
              onExportBackup={handleExportUnifiedBackup}
            />

            <button
              type="button"
              className="icon-btn topbar-help-btn"
              onClick={() => setShortcutsOpen(true)}
              aria-label="键盘快捷键速查（按 ?）"
              title="键盘快捷键速查（?）"
            >
              <Keyboard size={16} aria-hidden="true" />
            </button>

            {(() => {
              const nextTheme =
                THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length];
              const sch = themeState.scheduled;
              const fullTitle = `当前：${THEME_META[theme].label} · 北京时间 ${sch.timeLabel} · 点击切换至「${THEME_META[nextTheme].short}」`;
              return (
                <button
                  type="button"
                  className="theme-cycle-btn"
                  onClick={handleToggleTheme}
                  aria-label={fullTitle}
                  title={fullTitle}
                >
                  {theme === 'suncoast' ? (
                    <Waves size={16} aria-hidden="true" />
                  ) : theme === 'suncoast-dark' ? (
                    <CloudMoon size={16} aria-hidden="true" />
                  ) : theme === 'light' ? (
                    <Sun size={16} aria-hidden="true" />
                  ) : (
                    <Moon size={16} aria-hidden="true" />
                  )}
                  <span className="theme-cycle-btn__label">{THEME_META[theme].short}</span>
                </button>
              );
            })()}

            <button
              type="button"
              className="icon-btn"
              onClick={handleLockVault}
              aria-label="立即锁定并退出飞触学习"
              title="立即锁定退出（清空内存密钥与本地记住状态）"
            >
              <Lock size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main id="main-workspace" className="workspace">
        <div
          id={`panel-${activeView}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeView}`}
          className="workspace__panel"
        >
          {activeView === 'knowledge' && (
            <header className="page-header" aria-label="知识精读页眉">
              <div className="page-header__main">
                <h1>知识精读与课程笔记</h1>
                <p className="page-header__sub">
                  {STUDY_INDEX.cardIndex.length} 张分模块精读卡，把学长评审、群聊要求、工程实操与深蓝/粤嵌/广工课程逐条对照。
                </p>
              </div>
              <div className="page-header__meta">
                {resumeState.knowledgeCardId && resumeState.knowledgeCardId !== selectedCardId && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => handleJumpToCard(resumeState.knowledgeCardId!)}
                  >
                    继续上次卡片
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => void handleExportNotesMd()}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>导出我的笔记</span>
                </button>
                <span className="badge badge--accent num">
                  {STUDY_INDEX.meta.verifiedQuotesCount} 处原文定位
                </span>
              </div>
            </header>
          )}

          {activeView === 'problems' && (
            <header className="page-header" aria-label="追问精讲页眉">
              <div className="page-header__main">
                <h1>学长追问与难点精讲</h1>
                <p className="page-header__sub">
                  {STUDY_INDEX.problemIndex.length} 道项目核心难点与周四评审追问，支持实战自测、分步精讲与遮挡默答。
                </p>
              </div>
              <div className="page-header__meta">
                <span className="badge badge--accent num">
                  已攻克 {solvedCount} / {STUDY_INDEX.problemIndex.length}
                </span>
              </div>
            </header>
          )}

          {activeView === 'reader' && (
            <header className="page-header" aria-label="全文检索与资料归档页眉">
              <div className="page-header__main">
                <h1>全文检索与加密资料归档</h1>
                <p className="page-header__sub">
                  跨全部本地聊天记录、四周任务书、学长 35 页评审与 100 篇顶会清单、课程学习计划、PPT 与 PDF 手册全文检索，支持站内翻页与解密下载全部 {manifest.totalFiles} 份原件。
                </p>
              </div>
              <div className="page-header__meta">
                <span className="badge badge--accent num">
                  {((corpus?.length ?? 0) + (pptCorpus?.length ?? 0) + (notesCorpus?.length ?? 0)).toLocaleString()}{' '}
                  检索单元 · {manifest.totalFiles} 份原件
                </span>
                <UsageTipPopover
                  summary="支持缩写与同义词检索（例如搜 标定、ESP32、MiniCam、VitTrack、6.1、深蓝、粤嵌、广工）；切到「加密原件档案库」标签可按分类在线预览 PDF 或解密下载任意原始文件。"
                  showRoleLegend={false}
                />
              </div>
            </header>
          )}

          <Suspense fallback={<SkeletonCards count={4} label="正在加载视图模块…" />}>
            {activeView === 'framework' && (
              <KnowledgeFramework
                chapters={STUDY_INDEX.chapters}
                cardIndex={STUDY_INDEX.cardIndex}
                problemIndex={STUDY_INDEX.problemIndex}
                userState={userState}
                mockPractice={mockPractice}
                resumeState={resumeState}
                dueSrsCount={dueSrsCount}
                manifest={manifest}
                initialMindMapId={mindMapReturnId}
                mindMapReturnNonce={mindMapReturnNonce}
                onClearResume={() => {
                  clearResumeState();
                  setResumeState({});
                }}
                onExportNotesMd={() => void handleExportNotesMd()}
                onSwitchView={setActiveView}
                onOpenFormulasView={handleOpenFormulasView}
                onOpenCramView={handleOpenCramView}
                cramMemorizedCount={Object.values(cramState.memorizedIds).filter(Boolean).length}
                cramTotalCount={studyBundle.cramItems.length}
                onLaunchTreeGraph65={() => handleLaunchTopicDrill({ mode: 'tree_graph_65' })}
                onJumpToCard={handleJumpToCard}
                onJumpToProblem={handleJumpToProblem}
                onJumpToChapterCards={handleJumpToChapterCards}
                onJumpToChapterProblems={handleJumpToChapterProblems}
                onJumpToChapterQuiz={handleJumpToChapterQuiz}
                onJumpToPaper={handleJumpToPaper}
                onJumpToSrsReview={handleJumpToSrsReview}
                onJumpToReaderDoc={handleJumpToReaderDoc}
                onJumpToMaterials={handleJumpToMaterials}
                onJumpToTeacherPicked={handleJumpToTeacherPicked}
                onSelectMindMapNode={handleSelectMindMapNode}
                onOpenPptRef={handleOpenPptRef}
                onOpenPdf={handleOpenPdf}
              />
            )}

            {activeView === 'knowledge' && (
              <KnowledgeStudio
                chapters={fullStudyData.chapters}
                cards={fullStudyData.knowledgeCards}
                problems={fullStudyData.problems}
                selectedChapter={selectedChapter}
                selectedCardId={selectedCardId}
                focusedTopic={
                  focusedTopicId ? (studyBundle.mindMapHotspotById[focusedTopicId] ?? null) : null
                }
                userState={userState}
                onSelectChapter={setSelectedChapter}
                onSelectCard={setSelectedCardId}
                onClearFocusedTopic={() => setFocusedTopicId(null)}
                onReturnToMindMap={handleReturnToMindMap}
                onToggleChecked={handleToggleChecked}
                onUpdateCustomNote={handleUpdateCustomNote}
                onOpenContext={handleOpenContext}
                onOpenPptRef={handleOpenPptRef}
                onJumpToProblem={handleJumpToProblem}
              />
            )}

            {activeView === 'formulas' && (
              <FormulasTopicsHub
                cards={fullStudyData.knowledgeCards}
                problemIndex={STUDY_INDEX.problemIndex}
                userState={userState}
                mockDataset={mockDataset}
                activeSubTab={formulasSubTab}
                selectedTopicId={selectedSpecialTopicId}
                onChangeSubTab={setFormulasSubTab}
                onSelectTopic={setSelectedSpecialTopicId}
                onToggleChecked={handleToggleChecked}
                onUpdateCustomNote={handleUpdateCustomNote}
                onOpenContext={handleOpenContext}
                onOpenPptRef={handleOpenPptRef}
                onJumpToProblem={handleJumpToProblem}
                onLaunchDrill={handleLaunchTopicDrill}
              />
            )}

            {activeView === 'cram' && (
              <ExamCramVault
                initialCategory={cramCategory}
                cramState={cramState}
                onToggleMemorized={handleToggleCramMemorized}
                onToggleStarred={handleToggleCramStarred}
                onResetCramProgress={handleResetCramProgress}
                onOpenContext={handleOpenContext}
                onJumpToProblem={handleJumpToProblem}
                onJumpToTopic={(tid) => handleOpenFormulasView('topics', tid)}
              />
            )}

            {activeView === 'problems' && (
              <ProblemWalkthrough
                chapters={fullStudyData.chapters}
                cards={fullStudyData.knowledgeCards}
                problems={fullStudyData.problems}
                selectedChapter={selectedChapter}
                selectedProblemId={selectedProblemId}
                studyMode={studyMode}
                userState={userState}
                onSelectChapter={setSelectedChapter}
                onSelectProblem={setSelectedProblemId}
                onChangeStudyMode={setStudyMode}
                onToggleChecked={handleToggleChecked}
                onUpdateCustomNote={handleUpdateCustomNote}
                onToggleSolved={handleToggleSolved}
                onPracticeMcqPick={handlePracticeMcqPick}
                onPracticeDraftChange={handlePracticeDraftChange}
                onPracticeRate={handlePracticeRate}
                onPracticeReset={handlePracticeReset}
                onOpenContext={handleOpenContext}
                onOpenPptRef={handleOpenPptRef}
              />
            )}

            {activeView === 'mockbank' && (
              <MockExamBank
                dataset={mockDataset}
                loading={false}
                error={null}
                onRetryLoad={() => undefined}
                chapters={STUDY_INDEX.chapters}
                cards={fullStudyData.knowledgeCards}
                userState={userState}
                initialChapterFilter={mockSeedChapter}
                initialPaperId={mockSeedPaperId}
                initialQuestionIdx={mockSeedQuestionIdx}
                initialTab={mockSeedTab}
                initialJumpNonce={mockJumpNonce}
                externalDrill={externalDrill}
                practiceState={mockPractice}
                srsState={srsState}
                resumeState={resumeState}
                onTrackQuizProgress={handleTrackQuizProgress}
                onQuizFocusChange={setMobileQuizFocus}
                onToggleChecked={handleToggleChecked}
                onUpdateCustomNote={handleUpdateCustomNote}
                onToggleDone={handleToggleMockDone}
                onToggleBookmark={handleToggleMockBookmark}
                onRecordOptionSelect={handleRecordOptionSelect}
                onSubmitMultiOption={handleSubmitMultiOption}
                onRecordSubjective={handleRecordSubjective}
                onMarkSubjectiveDone={handleMarkSubjectiveDone}
                onResetQuestionRound={handleResetQuestionRound}
                onSubmitExamRound={handleSubmitExamRound}
                onStartNewRound={handleStartNewRound}
                onUpdateSelfNote={handleUpdateMockSelfNote}
                onExportUnifiedBackup={handleExportUnifiedBackup}
                onImportUnifiedBackup={handleImportUnifiedBackup}
                onOpenContext={handleOpenContext}
                onOpenPptRef={handleOpenPptRef}
                onOpenPdf={handleOpenPdf}
                onJumpToDeepProblem={handleJumpToProblem}
              />
            )}

            {activeView === 'reader' && (
              <TextbookReader
                corpus={corpus}
                loading={corpusLoading}
                error={corpusError}
                pptCorpus={pptCorpus}
                pptLoading={corpusLoading}
                pptError={corpusError}
                notesCorpus={notesCorpus}
                notesLoading={corpusLoading}
                notesError={corpusError}
                manifest={manifest}
                manifestLoading={false}
                manifestError={null}
                inWeChat={inWeChat}
                cards={fullStudyData.knowledgeCards}
                problems={fullStudyData.problems}
                userState={userState}
                initialQuery={readerSeedQuery}
                initialSubTab={readerSeedSubTab}
                initialDocFilter={readerSeedDoc}
                focusSearchNonce={readerFocusNonce}
                onRetryLoad={() => void retryLoadCorpus()}
                onRetryPptLoad={() => void retryLoadCorpus()}
                onRetryNotesLoad={() => void retryLoadCorpus()}
                onRetryManifest={() => undefined}
                onToggleChecked={handleToggleChecked}
                onOpenContext={handleOpenContext}
                onOpenPptRef={handleOpenPptRef}
                onOpenPdf={handleOpenPdf}
                onJumpToPaper={handleJumpToPaper}
                onExportNotesMd={() => void handleExportNotesMd()}
                onPrintNotes={() => void handlePrintNotes()}
              />
            )}

            {activeView === 'lab' && (
              <FeichuLabHub initialSubView={labSubView} onToast={flashToast} />
            )}
          </Suspense>
        </div>
      </main>

      <nav className="mobile-bottom-nav" role="tablist" aria-label="移动端主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const selected = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              className="mobile-bottom-nav__btn"
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              onClick={() => {
                if (item.id === 'reader') setReaderSeedSubTab(undefined);
                setActiveView(item.id);
              }}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {drawerTarget && (
        <Suspense fallback={null}>
          <ContextDrawer
            target={drawerTarget}
            corpus={corpus}
            corpusLoading={corpusLoading}
            corpusError={corpusError}
            onRetryCorpus={() => void retryLoadCorpus()}
            pptCorpus={pptCorpus}
            pptLoading={corpusLoading}
            pptError={corpusError}
            onRetryPpt={() => void retryLoadCorpus()}
            notesCorpus={notesCorpus}
            onClose={() => setDrawerTarget(null)}
          />
        </Suspense>
      )}

      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            open={paletteOpen}
            cards={STUDY_INDEX.cardIndex}
            problems={STUDY_INDEX.problemIndex}
            papers={mockDataset.papers}
            onClose={() => setPaletteOpen(false)}
            onSelectCard={handleJumpToCard}
            onSelectProblem={handleJumpToProblem}
            onSelectPaper={(pid) => handleJumpToPaper(pid)}
            onSelectCram={(cat) => handleOpenCramView(cat)}
            onSearchReader={handleJumpToReaderQuery}
          />
        </Suspense>
      )}

      {swWaitingWorker && (
        <div className="sw-update-toast no-print" role="status" aria-live="polite">
          <span>发现新版本内容已就绪</span>
          <button
            type="button"
            className="btn btn--primary btn--xs"
            onClick={() => swWaitingWorker.postMessage({ type: 'SKIP_WAITING' })}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>点击刷新</span>
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--xs"
            aria-label="稍后刷新"
            onClick={() => setSwWaitingWorker(null)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutsHelpModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

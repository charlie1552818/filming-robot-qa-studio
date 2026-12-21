import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  CloudMoon,
  FileCode2,
  GitFork,
  Keyboard,
  Layers,
  Moon,
  Presentation,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import { checkBackendHealth, DEFAULT_BACKEND_URL, loadStudioDataset } from './api/client';
import { BlindTestView } from './components/BlindTestView';
import { ComparisonView } from './components/ComparisonView';
import { EvaluatorView } from './components/EvaluatorView';
import { FaultSuiteView } from './components/FaultSuiteView';
import { MockExamBank } from './components/MockExamBank';
import { OverviewView } from './components/OverviewView';
import { PlannerForksView } from './components/PlannerForksView';
import { ReportSlidesGuideView } from './components/ReportSlidesGuideView';
import { SpecContractView } from './components/SpecContractView';
import { ProgressRing, ToastNotice } from './components/UiPrimitives';
import { getQuizBankDataset } from './data/mockBankBuilder';
import type { StudioDataset, WorkspaceView } from './types';
import { loadQuizState, saveQuizState, type QuizPracticeState } from './utils/quizStorage';
import {
  THEME_CYCLE,
  THEME_META,
  applyThemeToDom,
  cycleThemeManually,
  loadEffectiveTheme,
  type EffectiveThemeResult,
} from './utils/themeSchedule';

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  shortLabel: string;
  icon: typeof ClipboardCheck;
}> = [
  { id: 'overview', label: '总览与底线', shortLabel: '总览', icon: ClipboardCheck },
  { id: 'mockbank', label: '答辩刷题', shortLabel: '刷题', icon: Layers },
  { id: 'slides', label: '汇报PPT精讲', shortLabel: 'PPT', icon: Presentation },
  { id: 'spec', label: 'W1 规范契约', shortLabel: '规范', icon: FileCode2 },
  { id: 'evaluator', label: 'W2 自动评测', shortLabel: '评测', icon: CheckCircle2 },
  { id: 'faults', label: 'W2 故障检查', shortLabel: '故障', icon: ShieldAlert },
  { id: 'compare', label: 'W3 多维对照', shortLabel: '对照', icon: BarChart3 },
  { id: 'planner', label: 'W3 规划改造', shortLabel: '规划', icon: GitFork },
  { id: 'blindtest', label: 'W4 换盒盲测', shortLabel: '盲测', icon: ShieldCheck },
];

function readInitialView(): WorkspaceView {
  const raw = new URLSearchParams(window.location.search).get('view');
  if (
    raw === 'overview' ||
    raw === 'mockbank' ||
    raw === 'slides' ||
    raw === 'spec' ||
    raw === 'evaluator' ||
    raw === 'faults' ||
    raw === 'compare' ||
    raw === 'planner' ||
    raw === 'blindtest'
  ) {
    return raw;
  }
  return 'overview';
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>(() => readInitialView());
  const [themeState, setThemeState] = useState<EffectiveThemeResult>(() => loadEffectiveTheme());
  const theme = themeState.theme;
  const [scrolled, setScrolled] = useState(false);
  const [swWaitingWorker, setSwWaitingWorker] = useState<ServiceWorker | null>(null);
  const [mobileQuizFocus, setMobileQuizFocus] = useState(false);

  const [backendUrl, setBackendUrl] = useState<string>(DEFAULT_BACKEND_URL);
  const [backendLive, setBackendLive] = useState<boolean>(false);
  const [dataSource, setDataSource] = useState<'live-api' | 'static-demo'>('static-demo');
  const [dataset, setDataset] = useState<StudioDataset | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [quizPractice, setQuizPractice] = useState<QuizPracticeState>(() => loadQuizState());
  const [jumpQuestionId, setJumpQuestionId] = useState<string | null>(null);
  const [jumpQuizTab, setJumpQuizTab] = useState<'srs' | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const quizBank = useMemo(() => getQuizBankDataset(), []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  }, []);

  const navigate = useCallback((view: WorkspaceView) => {
    setActiveView(view);
    const url = new URL(window.location.href);
    url.searchParams.set('view', view);
    window.history.replaceState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleChangeQuizPractice = useCallback(
    (updater: (prev: QuizPracticeState) => QuizPracticeState) => {
      setQuizPractice((prev) => {
        const next = updater(prev);
        saveQuizState(next);
        return next;
      });
    },
    [],
  );

  const refreshAll = useCallback(async () => {
    const alive = await checkBackendHealth(backendUrl);
    setBackendLive(alive);
    try {
      const res = await loadStudioDataset(backendUrl, alive);
      setDataset(res.dataset);
      setDataSource(res.source);
    } catch (e) {
      flashToast(`加载评测数据失败：${e instanceof Error ? e.message : String(e)}`);
    }
  }, [backendUrl, flashToast]);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    const syncByBeijingClock = () => {
      const next = loadEffectiveTheme();
      setThemeState((prev) => {
        if (prev.theme !== next.theme) {
          const root = document.documentElement;
          root.classList.add('theme-switching');
          applyThemeToDom(next.theme);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              root.classList.remove('theme-switching');
            });
          });
          flashToast(
            `北京时间 ${next.scheduled.timeLabel}（${next.scheduled.slotLabel}），已自动切换至：${THEME_META[next.theme].label}`,
          );
          return next;
        }
        if (
          prev.isManual !== next.isManual ||
          prev.scheduled.slotKey !== next.scheduled.slotKey ||
          prev.scheduled.timeLabel !== next.scheduled.timeLabel
        ) {
          return next;
        }
        return prev;
      });
    };

    const timerId = window.setInterval(syncByBeijingClock, 20000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncByBeijingClock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flashToast]);

  useEffect(() => {
    const onSwUpdate = (ev: Event) => {
      const customEv = ev as CustomEvent<{ waiting?: ServiceWorker }>;
      if (customEv.detail?.waiting) setSwWaitingWorker(customEv.detail.waiting);
    };
    window.addEventListener('filming-qa-sw-update', onSwUpdate);
    return () => window.removeEventListener('filming-qa-sw-update', onSwUpdate);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (activeView !== 'mockbank') setMobileQuizFocus(false);
  }, [activeView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShortcutsOpen(false);
        setQuickOpen((v) => !v);
      } else if (
        e.key === '?' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement | null)?.tagName || '')
      ) {
        e.preventDefault();
        setQuickOpen(false);
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (quickOpen) setQuickOpen(false);
        if (shortcutsOpen) setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickOpen, shortcutsOpen]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleToggleTheme = useCallback(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    const next = cycleThemeManually(themeState.theme);
    applyThemeToDom(next.theme);
    setThemeState(next);
    flashToast(
      next.isManual
        ? `已手动切换至：${THEME_META[next.theme].label}（当前时段内有效，下一北京时间时段自动恢复）`
        : `已恢复当前北京时间自动主题：${THEME_META[next.theme].label}`,
    );
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
  }, [themeState.theme, flashToast]);

  const quizStats = useMemo(() => {
    const total = quizBank.questions.length;
    const now = Date.now();
    let done = 0;
    let due = 0;
    for (const q of quizBank.questions) {
      if (quizPractice.doneKeys[q.id]) done++;
      const d = quizPractice.srsNextDue[q.id];
      if (d !== undefined && d <= now) due++;
    }
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, due, pct };
  }, [quizBank.questions, quizPractice.doneKeys, quizPractice.srsNextDue]);

  const quickResults = useMemo(() => {
    const kw = quickQuery.trim().toLowerCase();
    if (!kw) return [];
    return quizBank.questions
      .filter((q) =>
        `${q.id} ${q.title} ${q.stem} ${q.tag} ${q.sourceLabel}`.toLowerCase().includes(kw),
      )
      .slice(0, 10);
  }, [quickQuery, quizBank.questions]);

  const nextTheme = THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length];
  const themeTooltip = `当前：${THEME_META[theme].label}（${
    themeState.isManual ? '手动覆盖' : '自动'
  } · 北京时间 ${themeState.scheduled.timeLabel} ${themeState.scheduled.slotLabel}）· 点击切换至「${
    THEME_META[nextTheme].short
  }」`;

  return (
    <div className={mobileQuizFocus ? 'app-shell app-shell--quiz-focus' : 'app-shell'}>
      <ToastNotice message={toast} />

      <header className={scrolled ? 'topbar topbar--scrolled' : 'topbar'}>
        <div className="topbar__inner">
          <a
            href="?view=overview"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              navigate('overview');
            }}
          >
            <span className="brand__mark" aria-hidden="true">
              <Activity size={18} />
            </span>
            <span className="brand__name">拍片机器人工作台</span>
          </a>

          <nav className="primary-tabs" aria-label="主工作台视图">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="primary-tab"
                  aria-selected={activeView === item.id}
                  onClick={() => navigate(item.id)}
                >
                  <Icon size={15} />
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className="topbar-search-btn"
              onClick={() => setQuickOpen(true)}
              title="全局检索答辩题目与术语"
            >
              <Search size={14} aria-hidden="true" />
              <span className="hide-mobile">搜索</span>
              <kbd className="kbd mono hide-mobile">Ctrl K</kbd>
            </button>

            {quizStats.due > 0 && (
              <button
                type="button"
                className="srs-due-pill mono"
                onClick={() => {
                  navigate('mockbank');
                  setJumpQuizTab('srs');
                }}
                title="点击前往待复习答辩题目"
              >
                待复 {quizStats.due}
              </button>
            )}

            <button
              type="button"
              className="progress-widget hide-mobile"
              onClick={() => navigate('mockbank')}
              title={`答辩刷题进度 ${quizStats.done}/${quizStats.total} · ${quizStats.pct}%`}
            >
              <ProgressRing value={quizStats.done} max={quizStats.total} />
              <span className="progress-widget__pair mono">
                <strong>
                  {quizStats.done}/{quizStats.total}
                </strong>
                <span>· {quizStats.pct}%</span>
              </span>
            </button>

            <button
              type="button"
              className={`status-pill hide-mobile ${backendLive ? 'status-pill--live' : 'status-pill--standalone'}`}
              onClick={() => {
                void refreshAll();
                flashToast(
                  backendLive
                    ? '已重新校验本地后端连接'
                    : '当前为纯浏览器静态模式（启动本地 Python 服务可自动升级为 Live API）',
                );
              }}
              title="点击重新探测本地 Python 评测后端"
            >
              <span className="status-dot" />
              <span>{backendLive ? 'Live API' : 'Static'}</span>
            </button>

            <button
              type="button"
              className="icon-btn hide-mobile"
              onClick={() => setShortcutsOpen(true)}
              aria-label="键盘快捷键速查"
              title="键盘快捷键速查"
            >
              <Keyboard size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="theme-cycle-btn"
              onClick={handleToggleTheme}
              title={themeTooltip}
              aria-label={themeTooltip}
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
              <span>{THEME_META[theme].short}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="workspace">
        {activeView === 'overview' && (
          <OverviewView
            dataset={dataset}
            backendLive={backendLive}
            dataSource={dataSource}
            backendUrl={backendUrl}
            onChangeBackendUrl={setBackendUrl}
            onRefresh={() => {
              void refreshAll();
              flashToast('已刷新前后端状态与评测数据');
            }}
            onNavigate={navigate}
            onToast={flashToast}
          />
        )}
        {activeView === 'mockbank' && (
          <MockExamBank
            practice={quizPractice}
            onChangePractice={handleChangeQuizPractice}
            onToast={flashToast}
            jumpQuestionId={jumpQuestionId}
            onClearJump={() => setJumpQuestionId(null)}
            jumpTab={jumpQuizTab}
            onClearJumpTab={() => setJumpQuizTab(null)}
            onQuizFocusChange={setMobileQuizFocus}
          />
        )}
        {activeView === 'slides' && <ReportSlidesGuideView onToast={flashToast} />}
        {activeView === 'spec' && <SpecContractView onToast={flashToast} />}
        {activeView === 'evaluator' && (
          <EvaluatorView
            dataset={dataset}
            backendLive={backendLive}
            backendUrl={backendUrl}
            onToast={flashToast}
          />
        )}
        {activeView === 'faults' && (
          <FaultSuiteView
            backendLive={backendLive}
            backendUrl={backendUrl}
            onToast={flashToast}
          />
        )}
        {activeView === 'compare' && <ComparisonView dataset={dataset} />}
        {activeView === 'planner' && <PlannerForksView onToast={flashToast} />}
        {activeView === 'blindtest' && <BlindTestView dataset={dataset} onToast={flashToast} />}
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <span>Filming Robot QA Studio · Embodied Filming Robot Evaluation &amp; Defense Quiz Workbench</span>
          <span className="mono">4-Theme Suncoast/Paper PWA Edition</span>
        </div>
      </footer>

      <nav className="mobile-bottom-nav" aria-label="移动端视图切换">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-selected={activeView === item.id}
              onClick={() => navigate(item.id)}
            >
              <Icon size={16} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Ctrl+K Quick Search Modal */}
      {quickOpen && (
        <div
          className="modal-scrim"
          onClick={() => setQuickOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="全局检索答辩题目与术语"
        >
          <div className="quick-modal" onClick={(e) => e.stopPropagation()}>
            <div className="quick-modal__bar">
              <Search size={16} aria-hidden="true" />
              <input
                autoFocus
                type="search"
                className="quick-modal__input"
                placeholder="检索术语单选、W2 故障用例与 41 道汇报答辩题，例如：VitTrack、U2Netp、409、17.35ms…"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
              />
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="关闭检索"
                onClick={() => setQuickOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="quick-modal__body">
              {!quickQuery.trim() ? (
                <p className="section-hint">输入关键词即可直达对应答辩刷题卡片。</p>
              ) : quickResults.length === 0 ? (
                <p className="section-hint">未找到匹配题目，请换一个关键词重试。</p>
              ) : (
                quickResults.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className="quick-row"
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('mockbank');
                      setJumpQuestionId(q.id);
                    }}
                  >
                    <span className="badge badge--ink mono">{q.id}</span>
                    <span className="quick-row__text">{q.stem}</span>
                    <span className="badge">{q.type}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shortcuts Help Modal */}
      {shortcutsOpen && (
        <div
          className="modal-scrim"
          onClick={() => setShortcutsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="键盘快捷键速查"
        >
          <div className="shortcuts-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tip-popover__head">
              <strong>键盘快捷键速查</strong>
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="关闭快捷键帮助"
                onClick={() => setShortcutsOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="shortcuts-list">
              <div className="shortcuts-row">
                <span>单选题快速作答</span>
                <kbd className="kbd mono">A – D / 1 – 4</kbd>
              </div>
              <div className="shortcuts-row">
                <span>上一题 / 下一题</span>
                <kbd className="kbd mono">← / →</kbd>
              </div>
              <div className="shortcuts-row">
                <span>全局搜索题目与术语</span>
                <kbd className="kbd mono">Ctrl + K</kbd>
              </div>
              <div className="shortcuts-row">
                <span>打开或关闭快捷键说明</span>
                <kbd className="kbd mono">?</kbd>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PWA Update Toast */}
      {swWaitingWorker && (
        <div className="sw-update-toast" role="status" aria-live="polite">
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
    </div>
  );
}

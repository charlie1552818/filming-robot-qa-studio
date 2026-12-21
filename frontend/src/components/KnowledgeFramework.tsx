import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Cpu,
  FileArchive,
  FileText,
  Flame,
  Layers,
  Network,
  Play,
  Presentation,
  Printer,
  Search,
  Sigma,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  Chapter,
  ContextDrawerTarget,
  MaterialsManifest,
  MockPracticeState,
  UserAnnotationState,
} from '../types';
import {
  getDecryptedStudyBundle,
  type CramCategoryId,
  type MindMapHotspot,
  type StudyCardSummary,
  type StudyProblemSummary,
} from '../utils/vaultRuntimeStore';
import { formatRelativeTime } from '../utils/resumeStore';
import type { ResumeState } from '../utils/resumeStore';
import { stripMarkdownPlain } from '../utils/markdownPlain';
import { InteractiveMindMapStage } from './InteractiveMindMapStage';
import { ScrollStrip, UsageTipPopover } from './UiPrimitives';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;

interface KnowledgeFrameworkProps {
  chapters: Chapter[];
  cardIndex: StudyCardSummary[];
  problemIndex: StudyProblemSummary[];
  userState: UserAnnotationState;
  mockPractice: MockPracticeState;
  resumeState: ResumeState;
  dueSrsCount: number;
  manifest: MaterialsManifest | null;
  initialMindMapId?: string;
  mindMapReturnNonce?: number;
  onClearResume: () => void;
  onExportNotesMd: () => void;
  onSwitchView: (
    view: 'framework' | 'knowledge' | 'formulas' | 'cram' | 'problems' | 'mockbank' | 'reader' | 'lab',
  ) => void;
  onOpenFormulasView: (sub: 'topics' | 'formulas', topicId?: string) => void;
  onOpenCramView: (cat?: 'all' | CramCategoryId) => void;
  cramMemorizedCount: number;
  cramTotalCount: number;
  onLaunchTreeGraph65: () => void;
  onJumpToCard: (cardId: string) => void;
  onJumpToProblem: (problemId: string) => void;
  onJumpToChapterCards: (chapterId: string) => void;
  onJumpToChapterProblems: (chapterId: string) => void;
  onJumpToChapterQuiz: (chapterId: string) => void;
  onJumpToPaper: (paperId: number, questionIdx?: number) => void;
  onJumpToSrsReview: () => void;
  onJumpToReaderDoc: (docFile: string, isPpt: boolean) => void;
  onJumpToMaterials: () => void;
  onJumpToTeacherPicked: () => void;
  onSelectMindMapNode: (hotspot: MindMapHotspot) => void;
  onOpenPptRef: (docFile: string, slideNum: number) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
}

export function KnowledgeFramework({
  chapters,
  cardIndex,
  problemIndex,
  userState,
  mockPractice,
  resumeState,
  dueSrsCount,
  manifest,
  initialMindMapId,
  mindMapReturnNonce,
  onClearResume,
  onExportNotesMd,
  onSwitchView,
  onOpenFormulasView,
  onOpenCramView,
  cramMemorizedCount,
  cramTotalCount,
  onLaunchTreeGraph65,
  onJumpToCard,
  onJumpToProblem,
  onJumpToChapterCards,
  onJumpToChapterProblems,
  onJumpToChapterQuiz,
  onJumpToPaper,
  onJumpToSrsReview,
  onJumpToReaderDoc,
  onJumpToMaterials,
  onJumpToTeacherPicked,
  onSelectMindMapNode,
  onOpenPptRef,
  onOpenPdf,
}: KnowledgeFrameworkProps) {
  const bundle = getDecryptedStudyBundle();
  const MIND_MAPS = bundle?.mindMaps ?? [];
  const MIND_MAP_HOTSPOTS = bundle?.mindMapHotspots ?? {};
  const RENDERED_CHAPTER_BLUEPRINTS = bundle?.chapterBlueprints ?? [];
  const RENDERED_STRUCTURE_COMPARE_ROWS = bundle?.structureCompareRows ?? [];
  const RENDERED_SORT_COMPARE_ROWS = bundle?.sortCompareRows ?? [];
  const totalMockQuestions = bundle?.mockExamDataset?.summary?.totalQuestions ?? 0;
  const totalMockPapers = bundle?.mockExamDataset?.summary?.totalPapers ?? 0;
  const totalFormulas = bundle?.formulas?.length ?? 0;
  const totalTopics = bundle?.specialTopics?.length ?? 0;

  const [activeMapId, setActiveMapId] = useState<string>(() => initialMindMapId || 'overview');
  const [showCollectionDetails, setShowCollectionDetails] = useState(false);

  useEffect(() => {
    if (!mindMapReturnNonce) return;
    if (initialMindMapId) setActiveMapId(initialMindMapId);
    window.setTimeout(() => {
      document.getElementById('mindmap-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, [initialMindMapId, mindMapReturnNonce]);

  const activeMap = MIND_MAPS.find((m) => m.id === activeMapId) ?? MIND_MAPS[0];
  const activeHotspots = useMemo(() => {
    if (!activeMap) return [];
    return MIND_MAP_HOTSPOTS[activeMap.id] ?? [];
  }, [activeMap, MIND_MAP_HOTSPOTS]);

  const totalBookHighlights = useMemo(
    () => cardIndex.reduce((acc, c) => acc + c.anchorCount, 0),
    [cardIndex],
  );

  const chapterStats = useMemo(() => {
    const map: Record<string, { cards: number; problems: number }> = {};
    chapters.forEach((ch) => {
      map[ch.id] = {
        cards: cardIndex.filter((c) => c.chapterId === ch.id).length,
        problems: problemIndex.filter((p) => p.chapterId === ch.id).length,
      };
    });
    return map;
  }, [chapters, cardIndex, problemIndex]);

  const chapterMasteryRows = useMemo(() => {
    const subs = mockPractice.paperSubmissions;
    const latestQuizAcc = subs.length > 0 ? subs[0].accuracyPct : null;
    const rows = chapters.map((ch) => {
      const chCards = cardIndex.filter((c) => c.chapterId === ch.id);
      let anchorsTotal = 0;
      let anchorsDone = 0;
      for (const c of chCards) {
        anchorsTotal += c.anchorCount;
        for (let idx = 0; idx < c.anchorCount; idx += 1) {
          if (userState.checkedIds[`${c.id}-a-${idx}`]) anchorsDone += 1;
        }
      }
      const cardPct = anchorsTotal > 0 ? Math.round((anchorsDone / anchorsTotal) * 100) : 0;

      const chProbs = problemIndex.filter((p) => p.chapterId === ch.id);
      const probsDone = chProbs.filter((p) => Boolean(userState.solvedProblems[p.id])).length;
      const probPct = chProbs.length > 0 ? Math.round((probsDone / chProbs.length) * 100) : null;

      const chTitleShort = ch.title.slice(0, 2);
      const chSubs = subs.filter(
        (s) =>
          s.paperTitle?.includes(`模块${ch.num}`) ||
          s.paperTitle?.includes(chTitleShort) ||
          s.paperTitle?.toLowerCase().includes(ch.id),
      );
      const quizPct =
        chSubs.length > 0
          ? Math.round(chSubs.reduce((sum, s) => sum + s.accuracyPct, 0) / chSubs.length)
          : null;

      const parts = [cardPct];
      if (probPct !== null) parts.push(probPct);
      if (quizPct !== null) parts.push(quizPct);
      const overallPct = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
      const started = anchorsDone > 0 || probsDone > 0 || quizPct !== null;

      let weakestKind: 'cards' | 'problems' | 'quiz' = 'cards';
      let weakestLabel = '补强知识卡';
      if (probPct !== null && probPct <= cardPct) {
        weakestKind = 'problems';
        weakestLabel = '练本模块追问';
      } else if (quizPct !== null && quizPct < 80) {
        weakestKind = 'quiz';
        weakestLabel = '刷本模块题';
      } else if (cardPct === 100 && (probPct === null || probPct === 100)) {
        weakestKind = 'quiz';
        weakestLabel = '模块自测';
      }

      return {
        ch,
        anchorsDone,
        anchorsTotal,
        cardPct,
        probsDone,
        probsTotal: chProbs.length,
        probPct,
        quizPct: quizPct ?? latestQuizAcc,
        hasDirectQuiz: quizPct !== null,
        started,
        overallPct,
        weakestKind,
        weakestLabel,
      };
    });

    const anyStarted = rows.some((r) => r.started);
    if (anyStarted) {
      return [...rows].sort((a, b) => a.overallPct - b.overallPct || a.ch.num - b.ch.num);
    }
    return rows;
  }, [chapters, cardIndex, problemIndex, userState, mockPractice.paperSubmissions]);

  const hasAnyMasteryData = useMemo(
    () => chapterMasteryRows.some((r) => r.started),
    [chapterMasteryRows],
  );

  const hasResume = Boolean(
    resumeState.knowledgeCardId || resumeState.problemId || resumeState.paperId || dueSrsCount > 0,
  );
  const resumeRelTime = formatRelativeTime(resumeState.updatedAt);

  return (
    <div className="framework-page">
      <header className="print-only-header">
        <h1>飞触学习 · 具身智能拍片机器人个人总括速查纸</h1>
        <p>覆盖空间标定、3D 机械臂 ESP32、双机通信、端侧视觉、学长评审与系统课程计划</p>
      </header>

      <section className="hero-panel no-print" aria-label="飞触学习总览">
        <div className="hero-panel__top hero-panel__note">
          <span className="hero-panel__tape" aria-hidden="true" />
          <div className="hero-panel__copy">
            <div className="hero-panel__eyebrow">
              <span className="badge badge--accent">飞触学习 · 私有加密个人总括工作台</span>
              <div className="btn-group">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => window.print()}
                  title="将六大模块蓝图与核心对照表排版为 A4 打印版"
                >
                  <Printer size={14} aria-hidden="true" />
                  <span>打印 A4 速查纸</span>
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onExportNotesMd}
                  title="汇总导出所有知识卡个人笔记、打卡记录与错题本"
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>导出我的笔记</span>
                </button>
                <UsageTipPopover
                  label="使用说明"
                  summary="所有本地聊天记录、四周任务书、学长 35 页评审与 100 篇顶会清单、深蓝学院 15 门 + 粤嵌 27 门 + 广工图书馆课程计划，以及原有评测工具与 10 页 PPT 精讲全部经 AES-256-GCM 加密封装。按 Ctrl/⌘ K 全局直达，按 ? 查看快捷键，点击顶栏「锁定」立即清空内存密钥退出。"
                />
              </div>
            </div>
            <h1 className="hero-panel__title">
              飞触学习<span className="hero-panel__hl">总览</span>
            </h1>
            <p className="hero-panel__lead">
              一站汇聚飞触科技具身智能拍片机器人全部本地聊天记录、学长最新 35 页评审与 2026 顶会 100 篇、深蓝/粤嵌/广工图书馆四阶段学习计划、6.1 空间标定与 ESP32 机械臂实操知识库，以及原有工程实战评测台。
            </p>
            <button
              type="button"
              className="btn btn--ghost btn--xs hero-expander-btn"
              aria-expanded={showCollectionDetails}
              onClick={() => setShowCollectionDetails((v) => !v)}
            >
              <span>{showCollectionDetails ? '收起收录详情' : '查看全部收录内容'}</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                style={{
                  transform: showCollectionDetails ? 'rotate(180deg)' : 'none',
                  transition: 'transform 160ms var(--ease-out)',
                }}
              />
            </button>
            {showCollectionDetails && (
              <p className="hero-panel__details">
                完整收录并全文索引：6 份本地群聊与私聊记录、12/21 新发系统架构图、第 1 份技术与功能设计文档真人手写事实清单、35 页 40 篇 2026 顶会论文研读报告 PDF、团队考核要求、四周专项任务书、学长 35 页专项评审与 100 篇顶会清单、丁宁论文技术路线 PDF、ESP32 MicroPython 环境 PDF、3D 打印机械臂快速上手 PPTX、第一周 10 页汇报 PPTX、深蓝学院 15 门与粤嵌 27 门逐节课程目录、广工图书馆实查可借纸书索书号与电子书入口，以及 10 类故障注入与端侧多模型真机跑分台。
              </p>
            )}
          </div>
        </div>

        <div className="kpi-grid" aria-label="资料统计">
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--accent" aria-hidden="true">
              <Network size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{MIND_MAPS.length}</span>
              <span className="kpi-tile__label">张可点击矢量导图</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--success" aria-hidden="true">
              <Layers size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{totalMockQuestions}</span>
              <span className="kpi-tile__label">道自测题 · {totalMockPapers} 套专项卷</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--info" aria-hidden="true">
              <Presentation size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{cardIndex.length}</span>
              <span className="kpi-tile__label">张精读卡 · {totalBookHighlights} 处原文锚点</span>
            </div>
          </div>
          <button
            type="button"
            className="kpi-tile kpi-tile--interactive"
            onClick={onJumpToMaterials}
            title="前往「检索与资料」板块打开加密原始档案库"
          >
            <span className="kpi-tile__icon kpi-tile__icon--warn" aria-hidden="true">
              <FileArchive size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{manifest?.totalFiles ?? 0}</span>
              <span className="kpi-tile__label">份本地原件与聊天归档 ↗</span>
            </div>
          </button>
        </div>
      </section>

      {hasResume && (
        <section className="resume-strip no-print" aria-label="继续上次学习">
          <div className="resume-strip__head">
            <Clock size={15} aria-hidden="true" />
            <strong>继续学习</strong>
            {resumeRelTime && <span className="resume-strip__time">{resumeRelTime}</span>}
          </div>
          <div className="resume-strip__actions">
            {dueSrsCount > 0 && (
              <button type="button" className="btn btn--primary btn--sm" onClick={onJumpToSrsReview}>
                <Play size={13} aria-hidden="true" />
                <span>今日错题待复习（{dueSrsCount} 题）</span>
              </button>
            )}
            {resumeState.paperId && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onJumpToPaper(resumeState.paperId!, resumeState.questionIdx)}
              >
                <Layers size={13} aria-hidden="true" />
                <span>
                  续刷：{resumeState.paperTitle?.slice(0, 14) ?? `套卷 ${resumeState.paperId}`} 第{' '}
                  {(resumeState.questionIdx ?? 0) + 1} 题
                </span>
              </button>
            )}
            {resumeState.problemId && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onJumpToProblem(resumeState.problemId!)}
              >
                <ClipboardCheck size={13} aria-hidden="true" />
                <span>续看追问：{stripMarkdownPlain(resumeState.problemTitle ?? '').slice(0, 14)}</span>
              </button>
            )}
            {resumeState.knowledgeCardId && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onJumpToCard(resumeState.knowledgeCardId!)}
              >
                <BookOpen size={13} aria-hidden="true" />
                <span>续读知识卡：{stripMarkdownPlain(resumeState.knowledgeCardTitle ?? '').slice(0, 14)}</span>
              </button>
            )}
            {(resumeState.paperId || resumeState.problemId || resumeState.knowledgeCardId) && (
              <button type="button" className="btn btn--ghost btn--xs" onClick={onClearResume}>
                <Trash2 size={13} aria-hidden="true" />
                <span>清除</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* 4 Main Study Cards + Engineering Lab */}
      <section className="module-grid no-print" aria-label="核心学习与实战入口">
        <a
          href="?view=knowledge"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('knowledge');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <BookOpen size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{cardIndex.length} 卡 · {totalBookHighlights} 处锚点</span>
          </div>
          <h3 className="module-card__title">知识精读与课程笔记</h3>
          <p className="module-card__desc">按六大模块逐条对照任务书、学长评审、聊天原话与深蓝/粤嵌/广工课程安排</p>
          <span className="module-card__go">
            进入知识精读 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a
          href="?view=problems"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('problems');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <ClipboardCheck size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{problemIndex.length} 道实战追问</span>
          </div>
          <h3 className="module-card__title">学长追问与难点精讲</h3>
          <p className="module-card__desc">覆盖 6.1 空间标定、ESP32 机械臂、双机协议、五组修正数据与答辩现场追问</p>
          <span className="module-card__go">
            看难点精讲 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a
          href="?view=mockbank"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('mockbank');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <Layers size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{totalMockPapers} 卷 · {totalMockQuestions} 题</span>
          </div>
          <h3 className="module-card__title">在线自测刷题</h3>
          <p className="module-card__desc">即时判分、间隔复习错题本、专项模拟与历次正确率曲线</p>
          <span className="module-card__go">
            开始自测 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a
          href="?view=reader"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('reader');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <Search size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{manifest?.totalFiles ?? 0} 份加密归档</span>
          </div>
          <h3 className="module-card__title">全文检索与资料归档</h3>
          <p className="module-card__desc">秒搜全部本地聊天记录、任务书、35 页评审、100 篇顶会、课程清单与原件下载</p>
          <span className="module-card__go">
            打开资料归档 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>
      </section>

      {/* Cram & Course Plan Banner */}
      <section className="cram-home-banner no-print" aria-label="速查清单与课程打卡入口">
        <div className="cram-home-banner__copy">
          <div className="badge-row">
            <span className="eyebrow">学习计划 + 高频参数 + 代码模板</span>
            <span className="badge badge--accent num">
              已打卡掌握 {cramMemorizedCount} / {cramTotalCount} 条
            </span>
          </div>
          <h2 className="cram-home-banner__title">
            速查总库：学长最新指示 · 四阶段课程计划打卡 · 硬件端口 · 全维对照 · 代码模板
          </h2>
          <p className="cram-home-banner__desc">
            把深蓝学院 15 门 + 粤嵌 27 门 + 广工图书馆纸书索书号与电子书入口，连同学长 12/20 评审要求、双机端口与答辩流程整合成可打卡、可盲背自测、可打印的个人总库。
          </p>
        </div>
        <div className="cram-home-banner__actions">
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onOpenCramView('all')}>
            <Flame size={14} aria-hidden="true" />
            <span>进入速查与课程总库</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenCramView('corollaries')}>
            <span>深蓝 + 粤嵌 + 广工课程打卡</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenCramView('instructor')}>
            <span>学长最新指示与五组修订</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenCramView('units')}>
            <span>双机端口与硬件参数</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenCramView('templates')}>
            <span>Python / ESP32 代码模板</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenCramView('playbooks')}>
            <span>6.1 标定与汇报流程</span>
          </button>
        </div>
      </section>

      {/* Engineering Lab + Formulas Banner */}
      <section className="ft-home-banner no-print" aria-label="公式专题与工程实战台入口">
        <div className="ft-home-banner__copy">
          <span className="eyebrow">原有评测与 PPT 精讲模块完整保留</span>
          <h2 className="ft-home-banner__title">
            {totalFormulas} 条工程公式 · {totalTopics} 大专题代码挖空 · 原有工程实战台（10 页 PPT / 4 仓 Diff / 10 类故障测试）
          </h2>
          <p className="ft-home-banner__desc">
            既有与 ds 完全一致的公式总览与交互代码挖空，又在「工程实战」标签页完整保留原有第 1 周 10 页 PPT 逐页精讲、微软双仓 + Redmi EXP 源码对比、10 类故障注入测试与 5 轮盲测反重放工具。
          </p>
        </div>
        <div className="ft-home-banner__actions">
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onSwitchView('lab')}>
            <Cpu size={14} aria-hidden="true" />
            <span>打开工程实战台</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenFormulasView('topics')}>
            <Sigma size={14} aria-hidden="true" />
            <span>进入 {totalTopics} 大工程专题</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenFormulasView('formulas')}>
            <span>查看 {totalFormulas} 条公式总览</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={onLaunchTreeGraph65}>
            <Target size={14} aria-hidden="true" />
            <span>核心模块专练</span>
          </button>
        </div>
      </section>

      {/* Quick Start Shortcuts */}
      <section className="quick-start-panel no-print" aria-label="快速开始">
        <div className="quick-start-panel__head">
          <h2 className="section-label">本周高频直达</h2>
          <span className="section-hint">一键直达学长最新文档、聊天记录、PDF 原件与专项自测</span>
        </div>

        <div className="shortcut-grid">
          <button type="button" className="shortcut-card" onClick={() => onJumpToChapterCards('ch1')}>
            <div className="shortcut-card__top">
              <span className="badge badge--accent">全盘接手</span>
              <ArrowUpRight size={15} className="shortcut-card__arrow" aria-hidden="true" />
            </div>
            <strong className="shortcut-card__title">6.1 空间视场标定与机位复现</strong>
            <span className="shortcut-card__meta">正面 ≤20° / 公转 ≥25° / 俯视图 / 右侧专用标记</span>
          </button>

          <button type="button" className="shortcut-card" onClick={() => onJumpToChapterCards('ch2')}>
            <div className="shortcut-card__top">
              <span className="badge badge--accent">硬件已到货</span>
              <ArrowUpRight size={15} className="shortcut-card__arrow" aria-hidden="true" />
            </div>
            <strong className="shortcut-card__title">3D 打印机械臂 + ESP32 MicroPython</strong>
            <span className="shortcut-card__meta">众灵机械臂 · Thonny 烧录 · UDP :9876 · 0.3s 停机</span>
          </button>

          <button type="button" className="shortcut-card" onClick={() => onJumpToChapterCards('ch5')}>
            <div className="shortcut-card__top">
              <span className="badge badge--success">12/20 评审</span>
              <ArrowUpRight size={15} className="shortcut-card__arrow" aria-hidden="true" />
            </div>
            <strong className="shortcut-card__title">学长 35 页评审 + 五组修订 + 309 仓库</strong>
            <span className="shortcut-card__meta">100 篇 2026 顶会 · 4090D 轮班 · pi1 架构</span>
          </button>

          <button type="button" className="shortcut-card" onClick={() => onOpenCramView('corollaries')}>
            <div className="shortcut-card__top">
              <span className="badge badge--success">学习计划</span>
              <ArrowUpRight size={15} className="shortcut-card__arrow" aria-hidden="true" />
            </div>
            <strong className="shortcut-card__title">深蓝 15 门 + 粤嵌 27 门 + 广工图书馆</strong>
            <span className="shortcut-card__meta">阶段一至四精确到单节课 + 索书号与电子书入口</span>
          </button>
        </div>

        <div className="quick-resources-row" aria-label="常用原件直达">
          <button type="button" className="btn btn--primary btn--sm" onClick={onJumpToTeacherPicked}>
            <Zap size={14} aria-hidden="true" />
            <span>学长评审必查题集</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              const firstChat = manifest?.files.find((f) => f.category.includes('聊天') || f.ext === '.txt')?.fileName;
              if (firstChat) onJumpToReaderDoc(firstChat, false);
              else onSwitchView('reader');
            }}
          >
            <Search size={14} aria-hidden="true" />
            <span>查第二周群聊记录</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() =>
              onOpenPdf({
                kind: 'pdf',
                pdfUrl: 'vault/files/esp32-env.pdf.enc',
                title: '1.9、编译环境搭建-ESP32-V1.0-260421',
                subtitle: '众灵机械臂 ESP32 + MicroPython + Thonny 环境手册',
                pageNum: 1,
                totalPages: 16,
                downloadUrl: 'vault/files/esp32-env.pdf.enc',
                downloadName: '1.9、编译环境搭建-ESP32-V1.0-260421.pdf',
                docKey: 'esp32-env',
              })
            }
          >
            <FileText size={14} aria-hidden="true" />
            <span>ESP32 环境 PDF 预览</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() =>
              onOpenPdf({
                kind: 'pdf',
                pdfUrl: 'vault/files/dingning-report.pdf.enc',
                title: '具身智能技术路线与丁宁论文研读报告',
                subtitle: '具身智能技术路线报告原件 PDF',
                pageNum: 1,
                totalPages: 25,
                downloadUrl: 'vault/files/dingning-report.pdf.enc',
                downloadName: '具身智能技术路线与丁宁论文研读报告.pdf',
                docKey: 'dingning-report',
              })
            }
          >
            <FileText size={14} aria-hidden="true" />
            <span>技术路线报告 PDF 预览</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onOpenPptRef('week1-report.pptx', 1)}>
            <Presentation size={14} aria-hidden="true" />
            <span>第 1 周汇报 PPT 文字索引</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() =>
              onOpenPdf({
                kind: 'pdf',
                pdfUrl: 'vault/files/week2-40papers-report.pdf.enc',
                title: '第二周个人任务与 40 篇顶会论文研读报告（35 页）',
                subtitle: '含 44 张原文高亮截图与 8 组讨论方案原件 PDF',
                pageNum: 1,
                totalPages: 35,
                downloadUrl: 'vault/files/week2-40papers-report.pdf.enc',
                downloadName: '方向二_第二周个人任务与40篇顶会论文研读报告.pdf',
                docKey: 'week2-40papers-report',
              })
            }
          >
            <FileText size={14} aria-hidden="true" />
            <span>40 篇论文研读报告 PDF</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              const doc = manifest?.files.find((f) => f.id.includes('handwritten-tech-func-doc'));
              if (doc) onJumpToReaderDoc(doc.fileName, false);
              else onOpenCramView('playbooks');
            }}
          >
            <ClipboardCheck size={14} aria-hidden="true" />
            <span>手写设计文档事实清单</span>
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onJumpToMaterials}>
            <FileArchive size={14} aria-hidden="true" />
            <span>全部加密原件档案库（{manifest?.totalFiles ?? 0} 份）</span>
          </button>
        </div>
      </section>

      {/* Section 1: Interactive Vector SVG Mind Maps */}
      {activeMap && (
        <section id="mindmap-section" className="fw-section no-print" aria-label="项目与课程矢量思维导图">
          <div className="fw-section__head">
            <div>
              <h2 className="fw-section__title">全局与分模块矢量思维导图</h2>
              <p className="fw-section__sub">
                {MIND_MAPS.length} 张纯矢量 SVG，每个节点框格都可直接点击，跳转到对应文档原文高亮与学习笔记；支持 60%–800% 滚轮缩放与拖拽平移。
              </p>
            </div>
            <span className="badge badge--accent num">
              {MIND_MAPS.length} 张纯矢量 · {activeHotspots.length} 框可点
            </span>
          </div>

          <ScrollStrip role="tablist" ariaLabel="切换思维导图" className="fw-strip">
            {MIND_MAPS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                className={activeMapId === m.id ? 'chip chip--active' : 'chip'}
                aria-selected={activeMapId === m.id}
                onClick={() => setActiveMapId(m.id)}
              >
                {m.label}
              </button>
            ))}
          </ScrollStrip>

          <InteractiveMindMapStage
            src={activeMap.vaultFile}
            alt={activeMap.caption}
            downloadName={activeMap.downloadName}
            title={activeMap.label}
            subtitle={activeMap.caption}
            hotspots={activeHotspots}
            onSelectHotspot={onSelectMindMapNode}
          />

          <div className="mindmap-caption">
            <span>{activeMap.caption}</span>
            {activeMap.chapterId !== 'all' && (
              <div className="btn-group">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => onJumpToChapterCards(activeMap.chapterId)}>
                  <BookOpen size={14} aria-hidden="true" />
                  <span>本模块精读</span>
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => onJumpToChapterProblems(activeMap.chapterId)}>
                  <ClipboardCheck size={14} aria-hidden="true" />
                  <span>本模块追问</span>
                </button>
                <button type="button" className="btn btn--primary btn--sm" onClick={() => onJumpToChapterQuiz(activeMap.chapterId)}>
                  <Layers size={14} aria-hidden="true" />
                  <span>本模块刷题</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Chapter Mastery Map */}
      <section className="fw-section no-print" aria-label="六大模块掌握度分布">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">六大模块学习掌握热力图</h2>
            <p className="fw-section__sub">
              {hasAnyMasteryData
                ? '按当前薄弱程度从低到高排序，优先推进排在最前的模块。'
                : '尚未记录打卡进度，建议按阶段一顺序从「模块 1 空间标定」或「模块 2 ESP32 机械臂」起步。'}
            </p>
          </div>
          {!hasAnyMasteryData && (
            <div className="btn-group">
              <button type="button" className="btn btn--primary btn--sm" onClick={() => onJumpToChapterCards('ch1')}>
                <span>从模块 1 标定起步</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => onJumpToPaper(1)}>
                <span>做一套摸底自测</span>
              </button>
            </div>
          )}
        </div>

        <div className="mastery-map">
          {chapterMasteryRows.map((row, idx) => {
            const tone = !row.started
              ? 'mastery-row__pct--idle'
              : row.overallPct >= 80
                ? 'mastery-row__pct--ok'
                : row.overallPct >= 40
                  ? 'mastery-row__pct--mid'
                  : 'mastery-row__pct--low';
            const isPriorityWeak = hasAnyMasteryData && idx === 0 && row.overallPct < 80;
            return (
              <div key={row.ch.id} className="mastery-row">
                <div className="mastery-row__name">
                  <div className="mastery-row__title-line">
                    <strong>
                      模块 {row.ch.num} {row.ch.title}
                    </strong>
                    {isPriorityWeak && <span className="badge badge--warning">优先推进</span>}
                  </div>
                  <span className="mastery-row__stats num">
                    知识锚点 {row.anchorsDone}/{row.anchorsTotal}
                    {row.probsTotal > 0 ? ` · 追问 ${row.probsDone}/${row.probsTotal}` : ''}
                    {row.hasDirectQuiz && row.quizPct !== null ? ` · 刷题 ${row.quizPct}%` : ''}
                  </span>
                </div>
                <div className="mastery-row__bar-wrap">
                  <div className="mini-progress mini-progress--md">
                    <span
                      className={`mini-progress__fill ${tone}`}
                      style={{ width: row.started ? `${Math.max(4, row.overallPct)}%` : '0%' }}
                    />
                  </div>
                  <span className={`mastery-row__pct num ${tone}`}>
                    {row.started ? `${row.overallPct}%` : '未开始'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => {
                    if (!row.started) onJumpToChapterCards(row.ch.id);
                    else if (row.weakestKind === 'cards') onJumpToChapterCards(row.ch.id);
                    else if (row.weakestKind === 'problems') onJumpToChapterProblems(row.ch.id);
                    else onJumpToChapterQuiz(row.ch.id);
                  }}
                >
                  <span>{row.started ? row.weakestLabel : '进入本模块'}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Chapter Blueprint Cards */}
      <section className="fw-section print-section" aria-label="六大模块技术蓝图">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">六大模块蓝图、核心指标与避错要点</h2>
            <p className="fw-section__sub">
              每模块汇总工程任务、关键公式、对应课程及原始文档入口，一键联动精读、追问、自测与原件检索。
            </p>
          </div>
        </div>

        <div className="blueprint-grid">
          {RENDERED_CHAPTER_BLUEPRINTS.map((bp) => {
            const ch = chapters.find((c) => c.id === bp.chapterId);
            const st = chapterStats[bp.chapterId] ?? { cards: 0, problems: 0 };
            return (
              <article key={bp.chapterId} className="blueprint-card">
                <header className="blueprint-card__head">
                  <div className="blueprint-card__title-group">
                    <span className="blueprint-card__eyebrow">{bp.layerTag}</span>
                    <h3 className="blueprint-card__title">
                      模块 {ch?.num} {ch?.title}
                    </h3>
                  </div>
                  <span className="badge num">
                    {st.cards} 卡 · {st.problems} 追问
                  </span>
                </header>

                <ul className="blueprint-list">
                  {bp.sectionsHtml.map((html, idx) => (
                    <li key={idx} dangerouslySetInnerHTML={{ __html: html }} />
                  ))}
                </ul>

                <div className="blueprint-formulas">
                  <div className="blueprint-formulas__label">核心数值、接口与公式</div>
                  {bp.formulasHtml.map((html, idx) => (
                    <div key={idx} className="blueprint-formula-line" dangerouslySetInnerHTML={{ __html: html }} />
                  ))}
                </div>

                <div className="callout callout--warning">
                  <AlertTriangle size={15} className="callout__icon" aria-hidden="true" />
                  <div className="callout__body">
                    <strong>易错提醒：</strong>
                    <span dangerouslySetInnerHTML={{ __html: bp.examTrapsHtml }} />
                  </div>
                </div>

                <footer className="blueprint-actions">
                  <button type="button" className="btn btn--ghost btn--xs" onClick={() => onJumpToChapterCards(bp.chapterId)}>
                    <BookOpen size={13} aria-hidden="true" />
                    <span>知识精读</span>
                  </button>
                  {st.problems > 0 && (
                    <button type="button" className="btn btn--ghost btn--xs" onClick={() => onJumpToChapterProblems(bp.chapterId)}>
                      <ClipboardCheck size={13} aria-hidden="true" />
                      <span>难点追问</span>
                    </button>
                  )}
                  <button type="button" className="btn btn--ghost btn--xs btn--ghost-accent" onClick={() => onJumpToChapterQuiz(bp.chapterId)}>
                    <Layers size={13} aria-hidden="true" />
                    <span>模块自测</span>
                  </button>
                  <button type="button" className="btn btn--ghost btn--xs" onClick={() => onJumpToReaderDoc(bp.textbookDoc, false)}>
                    <Search size={13} aria-hidden="true" />
                    <span>查原文档</span>
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 3: Reference Tables */}
      <section className="fw-section print-section" aria-label="核心架构与端侧模型速查表">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">硬件通信栈与端侧视觉模型速查表</h2>
            <p className="fw-section__sub">一页速览双机协议分工、学习课程对照以及 Redmi 真机端侧视觉模型实测指标。</p>
          </div>
          <button type="button" className="btn btn--secondary btn--sm no-print" onClick={() => window.print()}>
            <Printer size={14} aria-hidden="true" />
            <span>打印 A4 速查纸</span>
          </button>
        </div>

        <div className="table-card">
          <div className="table-card__head">
            <h3>系统分层、硬件通信与配套课程映射表</h3>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>子系统模块</th>
                  <th>核心任务</th>
                  <th>端口与协议</th>
                  <th>硬性指标</th>
                  <th>配套推荐课程</th>
                  <th>关联原件</th>
                </tr>
              </thead>
              <tbody>
                {RENDERED_STRUCTURE_COMPARE_ROWS.map((r) => (
                  <tr key={r.struct}>
                    <td><strong>{r.struct}</strong></td>
                    <td dangerouslySetInnerHTML={{ __html: r.relationHtml }} />
                    <td dangerouslySetInnerHTML={{ __html: r.storageHtml }} />
                    <td dangerouslySetInnerHTML={{ __html: r.accessHtml }} />
                    <td dangerouslySetInnerHTML={{ __html: r.mutateHtml }} />
                    <td dangerouslySetInnerHTML={{ __html: r.examUseHtml }} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="table-card" style={{ marginTop: 'var(--space-5)' }}>
          <div className="table-card__head">
            <h3>Redmi 真机端侧视觉模型实测对比速查</h3>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>候选视觉方案</th>
                  <th>模型体积</th>
                  <th>真机单帧耗时</th>
                  <th>盲测盒交并比</th>
                  <th>遮挡与反光表现</th>
                  <th>结论</th>
                  <th>工程说明</th>
                </tr>
              </thead>
              <tbody>
                {RENDERED_SORT_COMPARE_ROWS.map((r) => (
                  <tr key={r.name}>
                    <td><strong>{r.name}</strong></td>
                    <td dangerouslySetInnerHTML={{ __html: r.avgHtml }} />
                    <td dangerouslySetInnerHTML={{ __html: r.bestHtml }} />
                    <td dangerouslySetInnerHTML={{ __html: r.worstHtml }} />
                    <td dangerouslySetInnerHTML={{ __html: r.spaceHtml }} />
                    <td>
                      <span className={r.stable === '主方案' ? 'badge badge--success' : r.stable === '备选' ? 'badge badge--accent' : 'badge badge--error'}>
                        {r.stable}
                      </span>
                    </td>
                    <td dangerouslySetInnerHTML={{ __html: r.noteHtml }} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

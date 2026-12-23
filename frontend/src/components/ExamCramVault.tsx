import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  Flame,
  GitBranch,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  getDecryptedStudyBundle,
  type CramCategoryId,
  type CramCategoryMeta,
  type CramItem,
} from '../utils/vaultRuntimeStore';
import type { CramProgressState } from '../utils/cramStore';
import { downloadTextFile } from '../utils/quizBankTools';
import { expandSearchQuery, scoreSmartText } from '../utils/smartSearch';
import { RichExamContent, RichInline } from './RichExamContent';
import { EmptyState, ScrollStrip, ToastNotice, UsageTipPopover } from './UiPrimitives';
import { CourseCatalogHub } from './CourseCatalogHub';

const CHAPTER_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'all', label: '全部模块' },
  { id: 'ch1', label: '模块1 空间标定与6.1接手' },
  { id: 'ch2', label: '模块2 3D机械臂与ESP32' },
  { id: 'ch3', label: '模块3 双机通信HTTP/UDP' },
  { id: 'ch4', label: '模块4 端侧视觉与MP4解码' },
  { id: 'ch5', label: '模块5 独立评测与学长评审' },
  { id: 'ch6', label: '模块6 2026顶会与课程计划' },
  { id: 'general', label: '全项目通用规范与换算' },
];

function buildCramMarkdownExport(
  items: CramItem[],
  categories: CramCategoryMeta[],
  scopeTitle: string,
): string {
  const today = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `# 飞触学习 · 课程计划与核心速查总单（${today}）`,
    '',
    `> 导出范围：${scopeTitle} · 共 **${items.length}** 条核心条目 · 来源：飞触学习个人总括工作台`,
    '',
  ];

  for (const cat of categories) {
    const group = items.filter((it) => it.category === cat.id);
    if (group.length === 0) continue;
    lines.push(`## ${cat.label}（${group.length} 条）`, '', `> ${cat.tagline}`, '');
    group.forEach((it, idx) => {
      lines.push(
        `### ${idx + 1}. [${it.roi}级] ${it.title}（${it.chapterLabel}）`,
        '',
        it.coreAnswer.trim(),
        '',
      );
      if (it.table) {
        lines.push(`| ${it.table.headers.join(' | ')} |`);
        lines.push(`| ${it.table.headers.map(() => '---').join(' | ')} |`);
        it.table.rows.forEach((row) => {
          lines.push(`| ${row.join(' | ')} |`);
        });
        lines.push('');
      }
      if (it.code) {
        lines.push('```python', it.code.trim(), '```', '');
      }
      lines.push(`- **速记要点**：${it.mnemonic}`);
      lines.push(`- **实战注意**：${it.pitfall}`, '', '---', '');
    });
  }
  return lines.join('\n');
}

interface ExamCramVaultProps {
  initialCategory?: 'all' | CramCategoryId;
  cramState: CramProgressState;
  onToggleMemorized: (id: string) => void;
  onToggleStarred: (id: string) => void;
  onResetCramProgress: () => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onJumpToProblem: (problemId: string) => void;
  onJumpToTopic: (topicId: string) => void;
}

export function ExamCramVault({
  initialCategory = 'all',
  cramState,
  onToggleMemorized,
  onToggleStarred,
  onResetCramProgress,
  onOpenContext,
  onJumpToProblem,
  onJumpToTopic,
}: ExamCramVaultProps) {
  const bundle = getDecryptedStudyBundle();
  const ALL_CRAM_ITEMS = bundle?.cramItems ?? [];
  const CRAM_CATEGORY_META = bundle?.cramCategoryMeta ?? [];

  const [vaultMode, setVaultMode] = useState<'catalog' | 'cram'>(() =>
    initialCategory !== 'all' ? 'cram' : 'catalog',
  );
  const [activeCategory, setActiveCategory] = useState<'all' | CramCategoryId>(initialCategory);

  useEffect(() => {
    setActiveCategory(initialCategory);
    if (initialCategory !== 'all') {
      setVaultMode('cram');
    }
  }, [initialCategory]);
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [onlyTierS, setOnlyTierS] = useState<boolean>(false);
  const [onlyUnmemorized, setOnlyUnmemorized] = useState<boolean>(false);
  const [onlyStarred, setOnlyStarred] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2200);
  };

  const categoryCounts = useMemo(() => {
    const map: Record<'all' | CramCategoryId, number> = {
      all: ALL_CRAM_ITEMS.length,
      instructor: 0,
      formulas: 0,
      units: 0,
      corollaries: 0,
      conclusions: 0,
      templates: 0,
      playbooks: 0,
    };
    for (const it of ALL_CRAM_ITEMS) {
      map[it.category] += 1;
    }
    return map;
  }, []);

  const progressStats = useMemo(() => {
    const total = ALL_CRAM_ITEMS.length;
    const memorized = ALL_CRAM_ITEMS.filter((it) => Boolean(cramState.memorizedIds[it.id])).length;
    const tierSTotal = ALL_CRAM_ITEMS.filter((it) => it.roi === 'S').length;
    const tierSMemorized = ALL_CRAM_ITEMS.filter(
      (it) => it.roi === 'S' && Boolean(cramState.memorizedIds[it.id]),
    ).length;
    const starred = ALL_CRAM_ITEMS.filter((it) => Boolean(cramState.starredIds[it.id])).length;
    return {
      total,
      memorized,
      pct: total > 0 ? Math.round((memorized / total) * 100) : 0,
      tierSTotal,
      tierSMemorized,
      starred,
    };
  }, [cramState]);

  const expandedQuery = useMemo(() => expandSearchQuery(query), [query]);

  const filteredItems = useMemo(() => {
    const qTrim = query.trim();
    const out: Array<{ item: CramItem; score: number }> = [];
    for (const it of ALL_CRAM_ITEMS) {
      if (activeCategory !== 'all' && it.category !== activeCategory) continue;
      if (chapterFilter !== 'all') {
        if (chapterFilter === 'general') {
          if (it.chapterId !== 'all') continue;
        } else if (it.chapterId !== chapterFilter) {
          continue;
        }
      }
      if (onlyTierS && it.roi !== 'S') continue;
      if (onlyUnmemorized && cramState.memorizedIds[it.id]) continue;
      if (onlyStarred && !cramState.starredIds[it.id]) continue;

      if (!qTrim) {
        out.push({ item: it, score: 1 });
      } else {
        const tableText = it.table
          ? `${it.table.headers.join(' ')} ${it.table.rows.map((r) => r.join(' ')).join(' ')}`
          : '';
        const hay = `${it.title} ${it.chapterLabel} ${it.recallPrompt} ${it.coreAnswer} ${it.mnemonic} ${it.pitfall} ${it.code ?? ''} ${tableText} ${it.tags.join(' ')}`;
        const sc = scoreSmartText(hay, expandedQuery);
        if (sc > 0) out.push({ item: it, score: sc });
      }
    }
    if (qTrim) {
      out.sort((a, b) => b.score - a.score);
    }
    return out.map((x) => x.item);
  }, [
    activeCategory,
    chapterFilter,
    onlyTierS,
    onlyUnmemorized,
    onlyStarred,
    cramState,
    query,
    expandedQuery,
  ]);

  const groupedDisplay = useMemo(() => {
    return CRAM_CATEGORY_META.map((meta) => ({
      meta,
      items: filteredItems.filter((it) => it.category === meta.id),
    })).filter((g) => g.items.length > 0);
  }, [filteredItems]);

  const handleToggleBlindMode = () => {
    const next = !blindMode;
    setBlindMode(next);
    setRevealedMap({});
    showToast(
      next
        ? '已开启「盲背遮挡自测」：先看触发问句默背，再点卡片核对答案'
        : '已关闭盲背遮挡，恢复全文速览模式',
    );
  };

  const handleCopyCode = async (code: string, title: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`已复制模板代码：${title.slice(0, 18)}`);
    } catch {
      showToast('复制失败，请检查剪贴板权限');
    }
  };

  const handleExportMd = () => {
    const scopeLabel =
      activeCategory === 'all'
        ? onlyTierS
          ? '全库 S 级必背'
          : '全库 7 大分类'
        : CRAM_CATEGORY_META.find((c) => c.id === activeCategory)?.label ?? activeCategory;
    const md = buildCramMarkdownExport(filteredItems, CRAM_CATEGORY_META, scopeLabel);
    const today = new Date().toISOString().slice(0, 10);
    downloadTextFile(`feichu-study-cram-${activeCategory}-${today}.md`, md);
    showToast(`已导出速查与课程清单（${filteredItems.length} 条 Markdown）`);
  };

  const resetFilters = () => {
    setActiveCategory('all');
    setChapterFilter('all');
    setOnlyTierS(false);
    setOnlyUnmemorized(false);
    setOnlyStarred(false);
    setQuery('');
  };

  return (
    <div className="cram-page">
      <ToastNotice message={toastMsg} />

      {/* Print-only A4 Cram Sheet Header */}
      <header className="print-only-header">
        <h1>飞触学习 · 课程学习计划与高频速查总单（A4 打印版）</h1>
        <p>
          涵盖学长最新指示 · 核心公式 · 端口参数 · 深蓝/粤嵌/广工课程打卡 · 全维对照表 · 工程代码模板 · 汇报答辩套路（共{' '}
          {filteredItems.length} 条）
        </p>
      </header>

      {/* Top Mode Switcher: 42-Course 4-Track Catalog vs Cram Cards */}
      <div className="cram-mode-switch no-print" role="tablist" aria-label="课程专题与速查切换">
        <button
          type="button"
          role="tab"
          aria-selected={vaultMode === 'catalog'}
          className={vaultMode === 'catalog' ? 'cram-mode-btn cram-mode-btn--active' : 'cram-mode-btn'}
          onClick={() => setVaultMode('catalog')}
        >
          <BookOpen size={16} aria-hidden="true" />
          <span>四大专题与 42 门课逐节总览（可导出）</span>
          {bundle?.courseCatalog && (
            <span className="badge num">
              {bundle.courseCatalog.summary.totalCourses} 门 · {bundle.courseCatalog.summary.totalLessons} 节
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={vaultMode === 'cram'}
          className={vaultMode === 'cram' ? 'cram-mode-btn cram-mode-btn--active' : 'cram-mode-btn'}
          onClick={() => setVaultMode('cram')}
        >
          <Flame size={16} aria-hidden="true" />
          <span>速查打卡与代码模板</span>
          <span className="badge num">{ALL_CRAM_ITEMS.length} 条</span>
        </button>
      </div>

      {vaultMode === 'catalog' ? (
        <CourseCatalogHub />
      ) : (
      <>
      {/* Page Header */}
      <header className="page-header no-print" aria-label="速查清单页眉">
        <div className="page-header__main">
          <h1>速查清单与课程计划总库</h1>
          <p className="page-header__sub">
            一站汇总学长最新评审要求、深蓝学院 15 门 + 粤嵌 27 门 + 广工图书馆纸书与电子书学习打卡、硬件端口参数、工程代码模板与答辩实操流程。
          </p>
        </div>
        <div className="page-header__meta">
          <button
            type="button"
            className={blindMode ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
            aria-pressed={blindMode}
            onClick={handleToggleBlindMode}
          >
            {blindMode ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
            <span>{blindMode ? '退出盲背自测' : '开启盲背遮挡自测'}</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportMd}
            title="将当前筛选结果导出为 Markdown 考前速背文档"
          >
            <FileDown size={14} aria-hidden="true" />
            <span>导出速背单 (.md)</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => window.print()}
            title="排版为 A4 黑白考前速背单直接打印"
          >
            <Printer size={14} aria-hidden="true" />
            <span>打印 A4 速背单</span>
          </button>
          <UsageTipPopover
            summary="高效用法：① 切到「课程学习打卡」可按阶段一至四勾选深蓝学院、粤嵌与广工图书馆阅读进度；② 开启「盲背遮挡自测」检验学长评审 5 组修正数值、6.1 标定口径与双机端口参数；③ 支持一键导出 Markdown 或打印 A4 纸。"
            showRoleLegend={false}
          />
        </div>
      </header>

      {/* Memorization Mastery Progress Banner */}
      <section className="cram-progress-banner no-print" aria-label="考前速背掌握进度">
        <div className="cram-progress-banner__top">
          <div className="cram-progress-banner__stats">
            <span className="cram-progress-banner__pill num">
              <Flame size={15} aria-hidden="true" />
              <strong>
                总背诵进度：{progressStats.memorized} / {progressStats.total}（{progressStats.pct}%）
              </strong>
            </span>
            <span className="badge badge--warning num">
              S 级必背：{progressStats.tierSMemorized} / {progressStats.tierSTotal}
            </span>
            <span className="badge num">
              <Star size={12} aria-hidden="true" />
              易忘标星：{progressStats.starred} 条
            </span>
          </div>

          <div className="btn-group">
            {blindMode && (
              <>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => {
                    const allOpen: Record<string, boolean> = {};
                    filteredItems.forEach((it) => {
                      allOpen[it.id] = true;
                    });
                    setRevealedMap(allOpen);
                  }}
                >
                  <Eye size={13} aria-hidden="true" />
                  <span>本页全揭晓</span>
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => setRevealedMap({})}
                >
                  <EyeOff size={13} aria-hidden="true" />
                  <span>全重新遮挡</span>
                </button>
              </>
            )}
            {progressStats.memorized > 0 && (
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => {
                  onResetCramProgress();
                  showToast('已重置本机速背打卡进度');
                }}
                title="清空已背会打卡，重新开一轮考前速背"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>重置打卡</span>
              </button>
            )}
          </div>
        </div>
        <div className="mini-progress mini-progress--md">
          <span className="mini-progress__fill" style={{ width: `${progressStats.pct}%` }} />
        </div>
      </section>

      {/* 7 High-ROI Category Tabs */}
      <div className="cram-cat-bar no-print">
        <ScrollStrip role="tablist" ariaLabel="考前速背七大高回报分类" className="underline-tabs-strip">
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => setActiveCategory('all')}
          >
            <span>全部速背</span>
            <span className="underline-tab__count num">{categoryCounts.all}</span>
          </button>
          {CRAM_CATEGORY_META.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              className="underline-tab"
              aria-selected={activeCategory === cat.id}
              onClick={() => setActiveCategory(cat.id)}
            >
              <span>{cat.label}</span>
              <span className="underline-tab__count num">{categoryCounts[cat.id]}</span>
            </button>
          ))}
        </ScrollStrip>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="cram-toolbar no-print" role="region" aria-label="速背筛选与搜索">
        <div className="cram-toolbar__toggles">
          <button
            type="button"
            className={onlyTierS ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            aria-pressed={onlyTierS}
            onClick={() => setOnlyTierS((v) => !v)}
          >
            <Sparkles size={12} aria-hidden="true" />
            <span>仅看 S 级必背</span>
            <span className="chip__count num">{progressStats.tierSTotal}</span>
          </button>
          <button
            type="button"
            className={onlyUnmemorized ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            aria-pressed={onlyUnmemorized}
            onClick={() => setOnlyUnmemorized((v) => !v)}
          >
            <span>仅看未背会</span>
            <span className="chip__count num">{progressStats.total - progressStats.memorized}</span>
          </button>
          <button
            type="button"
            className={onlyStarred ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            aria-pressed={onlyStarred}
            onClick={() => setOnlyStarred((v) => !v)}
          >
            <Star size={12} aria-hidden="true" />
            <span>易忘标星</span>
            <span className="chip__count num">{progressStats.starred}</span>
          </button>
        </div>

        <div className="cram-toolbar__right">
          <select
            className="select-input"
            aria-label="按章节筛选速背项"
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
          >
            {CHAPTER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="search-field cram-toolbar__search">
            <Search size={14} className="search-field__icon" aria-hidden="true" />
            <input
              type="search"
              className="search-field__input"
              placeholder="搜公式 / 换算 / 二级结论 / 模板 / 口诀…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Summary Line */}
      <div className="cram-summary-line no-print">
        <span className="badge num">
          当前展示 {filteredItems.length} / {ALL_CRAM_ITEMS.length} 条高回报必背项
        </span>
        {(activeCategory !== 'all' ||
          chapterFilter !== 'all' ||
          onlyTierS ||
          onlyUnmemorized ||
          onlyStarred ||
          query.trim()) && (
          <button type="button" className="btn btn--ghost btn--xs" onClick={resetFilters}>
            重置全部筛选
          </button>
        )}
      </div>

      {/* Main Content Groups */}
      {groupedDisplay.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={24} />}
          title={onlyUnmemorized ? '当前筛选下的必背项已全部背完！' : '没有找到匹配的速背条目'}
          description={
            onlyUnmemorized
              ? '太稳了！可关闭「仅看未背会」或开启「盲背遮挡自测」再来一轮考前抽查。'
              : '试试清空搜索词或放宽章节、S 级与标星筛选条件。'
          }
          action={
            <button type="button" className="btn btn--primary btn--sm" onClick={resetFilters}>
              显示全部 {ALL_CRAM_ITEMS.length} 条速背项
            </button>
          }
        />
      ) : (
        <div className="cram-groups-stack">
          {groupedDisplay.map(({ meta, items }) => (
            <section
              key={meta.id}
              className="cram-group"
              aria-label={`${meta.label}（${items.length} 条）`}
            >
              <header className="cram-group__head">
                <div className="cram-group__head-left">
                  <h2 className="cram-group__title">{meta.label}</h2>
                  <span className="badge badge--accent num">{items.length} 条</span>
                  <span className="badge">{meta.roiHint}</span>
                </div>
                <p className="cram-group__tagline">{meta.tagline}</p>
              </header>

              <div
                className={
                  meta.id === 'templates' || meta.id === 'conclusions'
                    ? 'cram-grid cram-grid--wide'
                    : 'cram-grid'
                }
              >
                {items.map((item) => {
                  const isMemorized = Boolean(cramState.memorizedIds[item.id]);
                  const isStarred = Boolean(cramState.starredIds[item.id]);
                  const isMasked = blindMode && !revealedMap[item.id];
                  const catMeta = CRAM_CATEGORY_META.find((c) => c.id === item.category);

                  return (
                    <article
                      key={item.id}
                      className={
                        isMemorized ? 'cram-card cram-card--memorized' : 'cram-card'
                      }
                    >
                      <header className="cram-card__head">
                        <div className="badge-row">
                          <span
                            className={
                              item.roi === 'S'
                                ? 'badge badge--ink'
                                : 'badge badge--accent'
                            }
                          >
                            {item.roi === 'S' ? 'S 级必背' : 'A 级高频'}
                          </span>
                          <span className="badge">{item.chapterLabel}</span>
                          {activeCategory === 'all' && catMeta && (
                            <span className="badge">{catMeta.shortLabel}</span>
                          )}
                        </div>
                        <div className="cram-card__controls no-print">
                          <button
                            type="button"
                            className={isStarred ? 'icon-btn icon-btn--active' : 'icon-btn'}
                            aria-pressed={isStarred}
                            aria-label={isStarred ? '取消易忘标星' : '标星为易忘重点'}
                            title={isStarred ? '已标星为易忘重点（点击取消）' : '标星为易忘重点'}
                            onClick={() => onToggleStarred(item.id)}
                          >
                            <Star
                              size={15}
                              fill={isStarred ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            className={
                              isMemorized
                                ? 'cram-check-pill cram-check-pill--done'
                                : 'cram-check-pill'
                            }
                            aria-pressed={isMemorized}
                            onClick={() => onToggleMemorized(item.id)}
                          >
                            <Check size={13} aria-hidden="true" />
                            <span>{isMemorized ? '已背会' : '标记背会'}</span>
                          </button>
                        </div>
                      </header>

                      <h3 className="cram-card__title">
                        <RichInline text={item.title} />
                      </h3>

                      {/* Active Recall Prompt (always visible in blind mode) */}
                      <p className="cram-card__prompt">
                        <span className="cram-card__prompt-tag">默背自测</span>
                        <RichInline text={item.recallPrompt} />
                      </p>

                      {isMasked ? (
                        <div className="cram-blind-cover no-print">
                          <div className="cram-blind-cover__meta">
                            <EyeOff size={15} aria-hidden="true" />
                            <span>
                              答案、口诀与避坑已遮挡
                              {item.table ? '（含对照表）' : ''}
                              {item.code ? '（含 C 代码模板）' : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() =>
                              setRevealedMap((prev) => ({ ...prev, [item.id]: true }))
                            }
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>点击核对答案</span>
                          </button>
                        </div>
                      ) : (
                        <div className="cram-card__body">
                          <div className="cram-card__answer">
                            <RichExamContent markdown={item.coreAnswer} />
                          </div>

                          {item.table && (
                            <div className="table-scroll cram-table-wrap">
                              <table className="data-table">
                                {item.table.caption && (
                                  <caption className="visually-hidden">{item.table.caption}</caption>
                                )}
                                <thead>
                                  <tr>
                                    {item.table.headers.map((h, hIdx) => (
                                      <th key={hIdx}>
                                        <RichInline text={h} />
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {item.table.rows.map((row, rIdx) => (
                                    <tr key={rIdx}>
                                      {row.map((cell, cIdx) => (
                                        <td key={cIdx}>
                                          <RichInline text={cell} />
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {item.code && (
                            <div className="cram-code-wrap">
                              <div className="cram-code-wrap__head">
                                <span className="cram-code-wrap__lang">
                                  <Code2 size={13} aria-hidden="true" />
                                  <span>工程核心代码骨架</span>
                                </span>
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--xs no-print"
                                  onClick={() => void handleCopyCode(item.code!, item.title)}
                                >
                                  <Copy size={12} aria-hidden="true" />
                                  <span>复制代码</span>
                                </button>
                              </div>
                              <pre className="cram-code">
                                <code>{item.code}</code>
                              </pre>
                            </div>
                          )}

                          <div className="cram-mnemonic-box">
                            <span className="cram-mnemonic-box__label">速记口诀</span>
                            <span className="cram-mnemonic-box__text">
                              <RichInline text={item.mnemonic} />
                            </span>
                          </div>

                          <div className="cram-pitfall-box">
                            <AlertTriangle size={14} aria-hidden="true" />
                            <span>
                              <strong>考场避坑：</strong>
                              <RichInline text={item.pitfall} />
                            </span>
                          </div>

                          {blindMode && revealedMap[item.id] && (
                            <div className="cram-blind-revealed-bar no-print">
                              <button
                                type="button"
                                className="btn btn--ghost btn--xs"
                                onClick={() =>
                                  setRevealedMap((prev) => ({ ...prev, [item.id]: false }))
                                }
                              >
                                <EyeOff size={13} aria-hidden="true" />
                                <span>重新遮挡</span>
                              </button>
                              {!isMemorized && (
                                <button
                                  type="button"
                                  className="btn btn--primary btn--xs"
                                  onClick={() => onToggleMemorized(item.id)}
                                >
                                  <Check size={13} aria-hidden="true" />
                                  <span>核对无误，标记已背会</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {(item.corpusId || item.problemId || item.topicId) && (
                        <footer className="cram-card__footer no-print">
                          {item.corpusId && (
                            <button
                              type="button"
                              className="source-chip source-chip--muted"
                              onClick={() => onOpenContext(item.corpusId!)}
                            >
                              <BookOpen size={12} aria-hidden="true" />
                              <span>查看原始出处</span>
                            </button>
                          )}
                          {item.problemId && (
                            <button
                              type="button"
                              className="source-chip"
                              onClick={() => onJumpToProblem(item.problemId!)}
                            >
                              <ClipboardCheck size={12} aria-hidden="true" />
                              <span>追问精讲验证</span>
                              <ArrowUpRight size={12} aria-hidden="true" />
                            </button>
                          )}
                          {item.topicId && (
                            <button
                              type="button"
                              className="source-chip source-chip--muted"
                              onClick={() => onJumpToTopic(item.topicId!)}
                            >
                              <GitBranch size={12} aria-hidden="true" />
                              <span>进入专题挖空</span>
                            </button>
                          )}
                        </footer>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      </>
      )}
    </div>
  );
}

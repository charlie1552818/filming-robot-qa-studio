import { useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  Eye,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getDecryptedStudyBundle,
  type CourseChapter,
  type CourseItem,
  type CourseLesson,
  type CourseTrackId,
  type CourseTrackMeta,
} from '../utils/vaultRuntimeStore';
import { EmptyState, ScrollStrip, ToastNotice } from './UiPrimitives';

function saveTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const LESSON_PROGRESS_KEY = 'feichu-study-studio-course-lessons-v1';

const STAGE_ORDER: Record<string, number> = {
  stage1: 1,
  stage2: 2,
  stage3: 3,
  stage4: 4,
  foundation: 5,
};

const TRACK_LABELS: Record<CourseTrackId, string> = {
  vision: '视觉方向',
  control: '控制方向',
  testing: '测试方向',
  dl_training: '深度学习与训练',
};

const TRACK_ICONS: Record<CourseTrackId, typeof Eye> = {
  vision: Eye,
  control: Cpu,
  testing: ShieldCheck,
  dl_training: Brain,
};

const STAGE_FILTERS = [
  { id: 'all', label: '全部阶段' },
  { id: 'stage1', label: '阶段一 · 四周最急' },
  { id: 'stage2', label: '阶段二 · 四周核心' },
  { id: 'stage3', label: '阶段三 · 四周进阶' },
  { id: 'stage4', label: '阶段四 · 录取长期' },
  { id: 'foundation', label: '基础参考' },
] as const;

function loadDoneLessons(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(LESSON_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveDoneLessons(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(LESSON_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function csvCell(val: string): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface FilteredCourseView {
  course: CourseItem;
  chapters: Array<{
    chapter: CourseChapter;
    lessons: CourseLesson[];
  }>;
  visibleLessonCount: number;
  doneLessonCount: number;
}

function buildCoursesMarkdown(
  views: FilteredCourseView[],
  scopeTitle: string,
  trackMeta: CourseTrackMeta | null,
  doneMap: Record<string, boolean>,
): string {
  const today = new Date().toISOString().slice(0, 10);
  const totalLessons = views.reduce((acc, v) => acc + v.visibleLessonCount, 0);
  const lines: string[] = [
    `# 飞触学习 · ${scopeTitle}逐节完整课程清单`,
    '',
    `- 导出日期：${today}`,
    `- 涵盖课程：${views.length} 门课程 · 共 ${totalLessons} 节具体课时`,
    `- 数据来源：深蓝学院 15 门 + 粤嵌 I-Teaching 27 门真实已选账号目录`,
    '',
  ];

  if (trackMeta) {
    lines.push(
      `## 专题学习指引`,
      '',
      `- 覆盖范围：${trackMeta.tagline}`,
      `- 四周考核与长期安排：${trackMeta.assessmentFocus}`,
      `- 对应飞触项目任务：${trackMeta.feichuLink}`,
      '',
    );
    if (trackMeta.gdutSupplements.length > 0) {
      lines.push('### 广工图书馆补盲书单', '');
      for (const b of trackMeta.gdutSupplements) {
        lines.push(`- ${b.book} · 索书号：${b.callNo} · 获取渠道：${b.channel}`);
      }
      lines.push('');
    }
  }

  views.forEach((v, idx) => {
    const c = v.course;
    const trackNames = c.tracks.map((t) => TRACK_LABELS[t]).join(' / ');
    lines.push(
      `## ${idx + 1}. [${c.platformLabel}] ${c.title}`,
      '',
      `- 课程编号与入口：${c.platform === 'shenlan' ? c.url : `courseId=${c.courseCode} · ${c.url}`}`,
      `- 优先级与方向：${c.stageLabel} · ${trackNames}`,
      `- 飞触对应说明：${c.summary}`,
      `- 当前展示：${v.chapters.length} 章 · ${v.visibleLessonCount} 节课时，已完成 ${v.doneLessonCount} 节`,
      '',
    );

    for (const chObj of v.chapters) {
      lines.push(`### ${chObj.chapter.title}`, '');
      for (const l of chObj.lessons) {
        const mark = doneMap[l.id] ? 'x' : ' ';
        const sec = l.section ? `[${l.section}] ` : '';
        const dur = l.duration ? ` · ${l.duration}` : '';
        const core = l.recommended ? ' ★核心推荐' : '';
        lines.push(`- [${mark}] [${l.kind}] ${sec}${l.title}${dur}${core}`);
      }
      lines.push('');
    }
  });

  return lines.join('\n');
}

function buildCoursesCsv(
  views: FilteredCourseView[],
  doneMap: Record<string, boolean>,
): string {
  const headers = [
    '平台',
    '课程编号',
    '课程名称',
    '学习阶段',
    '所属专题方向',
    '章节名称',
    '小节名称',
    '课时名称',
    '资源类型',
    '时长',
    '核心推荐',
    '学习状态',
    '课程链接',
  ];
  const rows: string[] = [headers.map(csvCell).join(',')];

  for (const v of views) {
    const c = v.course;
    for (const chObj of v.chapters) {
      for (const l of chObj.lessons) {
        const tracksText = l.tracks.map((t) => TRACK_LABELS[t]).join(' / ');
        rows.push(
          [
            c.platformLabel,
            c.platform === 'shenlan' ? c.id : c.courseCode,
            c.title,
            c.stageLabel,
            tracksText,
            chObj.chapter.title,
            l.section,
            l.title,
            l.kind,
            l.duration,
            l.recommended ? '是' : '',
            doneMap[l.id] ? '已完成' : '未完成',
            c.url,
          ]
            .map(csvCell)
            .join(','),
        );
      }
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function CourseCatalogHub() {
  const bundle = getDecryptedStudyBundle();
  const catalog = bundle?.courseCatalog;

  const [activeTrack, setActiveTrack] = useState<'all' | CourseTrackId>('vision');
  const [platformFilter, setPlatformFilter] = useState<'all' | 'shenlan' | 'yueqian'>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [matchLessonsOnly, setMatchLessonsOnly] = useState<boolean>(true);
  const [onlyRecommended, setOnlyRecommended] = useState<boolean>(false);
  const [onlyUndone, setOnlyUndone] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>(() => loadDoneLessons());
  const [expandedCourses, setExpandedCourses] = useState<Record<string, boolean>>({
    'sl-06': true,
    'sl-11': true,
    'yq-27': true,
    'yq-15': true,
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2400);
  };

  if (!catalog || catalog.courses.length === 0) {
    return (
      <EmptyState
        icon={<BookOpen size={24} aria-hidden="true" />}
        title="暂未读取到课程目录数据"
        description="请重新运行资料加密打包脚本后刷新页面。"
      />
    );
  }

  const activeTrackMeta: CourseTrackMeta | null =
    activeTrack === 'all'
      ? null
      : catalog.tracks.find((t) => t.id === activeTrack) ?? null;

  const toggleLessonDone = (lessonId: string) => {
    setDoneMap((prev) => {
      const next = { ...prev, [lessonId]: !prev[lessonId] };
      if (!next[lessonId]) delete next[lessonId];
      saveDoneLessons(next);
      return next;
    });
  };

  const toggleCourseAllDone = (view: FilteredCourseView) => {
    const allDone =
      view.visibleLessonCount > 0 && view.doneLessonCount >= view.visibleLessonCount;
    setDoneMap((prev) => {
      const next = { ...prev };
      for (const ch of view.chapters) {
        for (const l of ch.lessons) {
          if (allDone) {
            delete next[l.id];
          } else {
            next[l.id] = true;
          }
        }
      }
      saveDoneLessons(next);
      return next;
    });
    showToast(
      allDone
        ? `已取消勾选：${view.course.title}`
        : `已将展示中的 ${view.visibleLessonCount} 节标为完成`,
    );
  };

  const allViews = useMemo<FilteredCourseView[]>(() => {
    return [...catalog.courses]
      .sort((a, b) => {
        const sa = STAGE_ORDER[a.stage] ?? 9;
        const sb = STAGE_ORDER[b.stage] ?? 9;
        if (sa !== sb) return sa - sb;
        return a.num - b.num;
      })
      .map((course) => {
        const chapters = course.chapters.map((chapter) => ({
          chapter,
          lessons: chapter.lessons,
        }));
        const visibleLessonCount = chapters.reduce((acc, c) => acc + c.lessons.length, 0);
        const doneLessonCount = chapters.reduce(
          (acc, c) => acc + c.lessons.filter((l) => Boolean(doneMap[l.id])).length,
          0,
        );
        return { course, chapters, visibleLessonCount, doneLessonCount };
      });
  }, [catalog.courses, doneMap]);

  const filteredViews = useMemo<FilteredCourseView[]>(() => {
    const q = query.trim().toLowerCase();
    const out: FilteredCourseView[] = [];

    for (const base of allViews) {
      const c = base.course;
      if (platformFilter !== 'all' && c.platform !== platformFilter) continue;
      if (stageFilter !== 'all' && c.stage !== stageFilter) continue;
      if (activeTrack !== 'all' && !c.tracks.includes(activeTrack)) continue;

      const courseHit =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.courseCode.toLowerCase().includes(q);

      const keptChapters: Array<{ chapter: CourseChapter; lessons: CourseLesson[] }> = [];

      for (const chObj of base.chapters) {
        const ch = chObj.chapter;
        const chHit = courseHit || ch.title.toLowerCase().includes(q);

        const keptLessons = chObj.lessons.filter((l) => {
          if (activeTrack !== 'all' && matchLessonsOnly) {
            const trackHit = l.tracks.includes(activeTrack) || ch.tracks.includes(activeTrack);
            if (!trackHit) return false;
          }
          if (onlyRecommended && !l.recommended) return false;
          if (onlyUndone && doneMap[l.id]) return false;
          if (q && !chHit) {
            const hay = `${l.title} ${l.section} ${l.kind}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (keptLessons.length > 0) {
          keptChapters.push({ chapter: ch, lessons: keptLessons });
        }
      }

      if (keptChapters.length === 0) continue;
      const visibleLessonCount = keptChapters.reduce((acc, item) => acc + item.lessons.length, 0);
      const doneLessonCount = keptChapters.reduce(
        (acc, item) => acc + item.lessons.filter((l) => Boolean(doneMap[l.id])).length,
        0,
      );
      out.push({
        course: c,
        chapters: keptChapters,
        visibleLessonCount,
        doneLessonCount,
      });
    }

    // Prioritize courses whose primaryTrack matches activeTrack, then stage urgency
    if (activeTrack !== 'all') {
      out.sort((a, b) => {
        const sa = STAGE_ORDER[a.course.stage] ?? 9;
        const sb = STAGE_ORDER[b.course.stage] ?? 9;
        if (sa !== sb) return sa - sb;
        const pa = a.course.primaryTrack === activeTrack ? 0 : 1;
        const pb = b.course.primaryTrack === activeTrack ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return (b.course.recommendedCount ?? 0) - (a.course.recommendedCount ?? 0);
      });
    }

    return out;
  }, [
    allViews,
    activeTrack,
    platformFilter,
    stageFilter,
    matchLessonsOnly,
    onlyRecommended,
    onlyUndone,
    query,
    doneMap,
  ]);

  const totalVisibleLessons = useMemo(
    () => filteredViews.reduce((acc, v) => acc + v.visibleLessonCount, 0),
    [filteredViews],
  );
  const totalVisibleDone = useMemo(
    () => filteredViews.reduce((acc, v) => acc + v.doneLessonCount, 0),
    [filteredViews],
  );
  const totalGlobalDone = useMemo(
    () => Object.values(doneMap).filter(Boolean).length,
    [doneMap],
  );

  const toggleCourseExpand = (courseId: string) => {
    setExpandedCourses((prev) => ({ ...prev, [courseId]: !prev[courseId] }));
  };

  const handleExpandAll = (expand: boolean) => {
    const next: Record<string, boolean> = {};
    if (expand) {
      for (const v of filteredViews) {
        next[v.course.id] = true;
      }
    }
    setExpandedCourses(next);
  };

  const scopeSlug = activeTrack === 'all' ? 'all-42-courses' : `track-${activeTrack}`;
  const scopeTitle = activeTrackMeta ? activeTrackMeta.title : '全部 42 门真实课程总览';

  const handleExportFilteredMd = () => {
    const today = new Date().toISOString().slice(0, 10);
    const md = buildCoursesMarkdown(filteredViews, scopeTitle, activeTrackMeta, doneMap);
    saveTextFile(`feichu-courses-${scopeSlug}-${today}.md`, md, 'text/markdown;charset=utf-8');
    showToast(`已导出 ${scopeTitle} Markdown，共 ${filteredViews.length} 门课 ${totalVisibleLessons} 节`);
  };

  const handleExportFilteredCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const csv = buildCoursesCsv(filteredViews, doneMap);
    saveTextFile(`feichu-courses-${scopeSlug}-${today}.csv`, csv, 'text/csv;charset=utf-8');
    showToast(`已导出 ${scopeTitle} Excel 表格 CSV，共 ${totalVisibleLessons} 节课时`);
  };

  const handleExportFilteredJson = () => {
    const today = new Date().toISOString().slice(0, 10);
    const payload = {
      exportedAt: new Date().toISOString(),
      scope: scopeTitle,
      track: activeTrack,
      courseCount: filteredViews.length,
      lessonCount: totalVisibleLessons,
      trackMeta: activeTrackMeta,
      courses: filteredViews.map((v) => ({
        ...v.course,
        chapters: v.chapters.map((ch) => ({
          ...ch.chapter,
          lessons: ch.lessons.map((l) => ({ ...l, done: Boolean(doneMap[l.id]) })),
        })),
      })),
    };
    saveTextFile(
      `feichu-courses-${scopeSlug}-${today}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    showToast(`已导出 ${scopeTitle} JSON，共 ${filteredViews.length} 门课`);
  };

  const handleExportAllFullCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const csv = buildCoursesCsv(allViews, doneMap);
    saveTextFile(`feichu-all-42-courses-full-${today}.csv`, csv, 'text/csv;charset=utf-8');
    showToast(
      `已导出全量 42 门课 Excel 表格 CSV，共 ${catalog.summary.totalLessons} 节课时`,
    );
  };

  const handleExportAllFullMd = () => {
    const today = new Date().toISOString().slice(0, 10);
    const md = buildCoursesMarkdown(allViews, '全部 42 门深蓝与粤嵌课程完整目录', null, doneMap);
    saveTextFile(`feichu-all-42-courses-full-${today}.md`, md, 'text/markdown;charset=utf-8');
    showToast(
      `已导出全量 42 门课 Markdown，共 ${catalog.summary.totalLessons} 节课时`,
    );
  };

  const handleExportSingleCourseMd = (view: FilteredCourseView) => {
    const today = new Date().toISOString().slice(0, 10);
    const md = buildCoursesMarkdown([view], view.course.title, null, doneMap);
    saveTextFile(`feichu-course-${view.course.id}-${today}.md`, md, 'text/markdown;charset=utf-8');
    showToast(`已导出单门课目录：${view.course.title}`);
  };

  return (
    <div className="course-hub">
      {/* Top Hero & Global Export Bar */}
      <section className="cram-hero">
        <div className="cram-hero__top">
          <div>
            <div className="badge-row">
              <span className="badge badge--accent">
                <Layers size={12} aria-hidden="true" />
                真实账号 42 门课逐节总库
              </span>
              <span className="badge num">深蓝学院 {catalog.summary.shenlanCourses} 门</span>
              <span className="badge num">粤嵌 I-Teaching {catalog.summary.yueqianCourses} 门</span>
              <span className="badge badge--ink num">
                {catalog.summary.totalChapters} 章 · {catalog.summary.totalLessons} 节具体课时
              </span>
            </div>
            <h2 className="cram-hero__title">深蓝与粤嵌四大专题逐节课表 · 支持全量与分方向导出</h2>
            <p className="cram-hero__sub">
              全部课程名与每一节课时均核自你真实已选账号，按视觉、控制、测试、深度学习与训练四个方向专题归类，可逐节勾选进度并一键导出 Markdown、Excel CSV 或 JSON。
            </p>
          </div>
          <div className="cram-hero__actions">
            <button type="button" className="btn btn--primary btn--sm" onClick={handleExportFilteredCsv}>
              <FileSpreadsheet size={14} aria-hidden="true" />
              <span>导出当前 Excel 表格</span>
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={handleExportFilteredMd}>
              <FileDown size={14} aria-hidden="true" />
              <span>导出当前 Markdown</span>
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={handleExportFilteredJson}>
              <FileJson size={14} aria-hidden="true" />
              <span>导出当前 JSON</span>
            </button>
            {activeTrack !== 'all' && (
              <>
                <button type="button" className="btn btn--ghost btn--sm" onClick={handleExportAllFullCsv}>
                  <FileSpreadsheet size={14} aria-hidden="true" />
                  <span>导出全部 42 门 CSV</span>
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={handleExportAllFullMd}>
                  <FileDown size={14} aria-hidden="true" />
                  <span>导出全部 42 门 MD</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4 Direction Track Tabs + Full Catalog Tab */}
        <div className="course-track-tabs" role="tablist" aria-label="课程方向专题切换">
          {catalog.tracks.map((tr) => {
            const Icon = TRACK_ICONS[tr.id];
            const isSelected = activeTrack === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? 'course-track-tab course-track-tab--active' : 'course-track-tab'}
                onClick={() => setActiveTrack(tr.id)}
              >
                <div className="course-track-tab__head">
                  <Icon size={16} aria-hidden="true" />
                  <strong>{tr.shortLabel}</strong>
                </div>
                <div className="course-track-tab__meta num">
                  {tr.courseCount} 门课 · {tr.lessonCount} 节
                </div>
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={activeTrack === 'all'}
            className={activeTrack === 'all' ? 'course-track-tab course-track-tab--active' : 'course-track-tab'}
            onClick={() => setActiveTrack('all')}
          >
            <div className="course-track-tab__head">
              <FolderOpen size={16} aria-hidden="true" />
              <strong>全部 42 门总览</strong>
            </div>
            <div className="course-track-tab__meta num">
              {catalog.summary.totalCourses} 门课 · {catalog.summary.totalLessons} 节
            </div>
          </button>
        </div>

        {/* Track Detail Brief + GDUT Gap Supplements */}
        {activeTrackMeta && (
          <div className="course-track-brief">
            <div className="course-track-brief__grid">
              <div>
                <div className="course-track-brief__label">专题涵盖范围</div>
                <p>{activeTrackMeta.tagline}</p>
                <div className="course-track-brief__label">四周考核与长期安排</div>
                <p>{activeTrackMeta.assessmentFocus}</p>
                <div className="course-track-brief__label">对应飞触项目任务</div>
                <p>{activeTrackMeta.feichuLink}</p>
              </div>
              <div className="course-track-brief__books">
                <div className="course-track-brief__label">
                  <BookOpen size={13} aria-hidden="true" />
                  <span>广工图书馆对应补盲书单</span>
                </div>
                <ul>
                  {activeTrackMeta.gdutSupplements.map((b, i) => (
                    <li key={i}>
                      <strong>{b.book}</strong>
                      <div className="course-track-brief__book-meta">
                        <span>{b.callNo}</span>
                        <span>· {b.channel}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Filter & Search Toolbar */}
      <section className="cram-toolbar" aria-label="课程逐节筛选与检索">
        <div className="cram-toolbar__search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="input input--plain"
            placeholder="搜课程、章节或具体单节课时，例如：UDP、Pi0、标定、示波器、PWM、看门狗、Git、Buck…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="检索课程与单节课时"
          />
          {query && (
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              onClick={() => setQuery('')}
              aria-label="清空搜索词"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <ScrollStrip ariaLabel="平台筛选">
          <div className="chip-row">
            <button
              type="button"
              className={platformFilter === 'all' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              onClick={() => setPlatformFilter('all')}
            >
              全部平台 {catalog.summary.totalCourses} 门
            </button>
            <button
              type="button"
              className={platformFilter === 'shenlan' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              onClick={() => setPlatformFilter('shenlan')}
            >
              深蓝学院 {catalog.summary.shenlanCourses} 门
            </button>
            <button
              type="button"
              className={platformFilter === 'yueqian' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              onClick={() => setPlatformFilter('yueqian')}
            >
              粤嵌 I-Teaching {catalog.summary.yueqianCourses} 门
            </button>
          </div>
        </ScrollStrip>

        <ScrollStrip ariaLabel="学习阶段筛选">
          <div className="chip-row">
            {STAGE_FILTERS.map((sf) => (
              <button
                key={sf.id}
                type="button"
                className={stageFilter === sf.id ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                onClick={() => setStageFilter(sf.id)}
              >
                {sf.label}
              </button>
            ))}
          </div>
        </ScrollStrip>

        <div className="cram-toolbar__switches">
          {activeTrack !== 'all' && (
            <button
              type="button"
              className={matchLessonsOnly ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              onClick={() => setMatchLessonsOnly((v) => !v)}
            >
              {matchLessonsOnly ? '仅展示该方向匹配课时' : '展开匹配课程的全部课时'}
            </button>
          )}
          <button
            type="button"
            className={onlyRecommended ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            onClick={() => setOnlyRecommended((v) => !v)}
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>只看核心推荐课时</span>
          </button>
          <button
            type="button"
            className={onlyUndone ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            onClick={() => setOnlyUndone((v) => !v)}
          >
            只看未学课时
          </button>
          <button type="button" className="btn btn--ghost btn--xs" onClick={() => handleExpandAll(true)}>
            全部展开
          </button>
          <button type="button" className="btn btn--ghost btn--xs" onClick={() => handleExpandAll(false)}>
            全部收起
          </button>
          <span className="section-hint num">
            当前显示 {filteredViews.length} 门课 · {totalVisibleLessons} 节 · 已打卡 {totalVisibleDone} 节 · 全局已完成 {totalGlobalDone} / {catalog.summary.totalLessons} 节
          </span>
        </div>
      </section>

      {/* Course Accordion Cards with Every Single Lesson */}
      {filteredViews.length === 0 ? (
        <EmptyState
          icon={<Search size={24} aria-hidden="true" />}
          title="没有匹配的课程或课时"
          description="请放宽筛选条件，或切换到「全部 42 门总览」查看完整目录。"
          action={
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setActiveTrack('all');
                setPlatformFilter('all');
                setStageFilter('all');
                setOnlyRecommended(false);
                setOnlyUndone(false);
                setQuery('');
              }}
            >
              重置全部筛选
            </button>
          }
        />
      ) : (
        <div className="course-card-stack">
          {filteredViews.map((view) => {
            const c = view.course;
            const isOpen = Boolean(expandedCourses[c.id]) || Boolean(query.trim());
            const pct =
              view.visibleLessonCount > 0
                ? Math.round((view.doneLessonCount / view.visibleLessonCount) * 100)
                : 0;
            const stageCls =
              c.stage === 'stage1'
                ? 'badge badge--error'
                : c.stage === 'stage2'
                  ? 'badge badge--warning'
                  : c.stage === 'stage3'
                    ? 'badge badge--accent'
                    : 'badge';

            return (
              <article key={c.id} className="course-accordion">
                <header className="course-accordion__head">
                  <button
                    type="button"
                    className="course-accordion__toggle"
                    aria-expanded={isOpen}
                    onClick={() => toggleCourseExpand(c.id)}
                  >
                    <span className="course-accordion__chevron" aria-hidden="true">
                      {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    </span>
                    <div className="course-accordion__title-wrap">
                      <div className="badge-row">
                        <span
                          className={
                            c.platform === 'shenlan'
                              ? 'badge badge--ink'
                              : 'badge badge--success'
                          }
                        >
                          {c.platformLabel}
                        </span>
                        <span className={stageCls}>{c.stageLabel}</span>
                        {c.tracks.map((tid) => (
                          <span key={tid} className="badge">
                            {TRACK_LABELS[tid]}
                          </span>
                        ))}
                        <span className="badge num">
                          {view.chapters.length} 章 · {view.visibleLessonCount} 节
                        </span>
                        {view.doneLessonCount > 0 && (
                          <span className="badge badge--success num">
                            已完成 {view.doneLessonCount}/{view.visibleLessonCount} · {pct}%
                          </span>
                        )}
                      </div>
                      <h3 className="course-accordion__title">{c.title}</h3>
                      <p className="course-accordion__summary">{c.summary}</p>
                    </div>
                  </button>

                  <div className="course-accordion__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => toggleCourseAllDone(view)}
                    >
                      <Check size={13} aria-hidden="true" />
                      <span>
                        {view.doneLessonCount >= view.visibleLessonCount && view.visibleLessonCount > 0
                          ? '取消全选'
                          : '全选该课课时'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => handleExportSingleCourseMd(view)}
                    >
                      <FileDown size={13} aria-hidden="true" />
                      <span>导出该课 MD</span>
                    </button>
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--secondary btn--xs"
                    >
                      <span>打开原课</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                </header>

                {isOpen && (
                  <div className="course-accordion__body">
                    {view.chapters.map(({ chapter, lessons }) => (
                      <section key={chapter.id} className="course-chapter-block">
                        <div className="course-chapter-block__head">
                          <h4>{chapter.title}</h4>
                          <span className="section-hint num">
                            共 {lessons.length} 节 · 已完成{' '}
                            {lessons.filter((l) => Boolean(doneMap[l.id])).length} 节
                          </span>
                        </div>

                        <ul className="course-lesson-list">
                          {lessons.map((lesson, idx) => {
                            const done = Boolean(doneMap[lesson.id]);
                            return (
                              <li
                                key={lesson.id}
                                className={
                                  done
                                    ? 'course-lesson-row course-lesson-row--done'
                                    : lesson.recommended
                                      ? 'course-lesson-row course-lesson-row--core'
                                      : 'course-lesson-row'
                                }
                              >
                                <label className="course-lesson-row__check">
                                  <input
                                    type="checkbox"
                                    checked={done}
                                    onChange={() => toggleLessonDone(lesson.id)}
                                  />
                                  <span className="course-lesson-row__num num">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                </label>
                                <div className="course-lesson-row__main">
                                  <div className="course-lesson-row__title-line">
                                    <span className="badge course-lesson-kind">{lesson.kind}</span>
                                    {lesson.recommended && (
                                      <span className="badge badge--warning">核心推荐</span>
                                    )}
                                    {lesson.section && (
                                      <span className="course-lesson-row__sec">{lesson.section}</span>
                                    )}
                                    <span className="course-lesson-row__title">{lesson.title}</span>
                                  </div>
                                </div>
                                <div className="course-lesson-row__right">
                                  {lesson.duration && (
                                    <span className="course-lesson-row__dur num">
                                      {lesson.duration}
                                    </span>
                                  )}
                                  <span className="course-lesson-row__tracks">
                                    {lesson.tracks.map((tid) => (
                                      <span key={tid} className="course-lesson-track-pill">
                                        {TRACK_LABELS[tid]}
                                      </span>
                                    ))}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {toastMsg && <ToastNotice message={toastMsg} />}
    </div>
  );
}

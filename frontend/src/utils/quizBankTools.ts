import type {
  Chapter,
  ContextDrawerTarget,
  MockPaper,
  MockPracticeState,
  MockQuestion,
} from '../types';
import {
  findAllRelatedDsQuestions,
  type DsClassificationProfile,
} from './dsReinforcementEngine';

export type Exam100Preset = 'tree_graph_65' | 'balanced' | 'weak_unseen';

export interface Exam100Section {
  key: 'sec1' | 'sec2';
  title: string;
  scoreEach: number;
  count: number;
  startIdx: number;
  endIdx: number;
}

export interface StandardExam100Deck {
  id: number;
  preset: Exam100Preset;
  presetLabel: string;
  title: string;
  totalScore: number;
  sections: Exam100Section[];
  questionIds: string[];
}

export interface ReinforceEntry {
  uid: string;
  role: 'retry' | 'related';
  originId: string;
  originDedupeKey: string;
  repeatIndex?: number;
  repeatTotal?: number;
  tag: string;
  reasons: string[];
  triggerCategories?: string[];
  question: MockQuestion;
}

export interface ReinforceAttemptState {
  selected: string[];
  submitted: boolean;
  rating?: 'mastered' | 'fuzzy' | 'missed';
  note?: string;
  showAns?: boolean;
}

export interface StoredReinforceEntry {
  uid: string;
  role: 'retry' | 'related';
  originId: string;
  originDedupeKey: string;
  repeatIndex?: number;
  repeatTotal?: number;
  tag: string;
  reasons: string[];
  triggerCategories?: string[];
  questionId: string;
}

export interface StoredDeckReinforcement {
  cleared?: boolean;
  seq: number;
  entries: StoredReinforceEntry[];
  attempts: Record<string, ReinforceAttemptState>;
  categories?: string[];
}

export type StoredReinforcementMap = Record<string, StoredDeckReinforcement>;

export const REINF_STORAGE_KEY = 'feichu-study-studio-reinf-v1';

export const EXAM_100_PRESET_META: Array<{
  id: Exam100Preset;
  label: string;
  desc: string;
}> = [
  {
    id: 'tree_graph_65',
    label: '标定 + 通信 + 视觉核心专卷',
    desc: '重点覆盖 6.1 空间标定、双机通信与端侧跟拍核心实操题',
  },
  {
    id: 'balanced',
    label: '全六大模块均衡综合自测',
    desc: '覆盖标定、机械臂、双机通信、视觉、故障测试与顶会论文',
  },
  {
    id: 'weak_unseen',
    label: '错题与未刷优先强化卷',
    desc: '优先抽取错题本与尚未练习的新题',
  },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function isTreeOrGraph(q: MockQuestion): boolean {
  return q.chapterId === 'ch1' || q.chapterId === 'ch3' || q.chapterId === 'ch4';
}

function isWrongNow(q: MockQuestion, st: MockPracticeState): boolean {
  if (st.selfRatings[q.dedupeKey] === 'missed') return true;
  if (q.answerKeys?.length && st.submittedKeys[q.dedupeKey]) {
    const sel = st.selectedOptions[q.dedupeKey] ?? [];
    if (sel.length > 0 && [...sel].sort().join('') !== [...q.answerKeys].sort().join('')) {
      return true;
    }
  }
  const latest = st.attemptHistory[q.dedupeKey]?.[0];
  return Boolean(latest && (latest.isCorrect === false || latest.selfRating === 'missed'));
}

function isUnseen(q: MockQuestion, st: MockPracticeState): boolean {
  return (
    !st.doneKeys[q.dedupeKey] &&
    !st.submittedKeys[q.dedupeKey] &&
    (st.attemptHistory[q.dedupeKey]?.length ?? 0) === 0
  );
}

function pickByPreset(
  pool: MockQuestion[],
  count: number,
  preset: Exam100Preset,
  st: MockPracticeState,
  usedIds: Set<string>,
): MockQuestion[] {
  const avail = pool.filter((q) => !usedIds.has(q.id));
  if (avail.length <= count) {
    const out = shuffle(avail);
    out.forEach((q) => usedIds.add(q.id));
    return out;
  }

  let picked: MockQuestion[] = [];
  if (preset === 'tree_graph_65') {
    const tgTarget = Math.round(count * 0.67);
    const tgPool = shuffle(avail.filter(isTreeOrGraph));
    const otherPool = shuffle(avail.filter((q) => !isTreeOrGraph(q)));
    picked = [...tgPool.slice(0, tgTarget), ...otherPool.slice(0, count - tgTarget)];
  } else if (preset === 'balanced') {
    const byCh = new Map<string, MockQuestion[]>();
    for (const q of shuffle(avail)) {
      const list = byCh.get(q.chapterId) ?? [];
      list.push(q);
      byCh.set(q.chapterId, list);
    }
    const chKeys = shuffle(Array.from(byCh.keys()));
    let round = 0;
    while (picked.length < count && round < 20) {
      let added = false;
      for (const ch of chKeys) {
        const list = byCh.get(ch)!;
        if (round < list.length && picked.length < count) {
          picked.push(list[round]);
          added = true;
        }
      }
      if (!added) break;
      round += 1;
    }
  } else {
    const wrongPool = shuffle(avail.filter((q) => isWrongNow(q, st)));
    const unseenPool = shuffle(avail.filter((q) => !isWrongNow(q, st) && isUnseen(q, st)));
    const restPool = shuffle(avail.filter((q) => !isWrongNow(q, st) && !isUnseen(q, st)));
    picked = [...wrongPool, ...unseenPool, ...restPool].slice(0, count);
  }

  if (picked.length < count) {
    const chosenSet = new Set(picked.map((q) => q.id));
    const fill = shuffle(avail.filter((q) => !chosenSet.has(q.id))).slice(0, count - picked.length);
    picked.push(...fill);
  }

  picked.forEach((q) => usedIds.add(q.id));
  return picked;
}

/**
 * Generates a GDUT 100-point standard exam paper:
 * 一、选择题 (20 × 2 = 40分，四选一单选)
 * 二、解答题 (6 × 10 = 60分)
 */
export function buildStandardExam100(
  allQuestions: MockQuestion[],
  practiceState: MockPracticeState,
  preset: Exam100Preset,
  deckId: number,
): StandardExam100Deck {
  const used = new Set<string>();

  const mcqPool = allQuestions.filter(
    (q) => q.type === '选择题' && q.options.length >= 4 && q.answerKeys?.length === 1,
  );
  const essayPool = allQuestions.filter((q) => q.type === '解答题');

  const sec1Qs = pickByPreset(mcqPool, 20, preset, practiceState, used);
  const sec2Qs = pickByPreset(essayPool, 6, preset, practiceState, used);

  const combined = [...sec1Qs, ...sec2Qs];
  const tgCount = combined.filter(isTreeOrGraph).length;
  const presetMeta = EXAM_100_PRESET_META.find((p) => p.id === preset) ?? EXAM_100_PRESET_META[0];

  const sections: Exam100Section[] = [
    {
      key: 'sec1',
      title: '一、选择题（20×2分）',
      scoreEach: 2,
      count: sec1Qs.length,
      startIdx: 0,
      endIdx: sec1Qs.length - 1,
    },
    {
      key: 'sec2',
      title: '二、解答题（6×10分）',
      scoreEach: 10,
      count: sec2Qs.length,
      startIdx: sec1Qs.length,
      endIdx: combined.length - 1,
    },
  ];

  const totalScore = sec1Qs.length * 2 + sec2Qs.length * 10;

  return {
    id: deckId,
    preset,
    presetLabel: presetMeta.label,
    title: `飞触学习综合自测卷 · ${presetMeta.label}（核心模块 ${tgCount}/${combined.length} 题）`,
    totalScore,
    sections,
    questionIds: combined.map((q) => q.id),
  };
}

export function loadStoredReinforcementMap(): StoredReinforcementMap {
  try {
    const raw = window.localStorage.getItem(REINF_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as StoredReinforcementMap;
  } catch {
    return {};
  }
}

export function saveStoredReinforcementMap(map: StoredReinforcementMap): void {
  try {
    window.localStorage.setItem(REINF_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function serializeReinforceEntries(entries: ReinforceEntry[]): StoredReinforceEntry[] {
  return entries.map((e) => ({
    uid: e.uid,
    role: e.role,
    originId: e.originId,
    originDedupeKey: e.originDedupeKey,
    repeatIndex: e.repeatIndex,
    repeatTotal: e.repeatTotal,
    tag: e.tag,
    reasons: e.reasons,
    triggerCategories: e.triggerCategories,
    questionId: e.question.id,
  }));
}

export function hydrateReinforceEntries(
  stored: StoredReinforceEntry[],
  qById: Map<string, MockQuestion>,
): ReinforceEntry[] {
  const out: ReinforceEntry[] = [];
  for (const item of stored) {
    const q = qById.get(item.questionId);
    if (!q) continue;
    out.push({
      uid: item.uid,
      role: item.role,
      originId: item.originId,
      originDedupeKey: item.originDedupeKey || q.dedupeKey,
      repeatIndex: item.repeatIndex,
      repeatTotal: item.repeatTotal,
      tag: item.tag,
      reasons: Array.isArray(item.reasons) ? item.reasons : [],
      triggerCategories: Array.isArray(item.triggerCategories) ? item.triggerCategories : undefined,
      question: q,
    });
  }
  return out;
}

/**
 * Interleaves pending reinforcement entries so copies of the same base question
 * are spread evenly across all related same-knowledge-point questions and never
 * appear consecutively back-to-back whenever other distinct questions remain.
 */
function interleavePendingReinforce(
  pending: ReinforceEntry[],
  prevTailKey?: string,
  prevTailRunLen = 0,
): ReinforceEntry[] {
  if (pending.length <= 1) return pending;

  interface Bucket {
    baseKey: string;
    isRetry: boolean;
    items: ReinforceEntry[];
    lastPlacedAt: number;
    priority: number;
  }

  const map = new Map<string, Bucket>();
  pending.forEach((entry, idx) => {
    const baseKey = entry.question.dedupeKey;
    let b = map.get(baseKey);
    if (!b) {
      b = {
        baseKey,
        isRetry: entry.role === 'retry',
        items: [],
        lastPlacedAt: -1000,
        priority: idx,
      };
      map.set(baseKey, b);
    }
    b.items.push(entry);
    if (entry.role === 'retry') b.isRetry = true;
  });

  for (const b of map.values()) {
    if (b.items.length > 1) {
      b.items.sort((a, c) => (a.repeatIndex ?? 99) - (c.repeatIndex ?? 99));
    }
  }

  const buckets = Array.from(map.values());
  const total = pending.length;
  const out: ReinforceEntry[] = [];
  let lastKey = prevTailKey ?? '';
  let runLen = prevTailRunLen;

  for (let step = 0; step < total; step += 1) {
    const remaining = total - step;
    const nonEmpty = buckets.filter((b) => b.items.length > 0);
    if (nonEmpty.length === 0) break;

    const diffFromLast = nonEmpty.filter((b) => b.baseKey !== lastKey);
    const safeFromTriple = nonEmpty.filter((b) => !(b.baseKey === lastKey && runLen >= 2));
    const pool = diffFromLast.length > 0 ? diffFromLast : safeFromTriple.length > 0 ? safeFromTriple : nonEmpty;

    const dueRetries = pool.filter((b) => {
      if (!b.isRetry) return false;
      const k = b.items.length;
      if (k >= Math.ceil(remaining / 2)) return true;
      const idealGap = Math.max(2, Math.floor(remaining / (k + 1)));
      if (b.lastPlacedAt < 0) {
        const hasRelated = pool.some((x) => !x.isRetry);
        return !hasRelated || step >= Math.min(2, idealGap);
      }
      return step - b.lastPlacedAt >= idealGap;
    });

    let chosen: Bucket;
    if (dueRetries.length > 0) {
      dueRetries.sort((a, b) => b.items.length - a.items.length || a.lastPlacedAt - b.lastPlacedAt);
      chosen = dueRetries[0];
    } else {
      const relPool = pool.filter((b) => !b.isRetry);
      if (relPool.length > 0) {
        relPool.sort((a, b) => a.priority - b.priority);
        chosen = relPool[0];
      } else {
        pool.sort((a, b) => b.items.length - a.items.length || a.lastPlacedAt - b.lastPlacedAt);
        chosen = pool[0];
      }
    }

    const next = chosen.items.shift()!;
    chosen.lastPlacedAt = step;
    out.push(next);
    if (chosen.baseKey === lastKey) {
      runLen += 1;
    } else {
      lastKey = chosen.baseKey;
      runLen = 1;
    }
  }

  return out;
}

/**
 * Appends 3 interleaved original-question retries + ALL matching same-knowledge-point
 * questions across the entire 1,084-question bank (uncapped for objective misses!)
 * while pinning already-viewed/answered reinforcement entries in place.
 */
export function appendReinforcementForMisses(opts: {
  missedList: MockQuestion[];
  allQuestions: MockQuestion[];
  baseDeckDedupeKeys: Set<string>;
  existingQueue: ReinforceEntry[];
  attemptMap: Record<string, ReinforceAttemptState>;
  seqStart: number;
  pinnedQueueIndex?: number;
  allowRetrigger?: boolean;
  profileCache?: Map<string, DsClassificationProfile>;
}): {
  nextQueue: ReinforceEntry[];
  nextSeq: number;
  addedRepeats: number;
  addedRelated: number;
  triggerCategories: string[];
} {
  const {
    missedList,
    allQuestions,
    baseDeckDedupeKeys,
    existingQueue,
    attemptMap,
    pinnedQueueIndex,
    allowRetrigger = false,
    profileCache,
  } = opts;

  let seq = opts.seqStart;
  if (missedList.length === 0) {
    return {
      nextQueue: existingQueue,
      nextSeq: seq,
      addedRepeats: 0,
      addedRelated: 0,
      triggerCategories: [],
    };
  }

  const frozenCount =
    pinnedQueueIndex !== undefined && pinnedQueueIndex >= 0
      ? Math.min(existingQueue.length, pinnedQueueIndex + 1)
      : 0;

  const frozenPrefix = existingQueue.slice(0, frozenCount);
  const lockedAfter: ReinforceEntry[] = [];
  const pending: ReinforceEntry[] = [];

  for (let i = frozenCount; i < existingQueue.length; i += 1) {
    const entry = existingQueue[i];
    const st = attemptMap[entry.uid];
    if (st?.submitted || st?.rating) {
      lockedAfter.push(entry);
    } else {
      pending.push(entry);
    }
  }
  const locked = [...frozenPrefix, ...lockedAfter];

  const usedRelatedDedupeKeys = new Set<string>(baseDeckDedupeKeys);
  for (const e of existingQueue) {
    usedRelatedDedupeKeys.add(e.question.dedupeKey);
  }

  const newItems: ReinforceEntry[] = [];
  let addedRepeats = 0;
  let addedRelated = 0;
  const catSet = new Set<string>();

  for (const wrongQ of missedList) {
    const alreadyTriggeredBase = existingQueue.some(
      (e) => e.originDedupeKey === wrongQ.dedupeKey && e.role === 'retry',
    );
    if (alreadyTriggeredBase && !allowRetrigger) {
      continue;
    }

    const { triggerProfile, matches } = findAllRelatedDsQuestions(
      wrongQ,
      allQuestions,
      usedRelatedDedupeKeys,
      profileCache,
    );
    for (const lbl of triggerProfile.categoryLabels) {
      catSet.add(lbl);
    }

    const repeatCount = allowRetrigger ? 2 : 3;
    const batch: ReinforceEntry[] = [];

    for (let repIdx = 1; repIdx <= repeatCount; repIdx += 1) {
      seq += 1;
      batch.push({
        uid: `rf-retry-${wrongQ.id}-r${repIdx}-${seq}`,
        role: 'retry',
        originId: wrongQ.id,
        originDedupeKey: wrongQ.dedupeKey,
        repeatIndex: repIdx,
        repeatTotal: repeatCount,
        tag: allowRetrigger
          ? `原题再刷 ${repIdx}/${repeatCount}`
          : `原题重刷 ${repIdx}/${repeatCount}`,
        reasons: [
          allowRetrigger
            ? `强化区再错原题重练（第 ${repIdx}/${repeatCount} 遍）`
            : `错题原题乱序重刷（第 ${repIdx}/${repeatCount} 遍）`,
        ],
        triggerCategories: triggerProfile.categoryLabels,
        question: wrongQ,
      });
      addedRepeats += 1;
    }

    for (const rel of matches) {
      seq += 1;
      usedRelatedDedupeKeys.add(rel.question.dedupeKey);
      batch.push({
        uid: `rf-rel-${wrongQ.id}-${rel.question.id}-${seq}`,
        role: 'related',
        originId: wrongQ.id,
        originDedupeKey: wrongQ.dedupeKey,
        tag: rel.reasons[0] ?? '同知识点强化',
        reasons: rel.reasons,
        triggerCategories: triggerProfile.categoryLabels,
        question: rel.question,
      });
      addedRelated += 1;
    }

    newItems.push(...batch);
  }

  if (newItems.length === 0) {
    return {
      nextQueue: existingQueue,
      nextSeq: seq,
      addedRepeats: 0,
      addedRelated: 0,
      triggerCategories: Array.from(catSet),
    };
  }

  let prevKey = '';
  let prevRun = 0;
  for (const it of locked) {
    if (it.question.dedupeKey === prevKey) prevRun += 1;
    else {
      prevKey = it.question.dedupeKey;
      prevRun = 1;
    }
  }

  const interleaved = interleavePendingReinforce([...pending, ...newItems], prevKey, prevRun);

  return {
    nextQueue: [...locked, ...interleaved],
    nextSeq: seq,
    addedRepeats,
    addedRelated,
    triggerCategories: Array.from(catSet),
  };
}

/** Triggers a UTF-8 Markdown file download */
export function downloadTextFile(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Builds a chapter-grouped Markdown wrong-question notebook */
export function buildWrongBookMarkdown(
  wrongQuestions: MockQuestion[],
  practiceState: MockPracticeState,
  chapters: Chapter[],
): string {
  const today = new Date().toISOString().slice(0, 10);
  const chTitleMap = new Map<string, string>();
  chapters.forEach((c) => {
    chTitleMap.set(c.id, c.num === 8 ? `第 8–9 章 ${c.title}` : `第 ${c.num} 章 ${c.title}`);
  });

  const grouped = new Map<string, MockQuestion[]>();
  for (const q of wrongQuestions) {
    const list = grouped.get(q.chapterId) ?? [];
    list.push(q);
    grouped.set(q.chapterId, list);
  }

  const lines: string[] = [
    `# 飞触学习 · 个人错题本导出（${today}）`,
    '',
    `> 共计 **${wrongQuestions.length}** 道待巩固错题 · 来源：飞触学习个人总括工作台`,
    '',
  ];

  for (const ch of chapters) {
    const qs = grouped.get(ch.id);
    if (!qs || qs.length === 0) continue;
    lines.push(`## ${chTitleMap.get(ch.id) ?? ch.id}（${qs.length} 题）`, '');
    qs.forEach((q, idx) => {
      const sel = practiceState.selectedOptions[q.dedupeKey];
      const draft = practiceState.selfNotes[q.dedupeKey]?.trim();
      lines.push(`### ${idx + 1}. [${q.id}] ${q.type}（${q.sourceLabel ?? `套卷 ${q.paperId}`}）`, '');
      lines.push(q.stemMarkdown.trim(), '');
      if (q.options.length > 0) {
        q.options.forEach((o) => {
          lines.push(`- **${o.key}.** ${o.text}`);
        });
        lines.push('');
      }
      if (sel && sel.length > 0) {
        lines.push(`- **我的错选（原卷口径）**：\`${sel.join('')}\``);
      }
      if (draft) {
        lines.push(`- **我的草稿/笔记**：${draft}`);
      }
      if (q.answerKeys?.length) {
        lines.push(`- **标准答案**：\`${q.answerKeys.join('')}\``);
      }
      lines.push('', '**【参考解析】**', '', q.answerMarkdown.trim(), '');
      if (q.anchors.length > 0) {
        const loc = q.anchors.map((a) => `${a.chapter} ${a.section}（${a.page}）`).join('；');
        lines.push(`> 教材依据：${loc}`, '');
      }
      lines.push('---', '');
    });
  }

  return lines.join('\n');
}

/** Exports the generated 100-point standard exam paper + answer appendix to Markdown */
export function buildStandardExam100Markdown(
  deck: StandardExam100Deck,
  questions: MockQuestion[],
): string {
  const today = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `# 飞触学习 · 综合能力自测卷`,
    '',
    `- **组卷策略**：${deck.presetLabel}`,
    `- **生成日期**：${today}`,
    `- **题量与满分**：共 ${questions.length} 题，满分 ${deck.totalScore} 分`,
    '',
    '---',
    '',
  ];

  for (const sec of deck.sections) {
    lines.push(`## ${sec.title}`, '');
    const slice = questions.slice(sec.startIdx, sec.endIdx + 1);
    slice.forEach((q, idx) => {
      const globalNum = sec.startIdx + idx + 1;
      lines.push(`### 第 ${globalNum} 题（${sec.scoreEach} 分 · ${q.type} · 来源：${q.sourceLabel ?? q.id}）`, '');
      lines.push(q.stemMarkdown.trim(), '');
      if (q.options.length > 0) {
        q.options.forEach((o) => lines.push(`- **${o.key}.** ${o.text}`));
        lines.push('');
      }
    });
  }

  lines.push('---', '', '# 附：标准答案与详细解析', '');
  questions.forEach((q, idx) => {
    lines.push(
      `### 第 ${idx + 1} 题答案（${q.id}${q.answerKeys?.length ? ` · 标答：${q.answerKeys.join('')}` : ''}）`,
      '',
    );
    lines.push(q.answerMarkdown.trim(), '', '---', '');
  });

  return lines.join('\n');
}

/** Builds a clean structured AI tutor prompt for deep follow-up on any question */
export function buildAiTutorPrompt(
  q: MockQuestion,
  practiceState: MockPracticeState,
  shuffledNote?: string,
): string {
  const parts: string[] = [
    '我正在做「飞触科技·具身智能拍片机器人」项目与专项学习，请帮我讲透下面这道工程/考核题（包括前置原理、排查步骤、容易出错的细节以及对应的文档出处）：',
    '',
    `【题目信息】${q.id} · ${q.type}（${q.score}）· ${q.sourceLabel ?? `套卷 ${q.paperId}`}`,
    `【题干】\n${q.stemMarkdown.trim()}`,
  ];
  if (q.options.length > 0) {
    parts.push(
      '【选项（原卷顺序）】',
      ...q.options.map((o) => `${o.key}. ${o.text}`),
    );
  }
  const sel = practiceState.selectedOptions[q.dedupeKey];
  if (sel && sel.length > 0) {
    parts.push(`【我的作答】选了 ${sel.join('')}${shuffledNote ? `（${shuffledNote}）` : ''}`);
  }
  const draft = practiceState.selfNotes[q.dedupeKey]?.trim();
  if (draft) {
    parts.push(`【我的思路草稿】${draft}`);
  }
  if (q.answerKeys?.length) {
    parts.push(`【参考标答】${q.answerKeys.join('')}`);
  }
  if (q.anchors.length > 0) {
    parts.push(
      `【对应教材出处】${q.anchors.map((a) => `${a.chapter} ${a.section} ${a.page}`).join('；')}`,
    );
  }
  return parts.join('\n');
}

/** Resolves the encrypted PDF target for any paper */
export function getPaperPdfTarget(
  paper: MockPaper | undefined,
  paperQuestions: MockQuestion[],
): Extract<ContextDrawerTarget, { kind: 'pdf' }> | null {
  if (!paper) return null;
  const firstWithPdf = paperQuestions.find((q) => Boolean(q.sourcePdf));
  if (!firstWithPdf?.sourcePdf) return null;
  return {
    kind: 'pdf',
    pdfUrl: firstWithPdf.sourcePdf.pdfUrl,
    title: paper.title,
    subtitle: firstWithPdf.sourcePdf.docFile,
    pageNum: firstWithPdf.sourcePdf.pageNum || 1,
    totalPages: firstWithPdf.sourcePdf.totalPages,
  };
}

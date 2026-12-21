import {
  DATA_PROVENANCE_TABLE,
  GLOSSARY_TERMS,
  REPORT_SLIDES,
  type GlossaryItem,
} from './reportReferenceData';
import { W2_CASE_PLAIN_DESCRIPTIONS } from './mentorCheckinData';

export type QuizQuestionType = '单选题' | '答辩问答题';

export interface QuizOption {
  key: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  deckId: string;
  deckCode: string;
  type: QuizQuestionType;
  tag: string;
  title: string;
  stem: string;
  options: QuizOption[];
  answerKey?: string;
  answerText: string;
  sourceLabel: string;
  slideNum?: number;
  slideImage?: string;
  evidenceQuote?: string;
}

export interface QuizDeck {
  id: string;
  code: string;
  group: 'mcq' | 'defense';
  title: string;
  subtitle: string;
  questionIds: string[];
  mcqCount: number;
  openCount: number;
}

export interface QuizBankDataset {
  decks: QuizDeck[];
  questions: QuizQuestion[];
}

function slideImageOf(slideNum: number): string {
  const found = REPORT_SLIDES.find((s) => s.slideNum === slideNum);
  return found ? found.imagePath : `./slides/team_slide_${String(slideNum).padStart(2, '0')}.jpg`;
}

function pickDistractors<T>(
  pool: T[],
  excludeIdx: number,
  seed: number,
  count = 3,
): T[] {
  const candidates = pool.filter((_, i) => i !== excludeIdx);
  const picked: T[] = [];
  let s = (seed * 2654435761) >>> 0;
  const copy = [...candidates];
  while (picked.length < count && copy.length > 0) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const idx = s % copy.length;
    picked.push(copy.splice(idx, 1)[0]);
  }
  return picked;
}

const CAT_LABELS: Record<GlossaryItem['category'], string> = {
  strategy_hw: '策略与硬件架构',
  vision_metrics: '端侧视觉与指标',
  protocol_qa: '协议控制与评测',
};

let cachedDataset: QuizBankDataset | null = null;

export function getQuizBankDataset(): QuizBankDataset {
  if (cachedDataset) return cachedDataset;

  const questions: QuizQuestion[] = [];
  const decks: QuizDeck[] = [];

  // Deck 1: 34 Glossary Concept MCQs
  const d1Ids: string[] = [];
  GLOSSARY_TERMS.forEach((item, idx) => {
    const sameCat = GLOSSARY_TERMS.filter((g) => g.category === item.category);
    const localIdx = sameCat.findIndex((g) => g.term === item.term);
    const distractors = pickDistractors(sameCat, localIdx, idx + 17, 3);
    const allChoices = [
      { isCorrect: true, text: item.plainMeaning },
      ...distractors.map((d) => ({ isCorrect: false, text: d.plainMeaning })),
    ];
    // Deterministic slot rotation so original key isn't always A
    const shift = (idx * 7 + 3) % allChoices.length;
    const rotated = [...allChoices.slice(shift), ...allChoices.slice(0, shift)];
    const letters = ['A', 'B', 'C', 'D'];
    let answerKey = 'A';
    const options: QuizOption[] = rotated.map((c, i) => {
      const key = letters[i];
      if (c.isCorrect) answerKey = key;
      return { key, text: c.text };
    });

    const primarySlide = item.slideRefs[0] ?? 1;
    const qid = `GL-${String(idx + 1).padStart(2, '0')}`;
    d1Ids.push(qid);
    questions.push({
      id: qid,
      deckId: 'D01',
      deckCode: 'D01',
      type: '单选题',
      tag: CAT_LABELS[item.category],
      title: `术语辨析：${item.term}`,
      stem: `在具身智能拍片机器人项目中，关于核心术语「${item.term}」（${item.fullName}）的准确含义，下列哪一项表述正确？`,
      options,
      answerKey,
      answerText: `正确释义：${item.plainMeaning}\n\n项目落地作用：${item.projectRole}`,
      sourceLabel: `汇报第 ${item.slideRefs.map((n) => String(n).padStart(2, '0')).join(' / ')} 页术语词典`,
      slideNum: primarySlide,
      slideImage: slideImageOf(primarySlide),
      evidenceQuote: item.projectRole,
    });
  });

  decks.push({
    id: 'D01',
    code: 'D01',
    group: 'mcq',
    title: '核心概念与端侧架构术语精测',
    subtitle: '基于全项目 34 条真实术语词典（策略硬件 / 端侧视觉 / 协议控制）自动判分单选',
    questionIds: d1Ids,
    mcqCount: d1Ids.length,
    openCount: 0,
  });

  // Deck 2: W2 7 Hardware Fault Cases + 10 Data Provenance MCQs
  const d2Ids: string[] = [];
  const w2List = Object.values(W2_CASE_PLAIN_DESCRIPTIONS);
  w2List.forEach((item, idx) => {
    const distractors = pickDistractors(w2List, idx, idx + 41, 3);
    const allChoices = [
      { isCorrect: true, text: item.summary },
      ...distractors.map((d) => ({ isCorrect: false, text: d.summary })),
    ];
    const shift = (idx * 5 + 1) % allChoices.length;
    const rotated = [...allChoices.slice(shift), ...allChoices.slice(0, shift)];
    const letters = ['A', 'B', 'C', 'D'];
    let answerKey = 'A';
    const options: QuizOption[] = rotated.map((c, i) => {
      const key = letters[i];
      if (c.isCorrect) answerKey = key;
      return { key, text: c.text };
    });

    const qid = `W2-${item.caseId}`;
    d2Ids.push(qid);
    questions.push({
      id: qid,
      deckId: 'D02',
      deckCode: 'D02',
      type: '单选题',
      tag: '真机异常用例',
      title: `W2 真机用例 ${item.caseId}：${item.name}`,
      stem: `在 Redmi Note 14 Pro+ 真机联调 MiniCam 0.2.0 实跑的 7 项自动测试用例中，用例 ${item.caseId}「${item.name}」的核心检查内容与预期结果是哪一项？`,
      options,
      answerKey,
      answerText: `用例 ${item.caseId}（${item.name}）检查要求：${item.summary}`,
      sourceLabel: 'W2 真机 7 项测试用例实测记录',
      slideNum: 8,
      slideImage: slideImageOf(8),
      evidenceQuote: item.summary,
    });
  });

  DATA_PROVENANCE_TABLE.forEach((row, idx) => {
    const distractors = pickDistractors(DATA_PROVENANCE_TABLE, idx, idx + 83, 3);
    const allChoices = [
      { isCorrect: true, text: `${row.levelLabel} · ${row.values}` },
      ...distractors.map((d) => ({ isCorrect: false, text: `${d.levelLabel} · ${d.values}` })),
    ];
    const shift = (idx * 3 + 2) % allChoices.length;
    const rotated = [...allChoices.slice(shift), ...allChoices.slice(0, shift)];
    const letters = ['A', 'B', 'C', 'D'];
    let answerKey = 'A';
    const options: QuizOption[] = rotated.map((c, i) => {
      const key = letters[i];
      if (c.isCorrect) answerKey = key;
      return { key, text: c.text };
    });

    const qid = `PR-${String(idx + 1).padStart(2, '0')}`;
    d2Ids.push(qid);
    questions.push({
      id: qid,
      deckId: 'D02',
      deckCode: 'D02',
      type: '单选题',
      tag: '数据出处诚实核对',
      title: `第 ${String(row.slideNum).padStart(2, '0')} 页图表数据性质核对`,
      stem: `关于汇报 PPT 第 ${String(row.slideNum).padStart(2, '0')} 页「${row.item}」，下列哪一项准确对应其真实数据性质与核心数值？`,
      options,
      answerKey,
      answerText: `数据性质：${row.levelLabel}\n关键数值：${row.values}\n确切出处：${row.exactSource}\n\n评委追问稳妥表述：${row.judgeSafeWording}`,
      sourceLabel: `汇报第 ${String(row.slideNum).padStart(2, '0')} 页数据出处总表`,
      slideNum: row.slideNum,
      slideImage: slideImageOf(row.slideNum),
      evidenceQuote: row.judgeSafeWording,
    });
  });

  decks.push({
    id: 'D02',
    code: 'D02',
    group: 'mcq',
    title: 'W2 真机故障用例与数据出处单选',
    subtitle: '7 项真机实测异常用例 F00–F06 与全 10 页图表诚实数据出处单选训练',
    questionIds: d2Ids,
    mcqCount: d2Ids.length,
    openCount: 0,
  });

  // Decks 3–5: All 41 Defense Q&As from REPORT_SLIDES grouped across slides 1-4, 5-7, 8-10
  const slideDeckSpecs: Array<{
    id: string;
    code: string;
    title: string;
    subtitle: string;
    slides: number[];
  }> = [
    {
      id: 'D03',
      code: 'D03',
      title: '第 01–04 页答辩精讲：总览、路线、硬件与评测红线',
      subtitle: '覆盖首周进展、B/A 路线取舍、购一借余核算与双门控评测标准高频追问',
      slides: [1, 2, 3, 4],
    },
    {
      id: 'D04',
      code: 'D04',
      title: '第 05–07 页答辩精讲：端侧模型选型与真机实测视频',
      subtitle: '覆盖规划消融、25 组模型骁龙真机对比、U2Netp/VitTrack 原理与实拍 120 帧数据',
      slides: [5, 6, 7],
    },
    {
      id: 'D05',
      code: 'D05',
      title: '第 08–10 页答辩精讲：状态机重拍、压测与 30Hz 预算',
      subtitle: '覆盖受控原语门控、126.38 秒压测延迟与内存、UDP/HTTP 协议与单帧 17.35ms 预算',
      slides: [8, 9, 10],
    },
  ];

  for (const spec of slideDeckSpecs) {
    const ids: string[] = [];
    const targetSlides = REPORT_SLIDES.filter((s) => spec.slides.includes(s.slideNum));
    for (const slide of targetSlides) {
      for (const qa of slide.qas) {
        ids.push(qa.id);
        questions.push({
          id: qa.id,
          deckId: spec.id,
          deckCode: spec.code,
          type: '答辩问答题',
          tag: qa.tag,
          title: `${slide.pageLabel} · ${slide.section}`,
          stem: qa.question,
          options: [],
          answerText: qa.answer,
          sourceLabel: `${slide.pageLabel}「${slide.title}」`,
          slideNum: slide.slideNum,
          slideImage: slide.imagePath,
          evidenceQuote: slide.coreMessage,
        });
      }
    }
    decks.push({
      id: spec.id,
      code: spec.code,
      group: 'defense',
      title: spec.title,
      subtitle: spec.subtitle,
      questionIds: ids,
      mcqCount: 0,
      openCount: ids.length,
    });
  }

  cachedDataset = { decks, questions };
  return cachedDataset;
}

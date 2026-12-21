import type { MockQuestion } from '../types';

export interface DsKnowledgeNode {
  id: string;
  chapterId: 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'ch5' | 'ch6';
  label: string;
  patterns: RegExp[];
  coreKeywords: string[];
  sectionHints: string[];
}

export const DS_KNOWLEDGE_TAXONOMY: readonly DsKnowledgeNode[] = [
  {
    id: 'ch1-calib-geometry',
    chapterId: 'ch1',
    label: '6.1 空间视场标定、正面法向 ≤20° 与公转 ≥25°',
    patterns: [/(6\.1|视场标定|正面法线|法向|20°|25°|公转|俯视图|右侧专用标记|机位复现)/i],
    coreKeywords: ['视场标定', '正面法线', '公转', '俯视图', '右侧专用标记'],
    sectionHints: ['1.1', '1.2'],
  },
  {
    id: 'ch1-camera-pose',
    chapterId: 'ch1',
    label: '相机内外参、PnP、ArUco/AprilTag 与手眼标定',
    patterns: [/(内参|外参|pnp|aruco|apriltag|手眼标定|畸变|单应|齐次变换|se\(3\)|旋转矩阵)/i],
    coreKeywords: ['内参', '外参', '手眼标定', 'ArUco', 'PnP'],
    sectionHints: ['1.3', '1.4'],
  },
  {
    id: 'ch2-arm-esp32',
    chapterId: 'ch2',
    label: '3D 打印机械臂、ESP32、MicroPython 与 Thonny',
    patterns: [/(3d打印|机械臂|众灵|esp32|micropython|thonny|舵机|pwm|串口|com口|固件)/i],
    coreKeywords: ['ESP32', 'MicroPython', 'Thonny', '舵机', '机械臂'],
    sectionHints: ['2.1', '2.2'],
  },
  {
    id: 'ch2-kinematics-safety',
    chapterId: 'ch2',
    label: '机械臂正逆运动学、限位安全与 0.3s 停机保护',
    patterns: [/(运动学|正运动学|逆运动学|dh参数|限位|急停|0\.3s|防堵转|供电|pid)/i],
    coreKeywords: ['逆运动学', 'DH参数', '限位', '急停', '0.3s'],
    sectionHints: ['2.3', '2.4'],
  },
  {
    id: 'ch3-dual-phone-http',
    chapterId: 'ch3',
    label: '双机协作 MiniCam HTTP :8765 与 MJPEG 拉流',
    patterns: [/(minicam|8765|双机|摄影手机|计算手机|mjpeg|http|\/api\/|状态机|start_record|stop_record)/i],
    coreKeywords: ['MiniCam', '8765', '双机通信', 'HTTP', 'MJPEG'],
    sectionHints: ['3.1', '3.2'],
  },
  {
    id: 'ch3-udp-protocol',
    chapterId: 'ch3',
    label: 'UDP :9876 高频控制包、One-by-One JSON 与 RLDS/ROS2',
    patterns: [/(9876|udp|one-by-one|rlds|ros2|heartbeat|心跳|超时|serial_timeout|pending_confirm)/i],
    coreKeywords: ['9876', 'UDP', 'One-by-One', 'RLDS', 'ROS2'],
    sectionHints: ['3.3', '3.4'],
  },
  {
    id: 'ch4-edge-vision',
    chapterId: 'ch4',
    label: '端侧视觉 U2Netp 首帧起框与 VitTrack 高频跟拍',
    patterns: [/(vittrack|u2netp|nanotrack|nanodet|smolvla|effsam|iou|交并比|11\.99|0\.968|0\.68|高通|sm7635)/i],
    coreKeywords: ['VitTrack', 'U2Netp', 'IoU', 'NanoTrack', 'SM7635'],
    sectionHints: ['4.1', '4.2'],
  },
  {
    id: 'ch4-mp4-quality',
    chapterId: 'ch4',
    label: 'MP4 tkhd 旋转矩阵、拉普拉斯防过曝与遮挡门控',
    patterns: [/(tkhd|ffprobe|display_rotation|横竖屏|拉普拉斯|laplacian|过曝|反光|pp-ocr|遮挡|idsw|1\.15)/i],
    coreKeywords: ['tkhd', 'ffprobe', '拉普拉斯', '过曝', '遮挡'],
    sectionHints: ['4.3', '4.4'],
  },
  {
    id: 'ch5-qa-faults',
    chapterId: 'ch5',
    label: '10 类故障注入、独立核验 FLT-09 与 5 轮盲测反重放',
    patterns: [/(flt-|故障注入|误报完成|反重放|sha-256|盲测|5轮|4\/5|原始分母|verify_outcome)/i],
    coreKeywords: ['FLT-09', '误报完成', '反重放', 'SHA-256', '盲测'],
    sectionHints: ['5.1', '5.2'],
  },
  {
    id: 'ch5-senior-review',
    chapterId: 'ch5',
    label: '学长评审五组数据修订、309 仓库规范与周四考核标准',
    patterns: [/(五组|309|1800|600|复用率|0\.92|15750|126|51\.00|评审|学长|南沙|4090d)/i],
    coreKeywords: ['309仓库', '五组修正', '学长评审', '4090D'],
    sectionHints: ['5.3', '5.4'],
  },
  {
    id: 'ch6-papers-vla',
    chapterId: 'ch6',
    label: '2026 顶会 100 篇精读、pi1 架构与 GPT-6.3 端云对照',
    patterns: [/(100篇|顶会|cvpr|icra|corl|iclr|pi1|vla|gpt-6\.3|active perception|nbv|端云|深蓝|粤嵌|文泉学堂|索书号)/i],
    coreKeywords: ['100篇顶会', 'pi1', 'GPT-6.3', '课程计划', '广工图书馆'],
    sectionHints: ['6.1', '6.2'],
  },
] as const;

const NODE_BY_ID: Record<string, DsKnowledgeNode> = Object.fromEntries(
  DS_KNOWLEDGE_TAXONOMY.map((n) => [n.id, n]),
);

const STOP_KWS = new Set(['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', '飞触', '项目', '测试']);

export interface DsClassificationProfile {
  categories: string[];
  categoryLabels: string[];
  corpusIds: Set<string>;
  sections: Set<string>;
  pptRefs: Array<{ docFile: string; slideNum: number }>;
  keywords: Set<string>;
}

function normalizeSectionPrefix(sec?: string): string | null {
  if (!sec) return null;
  const m = sec.match(/(\d+\.\d+(?:\.\d+)?)/);
  return m ? m[1] : null;
}

function extractTokens(text: string): Set<string> {
  const out = new Set<string>();
  const parts = text
    .split(/[\s/、，,：:；;·\-—()（）【】《》「」+=*]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2 && !STOP_KWS.has(t) && !/^\d+$/.test(t));
  for (const p of parts) out.add(p);
  return out;
}

export function isObjectiveQuestion(q: MockQuestion): boolean {
  return Boolean(q.answerKeys && q.answerKeys.length > 0) && q.type === '选择题';
}

export function classifyDsQuestion(q: MockQuestion): DsClassificationProfile {
  const hay = [
    q.stemMarkdown,
    q.options.map((o) => o.text).join(' '),
    q.searchKeyword ?? '',
    q.sourceLabel ?? '',
    q.answerMarkdown.slice(0, 380),
  ].join(' ');

  const corpusIds = new Set<string>();
  const sections = new Set<string>();
  for (const a of q.anchors ?? []) {
    if (a.corpusId) corpusIds.add(a.corpusId);
    const sp = normalizeSectionPrefix(a.section);
    if (sp) sections.add(sp);
  }
  for (const r of q.textbookRefs ?? []) {
    if (r.corpusId) corpusIds.add(r.corpusId);
  }

  const pptRefs = (q.pptAnchors ?? []).map((p) => ({
    docFile: p.docFile,
    slideNum: p.slideNum,
  }));

  const scored: Array<{ id: string; score: number }> = [];
  for (const node of DS_KNOWLEDGE_TAXONOMY) {
    let sc = 0;
    for (const pat of node.patterns) {
      if (pat.test(hay)) sc += 6;
    }
    if (q.chapterId === node.chapterId && sc > 0) sc += 4;
    if (sc >= 3) scored.push({ id: node.id, score: sc });
  }

  scored.sort((a, b) => b.score - a.score);
  const topScore = scored[0]?.score ?? 0;
  const categories = scored
    .filter((c, i) => i === 0 || (i < 2 && c.score >= Math.max(10, topScore - 1)))
    .map((c) => c.id);

  if (categories.length === 0) {
    const chFallback: Record<string, string> = {
      ch1: 'ch1-calib-geometry',
      ch2: 'ch2-arm-esp32',
      ch3: 'ch3-dual-phone-http',
      ch4: 'ch4-edge-vision',
      ch5: 'ch5-qa-faults',
      ch6: 'ch6-papers-vla',
    };
    const fb = chFallback[q.chapterId];
    if (fb) categories.push(fb);
  }

  const keywords = extractTokens(`${q.searchKeyword ?? ''}`);
  return {
    categories,
    categoryLabels: categories.map((id) => NODE_BY_ID[id]?.label ?? id),
    corpusIds,
    sections,
    pptRefs,
    keywords,
  };
}

export interface RelatedDsMatch {
  question: MockQuestion;
  score: number;
  reasons: string[];
}

export function findAllRelatedDsQuestions(
  missed: MockQuestion,
  allQuestions: MockQuestion[],
  excludeDedupeKeys: Set<string>,
  profileCache?: Map<string, DsClassificationProfile>,
): { triggerProfile: DsClassificationProfile; matches: RelatedDsMatch[] } {
  const getProfile = (q: MockQuestion) => {
    const cached = profileCache?.get(q.dedupeKey);
    if (cached) return cached;
    const p = classifyDsQuestion(q);
    profileCache?.set(q.dedupeKey, p);
    return p;
  };

  const triggerProfile = getProfile(missed);
  const triggerCatSet = new Set(triggerProfile.categories);
  const missedIsObj = isObjectiveQuestion(missed);
  const seen = new Set<string>(excludeDedupeKeys);
  seen.add(missed.dedupeKey);

  const matches: RelatedDsMatch[] = [];
  for (const cand of allQuestions) {
    if (seen.has(cand.dedupeKey)) continue;
    if (missedIsObj && !isObjectiveQuestion(cand)) continue;
    const cp = getProfile(cand);
    const sharedCats = cp.categories.filter((c) => triggerCatSet.has(c));
    if (sharedCats.length > 0 || cand.chapterId === missed.chapterId) {
      const score = sharedCats.length > 0 ? 44 * sharedCats.length : 12;
      const reasons =
        sharedCats.length > 0
          ? [`同知识点：${sharedCats.map((id) => NODE_BY_ID[id]?.label ?? id).join(' / ')}`]
          : ['同模块巩固'];
      seen.add(cand.dedupeKey);
      matches.push({ question: cand, score, reasons });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return { triggerProfile, matches: matches.slice(0, 12) };
}

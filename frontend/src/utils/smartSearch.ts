const SYNONYM_MAP: Record<string, string[]> = {
  标定: ['视场标定', '6.1', '外参', '手眼标定', '俯视图', '旋转矩阵', '右侧专用标记'],
  '6.1': ['视场标定', '机位复现', '俯视图', '右侧专用标记', '论文31-40'],
  机械臂: ['3d打印机械臂', '众灵', 'esp32', 'micropython', 'thonny', '舵机', '6自由度'],
  esp32: ['micropython', 'thonny', 'udp', '9876', '串口', '3d打印机械臂', 'pwm'],
  双机: ['minicam', '8765', '9876', '摄影手机', '计算手机', 'http', 'udp', 'mjpeg'],
  minicam: ['8765', '双机通信', '摄影手机', '录像', 'mjpeg', 'http'],
  vittrack: ['跟拍', '11.99', '0.68', '端侧视觉', 'u2netp', '交并比', 'iou'],
  u2netp: ['首帧起框', '显著性分割', '4.36', '0.968', 'vittrack'],
  遮挡: ['全遮挡', 'idsw', 'id跳变', '0.3s', '停机', '门控', 'flt-07'],
  tkhd: ['旋转矩阵', '横竖屏', 'display_rotation', 'mp4', 'ffprobe', 'rotation'],
  学长: ['评审', '五组', '仓库', '100篇', 'gpt-6.3', '聊天记录'],
  深蓝: ['深蓝学院', '课程', 'slam', '手眼标定', '多视图几何', 'ros2', 'opencv', 'vla'],
  粤嵌: ['粤嵌实训', '单片机', 'esp32', '串口', 'linux', 'socket', 'tcp', 'udp', 'c++'],
  广工: ['图书馆', '索书号', '文泉学堂', '京东读书', '大学城', '揭阳', '借书'],
  论文: ['顶会', '100篇', '2026', 'cvpr', 'icra', 'iclr', 'corl', 'rss', '11-20', '31-40'],
  rlds: ['one-by-one', 'json', 'ros2', 'open-x', 'smolvla', 'pi1'],
  pi1: ['vla', '4090d', '南沙', '端侧调整', '边学边做'],
  误报: ['flt-09', '误报完成', 'false_positive', '独立核验', 'verify_outcome'],
  重放: ['flt-08', '反重放', 'sha-256', '盲测', '5轮'],
  清晰度: ['拉普拉斯', 'laplacian', '过曝', '反光', 'pp-ocrv3', '2.0s'],
};

const SHORT_SHORTHAND_KEYS = new Set(['标定', '双机', '遮挡', '深蓝', '粤嵌', '广工', '论文', '学长']);

const FALSE_COMPOUND_GUARD: Record<string, RegExp> = {};

const PINYIN_INITIALS: Record<string, string[]> = {
  bd: ['标定', '视场标定', '6.1'],
  jxb: ['机械臂', '3D打印机械臂'],
  sjtx: ['双机通信', 'MiniCam'],
  slxy: ['深蓝学院'],
  yq: ['粤嵌'],
  ggtsg: ['广工图书馆', '索书号'],
  wqxt: ['文泉学堂'],
  jdds: ['京东读书'],
  xzps: ['学长评审', '五组修正'],
  dc: ['端侧视觉', 'VitTrack'],
  mc: ['盲测', '5轮盲测'],
  zd: ['遮挡', 'ID跳变'],
};

const FUZZY_ASCII_TERMS = [
  'vittrack',
  'u2netp',
  'nanotrack',
  'nanodet',
  'esp32',
  'micropython',
  'thonny',
  'minicam',
  'tkhd',
  'ffprobe',
  'opencv',
  'rlds',
  'ros2',
  'smolvla',
  'laplacian',
  'aruco',
  'apriltag',
  'udp',
  'http',
];

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      diffs += 1;
      if (diffs > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  return diffs + (a.length - i) + (b.length - j) <= 1;
}

export interface ExpandedQuery {
  raw: string;
  terms: string[];
  expandedAliases: string[];
  isShortAlias: boolean;
  exactOnly: boolean;
  availableAliases: string[];
}

export function expandSearchQuery(
  rawQuery: string,
  options?: { exactOnly?: boolean },
): ExpandedQuery {
  const raw = rawQuery.trim().toLowerCase();
  const exactOnly = Boolean(options?.exactOnly);
  if (!raw) {
    return {
      raw: '',
      terms: [],
      expandedAliases: [],
      isShortAlias: false,
      exactOnly,
      availableAliases: [],
    };
  }

  const available = new Set<string>();
  const addAvailable = (val: string) => {
    const low = val.toLowerCase();
    if (low !== raw) available.add(val);
  };

  if (SYNONYM_MAP[raw]) SYNONYM_MAP[raw].forEach(addAvailable);
  if (PINYIN_INITIALS[raw]) PINYIN_INITIALS[raw].forEach(addAvailable);
  if (/^[a-z0-9]{4,}$/.test(raw)) {
    for (const candidate of FUZZY_ASCII_TERMS) {
      if (candidate !== raw && editDistanceAtMostOne(raw, candidate)) {
        addAvailable(candidate);
        if (SYNONYM_MAP[candidate]) SYNONYM_MAP[candidate].forEach(addAvailable);
      }
    }
  }

  const availableAliases = Array.from(available);
  const isShortAlias = !exactOnly && SHORT_SHORTHAND_KEYS.has(raw) && availableAliases.length > 0;

  if (exactOnly) {
    return {
      raw,
      terms: [raw],
      expandedAliases: [],
      isShortAlias: false,
      exactOnly: true,
      availableAliases,
    };
  }

  const terms: string[] = [];
  if (isShortAlias) {
    terms.push(raw);
    availableAliases.forEach((a) => terms.push(a.toLowerCase()));
  } else {
    terms.push(raw);
    availableAliases.forEach((a) => terms.push(a.toLowerCase()));
  }

  return {
    raw,
    terms: Array.from(new Set(terms)),
    expandedAliases: availableAliases,
    isShortAlias,
    exactOnly: false,
    availableAliases,
  };
}

function matchesStandaloneShort(lowHaystack: string, shortTerm: string): boolean {
  if (!lowHaystack.includes(shortTerm)) return false;
  const guard = FALSE_COMPOUND_GUARD[shortTerm];
  if (!guard) return true;
  const cleaned = lowHaystack.replace(new RegExp(guard.source, 'g'), ' ');
  return cleaned.includes(shortTerm);
}

export function scoreSmartText(haystack: string, expanded: ExpandedQuery): number {
  if (expanded.terms.length === 0) return 3;
  const low = haystack.toLowerCase();

  if (expanded.exactOnly) {
    return low.includes(expanded.raw) ? 3 : 0;
  }

  if (expanded.raw && low.includes(expanded.raw)) return 3;
  for (const a of expanded.expandedAliases) {
    if (low.includes(a.toLowerCase())) return 1;
  }
  if (expanded.isShortAlias && matchesStandaloneShort(low, expanded.raw)) return 2;
  return 0;
}

export function matchesSmartText(haystack: string, expanded: ExpandedQuery): boolean {
  return scoreSmartText(haystack, expanded) > 0;
}

export function pickHighlightTerm(haystack: string, expanded: ExpandedQuery): string | undefined {
  if (expanded.terms.length === 0) return undefined;
  const low = haystack.toLowerCase();
  if (expanded.exactOnly) return low.includes(expanded.raw) ? expanded.raw : undefined;
  if (expanded.raw && low.includes(expanded.raw)) return expanded.raw;
  for (const a of expanded.expandedAliases) {
    if (low.includes(a.toLowerCase())) return a;
  }
  return undefined;
}

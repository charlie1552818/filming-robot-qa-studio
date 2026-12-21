export interface ParsedPptChip {
  docFile: string;
  slideNum: number;
  label: string;
}

const DECK_LABELS: Record<string, string> = {
  'week1-report.pptx': '第1周汇报PPT',
  'arm-quickstart.pptx': '3D机械臂上手PPT',
  'esp32-env.pdf': 'ESP32环境PDF',
  'dingning-report.pdf': '技术路线报告PDF',
};

const CHAPTER_TO_DECK: Record<string, string> = {
  ch1: 'week1-report.pptx',
  ch2: 'arm-quickstart.pptx',
  ch3: 'esp32-env.pdf',
  ch4: 'week1-report.pptx',
  ch5: 'week1-report.pptx',
  ch6: 'dingning-report.pdf',
};

export function parsePptRefChips(refText: string, chapterId: string): ParsedPptChip[] {
  const chips: ParsedPptChip[] = [];
  const seen = new Set<string>();

  const re =
    /(week1-report\.pptx|arm-quickstart\.pptx|esp32-env\.pdf|dingning-report\.pdf)(?:\s*(?:S|P)(\d+)(?:[–-](?:S|P)?(\d+))?)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(refText)) !== null) {
    const docFile = m[1];
    const shortName = DECK_LABELS[docFile] ?? docFile;
    const slideNum = m[2] ? parseInt(m[2], 10) : 1;
    const rangeEnd = m[3] ? `~${parseInt(m[3], 10)}` : '';
    const key = `${docFile}:${slideNum}`;
    if (seen.has(key)) continue;
    seen.add(key);
    chips.push({
      docFile,
      slideNum,
      label: m[2] ? `${shortName} 第${slideNum}${rangeEnd}页` : `${shortName} 首页`,
    });
  }

  if (chips.length === 0) {
    const fallbackDeck = CHAPTER_TO_DECK[chapterId] ?? 'week1-report.pptx';
    const shortName = DECK_LABELS[fallbackDeck] ?? fallbackDeck;
    chips.push({
      docFile: fallbackDeck,
      slideNum: 1,
      label: `${shortName} 第1页`,
    });
  }

  return chips.slice(0, 3);
}

import type {
  Chapter,
  CorpusRecord,
  MaterialsManifest,
  MockExamDataset,
  NotesCorpusRecord,
  PptCorpusRecord,
  StudyData,
} from '../types';
import type {
  DataProvenanceRow,
  EdgeBenchmarkEvidence,
  ForksBundle,
  GlossaryItem,
  MentorCheckinReportData,
  ReportSlideGuide,
  SlideQAItem,
  StudioDataset,
  TwoMinuteSoakReport,
  W2FaultAuditSummary,
  W2PlainCaseDesc,
} from '../types.qa';

export interface StudyCardSummary {
  id: string;
  chapterId: string;
  title: string;
  syllabusTag: string;
  anchorCount: number;
  searchText: string;
}

export interface StudyProblemSummary {
  id: string;
  chapterId: string;
  title: string;
  sourceBadge: string;
  typeLabel: string;
  searchText: string;
}

export interface StudyIndex {
  meta: StudyData['meta'];
  chapters: Chapter[];
  cardIndex: StudyCardSummary[];
  problemIndex: StudyProblemSummary[];
}

export interface MindMapMeta {
  id: string;
  label: string;
  vaultFile: string;
  downloadName: string;
  chapterId: string;
  caption: string;
}

export interface MindMapHotspot {
  id: string;
  mapId: string;
  role: 'root' | 'branch' | 'leaf';
  x: number;
  y: number;
  w: number;
  h: number;
  shortTitle: string;
  label: string;
  chapterId: string;
  corpusIds: string[];
  badge?: string;
  linkedProblemId?: string;
  pptRef?: {
    docFile: string;
    slideNum: number;
    label: string;
  };
}

export interface RenderedChapterBlueprint {
  chapterId: string;
  layerTag: string;
  sectionsHtml: string[];
  formulasHtml: string[];
  examTrapsHtml: string;
  pptFile: string;
  textbookDoc: string;
}

export interface RenderedStructureRow {
  struct: string;
  relationHtml: string;
  storageHtml: string;
  accessHtml: string;
  mutateHtml: string;
  examUseHtml: string;
}

export interface RenderedSortRow {
  name: string;
  avgHtml: string;
  bestHtml: string;
  worstHtml: string;
  spaceHtml: string;
  stable: string;
  noteHtml: string;
}

export type CramCategoryId =
  | 'instructor'
  | 'formulas'
  | 'units'
  | 'corollaries'
  | 'conclusions'
  | 'templates'
  | 'playbooks';

export type CramRoiTier = 'S' | 'A';

export interface CramTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface CramItem {
  id: string;
  category: CramCategoryId;
  roi: CramRoiTier;
  chapterId: string;
  chapterLabel: string;
  title: string;
  recallPrompt: string;
  coreAnswer: string;
  mnemonic: string;
  pitfall: string;
  code?: string;
  table?: CramTable;
  corpusId?: string;
  problemId?: string;
  topicId?: string;
  tags: string[];
}

export interface CramCategoryMeta {
  id: CramCategoryId;
  label: string;
  shortLabel: string;
  tagline: string;
  roiHint: string;
}

export type FormulaCategoryId = 'structure' | 'operation' | 'algorithm';
export type TopicGroupId = 'linear' | 'tree' | 'graph';

export interface FormulaItem {
  id: string;
  category: FormulaCategoryId;
  chapterLabel: string;
  name: string;
  formulaLatex: string;
  explanation: string;
  pitfall: string;
  corpusId: string;
  problemId?: string;
}

export interface CodeBlankPiece {
  code?: string;
  blank?: {
    id: string;
    label: string;
    answer: string;
    explain: string;
  };
}

export interface CodeBlankExercise {
  id: string;
  title: string;
  lang?: string;
  caption: string;
  pieces: CodeBlankPiece[];
}

export interface TopicComparisonTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface SpecialTopic {
  id: string;
  num: number;
  group: TopicGroupId;
  groupLabel: string;
  examWeight: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  keyTakeaways: Array<{ label: string; body: string }>;
  tables?: TopicComparisonTable[];
  codeBlanks?: CodeBlankExercise[];
  pitfalls: string[];
  textbookCorpusIds: string[];
  pptRef?: { docFile: string; slideNum: number; label: string };
  relatedProblemIds: string[];
  drillRule: {
    label: string;
    chapters: string[];
    pattern: string;
    maxCount: number;
  };
}

export interface FormulaCategoryMeta {
  id: FormulaCategoryId;
  title: string;
  subtitle: string;
}

export interface PptPdfMapEntry {
  pdfUrl: string;
  totalSlides: number;
  displayName: string;
  downloadName?: string;
  downloadVaultPath?: string;
}

export interface DecryptedStudyBundle {
  studyIndex: StudyIndex;
  studyData: StudyData;
  mindMaps: MindMapMeta[];
  mindMapHotspots: Record<string, MindMapHotspot[]>;
  mindMapHotspotById: Record<string, MindMapHotspot>;
  chapterBlueprints: RenderedChapterBlueprint[];
  structureCompareRows: RenderedStructureRow[];
  sortCompareRows: RenderedSortRow[];
  cramCategoryMeta: CramCategoryMeta[];
  cramItems: CramItem[];
  formulaCategoryMeta: FormulaCategoryMeta[];
  formulas: FormulaItem[];
  specialTopics: SpecialTopic[];
  mockExamDataset: MockExamDataset;
  materialsManifest: MaterialsManifest;
  pptPdfMap: Record<string, PptPdfMapEntry>;
}

export interface DecryptedQaBundle {
  studioDataset: StudioDataset;
  forksBundle: ForksBundle;
  edgeBenchmark: EdgeBenchmarkEvidence;
  soakReport: TwoMinuteSoakReport;
  w2FaultSummary: W2FaultAuditSummary;
  mentorCheckinReport: MentorCheckinReportData;
  w2PlainDescriptions: Record<string, W2PlainCaseDesc>;
  reportSlides: ReportSlideGuide[];
  glossaryTerms: GlossaryItem[];
  dataProvenanceTable: DataProvenanceRow[];
  allSlideQas: SlideQAItem[];
}

export interface DecryptedCorpusBundle {
  corpus: CorpusRecord[];
  pptCorpus: PptCorpusRecord[];
  notesCorpus: NotesCorpusRecord[];
}

let studyBundleCache: DecryptedStudyBundle | null = null;
let qaBundleCache: DecryptedQaBundle | null = null;
let corpusBundleCache: DecryptedCorpusBundle | null = null;

export function setDecryptedStudyBundle(bundle: DecryptedStudyBundle): void {
  studyBundleCache = bundle;
}

export function getDecryptedStudyBundle(): DecryptedStudyBundle | null {
  return studyBundleCache;
}

export function setDecryptedQaBundle(bundle: DecryptedQaBundle): void {
  qaBundleCache = bundle;
}

export function getDecryptedQaBundle(): DecryptedQaBundle | null {
  return qaBundleCache;
}

export function setDecryptedCorpusBundle(bundle: DecryptedCorpusBundle): void {
  corpusBundleCache = bundle;
}

export function getDecryptedCorpusBundle(): DecryptedCorpusBundle | null {
  return corpusBundleCache;
}

export function clearVaultRuntimeStore(): void {
  studyBundleCache = null;
  qaBundleCache = null;
  corpusBundleCache = null;
}

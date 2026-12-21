export type SourceKind = 'word_textbook' | 'ppt';

export type DiagramType =
  | 'stack_pop'
  | 'lower_tri_654'
  | 'sparse_transpose'
  | 'kmp_next'
  | 'btree_654'
  | 'huffman_654'
  | 'chain_stack_592'
  | 'mst_592'
  | 'aoe_592'
  | 'maze_592';

export interface Chapter {
  id: string;
  num: number;
  title: string;
  syllabusScope: string;
  pptSource: string;
  recommendedExercises: string;
  summary: string;
}

export interface TextbookLocator {
  corpusId: string;
  sourceKind: SourceKind;
  docFile: string;
  paraIndex: number;
  chapter: string;
  section: string;
  subHeading: string;
  page: string;
  searchPrefix: string;
}

export interface VerbatimCitation extends TextbookLocator {
  fullText: string;
  quote: string;
}

export interface CardAnchor extends TextbookLocator {
  fullText: string;
  highlight: string;
  marginNote: string;
  priorityTag?: string;
}

export interface QuestionTextbookRef {
  corpusId: string;
  priorityTag?: string;
  topicTag?: string;
  marginNote?: string;
  highlightOverride?: string;
}

export interface KnowledgeCard {
  id: string;
  chapterId: string;
  syllabusTag: string;
  title: string;
  pptPriority: {
    source: string;
    points: string[];
    diffNote: string;
  };
  anchors: CardAnchor[];
  linkedProblems: string[];
}

export interface ProblemTrigger {
  stemClause: string;
  knowledgePoint: string;
  why: string;
  locator: TextbookLocator;
}

export interface McqOption {
  label: string;
  optionText: string;
  isCorrect: boolean;
  kind: 'textbook' | 'derivation' | 'ppt_priority';
  derivedFromDefinition?: string;
  citations: VerbatimCitation[];
  teacherWalkthrough: string;
  marginNote: string;
  examReadyVerdict: string;
}

export interface WalkthroughStep {
  kind: 'textbook' | 'derivation' | 'ppt_priority';
  derivedFromDefinition?: string;
  title: string;
  citations: VerbatimCitation[];
  teacherWalkthrough: string;
  marginNote: string;
}

export interface AnnotationBundleItem {
  id: string;
  sourceTag: string;
  locationLabel: string;
  corpusId: string | null;
  searchPrefix: string | null;
  note: string;
}

export interface Problem {
  id: string;
  chapterId: string;
  sourceBadge: string;
  type: 'mcq' | 'short_answer' | 'calculation' | 'comprehensive';
  typeLabel: string;
  pptRef: string;
  diagramType?: DiagramType;
  title: string;
  stem: string;
  correctOption?: string;
  triggers: ProblemTrigger[];
  options?: McqOption[];
  steps: WalkthroughStep[];
  annotationBundle: AnnotationBundleItem[];
  textbookRefs?: QuestionTextbookRef[];
  examReadyAnswer: string;
  closingRecap: {
    oneSentenceCore: string;
    keyConditions: string;
    whyTriggered: string;
  };
}

export interface StudyData {
  meta: {
    courseTitle: string;
    textbookVersion: string;
    examFormat: { name: string; detail: string }[];
    verifiedQuotesCount: number;
    wordParagraphsIndexed: number;
    pptSlidesIndexed: number;
  };
  chapters: Chapter[];
  knowledgeCards: KnowledgeCard[];
  problems: Problem[];
}

export interface CorpusRecord {
  id: string;
  sourceKind: SourceKind;
  docFile: string;
  paraIndex: number;
  chapter: string;
  section: string;
  subHeading: string;
  page: string;
  searchPrefix: string;
  text: string;
}

export interface ProblemAttemptRecord {
  ts: number;
  selected?: string;
  isCorrect?: boolean;
  selfRating?: 'mastered' | 'fuzzy' | 'missed';
  draft?: string;
}

export interface UserAnnotationState {
  checkedIds: Record<string, boolean>;
  customNotes: Record<string, string>;
  solvedProblems: Record<string, boolean>;
  problemDrafts: Record<string, string>;
  problemMcqPicks: Record<string, string>;
  problemRatings: Record<string, 'mastered' | 'fuzzy' | 'missed'>;
  problemAttempts: Record<string, ProblemAttemptRecord[]>;
}

export type MockQuestionType = '选择题' | '解答题';

export interface MockQuestionAnchor {
  corpusId: string;
  sourceKind: SourceKind;
  chapter: string;
  section: string;
  page: string;
  searchPrefix: string;
}

export interface MockQuestionPptAnchor {
  pptId: string;
  docFile: string;
  slideNum: number;
  chapter: string;
  title: string;
  materialUrl: string;
}

export interface MockQuestionOption {
  key: string;
  text: string;
}

export interface MockQuestionErrata {
  tag: string;
  note: string;
  severity: 'warn' | 'info';
}

export interface MockQuestionSourcePdf {
  pdfUrl: string;
  pageNum: number;
  totalPages: number;
  docFile: string;
}

export interface MockQuestion {
  id: string;
  paperId: number;
  num: number;
  type: MockQuestionType;
  score: string;
  stemMarkdown: string;
  options: MockQuestionOption[];
  answerMarkdown: string;
  answerKeys?: string[];
  errata?: MockQuestionErrata;
  hasMermaid: boolean;
  hasDiagram: boolean;
  hasTable: boolean;
  hasMath: boolean;
  dedupeKey: string;
  chapterId: string;
  searchKeyword: string;
  anchors: MockQuestionAnchor[];
  textbookRefs?: QuestionTextbookRef[];
  pptAnchors?: MockQuestionPptAnchor[];
  relatedProblemId?: string;
  diagramType?: DiagramType;
  sourceLabel?: string;
  sourcePdf?: MockQuestionSourcePdf | null;
  isRealExam?: boolean;
  isTeacherPicked?: boolean;
  teacherPickGroup?: 'written_hw' | 'ppt_end_hw' | 'class_exam';
  teacherPickBadge?: string;
  freq: number;
  appearsInPapers: number[];
}

export type ContextDrawerTarget =
  | { kind: 'textbook'; corpusId: string; highlight?: string }
  | { kind: 'ppt'; pptId?: string; docFile?: string; slideNum?: number; highlight?: string }
  | {
      kind: 'pdf';
      pdfUrl: string;
      title: string;
      subtitle?: string;
      pageNum: number;
      totalPages?: number;
      downloadUrl?: string;
      downloadName?: string;
      docKey?: string;
      highlight?: string;
    };

export interface MockPaper {
  id: number;
  title: string;
  questionCount: number;
  totalScore: number;
  typeSummary: string;
  diagramCount: number;
  questionIds: string[];
}

export interface MockExamDataset {
  summary: {
    sourceTitle: string;
    hasOfficialAnswers?: boolean;
    answerNotice: string;
    totalPapers: number;
    totalQuestions: number;
    uniqueQuestions: number;
    repeatedUnique: number;
    gradableCount?: number;
    errataCount?: number;
    warnErrataCount?: number;
    diagramQuestions: number;
    mermaidCount: number;
    tableCount: number;
    mathCount: number;
    typeCounts: Record<string, number>;
    chapterCounts: Record<string, number>;
  };
  papers: MockPaper[];
  questions: MockQuestion[];
}

export interface MockAttemptRecord {
  ts: number;
  mode: 'exam' | 'instant';
  round: number;
  selected?: string[];
  isCorrect?: boolean;
  selfRating?: 'mastered' | 'fuzzy' | 'missed';
  note?: string;
}

export interface MockPaperSubmission {
  id: string;
  paperId: number;
  paperTitle?: string;
  round: number;
  ts: number;
  answeredCount: number;
  totalQuestions: number;
  objectiveCorrect: number;
  objectiveTotal: number;
  subjectiveMastered?: number;
  subjectiveRated?: number;
  subjectiveTotal?: number;
  accuracyPct: number;
  wrongQuestionIds: string[];
  answersSnapshot: Record<string, string[]>;
}

export interface MockPracticeState {
  doneKeys: Record<string, boolean>;
  bookmarkedKeys: Record<string, boolean>;
  selectedOptions: Record<string, string[]>;
  submittedKeys: Record<string, boolean>;
  selfNotes: Record<string, string>;
  selfRatings: Record<string, 'mastered' | 'fuzzy' | 'missed'>;
  attemptHistory: Record<string, MockAttemptRecord[]>;
  paperRounds: Record<number, number>;
  paperSubmissions: MockPaperSubmission[];
}

export interface CourseMaterialFile {
  id: string;
  category: string;
  title: string;
  fileName: string;
  urlPath: string;
  ext: string;
  sizeBytes: number;
  sizeLabel: string;
  chapterId: string;
  indexed: boolean;
  note: string;
  previewPdfUrl?: string;
  pages?: number;
}

export interface MaterialsManifest {
  totalFiles: number;
  totalSizeMB: number;
  pptSlidesIndexed: number;
  textbookParagraphsIndexed?: number;
  syllabusLinesIndexed: number;
  notesPagesIndexed?: number;
  deckCounts: Record<string, number>;
  files: CourseMaterialFile[];
}

export interface NotesCorpusRecord {
  id: string;
  docKey: string;
  docLabel: string;
  docFile: string;
  pdfUrl: string;
  pageNum: number;
  totalPages: number;
  chapterId: string;
  chapter: string;
  title: string;
  text: string;
}

export interface PptCorpusRecord {
  id: string;
  sourceKind: 'ppt' | 'syllabus';
  docFile: string;
  origName?: string;
  materialUrl: string;
  pdfUrl?: string;
  slideNum: number;
  chapterId: string;
  chapter: string;
  title: string;
  text: string;
}

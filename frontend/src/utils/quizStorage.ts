export type SelfRating = 'mastered' | 'fuzzy' | 'missed';

export interface QuizAttemptRecord {
  ts: number;
  mode: 'instant' | 'exam';
  round: number;
  selectedKey?: string;
  isCorrect?: boolean;
  selfRating?: SelfRating;
}

export interface QuizSubmission {
  id: string;
  deckId: string;
  deckTitle: string;
  round: number;
  ts: number;
  objectiveCorrect: number;
  objectiveTotal: number;
  openMastered: number;
  openRated: number;
  accuracyPct: number;
  wrongQuestionIds: string[];
}

export interface QuizPracticeState {
  doneKeys: Record<string, boolean>;
  bookmarkedKeys: Record<string, boolean>;
  selectedOptions: Record<string, string>;
  submittedKeys: Record<string, boolean>;
  selfDrafts: Record<string, string>;
  selfNotes: Record<string, string>;
  selfRatings: Record<string, SelfRating>;
  srsNextDue: Record<string, number>;
  srsStreak: Record<string, number>;
  attemptHistory: Record<string, QuizAttemptRecord[]>;
  deckRounds: Record<string, number>;
  submissions: QuizSubmission[];
}

const QUIZ_STORAGE_KEY = 'filming-qa-studio-quiz-v1';

export function createEmptyQuizState(): QuizPracticeState {
  return {
    doneKeys: {},
    bookmarkedKeys: {},
    selectedOptions: {},
    submittedKeys: {},
    selfDrafts: {},
    selfNotes: {},
    selfRatings: {},
    srsNextDue: {},
    srsStreak: {},
    attemptHistory: {},
    deckRounds: {},
    submissions: [],
  };
}

export function loadQuizState(): QuizPracticeState {
  try {
    const raw = window.localStorage.getItem(QUIZ_STORAGE_KEY);
    if (!raw) return createEmptyQuizState();
    const parsed = JSON.parse(raw) as Partial<QuizPracticeState>;
    return { ...createEmptyQuizState(), ...parsed };
  } catch {
    return createEmptyQuizState();
  }
}

export function saveQuizState(state: QuizPracticeState): void {
  try {
    window.localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function computeNextSrsDue(
  outcome: 'correct' | 'fuzzy' | 'wrong',
  prevStreak: number,
  now = Date.now(),
): { nextDue: number; nextStreak: number } {
  const DAY = 24 * 60 * 60 * 1000;
  if (outcome === 'wrong') return { nextDue: now, nextStreak: 0 };
  if (outcome === 'fuzzy') return { nextDue: now + DAY, nextStreak: Math.max(1, prevStreak) };
  const nextStreak = prevStreak + 1;
  const intervals = [2, 5, 12, 24, 45];
  const days = intervals[Math.min(nextStreak - 1, intervals.length - 1)];
  return { nextDue: now + days * DAY, nextStreak };
}

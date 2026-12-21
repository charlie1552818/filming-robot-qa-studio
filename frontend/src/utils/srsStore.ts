export const SRS_STORAGE_KEY = 'feichu-study-studio-srs-v1';
export const SRS_INTERVAL_DAYS = [1, 3, 7] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SrsItem {
  /** 0 = 1天复习, 1 = 3天复习, 2 = 7天复习, 3 = 已巩固出队 */
  stage: 0 | 1 | 2 | 3;
  nextDueAt: number;
  lastReviewedAt: number;
  wrongCount: number;
}

export type SrsStateMap = Record<string, SrsItem>;

export function loadSrsState(): SrsStateMap {
  try {
    const raw = window.localStorage.getItem(SRS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SrsStateMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSrsState(state: SrsStateMap): void {
  try {
    window.localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Updates spaced-review schedule (1 -> 3 -> 7 days -> graduated) for a question.
 * - Any wrong answer enters/resets to stage 0 (due in 1 day).
 * - A correct answer on an existing SRS item advances its stage (1d -> 3d -> 7d -> mastered).
 */
export function applySrsOutcome(
  prev: SrsStateMap,
  dedupeKey: string,
  isCorrect: boolean,
  now = Date.now(),
): SrsStateMap {
  const existing = prev[dedupeKey];
  if (!isCorrect) {
    return {
      ...prev,
      [dedupeKey]: {
        stage: 0,
        nextDueAt: now + SRS_INTERVAL_DAYS[0] * DAY_MS,
        lastReviewedAt: now,
        wrongCount: (existing?.wrongCount ?? 0) + 1,
      },
    };
  }
  if (!existing || existing.stage === 3) {
    return prev;
  }
  const nextStage = (existing.stage + 1) as 1 | 2 | 3;
  if (nextStage === 3) {
    return {
      ...prev,
      [dedupeKey]: {
        ...existing,
        stage: 3,
        nextDueAt: Number.MAX_SAFE_INTEGER,
        lastReviewedAt: now,
      },
    };
  }
  return {
    ...prev,
    [dedupeKey]: {
      ...existing,
      stage: nextStage,
      nextDueAt: now + SRS_INTERVAL_DAYS[nextStage] * DAY_MS,
      lastReviewedAt: now,
    },
  };
}

export function isSrsDue(item: SrsItem | undefined, now = Date.now()): boolean {
  if (!item || item.stage === 3) return false;
  return item.nextDueAt <= now;
}

export function formatSrsStatus(item: SrsItem | undefined, now = Date.now()): string | null {
  if (!item || item.stage === 3) return null;
  if (item.nextDueAt <= now) return '今日待复习';
  const daysLeft = Math.max(1, Math.ceil((item.nextDueAt - now) / DAY_MS));
  return `${daysLeft} 天后复刷（${SRS_INTERVAL_DAYS[item.stage]}天周期）`;
}

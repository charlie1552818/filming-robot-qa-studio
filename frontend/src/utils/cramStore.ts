export interface CramProgressState {
  memorizedIds: Record<string, boolean>;
  starredIds: Record<string, boolean>;
}

export const CRAM_STORAGE_KEY = 'feichu-study-studio-cram-v1';

export function loadCramProgress(): CramProgressState {
  try {
    const raw = window.localStorage.getItem(CRAM_STORAGE_KEY);
    if (!raw) return { memorizedIds: {}, starredIds: {} };
    const parsed = JSON.parse(raw) as Partial<CramProgressState>;
    return {
      memorizedIds: parsed.memorizedIds ?? {},
      starredIds: parsed.starredIds ?? {},
    };
  } catch {
    return { memorizedIds: {}, starredIds: {} };
  }
}

export function saveCramProgress(state: CramProgressState): void {
  try {
    window.localStorage.setItem(CRAM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

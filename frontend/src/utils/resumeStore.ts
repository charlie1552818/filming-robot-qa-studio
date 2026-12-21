export interface ResumeState {
  lastView?: 'framework' | 'knowledge' | 'problems' | 'mockbank' | 'reader' | 'lab';
  knowledgeCardId?: string;
  knowledgeCardTitle?: string;
  knowledgeCardUpdatedAt?: number;
  problemId?: string;
  problemTitle?: string;
  problemUpdatedAt?: number;
  paperId?: number;
  paperTitle?: string;
  questionIdx?: number;
  paperUpdatedAt?: number;
  updatedAt?: number;
}

const RESUME_KEY = 'feichu-study-studio-resume-v1';

export function loadResumeState(): ResumeState {
  try {
    const raw = window.localStorage.getItem(RESUME_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ResumeState) : {};
  } catch {
    return {};
  }
}

export function saveResumeState(next: ResumeState): void {
  try {
    window.localStorage.setItem(RESUME_KEY, JSON.stringify({ ...next, updatedAt: Date.now() }));
  } catch {
    // ignore storage errors
  }
}

export function clearResumeState(): void {
  try {
    window.localStorage.removeItem(RESUME_KEY);
  } catch {
    // ignore storage errors
  }
}

export function formatRelativeTime(ts?: number, now = Date.now()): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小时前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} 天前`;
  return `${Math.floor(diffDay / 30)} 个月前`;
}

const EXAM_DATE_KEY = 'feichu-study-studio-milestone-date-v1';
const DEFAULT_MILESTONE_DATE = '2026-12-24';

export function loadExamDate(): string {
  try {
    const val = window.localStorage.getItem(EXAM_DATE_KEY);
    if (val === '__cleared__') return '';
    return val && /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : DEFAULT_MILESTONE_DATE;
  } catch {
    return DEFAULT_MILESTONE_DATE;
  }
}

export function saveExamDate(dateStr: string): void {
  try {
    if (!dateStr) {
      window.localStorage.setItem(EXAM_DATE_KEY, '__cleared__');
    } else {
      window.localStorage.setItem(EXAM_DATE_KEY, dateStr);
    }
  } catch {
    // ignore storage errors
  }
}

export function getDaysUntilExam(examDate: string, now = new Date()): number | null {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const [y, m, d] = examDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export interface DailyStudyPlan {
  daysLeft: number;
  chaptersPerDay: number;
  setsPerDay: number;
  dueSrsToday: number;
  summary: string;
}

export function computeDailyPlan(
  daysLeft: number,
  weakChaptersCount: number,
  remainingSetsCount: number,
  dueSrsToday: number,
): DailyStudyPlan {
  const effectiveDays = Math.max(1, daysLeft);
  const chaptersPerDay = Math.max(1, Math.ceil(Math.max(1, weakChaptersCount) / effectiveDays));
  const setsPerDay = Math.max(1, Math.ceil(Math.max(1, remainingSetsCount) / effectiveDays));
  const summary =
    daysLeft <= 0
      ? '阶段演示日冲刺：集中核对 309 仓库交付项、学长评审五组修订数值、6.1 标定数据与真机联动演示。'
      : `每日推进建议：攻克 ${chaptersPerDay} 个模块课程与知识卡 + 完成 ${setsPerDay} 套自测套卷${dueSrsToday > 0 ? ` + 清空今日 ${dueSrsToday} 道到期错题` : ''}。`;
  return {
    daysLeft,
    chaptersPerDay,
    setsPerDay,
    dueSrsToday,
    summary,
  };
}

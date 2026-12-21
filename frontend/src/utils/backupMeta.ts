import type { MockPracticeState, UserAnnotationState } from '../types';
import type { SrsStateMap } from './srsStore';
import type { CramProgressState } from './cramStore';

export const BACKUP_SCHEMA_VERSION = 2;
const BACKUP_META_KEY = 'feichu-study-studio-backup-meta-v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface BackupMetaState {
  lastBackupAt: number | null;
  firstActivityAt: number | null;
  answersSinceBackup: number;
  dismissedUntil: number | null;
}

export function loadBackupMeta(): BackupMetaState {
  try {
    const raw = window.localStorage.getItem(BACKUP_META_KEY);
    if (!raw) {
      return { lastBackupAt: null, firstActivityAt: null, answersSinceBackup: 0, dismissedUntil: null };
    }
    const p = JSON.parse(raw);
    return {
      lastBackupAt: typeof p?.lastBackupAt === 'number' ? p.lastBackupAt : null,
      firstActivityAt: typeof p?.firstActivityAt === 'number' ? p.firstActivityAt : null,
      answersSinceBackup: typeof p?.answersSinceBackup === 'number' ? p.answersSinceBackup : 0,
      dismissedUntil: typeof p?.dismissedUntil === 'number' ? p.dismissedUntil : null,
    };
  } catch {
    return { lastBackupAt: null, firstActivityAt: null, answersSinceBackup: 0, dismissedUntil: null };
  }
}

export function saveBackupMeta(meta: BackupMetaState): void {
  try {
    window.localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

export function shouldRemindBackup(
  meta: BackupMetaState,
  hasAnyProgress: boolean,
  now = Date.now(),
): { due: boolean; reason: string } {
  if (!hasAnyProgress) return { due: false, reason: '' };
  if (meta.dismissedUntil && now < meta.dismissedUntil) return { due: false, reason: '' };
  if (meta.answersSinceBackup >= 50) {
    return {
      due: true,
      reason: `距离上次备份已新增 ${meta.answersSinceBackup} 次作答/打卡，建议导出 JSON 备份以防浏览器清理缓存丢失进度。`,
    };
  }
  const anchor = meta.lastBackupAt ?? meta.firstActivityAt;
  if (anchor && now - anchor >= 7 * DAY_MS) {
    const days = Math.floor((now - anchor) / DAY_MS);
    return {
      due: true,
      reason: `已有 ${days} 天未导出学习进度；本站与同域名课程共用浏览器存储，建议定期备份。`,
    };
  }
  return { due: false, reason: '' };
}

export interface ValidatedBackupPayload {
  schemaVersion: number;
  practiceState?: MockPracticeState;
  userState?: Partial<UserAnnotationState>;
  srsState?: SrsStateMap;
  cramState?: CramProgressState;
  examDate?: string | null;
}

export function validateBackupJson(
  rawText: string,
): { ok: true; data: ValidatedBackupPayload } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: '文件不是合法的 JSON 格式，请确认选择的是本工作台导出的备份文件。' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '备份文件内容结构异常（顶层不是 JSON 对象）。' };
  }

  const obj = parsed as Record<string, unknown>;
  if (typeof obj.app === 'string' && obj.app !== 'feichu-study-studio') {
    return {
      ok: false,
      error: `此备份属于「${obj.app}」，不能导入到「飞触学习（feichu-study-studio）」。`,
    };
  }

  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;
  if (version > BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `备份版本（v${version}）高于当前页面支持的版本（v${BACKUP_SCHEMA_VERSION}），请先刷新页面更新后再导入。`,
    };
  }

  // Support both legacy v1 (top-level MockPracticeState or { practiceState }) and v2 unified backups
  let practiceState: MockPracticeState | undefined;
  if (obj.practiceState && typeof obj.practiceState === 'object') {
    practiceState = obj.practiceState as MockPracticeState;
  } else if (
    'selectedOptions' in obj ||
    'paperSubmissions' in obj ||
    'doneKeys' in obj
  ) {
    practiceState = obj as unknown as MockPracticeState;
  }

  if (practiceState) {
    if (
      practiceState.paperSubmissions !== undefined &&
      !Array.isArray(practiceState.paperSubmissions)
    ) {
      return { ok: false, error: '备份中的交卷记录（paperSubmissions）格式损坏，已取消导入以保护现有进度。' };
    }
    if (
      practiceState.selectedOptions !== undefined &&
      (typeof practiceState.selectedOptions !== 'object' || Array.isArray(practiceState.selectedOptions))
    ) {
      return { ok: false, error: '备份中的选项记录（selectedOptions）格式损坏，已取消导入。' };
    }
  }

  const userState =
    obj.userState && typeof obj.userState === 'object' && !Array.isArray(obj.userState)
      ? (obj.userState as Partial<UserAnnotationState>)
      : undefined;

  const srsState =
    obj.srsState && typeof obj.srsState === 'object' && !Array.isArray(obj.srsState)
      ? (obj.srsState as SrsStateMap)
      : undefined;

  const cramState =
    obj.cramState && typeof obj.cramState === 'object' && !Array.isArray(obj.cramState)
      ? (obj.cramState as CramProgressState)
      : undefined;

  const examDate = typeof obj.examDate === 'string' ? obj.examDate : undefined;

  if (!practiceState && !userState && !srsState && !cramState) {
    return {
      ok: false,
      error: '未在文件中检测到刷题进度、考点笔记或错题复习记录，请确认未选错文件。',
    };
  }

  return {
    ok: true,
    data: {
      schemaVersion: version,
      practiceState,
      userState,
      srsState,
      cramState,
      examDate,
    },
  };
}

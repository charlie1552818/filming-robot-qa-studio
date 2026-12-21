import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Download,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import { ProgressRing } from './UiPrimitives';
import { computeDailyPlan, getDaysUntilExam } from '../utils/examPlanStore';

interface ExamCountdownPopoverProps {
  solvedCount: number;
  totalProblems: number;
  latestRoundAcc: string;
  examDate: string;
  onChangeExamDate: (next: string) => void;
  weakChaptersCount: number;
  weakestChapterLabel: string;
  remainingSetsCount: number;
  dueSrsCount: number;
  onJumpToWeakest: () => void;
  onJumpToProblems: () => void;
  onExportNotesMd: () => void;
  onPrintNotes: () => void;
  onExportBackup: () => void;
}

export function ExamCountdownPopover({
  solvedCount,
  totalProblems,
  latestRoundAcc,
  examDate,
  onChangeExamDate,
  weakChaptersCount,
  weakestChapterLabel,
  remainingSetsCount,
  dueSrsCount,
  onJumpToWeakest,
  onJumpToProblems,
  onExportNotesMd,
  onPrintNotes,
  onExportBackup,
}: ExamCountdownPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const daysLeft = getDaysUntilExam(examDate);
  const plan =
    daysLeft !== null
      ? computeDailyPlan(daysLeft, weakChaptersCount, remainingSetsCount, dueSrsCount)
      : null;

  return (
    <div className="progress-popover-wrap" ref={wrapRef}>
      <button
        type="button"
        className="progress-widget"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        title={`已攻克追问精讲 ${solvedCount}/${totalProblems} · 最近正确率 ${latestRoundAcc}${
          daysLeft !== null ? ` · 距离演示节点 ${Math.max(0, daysLeft)} 天` : ''
        }`}
        aria-label={`学习进度与演示节点倒计时：已攻克 ${solvedCount}/${totalProblems}`}
      >
        <ProgressRing value={solvedCount} max={totalProblems} size={22} />
        <span className="progress-widget__pair num">
          <strong>
            {solvedCount}/{totalProblems}
          </strong>
          <span className="progress-widget__sep" aria-hidden="true">
            ·
          </span>
          {daysLeft !== null ? (
            <span className="progress-widget__acc">
              {daysLeft > 0 ? `距演示 ${daysLeft} 天` : daysLeft === 0 ? '今日演示' : '节点已过'}
            </span>
          ) : (
            <span className="progress-widget__acc">{latestRoundAcc}</span>
          )}
        </span>
      </button>

      {open && (
        <div className="exam-popover" role="dialog" aria-label="飞触学习进度与演示倒计时计划">
          <div className="exam-popover__head">
            <div className="btn-group">
              <Calendar size={16} aria-hidden="true" />
              <strong>项目演示节点与每日学习计划</strong>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="关闭进度弹窗"
              onClick={() => setOpen(false)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="exam-popover__date-row">
            <label htmlFor="exam-date-input" className="exam-popover__label">
              设定里程碑日期
            </label>
            <div className="btn-group">
              <input
                id="exam-date-input"
                type="date"
                className="select-input exam-popover__date-input"
                value={examDate}
                onChange={(e) => onChangeExamDate(e.target.value)}
              />
              {examDate && (
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => onChangeExamDate('')}
                >
                  清除
                </button>
              )}
            </div>
          </div>

          {plan ? (
            <div className="exam-popover__plan">
              <div className="exam-popover__countdown num">
                {daysLeft !== null && daysLeft > 0 ? (
                  <>
                    距离目标节点还有 <strong>{daysLeft}</strong> 天
                  </>
                ) : daysLeft === 0 ? (
                  <strong>今天是演示考核节点，按清单逐项展示！</strong>
                ) : (
                  <span>已过设定日期，可随时更新到下一周汇报日期</span>
                )}
              </div>
              <p className="exam-popover__plan-text">{plan.summary}</p>
              <div className="exam-popover__metrics num">
                <span>待补强章节：{weakChaptersCount} 章</span>
                <span>剩余套卷：{remainingSetsCount} 套</span>
                <span>到期错题：{dueSrsCount} 道</span>
              </div>
            </div>
          ) : (
            <p className="exam-popover__hint">
              选定周四汇报或演示日期后，结合各模块掌握度自动拆解每日需要推进的课程模块与自测套卷。
            </p>
          )}

          <div className="exam-popover__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm btn--full"
              onClick={() => {
                setOpen(false);
                onJumpToWeakest();
              }}
            >
              <span>去攻克当前最薄弱：{weakestChapterLabel}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
            <div className="exam-popover__sub-actions">
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => {
                  setOpen(false);
                  onJumpToProblems();
                }}
              >
                追问精讲（{solvedCount}/{totalProblems}）
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => {
                  setOpen(false);
                  onExportNotesMd();
                }}
              >
                <FileText size={13} aria-hidden="true" />
                <span>导出笔记 MD</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => {
                  setOpen(false);
                  onPrintNotes();
                }}
              >
                <Printer size={13} aria-hidden="true" />
                <span>打印笔记</span>
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => {
                  setOpen(false);
                  onExportBackup();
                }}
              >
                <Download size={13} aria-hidden="true" />
                <span>备份进度</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

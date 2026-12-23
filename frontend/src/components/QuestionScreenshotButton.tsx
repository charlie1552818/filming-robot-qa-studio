import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Camera, Check, Download, Loader2 } from 'lucide-react';
import { domToBlob } from 'modern-screenshot';
import { RichExamContent, RichInline } from './RichExamContent';

export interface QuestionScreenshotOption {
  displayKey: string;
  text: string;
  selected: boolean;
}

export interface QuestionScreenshotPayload {
  id: string;
  typeLabel: string;
  sourceLabel?: string;
  title?: string;
  stemMarkdown: string;
  options: QuestionScreenshotOption[];
  selectedDisplayKeys: string[];
  userAnswerText?: string;
}

function QuestionSnapshotCard({ payload }: { payload: QuestionScreenshotPayload }) {
  const hasOptions = payload.options.length > 0;
  const trimmedText = (payload.userAnswerText ?? '').trim();
  const selectedText =
    payload.selectedDisplayKeys.length > 0
      ? payload.selectedDisplayKeys.join('、')
      : '';

  return (
    <div className="qshot-card" data-qshot-root="true">
      <div className="qshot-card__head">
        <div className="qshot-card__badges">
          <span className="qshot-pill qshot-pill--ink">{payload.id}</span>
          <span className="qshot-pill">{payload.typeLabel}</span>
          {payload.sourceLabel && <span className="qshot-pill">{payload.sourceLabel}</span>}
        </div>
        <span className="qshot-card__brand">飞触学习 · 个人作答截图</span>
      </div>

      {payload.title && (
        <h3 className="qshot-card__title">
          <RichInline text={payload.title} />
        </h3>
      )}

      <div className="qshot-card__stem">
        <RichExamContent markdown={payload.stemMarkdown} />
      </div>

      {hasOptions && (
        <div className="qshot-options">
          {payload.options.map((opt) => (
            <div
              key={opt.displayKey}
              className={opt.selected ? 'qshot-opt qshot-opt--selected' : 'qshot-opt'}
            >
              <span className="qshot-opt__key">{opt.displayKey}</span>
              <span className="qshot-opt__text">
                <RichInline text={opt.text} />
              </span>
              {opt.selected && <span className="qshot-opt__tag">我的选择</span>}
            </div>
          ))}
        </div>
      )}

      <div className="qshot-answer-box">
        <div className="qshot-answer-box__label">我的作答</div>
        {hasOptions ? (
          selectedText ? (
            <div className="qshot-answer-box__body">
              已选选项：{selectedText}
              {trimmedText ? `\n补充思路：${trimmedText}` : ''}
            </div>
          ) : trimmedText ? (
            <div className="qshot-answer-box__body">{trimmedText}</div>
          ) : (
            <div className="qshot-answer-box__empty">暂未选择选项</div>
          )
        ) : trimmedText ? (
          <div className="qshot-answer-box__body">{trimmedText}</div>
        ) : (
          <div className="qshot-answer-box__empty">暂未填写文字作答</div>
        )}
      </div>

      <div className="qshot-card__foot">
        <span>仅含题干、选项与个人作答，不含答案与解析</span>
        <span>{new Date().toLocaleDateString('zh-CN')}</span>
      </div>
    </div>
  );
}

async function waitForLayout(): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font readiness failures
    }
  }
  await new Promise<void>((resolve) =>
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())),
  );
}

export async function renderQuestionSnapshotPng(
  payload: QuestionScreenshotPayload,
): Promise<Blob> {
  const stage = document.createElement('div');
  stage.className = 'qshot-stage';
  stage.setAttribute('aria-hidden', 'true');
  document.body.appendChild(stage);

  const root = createRoot(stage);
  try {
    root.render(<QuestionSnapshotCard payload={payload} />);
    await waitForLayout();
    const cardEl = stage.querySelector('[data-qshot-root="true"]') as HTMLElement | null;
    if (!cardEl) {
      throw new Error('Snapshot card mount failed');
    }
    const blob = await domToBlob(cardEl, {
      scale: 2,
      type: 'image/png',
      backgroundColor: '#FAF7F0',
    });
    if (!blob || blob.size === 0) {
      throw new Error('Generated PNG blob is empty');
    }
    return blob;
  } finally {
    root.unmount();
    stage.remove();
  }
}

function triggerPngDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface Props {
  getPayload: () => QuestionScreenshotPayload;
  size?: 'xs' | 'sm';
  label?: string;
  onStatus?: (msg: string) => void;
}

export function QuestionScreenshotButton({
  getPayload,
  size = 'xs',
  label = '截图复制题目',
  onStatus,
}: Props) {
  const [phase, setPhase] = useState<'idle' | 'busy' | 'copied' | 'downloaded'>('idle');

  const handleCapture = async () => {
    if (phase === 'busy') return;
    setPhase('busy');

    const payload = getPayload();
    const blobPromise = renderQuestionSnapshotPng(payload);

    try {
      const canUseClipboard =
        typeof navigator !== 'undefined' &&
        Boolean(navigator.clipboard?.write) &&
        typeof window !== 'undefined' &&
        typeof window.ClipboardItem !== 'undefined';

      if (canUseClipboard) {
        try {
          // Pass Promise<Blob> directly inside click gesture to preserve clipboard permission
          const item = new window.ClipboardItem({ 'image/png': blobPromise });
          await navigator.clipboard.write([item]);
          setPhase('copied');
          onStatus?.('已将题目、选项与个人作答截图写入剪贴板，不含解析，直接粘贴即可');
          window.setTimeout(() => setPhase('idle'), 2200);
          return;
        } catch {
          // Retry with resolved Blob for engines that do not accept Promise inside ClipboardItem
          const resolvedBlob = await blobPromise;
          const item = new window.ClipboardItem({ 'image/png': resolvedBlob });
          await navigator.clipboard.write([item]);
          setPhase('copied');
          onStatus?.('已将题目、选项与个人作答截图写入剪贴板，不含解析，直接粘贴即可');
          window.setTimeout(() => setPhase('idle'), 2200);
          return;
        }
      }

      const fallbackBlob = await blobPromise;
      const safeId = payload.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      triggerPngDownload(fallbackBlob, `feichu-${safeId}.png`);
      setPhase('downloaded');
      onStatus?.('当前环境未开放图片剪贴板权限，已直接下载 PNG 截图');
      window.setTimeout(() => setPhase('idle'), 2400);
    } catch {
      try {
        const fallbackBlob = await blobPromise;
        const safeId = payload.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        triggerPngDownload(fallbackBlob, `feichu-${safeId}.png`);
        setPhase('downloaded');
        onStatus?.('写入剪贴板受限，已改为直接下载不含解析的题目截图 PNG');
        window.setTimeout(() => setPhase('idle'), 2400);
      } catch {
        setPhase('idle');
        onStatus?.('截图生成失败，请重试');
      }
    }
  };

  const cls =
    phase === 'copied'
      ? `btn btn--secondary btn--${size} qshot-btn qshot-btn--copied`
      : `btn btn--secondary btn--${size} qshot-btn`;

  return (
    <button
      type="button"
      className={cls}
      disabled={phase === 'busy'}
      title="将当前题干、选项与你的作答生成高清图片并复制到剪贴板，不含答案与解析，可直接粘贴"
      onClick={() => void handleCapture()}
    >
      {phase === 'busy' ? (
        <Loader2 size={13} className="spin" aria-hidden="true" />
      ) : phase === 'copied' ? (
        <Check size={13} aria-hidden="true" />
      ) : phase === 'downloaded' ? (
        <Download size={13} aria-hidden="true" />
      ) : (
        <Camera size={13} aria-hidden="true" />
      )}
      <span>
        {phase === 'busy'
          ? '生成截图中…'
          : phase === 'copied'
            ? '已复制截图，可粘贴'
            : phase === 'downloaded'
              ? '已下载截图'
              : label}
      </span>
    </button>
  );
}

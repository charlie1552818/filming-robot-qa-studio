import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  PanelRightClose,
  PanelRightOpen,
  Presentation,
  X,
} from 'lucide-react';
import type {
  ContextDrawerTarget,
  CorpusRecord,
  NotesCorpusRecord,
  PptCorpusRecord,
} from '../types';
import { HighlightedText } from './VerbatimLocatorBar';
import { PdfSlideCanvas } from './PdfSlideCanvas';
import { SkeletonCards } from './UiPrimitives';
import { getDecryptedStudyBundle } from '../utils/vaultRuntimeStore';
import { fetchEncryptedBlobUrl, guessMimeType, triggerEncryptedDownload } from '../utils/vaultCrypto';

interface Props {
  target: ContextDrawerTarget | null;
  corpus: CorpusRecord[] | null;
  corpusLoading: boolean;
  corpusError: string | null;
  onRetryCorpus: () => void;
  pptCorpus: PptCorpusRecord[] | null;
  pptLoading: boolean;
  pptError: string | null;
  onRetryPpt: () => void;
  notesCorpus: NotesCorpusRecord[] | null;
  onClose: () => void;
}

export function getPptPdfMap() {
  return getDecryptedStudyBundle()?.pptPdfMap ?? {};
}
export const PPT_PDF_MAP: Record<string, { pdfUrl: string; totalSlides: number; displayName: string }> = {};

export function ContextDrawer({
  target,
  corpus,
  corpusLoading,
  corpusError,
  onRetryCorpus,
  pptCorpus,
  pptLoading,
  pptError,
  onRetryPpt,
  notesCorpus,
  onClose,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [stepOffset, setStepOffset] = useState(0);
  const [activeSlideNum, setActiveSlideNum] = useState<number>(1);
  const [loadedPdfPages, setLoadedPdfPages] = useState<number | null>(null);
  const [slideJumpInput, setSlideJumpInput] = useState<string>('1');
  const [pdfZoom, setPdfZoom] = useState<number>(1);
  const [textPanelOpen, setTextPanelOpen] = useState<boolean>(true);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const baseUrl = import.meta.env.BASE_URL;

  const resolvedPptBase = useMemo(() => {
    if (!target || target.kind !== 'ppt') return null;
    if (target.docFile && target.slideNum !== undefined) {
      return {
        docFile: target.docFile,
        slideNum: target.slideNum,
        materialUrl: `materials/ppt/${target.docFile}`,
      };
    }
    if (target.pptId && pptCorpus) {
      const rec = pptCorpus.find((r) => r.id === target.pptId);
      if (rec) {
        return {
          docFile: rec.docFile,
          slideNum: rec.slideNum,
          materialUrl: rec.materialUrl,
        };
      }
    }
    if (target.docFile) {
      return {
        docFile: target.docFile,
        slideNum: target.slideNum ?? 1,
        materialUrl: `materials/ppt/${target.docFile}`,
      };
    }
    return null;
  }, [target, pptCorpus]);

  useEffect(() => {
    setStepOffset(0);
    setCopied(false);
    setLoadedPdfPages(null);
    setPdfZoom(1);
    if (resolvedPptBase) {
      setActiveSlideNum(resolvedPptBase.slideNum);
      setSlideJumpInput(String(resolvedPptBase.slideNum));
    } else if (target && target.kind === 'pdf') {
      setActiveSlideNum(target.pageNum);
      setSlideJumpInput(String(target.pageNum));
    }
  }, [target, resolvedPptBase?.docFile, resolvedPptBase?.slideNum]);

  const isTextbook = target?.kind === 'textbook';
  const isPpt = target?.kind === 'ppt';
  const isPdf = target?.kind === 'pdf';
  const livePptPdfMap = getPptPdfMap();
  const pptPdfInfo = resolvedPptBase ? livePptPdfMap[resolvedPptBase.docFile] : undefined;
  const totalSlides = isPdf
    ? loadedPdfPages ?? target?.totalPages ?? 1
    : loadedPdfPages ?? pptPdfInfo?.totalSlides ?? 1;

  // Lock body scroll, trap focus inside modal, support Esc / ArrowLeft / ArrowRight
  useEffect(() => {
    if (!target) return;
    const prevOverflow = document.body.style.overflow;
    const prevActive = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => modalRef.current?.focus(), 20);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if ((isPpt || isPdf) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        setActiveSlideNum((prev) => {
          const next = Math.max(1, Math.min(totalSlides, prev + (e.key === 'ArrowRight' ? 1 : -1)));
          setSlideJumpInput(String(next));
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      prevActive?.focus?.();
    };
  }, [target, onClose, isPpt, isPdf, totalSlides]);

  const textbookSlice = useMemo(() => {
    if (!target || target.kind !== 'textbook' || !corpus) return null;
    const baseIdx = corpus.findIndex((r) => r.id === target.corpusId);
    if (baseIdx === -1) return null;
    const baseDoc = corpus[baseIdx].docFile;
    const docRecords = corpus.filter((r) => r.docFile === baseDoc);
    const baseLocalIdx = docRecords.findIndex((r) => r.id === target.corpusId);
    if (baseLocalIdx === -1) return null;

    const curIdx = Math.max(0, Math.min(docRecords.length - 1, baseLocalIdx + stepOffset));
    const current = docRecords[curIdx];
    const start = Math.max(0, curIdx - 4);
    const end = Math.min(docRecords.length, curIdx + 5);
    return {
      current,
      neighbors: docRecords.slice(start, end),
      canPrev: curIdx > 0,
      canNext: curIdx < docRecords.length - 1,
    };
  }, [target, corpus, stepOffset]);

  const activeSlideTextRec = useMemo(() => {
    if (!resolvedPptBase || !pptCorpus) return null;
    return (
      pptCorpus.find(
        (r) => r.docFile === resolvedPptBase.docFile && r.slideNum === activeSlideNum,
      ) ?? null
    );
  }, [resolvedPptBase, pptCorpus, activeSlideNum]);

  const activeNotePageRec = useMemo(() => {
    if (!target || target.kind !== 'pdf' || !target.docKey || !notesCorpus) return null;
    return (
      notesCorpus.find((r) => r.docKey === target.docKey && r.pageNum === activeSlideNum) ?? null
    );
  }, [target, notesCorpus, activeSlideNum]);

  if (!target) return null;

  const setSlideSafe = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalSlides, nextPage));
    setActiveSlideNum(clamped);
    setSlideJumpInput(String(clamped));
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const pageTextContent = isPpt
    ? activeSlideTextRec?.text ?? ''
    : isPdf
      ? activeNotePageRec?.text ?? ''
      : '';

  const pageTextMeta = isPpt && activeSlideTextRec
    ? `${activeSlideTextRec.docFile} · 第 ${activeSlideTextRec.slideNum} 页`
    : isPdf && activeNotePageRec
      ? `${activeNotePageRec.docLabel} · 第 ${activeNotePageRec.pageNum} 页`
      : '';

  const rawPdfPath = isPpt && pptPdfInfo ? pptPdfInfo.pdfUrl : isPdf ? target.pdfUrl : undefined;
  const rawDownloadPath = isPpt && pptPdfInfo?.downloadVaultPath
    ? pptPdfInfo.downloadVaultPath
    : isPpt && resolvedPptBase
      ? resolvedPptBase.materialUrl
      : isPdf
        ? target.downloadUrl ?? target.pdfUrl
        : undefined;

  const downloadFileName = isPpt && pptPdfInfo?.downloadName
    ? pptPdfInfo.downloadName
    : isPpt && resolvedPptBase
      ? resolvedPptBase.docFile
      : isPdf
        ? target.downloadName ?? `${target.title}.pdf`
        : isTextbook && textbookSlice
          ? textbookSlice.current.docFile
          : undefined;

  const isEncryptedPath = (p?: string) => Boolean(p && (p.endsWith('.enc') || p.includes('vault/')));

  const handleOpenInNewTab = async () => {
    if (!rawPdfPath) return;
    if (isEncryptedPath(rawPdfPath)) {
      const blobUrl = await fetchEncryptedBlobUrl(rawPdfPath, 'application/pdf');
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.open(`${baseUrl}${rawPdfPath}#page=${activeSlideNum}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDownloadOriginal = async () => {
    if (!rawDownloadPath || !downloadFileName) return;
    if (isEncryptedPath(rawDownloadPath)) {
      await triggerEncryptedDownload(rawDownloadPath, downloadFileName);
    } else {
      const a = document.createElement('a');
      a.href = `${baseUrl}${rawDownloadPath}`;
      a.download = downloadFileName;
      a.click();
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={
        isPpt
          ? 'PPT 原版幻灯片预览'
          : isPdf
            ? `${target.title} 预览`
            : '教材 Word 原文上下文'
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="viewer-modal" ref={modalRef} tabIndex={-1}>
        <header className="viewer-modal__head">
          <div className="viewer-modal__title-wrap">
            {isPpt ? (
              <Presentation size={18} className="viewer-modal__icon" aria-hidden="true" />
            ) : isPdf ? (
              <FileText size={18} className="viewer-modal__icon" aria-hidden="true" />
            ) : (
              <BookOpen size={18} className="viewer-modal__icon" aria-hidden="true" />
            )}
            <div className="viewer-modal__title-block">
              <strong className="viewer-modal__title">
                {isPpt
                  ? pptPdfInfo?.displayName ?? resolvedPptBase?.docFile ?? '演示文稿预览'
                  : isPdf
                    ? target.title
                    : '原始文档与聊天记录上下文'}
              </strong>
              {isTextbook && textbookSlice && (
                <span className="viewer-modal__sub">
                  {textbookSlice.current.docFile} · {textbookSlice.current.chapter} ·{' '}
                  {textbookSlice.current.page}
                </span>
              )}
              {(isPpt || isPdf) && (
                <span className="viewer-modal__sub num">
                  {isPpt ? resolvedPptBase?.docFile : target.subtitle} · ← / → 翻页
                </span>
              )}
            </div>
          </div>

          <div className="viewer-modal__controls">
            {(isPpt || isPdf) && (
              <>
                <div className="viewer-pager">
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    disabled={activeSlideNum <= 1}
                    aria-label="上一页"
                    title="上一页 (←)"
                    onClick={() => setSlideSafe(activeSlideNum - 1)}
                  >
                    <ArrowLeft size={15} aria-hidden="true" />
                  </button>
                  <form
                    className="slide-jump-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const n = parseInt(slideJumpInput, 10);
                      if (!Number.isNaN(n)) setSlideSafe(n);
                    }}
                  >
                    <input
                      type="number"
                      min={1}
                      max={totalSlides}
                      className="slide-jump-input num"
                      aria-label="输入页码跳转"
                      value={slideJumpInput}
                      onChange={(e) => setSlideJumpInput(e.target.value)}
                    />
                    <span className="slide-jump-total num">/ {totalSlides}</span>
                  </form>
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    disabled={activeSlideNum >= totalSlides}
                    aria-label="下一页"
                    title="下一页 (→)"
                    onClick={() => setSlideSafe(activeSlideNum + 1)}
                  >
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>

                <div className="segmented segmented--sm" role="group" aria-label="页面缩放">
                  {[1, 1.5, 2].map((z) => (
                    <button
                      key={z}
                      type="button"
                      className="segmented__btn"
                      aria-pressed={pdfZoom === z}
                      onClick={() => setPdfZoom(z)}
                    >
                      {z === 1 ? '适宽' : `${z}×`}
                    </button>
                  ))}
                </div>
              </>
            )}

            {pageTextContent && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-pressed={textPanelOpen}
                onClick={() => setTextPanelOpen((v) => !v)}
                title={textPanelOpen ? '收起本页文字侧栏' : '展开本页文字侧栏'}
              >
                {textPanelOpen ? (
                  <PanelRightClose size={15} aria-hidden="true" />
                ) : (
                  <PanelRightOpen size={15} aria-hidden="true" />
                )}
                <span>本页文字</span>
              </button>
            )}

            {rawPdfPath && (
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => void handleOpenInNewTab()}
                aria-label="新窗口打开"
                title="解密并在新窗口打开"
              >
                <ExternalLink size={15} aria-hidden="true" />
              </button>
            )}

            {rawDownloadPath && downloadFileName && (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => void handleDownloadOriginal()}
              >
                <Download size={14} aria-hidden="true" />
                <span>下载原件</span>
              </button>
            )}

            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="关闭文档预览 (Esc)"
              title="关闭 (Esc)"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Body */}
        {isTextbook ? (
          <div className="viewer-modal__textbook">
            {corpusLoading && <SkeletonCards count={4} label="正在加载教材原文上下文" />}

            {!corpusLoading && corpusError && (
              <div className="callout callout--error">
                <div className="callout__body">
                  <p>无法加载教材原文语料：{corpusError}</p>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    style={{ marginTop: '8px' }}
                    onClick={onRetryCorpus}
                  >
                    重新加载
                  </button>
                </div>
              </div>
            )}

            {!corpusLoading && !corpusError && !textbookSlice && (
              <p className="section-hint">未在教材语料库中找到定位标识 {target.corpusId}。</p>
            )}

            {!corpusLoading && !corpusError && textbookSlice && (
              <>
                <div className="viewer-textbook-bar">
                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={!textbookSlice.canPrev}
                      onClick={() => setStepOffset((s) => s - 3)}
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                      <span>向上翻段</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={!textbookSlice.canNext}
                      onClick={() => setStepOffset((s) => s + 3)}
                    >
                      <span>向下翻段</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                    {stepOffset !== 0 && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setStepOffset(0)}
                      >
                        回到定位段
                      </button>
                    )}
                  </div>

                  <div className="btn-group">
                    <code className="inline-code">{textbookSlice.current.searchPrefix}</code>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => handleCopy(textbookSlice.current.searchPrefix)}
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copied ? '已复制段首' : '复制段首'}</span>
                    </button>
                  </div>
                </div>

                <div className="context-para-list">
                  {textbookSlice.neighbors.map((rec) => {
                    const isTarget = rec.id === textbookSlice.current.id;
                    return (
                      <div
                        key={rec.id}
                        className={isTarget ? 'context-para context-para--target' : 'context-para'}
                      >
                        <div className="context-para__meta num">
                          第 {rec.paraIndex} 段 · {rec.page} · {rec.section || rec.chapter}
                          {isTarget ? ' · 当前定位段' : ''}
                        </div>
                        <p className="textbook-quote-body">
                          <HighlightedText
                            text={rec.text}
                            highlight={isTarget ? target.highlight : undefined}
                          />
                        </p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className={textPanelOpen && pageTextContent ? 'viewer-modal__split' : 'viewer-modal__single'}>
            <div className="viewer-modal__canvas">
              {isPpt && pptLoading && !resolvedPptBase && (
                <SkeletonCards count={2} label="正在加载 PPT 索引" />
              )}
              {isPpt && !pptLoading && pptError && !resolvedPptBase && (
                <div className="callout callout--error">
                  <div className="callout__body">
                    <p>无法加载 PPT 定位索引：{pptError}</p>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={onRetryPpt}>
                      重新加载
                    </button>
                  </div>
                </div>
              )}
              {isPpt && pptPdfInfo && (
                <PdfSlideCanvas
                  pdfUrl={isEncryptedPath(pptPdfInfo.pdfUrl) ? pptPdfInfo.pdfUrl : `${baseUrl}${pptPdfInfo.pdfUrl}`}
                  pageNum={activeSlideNum}
                  zoom={pdfZoom}
                  onLoadedPageCount={setLoadedPdfPages}
                />
              )}
              {isPpt && !pptPdfInfo && activeSlideTextRec && (
                <div className="viewer-modal__textbook">
                  <div className="context-para context-para--target">
                    <div className="context-para__meta num">
                      {activeSlideTextRec.docFile} · 第 {activeSlideTextRec.slideNum} 页 · {activeSlideTextRec.title}
                    </div>
                    <p className="textbook-quote-body" style={{ whiteSpace: 'pre-wrap' }}>
                      <HighlightedText text={activeSlideTextRec.text} highlight={target.highlight} />
                    </p>
                  </div>
                </div>
              )}
              {isPdf && (
                <PdfSlideCanvas
                  pdfUrl={isEncryptedPath(target.pdfUrl) ? target.pdfUrl : `${baseUrl}${target.pdfUrl}`}
                  pageNum={activeSlideNum}
                  zoom={pdfZoom}
                  onLoadedPageCount={setLoadedPdfPages}
                />
              )}
            </div>

            {textPanelOpen && pageTextContent && (
              <aside className="viewer-modal__side" aria-label="本页可复制文字">
                <div className="viewer-modal__side-head">
                  <div>
                    <strong>本页文字</strong>
                    {pageTextMeta && <span className="viewer-modal__side-meta">{pageTextMeta}</span>}
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    onClick={() => handleCopy(pageTextContent)}
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copied ? '已复制' : '复制'}</span>
                  </button>
                </div>
                <p className="viewer-modal__side-text">
                  <HighlightedText text={pageTextContent} highlight={target.highlight} />
                </p>
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

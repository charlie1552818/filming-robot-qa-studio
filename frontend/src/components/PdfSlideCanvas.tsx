import { useEffect, useRef, useState } from 'react';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { fetchEncryptedBytes } from '../utils/vaultCrypto';

type PdfJsModule = typeof import('pdfjs-dist');
type PdfDocProxy = Awaited<ReturnType<PdfJsModule['getDocument']>['promise']>;

let pdfjsPromise: Promise<PdfJsModule> | null = null;
const docCache = new Map<string, Promise<PdfDocProxy>>();

async function getPdfJs(): Promise<PdfJsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      return mod;
    });
  }
  return pdfjsPromise;
}

async function loadPdfDoc(url: string): Promise<PdfDocProxy> {
  const cached = docCache.get(url);
  if (cached) return cached;
  const p = (async () => {
    const pdfjs = await getPdfJs();
    const baseUrl = import.meta.env.BASE_URL;
    if (url.endsWith('.enc') || url.includes('vault/')) {
      const vaultRel = url.replace(/^.*?vault\//, 'vault/');
      const bytes = await fetchEncryptedBytes(vaultRel);
      const loadingTask = pdfjs.getDocument({
        data: bytes.slice(),
        cMapUrl: `${baseUrl}pdfjs-cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${baseUrl}pdfjs-standard-fonts/`,
      });
      return loadingTask.promise;
    }
    const loadingTask = pdfjs.getDocument({
      url,
      cMapUrl: `${baseUrl}pdfjs-cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${baseUrl}pdfjs-standard-fonts/`,
      disableAutoFetch: true,
      disableStream: false,
    });
    return loadingTask.promise;
  })();
  docCache.set(url, p);
  p.catch(() => {
    docCache.delete(url);
  });
  return p;
}

interface PdfSlideCanvasProps {
  pdfUrl: string;
  pageNum: number;
  zoom?: number;
  onLoadedPageCount?: (count: number) => void;
}

export function PdfSlideCanvas({
  pdfUrl,
  pageNum,
  zoom = 1,
  onLoadedPageCount,
}: PdfSlideCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    setStatus('loading');
    setErrorMsg('');

    (async () => {
      try {
        const doc = await loadPdfDoc(pdfUrl);
        if (cancelled) return;
        onLoadedPageCount?.(doc.numPages);
        const safePage = Math.max(1, Math.min(doc.numPages, pageNum));
        const page = await doc.getPage(safePage);
        if (cancelled) return;

        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const containerW = Math.max(300, wrap.clientWidth - 16);
        const fitScale = (containerW / baseViewport.width) * zoom;
        // Clamp internal backing resolution so ultra-tall mind-map plates stay sharp without exceeding browser canvas memory limits
        const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
        const maxSide = 5600;
        const estW = baseViewport.width * fitScale * rawDpr;
        const estH = baseViewport.height * fitScale * rawDpr;
        const capFactor = Math.min(1, maxSide / Math.max(estW, estH, 1));
        const viewport = page.getViewport({ scale: fitScale * rawDpr * capFactor });

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(baseViewport.width * fitScale)}px`;
        canvas.style.height = `${Math.floor(baseViewport.height * fitScale)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        activeRenderTask = task;
        await task.promise;
        if (!cancelled) {
          setStatus('ready');
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '页面渲染失败';
        if (msg.toLowerCase().includes('cancel')) return;
        setErrorMsg(msg);
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      if (activeRenderTask) {
        try {
          activeRenderTask.cancel();
        } catch {
          // Ignore cancel error
        }
      }
    };
  }, [pdfUrl, pageNum, zoom, reloadNonce, onLoadedPageCount]);

  return (
    <div
      ref={wrapRef}
      className={zoom > 1 ? 'pdf-slide-stage pdf-slide-stage--zoomed' : 'pdf-slide-stage'}
    >
      {status === 'loading' && (
        <div className="pdf-slide-overlay" role="status" aria-busy="true">
          <div className="pdf-skeleton">
            <div className="skeleton-line" style={{ width: '44%' }} />
            <div className="skeleton-line" style={{ width: '82%' }} />
            <div className="skeleton-line" style={{ width: '74%' }} />
            <span className="pdf-skeleton__label num">正在渲染第 {pageNum} 页…</span>
          </div>
        </div>
      )}
      {status === 'error' && (
        <div className="state-panel state-panel--error" role="alert">
          <p>页面渲染失败（{errorMsg}）。</p>
          <button
            type="button"
            className="btn btn--quiet btn--sm"
            onClick={() => {
              docCache.delete(pdfUrl);
              setReloadNonce((n) => n + 1);
            }}
          >
            重试渲染
          </button>
        </div>
      )}
      <canvas
        ref={canvasRef}
        aria-label={`第 ${pageNum} 页高清原件页面`}
        className={status === 'ready' ? 'pdf-slide-canvas' : 'pdf-slide-canvas pdf-slide-canvas--loading'}
      />
    </div>
  );
}

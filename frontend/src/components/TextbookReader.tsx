import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Lock,
  Presentation,
  Printer,
  Search,
  X,
} from 'lucide-react';
import type {
  ContextDrawerTarget,
  CorpusRecord,
  KnowledgeCard,
  MaterialsManifest,
  NotesCorpusRecord,
  PptCorpusRecord,
  Problem,
  UserAnnotationState,
} from '../types';
import { HighlightedText } from './VerbatimLocatorBar';
import { RichInline } from './RichExamContent';
import { getPptPdfMap } from './ContextDrawer';
import { EmptyState, ScrollStrip, SkeletonCards } from './UiPrimitives';
import { expandSearchQuery, pickHighlightTerm, scoreSmartText } from '../utils/smartSearch';
import { fetchEncryptedBlobUrl, guessMimeType, triggerEncryptedDownload } from '../utils/vaultCrypto';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;

interface Props {
  corpus: CorpusRecord[] | null;
  loading: boolean;
  error: string | null;
  pptCorpus: PptCorpusRecord[] | null;
  pptLoading: boolean;
  pptError: string | null;
  notesCorpus: NotesCorpusRecord[] | null;
  notesLoading: boolean;
  notesError: string | null;
  manifest: MaterialsManifest | null;
  manifestLoading: boolean;
  manifestError: string | null;
  inWeChat: boolean;
  cards: KnowledgeCard[];
  problems: Problem[];
  userState: UserAnnotationState;
  initialQuery?: string;
  initialSubTab?: 'search' | 'ppt' | 'notesPdf' | 'materials' | 'notes';
  initialDocFilter?: string;
  focusSearchNonce?: number;
  onRetryLoad: () => void;
  onRetryPptLoad: () => void;
  onRetryNotesLoad: () => void;
  onRetryManifest: () => void;
  onToggleChecked: (key: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
  onJumpToPaper: (paperId: number, questionIdx?: number) => void;
  onExportNotesMd: () => void;
  onPrintNotes: () => void;
}

const HOT_KEYWORDS = [
  '6.1标定',
  '俯视图',
  'ESP32',
  'MicroPython',
  'MiniCam',
  '8765',
  '9876',
  'VitTrack',
  'U2Netp',
  'tkhd',
  '遮挡',
  '学长评审',
  '五组修正',
  '309仓库',
  '100篇顶会',
  'pi1',
  '深蓝学院',
  '粤嵌',
  '广工图书馆',
];

export function TextbookReader({
  corpus,
  loading,
  error,
  pptCorpus,
  pptLoading,
  pptError,
  notesCorpus,
  notesLoading,
  notesError,
  manifest,
  manifestLoading,
  manifestError,
  inWeChat,
  cards,
  problems,
  userState,
  initialQuery,
  initialSubTab,
  initialDocFilter,
  focusSearchNonce,
  onRetryLoad,
  onRetryPptLoad,
  onRetryNotesLoad,
  onRetryManifest,
  onToggleChecked,
  onOpenContext,
  onOpenPptRef,
  onOpenPdf,
  onJumpToPaper,
  onExportNotesMd,
  onPrintNotes,
}: Props) {
  const [subTab, setSubTab] = useState<'search' | 'ppt' | 'notesPdf' | 'materials' | 'notes'>(
    initialSubTab ?? 'search',
  );
  const [query, setQuery] = useState(initialQuery ?? '');
  const [exactOnly, setExactOnly] = useState(false);
  const [docFilter, setDocFilter] = useState(initialDocFilter ?? 'all');
  const [pptDocFilter, setPptDocFilter] = useState('all');
  const [pdfDocFilter, setPdfDocFilter] = useState('all');
  const [matCategory, setMatCategory] = useState<string>('all');
  const [matQuery, setMatQuery] = useState<string>('');
  const [previewImgUrl, setPreviewImgUrl] = useState<{ url: string; title: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const baseUrl = import.meta.env.BASE_URL;
  const livePptPdfMap = getPptPdfMap();

  const pdfDocs = useMemo(() => {
    if (!notesCorpus) return [];
    const seen = new Map<string, { docKey: string; docLabel: string; count: number }>();
    notesCorpus.forEach((r) => {
      const cur = seen.get(r.docKey);
      if (cur) cur.count += 1;
      else seen.set(r.docKey, { docKey: r.docKey, docLabel: r.docLabel, count: 1 });
    });
    return Array.from(seen.values());
  }, [notesCorpus]);

  const isEncPath = (p: string) => p.endsWith('.enc') || p.includes('vault/');

  const handleDownloadMaterial = async (urlPath: string, fileName: string) => {
    if (isEncPath(urlPath)) {
      await triggerEncryptedDownload(urlPath, fileName);
    } else {
      const a = document.createElement('a');
      a.href = `${baseUrl}${urlPath}`;
      a.download = fileName;
      a.click();
    }
  };

  const handleOpenExternal = async (urlPath: string, fileName: string) => {
    if (isEncPath(urlPath)) {
      const blobUrl = await fetchEncryptedBlobUrl(urlPath, guessMimeType(fileName));
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.open(`${baseUrl}${urlPath}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handlePreviewImage = async (urlPath: string, fileName: string, title: string) => {
    const resolved = isEncPath(urlPath)
      ? await fetchEncryptedBlobUrl(urlPath, guessMimeType(fileName))
      : `${baseUrl}${urlPath}`;
    setPreviewImgUrl({ url: resolved, title });
  };

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
    if (initialQuery !== undefined && initialQuery !== '') setQuery(initialQuery);
    if (initialDocFilter) {
      if (initialSubTab === 'ppt') setPptDocFilter(initialDocFilter);
      else setDocFilter(initialDocFilter);
    }
  }, [initialQuery, initialSubTab, initialDocFilter]);

  useEffect(() => {
    if (!focusSearchNonce) return;
    if (subTab === 'notes' || subTab === 'materials') setSubTab('search');
    window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 30);
  }, [focusSearchNonce, subTab]);

  const materialCategories = useMemo(() => {
    if (!manifest) return [];
    const counts: Record<string, number> = {};
    manifest.files.forEach((f) => {
      counts[f.category] = (counts[f.category] ?? 0) + 1;
    });
    return Object.entries(counts);
  }, [manifest]);

  const filteredMaterials = useMemo(() => {
    if (!manifest) return [];
    const q = matQuery.trim().toLowerCase();
    return manifest.files.filter((f) => {
      if (matCategory !== 'all' && f.category !== matCategory) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        f.note.toLowerCase().includes(q)
      );
    });
  }, [manifest, matCategory, matQuery]);

  const textbookDocs = useMemo(() => {
    if (!corpus) return [];
    const seen = new Set<string>();
    corpus.forEach((r) => seen.add(r.docFile));
    return Array.from(seen);
  }, [corpus]);

  const pptDocs = useMemo(() => {
    if (!pptCorpus) return [];
    const seen = new Set<string>();
    pptCorpus.forEach((r) => seen.add(r.docFile));
    return Array.from(seen);
  }, [pptCorpus]);

  const expandedQuery = useMemo(() => expandSearchQuery(query, { exactOnly }), [query, exactOnly]);

  const tbResultsAll = useMemo(() => {
    if (!corpus) return [];
    const tier3: CorpusRecord[] = [];
    const tier2: CorpusRecord[] = [];
    const tier1: CorpusRecord[] = [];
    for (const r of corpus) {
      if (docFilter !== 'all' && r.docFile !== docFilter) continue;
      const sc = scoreSmartText(`${r.text} ${r.chapter} ${r.section}`, expandedQuery);
      if (sc === 3) tier3.push(r);
      else if (sc === 2) tier2.push(r);
      else if (sc === 1) tier1.push(r);
    }
    return [...tier3, ...tier2, ...tier1];
  }, [corpus, docFilter, expandedQuery]);
  const tbResults = useMemo(() => tbResultsAll.slice(0, 80), [tbResultsAll]);

  const pptResultsAll = useMemo(() => {
    if (!pptCorpus) return [];
    const tier3: PptCorpusRecord[] = [];
    const tier2: PptCorpusRecord[] = [];
    const tier1: PptCorpusRecord[] = [];
    for (const r of pptCorpus) {
      if (pptDocFilter !== 'all' && r.docFile !== pptDocFilter) continue;
      const sc = scoreSmartText(`${r.text} ${r.title} ${r.chapter}`, expandedQuery);
      if (sc === 3) tier3.push(r);
      else if (sc === 2) tier2.push(r);
      else if (sc === 1) tier1.push(r);
    }
    return [...tier3, ...tier2, ...tier1];
  }, [pptCorpus, pptDocFilter, expandedQuery]);
  const pptResults = useMemo(() => pptResultsAll.slice(0, 80), [pptResultsAll]);

  const pdfResultsAll = useMemo(() => {
    if (!notesCorpus) return [];
    const tier3: NotesCorpusRecord[] = [];
    const tier2: NotesCorpusRecord[] = [];
    const tier1: NotesCorpusRecord[] = [];
    for (const r of notesCorpus) {
      if (pdfDocFilter === 'mooc_all') {
        if (!r.docKey.startsWith('mooc-')) continue;
      } else if (pdfDocFilter !== 'all' && r.docKey !== pdfDocFilter) {
        continue;
      }
      const sc = scoreSmartText(`${r.text} ${r.title} ${r.chapter}`, expandedQuery);
      if (sc === 3) tier3.push(r);
      else if (sc === 2) tier2.push(r);
      else if (sc === 1) tier1.push(r);
    }
    return [...tier3, ...tier2, ...tier1];
  }, [notesCorpus, pdfDocFilter, expandedQuery]);
  const pdfResults = useMemo(() => pdfResultsAll.slice(0, 80), [pdfResultsAll]);

  const allChecklist = useMemo(() => {
    const items: Array<{ id: string; source: string; text: string; checked: boolean; custom: string }> = [];
    cards.forEach((c) => {
      c.anchors.forEach((a, i) => {
        const id = `${c.id}-a-${i}`;
        items.push({
          id,
          source: `考纲卡 · ${c.title}`,
          text: a.marginNote,
          checked: Boolean(userState.checkedIds[id]),
          custom: userState.customNotes[id] ?? '',
        });
      });
    });
    problems.forEach((p) => {
      p.annotationBundle.forEach((b) => {
        items.push({
          id: b.id,
          source: `真题精讲 · ${p.title}`,
          text: b.note,
          checked: Boolean(userState.checkedIds[b.id]),
          custom: userState.customNotes[b.id] ?? '',
        });
      });
    });
    return items;
  }, [cards, problems, userState]);

  const handleCopy = async (id: string, text: string) => {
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
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const isMac =
    typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

  const renderSuggestedEmpty = (corpusName: string) => (
    <EmptyState
      icon={<Search size={24} />}
      title={`在${corpusName}中未找到「${query}」`}
      description="试试切换上方其他语料标签，或点击下方高频关键词快速定位。"
      action={
        <div className="btn-group" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          {HOT_KEYWORDS.slice(0, 6).map((kw) => (
            <button key={kw} type="button" className="chip chip--sm" onClick={() => setQuery(kw)}>
              {kw}
            </button>
          ))}
        </div>
      }
    />
  );

  return (
    <div className="reader-page">
      {/* Large Top Search Bar */}
      {subTab !== 'notes' && subTab !== 'materials' && (
        <div className="reader-hero-search">
          <div className="search-field search-field--lg">
            <Search size={18} className="search-field__icon" aria-hidden="true" />
            <label htmlFor="global-reader-search" className="visually-hidden">
              全文检索教材、课件与讲义
            </label>
            <input
              ref={searchInputRef}
              id="global-reader-search"
              type="search"
              className="search-field__input"
              placeholder="输入项目术语、聊天关键词、学长指示、课程名或书号（如 6.1标定、ESP32、MiniCam、VitTrack、五组修正、深蓝、粤嵌）…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="清空检索词"
                onClick={() => setQuery('')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            ) : (
              <kbd className="kbd-hint">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            )}
          </div>

          {expandedQuery.availableAliases.length > 0 && (
            <div className="smart-alias-hint">
              {exactOnly ? (
                <span>已开启「仅搜原词」，未展开同义词（可用扩展：{expandedQuery.availableAliases.slice(0, 3).join(' / ')}）</span>
              ) : (
                <>
                  <span>已启用同义词扩展（优先匹配全称）：</span>
                  {expandedQuery.expandedAliases.slice(0, 5).map((al) => (
                    <span key={al} className="badge badge--accent badge--xs">
                      {al}
                    </span>
                  ))}
                </>
              )}
              <button
                type="button"
                className={exactOnly ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                aria-pressed={exactOnly}
                onClick={() => setExactOnly((v) => !v)}
              >
                {exactOnly ? '恢复同义词扩展' : '仅搜原词'}
              </button>
            </div>
          )}

          <ScrollStrip role="group" ariaLabel="高频快搜关键词" className="hot-kw-strip">
            <span className="hot-kw-strip__label">高频词：</span>
            {HOT_KEYWORDS.map((kw) => (
              <button
                key={kw}
                type="button"
                className={query === kw ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                aria-pressed={query === kw}
                onClick={() => setQuery(kw)}
              >
                {kw}
              </button>
            ))}
          </ScrollStrip>
        </div>
      )}

      {/* Corpus Underline Tabs */}
      <div className="subtabs-bar">
        <ScrollStrip role="tablist" ariaLabel="资料定位子视图" className="underline-tabs-strip">
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'search'}
            onClick={() => setSubTab('search')}
          >
            <span>聊天记录与文档</span>
            <span className="underline-tab__count num">
              {(corpus?.length ?? 0).toLocaleString()} 段
            </span>
          </button>
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'ppt'}
            onClick={() => setSubTab('ppt')}
          >
            <span>汇报与实操 PPT</span>
            <span className="underline-tab__count num">{pptCorpus?.length ?? 0} 页</span>
          </button>
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'notesPdf'}
            onClick={() => setSubTab('notesPdf')}
          >
            <span>PDF 手册与报告</span>
            <span className="underline-tab__count num">{notesCorpus?.length ?? 0} 页</span>
          </button>
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'materials'}
            onClick={() => setSubTab('materials')}
          >
            <span>加密原件档案库</span>
            <span className="underline-tab__count num">
              {manifest ? `${manifest.totalFiles} 份 · ${manifest.totalSizeMB} MB` : '0 份'}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'notes'}
            onClick={() => setSubTab('notes')}
          >
            <span>我的批注打卡</span>
            <span className="underline-tab__count num">
              {allChecklist.filter((x) => x.checked).length}/{allChecklist.length}
            </span>
          </button>
        </ScrollStrip>
      </div>

      {/* SubTab 1: Textbook Word Search */}
      {subTab === 'search' && (
        <div className="reader-pane">
          <ScrollStrip role="group" ariaLabel="按教材分册筛选" className="book-filter-strip">
            <button
              type="button"
              className={docFilter === 'all' ? 'chip chip--active' : 'chip'}
              aria-pressed={docFilter === 'all'}
              onClick={() => setDocFilter('all')}
            >
              全部 {textbookDocs.length} 份聊天与文档
            </button>
            {textbookDocs.map((d) => (
              <button
                key={d}
                type="button"
                className={docFilter === d ? 'chip chip--active' : 'chip'}
                aria-pressed={docFilter === d}
                onClick={() => setDocFilter(d)}
              >
                {d.replace(/\.(txt|docx|md)$/i, '')}
              </button>
            ))}
          </ScrollStrip>

          {loading && <SkeletonCards count={5} label="正在加载教材 Word 语料库" />}
          {error && (
            <div className="callout callout--error">
              <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
              <div className="callout__body">
                <p>教材语料加载失败：{error}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ marginTop: '8px' }}
                  onClick={onRetryLoad}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {corpus && (
            <>
              <div className="results-summary-bar">
                <span className="badge badge--accent num">
                  教材 Word · 命中 {tbResultsAll.length.toLocaleString()} 段
                  {tbResultsAll.length > 80 ? '（显示前 80 条）' : ''}
                </span>
              </div>

              {tbResults.length === 0 ? (
                renderSuggestedEmpty('教材 Word')
              ) : (
                <div className="result-stack">
                  {tbResults.map((r) => (
                    <article key={r.id} className="result-card">
                      <div className="badge-row">
                        <span className="ft-badge ft-badge--docx">DOCX</span>
                        <span className="badge badge--accent">
                          {r.docFile.replace('Data_Structures_Textbook_', '')}
                        </span>
                        <span className="badge">{r.chapter}</span>
                        <span className="badge num">{r.page}</span>
                        <span className="badge num">第 {r.paraIndex} 段</span>
                      </div>
                      <p className="result-card__snippet">
                        <HighlightedText
                          text={r.text.slice(0, 380)}
                          highlight={pickHighlightTerm(r.text, expandedQuery)}
                          cleanBoxDrawing
                        />
                      </p>
                      <div className="result-card__actions">
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => onOpenContext(r.id, query.trim() || undefined)}
                        >
                          <BookOpen size={14} aria-hidden="true" />
                          <span>打开上下文段落</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => handleCopy(r.id, r.searchPrefix)}
                        >
                          {copiedId === r.id ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copiedId === r.id ? '已复制段首' : '复制 Word 搜索段首'}</span>
                        </button>
                        <a
                          className="btn btn--ghost btn--sm"
                          href={`${baseUrl}materials/textbook/${r.docFile}`}
                          download={r.docFile}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>下载 Word</span>
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SubTab 2: Original PPT Search */}
      {subTab === 'ppt' && (
        <div className="reader-pane">
          <ScrollStrip role="group" ariaLabel="按课件筛选" className="book-filter-strip">
            <button
              type="button"
              className={pptDocFilter === 'all' ? 'chip chip--active' : 'chip'}
              aria-pressed={pptDocFilter === 'all'}
              onClick={() => setPptDocFilter('all')}
            >
              全部 {pptDocs.length} 套 PPT（{pptCorpus?.length ?? 0} 页）
            </button>
            {pptDocs.map((d) => (
              <button
                key={d}
                type="button"
                className={pptDocFilter === d ? 'chip chip--active' : 'chip'}
                aria-pressed={pptDocFilter === d}
                onClick={() => setPptDocFilter(d)}
              >
                {livePptPdfMap[d]?.displayName ?? d}
              </button>
            ))}
          </ScrollStrip>

          {pptLoading && <SkeletonCards count={5} label="正在加载原版 PPT 索引" />}
          {pptError && (
            <div className="callout callout--error">
              <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
              <div className="callout__body">
                <p>课件索引加载失败：{pptError}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ marginTop: '8px' }}
                  onClick={onRetryPptLoad}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {pptCorpus && (
            <>
              <div className="results-summary-bar">
                <span className="badge badge--accent num">
                  原版 PPT · 命中 {pptResultsAll.length} 页
                  {pptResultsAll.length > 80 ? '（显示前 80 页）' : ''}
                </span>
              </div>

              {pptResults.length === 0 ? (
                renderSuggestedEmpty('原版 PPT')
              ) : (
                <div className="result-stack">
                  {pptResults.map((r) => (
                    <article key={r.id} className="result-card">
                      <div className="badge-row">
                        <span className="ft-badge ft-badge--ppt">PPT</span>
                        <span className="badge badge--accent">
                          {livePptPdfMap[r.docFile]?.displayName ?? r.docFile}
                        </span>
                        <span className="badge num">第 {r.slideNum} 页</span>
                        <span className="badge">{r.chapter}</span>
                      </div>
                      <h3 className="result-card__title">
                        <RichInline text={r.title} />
                      </h3>
                      <p className="result-card__snippet">
                        <HighlightedText
                          text={r.text.slice(0, 320)}
                          highlight={pickHighlightTerm(r.text, expandedQuery)}
                          cleanBoxDrawing
                        />
                      </p>
                      <div className="result-card__actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => onOpenPptRef(r.docFile, r.slideNum, query.trim() || undefined)}
                        >
                          <Presentation size={14} aria-hidden="true" />
                          <span>打开第 {r.slideNum} 页幻灯片</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => void handleDownloadMaterial(r.materialUrl, r.origName ?? r.docFile)}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>下载原版 PPT</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SubTab 3: Exam, Homework & NWU MOOC Handouts PDF Search */}
      {subTab === 'notesPdf' && (
        <div className="reader-pane">
          <ScrollStrip role="group" ariaLabel="按 PDF 文档筛选" className="book-filter-strip">
            <button
              type="button"
              className={pdfDocFilter === 'all' ? 'chip chip--active' : 'chip'}
              aria-pressed={pdfDocFilter === 'all'}
              onClick={() => setPdfDocFilter('all')}
            >
              全部 PDF（{notesCorpus?.length ?? 0} 页）
            </button>
            {pdfDocs.map((d) => (
              <button
                key={d.docKey}
                type="button"
                className={pdfDocFilter === d.docKey ? 'chip chip--active' : 'chip'}
                aria-pressed={pdfDocFilter === d.docKey}
                onClick={() => setPdfDocFilter(d.docKey)}
              >
                {d.docLabel}（{d.count}页）
              </button>
            ))}
          </ScrollStrip>

          {notesLoading && <SkeletonCards count={5} label="正在加载真题与 MOOC 讲义 PDF 索引" />}
          {notesError && (
            <div className="callout callout--error">
              <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
              <div className="callout__body">
                <p>PDF 索引加载失败：{notesError}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ marginTop: '8px' }}
                  onClick={onRetryNotesLoad}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {notesCorpus && (
            <>
              <div className="results-summary-bar">
                <span className="badge badge--accent num">
                  PDF 语料 · 命中 {pdfResultsAll.length} 页
                  {pdfResultsAll.length > 80 ? '（显示前 80 页）' : ''}
                </span>
              </div>

              {pdfResults.length === 0 ? (
                renderSuggestedEmpty('PDF 资料')
              ) : (
                <div className="result-stack">
                  {pdfResults.map((r) => (
                    <article key={r.id} className="result-card">
                      <div className="badge-row">
                        <span className="ft-badge ft-badge--pdf">PDF</span>
                        <span className="badge badge--accent">{r.docLabel}</span>
                        <span className="badge num">
                          第 {r.pageNum} / {r.totalPages} 页
                        </span>
                        <span className="badge">{r.chapter}</span>
                      </div>
                      <p className="result-card__snippet">
                        <HighlightedText
                          text={r.text.slice(0, 320)}
                          highlight={pickHighlightTerm(r.text, expandedQuery)}
                          cleanBoxDrawing
                        />
                      </p>
                      <div className="result-card__actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() =>
                            onOpenPdf({
                              kind: 'pdf',
                              pdfUrl: r.pdfUrl,
                              title: r.docLabel,
                              subtitle: r.docFile,
                              pageNum: r.pageNum,
                              totalPages: r.totalPages,
                              docKey: r.docKey,
                              highlight: query.trim() || undefined,
                            })
                          }
                        >
                          <FileText size={14} aria-hidden="true" />
                          <span>高清查看第 {r.pageNum} 页</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SubTab 4: Full Course Materials Center (moved from Overview) */}
      {subTab === 'materials' && (
        <section className="reader-pane materials-in-reader" aria-label="全套课程资料档案库">
          <div className="fw-section__head">
            <div>
              <h2 className="fw-section__title">加密原件档案库</h2>
              <p className="fw-section__sub">
                全部本地聊天记录、四周任务书、学长 35 页评审与 100 篇顶会文档、ESP32 与技术路线 PDF、3D 机械臂与第 1 周汇报 PPTX 及工程规范均采用 AES-256-GCM 加密存放，解锁后可随时站内检索、翻页预览与解密下载。
              </p>
            </div>
            {manifest && (
              <span className="badge badge--accent num">
                {manifest.totalFiles} 份 · {manifest.totalSizeMB} MB
              </span>
            )}
          </div>

          {manifestLoading && <SkeletonCards count={6} label="正在读取资料清单…" />}
          {manifestError && (
            <div className="callout callout--error">
              <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
              <div className="callout__body">
                <p>资料清单加载失败：{manifestError}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ marginTop: '8px' }}
                  onClick={onRetryManifest}
                >
                  重试加载
                </button>
              </div>
            </div>
          )}

          {manifest && (
            <>
              <div className="materials-toolbar">
                <ScrollStrip role="group" ariaLabel="按资料类型筛选" className="materials-toolbar__chips">
                  <button
                    type="button"
                    className={matCategory === 'all' ? 'chip chip--active' : 'chip'}
                    aria-pressed={matCategory === 'all'}
                    onClick={() => setMatCategory('all')}
                  >
                    全部 <span className="chip__count num">{manifest.totalFiles}</span>
                  </button>
                  {materialCategories.map(([cat, cnt]) => (
                    <button
                      key={cat}
                      type="button"
                      className={matCategory === cat ? 'chip chip--active' : 'chip'}
                      aria-pressed={matCategory === cat}
                      onClick={() => setMatCategory(cat)}
                    >
                      {cat} <span className="chip__count num">{cnt}</span>
                    </button>
                  ))}
                </ScrollStrip>

                <div className="search-field materials-toolbar__search">
                  <Search size={15} className="search-field__icon" aria-hidden="true" />
                  <input
                    type="search"
                    className="search-field__input"
                    placeholder="筛选文件名或关键词…"
                    value={matQuery}
                    onChange={(e) => setMatQuery(e.target.value)}
                  />
                  {matQuery && (
                    <button
                      type="button"
                      className="icon-btn icon-btn--xs"
                      aria-label="清空资料筛选词"
                      onClick={() => setMatQuery('')}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {filteredMaterials.length === 0 ? (
                <EmptyState
                  icon={<FileText size={24} />}
                  title="没有找到匹配的资料"
                  description="试试切换资料分类或更换文件名关键词。"
                  action={
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => {
                        setMatCategory('all');
                        setMatQuery('');
                      }}
                    >
                      重置筛选
                    </button>
                  }
                />
              ) : (
                <div className="materials-grid">
                  {filteredMaterials.map((f) => {
                    const isImg = f.ext === 'png' || f.ext === 'jpg';
                    const isPpt = f.ext === 'ppt' || f.ext === 'pptx';
                    const isDocx = f.ext === 'docx';
                    const isMd = f.ext === 'md';
                    const isPdf = f.ext === 'pdf';
                    const isEncrypted = /密码|加密/.test(`${f.title} ${f.note}`);
                    const ftClass = isPdf
                      ? 'ft-badge--pdf'
                      : isPpt
                        ? 'ft-badge--ppt'
                        : isDocx || isMd
                          ? 'ft-badge--docx'
                          : 'ft-badge--img';
                    const docKeyMap: Record<string, string> = {
                      'exam-654': 'exam654',
                      'exam-592-pdf': 'exam592',
                      'hw1-pdf': 'hw1',
                      'hw2-pdf': 'hw2',
                      'gdut-notes-2026-pdf': 'gdut-notes-2026',
                      'mooc-ch01': 'mooc-ch01',
                      'mooc-ch02': 'mooc-ch02',
                      'mooc-ch03': 'mooc-ch03',
                      'mooc-ch04': 'mooc-ch04',
                      'mooc-ch05': 'mooc-ch05',
                      'mooc-ch06': 'mooc-ch06',
                      'mooc-ch07': 'mooc-ch07',
                      'mooc-ch08': 'mooc-ch08',
                      'mooc-ch09': 'mooc-ch09',
                    };
                    return (
                      <article key={f.id} className="material-card">
                        <div className="material-card__top">
                          <div className="material-card__badges">
                            <span className={`ft-badge ${ftClass}`}>{f.ext.toUpperCase()}</span>
                            <span className="badge">{f.category}</span>
                            {isEncrypted && (
                              <span className="badge badge--warning">
                                <Lock size={11} aria-hidden="true" />
                                需课程密码
                              </span>
                            )}
                          </div>
                          <span className="material-card__size num">{f.sizeLabel}</span>
                        </div>

                        <h3 className="material-card__title" title={f.title}>
                          {f.title}
                        </h3>
                        <p className="material-card__file" title={f.fileName}>
                          {f.fileName}
                        </p>
                        <p className="material-card__note" title={f.note}>
                          {f.note}
                        </p>

                        <div className="material-card__actions">
                          {isPpt && f.previewPdfUrl && (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => {
                                const cleanName = f.urlPath.split('/').pop() ?? '';
                                onOpenPptRef(cleanName, 1);
                              }}
                            >
                              <Presentation size={14} aria-hidden="true" />
                              <span>在线预览（{f.pages}页）</span>
                            </button>
                          )}
                          {isPdf && f.previewPdfUrl && (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() =>
                                onOpenPdf({
                                  kind: 'pdf',
                                  pdfUrl: f.previewPdfUrl!,
                                  title: f.title,
                                  subtitle: f.fileName,
                                  pageNum: 1,
                                  totalPages: f.pages,
                                  downloadUrl: f.urlPath,
                                  downloadName: f.fileName,
                                  docKey: docKeyMap[f.id],
                                })
                              }
                            >
                              <FileText size={14} aria-hidden="true" />
                              <span>站内翻页（{f.pages}页）</span>
                            </button>
                          )}
                          {(isDocx || isMd || f.ext === 'txt' || f.ext === 'json') && f.indexed && (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => {
                                setDocFilter(f.fileName);
                                setSubTab('search');
                              }}
                            >
                              <Search size={14} aria-hidden="true" />
                              <span>全文检索</span>
                            </button>
                          )}
                          {isImg && (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => void handlePreviewImage(f.urlPath, f.fileName, f.title)}
                            >
                              <ImageIcon size={14} aria-hidden="true" />
                              <span>查看大图</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => void handleDownloadMaterial(f.urlPath, f.fileName)}
                          >
                            <Download size={14} aria-hidden="true" />
                            <span>解密下载原件</span>
                          </button>
                          {inWeChat && (
                            <span className="wechat-dl-tip">微信内无法下载，请点右上角 ··· 在浏览器打开</span>
                          )}

                          {(isPdf || isImg) && (
                            <button
                              type="button"
                              className="icon-btn icon-btn--sm"
                              onClick={() => void handleOpenExternal(f.urlPath, f.fileName)}
                              aria-label={`在新窗口打开 ${f.title}`}
                              title="解密并在新窗口打开"
                            >
                              <ExternalLink size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* SubTab 5: Personal Annotation Checklist */}
      {subTab === 'notes' && (
        <div className="result-stack">
          <div className="results-summary-bar">
            <span className="badge badge--accent num">
              共 {allChecklist.length} 项打卡点 · 已掌握 {allChecklist.filter((i) => i.checked).length} 项
            </span>
            <div className="btn-group">
              <button type="button" className="btn btn--secondary btn--sm" onClick={onExportNotesMd}>
                <Download size={14} aria-hidden="true" />
                <span>导出我的笔记（MD）</span>
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onPrintNotes}>
                <Printer size={14} aria-hidden="true" />
                <span>打印笔记汇总</span>
              </button>
            </div>
          </div>
          {allChecklist.map((item) => (
            <article key={item.id} className="result-card">
              <div className="badge-row" style={{ justifyContent: 'space-between' }}>
                <span className="badge badge--accent">
                  <RichInline text={item.source} />
                </span>
                <label className={item.checked ? 'check-pill check-pill--checked' : 'check-pill'}>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => onToggleChecked(item.id)}
                  />
                  <span className="check-pill__box" aria-hidden="true">
                    {item.checked && <Check size={12} />}
                  </span>
                  <span>{item.checked ? '已掌握' : '待复习'}</span>
                </label>
              </div>
              <p className="result-card__snippet">
                <RichInline text={item.text} />
              </p>
              {item.custom && (
                <div className="callout callout--warning">
                  <div className="callout__body">
                    <strong>我的笔记：</strong>
                    {item.custom}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Lightbox Modal for Exam 592 original scans */}
      {previewImgUrl && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={previewImgUrl.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewImgUrl(null);
          }}
        >
          <div className="viewer-modal viewer-modal--img">
            <header className="viewer-modal__head">
              <strong className="viewer-modal__title">{previewImgUrl.title}</strong>
              <div className="btn-group">
                <a className="btn btn--secondary btn--sm" href={previewImgUrl.url} download>
                  <Download size={14} aria-hidden="true" />
                  <span>下载原图</span>
                </a>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => {
                    setPreviewImgUrl(null);
                    onJumpToPaper(1);
                  }}
                >
                  <span>去刷对应自测卷</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="关闭大图预览"
                  onClick={() => setPreviewImgUrl(null)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </header>
            <div className="viewer-modal__canvas">
              <img src={previewImgUrl.url} alt={previewImgUrl.title} className="viewer-modal__img" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

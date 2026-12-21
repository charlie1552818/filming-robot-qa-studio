import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, HelpCircle, Search, X } from 'lucide-react';
import type { MockPaper } from '../types';

/** Compact circular progress ring for top bar & status widgets */
export function ProgressRing({
  value,
  max,
  size = 24,
  strokeWidth = 2.6,
  ariaLabel,
}: {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  ariaLabel?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="progress-ring"
      aria-label={ariaLabel}
      role={ariaLabel ? 'img' : undefined}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--color-border-strong)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

/** Shared content-role legend + usage tip popover */
export function UsageTipPopover({
  label = '使用说明',
  summary,
  showRoleLegend = true,
}: {
  label?: string;
  summary: string;
  showRoleLegend?: boolean;
}) {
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

  return (
    <div className="tip-popover-wrap" ref={wrapRef}>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <HelpCircle size={15} aria-hidden="true" />
        <span>{label}</span>
      </button>

      {open && (
        <div className="tip-popover" role="dialog" aria-label={label}>
          <div className="tip-popover__head">
            <strong>快速上手</strong>
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="关闭使用说明"
              onClick={() => setOpen(false)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <p className="tip-popover__body">{summary}</p>
          {showRoleLegend && (
            <div className="role-legend" aria-label="内容区块样式图例">
              <div className="role-legend__title">全站统一色块图例</div>
              <div className="role-legend__grid">
                <span className="role-swatch role-swatch--question">原题：暖白强边框卡片</span>
                <span className="role-swatch role-swatch--guide">辅导精讲：暖灰柔底 + 墨色竖条</span>
                <span className="role-swatch role-swatch--textbook">教材原文：暖米底 + 江西拙楷金橙高亮</span>
                <span className="role-swatch role-swatch--pitfall">避坑提醒：赭石警示块</span>
                <span className="role-swatch role-swatch--answer">标准答案：松绿标答卡</span>
              </div>
            </div>
          )}
          <div className="tip-popover__meta num">
            <span>
              版本 v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.2.0'} · 构建于{' '}
              {typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '2026-12-04'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Single-row horizontally scrollable chip strip with soft edge fades, ‹/› scroll buttons & mouse-wheel horizontal scroll */
export function ScrollStrip({
  children,
  className = '',
  role,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  role?: string;
  ariaLabel?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const update = () => {
      setFadeLeft(el.scrollLeft > 4);
      setFadeRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    update();
    const raf = window.requestAnimationFrame(update);
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    // Also convert vertical mouse wheel to horizontal scroll when hovering an overflowing strip on desktop
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (el.scrollWidth <= el.clientWidth + 4) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const atStart = el.scrollLeft <= 1 && e.deltaY < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && e.deltaY > 0;
      if (atStart || atEnd) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.cancelAnimationFrame(raf);
      el.removeEventListener('scroll', update);
      el.removeEventListener('wheel', onWheel);
      ro.disconnect();
    };
  }, [children]);

  const scrollByStep = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <div
      className={`scroll-strip ${fadeLeft ? 'scroll-strip--fade-l' : ''} ${fadeRight ? 'scroll-strip--fade-r' : ''} ${className}`}
    >
      {fadeLeft && (
        <button
          type="button"
          className="scroll-strip__arrow scroll-strip__arrow--left"
          aria-label="向左滚动更多选项"
          title="向左滚动"
          onClick={() => scrollByStep(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
      )}
      <div ref={scrollerRef} className="scroll-strip__inner" role={role} aria-label={ariaLabel}>
        {children}
      </div>
      {fadeRight && (
        <button
          type="button"
          className="scroll-strip__arrow scroll-strip__arrow--right"
          aria-label="向右滚动更多选项"
          title="向右滚动"
          onClick={() => scrollByStep(1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Shimmer skeleton list replacing plain-text loading states */
export function SkeletonCards({ count = 4, label }: { count?: number; label?: string }) {
  return (
    <div className="skeleton-list" role="status" aria-busy="true" aria-label={label ?? '正在加载'}>
      {label && <span className="visually-hidden">{label}</span>}
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-row">
            <div className="skeleton-pill" style={{ width: '78px' }} />
            <div className="skeleton-pill" style={{ width: '56px' }} />
            <div className="skeleton-pill" style={{ width: '92px' }} />
          </div>
          <div className="skeleton-line" style={{ width: `${72 + ((i * 11) % 22)}%` }} />
          <div className="skeleton-line" style={{ width: `${55 + ((i * 17) % 30)}%` }} />
        </div>
      ))}
    </div>
  );
}

/** Empty state block with icon, short message, and optional CTA */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon" aria-hidden="true">
        {icon}
      </div>
      <h3 className="empty-state__title">{title}</h3>
      {description && <p className="empty-state__desc">{description}</p>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

/** Searchable grouped paper combobox for 在线刷题 (replaces native <select>) */
export function PaperCombobox({
  papers,
  selectedPaperId,
  paperRounds,
  onSelectPaper,
}: {
  papers: MockPaper[];
  selectedPaperId: number;
  paperRounds: Record<number, number>;
  onSelectPaper: (id: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedPaper = papers.find((p) => p.id === selectedPaperId) ?? papers[0];
  const selectedRound = selectedPaper ? paperRounds[selectedPaper.id] ?? 1 : 1;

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
    window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups: Array<{ label: string; items: MockPaper[] }> = [
      { label: '广工真题与老师勾画必考', items: [] },
      { label: '课堂与总复习 PPT 例题习题', items: [] },
      { label: '课程作业', items: [] },
      { label: '专项卷', items: [] },
      { label: '西北大学 MOOC', items: [] },
    ];
    for (const p of papers) {
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.typeSummary.toLowerCase().includes(q) &&
        !String(p.id).includes(q)
      ) {
        continue;
      }
      if (
        p.id === 32 ||
        p.id === 1 ||
        p.id === 2 ||
        p.id === 31 ||
        p.title.includes('老师勾画') ||
        p.title.includes('A卷') ||
        p.title.includes('随堂考题')
      ) {
        groups[0].items.push(p);
      } else if (p.id >= 23 || p.title.includes('PPT')) {
        groups[1].items.push(p);
      } else if (p.title.includes('作业')) {
        groups[2].items.push(p);
      } else if (p.title.includes('MOOC') || p.title.includes('西北大学')) {
        groups[4].items.push(p);
      } else {
        groups[3].items.push(p);
      }
    }
    // Pin Paper 32 (★ 老师勾画课后书面作业全集) right at the top of group 0
    const pinOrder = (id: number) => (id === 32 ? 0 : id === 1 ? 1 : id === 2 ? 2 : id === 31 ? 3 : 10 + id);
    groups[0].items.sort((a, b) => pinOrder(a.id) - pinOrder(b.id));
    return groups.filter((g) => g.items.length > 0);
  }, [papers, query]);

  return (
    <div className="combobox" ref={wrapRef}>
      <button
        type="button"
        className="combobox__trigger"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="选择刷题套卷"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="combobox__value">
          <span className="combobox__title">
            {selectedPaper ? `套卷 ${selectedPaper.id} · ${selectedPaper.title}` : '选择刷题套卷'}
          </span>
          {selectedPaper && (
            <span className="combobox__meta num">
              {selectedPaper.questionCount} 题 · {selectedPaper.typeSummary} · 第 {selectedRound} 轮
            </span>
          )}
        </div>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={open ? 'combobox__chev combobox__chev--open' : 'combobox__chev'}
        />
      </button>

      {open && (
        <div className="combobox__panel" role="listbox" aria-label={`全部 ${papers.length} 套刷题套卷`}>
          <div className="combobox__search">
            <Search size={14} aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              className="combobox__input"
              placeholder="搜索套卷名、章节或题型…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="清空套卷搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="combobox__list">
            {grouped.length === 0 ? (
              <div className="combobox__empty">未找到匹配的套卷</div>
            ) : (
              grouped.map((g) => (
                <div key={g.label} className="combobox__group">
                  <div className="combobox__group-label">
                    <span>{g.label}</span>
                    <span className="num">{g.items.length} 套</span>
                  </div>
                  {g.items.map((p) => {
                    const active = p.id === selectedPaperId;
                    const round = paperRounds[p.id] ?? 1;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={active ? 'combobox__opt combobox__opt--active' : 'combobox__opt'}
                        onClick={() => {
                          onSelectPaper(p.id);
                          setOpen(false);
                          setQuery('');
                        }}
                      >
                        <div className="combobox__opt-main">
                          <span className="combobox__opt-title">
                            <span className="combobox__opt-id num">#{p.id}</span>
                            {p.title}
                          </span>
                          <span className="combobox__opt-sub num">
                            {p.questionCount} 题 · {p.typeSummary} · 第 {round} 轮
                          </span>
                        </div>
                        {active && <Check size={15} className="combobox__opt-check" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Accessible toggle switch */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  id?: string;
}) {
  return (
    <label className="switch-field" htmlFor={id}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={checked ? 'switch switch--on' : 'switch'}
        onClick={() => onChange(!checked)}
      >
        <span className="switch__thumb" />
      </button>
      <span className="switch-field__label">{label}</span>
    </label>
  );
}

/** Responsive mobile drawer / bottom sheet */
export function MobileSheet({
  open,
  title,
  onClose,
  variant = 'drawer',
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  variant?: 'drawer' | 'sheet';
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={variant === 'sheet' ? 'sheet-panel sheet-panel--bottom' : 'sheet-panel sheet-panel--left'}>
        <header className="sheet-panel__head">
          <strong>{title}</strong>
          <button type="button" className="icon-btn" aria-label={`关闭${title}`} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="sheet-panel__body">{children}</div>
      </div>
    </div>
  );
}

/** Lightweight toast banner */
export function ToastNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="toast-notice" role="status" aria-live="polite">
      <Check size={15} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

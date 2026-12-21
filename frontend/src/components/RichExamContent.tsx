import { useEffect, useId, useMemo, useState } from 'react';
import { Check, Copy, X, ZoomIn } from 'lucide-react';
import katex from 'katex';
import { splitPlainTextWithAutoMath } from '../utils/autoLatex';

let mermaidInitialized = false;

function CodeBlockWithTools({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => code.replace(/\n$/, '').split('\n'), [code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="code-card">
      <div className="code-card__head">
        <span className="code-card__lang">{lang ? lang.toUpperCase() : 'CODE'}</span>
        <button type="button" className="btn btn--ghost btn--xs" onClick={handleCopy}>
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span>{copied ? '已复制' : '复制代码'}</span>
        </button>
      </div>
      <pre className="exam-code-block">
        <code>
          {lines.map((line, i) => (
            <span key={i} className="code-line">
              <span className="code-line__num num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="code-line__text">{line || ' '}</span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

async function getMermaid() {
  const mod = await import('mermaid');
  const mermaid = mod.default;
  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      securityLevel: 'loose',
      themeVariables: {
        background: '#F8F6F1',
        primaryColor: '#EFEAE0',
        primaryTextColor: '#1B1A17',
        primaryBorderColor: '#1B1A17',
        lineColor: '#4A4740',
        secondaryColor: '#EAE4D6',
        tertiaryColor: '#F8F6F1',
        edgeLabelBackground: '#F8F6F1',
        fontFamily: 'Noto Sans SC, PingFang SC, Microsoft YaHei, sans-serif',
        fontSize: '13px',
      },
    });
    mermaidInitialized = true;
  }
  return mermaid;
}

function MermaidDiagram({ code }: { code: string }) {
  const rawId = useId();
  const safeId = useMemo(() => `mmd_${rawId.replace(/[^a-zA-Z0-9]/g, '')}`, [rawId]);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSvg(null);
    setFailed(false);

    (async () => {
      try {
        const mermaid = await getMermaid();
        const result = await mermaid.render(`${safeId}_${Date.now()}`, code);
        if (!cancelled) {
          setSvg(result.svg);
        }
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, safeId]);

  return (
    <div className="mermaid-box">
      <div className="mermaid-box__head">
        <span className="mermaid-box__label">结构化拓扑 / 时序图示</span>
        <button
          type="button"
          className="btn btn--quiet btn--sm"
          onClick={() => setShowSource((v) => !v)}
        >
          {showSource ? '返回图示' : '查看源码'}
        </button>
      </div>
      {showSource || failed ? (
        <pre className="exam-code-block">
          <code>{code}</code>
        </pre>
      ) : svg ? (
        <div
          className="mermaid-box__svg"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="mermaid-box__loading">正在绘制图示…</div>
      )}
    </div>
  );
}

function renderLatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      throwOnError: false,
      displayMode,
      strict: 'ignore',
    });
  } catch {
    return expr;
  }
}

export function stripMarkdownPlain(text: string): string {
  return text
    .replace(/\$\$([^$]+)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\times/g, '×')
    .trim();
}

export function RichInline({ text }: { text: string }) {
  const nodes = useMemo(() => {
    const out: Array<
      | { kind: 'text'; val: string }
      | { kind: 'bold'; val: string }
      | { kind: 'italic'; val: string }
      | { kind: 'code'; val: string }
      | { kind: 'math'; val: string; display: boolean }
    > = [];
    const re = /\$\$([^$]+)\$\$|\$([^$\n]+)\$|\*\*([\s\S]+?)\*\*|`([^`\n]+)`|\*([^*\n]+)\*/g;
    let last = 0;
    let m: RegExpExecArray | null;

    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        for (const seg of splitPlainTextWithAutoMath(text.slice(last, m.index))) {
          if (seg.kind === 'math') {
            out.push({ kind: 'math', val: seg.val, display: false });
          } else {
            out.push({ kind: 'text', val: seg.val });
          }
        }
      }
      if (m[1] !== undefined) {
        out.push({ kind: 'math', val: m[1], display: true });
      } else if (m[2] !== undefined) {
        out.push({ kind: 'math', val: m[2], display: false });
      } else if (m[3] !== undefined) {
        out.push({ kind: 'bold', val: m[3] });
      } else if (m[4] !== undefined) {
        out.push({ kind: 'code', val: m[4] });
      } else if (m[5] !== undefined) {
        out.push({ kind: 'italic', val: m[5] });
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) {
      for (const seg of splitPlainTextWithAutoMath(text.slice(last))) {
        if (seg.kind === 'math') {
          out.push({ kind: 'math', val: seg.val, display: false });
        } else {
          out.push({ kind: 'text', val: seg.val });
        }
      }
    }
    return out;
  }, [text]);

  return (
    <>
      {nodes.map((node, idx) => {
        if (node.kind === 'text') return <span key={idx}>{node.val}</span>;
        if (node.kind === 'bold') {
          return (
            <strong key={idx}>
              <RichInline text={node.val} />
            </strong>
          );
        }
        if (node.kind === 'italic') {
          return (
            <em key={idx}>
              <RichInline text={node.val} />
            </em>
          );
        }
        if (node.kind === 'code') {
          return (
            <code key={idx} className="inline-code">
              {node.val}
            </code>
          );
        }
        return (
          <span
            key={idx}
            className={node.display ? 'katex-display-wrap' : 'katex-inline-wrap'}
            dangerouslySetInnerHTML={{ __html: renderLatexHtml(node.val, node.display) }}
          />
        );
      })}
    </>
  );
}

type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'mermaid'; code: string }
  | { kind: 'image'; alt: string; src: string }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'list'; items: Array<{ indent: number; text: string }> }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'para'; text: string };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code / mermaid block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const code = buf.join('\n').trimEnd();
      if (lang === 'mermaid') {
        blocks.push({ kind: 'mermaid', code });
      } else {
        blocks.push({ kind: 'code', lang, code });
      }
      continue;
    }

    // Standalone markdown image ![alt](src) — supports nested brackets in alt text
    const imgMatch = trimmed.match(/^!\[(.+)\]\(([^()\s]+)\)$/);
    if (imgMatch) {
      blocks.push({ kind: 'image', alt: imgMatch[1].trim(), src: imgMatch[2].trim() });
      i += 1;
      continue;
    }

    // Subheading (### or ####)
    if (/^#{2,5}\s+/.test(trimmed)) {
      blocks.push({ kind: 'heading', text: trimmed.replace(/^#{2,5}\s+/, '') });
      i += 1;
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|') && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // Bullet list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: Array<{ indent: number; text: string }> = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)[-*]\s+(.*)$/);
        if (m) {
          items.push({ indent: m[1].length >= 2 ? 1 : 0, text: m[2].trim() });
        }
        i += 1;
      }
      blocks.push({ kind: 'list', items });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'quote', lines: qLines });
      continue;
    }

    // Normal paragraph (gather consecutive text lines)
    const pLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^!\[(.+)\]\(([^()\s]+)\)$/.test(lines[i].trim()) &&
      !/^#{2,5}\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('|') &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>')
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ kind: 'para', text: pLines.join('\n') });
  }

  return blocks;
}

export function RichExamContent({ markdown }: { markdown: string }) {
  const blocks = useMemo(() => parseBlocks(markdown), [markdown]);
  const [zoomImg, setZoomImg] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    if (!zoomImg) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomImg(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomImg]);

  return (
    <div className="rich-exam">
      {blocks.map((block, idx) => {
        if (block.kind === 'heading') {
          return (
            <h4 key={idx} className="rich-exam__subhead">
              <RichInline text={block.text} />
            </h4>
          );
        }
        if (block.kind === 'mermaid') {
          return <MermaidDiagram key={idx} code={block.code} />;
        }
        if (block.kind === 'image') {
          const resolvedSrc = /^https?:\/\//i.test(block.src)
            ? block.src
            : `${import.meta.env.BASE_URL}${block.src.replace(/^\//, '')}`;
          return (
            <figure key={idx} className="rich-exam__figure">
              <button
                type="button"
                className="rich-exam__img-btn"
                onClick={() => setZoomImg({ src: resolvedSrc, alt: block.alt })}
                title="点击放大查看高清原图"
              >
                <img src={resolvedSrc} alt={block.alt} className="rich-exam__img" loading="lazy" />
              </button>
              {block.alt && (
                <figcaption className="rich-exam__figcaption">
                  <span>{block.alt}</span>
                  <span className="rich-exam__zoom-hint">
                    <ZoomIn size={12} aria-hidden="true" />
                    点击放大
                  </span>
                </figcaption>
              )}
            </figure>
          );
        }
        if (block.kind === 'code') {
          return <CodeBlockWithTools key={idx} code={block.code} lang={block.lang} />;
        }
        if (block.kind === 'table') {
          return (
            <div key={idx} className="exam-table-scroll">
              <table className="bundle-table exam-md-table">
                <thead>
                  <tr>
                    {block.headers.map((h, hi) => (
                      <th key={hi}>
                        <RichInline text={h} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={ri}>
                      {block.headers.map((_, ci) => (
                        <td key={ci}>
                          <RichInline text={row[ci] ?? ''} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.kind === 'list') {
          return (
            <ul key={idx} className="rich-exam__list">
              {block.items.map((item, ii) => (
                <li
                  key={ii}
                  className={item.indent > 0 ? 'rich-exam__li rich-exam__li--nested' : 'rich-exam__li'}
                >
                  <RichInline text={item.text} />
                </li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'quote') {
          return (
            <blockquote key={idx} className="rich-exam__quote">
              {block.lines.map((line, li) => (
                <div key={li}>
                  <RichInline text={line} />
                </div>
              ))}
            </blockquote>
          );
        }
        return (
          <p key={idx} className="rich-exam__para">
            {block.text.split('\n').map((seg, si, arr) => (
              <span key={si}>
                <RichInline text={seg} />
                {si < arr.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}

      {zoomImg && (
        <div
          className="img-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={zoomImg.alt || '原图放大预览'}
          onClick={() => setZoomImg(null)}
        >
          <div className="img-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="img-lightbox-card__head">
              <span className="img-lightbox-card__title">{zoomImg.alt || '原图预览'}</span>
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => setZoomImg(null)}
                aria-label="关闭放大预览"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="img-lightbox-card__body">
              <img src={zoomImg.src} alt={zoomImg.alt} className="img-lightbox-card__img" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

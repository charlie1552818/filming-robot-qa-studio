import { useState, type ReactNode } from 'react';
import { ExternalLink, Image as ImageIcon, Layers } from 'lucide-react';
import type { DiagramType } from '../types';

const BASE_URL = import.meta.env.BASE_URL || '/';
const matUrl = (rel: string) => `${BASE_URL}${rel.replace(/^\/+/, '')}`;

interface OriginalSlideAsset {
  id: string;
  tabLabel: string;
  src: string;
  caption: string;
  alt: string;
}

interface OriginalDiagramShellProps {
  title: string;
  badge?: string;
  originals: OriginalSlideAsset[];
  defaultMode: 'original' | 'interactive';
  interactiveLabel?: string;
  interactiveNode?: ReactNode;
}

function OriginalDiagramShell({
  title,
  badge,
  originals,
  defaultMode,
  interactiveLabel = '交互图解',
  interactiveNode,
}: OriginalDiagramShellProps) {
  const hasInteractive = Boolean(interactiveNode);
  const [mode, setMode] = useState<'original' | 'interactive'>(
    defaultMode === 'original' || !hasInteractive ? 'original' : 'interactive',
  );
  const [origIdx, setOrigIdx] = useState(0);
  const activeOrig = originals[Math.min(origIdx, originals.length - 1)];

  return (
    <figure className="diagram-card diagram-card--dual">
      <div className="diagram-card__head">
        <div className="diagram-card__title-wrap">
          <span>{title}</span>
          {badge && <span className="tag tag--accent">{badge}</span>}
        </div>
        <div className="diagram-mode-switch" role="tablist" aria-label="图解切换">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'original'}
            className={mode === 'original' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
            onClick={() => setMode('original')}
          >
            <ImageIcon size={13} aria-hidden="true" />
            <span>{originals.length > 1 ? `原试卷 / 原PPT图（${originals.length}）` : '原试卷原图'}</span>
          </button>
          {hasInteractive && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'interactive'}
              className={mode === 'interactive' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setMode('interactive')}
            >
              <Layers size={13} aria-hidden="true" />
              <span>{interactiveLabel}</span>
            </button>
          )}
        </div>
      </div>

      {mode === 'original' && activeOrig ? (
        <div className="diagram-orig-body">
          {originals.length > 1 && (
            <div className="diagram-orig-tabs" role="tablist" aria-label="选择原图页">
              {originals.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === origIdx}
                  className={idx === origIdx ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  onClick={() => setOrigIdx(idx)}
                >
                  {item.tabLabel}
                </button>
              ))}
            </div>
          )}
          <div className="diagram-orig-frame">
            <a
              href={matUrl(activeOrig.src)}
              target="_blank"
              rel="noreferrer"
              className="diagram-orig-link"
              title="点击新窗口查看高清原图"
            >
              <img
                src={matUrl(activeOrig.src)}
                alt={activeOrig.alt}
                className="diagram-orig-img"
                loading="lazy"
              />
            </a>
          </div>
          <figcaption className="diagram-orig-caption">
            <span>{activeOrig.caption}</span>
            <a
              href={matUrl(activeOrig.src)}
              target="_blank"
              rel="noreferrer"
              className="btn btn--ghost btn--xs"
            >
              <ExternalLink size={12} aria-hidden="true" />
              <span>新窗口看原图</span>
            </a>
          </figcaption>
        </div>
      ) : (
        <div className="diagram-interactive-slot">{interactiveNode}</div>
      )}
    </figure>
  );
}

export function DiagramRenderer({ type }: { type?: DiagramType }) {
  if (!type) return null;
  switch (type) {
    case 'lower_tri_654':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷与原PPT图示 · A卷654 综1：0-based 下三角矩阵压缩映射"
          badge="原卷P5 + 课件P23"
          defaultMode="original"
          originals={[
            {
              id: 'exam654-p5',
              tabLabel: 'A卷654 第5页原卷图',
              src: 'materials/exam-crops/exam654-p5-lower-tri.png',
              alt: 'A卷654 第5页 0-based 下三角矩阵原卷图示',
              caption: '出处：2022–2023 A卷闭卷(654) 原卷第 5 页（下标明确从 a0,0 起至 an-1,n-1）',
            },
            {
              id: 'ppt-ch05-p23',
              tabLabel: 'Ch5 PPT 第23页映射公式',
              src: 'materials/exam-crops/ppt-ch05-p23-lower-tri.png',
              alt: '第5章原版 PPT 第23页 下三角矩阵压缩公式',
              caption: '出处：课堂原版 PPT ch05-array-glist.ppt 第 23 页（0-based 下三角压缩映射与末单元存常量 c）',
            },
          ]}
        />
      );
    case 'chain_stack_592':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷与原PPT图示 · A卷592 填16：带头结点链栈栈顶识图"
          badge="A卷592 原卷实拍"
          defaultMode="original"
          originals={[
            {
              id: 'exam592-p3-stack',
              tabLabel: 'A卷592 第3页原卷图',
              src: 'materials/exam-592-imgs/p03-fill-q15-17.png',
              alt: 'A卷592 第3页 填16带头结点链栈原卷图',
              caption: '出处：2022–2023 A卷开卷(592) 原卷第 3 页（填 16 带头结点链栈：栈顶在表头首元结点 8）',
            },
            {
              id: 'ppt-rev-p37',
              tabLabel: '总复习 PPT P37 链栈定义',
              src: 'materials/exam-crops/ppt-rev-p37-chain-stack.png',
              alt: '总复习 PPT 第37页 链栈的存储结构定义',
              caption: '出处：总复习课件 final-review.pptx 第 37 页（链栈以链头作栈顶，入出栈 O(1)）',
            },
          ]}
        />
      );
    case 'stack_pop':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷与原PPT图示 · A卷654 选3：栈态快照与 LIFO 出栈序锁定"
          badge="A卷654 第1页原卷图"
          defaultMode="original"
          interactiveLabel="栈态解析图"
          originals={[
            {
              id: 'exam654-p1-q03',
              tabLabel: 'A卷654 第1页第3题原卷图',
              src: 'materials/exam-crops/exam654-p1-q03-full.png',
              alt: 'A卷654 第1页 选择第3题 栈状态原卷图示',
              caption: '出处：2022–2023 A卷闭卷(654) 原卷第 1 页选择第 3 题（栈顶 a3、栈底 a1 原卷图示）',
            },
            {
              id: 'ppt-rev-p34',
              tabLabel: '总复习 PPT P34 栈 LIFO 原图',
              src: 'materials/exam-crops/ppt-rev-p34-stack-lifo.png',
              alt: '总复习 PPT 第34页 栈的后进先出操作特性原图',
              caption: '出处：总复习课件 final-review.pptx 第 34 页（栈的操作特性：后进先出 LIFO）',
            },
          ]}
          interactiveNode={<StackPopDiagram />}
        />
      );
    case 'sparse_transpose':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷 & 课堂同题PPT原图 · A卷654 综3：稀疏矩阵快速转置"
          badge="原卷P6 + Ch5 PPT P71–72 原图"
          defaultMode="original"
          interactiveLabel="交互分步追踪 (8步)"
          originals={[
            {
              id: 'exam654-p6',
              tabLabel: 'A卷654 第6页原卷矩阵 M',
              src: 'materials/exam-crops/exam654-p6-sparse-m.png',
              alt: 'A卷654 第6页 6x5 稀疏矩阵 M 原卷图示',
              caption: '出处：2022–2023 A卷闭卷(654) 原卷第 6 页综合第 3 题原图',
            },
            {
              id: 'ppt-ch05-p71',
              tabLabel: 'Ch5 PPT P71 同题 num/cpot 原图',
              src: 'materials/exam-crops/ppt-ch05-p71-fast-transpose.png',
              alt: '第5章原版 PPT 第71页 完全同数字稀疏矩阵 num 与 cpot 原图',
              caption: '出处：课堂原版 PPT ch05-array-glist.ppt 第 71 页（与 A卷654 综3 数字完全一致！）',
            },
            {
              id: 'ppt-ch05-p72',
              tabLabel: 'Ch5 PPT P72 同题箭头落位原图',
              src: 'materials/exam-crops/ppt-ch05-p72-fast-transpose-arrows.png',
              alt: '第5章原版 PPT 第72页 稀疏矩阵快速转置箭头落位图',
              caption: '出处：课堂原版 PPT ch05-array-glist.ppt 第 72 页（一次定位快速转置箭头落位标准示图）',
            },
          ]}
          interactiveNode={<SparseTransposeDiagram />}
        />
      );
    case 'kmp_next':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷与原PPT图示 · A卷654 综4：KMP 模式串 next 推导"
          badge="A卷654 第6页原卷 + KMP PPT P21"
          defaultMode="original"
          interactiveLabel="交互手算 ('abaabcabc')"
          originals={[
            {
              id: 'exam654-p6-q04',
              tabLabel: 'A卷654 第6页第4题原卷图',
              src: 'materials/exam-crops/exam654-p6-q04-kmp.png',
              alt: 'A卷654 第6页 综合第4题 KMP算法原卷图示',
              caption: '出处：2022–2023 A卷闭卷(654) 原卷第 6 页综合第 4 题原卷截页（原卷无配图；可切换标签查看 KMP PPT P21 原图）',
            },
            {
              id: 'ppt-kmp-p21',
              tabLabel: 'KMP PPT P21 NEXT 推导原图',
              src: 'materials/exam-crops/ppt-kmp-p21-next.png',
              alt: 'KMP算法.ppt 第21页 NEXT值表推导规则原图',
              caption: '出处：课堂原版 PPT ch04-kmp.ppt 第 21 页（0-based NEXT 值表逐位推导标准规则）',
            },
          ]}
          interactiveNode={<KmpNextDiagram />}
        />
      );
    case 'btree_654':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷与原PPT图示 · A卷654 综5：由先序与中序还原二叉树"
          badge="A卷654 第7页原卷 + Ch6 PPT P133"
          defaultMode="original"
          interactiveLabel="答案还原树 (ABDFHCEG)"
          originals={[
            {
              id: 'exam654-p7-q05',
              tabLabel: 'A卷654 第7页第5题原卷图',
              src: 'materials/exam-crops/exam654-p7-q05-btree.png',
              alt: 'A卷654 第7页 综合第5题 由前序和中序还原二叉树原卷图示',
              caption: '出处：2022–2023 A卷闭卷(654) 原卷第 7 页综合第 5 题原卷截页（原卷由考生作图、未附答案图；可切标签看 Ch6 PPT P133 或答案还原树）',
            },
            {
              id: 'ppt-ch06-p133',
              tabLabel: 'Ch6 PPT P133 遍历还原示图',
              src: 'materials/exam-crops/ppt-ch06-p133-btree.png',
              alt: '第6章原版 PPT 第133页 由两遍历序列还原二叉树原图',
              caption: '出处：课堂原版 PPT ch06-tree.ppt 第 133 页（拆根切分还原二叉树同类范例原图）',
            },
          ]}
          interactiveNode={<BTree654Diagram />}
        />
      );
    case 'huffman_654':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷与原PPT图示 · A卷654 综6 / 教材P207 3-6 规范哈夫曼树"
          badge="A卷654 第7页原卷 + Ch6 PPT P127–128"
          defaultMode="original"
          interactiveLabel="答案树对照 (A..H · 15结点)"
          originals={[
            {
              id: 'exam654-p7-q06',
              tabLabel: 'A卷654 第7页第6题原卷图',
              src: 'materials/exam-crops/exam654-p7-q06-huffman.png',
              alt: 'A卷654 第7页 综合第6题 8字母哈夫曼编码原卷图示',
              caption: '出处：2022–2023 A卷闭卷(654) 原卷第 7 页综合第 6 题原卷截页（原卷未附答案树图；可切标签看 Ch6 PPT P127–128 规范原图或答案树对照）',
            },
            {
              id: 'ppt-ch06-p127',
              tabLabel: 'Ch6 PPT P127 五步建树与左0右1原图',
              src: 'materials/exam-crops/ppt-ch06-p127-huffman-steps.png',
              alt: '第6章原版 PPT 第127页 哈夫曼树五步构建与左0右1编码原图',
              caption: '出处：课堂原版 PPT ch06-tree.ppt 第 127 页（构建哈夫曼树 5 步演示 + 左 0 右 1 标码规范）',
            },
            {
              id: 'ppt-ch06-p128',
              tabLabel: 'Ch6 PPT P128 规范哈夫曼树约定原图',
              src: 'materials/exam-crops/ppt-ch06-p128-huffman-canonical.png',
              alt: '第6章原版 PPT 第128页 规范哈夫曼树左小右大、浅左深右规定',
              caption: '出处：课堂原版 PPT ch06-tree.ppt 第 128 页（总复习 P90 同页：左小右大、同权浅左深右铁律）',
            },
          ]}
          interactiveNode={<Huffman654Diagram />}
        />
      );
    case 'mst_592':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷实拍与算法对照 · A卷592 填16–17：链栈图与 Kruskal/Prim 无向网"
          badge="A卷592 第3页原卷实拍"
          defaultMode="original"
          interactiveLabel="交互算法对照 (Kruskal vs Prim)"
          originals={[
            {
              id: 'exam592-p3',
              tabLabel: 'A卷592 第3页原卷实图',
              src: 'materials/exam-592-imgs/p03-fill-q15-17.png',
              alt: 'A卷592 第3页 填15-17 原卷实拍图（含链栈与4顶点带权无向图）',
              caption: '出处：2022–2023 A卷开卷(592) 原卷第 3 页实拍原图（含填 16 链栈图与填 17 带权无向图）',
            },
          ]}
          interactiveNode={<Mst592Diagram />}
        />
      );
    case 'aoe_592':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷实拍与关键路径 · A卷592 计算1：12 项工序 AOE 网"
          badge="A卷592 第6页原卷实拍"
          defaultMode="original"
          interactiveLabel="交互关键路径图 (E=4 vs E=8)"
          originals={[
            {
              id: 'exam592-p6',
              tabLabel: 'A卷592 第6页原卷实图',
              src: 'materials/exam-592-imgs/p06-calc-q1-aoe.png',
              alt: 'A卷592 第6页 12项工序 AOE 关键路径原卷实拍图',
              caption: '出处：2022–2023 A卷开卷(592) 原卷第 6 页计算第 1 题原卷表格实拍',
            },
          ]}
          interactiveNode={<Aoe592Diagram />}
        />
      );
    case 'maze_592':
      return (
        <OriginalDiagramShell
          key={type}
          title="原卷实拍与栈追踪 · A卷592 计算2：4×4 迷宫机器人"
          badge="A卷592 第7页原卷实拍"
          defaultMode="original"
          interactiveLabel="交互栈步进追踪 (11步)"
          originals={[
            {
              id: 'exam592-p7',
              tabLabel: 'A卷592 第7页原卷实图',
              src: 'materials/exam-592-imgs/p07-calc-q2-maze.png',
              alt: 'A卷592 第7页 4x4 黑白迷宫网格与栈状态表原卷实拍图',
              caption: '出处：2022–2023 A卷开卷(592) 原卷第 7 页计算第 2 题迷宫网格原卷实拍',
            },
          ]}
          interactiveNode={<Maze592Diagram />}
        />
      );
    default:
      return null;
  }
}

export function StackPopDiagram() {
  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>交互图解 · A卷654 选3：a4 进栈前的栈状态快照</span>
        <span className="tag tag--accent">LIFO 相对序锁定</span>
      </div>
      <svg viewBox="0 0 640 190" className="diagram-svg" role="img" aria-label="栈状态图示">
        <rect x="0" y="0" width="640" height="190" fill="#F8F6F1" />
        {/* Stack bucket */}
        <path d="M 140 34 L 140 162 L 240 162 L 240 34" fill="none" stroke="#161614" strokeWidth="2.4" />
        {[
          { y: 122, label: 'a1（栈底）', fill: '#EFECE4', stroke: '#A79F8F' },
          { y: 84, label: 'a2（压在 a1 上）', fill: '#E7E1D3', stroke: '#1C1B18' },
          { y: 46, label: 'a3（栈顶）', fill: '#E8F3EC', stroke: '#2B6B46' },
        ].map((item) => (
          <g key={item.label}>
            <rect x="148" y={item.y} width="84" height="32" fill={item.fill} stroke={item.stroke} strokeWidth="1.4" />
            <text x="190" y={item.y + 20} textAnchor="middle" fontSize="12" fontWeight="600" fill="#161614">
              {item.label.slice(0, 2)}
            </text>
          </g>
        ))}
        <text x="128" y="66" textAnchor="end" fontSize="11.5" fill="#2B6B46" fontWeight="600">
          栈顶 →
        </text>
        <text x="128" y="142" textAnchor="end" fontSize="11.5" fill="#66635B">
          栈底 →
        </text>
        {/* Incoming a4 */}
        <rect x="290" y="28" width="64" height="30" fill="#F7EFE0" stroke="#8B5A12" strokeWidth="1.5" strokeDasharray="4 2" />
        <text x="322" y="48" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#8B5A12">
          待入 a4
        </text>
        <path d="M 288 43 Q 252 43 246 28" fill="none" stroke="#8B5A12" strokeWidth="1.6" strokeDasharray="3 2" />
        {/* Rule box */}
        <rect x="380" y="26" width="240" height="136" fill="#EFECE4" stroke="#CFC8BA" strokeWidth="1.2" />
        <text x="394" y="50" fontSize="12.5" fontWeight="700" fill="#161614">
          相对出栈序锁定结论：
        </text>
        <text x="394" y="74" fontSize="11.5" fill="#1C1B18" fontWeight="600">
          必满足：a3 先于 a2，a2 先于 a1
        </text>
        <text x="394" y="98" fontSize="11" fill="#373632">
          • a4 可插入 4 处缝隙：
        </text>
        <text x="404" y="116" fontSize="10.8" fill="#2B6B46" fontFamily="monospace">
          a4,a3,a2,a1 | a3,a4,a2,a1
        </text>
        <text x="404" y="132" fontSize="10.8" fill="#2B6B46" fontFamily="monospace">
          a3,a2,a4,a1 | a3,a2,a1,a4
        </text>
        <text x="394" y="152" fontSize="11" fill="#A83324" fontWeight="700">
          ✗ C 项 a3,a1,a4,a2 令 a1 先于 a2 违背 LIFO
        </text>
      </svg>
    </figure>
  );
}

const SPARSE_M: Array<[number, number, number]> = [
  [1, 2, 12],
  [1, 3, 9],
  [3, 1, -3],
  [3, 5, 14],
  [4, 3, 24],
  [5, 2, 18],
  [6, 1, 15],
  [6, 4, -7],
];
const SPARSE_DEST = [3, 5, 1, 8, 6, 4, 2, 7]; // 1-based slot in T

export function SparseTransposeDiagram() {
  const [step, setStep] = useState<number>(8);
  const cpotInit = [1, 3, 5, 7, 8];
  const numCols = [2, 2, 2, 1, 1];
  const curCpot = [...cpotInit];
  const placed: Record<number, { fromIdx: number; r: number; c: number; v: number }> = {};
  for (let i = 0; i < step; i++) {
    const [r, c, v] = SPARSE_M[i];
    const slot = curCpot[c - 1];
    placed[slot] = { fromIdx: i + 1, r: c, c: r, v };
    curCpot[c - 1] += 1;
  }

  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>交互追踪 · A卷654 综3：稀疏矩阵快速转置（步骤 {step}/8）</span>
        <div className="mock-pager">
          <button type="button" className="btn btn--quiet btn--sm" disabled={step <= 0} onClick={() => setStep((s) => s - 1)}>
            上一步
          </button>
          <button type="button" className="btn btn--accent-outline btn--sm" disabled={step >= 8} onClick={() => setStep((s) => s + 1)}>
            下一步
          </button>
          <button type="button" className="btn btn--quiet btn--sm" onClick={() => setStep(step === 8 ? 1 : 8)}>
            {step === 8 ? '从头演练' : '展示全貌'}
          </button>
        </div>
      </div>
      <div className="diagram-meta-strip">
        <span>
          <code>num[1..5]</code> = [{numCols.join(', ')}]
        </span>
        <span>
          初始 <code>cpot[1..5]</code> = [{cpotInit.join(', ')}]
        </span>
        <span>
          当前 <code>cpot[1..5]</code> = <strong>[{curCpot.join(', ')}]</strong>
        </span>
      </div>
      <svg viewBox="0 0 680 264" className="diagram-svg" role="img" aria-label="稀疏矩阵快速转置追踪图">
        <rect x="0" y="0" width="680" height="264" fill="#F8F6F1" />
        <text x="110" y="20" textAnchor="middle" fontSize="12" fontWeight="700" fill="#161614">
          原三元组表 M（6×5, tu=8）
        </text>
        <text x="565" y="20" textAnchor="middle" fontSize="12" fontWeight="700" fill="#161614">
          转置三元组表 T（5×6, tu=8）
        </text>
        {/* Arrows */}
        {SPARSE_M.map((_, i) => {
          if (i >= step) return null;
          const dest = SPARSE_DEST[i] - 1;
          const y1 = 42 + i * 28;
          const y2 = 42 + dest * 28;
          const isCur = i === step - 1;
          return (
            <path
              key={i}
              d={`M 212 ${y1} C 310 ${y1}, 365 ${y2}, 456 ${y2}`}
              fill="none"
              stroke={isCur ? '#A83324' : '#1C1B18'}
              strokeWidth={isCur ? 2.4 : 1.2}
              opacity={isCur ? 1 : 0.45}
            />
          );
        })}
        {/* M rows */}
        {SPARSE_M.map(([r, c, v], i) => {
          const y = 30 + i * 28;
          const isCur = i === step - 1;
          const done = i < step;
          return (
            <g key={`m-${i}`}>
              <rect
                x="24"
                y={y}
                width="188"
                height="24"
                fill={isCur ? '#F9EAE7' : done ? '#E7E1D3' : '#EFECE4'}
                stroke={isCur ? '#A83324' : done ? '#1C1B18' : '#CFC8BA'}
                strokeWidth={isCur ? 1.6 : 1}
              />
              <text x="118" y={y + 16} textAnchor="middle" fontSize="11.2" fontFamily="monospace" fill="#161614">
                M[{i + 1}] = ({r}, {c}, {v})
              </text>
            </g>
          );
        })}
        {/* T rows */}
        {[1, 2, 3, 4, 5, 6, 7, 8].map((slot) => {
          const y = 30 + (slot - 1) * 28;
          const entry = placed[slot];
          const isCur = entry && entry.fromIdx === step;
          return (
            <g key={`t-${slot}`}>
              <rect
                x="458"
                y={y}
                width="198"
                height="24"
                fill={isCur ? '#F9EAE7' : entry ? '#E8F3EC' : '#F8F6F1'}
                stroke={isCur ? '#A83324' : entry ? '#2B6B46' : '#CFC8BA'}
                strokeWidth={isCur ? 1.6 : 1}
                strokeDasharray={entry ? undefined : '4 2'}
              />
              <text x="557" y={y + 16} textAnchor="middle" fontSize="11.2" fontFamily="monospace" fill={entry ? '#161614' : '#8A857C'}>
                {entry ? `T[${slot}] = (${entry.r}, ${entry.c}, ${entry.v})` : `T[${slot}] 待落位`}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

const KMP_STR = 'abaabcabc';
const KMP_NEXT1 = [0, 1, 1, 2, 2, 3, 1, 2, 3];
const KMP_PREFIX_LEN = [0, 0, 0, 1, 1, 2, 0, 1, 2];

export function KmpNextDiagram() {
  const [focusJ, setFocusJ] = useState<number>(6); // 1-based j=6 ('c') shows 'ab' match!
  const k = KMP_PREFIX_LEN[focusJ - 1];
  const sub = KMP_STR.slice(0, focusJ - 1);

  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>交互手算 · A卷654 综4：KMP 模式串 `'abaabcabc'` 逐位 `next` 解析</span>
        <span className="tag tag--accent">点击任一列查看最长相等真前后缀</span>
      </div>
      <div className="diagram-meta-strip">
        <span>
          当前位置 <strong>j = {focusJ}</strong>（字符 <code>'{KMP_STR[focusJ - 1]}'</code>）
        </span>
        <span>
          前序子串 <code>t[1..{focusJ - 1}]</code> = <code>{sub || '∅'}</code>
        </span>
        <span>
          最长相等真前后缀：<strong>{k > 0 ? `'${sub.slice(0, k)}' (长 ${k})` : '无 (长 0)'}</strong>
        </span>
        <span>
          1-based <code>next[{focusJ}]</code> = <strong>{KMP_NEXT1[focusJ - 1]}</strong>（0-based ={' '}
          {KMP_NEXT1[focusJ - 1] - 1}）
        </span>
      </div>
      <div className="kmp-grid" role="group" aria-label="选择 KMP 位置 j">
        {KMP_STR.split('').map((ch, idx) => {
          const j = idx + 1;
          const isFocus = j === focusJ;
          const inPrefix = k > 0 && idx < k && idx < focusJ - 1;
          const inSuffix = k > 0 && idx >= focusJ - 1 - k && idx < focusJ - 1;
          return (
            <button
              key={j}
              type="button"
              className={`kmp-cell ${isFocus ? 'kmp-cell--focus' : ''} ${inPrefix ? 'kmp-cell--pre' : ''} ${inSuffix ? 'kmp-cell--suf' : ''}`}
              onClick={() => setFocusJ(j)}
            >
              <span className="kmp-cell__idx">j={j}</span>
              <span className="kmp-cell__ch">{ch}</span>
              <span className="kmp-cell__nxt">next={KMP_NEXT1[idx]}</span>
            </button>
          );
        })}
      </div>
    </figure>
  );
}

export function BTree654Diagram() {
  const [order, setOrder] = useState<'post' | 'pre' | 'in'>('post');
  const seqs: Record<'pre' | 'in' | 'post', string[]> = {
    pre: ['A', 'B', 'D', 'F', 'H', 'C', 'E', 'G'],
    in: ['H', 'F', 'D', 'B', 'A', 'C', 'E', 'G'],
    post: ['H', 'F', 'D', 'B', 'G', 'E', 'C', 'A'],
  };
  const nodes: Array<{ id: string; x: number; y: number }> = [
    { id: 'A', x: 310, y: 34 },
    { id: 'B', x: 242, y: 80 },
    { id: 'D', x: 184, y: 126 },
    { id: 'F', x: 126, y: 172 },
    { id: 'H', x: 68, y: 218 },
    { id: 'C', x: 382, y: 80 },
    { id: 'E', x: 452, y: 126 },
    { id: 'G', x: 522, y: 172 },
  ];
  const edges: Array<[string, string]> = [
    ['A', 'B'],
    ['B', 'D'],
    ['D', 'F'],
    ['F', 'H'],
    ['A', 'C'],
    ['C', 'E'],
    ['E', 'G'],
  ];
  const nMap = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const activeSeq = seqs[order];

  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>交互树图 · A卷654 综5：先序 ABDFHCEG + 中序 HFDBACEG 还原二叉树</span>
        <div className="mock-pager">
          {([
            ['pre', '先序 DLR'],
            ['in', '中序 LDR'],
            ['post', '后序 LRD（答案）'],
          ] as const).map(([k, lb]) => (
            <button
              key={k}
              type="button"
              className={order === k ? 'btn btn--accent-outline btn--sm' : 'btn btn--quiet btn--sm'}
              onClick={() => setOrder(k)}
            >
              {lb}
            </button>
          ))}
        </div>
      </div>
      <div className="diagram-meta-strip">
        <span>
          当前遍历序列：<strong>{activeSeq.join(' → ')}</strong>
        </span>
        <span>左子树纯左斜（前序=中序逆序），右子树纯右斜（前序=中序）</span>
      </div>
      <svg viewBox="0 0 600 250" className="diagram-svg" role="img" aria-label="还原的二叉树图示">
        <rect x="0" y="0" width="600" height="250" fill="#F8F6F1" />
        {edges.map(([u, v]) => (
          <line
            key={`${u}-${v}`}
            x1={nMap[u].x}
            y1={nMap[u].y}
            x2={nMap[v].x}
            y2={nMap[v].y}
            stroke="#4A4944"
            strokeWidth="1.8"
          />
        ))}
        {nodes.map((n) => {
          const rank = activeSeq.indexOf(n.id) + 1;
          return (
            <g key={n.id}>
              <circle cx={n.x} cy={n.y} r="17" fill="#E7E1D3" stroke="#1C1B18" strokeWidth="1.8" />
              <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#161614">
                {n.id}
              </text>
              <circle cx={n.x + 18} cy={n.y - 14} r="9" fill="#A83324" />
              <text x={n.x + 18} y={n.y - 10} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#F8F6F1">
                {rank}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function Huffman654Diagram() {
  const nodes: Record<string, { x: number; y: number; label: string; leaf?: boolean; code?: string }> = {
    R: { x: 340, y: 26, label: '100' },
    N5: { x: 165, y: 74, label: '40' },
    N6: { x: 485, y: 74, label: '60' },
    B: { x: 100, y: 126, label: 'B:19', leaf: true, code: '00' },
    G: { x: 230, y: 126, label: 'G:21', leaf: true, code: '01' },
    N4: { x: 390, y: 126, label: '28' },
    E: { x: 580, y: 126, label: 'E:32', leaf: true, code: '11' },
    N2: { x: 300, y: 178, label: '11' },
    N3: { x: 480, y: 178, label: '17' },
    N1: { x: 230, y: 230, label: '5' },
    D: { x: 350, y: 230, label: 'D:6', leaf: true, code: '1001' },
    A: { x: 435, y: 230, label: 'A:7', leaf: true, code: '1010' },
    H: { x: 530, y: 230, label: 'H:10', leaf: true, code: '1011' },
    C: { x: 180, y: 282, label: 'C:2', leaf: true, code: '10000' },
    F: { x: 280, y: 282, label: 'F:3', leaf: true, code: '10001' },
  };
  const edges: Array<[string, string, '0' | '1']> = [
    ['R', 'N5', '0'],
    ['R', 'N6', '1'],
    ['N5', 'B', '0'],
    ['N5', 'G', '1'],
    ['N6', 'N4', '0'],
    ['N6', 'E', '1'],
    ['N4', 'N2', '0'],
    ['N4', 'N3', '1'],
    ['N2', 'N1', '0'],
    ['N2', 'D', '1'],
    ['N3', 'A', '0'],
    ['N3', 'H', '1'],
    ['N1', 'C', '0'],
    ['N1', 'F', '1'],
  ];

  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>规范哈夫曼树 · A卷654 综6（左小右大、左 0 右 1，WPL = 2.61）</span>
        <span className="tag tag--accent">15 结点 · 树高 6</span>
      </div>
      <svg viewBox="0 0 660 318" className="diagram-svg" role="img" aria-label="8字母哈夫曼树图示">
        <rect x="0" y="0" width="660" height="318" fill="#F8F6F1" />
        {edges.map(([u, v, bit]) => {
          const nu = nodes[u];
          const nv = nodes[v];
          const mx = (nu.x + nv.x) / 2 + (bit === '0' ? -9 : 9);
          const my = (nu.y + nv.y) / 2;
          return (
            <g key={`${u}-${v}`}>
              <line x1={nu.x} y1={nu.y} x2={nv.x} y2={nv.y} stroke="#4A4944" strokeWidth="1.5" />
              <text x={mx} y={my} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={bit === '0' ? '#1C1B18' : '#A83324'}>
                {bit}
              </text>
            </g>
          );
        })}
        {Object.entries(nodes).map(([id, n]) => (
          <g key={id}>
            {n.leaf ? (
              <>
                <rect x={n.x - 28} y={n.y - 13} width="56" height="26" fill="#E8F3EC" stroke="#2B6B46" strokeWidth="1.5" />
                <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#161614">
                  {n.label}
                </text>
                <text x={n.x} y={n.y + 24} textAnchor="middle" fontSize="10" fontFamily="monospace" fontWeight="700" fill="#1C1B18">
                  {n.code}
                </text>
              </>
            ) : (
              <>
                <circle cx={n.x} cy={n.y} r="15" fill="#EFECE4" stroke="#161614" strokeWidth="1.4" />
                <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#161614">
                  {n.label}
                </text>
              </>
            )}
          </g>
        ))}
      </svg>
    </figure>
  );
}

export function Mst592Diagram() {
  const [algo, setAlgo] = useState<'kruskal' | 'prim'>('kruskal');
  const verts = {
    V1: { x: 140, y: 45 },
    V2: { x: 340, y: 45 },
    V3: { x: 140, y: 165 },
    V4: { x: 340, y: 165 },
  };
  const edges: Array<{ u: keyof typeof verts; v: keyof typeof verts; w: number; lx: number; ly: number }> = [
    { u: 'V1', v: 'V2', w: 10, lx: 240, ly: 35 },
    { u: 'V1', v: 'V3', w: 8, lx: 122, ly: 108 },
    { u: 'V1', v: 'V4', w: 5, lx: 205, ly: 82 },
    { u: 'V2', v: 'V3', w: 8, lx: 274, ly: 82 },
    { u: 'V2', v: 'V4', w: 11, lx: 358, ly: 108 },
    { u: 'V3', v: 'V4', w: 8, lx: 240, ly: 184 },
  ];

  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>算法对照 · A卷592 填17：Kruskal vs Prim（从 V4 开始）第二步差异边</span>
        <div className="mock-pager">
          <button
            type="button"
            className={algo === 'kruskal' ? 'btn btn--accent-outline btn--sm' : 'btn btn--quiet btn--sm'}
            onClick={() => setAlgo('kruskal')}
          >
            Kruskal 第 2 步
          </button>
          <button
            type="button"
            className={algo === 'prim' ? 'btn btn--accent-outline btn--sm' : 'btn btn--quiet btn--sm'}
            onClick={() => setAlgo('prim')}
          >
            Prim(起点 V4) 第 2 步
          </button>
        </div>
      </div>
      <div className="diagram-meta-strip">
        {algo === 'kruskal' ? (
          <span>
            第 1 步选 <code>(V1,V4)=5</code>；第 2 步全局剩余最小权为 8，故 <code>(V1,V3)=8</code>、<code>(V3,V4)=8</code> 与{' '}
            <strong>
              <code>(V2,V3)=8</code>（不连通也可直接选！）
            </strong>{' '}
            均可入选。
          </span>
        ) : (
          <span>
            第 1 步后已选点集 <code>U = {'{V4, V1}'}</code>；第 2 步只能从跨割边中选最小，可选 <code>(V3,V4)=8</code> 或 <code>(V1,V3)=8</code>，
            <strong>
              <code>(V2,V3)=8</code> 两端均在 V-U 内，绝不可选！
            </strong>
          </span>
        )}
      </div>
      <svg viewBox="0 0 600 206" className="diagram-svg" role="img" aria-label="Kruskal与Prim对比图">
        <rect x="0" y="0" width="600" height="206" fill="#F8F6F1" />
        {edges.map((e) => {
          const p1 = verts[e.u];
          const p2 = verts[e.v];
          const isStep1 = e.u === 'V1' && e.v === 'V4';
          const isV2V3 = e.u === 'V2' && e.v === 'V3';
          const isV1V3 = e.u === 'V1' && e.v === 'V3';
          const isV3V4 = e.u === 'V3' && e.v === 'V4';
          let stroke = '#A79F8F';
          let width = 1.4;
          let dash: string | undefined;
          if (isStep1) {
            stroke = '#2B6B46';
            width = 3;
          } else if (algo === 'kruskal' && (isV2V3 || isV3V4 || isV1V3)) {
            stroke = '#A83324';
            width = 2.8;
            dash = isV2V3 ? '6 3' : undefined;
          } else if (algo === 'prim' && (isV3V4 || isV1V3)) {
            stroke = '#1C1B18';
            width = 2.8;
          } else if (algo === 'prim' && isV2V3) {
            stroke = '#A83324';
            width = 1.8;
            dash = '3 4';
          }
          return (
            <g key={`${e.u}-${e.v}`}>
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={stroke} strokeWidth={width} strokeDasharray={dash} />
              <text x={e.lx} y={e.ly} textAnchor="middle" fontSize="12" fontWeight="700" fill={stroke === '#A79F8F' ? '#373632' : stroke}>
                {e.w}
              </text>
            </g>
          );
        })}
        {(Object.entries(verts) as Array<[string, { x: number; y: number }]>).map(([k, p]) => {
          const inU = algo === 'prim' && (k === 'V1' || k === 'V4');
          return (
            <g key={k}>
              <circle cx={p.x} cy={p.y} r="18" fill={inU ? '#E8F3EC' : '#EFECE4'} stroke={inU ? '#2B6B46' : '#161614'} strokeWidth="1.8" />
              <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#161614">
                {k}
              </text>
            </g>
          );
        })}
        <rect x="408" y="34" width="176" height="134" fill="#EFECE4" stroke="#CFC8BA" />
        <text x="420" y="58" fontSize="11.5" fontWeight="700" fill="#161614">图例说明</text>
        <text x="420" y="82" fontSize="11" fill="#2B6B46" fontWeight="600">━━ 第1步必选 (V1,V4)=5</text>
        <text x="420" y="106" fontSize="11" fill="#A83324" fontWeight="600">
          {algo === 'kruskal' ? '┅┅ Kruskal 可选 (V2,V3)=8' : '┅┅ Prim 不可选 (V2,V3)'}
        </text>
        <text x="420" y="130" fontSize="11" fill="#1C1B18" fontWeight="600">
          {algo === 'kruskal' ? '━━ Kruskal 也可选 (V1,V3)/(V3,V4)' : '━━ Prim 可选 (V1,V3)/(V3,V4)=8'}
        </text>
        <text x="420" y="156" fontSize="11.5" fontWeight="700" fill="#161614">答案：V2 和 V3</text>
      </svg>
    </figure>
  );
}

export function Aoe592Diagram() {
  const [delayed, setDelayed] = useState<boolean>(true);
  const pos: Record<string, { x: number; y: number; dur0: number; dur1: number }> = {
    A: { x: 70, y: 42, dur0: 3, dur1: 3 },
    B: { x: 70, y: 122, dur0: 4, dur1: 4 },
    C: { x: 70, y: 198, dur0: 2, dur1: 2 },
    D: { x: 185, y: 42, dur0: 5, dur1: 5 },
    E: { x: 185, y: 122, dur0: 4, dur1: 8 },
    F: { x: 185, y: 198, dur0: 6, dur1: 6 },
    G: { x: 315, y: 80, dur0: 2, dur1: 2 },
    H: { x: 315, y: 162, dur0: 4, dur1: 4 },
    I: { x: 445, y: 62, dur0: 3, dur1: 3 },
    J: { x: 445, y: 178, dur0: 3, dur1: 3 },
    K: { x: 575, y: 78, dur0: 3, dur1: 3 },
    L: { x: 575, y: 168, dur0: 4, dur1: 4 },
  };
  const edges: Array<[string, string]> = [
    ['A', 'D'], ['B', 'E'], ['C', 'E'], ['B', 'F'], ['C', 'F'],
    ['D', 'G'], ['E', 'G'], ['D', 'H'], ['E', 'H'],
    ['G', 'I'], ['F', 'I'], ['G', 'J'], ['F', 'J'],
    ['H', 'K'], ['I', 'K'], ['H', 'L'], ['J', 'L'],
  ];
  const critNodes = delayed ? new Set(['B', 'E', 'G', 'J', 'L']) : new Set(['A', 'B', 'D', 'E', 'F', 'G', 'J', 'L']);
  const critEdges = delayed
    ? new Set(['B-E', 'E-G', 'G-J', 'J-L'])
    : new Set(['A-D', 'D-G', 'G-J', 'J-L', 'B-E', 'E-G', 'B-F', 'F-J']);

  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>关键路径交互图 · A卷592 计算1（12 工序 AOE 依赖网）</span>
        <div className="mock-pager">
          <button
            type="button"
            className={!delayed ? 'btn btn--accent-outline btn--sm' : 'btn btn--quiet btn--sm'}
            onClick={() => setDelayed(false)}
          >
            原计划（E=4天 → 17天）
          </button>
          <button
            type="button"
            className={delayed ? 'btn btn--accent-outline btn--sm' : 'btn btn--quiet btn--sm'}
            onClick={() => setDelayed(true)}
          >
            E 迟滞+4（E=8天 → 21天）
          </button>
        </div>
      </div>
      <div className="diagram-meta-strip">
        {delayed ? (
          <span>
            E 实际耗费 8 天 ⇒ 唯一关键路径 <strong>B(4) → E(8) → G(2) → J(3) → L(4) = 21 天</strong>
          </span>
        ) : (
          <span>
            原计划最短工期 <strong>17 天</strong>（3 条并行关键路径：A-D-G-J-L、B-E-G-J-L、B-F-J-L，E 的总时差 TF=0）
          </span>
        )}
      </div>
      <svg viewBox="0 0 650 236" className="diagram-svg" role="img" aria-label="12工序AOE关键路径图">
        <rect x="0" y="0" width="650" height="236" fill="#F8F6F1" />
        {edges.map(([u, v]) => {
          const isC = critEdges.has(`${u}-${v}`);
          return (
            <line
              key={`${u}-${v}`}
              x1={pos[u].x + 24}
              y1={pos[u].y}
              x2={pos[v].x - 24}
              y2={pos[v].y}
              stroke={isC ? '#A83324' : '#B7B0A2'}
              strokeWidth={isC ? 2.6 : 1.2}
            />
          );
        })}
        {Object.entries(pos).map(([id, p]) => {
          const isC = critNodes.has(id);
          const dur = delayed ? p.dur1 : p.dur0;
          return (
            <g key={id}>
              <rect
                x={p.x - 24}
                y={p.y - 16}
                width="48"
                height="32"
                fill={isC ? '#F9EAE7' : '#EFECE4'}
                stroke={isC ? '#A83324' : '#66635B'}
                strokeWidth={isC ? 2 : 1.2}
              />
              <text x={p.x} y={p.y - 1} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={isC ? '#A83324' : '#161614'}>
                {id}
              </text>
              <text x={p.x} y={p.y + 12} textAnchor="middle" fontSize="10" fill="#373632">
                {dur}天
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

const MAZE_GRID = [
  ['A', 'B', 'C', 'D'],
  ['E', 'F', 'G', 'H'],
  ['I', 'J', 'K', 'L'],
  ['M', 'N', 'O', 'P'],
];
const MAZE_WALLS = new Set(['D', 'I', 'K', 'L', 'M']);
const MAZE_STEPS: Array<{ popped: string | null; stack: string[]; visited: string[]; note: string }> = [
  { popped: null, stack: ['A'], visited: ['A'], note: '初始入口 A 入栈' },
  { popped: 'A', stack: ['E', 'B'], visited: ['A', 'E', 'B'], note: '弹出 A，逆序压入南 E、东 B（确保先走东 B）' },
  { popped: 'B', stack: ['E', 'F', 'C'], visited: ['A', 'E', 'B', 'F', 'C'], note: '弹出 B，压入南 F、东 C' },
  { popped: 'C', stack: ['E', 'F', 'G'], visited: ['A', 'E', 'B', 'F', 'C', 'G'], note: '弹出 C（东 D 为墙），压入南 G' },
  { popped: 'G', stack: ['E', 'F', 'H'], visited: ['A', 'E', 'B', 'F', 'C', 'G', 'H'], note: '弹出 G（西 F 已入栈），压入东 H' },
  { popped: 'H', stack: ['E', 'F'], visited: ['A', 'E', 'B', 'F', 'C', 'G', 'H'], note: '弹出 H（死胡同），无新格入栈，回溯！' },
  { popped: 'F', stack: ['E', 'J'], visited: ['A', 'E', 'B', 'F', 'C', 'G', 'H', 'J'], note: '弹出 F（西 E 已入栈），压入南 J' },
  { popped: 'J', stack: ['E', 'N'], visited: ['A', 'E', 'B', 'F', 'C', 'G', 'H', 'J', 'N'], note: '弹出 J，压入南 N' },
  { popped: 'N', stack: ['E', 'O'], visited: ['A', 'E', 'B', 'F', 'C', 'G', 'H', 'J', 'N', 'O'], note: '弹出 N，压入东 O' },
  { popped: 'O', stack: ['E', 'P'], visited: ['A', 'E', 'B', 'F', 'C', 'G', 'H', 'J', 'N', 'O', 'P'], note: '弹出 O，压入东 P' },
  { popped: 'P', stack: ['E'], visited: ['A', 'E', 'B', 'F', 'C', 'G', 'H', 'J', 'N', 'O', 'P'], note: '弹出出口 P，迷宫求解完成！' },
];

export function Maze592Diagram() {
  const [stepIdx, setStepIdx] = useState<number>(0);
  const cur = MAZE_STEPS[stepIdx];
  const visSet = new Set(cur.visited);
  const stSet = new Set(cur.stack);

  return (
    <figure className="diagram-card">
      <div className="diagram-card__head">
        <span>交互栈追踪 · A卷592 计算2：迷宫机器人（步骤 {stepIdx + 1} / 11）</span>
        <div className="mock-pager">
          <button type="button" className="btn btn--quiet btn--sm" disabled={stepIdx <= 0} onClick={() => setStepIdx((i) => i - 1)}>
            上一步
          </button>
          <button type="button" className="btn btn--accent-outline btn--sm" disabled={stepIdx >= 10} onClick={() => setStepIdx((i) => i + 1)}>
            下一步
          </button>
          <button type="button" className="btn btn--quiet btn--sm" onClick={() => setStepIdx(stepIdx === 10 ? 0 : 10)}>
            {stepIdx === 10 ? '重置第 1 步' : '直达终点 P'}
          </button>
        </div>
      </div>
      <div className="diagram-meta-strip">
        <span>{cur.note}</span>
        <span>
          当前栈（底→顶）：<strong>[{cur.stack.join(', ')}]</strong>
        </span>
      </div>
      <svg viewBox="0 0 620 198" className="diagram-svg" role="img" aria-label="4x4迷宫与栈状态图示">
        <rect x="0" y="0" width="620" height="198" fill="#F8F6F1" />
        {/* 4x4 Grid */}
        {MAZE_GRID.map((row, r) =>
          row.map((cell, c) => {
            const x = 32 + c * 42;
            const y = 16 + r * 42;
            const isWall = MAZE_WALLS.has(cell);
            const isPopped = cur.popped === cell;
            const inStack = stSet.has(cell);
            const isVis = visSet.has(cell);
            let fill = '#F8F6F1';
            let txt = '#161614';
            if (isWall) {
              fill = '#8A8376';
              txt = '#F8F6F1';
            } else if (isPopped) {
              fill = '#9B3628';
              txt = '#F8F6F1';
            } else if (inStack) {
              fill = '#E6E0D2';
              txt = '#1C1B18';
            } else if (isVis) {
              fill = '#E8EFE8';
              txt = '#2C5C40';
            }
            return (
              <g key={cell}>
                <rect x={x} y={y} width="40" height="40" fill={fill} stroke="#161614" strokeWidth="1.2" />
                <text x={x + 20} y={y + 25} textAnchor="middle" fontSize="13.5" fontWeight="700" fill={txt}>
                  {cell}
                </text>
              </g>
            );
          }),
        )}
        {/* Live horizontal stack */}
        <text x="236" y="42" fontSize="12" fontWeight="700" fill="#161614">
          栈内元素（左=栈底 → 右=栈顶）：
        </text>
        <rect x="236" y="56" width="356" height="52" fill="#EFECE4" stroke="#161614" strokeWidth="1.4" />
        {cur.stack.map((item, idx) => (
          <g key={`${item}-${idx}`}>
            <rect
              x={248 + idx * 54}
              y="66"
              width="44"
              height="32"
              fill={idx === cur.stack.length - 1 ? '#1C1B18' : '#F8F6F1'}
              stroke="#1C1B18"
              strokeWidth="1.4"
            />
            <text
              x={270 + idx * 54}
              y="87"
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill={idx === cur.stack.length - 1 ? '#F8F6F1' : '#161614'}
            >
              {item}
            </text>
          </g>
        ))}
        <text x="236" y="138" fontSize="11" fontWeight="600">
          <tspan fill="#9B3628">■ 红色=本步弹出</tspan>
          <tspan fill="#1C1B18">　■ 墨色=待探栈内</tspan>
          <tspan fill="#2C5C40">　■ 松绿=已探通道</tspan>
          <tspan fill="#8A8376">　■ 暖灰=墙</tspan>
        </text>
        <text x="236" y="162" fontSize="11" fill="#373632">
          压栈逆序口诀：要求「东→南→西→北」先走 ⇒ 必须「北→西→南→东」入栈
        </text>
      </svg>
    </figure>
  );
}

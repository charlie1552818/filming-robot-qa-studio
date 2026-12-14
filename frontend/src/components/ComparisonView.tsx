import { AlertCircle, BarChart3 } from 'lucide-react';
import type { StudioDataset } from '../types';

interface Props {
  dataset: StudioDataset | null;
}

export function ComparisonView({ dataset }: Props) {
  const comp = dataset?.comparison;
  if (!comp) {
    return <div className="card">正在加载三方案对照实验数据…</div>;
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header__main">
          <span className="page-header__eyebrow">W3 CONTROLLED BENCHMARK · SAME-SAMPLE THREE-STRATEGY COMPARISON</span>
          <h1>W3 同样本三方案对照实验与失败台账</h1>
          <p className="page-header__sub">
            使用同一批公开商品盒与相同光照/位移条件，公平比对「固定脚本」「视觉跟拍」「候选规划」三条控制策略，并完整保留每一次失败原因（严禁剔除失败轮次）。
          </p>
        </div>
        <div className="page-header__meta">
          <span className="badge mono">总计审计：{comp.total_runs_audited} 轮</span>
          <span className="badge badge--gold">模拟与实机分列 · 端侧与电脑分列</span>
        </div>
      </div>

      {/* Quantitative Comparison Table */}
      <div className="card">
        <div className="card__header">
          <span className="card__title">
            <BarChart3 size={18} />
            核心量化指标同口径对比表
          </span>
        </div>
        <div className="table-wrap">
          <table className="studio-table">
            <thead>
              <tr>
                <th>策略方案</th>
                <th>原始分母</th>
                <th>通过 / 失败</th>
                <th>通过率</th>
                <th>中心区命中均值</th>
                <th>正面清晰均值</th>
                <th>右侧清晰均值</th>
                <th>RMS 抖动均值</th>
                <th>ID 跳变总数</th>
              </tr>
            </thead>
            <tbody>
              {comp.strategies.map((s) => (
                <tr key={s.strategy}>
                  <td><strong>{s.label}</strong></td>
                  <td className="mono num">{s.raw_denominator}</td>
                  <td className="mono num">
                    <span style={{ color: 'var(--color-success)', fontWeight: 700 }}>{s.pass_count}</span>
                    {' / '}
                    <span style={{ color: s.fail_count > 0 ? 'var(--color-error)' : 'var(--color-text-3)', fontWeight: 700 }}>{s.fail_count}</span>
                  </td>
                  <td>
                    <span className={`badge num ${s.pass_rate >= 0.8 ? 'badge--ok' : s.pass_rate >= 0.5 ? 'badge--warn' : 'badge--err'}`}>
                      {(s.pass_rate * 100).toFixed(0)}%
                    </span>
                  </td>
                  <td className="mono num">{(s.mean_center_hit_rate * 100).toFixed(1)}%</td>
                  <td className="mono num">{s.mean_front_readable_sec.toFixed(2)} s</td>
                  <td className="mono num">{s.mean_side_readable_sec.toFixed(2)} s</td>
                  <td className="mono num">{s.mean_rms_jitter_norm.toFixed(4)}</td>
                  <td className="mono num" style={{ color: s.total_id_switches > 0 ? 'var(--color-error)' : 'var(--color-success)', fontWeight: 700 }}>
                    {s.total_id_switches}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Visual Bar Comparison SVG */}
      <div className="grid grid--2">
        <div className="card">
          <div className="card__header">
            <span className="card__title">60%×60% 中心区命中率对比（虚线 = 80% 合格线）</span>
          </div>
          <div className="svg-stage">
            <svg viewBox="0 0 460 210" width="100%" role="img" aria-label="三方案中心区命中率对比图">
              <rect x="0" y="0" width="460" height="210" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
              {/* 80% threshold line */}
              <line x1={150 + 270 * 0.8} y1="18" x2={150 + 270 * 0.8} y2="188" stroke="var(--color-error)" strokeWidth="1.5" strokeDasharray="5 4" />
              <text x={150 + 270 * 0.8 - 22} y="14" fontSize="10.5" fill="var(--color-error)" fontFamily="var(--font-mono)">80% 线</text>

              {comp.strategies.map((s, idx) => {
                const y = 38 + idx * 52;
                const w = Math.max(4, s.mean_center_hit_rate * 270);
                const pass = s.mean_center_hit_rate >= 0.8;
                return (
                  <g key={s.strategy}>
                    <text x="12" y={y + 18} fontSize="12" fontWeight="600" fill="var(--color-text)">
                      {s.label.split(' ')[0]}
                    </text>
                    <rect x="150" y={y} width="270" height="28" fill="var(--color-surface-2)" stroke="var(--color-border)" />
                    <rect x="150" y={y} width={w} height="28" fill={pass ? 'var(--color-success)' : 'var(--color-error)'} opacity={0.85} />
                    <text x={156 + Math.min(w, 215)} y={y + 18} fontSize="12" fontWeight="700" fill="var(--color-text)" fontFamily="var(--font-mono)">
                      {(s.mean_center_hit_rate * 100).toFixed(1)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="card">
          <div className="card__header">
            <span className="card__title">运镜抖动对比（RMS 归一化位移，越低越稳）</span>
          </div>
          <div className="svg-stage">
            <svg viewBox="0 0 460 210" width="100%" role="img" aria-label="三方案运镜抖动对比图">
              <rect x="0" y="0" width="460" height="210" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
              {comp.strategies.map((s, idx) => {
                const y = 38 + idx * 52;
                const maxJ = Math.max(...comp.strategies.map((x) => x.mean_rms_jitter_norm), 0.03);
                const w = Math.max(6, (s.mean_rms_jitter_norm / maxJ) * 240);
                return (
                  <g key={s.strategy}>
                    <text x="12" y={y + 18} fontSize="12" fontWeight="600" fill="var(--color-text)">
                      {s.label.split(' ')[0]}
                    </text>
                    <rect x="150" y={y} width="250" height="28" fill="var(--color-surface-2)" stroke="var(--color-border)" />
                    <rect x="150" y={y} width={w} height="28" fill="var(--color-gold-accent)" opacity={0.85} />
                    <text x={158 + Math.min(w, 185)} y={y + 18} fontSize="12" fontWeight="700" fill="var(--color-text)" fontFamily="var(--font-mono)">
                      {s.mean_rms_jitter_norm.toFixed(4)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Honest Retained Failure Ledger */}
      <div className="card">
        <div className="card__header">
          <span className="card__title">
            <AlertCircle size={17} color="var(--color-error)" />
            全量失败案例留档（绝不隐去失败轮次）
          </span>
        </div>
        <div className="grid grid--3">
          {comp.strategies.map((s) => (
            <div key={s.strategy} className="card--subtle">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <strong>{s.label}</strong>
                <span className={`badge ${s.failed_runs.length ? 'badge--err' : 'badge--ok'}`}>
                  失败 {s.failed_runs.length} 次
                </span>
              </div>
              {s.failed_runs.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--color-success)' }}>当前测试样本集零失败。</p>
              ) : (
                <div className="stack" style={{ gap: 8 }}>
                  {s.failed_runs.map((fr) => (
                    <div key={fr.task_id} style={{ padding: 8, background: 'var(--color-surface)', border: '1px solid var(--color-error-border)' }}>
                      <div className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{fr.task_id}</div>
                      <ul style={{ margin: '4px 0 0', paddingLeft: 16, fontSize: 12.5, color: 'var(--color-error)' }}>
                        {fr.issues.map((m, idx) => (
                          <li key={idx}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

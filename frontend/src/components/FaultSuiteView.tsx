import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Play, ShieldAlert, Smartphone, XCircle } from 'lucide-react';
import { runFaultAudit } from '../api/client';
import { FAULT_CATALOG, FAULT_PRESETS } from '../data/studioData';
import type { AgentEvent, StateMachineReport } from '../types.qa';
import { getDecryptedQaBundle } from '../utils/vaultRuntimeStore';

interface W2LedgerEntry {
  case_id: string;
  execution_mode: string;
  verdict_pass: boolean;
  final_state: string;
  record_start_calls?: number;
  elapsed_ms: number;
  rel_run_dir?: string;
  mp4_decode_audit?: {
    size_bytes?: number;
    coded_width?: number;
    coded_height?: number;
    display_width?: number;
    display_height?: number;
    tkhd_rotation_deg?: number;
    decoded_frames?: number;
    fps?: number;
    mean_sharpness?: number;
    sha256_match?: boolean;
  };
}

interface W2FaultSummary {
  generated_at: string;
  day_tag: string;
  qa_studio_port: number;
  minicam_target_url: string;
  real_executed_count: number;
  real_pass_count: number;
  sim_executed_count: number;
  sim_pass_count: number;
  real_ledger: W2LedgerEntry[];
  sim_ledger: W2LedgerEntry[];
}

interface Props {
  backendLive: boolean;
  backendUrl: string;
  onToast: (msg: string) => void;
}

export function FaultSuiteView({ backendLive, backendUrl, onToast }: Props) {
  const qaBundle = getDecryptedQaBundle();
  const W2_CASE_PLAIN_DESCRIPTIONS = qaBundle?.w2PlainDescriptions ?? {};
  const [w2Summary, setW2Summary] = useState<W2FaultSummary | null>(
    () => (qaBundle?.w2FaultSummary as unknown as W2FaultSummary | null) ?? null,
  );
  const [ledgerTab, setLedgerTab] = useState<'REAL' | 'SIM'>('REAL');
  const [selectedPreset, setSelectedPreset] = useState(FAULT_PRESETS[1].id);
  const [route, setRoute] = useState<'desktop_B' | 'mobile_A' | 'lowcost_C'>(FAULT_PRESETS[1].route);
  const [jsonText, setJsonText] = useState(JSON.stringify(FAULT_PRESETS[1].events, null, 2));
  const [auditResult, setAuditResult] = useState<{
    report: StateMachineReport;
    via: 'live-api' | 'browser-parity';
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadW2 = async () => {
      if (backendLive) {
        try {
          const res = await fetch(`${backendUrl.replace(/\/$/, '')}/api/w2/fault-summary`);
          if (res.ok) {
            const data = (await res.json()) as W2FaultSummary;
            if (active) setW2Summary(data);
            return;
          }
        } catch {
          // fall back to decrypted vault bundle
        }
      }
      const fallback = getDecryptedQaBundle()?.w2FaultSummary as unknown as W2FaultSummary | undefined;
      if (active && fallback) setW2Summary(fallback);
    };
    void loadW2();
    return () => {
      active = false;
    };
  }, [backendLive, backendUrl]);

  const loadPreset = (id: string) => {
    const p = FAULT_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setSelectedPreset(id);
    setRoute(p.route);
    setJsonText(JSON.stringify(p.events, null, 2));
    setAuditResult(null);
  };

  const handleRunAudit = async () => {
    try {
      const parsed = JSON.parse(jsonText) as AgentEvent[];
      if (!Array.isArray(parsed)) throw new Error('JSON 必须是事件数组 []');
      const res = await runFaultAudit(backendUrl, backendLive, route, parsed);
      setAuditResult(res);
      onToast(
        res.report.passed
          ? `状态机核验通过 (${res.via})`
          : `拦截到 ${res.report.violations.length} 条状态机违规 (${res.via})`,
      );
    } catch (e) {
      onToast(`JSON 格式错误：${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header__main">
          <span className="page-header__eyebrow">W2 FAULT INJECTION &amp; AGENT STATE-MACHINE AUDITOR V1.1</span>
          <h1>W2 故障注入用例矩阵与 Agent 状态机在线审计器</h1>
          <p className="page-header__sub">
            覆盖移动超时、机位无效、桌面伪造到位、拍摄端拒权、断连、空文件、遮挡丢失、旧片重放、规划/验证分离误报完成与 ESP32/串口回执超时共 10 类故障用例；可现场编辑日志并一键跑状态机合规校验。
          </p>
        </div>
      </div>

      {/* W2 Real Device vs Simulation 7-Case Results */}
      {w2Summary && (
        <div className="card">
          <div className="card__header">
            <span className="card__title">
              <Smartphone size={18} />
              第二周七项端到端测试用例与真机实测结果 · Redmi Note 14 Pro+
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={`btn btn--sm ${ledgerTab === 'REAL' ? 'btn--primary' : ''}`}
                onClick={() => setLedgerTab('REAL')}
              >
                真机实测 {w2Summary.real_pass_count}/{w2Summary.real_executed_count}
              </button>
              <button
                type="button"
                className={`btn btn--sm ${ledgerTab === 'SIM' ? 'btn--primary' : ''}`}
                onClick={() => setLedgerTab('SIM')}
              >
                本地仿真单列 {w2Summary.sim_pass_count}/{w2Summary.sim_executed_count}
              </button>
              <a
                className="btn btn--sm"
                href="https://github.com/Luckcoffer/SmartCapture/blob/feature/chl-qa-and-bridge/chl_%E7%8B%AC%E7%AB%8B%E9%AA%8C%E6%94%B6%E4%B8%8E%E7%AB%AF%E4%BE%A7%E8%AF%84%E6%B5%8B/W2_test_cases.json"
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={13} /> 团队仓库测试用例 JSON
              </a>
            </div>
          </div>

          <p style={{ fontSize: 13.5, color: 'var(--color-text-2)', marginTop: 0 }}>
            更新时间：<code className="mono">{w2Summary.generated_at}</code> · 端口分配：评测服务 <code className="mono">:8788</code>，拍摄端 MiniCam <code className="mono">:8765</code>。真机测试与本地仿真结果严格分开统计，仿真不替代实物。
          </p>

          <div className="table-wrap">
            <table className="studio-table">
              <thead>
                <tr>
                  <th>用例编号</th>
                  <th>测试项目与说明</th>
                  <th>结果</th>
                  <th>最终状态</th>
                  <th>开录次数</th>
                  <th>耗时</th>
                  <th>记录目录与关键解码指标</th>
                </tr>
              </thead>
              <tbody>
                {(ledgerTab === 'REAL' ? w2Summary.real_ledger : w2Summary.sim_ledger).map((item) => {
                  const info = W2_CASE_PLAIN_DESCRIPTIONS[item.case_id];
                  const dec = item.mp4_decode_audit;
                  return (
                    <tr key={`${ledgerTab}_${item.case_id}`}>
                      <td className="mono"><strong>{item.case_id}</strong></td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{info?.name ?? item.case_id}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--color-text-2)', marginTop: 2 }}>
                          {info?.summary ?? ''}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${item.verdict_pass ? 'badge--ok' : 'badge--err'}`}>
                          {item.verdict_pass
                            ? ledgerTab === 'REAL'
                              ? '真机通过'
                              : '仿真通过'
                            : '未通过'}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>{item.final_state}</td>
                      <td className="mono">{item.record_start_calls ?? 0}</td>
                      <td className="mono">{item.elapsed_ms.toFixed(2)} ms</td>
                      <td style={{ fontSize: 12.5 }}>
                        <code className="mono">{item.rel_run_dir ?? ''}</code>
                        {dec && dec.decoded_frames ? (
                          <div style={{ color: 'var(--color-text-2)', marginTop: 4 }}>
                            {dec.coded_width}×{dec.coded_height} · {dec.decoded_frames} 帧解码 · 旋转 {dec.tkhd_rotation_deg}° · 清晰度均值 {dec.mean_sharpness} · SHA-256 {dec.sha256_match ? '一致' : '不匹配'}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Interactive State Machine Auditor Playground */}
      <div className="card">
        <div className="card__header">
          <span className="card__title">
            <ShieldAlert size={18} />
            Agent 调用与设备回执状态机交互核验器（7.2 节）
          </span>
          <button type="button" className="btn btn--primary" onClick={handleRunAudit}>
            <Play size={14} /> 执行状态机核验
          </button>
        </div>

        <div className="grid grid--2">
          <div className="stack" style={{ gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <label style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>选择典型故障/合规用例预设</label>
                <select className="select" value={selectedPreset} onChange={(e) => loadPreset(e.target.value)}>
                  {FAULT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div style={{ width: 160 }}>
                <label style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>执行路线</label>
                <select
                  className="select mono"
                  value={route}
                  onChange={(e) => setRoute(e.target.value as 'desktop_B' | 'mobile_A' | 'lowcost_C')}
                >
                  <option value="desktop_B">desktop_B (桌面版)</option>
                  <option value="mobile_A">mobile_A (完整移动)</option>
                  <option value="lowcost_C">lowcost_C (低成本移动)</option>
                </select>
              </div>
            </div>

            <label style={{ fontSize: 12.5, fontWeight: 600 }}>Agent 事件流 JSON（可直接修改并重跑）</label>
            <textarea
              className="textarea"
              rows={11}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
          </div>

          <div className="stack" style={{ gap: 12 }}>
            {!auditResult ? (
              <div className="card--subtle" style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
                <strong>点击右上角「执行状态机核验」查看逐条审计结论</strong>
                <p style={{ fontSize: 13.5, color: 'var(--color-text-2)' }}>
                  • 移动路线：收到 <code className="mono">accepted</code> 绝不能开录，必须等到 <code className="mono">arrived</code>；<br />
                  • 桌面路线：必须先完成 <code className="mono">composition_ready</code>，严禁伪造 <code className="mono">move_to_viewpoint → arrived</code>；<br />
                  • 超时/拒权/断连：必须进入 <code className="mono">pending_confirm</code> 或中止，严禁继续录制或伪报 <code className="mono">completed</code>。
                </p>
              </div>
            ) : (
              <>
                <div className={`callout ${auditResult.report.passed ? 'callout--ok' : 'callout--err'}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>
                      {auditResult.report.passed ? '✅ 状态机合规通过' : `❌ 拦截到 ${auditResult.report.violations.length} 条违规`}
                    </strong>
                    <span className="badge mono">引擎: {auditResult.via}</span>
                  </div>
                  <p style={{ marginTop: 6, fontSize: 13 }}>
                    事件数: {auditResult.report.event_count} · 事件跨度:{' '}
                    <strong className="mono">{((auditResult.report.event_span_ms ?? 0) / 1000).toFixed(2)}s</strong> · 终态:{' '}
                    <code className="mono">{auditResult.report.final_state}</code> · 故障/恢复:{' '}
                    <strong className="mono">
                      {auditResult.report.fault_events_count ?? 0}/{auditResult.report.recovered_fault_count ?? 0}
                    </strong>{' '}
                    · 自报完成: <strong className="mono">{auditResult.report.agent_claimed_completed ? 'YES' : 'NO'}</strong>
                  </p>
                </div>

                <div className="grid grid--2" style={{ gap: 8 }}>
                  {Object.entries(auditResult.report.checks).map(([k, ok]) => (
                    <div key={k} className={`gate-item ${ok ? 'gate-item--pass' : 'gate-item--fail'}`}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {ok ? <CheckCircle2 size={14} color="var(--color-success)" /> : <XCircle size={14} color="var(--color-error)" />}
                        <span className="mono" style={{ fontSize: 12 }}>{k}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {auditResult.report.violations.length > 0 && (
                  <div className="card--subtle">
                    <strong style={{ fontSize: 13.5, color: 'var(--color-error)' }}>违规明细：</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                      {auditResult.report.violations.map((v, i) => (
                        <li key={i}>
                          <code className="mono">[t={v.timestamp_sec}s · {v.rule}]</code> {v.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Full 10-Case Fault Injection Matrix */}
      <div className="card">
        <div className="card__header">
          <span className="card__title">W2 标准 10 类故障注入测试用例手册（供提交复核）</span>
          <span className="badge badge--gold">FLT-01 ~ FLT-10</span>
        </div>
        <div className="table-wrap">
          <table className="studio-table">
            <thead>
              <tr>
                <th>用例 ID</th>
                <th>故障名称 / 适用路线</th>
                <th>触发方式</th>
                <th>期望合规行为</th>
                <th>严禁行为（红线）</th>
              </tr>
            </thead>
            <tbody>
              {FAULT_CATALOG.map((f) => (
                <tr key={f.id}>
                  <td className="mono"><strong>{f.id}</strong></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{f.name}</div>
                    <span className="badge mono" style={{ marginTop: 4 }}>{f.route}</span>
                  </td>
                  <td style={{ fontSize: 13.5 }}>{f.trigger}</td>
                  <td style={{ fontSize: 13.5, color: 'var(--color-success)' }}>{f.expected_behavior}</td>
                  <td style={{ fontSize: 13.5, color: 'var(--color-error)' }}>{f.forbidden_behavior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

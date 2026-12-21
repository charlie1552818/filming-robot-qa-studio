import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  FileCode2,
  GitCompare,
  GitFork,
  Presentation,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { checkBackendHealth, DEFAULT_BACKEND_URL, loadStudioDataset } from '../api/client';
import type { StudioDataset, WorkspaceView } from '../types.qa';
import { OverviewView } from './OverviewView';
import { ReportSlidesGuideView } from './ReportSlidesGuideView';
import { PlannerForksView } from './PlannerForksView';
import { FaultSuiteView } from './FaultSuiteView';
import { EvaluatorView } from './EvaluatorView';
import { BlindTestView } from './BlindTestView';
import { ComparisonView } from './ComparisonView';
import { SpecContractView } from './SpecContractView';

interface FeichuLabHubProps {
  initialSubView?: WorkspaceView;
  onToast: (msg: string) => void;
}

const LAB_TABS: Array<{ id: WorkspaceView; label: string; icon: typeof Presentation }> = [
  { id: 'slides', label: '第 1 周 10 页 PPT 精讲', icon: Presentation },
  { id: 'planner', label: '源码 Diff 与端侧跑分', icon: GitFork },
  { id: 'overview', label: '项目总览与打卡', icon: Activity },
  { id: 'faults', label: '10 类故障注入测试', icon: ShieldAlert },
  { id: 'evaluator', label: '单轮轨迹评测台', icon: SlidersHorizontal },
  { id: 'blindtest', label: '5 轮盲测反重放', icon: ShieldCheck },
  { id: 'compare', label: '策略与硬件对照', icon: GitCompare },
  { id: 'spec', label: '规范与接口示例', icon: FileCode2 },
];

export function FeichuLabHub({ initialSubView = 'slides', onToast }: FeichuLabHubProps) {
  const [subView, setSubView] = useState<WorkspaceView>(initialSubView);
  const [backendUrl, setBackendUrl] = useState<string>(DEFAULT_BACKEND_URL);
  const [backendLive, setBackendLive] = useState<boolean>(false);
  const [dataset, setDataset] = useState<StudioDataset | null>(null);
  const [dataSource, setDataSource] = useState<'live-api' | 'static-demo'>('static-demo');

  useEffect(() => {
    if (initialSubView) setSubView(initialSubView);
  }, [initialSubView]);

  const refreshData = useCallback(async () => {
    const live = await checkBackendHealth(backendUrl);
    setBackendLive(live);
    try {
      const { dataset: ds, source } = await loadStudioDataset(backendUrl, live);
      setDataset(ds);
      setDataSource(source);
    } catch (err) {
      onToast(`加载工程评测数据失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [backendUrl, onToast]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  return (
    <div className="qa-lab-scope">
      <div className="qa-lab-subtabs no-print" role="tablist" aria-label="工程实战台子模块">
        {LAB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subView === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={active ? 'chip chip--active' : 'chip'}
              onClick={() => setSubView(t.id)}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {subView === 'slides' && <ReportSlidesGuideView onToast={onToast} />}
      {subView === 'planner' && <PlannerForksView onToast={onToast} />}
      {subView === 'overview' && (
        <OverviewView
          dataset={dataset}
          backendLive={backendLive}
          dataSource={dataSource}
          backendUrl={backendUrl}
          onChangeBackendUrl={setBackendUrl}
          onRefresh={() => void refreshData()}
          onNavigate={setSubView}
          onToast={onToast}
        />
      )}
      {subView === 'faults' && (
        <FaultSuiteView backendUrl={backendUrl} backendLive={backendLive} onToast={onToast} />
      )}
      {subView === 'evaluator' && (
        <EvaluatorView
          dataset={dataset}
          backendUrl={backendUrl}
          backendLive={backendLive}
          onToast={onToast}
        />
      )}
      {subView === 'blindtest' && <BlindTestView dataset={dataset} onToast={onToast} />}
      {subView === 'compare' && <ComparisonView dataset={dataset} />}
      {subView === 'spec' && <SpecContractView onToast={onToast} />}
    </div>
  );
}

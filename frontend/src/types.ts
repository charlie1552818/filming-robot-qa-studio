export type WorkspaceView =
  | 'overview'
  | 'spec'
  | 'evaluator'
  | 'faults'
  | 'compare'
  | 'blindtest';

export type ThemeMode = 'light' | 'dark';

export interface TrajectoryPoint {
  t: number;
  nx: number;
  ny: number;
  visible: boolean;
  in_center: boolean;
  view_label: string;
  sharpness: number;
  confidence: number;
  track_id: string;
  readable: boolean;
}

export interface SegmentWindow {
  start_sec: number;
  end_sec: number;
  duration_sec: number;
}

export interface FramingReport {
  total_frames: number;
  visible_frames: number;
  center_hit_frames: number;
  center_hit_rate: number;
  center_hit_pass: boolean;
  front_readable_sec: number;
  front_readable_pass: boolean;
  front_best_segment: SegmentWindow;
  side_readable_sec: number;
  side_readable_pass: boolean;
  side_best_segment: SegmentWindow;
  mean_center_offset_norm: number;
  rms_jitter_norm: number;
  id_switches: number;
  occlusion_events: number;
  trajectory: TrajectoryPoint[];
  issues: string[];
}

export interface StateMachineViolation {
  index: number;
  timestamp_sec: number;
  rule: string;
  severity: string;
  message: string;
}

export interface StateMachineReport {
  route: string;
  event_count: number;
  move_requests: number;
  record_starts: number;
  target_lost_count: number;
  final_state: string;
  checks: Record<string, boolean>;
  violations: StateMachineViolation[];
  passed: boolean;
}

export interface ManifestClipReport {
  clip_id: string;
  source_task_id: string;
  source_file: string;
  view_role: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  reason: string;
  valid: boolean;
}

export interface ManifestReport {
  task_id: string;
  output_path: string;
  clip_count: number;
  total_manifest_duration_sec: number;
  order_valid: boolean;
  old_clip_reuse_detected: boolean;
  clips: ManifestClipReport[];
  issues: string[];
  passed: boolean;
}

export interface VideoProbe {
  exists?: boolean;
  decodable?: boolean;
  size_bytes?: number;
  duration_sec?: number;
  width?: number;
  height?: number;
  fps?: number;
  nb_frames?: number;
  codec?: string;
  sha256?: string;
  error?: string;
}

export interface VideoVisual {
  sampled_frames?: number;
  mean_sharpness?: number;
  min_sharpness?: number;
  max_sharpness?: number;
  visual_fingerprint?: string;
  timeline?: Array<{ timestamp_sec: number; roi_sharpness: number }>;
}

export interface RunReport {
  task_id: string;
  route: string;
  strategy: string;
  product_box_id: string;
  execution_mode: string;
  compute_device: string;
  manual_intervention: boolean;
  run_dir: string;
  overall_pass: boolean;
  checks: Record<string, boolean>;
  disqualifiers: string[];
  issues: string[];
  video_probe: VideoProbe;
  video_visual: VideoVisual;
  framing: FramingReport;
  state_machine: StateMachineReport;
  manifest: ManifestReport;
  round_index?: number;
}

export interface BlindSuiteReport {
  raw_denominator: number;
  required_rounds: number;
  required_passes: number;
  pass_count: number;
  fail_count: number;
  manual_intervention_count: number;
  pass_rate: number;
  anti_replay_clean: boolean;
  replay_violations: string[];
  suite_passed: boolean;
  rounds: RunReport[];
}

export interface StrategySummary {
  strategy: string;
  label: string;
  raw_denominator: number;
  pass_count: number;
  fail_count: number;
  pass_rate: number;
  manual_interventions: number;
  mean_center_hit_rate: number;
  mean_front_readable_sec: number;
  mean_side_readable_sec: number;
  mean_rms_jitter_norm: number;
  total_id_switches: number;
  failed_runs: Array<{
    task_id: string;
    product_box_id: string;
    issues: string[];
  }>;
}

export interface ComparisonReport {
  total_runs_audited: number;
  strategies: StrategySummary[];
}

export interface StudioDataset {
  blind_suite: BlindSuiteReport;
  comparison: ComparisonReport;
  comparison_runs: RunReport[];
}

export interface FaultCatalogItem {
  id: string;
  name: string;
  category: string;
  route: string;
  trigger: string;
  expected_behavior: string;
  forbidden_behavior: string;
  audit_rule: string;
}

export interface AgentEvent {
  timestamp_sec: number;
  action: string;
  state: string;
  meta?: Record<string, unknown>;
}

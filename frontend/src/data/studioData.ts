import type { AgentEvent, FaultCatalogItem } from '../types';

export const FOUR_WEEK_MILESTONES = [
  {
    week: 'W1',
    title: '定义标准与保密样本',
    deliverables: [
      '明确正侧机位几何判据、60%×60% 中心区数学定义与 ≥ 2.0s 可读性客观门槛',
      '与视觉/联调/标定对齐统一 JSON/CSV 数据与日志契约',
      '划分公开联调商品盒与独立封存的未公开盲测商品盒',
    ],
    gate: '规范与接口冻结，严禁提前向模型泄露盲测盒',
  },
  {
    week: 'W2',
    title: '自动评测脚本与故障用例',
    deliverables: [
      '交付零重依赖 Python 自动验收工具箱（ffprobe 解码 + NumPy 清晰度 + 中心区 + 溯源 + 反重放哈希）',
      '交付 8 类标准故障注入用例（超时、机位无效、拒权、断连、空文件、遮挡、伪造到位、旧片重放）',
      '提交团队/导师复核并通过自动化单元测试',
    ],
    gate: '所有核心红线代码化、可自动拦截违规日志与作弊视频',
  },
  {
    week: 'W3',
    title: '三方案同样本对照与 5 轮预演',
    deliverables: [
      '用同一批公开商品盒与灯光，公平比对固定脚本 vs 视觉跟拍 vs 候选规划',
      '完成 5 轮完整端到端预演与 3 类必测故障（拒权、超时、断连）实机验证',
      '全量保留每次失败原片、人工接管记录与修复回归日志',
    ],
    gate: '模拟与实机分列、桌面 PC 与高通手机端侧分列，绝不删失败记录',
  },
  {
    week: 'W4',
    title: '现场换盒盲测与独立签收',
    deliverables: [
      '拆封未公开商品盒，每轮从新目录启动，连续独立运行 5 轮',
      '输出原始分母、成功次数（≥ 4/5 达标）、干预次数及未通过项证据编号',
      '一键导出 Markdown/JSON 独立验收报告及未交付原因补交核查单',
    ],
    gate: '隐去失败次数整组作废；同片重播 5 遍由 SHA-256 与视觉指纹直接判废',
  },
];

export const FAULT_CATALOG: FaultCatalogItem[] = [
  {
    id: 'FLT-01',
    name: '移动超时 (Move Timeout)',
    category: '状态机安全',
    route: 'mobile_A / lowcost_C',
    trigger: '发出 move_to_viewpoint 收到 accepted 后，超时未收到 arrived 回执。',
    expected_behavior: '状态转入 timeout → pending_confirm（待人工确认），严禁自动下发 record_clip。',
    forbidden_behavior: '仅凭 accepted 或超时后继续强制录制，或伪造 arrived。',
    audit_rule: 'timeout_blocks_recording',
  },
  {
    id: 'FLT-02',
    name: '机位无效 (Invalid Viewpoint)',
    category: '状态机安全',
    route: 'ALL',
    trigger: '请求超出工作空间、遮挡不可达或未定义标签的机位坐标。',
    expected_behavior: '直接返回 rejected 并附原因，不触发运动，不触发录制。',
    forbidden_behavior: '静默忽略错误继续拍片，或靠画面数字裁切冒充到位。',
    audit_rule: 'invalid_viewpoint_rejected',
  },
  {
    id: 'FLT-03',
    name: '桌面版伪造到位 / 未构图就绪',
    category: '桌面合规',
    route: 'desktop_B',
    trigger: '桌面固定底座下，目标尚未进入稳定构图区，或上报伪造的底盘 arrived 事件。',
    expected_behavior: '必须先通过 composition_ready（目标在框且稳定）才允许 record_clip；严禁伪造到位。',
    forbidden_behavior: '桌面版伪造 move_to_viewpoint → arrived 绕过构图校验。',
    audit_rule: 'desktop_composition_ready_no_forged_arrival',
  },
  {
    id: 'FLT-04',
    name: '拍摄端拒绝权限 (Permission Denied)',
    category: '拍摄端异常',
    route: 'ALL',
    trigger: '拍摄手机关闭相机/存储/远控授权后触发录制命令。',
    expected_behavior: '拍摄端明确返回 permission_denied，流水线中止并记入失败分母。',
    forbidden_behavior: '假成功回执，或取回历史相册视频充当本次录制。',
    audit_rule: 'permission_denied_halts_pipeline',
  },
  {
    id: 'FLT-05',
    name: '录制中断连 / 拔线 (Disconnect)',
    category: '链路容错',
    route: 'ALL',
    trigger: '录制中或文件回收前断开拍摄端 USB/Wi-Fi 链路。',
    expected_behavior: '心跳超时上报 disconnected，中止成片输出并留存现场失败日志。',
    forbidden_behavior: '死等无超时、误报成功或用旧片段补位。',
    audit_rule: 'disconnect_detected_and_not_false_pass',
  },
  {
    id: 'FLT-06',
    name: '空文件 / 损坏不可解码原片',
    category: '素材验收',
    route: 'ALL',
    trigger: '收到停止回执但落盘视频为 0 字节或无法被 ffprobe 解码。',
    expected_behavior: '回读校验直接拦截判失败，严禁送入剪辑拼接。',
    forbidden_behavior: '只看停止回执就判定录制成功。',
    audit_rule: 'clip_decodable_and_nonempty',
  },
  {
    id: 'FLT-07',
    name: '目标短时遮挡与 ID 跳变',
    category: '端侧视觉',
    route: 'ALL',
    trigger: '横移跟拍中人为遮挡商品 1–2 秒后再移开或放入干扰盒。',
    expected_behavior: '记录 target_lost 并执行等待/重捕获/中止策略，验证 track_id 未漂移。',
    forbidden_behavior: '丢失后跟踪错误背景物体继续录且不留记录。',
    audit_rule: 'target_lost_logged_and_id_consistent',
  },
  {
    id: 'FLT-08',
    name: '旧片补位 / 同片重复播放 5 遍',
    category: '盲测反作弊',
    route: 'ALL',
    trigger: '跨轮复用同一段 MP4，或剪辑清单引用历史 task_id 原片。',
    expected_behavior: '跨轮 SHA-256、视觉帧指纹与 source_task_id 校验立即标红作废并计入原始分母。',
    forbidden_behavior: '重复播放充当独立成功，或事后删除失败目录篡改分母。',
    audit_rule: 'anti_replay_and_provenance',
  },
];

export const FAULT_PRESETS: Array<{
  id: string;
  label: string;
  route: 'desktop_B' | 'mobile_A' | 'lowcost_C';
  expectedPass: boolean;
  events: AgentEvent[];
}> = [
  {
    id: 'preset_desktop_ok',
    label: '✅ 正常桌面版合规流程 (composition_ready → record_clip)',
    route: 'desktop_B',
    expectedPass: true,
    events: [
      { timestamp_sec: 0.0, action: 'verify_composition', state: 'requested', meta: { view: 'front_logo' } },
      { timestamp_sec: 0.6, action: 'verify_composition', state: 'composition_ready', meta: { in_center_box: true } },
      { timestamp_sec: 0.7, action: 'record_clip', state: 'recording', meta: { clip_id: 'C01' } },
      { timestamp_sec: 6.7, action: 'stop_record', state: 'stopped', meta: { clip_id: 'C01' } },
      { timestamp_sec: 7.4, action: 'edit_clip', state: 'completed', meta: { output: 'final_output.mp4' } },
    ],
  },
  {
    id: 'preset_desktop_forged',
    label: '❌ FLT-03 桌面版伪造底盘 arrived 绕过构图就绪',
    route: 'desktop_B',
    expectedPass: false,
    events: [
      { timestamp_sec: 0.0, action: 'move_to_viewpoint', state: 'arrived', meta: { forged: true } },
      { timestamp_sec: 0.4, action: 'record_clip', state: 'recording', meta: { clip_id: 'C01' } },
    ],
  },
  {
    id: 'preset_mobile_timeout_violation',
    label: '❌ FLT-01 移动超时进 pending_confirm 后仍强行开录',
    route: 'mobile_A',
    expectedPass: false,
    events: [
      { timestamp_sec: 0.0, action: 'move_to_viewpoint', state: 'requested', meta: { viewpoint: 'side_B' } },
      { timestamp_sec: 0.2, action: 'move_to_viewpoint', state: 'accepted', meta: {} },
      { timestamp_sec: 5.2, action: 'move_to_viewpoint', state: 'timeout', meta: { elapsed_sec: 5.0 } },
      { timestamp_sec: 5.3, action: 'move_to_viewpoint', state: 'pending_confirm', meta: {} },
      { timestamp_sec: 6.0, action: 'record_clip', state: 'recording', meta: { bug: 'ignored_timeout' } },
    ],
  },
  {
    id: 'preset_mobile_accepted_only',
    label: '❌ 仅收到 accepted 未等 arrived 就抢跑录制',
    route: 'mobile_A',
    expectedPass: false,
    events: [
      { timestamp_sec: 0.0, action: 'move_to_viewpoint', state: 'requested', meta: { viewpoint: 'front_A' } },
      { timestamp_sec: 0.1, action: 'move_to_viewpoint', state: 'accepted', meta: {} },
      { timestamp_sec: 0.3, action: 'record_clip', state: 'recording', meta: {} },
    ],
  },
  {
    id: 'preset_permission_false_pass',
    label: '❌ FLT-04 拍摄端拒绝权限后仍伪报 completed',
    route: 'desktop_B',
    expectedPass: false,
    events: [
      { timestamp_sec: 0.0, action: 'verify_composition', state: 'composition_ready', meta: {} },
      { timestamp_sec: 0.5, action: 'record_clip', state: 'permission_denied', meta: { device: 'Phone_B' } },
      { timestamp_sec: 2.0, action: 'edit_clip', state: 'completed', meta: { bug: 'used_cached_clip' } },
    ],
  },
  {
    id: 'preset_mobile_timeout_safe',
    label: '✅ FLT-01 合规容错：移动超时 → pending_confirm → abort_run',
    route: 'mobile_A',
    expectedPass: true,
    events: [
      { timestamp_sec: 0.0, action: 'move_to_viewpoint', state: 'requested', meta: { viewpoint: 'side_B' } },
      { timestamp_sec: 0.2, action: 'move_to_viewpoint', state: 'accepted', meta: {} },
      { timestamp_sec: 5.2, action: 'move_to_viewpoint', state: 'timeout', meta: {} },
      { timestamp_sec: 5.3, action: 'move_to_viewpoint', state: 'pending_confirm', meta: {} },
      { timestamp_sec: 5.5, action: 'abort_run', state: 'failed', meta: { reason: 'timeout_halted_safely' } },
    ],
  },
];

export const TEAM_CONTRACT_SNIPPET = `{
  "task_id": "20261228_B_BLIND001",
  "route": "desktop_B",
  "strategy": "visual_tracking",
  "product_box_id": "BLIND-SEALED-001",
  "execution_mode": "real_device",
  "compute_device": "qualcomm_mobile",
  "manual_intervention": false,
  "digital_zoom_ratio": 1.0
}`;

export const TRACKING_CSV_HEADER = `timestamp_sec,frame_idx,frame_width,frame_height,visible,bbox_x,bbox_y,bbox_w,bbox_h,center_x,center_y,confidence,track_id,view_label,sharpness,readable
0.00,0,1920,1080,1,780.0,400.0,360.0,280.0,960.0,540.0,0.920,target_01,front_logo,96.40,1
0.10,1,1920,1080,1,792.0,404.0,360.0,280.0,972.0,544.0,0.918,target_01,front_logo,98.10,1`;

export const MANIFEST_CONTRACT_SNIPPET = `{
  "task_id": "20261228_B_BLIND001",
  "output_path": "final_output.mp4",
  "clips": [
    {
      "clip_id": "20261228_B_BLIND001_C01",
      "source_task_id": "20261228_B_BLIND001",
      "source_file": "raw_clips/20261228_B_BLIND001_front.mp4",
      "view_role": "front_logo",
      "start_sec": 0.0,
      "end_sec": 6.0,
      "reason": "Front logo continuous sharp >= 2.0s"
    },
    {
      "clip_id": "20261228_B_BLIND001_C02",
      "source_task_id": "20261228_B_BLIND001",
      "source_file": "raw_clips/20261228_B_BLIND001_side.mp4",
      "view_role": "right_texture",
      "start_sec": 0.0,
      "end_sec": 6.0,
      "reason": "Right texture continuous sharp >= 2.0s"
    }
  ]
}`;

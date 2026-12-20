export interface MentorCheckinSection {
  title: string;
  points: string[];
}

export const MENTOR_CHECKIN_REPORT = {
  dateLabel: '2026 年 12 月 21 日 · 周一早间回复',
  author: '陈汉理 · 方向二拍片机器人小组',
  originalPrompt:
    '同学们晚上好啊，请问大家？经过一段时间的考核，不知道是否还适应？目前的进展怎么样了？请大家明早用一句话汇报吧，在群上发过来。谢谢大家，晚安。',
  oneSentencePersonal:
    '老师好，我已经基本适应现在的考核节奏，沟通和分工都比较顺畅；我负责的测试和接口部分目前已在红米真机上连刘智研的拍摄软件跑通 7 项正常与异常用例，并完成双手机视频解码与方向检查，接下来配合刚到货的机械臂和队友的代码一起做整机联调。',
  oneSentenceTeam:
    '老师好，我已经基本适应现在高强度推进的节奏，也习惯了边做实物边查资料的工作方式；目前团队已打通双手机无线通信和实时取景预览，完成了手机端跟踪模型测试和 7 项真机异常测试，3D 打印机械臂也已经到货，接下来集中精力完成机械臂装配和整机联动拍摄。',
  teamTestCasesUrl:
    'https://github.com/Luckcoffer/SmartCapture/blob/feature/chl-qa-and-bridge/chl_%E7%8B%AC%E7%AB%8B%E9%AA%8C%E6%94%B6%E4%B8%8E%E7%AB%AF%E4%BE%A7%E8%AF%84%E6%B5%8B/W2_%E6%B5%8B%E8%AF%95%E7%94%A8%E4%BE%8B%E6%B8%85%E5%8D%95%E4%B8%8E%E5%AE%9E%E6%B5%8B%E6%8A%A5%E5%91%8A.md',
  detailedSections: [
    {
      title: '一、考核节奏适应情况',
      points: [
        '目前已经基本适应四周高强度推进的节奏，也习惯了不依赖手把手安排、自己查资料、定接口、直接拿真机做验证的工作方式。',
        '小组成员每天都在群里同步问题，代码按每人独立分支提交到团队主仓库 Luckcoffer/SmartCapture，发现接口字段不一致或者硬件调整时可以很快改过来。',
      ],
    },
    {
      title: '二、截至 12 月 21 日的实际进展',
      points: [
        '个人负责模块进展：已在 Redmi Note 14 Pro+ 真机上安装运行刘智研编写的 MiniCam 0.2.0 拍摄软件，用自动测试脚本实跑了 7 项正常与异常用例并全部通过，包含构图稳定后开录、重复请求幂等、1080p 原片拉回与 SHA-256 核对、免 ffprobe 的 OpenCV 逐帧解码与 90 度旋转标记检查、构图超时阻止开录、越界角度拒绝、权限检查、录中断网中止、同名片段 HTTP 409 防覆盖以及遮挡防切干扰物。',
        '双机型与协议进展：汇总了小米 9 与 Redmi Note 14 Pro+ 两台真机的实测兼容记录，明确两台手机预览图均为 320×240、竖拍均带 90 度旋转标记；并定下了双手机走 HTTP 8765 端口 JSON 控制、计算手机向 ESP32 走 UDP 9876 端口每秒 30 次发送偏航与俯仰调整量的通信格式。',
        '团队整体进展：李尉民已在 Redmi K40 Pro 的 Termux 上跑通双机无线连接与网页实时预览，刘智研解决了手机旋转后画面正放问题并上传了手机端与电脑控制端源码，周明昊确认了预览图直接解码送入 VitTrack 跟踪的接口，团队砍掉云台改用 3D 打印机械臂后，机械臂快递已于 12 月 19 日到货。',
      ],
    },
    {
      title: '三、接下来几天的安排',
      points: [
        '配合队友把刚到货的 3D 打印机械臂搬入实验室完成装配与通电测试，接通 ESP32 的 UDP 控制链路。',
        '将手机端跟踪模型、双手机无线录制控制和机械臂动作串在一起联调，确保本周四展示真实机械臂跟拍动作并产出可播放的原片文件。',
      ],
    },
  ] as MentorCheckinSection[],
};

export interface W2CasePlainInfo {
  caseId: string;
  name: string;
  summary: string;
}

export const W2_CASE_PLAIN_DESCRIPTIONS: Record<string, W2CasePlainInfo> = {
  F00: {
    caseId: 'F00',
    name: '正常录拍与视频逐帧解码',
    summary: '构图稳定后开录、相同请求号幂等重发、停录拉回 1080p 原片并核对 SHA-256、清晰度与旋转标记',
  },
  F01: {
    caseId: 'F01',
    name: '构图超时阻止开录',
    summary: '目标长期停在中心区外直到超时，进入待确认状态，开录请求实发次数为 0',
  },
  F02: {
    caseId: 'F02',
    name: '越界角度与伪造到位拒绝',
    summary: '偏航角超出机械限位或桌面路线伪造移动到位标记，前置检查直接拒绝',
  },
  F03: {
    caseId: 'F03',
    name: '相机权限拒绝中止',
    summary: '读取拍摄端权限字段，权限不足时立即中止并记录日志，不启动多余录像',
  },
  F04: {
    caseId: 'F04',
    name: '录制中途断网保护',
    summary: '录制过程中网络断开，立即转入待确认状态，不假报完成',
  },
  F05: {
    caseId: 'F05',
    name: '防覆盖 409 与损坏视频拦截',
    summary: '同名片段换新请求号重录触发 HTTP 409 拒绝覆盖，0 字节与截断 MP4 被解码器拦截',
  },
  F06: {
    caseId: 'F06',
    name: '遮镜头验实时流与遮挡防换标',
    summary: '拉取实时预览流检查遮挡亮度与熵降，目标被遮挡时控制量归零并拒绝切向水杯',
  },
};

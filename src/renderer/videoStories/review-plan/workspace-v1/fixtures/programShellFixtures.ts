// E02 整程外壳 fixture：还原「整个程序全貌」所需的侧栏会话列表、导航项、
// 底部快捷控制与状态栏提示。会话主题与本轮复盘 / 复习方向一脉相承
// （后端一面 · 缓存一致性），让第一页看起来就是完整的软件而非孤立组件。
import type { InterviewSession } from 'shared/interview-replay/types';

/** 首页侧栏默认选中的会话：即刚结束、产出本轮复盘的那场面试。 */
export const reviewPlanProgramSelectedSessionId = 'session-review-plan-1';

/** 侧栏会话列表：选中项为本轮复盘来源，其余为历史会话，凸显软件全貌。 */
export const reviewPlanProgramSessions: InterviewSession[] = [
  {
    id: reviewPlanProgramSelectedSessionId,
    title: '后端一面 · 缓存一致性与幂等',
    description: '',
    interviewer: '',
    startedAt: 1735689600000,
    endedAt: 1735693200000,
    tags: [],
    metadata: {},
  },
  {
    id: 'session-review-plan-2',
    title: '系统设计 · 订单削峰与限流',
    description: '',
    interviewer: '',
    startedAt: 1735603200000,
    endedAt: 1735606800000,
    tags: [],
    metadata: {},
  },
  {
    id: 'session-review-plan-3',
    title: '行为面 · 项目贡献深挖',
    description: '',
    interviewer: '',
    startedAt: 1735516800000,
    endedAt: 1735520400000,
    tags: [],
    metadata: {},
  },
];

/** 侧栏底部导航项：与真实主屏一致，仅保留设置入口。 */
export const reviewPlanProgramNavItems = [{ id: 'settings', label: '设置' }];

/** 状态栏底部快捷键提示。 */
export const reviewPlanProgramStatusHints = ['⌘⇧H: 显示/隐藏窗口'];

/** 快捷控制里的音频设备列表。 */
export const reviewPlanProgramAudioDevices = [
  { id: 'blackhole-2ch', label: 'BlackHole 2ch', isActive: true },
];

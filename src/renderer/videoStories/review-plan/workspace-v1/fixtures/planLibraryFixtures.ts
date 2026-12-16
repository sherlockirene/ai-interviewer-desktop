// E02 复习工作区侧栏计划库展示模型：第 5/11 幕总览左侧的计划管理面板。
// 对齐成熟正常态规模（进行中 / 已暂停 / 已完成 / 已归档四组、批量操作、分页字段），
// 但计划标题贴合本片叙事主线「后端面试冲刺」，当前打开的正是这份主线计划。
import type {
  ReviewPlanLibraryDisplayModel,
  ReviewPlanLibraryItemDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';

/** 创建侧栏中的单份计划摘要，收敛重复字段。 */
const createPlan = (
  /** 计划稳定标识。 */ id: string,
  /** 计划标题。 */ title: string,
  /** 计划生命周期。 */
  status: ReviewPlanLibraryItemDisplayModel['status'],
  /** 已本地化的计划状态。 */ statusLabel: string,
  /** 最近更新时间说明。 */ updatedAtLabel: string,
  /** 当前阶段或完成状态摘要。 */ progressLabel?: string,
  /** 计划目标摘要。 */ goal?: string,
  /** 当前是否打开这份计划。 */ selected = false
): ReviewPlanLibraryItemDisplayModel => ({
  id,
  title,
  status,
  statusLabel,
  updatedAtLabel,
  ...(progressLabel ? { progressLabel } : {}),
  ...(goal ? { goal } : {}),
  selected,
});

/** 侧栏展开、非批量模式下的计划库定格，选中当前叙事主线计划。 */
export const reviewPlanWorkspaceLibraryFixture: ReviewPlanLibraryDisplayModel =
  {
    searchQuery: '',
    sidebarCollapsed: false,
    bulkMode: false,
    selectedPlanId: 'plan-backend',
    selection: {
      selectedPlanIds: [],
      matchingPlanIds: [
        'plan-backend',
        'plan-system-design',
        'plan-concurrency',
        'plan-project-story',
        'plan-network',
        'plan-algorithm',
        'plan-english',
        'plan-behavioral',
        'plan-mysql',
        'plan-resume',
      ],
      allMatchingSelected: false,
      groupOptions: [
        {
          groupId: 'active',
          label: '进行中',
          count: 5,
          planIds: [
            'plan-backend',
            'plan-system-design',
            'plan-concurrency',
            'plan-project-story',
            'plan-network',
          ],
        },
        {
          groupId: 'paused',
          label: '已暂停',
          count: 2,
          planIds: ['plan-algorithm', 'plan-english'],
        },
        {
          groupId: 'completed',
          label: '已完成',
          count: 1,
          planIds: ['plan-behavioral'],
        },
        {
          groupId: 'archived',
          label: '已归档',
          count: 2,
          planIds: ['plan-mysql', 'plan-resume'],
        },
      ],
      availableActions: [
        { id: 'pause', label: '暂停', tone: 'default', enabled: true },
        { id: 'archive', label: '归档', tone: 'default', enabled: true },
        { id: 'delete', label: '删除', tone: 'danger', enabled: true },
      ],
    },
    groups: [
      {
        id: 'active',
        label: '进行中',
        totalCount: 5,
        previewLimit: 5,
        page: 1,
        pageSize: 10,
        expanded: false,
        items: [
          createPlan(
            'plan-backend',
            '后端面试冲刺',
            'active',
            '进行中',
            '今天更新',
            '今日待复习 3 张 · 阶段 2 / 3',
            '四周内稳定讲清方案选择、异常边界与项目证据',
            true
          ),
          createPlan(
            'plan-system-design',
            '系统设计查漏',
            'active',
            '进行中',
            '2 小时前',
            '阶段 1 / 4 · 今日已完成',
            '补齐高并发架构中的容量估算与取舍表达'
          ),
          createPlan(
            'plan-concurrency',
            '并发与锁专项',
            'active',
            '进行中',
            '昨天',
            '阶段 2 / 3 · 稍后 1 张',
            '讲透锁粒度、幂等与超卖防护的权衡'
          ),
          createPlan(
            'plan-project-story',
            '项目深挖表达',
            'active',
            '进行中',
            '2 天前',
            '阶段 1 / 3 · 今日 2 张',
            '用数字与角色证明核心优化确由本人推动'
          ),
          createPlan(
            'plan-network',
            '计算机网络补强',
            'active',
            '进行中',
            '3 天前',
            '阶段 3 / 3 · 今日已完成',
            '把 TCP 与 HTTP 常考点讲成可推理的链路'
          ),
        ],
      },
      {
        id: 'paused',
        label: '已暂停',
        totalCount: 2,
        previewLimit: 5,
        page: 1,
        pageSize: 10,
        expanded: false,
        items: [
          createPlan(
            'plan-algorithm',
            '算法基础补强',
            'paused',
            '已暂停',
            '5 天前',
            '停在阶段 2 / 4'
          ),
          createPlan(
            'plan-english',
            '英文面试表达',
            'paused',
            '已暂停',
            '1 周前',
            '停在阶段 1 / 3'
          ),
        ],
      },
      {
        id: 'completed',
        label: '已完成',
        totalCount: 1,
        previewLimit: 5,
        page: 1,
        pageSize: 10,
        expanded: false,
        items: [
          createPlan(
            'plan-behavioral',
            '行为面复盘',
            'completed',
            '已完成',
            '上周完成',
            '12 / 12 张已覆盖'
          ),
        ],
      },
      {
        id: 'archived',
        label: '已归档',
        totalCount: 2,
        previewLimit: 5,
        page: 1,
        pageSize: 10,
        expanded: false,
        items: [
          createPlan(
            'plan-mysql',
            'MySQL 原理旧计划',
            'archived',
            '已归档',
            '7 月 10 日',
            '保留 18 次练习记录'
          ),
          createPlan(
            'plan-resume',
            '简历项目旧版训练',
            'archived',
            '已归档',
            '6 月 28 日',
            '保留 9 次练习记录'
          ),
        ],
      },
    ],
  };

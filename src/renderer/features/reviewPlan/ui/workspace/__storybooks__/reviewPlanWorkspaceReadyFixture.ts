// 复习工作区正常态使用的生产形状计划库数据。
import type {
  ReviewPlanLibraryDisplayModel,
  ReviewPlanLibraryItemDisplayModel,
} from '../../../model/reviewPlanDisplayModels';

/** 创建正常态侧栏中的单份计划摘要。 */
const createPlan = (
  /** 计划稳定标识。 */ id: string,
  /** 计划标题。 */ title: string,
  /** 计划生命周期。 */
  status: ReviewPlanLibraryItemDisplayModel['status'],
  /** 已本地化的计划状态。 */ statusLabel: string,
  /** 当前阶段或完成状态摘要。 */ progressLabel: string,
  /** 最近更新时间说明。 */ updatedAtLabel: string,
  /** 当前是否打开这份计划。 */ selected = false
): ReviewPlanLibraryItemDisplayModel => ({
  id,
  title,
  status,
  statusLabel,
  progressLabel,
  updatedAtLabel,
  selected,
});

/** 展开侧栏时使用的完整计划库正常态。 */
export const reviewPlanWorkspaceReadyFixture: ReviewPlanLibraryDisplayModel = {
  searchQuery: '',
  sidebarCollapsed: false,
  bulkMode: false,
  selectedPlanId: 'plan-backend',
  selection: {
    selectedPlanIds: [],
    matchingPlanIds: [
      'plan-backend',
      'plan-platform-b',
      'plan-redbook',
      'plan-product',
      'plan-general',
      'plan-algorithm',
      'plan-english',
      'plan-java',
      'plan-spring',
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
          'plan-platform-b',
          'plan-redbook',
          'plan-product',
          'plan-general',
        ],
      },
      {
        groupId: 'paused',
        label: '暂停中',
        count: 2,
        planIds: ['plan-algorithm', 'plan-english'],
      },
      {
        groupId: 'completed',
        label: '已完成',
        count: 1,
        planIds: ['plan-java'],
      },
      {
        groupId: 'archived',
        label: '已归档',
        count: 2,
        planIds: ['plan-spring', 'plan-resume'],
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
      totalCount: 7,
      previewLimit: 5,
      page: 1,
      pageSize: 10,
      expanded: false,
      items: [
        createPlan(
          'plan-backend',
          '后端工程师 · 证据化表达',
          'active',
          '进行中',
          '阶段 2 / 3 · 今日 2 张',
          '刚刚更新',
          true
        ),
        createPlan(
          'plan-platform-b',
          '某B后端 · 系统设计强化',
          'active',
          '进行中',
          '阶段 1 / 4 · 今日已完成',
          '2 小时前'
        ),
        createPlan(
          'plan-redbook',
          '某红薯 · 项目表达训练',
          'active',
          '进行中',
          '阶段 2 / 3 · 稍后 1 张',
          '昨天'
        ),
        createPlan(
          'plan-product',
          '产品经理 · 结构化沟通',
          'active',
          '进行中',
          '阶段 1 / 3 · 今日 3 张',
          '2 天前'
        ),
        createPlan(
          'plan-general',
          '通用行为面试复习',
          'active',
          '进行中',
          '阶段 3 / 3 · 今日已完成',
          '3 天前'
        ),
      ],
    },
    {
      id: 'paused',
      label: '暂停中',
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
          '停在阶段 2 / 4',
          '5 天前'
        ),
        createPlan(
          'plan-english',
          '英文面试表达',
          'paused',
          '已暂停',
          '停在阶段 1 / 3',
          '1 周前'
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
          'plan-java',
          'Java 基础第一轮',
          'completed',
          '已完成',
          '12 / 12 张已覆盖',
          '7 月 21 日'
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
          'plan-spring',
          'Spring 原理旧计划',
          'archived',
          '已归档',
          '保留 18 次练习记录',
          '7 月 10 日'
        ),
        createPlan(
          'plan-resume',
          '简历项目旧版训练',
          'archived',
          '已归档',
          '保留 9 次练习记录',
          '6 月 28 日'
        ),
      ],
    },
  ],
};

/** Story 中用于搜索和全选的完整计划索引，包含未出现在五项预览中的计划。 */
export const reviewPlanWorkspaceReadyCatalog = [
  ...reviewPlanWorkspaceReadyFixture.groups.flatMap(group =>
    group.items.map(item => ({
      id: item.id,
      title: item.title,
      groupId: group.id,
    }))
  ),
  {
    id: 'plan-architecture',
    title: '架构设计 · 权衡表达',
    groupId: 'active' as const,
  },
  {
    id: 'plan-database',
    title: '数据库 · 一致性复习',
    groupId: 'active' as const,
  },
];

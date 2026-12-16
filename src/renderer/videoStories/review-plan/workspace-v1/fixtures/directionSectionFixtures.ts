// E02 方向建议区域展示模型：整轮复盘结束后浮现、可选择进入计划创建的方向。
// 与领域快照共用同一批卡片主题，保证第 1/2 幕方向与后续计划、练习卡一脉相承。
import type {
  ReviewDirectionDisplayModel,
  ReviewDirectionSectionDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';

/** Story 与测试从这里取用第一个方向，作为去向对话框的已选方向。 */
export const reviewPlanWorkspacePrimaryDirection: ReviewDirectionDisplayModel =
  {
    id: 'direction-cache-consistency',
    title: '巩固缓存一致性与失败补偿',
    reason: '连续两次回答都漏掉删除失败后的补偿路径与不一致窗口量化。',
    expectedOutcome: '能完整讲清一致性目标、并发竞争与失败恢复。',
    focusDimensions: ['可靠性', '完整度'],
    priority: 'high',
    relatedCardCount: 2,
  };

/** 供类型窄化复用：去向对话框需要的已有计划列表。 */
export const reviewPlanWorkspaceExistingPlans = [
  { id: 'plan-backend', title: '后端面试冲刺', statusLabel: '进行中' },
];

/** 第 1–2 幕：复盘末尾的复习方向建议，含可加入的已有计划。 */
export const reviewPlanWorkspaceDirectionFixture: ReviewDirectionSectionDisplayModel =
  {
    status: 'ready',
    sourceLabel: '来自本轮整轮复盘',
    directions: [
      reviewPlanWorkspacePrimaryDirection,
      {
        id: 'direction-project-evidence',
        title: '补齐项目贡献与可核验结果',
        reason: '项目类问题缺少个人贡献与量化结果的证据。',
        expectedOutcome: '能用数字与角色证明优化确由本人推动。',
        focusDimensions: ['说服力'],
        priority: 'medium',
        relatedCardCount: 1,
      },
    ],
    existingPlans: reviewPlanWorkspaceExistingPlans,
    provenance: {
      source: 'ai',
      label: 'AI 方向归纳',
      explanation: '基于本轮有效复盘证据归纳，整轮复盘报告不受影响。',
    },
  };

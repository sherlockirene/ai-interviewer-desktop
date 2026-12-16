// 方向建议正常态使用的完整生产形状 fixture。
import type { ReviewDirectionSectionDisplayModel } from '../../../model/reviewPlanDisplayModels';

/** 覆盖创建新计划与加入已有计划所需信息的正常态展示数据。 */
export const reviewDirectionReadyFixture: ReviewDirectionSectionDisplayModel = {
  status: 'ready',
  sourceLabel: '本轮整轮复盘 · 8 道有效题',
  directions: [
    {
      id: 'direction-evidence',
      title: '让回答更有证据支撑',
      reason:
        '你能给出明确判断，但在项目结果、个人贡献和关键数字上多次停留在概括层面。',
      expectedOutcome: '形成一套可复用的事实链，让关键结论经得住连续追问。',
      focusDimensions: ['说服力', '完整度'],
      priority: 'high',
      relatedCardCount: 4,
    },
    {
      id: 'direction-structure',
      title: '压缩铺垫并先讲结论',
      reason: '部分回答的背景信息偏长，真正的选择、依据和行动出现得较晚。',
      expectedOutcome:
        '在一分钟内交代结论、依据和行动，同时保留继续展开的空间。',
      focusDimensions: ['清晰度', '切题度'],
      priority: 'medium',
      relatedCardCount: 3,
    },
    {
      id: 'direction-boundary',
      title: '补齐方案边界与取舍',
      reason: '你能够描述主流程，但对异常路径、限制条件和替代方案解释不足。',
      expectedOutcome:
        '面对深入追问时，可以说明为何这样选、风险在哪里以及如何兜底。',
      focusDimensions: ['可靠性', '完整度'],
      priority: 'medium',
      relatedCardCount: 2,
    },
  ],
  existingPlans: [
    {
      id: 'plan-backend',
      title: '后端面试冲刺',
      statusLabel: '进行中 · 当前第 2 阶段',
    },
    {
      id: 'plan-expression',
      title: '项目表达强化',
      statusLabel: '已暂停 · 可恢复',
    },
  ],
  provenance: {
    source: 'ai',
    label: 'AI 方向建议',
    explanation:
      '根据本轮单题复盘证据与整轮趋势归纳；这里只建议训练方向，尚未创建计划。',
  },
};

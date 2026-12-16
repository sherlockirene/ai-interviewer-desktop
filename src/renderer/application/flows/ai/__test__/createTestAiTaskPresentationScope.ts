import type { AiTaskPresentationScope } from '../aiTaskPresentationStore';

let testScopeSequence = 0;

/** 创建测试用的请求作用域，避免多个 Delivery 共用公共终态注册表键。 */
export const createTestAiTaskPresentationScope = (input: {
  /** 中文：测试请求所属的会话；并行会话必须彼此隔离。 */
  sessionId?: string;
  /** 中文：测试请求对应的稳定任务类型。 */
  taskType: string;
  /** 中文：测试请求对应的业务目标。 */
  target?: string;
  /** 中文：单卡任务关联的卡片编号。 */
  cardId?: string;
  /** 中文：可读的请求编号前缀；缺省时自动生成唯一编号。 */
  requestIdPrefix?: string;
}): AiTaskPresentationScope => {
  testScopeSequence += 1;
  return {
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    taskType: input.taskType,
    ...(input.target ? { target: input.target } : {}),
    ...(input.cardId ? { cardId: input.cardId } : {}),
    requestId: `${input.requestIdPrefix ?? 'test-request'}-${testScopeSequence}`,
  };
};

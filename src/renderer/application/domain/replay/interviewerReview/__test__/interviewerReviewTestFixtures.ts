import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';

/** 创建面试官测试使用的已完成业务交付，模拟公共层已完成结果解释。 */
export const completeDelivery = <TResult>(
  /** 中文：TaskSpec 已经解释出的面试官领域结果。 */
  result: TResult
): AiTaskBusinessDelivery<TResult> =>
  createAiTaskBusinessDelivery({
    outcome: {
      status: 'complete',
      result,
      terminalReason: 'completed',
    },
    presentationScope: {
      sessionId: 'session-test',
      taskType: 'interviewer-candidate-assessment',
      target: 'card',
      cardId: 'card-test',
      requestId: 'interviewer-test',
    },
    context: {
      canCommit: () => true,
      acceptCommit: () => true,
      runGuardedCommit: async operation => operation(),
      registerAfterCommit: () => undefined,
      completeCommit: async committed => committed !== false,
    },
  });

/** 创建面试官测试使用的失败业务交付，模拟 Provider/解析失败已被公共层收口。 */
export const failedDelivery = <TResult = never>(
  /** 中文：公共层交给业务层的原始失败原因。 */
  error: unknown
): AiTaskBusinessDelivery<TResult> =>
  createAiTaskBusinessDelivery({
    outcome: { status: 'failed', error },
    presentationScope: {
      sessionId: 'session-test',
      taskType: 'interviewer-candidate-assessment',
      target: 'card',
      cardId: 'card-test',
      requestId: 'interviewer-test-failed',
    },
    context: {
      canCommit: () => true,
      acceptCommit: () => true,
      runGuardedCommit: async operation => operation(),
      registerAfterCommit: () => undefined,
      completeCommit: async committed => committed !== false,
    },
  });

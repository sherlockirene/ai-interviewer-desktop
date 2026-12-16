// 中文：独立出题任务的共享可选上下文与预算选择，不承担检索或提示词策略。
import type { AiTaskContextSelectionContext } from '../context/aiTaskContextPolicy';

/** 中文：两种面试视角均可提供的出题补充信息。 */
export interface NextQuestionContext {
  /** 中文：近期问答的可追溯摘要。 */
  historySummary?: string;
  /** 中文：当前题的评分或复盘摘要，由调用方标明来源。 */
  evaluationSummary?: string;
  /** 中文：当前检索到的相关知识正文。 */
  knowledgeContext?: string;
  /** 中文：本场已问问题，供调用方按需提供。 */
  askedQuestions?: string[];
  /** 中文：本场用户选择的出题难度。 */
  difficulty?: 'easy' | 'standard' | 'challenge';
  /** 中文：上次结果重复，必须在下一次指令中明确重试原因。 */
  avoidRepeatedQuestion?: boolean;
}

/** 出题请求允许的用户难度设置。 */
export type NextQuestionDifficulty = NonNullable<
  NextQuestionContext['difficulty']
>;

/** 中文：在当前题事实之后按顺序选择完整可选条目。 */
export function selectNextQuestionContext(
  /** 中文：候选上下文。 */ value: NextQuestionContext | undefined,
  /** 中文：已有输入的序列化内容。 */ base: string,
  /** 中文：当前模型的输入预算。 */ context: AiTaskContextSelectionContext
): NextQuestionContext | undefined {
  if (!value) return undefined;
  const remaining = Math.max(
    0,
    context.inputBudgetTokens - context.tools.estimateTokens(base)
  );
  const entries = (
    Object.entries(value).filter(
      ([key]) => key !== 'avoidRepeatedQuestion' && key !== 'difficulty'
    ) as [keyof NextQuestionContext, string | string[]][]
  ).filter(([, item]) =>
    typeof item === 'string' ? Boolean(item.trim()) : item.length > 0
  );
  const selected = context.tools.selectWithinBudget(entries, {
    budgetTokens: remaining,
    compare: (left, right) =>
      [
        'difficulty',
        'evaluationSummary',
        'historySummary',
        'askedQuestions',
        'knowledgeContext',
      ].indexOf(left[0]) -
      [
        'difficulty',
        'evaluationSummary',
        'historySummary',
        'askedQuestions',
        'knowledgeContext',
      ].indexOf(right[0]),
    serialize: entry => JSON.stringify({ [entry[0]]: entry[1] }),
  });
  return selected.length || value.avoidRepeatedQuestion || value.difficulty
    ? ({
        ...Object.fromEntries(selected),
        ...(value.difficulty ? { difficulty: value.difficulty } : {}),
        ...(value.avoidRepeatedQuestion ? { avoidRepeatedQuestion: true } : {}),
      } as NextQuestionContext)
    : undefined;
}

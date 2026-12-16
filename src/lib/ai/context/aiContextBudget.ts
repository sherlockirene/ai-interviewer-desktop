import type { AiStructuredOutputLevel } from 'shared/providers/types';
import { estimateTextTokens } from '../estimateTextTokens';
import { AI_CONTEXT_SAFETY_TOKENS } from '../policy/aiTaskExecutionPolicyConstants';
import { prepareStructuredOutputMessages } from '../structuredOutput/renderJsonSchemaInstruction';
import type {
  AiMessage,
  AiOutputJsonSchema,
  AiRequestResourcePolicy,
} from '../types';
import { AiContextBudgetError } from './aiContextBudgetError';

export type AiBudgetSelectionOptions<T> = {
  /** 本次选择允许使用的 token 数。 */
  budgetTokens: number;
  /** 由 TaskSpec 提供的条目排序，公共层不推断业务价值。 */
  compare: (left: T, right: T) => number;
  /** 由 TaskSpec 把一个完整条目转换为待计数文本。 */
  serialize: (item: T) => string;
};

export type AiContextBudgetTools = {
  /** 估算给定文本的 token 数。 */
  estimateTokens: (content: string) => number;
  /** 校验一个不可拆分输入并返回其 token 数。 */
  assertWithinBudget: (content: string, budgetTokens: number) => number;
  /** 按任务提供的排序和取值函数，在预算内选择完整条目。 */
  selectWithinBudget: <T>(
    items: readonly T[],
    options: AiBudgetSelectionOptions<T>
  ) => readonly T[];
};

/** 创建不包含任何业务优先级的通用上下文预算工具。 */
export const createAiContextBudgetTools = (
  /** 可选 token 估算器；生产环境默认复用现有统一估算器。 */
  dependencies: {
    estimateTokens?: (content: string) => number;
  } = {}
): AiContextBudgetTools => {
  const estimateTokens = dependencies.estimateTokens ?? estimateTextTokens;
  return {
    estimateTokens,
    assertWithinBudget: (content, budgetTokens) => {
      const requiredTokens = estimateTokens(content);
      if (requiredTokens > Math.max(0, Math.floor(budgetTokens))) {
        throw new AiContextBudgetError(requiredTokens, budgetTokens);
      }
      return requiredTokens;
    },
    selectWithinBudget: (items, options) => {
      let remainingTokens = Math.max(0, Math.floor(options.budgetTokens));
      const ordered = items
        .map((item, index) => ({ item, index }))
        .sort((left, right) => {
          const result = options.compare(left.item, right.item);
          return result === 0 ? left.index - right.index : result;
        });
      const selected: (typeof items)[number][] = [];
      for (const { item } of ordered) {
        const itemTokens = estimateTokens(options.serialize(item));
        if (itemTokens > remainingTokens) {
          continue;
        }
        selected.push(item);
        remainingTokens -= itemTokens;
      }
      return selected;
    },
  };
};

/** 生产环境共享的默认预算工具实例。 */
export const aiContextBudgetTools = createAiContextBudgetTools();

/** 中文：完整发送文本只在请求准备时估算，不在流式增量上重新计算。 */
export const resolveAiRequestContextBudget = (input: {
  /** 中文：公共 Envelope 组装后的消息，包含实际系统指令和历史。 */
  messages: readonly AiMessage[];
  /** 中文：任务的唯一 Schema，原生模式与提示模式只计入一次。 */
  outputJsonSchema?: AiOutputJsonSchema;
  /** 中文：最终协商的结构化输出协议。 */
  structuredOutput: AiStructuredOutputLevel;
  /** 中文：已冻结的输入空间、生成额度与窗口限制。 */
  resourcePolicy: AiRequestResourcePolicy;
}): {
  resourcePolicy: AiRequestResourcePolicy;
  estimatedInputTokens: number;
  estimateScope: 'text_only';
} => {
  const messages = prepareStructuredOutputMessages(input);
  const estimatedInputTokens =
    messages.reduce(
      (total, message) =>
        total +
        estimateTextTokens(message.content) +
        estimateTextTokens(message.role) +
        4,
      0
    ) +
    (input.outputJsonSchema && input.structuredOutput === 'json_schema'
      ? estimateTextTokens(JSON.stringify(input.outputJsonSchema))
      : 0);
  const policy = input.resourcePolicy;
  const window = policy.contextWindowTokens ?? policy.contextWindowLimitTokens;
  const budget = Math.min(
    policy.inputBudgetTokens ?? Number.POSITIVE_INFINITY,
    window === undefined
      ? Number.POSITIVE_INFINITY
      : Math.max(
          0,
          window - (policy.maxOutputTokens ?? 0) - AI_CONTEXT_SAFETY_TOKENS
        )
  );
  if (estimatedInputTokens > budget) {
    throw new AiContextBudgetError(
      estimatedInputTokens,
      budget,
      policy,
      'complete_request_text'
    );
  }
  return {
    estimatedInputTokens,
    // 图片无法由文本估算器可靠计量；此诊断不得冒充精确全请求计数。
    estimateScope: 'text_only',
    resourcePolicy: {
      ...policy,
      estimatedInputTokens,
      inputEstimateScope: 'text_only',
      contextWindowTokens:
        policy.contextWindowTokens ??
        estimatedInputTokens +
          (policy.maxOutputTokens ?? 0) +
          AI_CONTEXT_SAFETY_TOKENS,
    },
  };
};

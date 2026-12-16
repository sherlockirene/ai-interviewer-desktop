import type { AiContextBudgetTools } from './aiContextBudget';

export type AiTaskContextSelectionContext = {
  /** 当前任务最终可使用的输入 token 数。 */
  inputBudgetTokens: number;
  /** 无业务语义的公共预算工具。 */
  tools: AiContextBudgetTools;
};

/** TaskSpec 自己实现的上下文选择规则。 */
export type AiTaskContextPolicy<TTaskInput> = {
  /** 根据本任务业务含义选择输入，返回值仍保持同一任务输入结构。 */
  selectInput: (
    input: TTaskInput,
    context: AiTaskContextSelectionContext
  ) => TTaskInput;
};

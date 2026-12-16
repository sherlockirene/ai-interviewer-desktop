// 通用增量文本 token counter：统一流式估算与最终精算语义。

import { estimateTextTokens } from './estimateTextTokens';

/** 增量 token counter 的只读快照。 */
export type IncrementalTextTokenSnapshot = {
  /** 当前累计或观察到的完整文本。 */
  text: string;
  /** 当前文本对应的流式估算或最终精确 token 数。 */
  tokens: number;
};

/** 增量 token counter 的创建参数。 */
export type CreateIncrementalTextTokenCounterInput = {
  /** 对新增文本片段或最终完整文本计算 token 数。 */
  estimateTokens?: (text: string) => number;
};

/** 通用增量 token counter 公共接口。 */
export type IncrementalTextTokenCounter = {
  /** 追加一个增量文本块，只编码本次新增内容。 */
  appendChunk: (text: string) => IncrementalTextTokenSnapshot;
  /** 观察完整状态，并按前缀增长、重复或替换选择估算策略。 */
  observeState: (text: string) => IncrementalTextTokenSnapshot;
  /** 用最终完整文本替换当前状态并立即精算。 */
  replaceFinal: (text: string) => IncrementalTextTokenSnapshot;
  /** 对当前完整文本执行一次最终精算。 */
  finalize: () => IncrementalTextTokenSnapshot;
  /** 读取当前不可变快照。 */
  snapshot: () => IncrementalTextTokenSnapshot;
  /** 清空文本与 token 状态。 */
  reset: () => void;
};

/** 创建可复用于任意流式文本来源的增量 token counter。 */
export const createIncrementalTextTokenCounter = (
  /** tokenizer 依赖；生产默认使用统一的完整文本估算器。 */
  input: CreateIncrementalTextTokenCounterInput = {}
): IncrementalTextTokenCounter => {
  const estimateTokens = input.estimateTokens ?? estimateTextTokens;
  let state: IncrementalTextTokenSnapshot = { text: '', tokens: 0 };

  const snapshot = (): IncrementalTextTokenSnapshot => ({ ...state });

  return {
    appendChunk: text => {
      if (!text) return snapshot();
      state = {
        text: state.text + text,
        tokens: state.tokens + estimateTokens(text),
      };
      return snapshot();
    },
    observeState: text => {
      if (text === state.text) return snapshot();
      if (text.startsWith(state.text)) {
        const suffix = text.slice(state.text.length);
        state = {
          text,
          tokens: state.tokens + (suffix ? estimateTokens(suffix) : 0),
        };
        return snapshot();
      }
      if (!state.text) {
        state = { text, tokens: text ? estimateTokens(text) : 0 };
        return snapshot();
      }
      // 非单调替换只复用既有 token 密度，避免流中重新编码完整文本。
      const estimatedTokens = Math.round(
        (state.tokens / state.text.length) * text.length
      );
      state = {
        text,
        tokens: text ? Math.max(1, estimatedTokens) : 0,
      };
      return snapshot();
    },
    replaceFinal: text => {
      state = { text, tokens: text ? estimateTokens(text) : 0 };
      return snapshot();
    },
    finalize: () => {
      state = {
        ...state,
        tokens: state.text ? estimateTokens(state.text) : 0,
      };
      return snapshot();
    },
    snapshot,
    reset: () => {
      state = { text: '', tokens: 0 };
    },
  };
};

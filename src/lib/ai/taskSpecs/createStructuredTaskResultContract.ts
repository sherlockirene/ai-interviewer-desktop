import { parseAiStructuredObject } from '../structuredOutput/parseAiStructuredOutput';
import type {
  AiStructuredOutputCandidate,
  AiStructuredOutputConfig,
} from '../structuredOutput/parseAiStructuredOutput';
import type {
  AiTaskPartialRecoveryInput,
  AiTaskResultContract,
  AiTaskResultResolution,
} from './AiTaskResultContract';

/** 结构化任务从 Provider 结果中选择解析输入的内部配置。 */
export type AiTaskStructuredOutputSpec<TRawResult> = {
  /** 从 Provider 原始结果中选择需要解析的文本或候选列表。 */
  selectInput: (result: TRawResult) => unknown | AiStructuredOutputCandidate[];
  /** 当前任务的结构化字段校验与扁平化配置。 */
  config?: AiStructuredOutputConfig;
  /** 当前任务的稳定错误码，用于 UI 和 debug 定位。 */
  errorCode?: string;
};

/** 结构化任务结果契约的组装参数。 */
export type CreateStructuredTaskResultContractInput<
  TRawResult,
  TInterpretInput,
  TResult,
> = {
  /** 当前任务从 Provider 原始结果中选择结构化解析输入的规则。 */
  structuredOutput: AiTaskStructuredOutputSpec<TRawResult>;
  /** 当前任务已有的结构化领域解释器。 */
  interpret: (input: TInterpretInput) => TResult;
  /** 可选的任务结果状态包装；默认视为完整结果。 */
  toResolution?: (result: TResult) => AiTaskResultResolution<TResult>;
  /** 中文：从中止前累计的原始文本恢复当前任务可交付的部分结果。 */
  recoverPartial?: (
    /** 中文：Provider 中止前保留的原始文本和 reasoning 快照。 */
    input: AiTaskPartialRecoveryInput
  ) => AiTaskResultResolution<TResult> | undefined;
};

/** 用现有结构化解析器和解释器创建唯一任务结果契约。 */
export const createStructuredTaskResultContract = <
  TRawResult,
  TInterpretInput = Record<string, unknown>,
  TResult = unknown,
>(
  /** 当前结构化任务的 Schema 解析与领域解释参数。 */
  input: CreateStructuredTaskResultContractInput<
    TRawResult,
    TInterpretInput,
    TResult
  >
): AiTaskResultContract<TRawResult, TResult> => ({
  /** 结构解析成功后再进入当前任务已有解释器。 */
  resolve: rawResult => {
    const parsed = parseAiStructuredObject(
      input.structuredOutput.selectInput(rawResult),
      input.structuredOutput.config,
      input.structuredOutput.errorCode
    ) as TInterpretInput;
    const result = input.interpret(parsed);
    return input.toResolution?.(result) ?? {
      result,
      state: 'complete',
    };
  },
  ...(input.recoverPartial
    ? { recoverPartial: input.recoverPartial }
    : {}),
});

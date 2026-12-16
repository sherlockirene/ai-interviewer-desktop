import type { AiRawResultDelta } from '../types';
import type { TaskResultQuality } from '../resultQuality/taskResultQuality';

/** Provider 中止前累计的原始结果，供任务契约尝试恢复可展示内容。 */
export type AiTaskPartialRecoveryInput = {
  /** Provider 已累计的原始文本，可能仍不是完整 JSON。 */
  rawText: string;
  /** Provider 已累计的 reasoning 文本。 */
  reasoning?: string;
};

/** 任务契约解释后的统一内部结果；公共执行器必须保留全部元数据交付。 */
export type AiTaskResultResolution<TResult> = {
  /** 已由当前任务结果契约生成的领域结果。 */
  result: TResult;
  /** 当前契约结果的可用状态；已有业务 failed 状态继续由 result 表达。 */
  state: 'complete' | 'partial';
  /** 当前任务已有的质量评估；没有质量契约的任务可以省略。 */
  quality?: TaskResultQuality;
  /** 只供 Debug 和遥测使用的任务诊断。 */
  diagnostics?: unknown;
};

/** 单个文本 AI 任务的唯一结果处理契约。 */
export type AiTaskResultContract<TRawResult, TResult> = {
  /** 将 Provider 原始结果解释为当前任务的领域结果。 */
  resolve: (
    /** Provider 返回的统一或任务适配后的原始结果。 */
    rawResult: TRawResult
  ) => AiTaskResultResolution<TResult>;
  /** 将 Provider 原始文本增量投影为当前任务的展示增量。 */
  projectStreamDelta?: (
    /** Provider 当前发出的无业务语义文本增量。 */
    delta: AiRawResultDelta
  ) => unknown | null;
  /** 从取消、超时或传输失败时累计的原文恢复任务级部分结果。 */
  recoverPartial?: (
    /** Provider 中止前累计的原始内容。 */
    input: AiTaskPartialRecoveryInput
  ) => AiTaskResultResolution<TResult> | undefined;
};

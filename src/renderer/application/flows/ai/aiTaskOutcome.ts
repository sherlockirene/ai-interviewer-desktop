// aiTaskOutcome 定义任务结果交给业务层时唯一使用的公共终态。

import { annotateAiTaskDeliveryFailure } from 'lib/ai/aiTaskFailure';
import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
import type { AiTaskResultResolution } from 'lib/ai/taskSpecs/AiTaskResultContract';
import type { AiTaskRequestContext } from 'lib/ai/types';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { AiTaskDiscardReason, AiTaskLifecycle } from './aiTaskLifecycle';
import type { AiTaskUserFacingTerminalEvent } from './aiTaskUserFacingState';

/** 业务最终持久化完成后，公共交付上下文通知内部诊断的结果。 */
export type AiTaskDeliveryCompletion = {
  /** true 表示业务层已经完成本次结果的最终写入。 */
  committed: boolean;
  /** 中文：公共唯一终态事件，供 Debug/遥测区分持久化失败和正常交付。 */
  terminalEvent?: AiTaskUserFacingTerminalEvent;
};

/** 公共受保护提交执行的业务持久化函数；true 表示业务写入成功。 */
export type AiTaskCommitOperation = () => boolean | Promise<boolean>;

/**
 * 业务 Handler 使用的公共交付上下文；它把最终提交资格绑定到当前请求，
 * 业务层不需要重新实现 supersede、取消和异步提交判断。
 */
export type AiTaskDeliveryContext = {
  /** 当前请求的公共生命周期；兼容旧测试或非请求场景时可以为空。 */
  lifecycle?: AiTaskLifecycle;
  /** 交给持久化层的请求作用域和版本；没有生命周期时不允许伪造。 */
  commitContext?: AiTaskCommitContext;
  /** 判断当前业务 UI、状态或持久化动作是否仍可提交。 */
  canCommit: () => boolean;
  /** 原子占用当前请求唯一的最终提交资格。 */
  acceptCommit: () => boolean;
  /** 在同一公共门禁内执行一次业务持久化并返回最终提交结果。 */
  runGuardedCommit: (operation: AiTaskCommitOperation) => Promise<boolean>;
  /** 注册业务最终持久化完成后的诊断或遥测收口回调。 */
  registerAfterCommit: (
    callback: (completion: AiTaskDeliveryCompletion) => void | Promise<void>
  ) => void;
  /**
   * 由业务层在最终持久化完成或明确放弃提交后调用；同一请求只执行一次。
   * 返回值表示本次是否仍被公共生命周期认定为已提交。
   */
  completeCommit: (committed?: boolean) => Promise<boolean>;
};

/** 为 Handler 创建绑定生命周期的交付上下文。 */
export const createAiTaskDeliveryContext = (
  /** 当前请求的公共生命周期；缺省时提供兼容的无条件上下文。 */
  lifecycle?: AiTaskLifecycle
): AiTaskDeliveryContext => {
  let commitAccepted = lifecycle === undefined;
  let completion: boolean | undefined;
  const callbacks: Array<
    (completion: AiTaskDeliveryCompletion) => void | Promise<void>
  > = [];

  const acceptCommit = (): boolean => {
    const accepted = lifecycle?.acceptCommit() ?? true;
    if (accepted) {
      commitAccepted = true;
    }
    return accepted;
  };

  const canCommit = (): boolean => lifecycle?.canCommit() ?? true;

  const registerAfterCommit = (
    /** 业务最终写入完成后执行的诊断或遥测回调。 */
    callback: (completion: AiTaskDeliveryCompletion) => void | Promise<void>
  ): void => {
    if (completion !== undefined) {
      void callback({ committed: completion });
      return;
    }
    callbacks.push(callback);
  };

  const completeCommit = async (
    /** 业务是否已经完成最终写入；明确放弃时传 false。 */
    committed = true
  ): Promise<boolean> => {
    if (completion !== undefined) {
      return false;
    }
    const accepted =
      committed && commitAccepted && (lifecycle?.canCommit() ?? true);
    completion = accepted;
    lifecycle?.release?.();
    const pendingCallbacks = callbacks.splice(0);
    for (const callback of pendingCallbacks) {
      try {
        await callback({ committed: accepted });
      } catch {
        // Debug/telemetry must not overturn the business persistence result.
      }
    }
    return accepted;
  };

  const runGuardedCommit = async (
    /** 当前任务的单次业务持久化操作；不在公共层展开业务字段。 */
    operation: AiTaskCommitOperation
  ): Promise<boolean> => {
    if (!canCommit() || !acceptCommit()) {
      await completeCommit(false);
      return false;
    }
    try {
      const persisted = await operation();
      return completeCommit(persisted);
    } catch (error) {
      await completeCommit(false);
      throw annotateAiTaskDeliveryFailure(error, 'persistence');
    }
  };

  return {
    lifecycle,
    ...(lifecycle
      ? {
          commitContext: {
            scopeKey: lifecycle.scopeKey,
            requestVersion: lifecycle.commitVersion,
          },
        }
      : {}),
    canCommit,
    acceptCommit,
    runGuardedCommit,
    registerAfterCommit,
    completeCommit,
  };
};

/** 任务已有可展示结果时，请求最终结束的公共原因。 */
export type AiTaskTerminalReason =
  | 'completed'
  /** 中文：模型达到生成上限；不是用户取消，消费照常结算。 */
  | 'length'
  | 'cancelled'
  | 'timeout'
  | 'transport_error'
  /** 中文：Provider 已结束但 TaskSpec 解释失败，仍可能恢复出 partial。 */
  | 'task_error';

/** 已经生成领域结果的任务终态；partial 仍是可交付结果。 */
export type AiTaskDeliveredOutcome<TResult> = {
  /** 当前结果的公共可用状态。 */
  status: 'complete' | 'partial';
  /** 当前任务自己的领域结果，不在公共层展开业务字段。 */
  result: TResult;
  /** 中文：Provider 已确定的真实请求上下文，供未保存终态继续关联任务。 */
  requestContext?: Partial<AiTaskRequestContext>;
  /** 请求最终结束的公共原因。 */
  terminalReason: AiTaskTerminalReason;
  /** 当前任务结果契约计算出的质量信息。 */
  quality?: TaskResultQuality;
  /** 当前任务结果契约提供的诊断信息。 */
  diagnostics?: unknown;
  /** 结果由失败恢复得到时保留原始失败原因。 */
  cause?: unknown;
};

/** 没有可交付领域结果的任务终态。 */
export type AiTaskFailedOutcome = {
  /** 当前请求没有可交付业务结果。 */
  status: 'failed';
  /** 公共生命周期或任务结果解释错误。 */
  error: unknown;
  /** 中文：失败请求已知的真实上下文；未知字段保持缺省。 */
  requestContext?: Partial<AiTaskRequestContext>;
};

/** 任务结果交给业务层的一次性公共终态。 */
export type AiTaskOutcome<TResult> =
  | AiTaskDeliveredOutcome<TResult>
  | AiTaskFailedOutcome;

/** 公共层丢弃的旧请求结果；它不能进入业务 Handler。 */
export type AiTaskDiscardedOutcome = {
  /** 结果没有交给业务层，调用方只应记录诊断并结束本次旧请求。 */
  status: 'discarded';
  /** 当前请求被公共生命周期丢弃的原因。 */
  reason: AiTaskDiscardReason;
  /** 被丢弃请求的稳定作用域。 */
  scopeKey: string;
  /** 被丢弃请求的本地编号。 */
  requestId: number;
};

/** 统一执行器的返回值；正常结果与公共层丢弃明确分离。 */
export type AiTaskExecutionOutcome<TResult> =
  | AiTaskOutcome<TResult>
  | AiTaskDiscardedOutcome;

/** 创建 Outcome 时使用的完整 Resolution 与请求终止信息。 */
export type CreateAiTaskOutcomeInput<TResult> = {
  /** 当前 TaskSpec 结果契约生成的完整结果解析信息。 */
  resolution: AiTaskResultResolution<TResult>;
  /** 当前结果交付前请求最终结束的公共原因。 */
  terminalReason: AiTaskTerminalReason;
  /** 当前结果由失败恢复得到时的原始失败原因。 */
  cause?: unknown;
  /** 中文：Provider 返回的真实请求上下文，不能由错误文本推断。 */
  requestContext?: Partial<AiTaskRequestContext>;
};

/** 将结果契约 Resolution 转换为业务层唯一可消费的 Outcome。 */
export const createAiTaskOutcome = <TResult>(
  /** 当前结果契约与请求生命周期共同生成的交付参数。 */
  input: CreateAiTaskOutcomeInput<TResult>
): AiTaskDeliveredOutcome<TResult> => ({
  status:
    input.terminalReason === 'length' ? 'partial' : input.resolution.state,
  result: input.resolution.result,
  terminalReason: input.terminalReason,
  ...(input.resolution.quality ? { quality: input.resolution.quality } : {}),
  ...(input.resolution.diagnostics !== undefined
    ? { diagnostics: input.resolution.diagnostics }
    : {}),
  ...(input.cause !== undefined ? { cause: input.cause } : {}),
  ...(input.requestContext ? { requestContext: input.requestContext } : {}),
});

/** 创建没有可交付结果的失败 Outcome。 */
export const createAiTaskFailedOutcome = (
  /** 当前请求或任务解释失败的原始错误。 */
  error: unknown,
  /** 中文：失败时已经掌握的请求上下文；不伪造 Provider 或模型。 */
  requestContext?: Partial<AiTaskRequestContext>
): AiTaskFailedOutcome => ({
  status: 'failed',
  error,
  ...(requestContext ? { requestContext } : {}),
});

/** 创建公共生命周期丢弃结果，不伪装成 Provider 或任务失败。 */
export const createAiTaskDiscardedOutcome = (
  /** 已判断为 superseded 的请求生命周期。 */
  lifecycle: AiTaskLifecycle,
  /** 公共层确认的丢弃原因。 */
  reason: AiTaskDiscardReason
): AiTaskDiscardedOutcome => ({
  status: 'discarded',
  reason,
  scopeKey: lifecycle.scopeKey,
  requestId: lifecycle.requestId,
});

/** 判断执行结果是否已经在公共层被丢弃。 */
export const isAiTaskDiscardedOutcome = <TResult>(
  /** 统一执行器返回的结果。 */
  outcome: AiTaskExecutionOutcome<TResult>
): outcome is AiTaskDiscardedOutcome => outcome.status === 'discarded';

/** 默认拒绝把公共层丢弃结果交给业务层时使用的明确错误。 */
export class AiTaskDiscardedError extends Error {
  readonly reason: AiTaskDiscardReason;
  readonly scopeKey: string;
  readonly requestId: number;
  /** 与统一取消错误兼容的替代请求来源；不等同于用户主动取消。 */
  readonly cancelReason = 'superseded' as const;

  constructor(outcome: AiTaskDiscardedOutcome) {
    super(`AI task result discarded: ${outcome.reason}`);
    this.name = 'AiTaskDiscardedError';
    this.reason = outcome.reason;
    this.scopeKey = outcome.scopeKey;
    this.requestId = outcome.requestId;
  }
}

/** 判断业务层收到的错误是否是公共层丢弃的旧请求。 */
export const isAiTaskDiscardedError = (
  /** 待判断的业务边界错误。 */
  error: unknown
): error is AiTaskDiscardedError =>
  error instanceof AiTaskDiscardedError ||
  (typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'AiTaskDiscardedError' &&
    (error as { reason?: unknown }).reason === 'superseded');

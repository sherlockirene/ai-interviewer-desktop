import { readAiTaskDeliveryFailurePhase } from 'lib/ai/aiTaskFailure';
import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type {
  AiProviderTransportResult,
  AiTaskType,
  AiTokenTelemetry,
} from 'lib/ai/types';
import {
  type AiTaskDebugLifecycle,
  type AiTaskDebugRecord,
  type AiTaskPromptDiagnostics,
  buildAiTaskQualityDebugDiagnostics,
  formatAiTaskDebugData,
  writeAiTaskDebugFile,
} from 'lib/debug/aiTaskDebug';
import type { AiTaskBusinessDelivery } from './aiTaskBusinessDelivery';
import type { AiTaskBusinessResultHandler } from './aiTaskDeliveryTypes';
import type {
  AiTaskDiscardedOutcome,
  AiTaskExecutionOutcome,
  AiTaskOutcome,
} from './aiTaskOutcome';
import type { AiTaskUserFacingTerminalEvent } from './aiTaskUserFacingState';

/** 公共 Debug 写入端口；默认连接开发环境的统一文件 writer。 */
export type AiTaskDebugWriter = (
  /** 已由公共 formatter 生成的统一 AI Debug 记录。 */
  record: AiTaskDebugRecord
) => Promise<void>;

/** 业务只需提供任务身份和领域扩展，公共层负责终态 Debug 格式化。 */
export type AiTaskDebugDescriptor<TResult> = {
  /** 当前 TaskSpec 的稳定任务类型。 */
  taskType: AiTaskType;
  /** 当前 TaskSpec 使用的 Prompt 契约版本；用于关联质量诊断。 */
  promptContractVersion?: string;
  /** 获取 TaskSpec 实际发送的安全请求文本。 */
  rawInput: () => string;
  /** 获取 Provider 返回的统一原始结果；失败时可以为空。 */
  rawResult?: () => AiProviderTransportResult | undefined;
  /** 获取没有完整 transport 结果时仍应记录的累计原始文本。 */
  rawOutput?: () => string | undefined;
  /** 获取没有完整 transport 结果时仍应记录的累计 reasoning。 */
  reasoning?: () => string | undefined;
  /** 获取 Prompt 的非正文安全诊断。 */
  promptDiagnostics?: () => AiTaskPromptDiagnostics | undefined;
  /** 获取公共页面交付统计；业务层不能自行覆盖。 */
  streamDelivery?: () => AiStreamDeliveryStats | undefined;
  /** 将 TaskSpec 内部结果投影为交给业务层的可观察 Debug 结果。 */
  result?: (input: {
    /** 当前请求已经确认的普通、部分或失败终态。 */
    outcome: AiTaskExecutionOutcome<TResult>;
  }) => unknown;
  /** 为 failed 等没有 Outcome 质量字段的终态补充任务质量结果。 */
  quality?: (input: {
    /** 当前请求已经确认的普通、部分、失败或 discarded 终态。 */
    outcome: AiTaskExecutionOutcome<TResult>;
  }) => TaskResultQuality | undefined;
  /** 为 failed 等没有 Outcome 诊断字段的终态补充字段级质量诊断。 */
  qualityDiagnostics?: (input: {
    /** 当前请求已经确认的普通、部分、失败或 discarded 终态。 */
    outcome: AiTaskExecutionOutcome<TResult>;
  }) => unknown;
  /** 补充公共 Outcome 未携带的错误，例如业务状态机处理异常。 */
  error?: (input: {
    /** 当前请求已经确认的普通、部分、失败或 discarded 终态。 */
    outcome: AiTaskExecutionOutcome<TResult>;
  }) => unknown;
  /** 覆盖默认展示判断；不改变公共提交闸门。 */
  displayed?: (outcome: AiTaskOutcome<TResult>) => boolean;
  /** 补充取消等无法仅由 Outcome 推断的公共生命周期。 */
  lifecycle?: (input: {
    /** 当前请求已经确认的普通、部分、失败或 discarded 终态。 */
    outcome: AiTaskExecutionOutcome<TResult>;
  }) => AiTaskDebugLifecycle | undefined;
  /** 提供任务领域 Debug 扩展；公共层不解释其结构。 */
  business?: (input: {
    /** 当前请求的普通或 discarded 终态。 */
    outcome: AiTaskExecutionOutcome<TResult>;
    /** 业务 Handler 异常；没有异常时省略。 */
    handlerError?: unknown;
  }) => unknown;
  /** 测试注入或运行时替换的 Debug writer。 */
  write?: AiTaskDebugWriter;
};

/** 将业务交付终态映射为统一 Debug 生命周期，不读取任何任务字段。 */
const resolveDebugLifecycle = <TResult>(
  /** 已通过公共交付闸门的任务终态。 */
  outcome: AiTaskOutcome<TResult>
): 'completed' | 'partial' | 'cancelled' | 'timeout' | 'failed' => {
  if (outcome.status === 'failed') return 'failed';
  if (outcome.status === 'partial') {
    switch (outcome.terminalReason) {
      case 'cancelled':
        return 'cancelled';
      case 'timeout':
        return 'timeout';
      case 'transport_error':
        return 'failed';
      case 'task_error':
        return 'failed';
      default:
        return 'partial';
    }
  }
  switch (outcome.terminalReason) {
    case 'cancelled':
      return 'cancelled';
    case 'timeout':
      return 'timeout';
    case 'transport_error':
      return 'failed';
    case 'task_error':
      return 'failed';
    default:
      return 'completed';
  }
};

/** 安全调用业务补充函数，确保 Debug 不会反向影响业务结果。 */
const resolveBusinessDetails = <TResult>(input: {
  /** 当前 Debug 描述和普通/丢弃终态。 */
  descriptor: AiTaskDebugDescriptor<TResult>;
  /** 当前请求的执行终态。 */
  outcome: AiTaskExecutionOutcome<TResult>;
  /** 业务 Handler 异常。 */
  handlerError?: unknown;
}): unknown => {
  try {
    return input.descriptor.business?.({
      outcome: input.outcome,
      ...(input.handlerError !== undefined
        ? { handlerError: input.handlerError }
        : {}),
    });
  } catch {
    return undefined;
  }
};

/** 生成一次终态 Debug 记录；公共字段只在这里组装。 */
type AiTaskDebugRecordBuildInput<TResult> = {
  /** 当前任务 Debug 描述。 */
  descriptor: AiTaskDebugDescriptor<TResult>;
  /** 当前任务普通或 discarded 终态。 */
  outcome: AiTaskExecutionOutcome<TResult>;
  /** 业务 Handler 异常。 */
  handlerError?: unknown;
  /** 唯一业务提交门禁给出的结果。 */
  persisted: boolean;
  /** 中文：公共唯一终态事件，保证 Debug 不自行推断持久化失败。 */
  terminalEvent?: AiTaskUserFacingTerminalEvent;
  /** 中文：公共层已经确认的本次请求 Token 快照。 */
  tokenTelemetry?: AiTokenTelemetry;
};

const buildDebugRecord = <TResult>(
  /** 当前任务的描述、终态和最终提交状态。 */
  input: AiTaskDebugRecordBuildInput<TResult>
): AiTaskDebugRecord => {
  const { descriptor, outcome } = input;
  const isDiscarded = outcome.status === 'discarded';
  const deliveredOutcome = isDiscarded ? undefined : outcome;
  // 中文：持久化失败是唯一交付终态，优先于原始取消/超时原因，避免 Debug 误报失败层级。
  const persistenceError =
    input.terminalEvent?.status === 'persistence_failed'
      ? input.terminalEvent.failure?.cause
      : undefined;
  const outcomeError =
    deliveredOutcome?.status === 'failed'
      ? deliveredOutcome.error
      : deliveredOutcome?.cause;
  const error =
    input.handlerError ??
    descriptor.error?.({ outcome }) ??
    persistenceError ??
    outcomeError;
  const parsedResult =
    deliveredOutcome && deliveredOutcome.status !== 'failed'
      ? descriptor.result
        ? descriptor.result({ outcome })
        : deliveredOutcome.result
      : undefined;
  const quality =
    deliveredOutcome && deliveredOutcome.status !== 'failed'
      ? (deliveredOutcome.quality ?? descriptor.quality?.({ outcome }))
      : descriptor.quality?.({ outcome });
  const diagnostics =
    deliveredOutcome && deliveredOutcome.status !== 'failed'
      ? (deliveredOutcome.diagnostics ??
        descriptor.qualityDiagnostics?.({ outcome }))
      : descriptor.qualityDiagnostics?.({ outcome });
  const qualityDiagnostics = quality
    ? buildAiTaskQualityDebugDiagnostics({
        quality,
        diagnostics,
        promptContractVersion: descriptor.promptContractVersion,
      })
    : undefined;
  const business = resolveBusinessDetails({
    descriptor,
    outcome,
    ...(input.handlerError !== undefined
      ? { handlerError: input.handlerError }
      : {}),
  });
  const deliveryErrorPhase =
    input.handlerError !== undefined
      ? (readAiTaskDeliveryFailurePhase(input.handlerError) ?? 'handler')
      : input.terminalEvent?.failure?.origin === 'persistence'
        ? 'persistence'
        : undefined;
  const streamDelivery = descriptor.streamDelivery?.();
  return formatAiTaskDebugData(descriptor.taskType, descriptor.rawInput(), {
    rawResult: descriptor.rawResult?.(),
    rawOutput: descriptor.rawOutput?.(),
    reasoning: descriptor.reasoning?.(),
    ...(input.tokenTelemetry ? { tokenTelemetry: input.tokenTelemetry } : {}),
    ...(streamDelivery ? { streamDelivery } : {}),
    ...(parsedResult !== undefined ? { parsedResult } : {}),
    ...(qualityDiagnostics ? { qualityDiagnostics } : {}),
    ...(error !== undefined ? { error } : {}),
    promptDiagnostics: descriptor.promptDiagnostics?.(),
    ...(isDiscarded
      ? {
          requestContext: { scopeKey: outcome.scopeKey },
          lifecycle: 'discarded' as const,
        }
      : {
          lifecycle:
            descriptor.lifecycle?.({ outcome }) ??
            (deliveredOutcome && deliveredOutcome.status !== 'failed'
              ? resolveDebugLifecycle(deliveredOutcome)
              : undefined),
        }),
    delivery: {
      displayed:
        input.handlerError !== undefined
          ? false
          : deliveredOutcome && deliveredOutcome.status !== 'failed'
            ? (descriptor.displayed?.(deliveredOutcome) ??
              input.terminalEvent?.status !== 'persistence_failed')
            : false,
      persisted: input.persisted,
      ...(deliveryErrorPhase ? { errorPhase: deliveryErrorPhase } : {}),
    },
    ...(business !== undefined ? { business } : {}),
  });
};

/** 写入 Debug 时吞掉 writer 异常，保证诊断能力不影响业务交付。 */
const writeDebugRecord = async <TResult>(
  /** 当前任务的 Debug 描述和统一记录参数。 */
  input: AiTaskDebugRecordBuildInput<TResult>
): Promise<void> => {
  try {
    const record = buildDebugRecord(input);
    await (input.descriptor.write ?? writeAiTaskDebugFile)(record);
  } catch {
    // Debug 失败不能改变业务提交结果，也不能形成第二个业务错误。
  }
};

/** 创建幂等的 after-commit Debug 注册器，防止同一 Handler 重复写入。 */
export const createAiTaskDebugRegistration = <TResult>(input: {
  /** 当前终态交付对象；持有唯一提交闸门。 */
  delivery: AiTaskBusinessDelivery<TResult>;
  /** 当前任务的公共 Debug 描述。 */
  descriptor: AiTaskDebugDescriptor<TResult>;
}): ((handlerError?: unknown) => void) => {
  let registered = false;
  return (handlerError?: unknown): void => {
    if (registered) return;
    registered = true;
    input.delivery.registerAfterCommit(completion =>
      writeDebugRecord({
        descriptor: input.descriptor,
        outcome: input.delivery.outcome,
        ...(handlerError !== undefined ? { handlerError } : {}),
        persisted: completion.committed,
        ...(completion.terminalEvent
          ? { terminalEvent: completion.terminalEvent }
          : {}),
        tokenTelemetry: input.delivery.telemetry?.snapshot ?? undefined,
      })
    );
  };
};

/** 为已经存在的交付对象注册一次公共 Debug after-commit 回调。 */
export const registerAiTaskDebugAfterCommit = <TResult>(
  /** 当前终态交付对象。 */
  delivery: AiTaskBusinessDelivery<TResult>,
  /** 当前任务的公共 Debug 描述。 */
  descriptor: AiTaskDebugDescriptor<TResult>
): void => {
  createAiTaskDebugRegistration({ delivery, descriptor })();
};

/** 把业务 Handler 包装为统一 Debug 终态适配器。 */
export const createAiTaskDebugHandler = <TResult, THandled>(input: {
  /** 业务领域 Handler；只处理结果和业务提交。 */
  handler: AiTaskBusinessResultHandler<TResult, THandled>;
  /** 当前任务的公共 Debug 描述。 */
  debug: AiTaskDebugDescriptor<TResult>;
}): AiTaskBusinessResultHandler<TResult, THandled> => ({
  handle: async delivery => {
    const register = createAiTaskDebugRegistration({
      delivery,
      descriptor: input.debug,
    });
    try {
      const handled = await input.handler.handle(delivery);
      register();
      return handled;
    } catch (error) {
      register(error);
      throw error;
    }
  },
});

/** 为未进入业务 Handler 的 discarded 请求写入唯一公共 Debug。 */
export const writeAiTaskDebugForDiscarded = async <TResult>(
  /** 当前任务的公共 Debug 描述。 */
  descriptor: AiTaskDebugDescriptor<TResult>,
  /** 公共生命周期确认的 discarded 终态。 */
  outcome: AiTaskDiscardedOutcome
): Promise<void> => {
  await writeDebugRecord({
    descriptor,
    outcome,
    persisted: false,
  });
};

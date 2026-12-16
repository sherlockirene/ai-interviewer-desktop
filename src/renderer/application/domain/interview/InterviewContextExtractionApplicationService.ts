// Application-layer interview-context extraction service.

import type {
  JobDescriptionExtractionResult,
  ResumeExtractionResult,
} from 'lib/ai/extraction';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import {
  createInterviewContextJobTaskSpec,
  createInterviewContextResumeTaskSpec,
} from 'lib/ai/taskSpecs/interviewContextTaskSpecs';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
  AiRawResultDelta,
  AiRequestMeta,
} from 'lib/ai/types';
import type { AiTokenTelemetryUpdate } from 'preload/ai/request/aiTokenTelemetryStore';
import type {
  AiTaskBusinessAdapter,
  AiTaskBusinessDebugOptions,
  AiTaskBusinessDeliveryRequest,
  AiTaskBusinessFailureReport,
} from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskStreamDeliverySession } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import type { AiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';
import type { UnifiedAiTaskStreamEvent } from 'renderer/application/flows/ai/aiTaskStreamExecution';
import type { AiTaskUserFacingTerminalEvent } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import {
  cancelInterviewContextTask,
  createInterviewContextTaskAdapter,
} from 'renderer/application/runtime/factories/createInterviewContextTaskRuntime';

/**
 * File Size and Split Recommendation
 * 本文件已超过 300 行，并同时承担等待编排、流式适配和 Debug 写入。建议后续拆为
 * InterviewContextExtractionWaitService、InterviewContextExtractionStreamService
 * 与 InterviewContextExtractionDebug，继续由本文件导出当前公共入口。等待与流式路径
 * 的公共接线已经通过业务适配器收口；本文件只保留上下文领域状态机。
 */

export type InterviewContextExtractionPlan = {
  /** 本次提交的完整简历原文。 */
  resumeText: string;
  /** 本次提交的完整岗位原文。 */
  jobText: string;
  /** 当前面试会话 ID，用于取消和遥测作用域。 */
  sessionId?: string;
  /** 两个任务共用的兼容请求元数据。 */
  requestMeta?: AiRequestMeta;
  /** 简历任务独立的请求与计费遥测元数据。 */
  resumeRequestMeta?: AiRequestMeta;
  /** 岗位任务独立的请求与计费遥测元数据。 */
  jobRequestMeta?: AiRequestMeta;
};

export type InterviewContextExtractionDependencies = {
  /** 中文：为一次提取操作创建一个业务适配器；两个目标任务共享适配器但各自拥有请求作用域。 */
  createTaskAdapter: () => Pick<AiTaskBusinessAdapter, 'executeWaitTask'>;
};

export type InterviewContextExtractionOutcome = {
  /** 简历任务独立产生的有效结果。 */
  resumeResult?: ResumeExtractionResult;
  /** 岗位任务独立产生的有效结果。 */
  jobResult?: JobDescriptionExtractionResult;
  /** 简历任务独立产生的失败。 */
  resumeFailure?: unknown;
  /** 岗位任务独立产生的失败。 */
  jobFailure?: unknown;
};

export type InterviewContextResumeStreamPartial = {
  /** 当前累计收到的 Provider 原始文本。 */
  rawText: string;
  /** 已能解释出的简历预览。 */
  preview?: ResumeExtractionResult;
  /** 当前累计收到的推理文本。 */
  reasoning?: string;
};

export type InterviewContextJobStreamPartial = {
  /** 当前累计收到的 Provider 原始文本。 */
  rawText: string;
  /** 已能解释出的岗位预览。 */
  preview?: JobDescriptionExtractionResult;
  /** 当前累计收到的推理文本。 */
  reasoning?: string;
};

export type StartInterviewContextResumeExtractionStreamInput = {
  /** 待提取的完整简历原文。 */
  text: string;
  /** 当前面试会话 ID。 */
  sessionId?: string;
  /** 中文：当前上下文提取请求的稳定编号，用于页面快照精确绑定。 */
  requestId?: number;
  /** 中文：页面快照使用的提取目标，例如 resume。 */
  presentationTarget?: string;
  /** 请求取消与遥测元数据。 */
  requestMeta?: AiRequestMeta;
  /** 接收流式累计文本与推理信息。 */
  onPartial?: (partial: InterviewContextResumeStreamPartial) => void;
  /** 接收 TaskSpec 已解释的最终简历结果。 */
  onDone?: (
    result: ResumeExtractionResult,
    /** 中文：当前终态对应的唯一业务交付对象，业务须 commit 或由公共层 discard。 */
    delivery: AiTaskBusinessDelivery<ResumeExtractionResult>
  ) => void | Promise<void>;
  /** 接收统一错误与可选部分结果。 */
  onError?: (
    error: unknown,
    partial?: InterviewContextResumeStreamPartial,
    /** 已由当前 Resume TaskSpec 解释的可恢复结果。 */
    recoveredResult?: ResumeExtractionResult,
    /** 中文：当前失败/partial 终态对应的唯一业务交付对象。 */
    delivery?: AiTaskBusinessDelivery<ResumeExtractionResult>
  ) => void | Promise<void>;
  /** 接收公共请求生命周期，用于延迟 UI 和异步持久化提交闸门。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 接收最终 token 遥测更新。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 接收公共流式页面交付统计；只在请求终态回调一次。 */
  onStreamDeliveryStats?: (stats: AiStreamDeliveryStats) => void;
};

export type StartInterviewContextJobExtractionStreamInput = {
  /** 待提取的完整岗位原文。 */
  text: string;
  /** 当前面试会话 ID。 */
  sessionId?: string;
  /** 中文：当前上下文提取请求的稳定编号，用于页面快照精确绑定。 */
  requestId?: number;
  /** 中文：页面快照使用的提取目标，例如 job。 */
  presentationTarget?: string;
  /** 请求取消与遥测元数据。 */
  requestMeta?: AiRequestMeta;
  /** 接收流式累计文本与推理信息。 */
  onPartial?: (partial: InterviewContextJobStreamPartial) => void;
  /** 接收 TaskSpec 已解释的最终岗位结果。 */
  onDone?: (
    result: JobDescriptionExtractionResult,
    /** 中文：当前终态对应的唯一业务交付对象，业务须 commit 或由公共层 discard。 */
    delivery: AiTaskBusinessDelivery<JobDescriptionExtractionResult>
  ) => void | Promise<void>;
  /** 接收统一错误与可选部分结果。 */
  onError?: (
    error: unknown,
    partial?: InterviewContextJobStreamPartial,
    /** 已由当前 Job TaskSpec 解释的可恢复结果。 */
    recoveredResult?: JobDescriptionExtractionResult,
    /** 中文：当前失败/partial 终态对应的唯一业务交付对象。 */
    delivery?: AiTaskBusinessDelivery<JobDescriptionExtractionResult>
  ) => void | Promise<void>;
  /** 接收公共请求生命周期，用于延迟 UI 和异步持久化提交闸门。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 接收最终 token 遥测更新。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 接收公共流式页面交付统计；只在请求终态回调一次。 */
  onStreamDeliveryStats?: (stats: AiStreamDeliveryStats) => void;
};

/** 结果或解释错误中携带的质量信息最小形状。 */
type InterviewContextQualitySource = Pick<
  ResumeExtractionResult,
  'quality' | 'qualityDiagnostics'
>;

/** 从成功结果或解释错误读取质量信息。 */
const readInterviewContextQualitySource = (
  /** 成功结果或带质量属性的解释错误。 */ value: unknown
): InterviewContextQualitySource | undefined => {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  return value as InterviewContextQualitySource;
};

/** 删除只供 Debug 使用的内部字段，形成交给会话业务层的结果。 */
const toInterviewContextBusinessResult = <
  TResult extends ResumeExtractionResult | JobDescriptionExtractionResult,
>(
  /** TaskSpec 解释后的内部结果。 */ result: TResult
): TResult => {
  const { qualityDiagnostics: _qualityDiagnostics, ...businessResult } = result;
  return businessResult as TResult;
};

/** 让上下文业务 Handler 通过统一交付执行器消费一次任务终态。 */
const deliverContextOutcome = async <TTaskInput, TResult>(input: {
  /** 当前上下文任务的业务适配器。 */
  adapter: Pick<AiTaskBusinessAdapter, 'executeWaitTask'>;
  /** 当前上下文任务的 TaskSpec 与业务输入。 */
  request: AiTaskBusinessDeliveryRequest<TTaskInput, TResult>;
  /** 当前任务的领域 Debug 补充；公共字段由业务适配器绑定。 */
  debug?: AiTaskBusinessDebugOptions<TResult>;
}): Promise<{ result?: TResult; failure?: unknown }> => {
  try {
    return await input.adapter.executeWaitTask({
      ...input.request,
      ...(input.debug ? { debug: input.debug } : {}),
      handler: {
        handle: delivery => {
          if (delivery.outcome.status === 'failed') {
            return { failure: delivery.outcome.error };
          }
          return {
            result: delivery.outcome.result,
            ...(delivery.outcome.cause !== undefined
              ? { failure: delivery.outcome.cause }
              : {}),
          };
        },
      },
      onDiscarded: () => ({
        failure: new Error('interview_context_delivery_discarded'),
      }),
    });
  } catch (failure) {
    return { failure };
  }
};

/** 创建上下文任务的领域 Debug 投影；公共字段仍由交付层统一生成。 */
const createInterviewContextDebugDescriptor = <
  TResult extends ResumeExtractionResult | JobDescriptionExtractionResult,
>(input: {
  /** 当前上下文 TaskSpec；只提供稳定任务身份和契约版本。 */
  spec: Pick<
    AiTaskSpec<never, never, never, TResult>,
    'taskType' | 'promptContractVersion'
  >;
  /** Debug 中要记录的业务输入文本。 */
  rawInput: () => string;
  /** 获取没有完整结果时的累计原始文本。 */
  rawOutput?: () => string | undefined;
  /** 获取没有完整结果时的累计 reasoning。 */
  reasoning?: () => string | undefined;
  /** failed 终态优先使用的解释错误质量来源。 */
  qualitySource?: () => unknown;
}): AiTaskBusinessDebugOptions<TResult> => ({
  rawInput: input.rawInput,
  rawOutput: input.rawOutput,
  reasoning: input.reasoning,
  result: ({ outcome }) =>
    outcome.status === 'failed' || outcome.status === 'discarded'
      ? undefined
      : toInterviewContextBusinessResult(outcome.result),
  quality: ({ outcome }) => {
    const source = readInterviewContextQualitySource(
      outcome.status === 'failed'
        ? (input.qualitySource?.() ?? outcome.error)
        : outcome.status === 'discarded'
          ? undefined
          : outcome.result
    );
    return source?.quality;
  },
  qualityDiagnostics: ({ outcome }) => {
    const source = readInterviewContextQualitySource(
      outcome.status === 'failed'
        ? (input.qualitySource?.() ?? outcome.error)
        : outcome.status === 'discarded'
          ? undefined
          : outcome.result
    );
    return source?.qualityDiagnostics;
  },
});

/**
 * Executes two side-specific extraction requests for the current session draft.
 */
export const executeInterviewContextExtraction = async (
  plan: InterviewContextExtractionPlan,
  dependencies: InterviewContextExtractionDependencies
): Promise<InterviewContextExtractionOutcome> => {
  if (!plan.resumeText.trim() || !plan.jobText.trim()) {
    return {};
  }

  const resumeSpec = createInterviewContextResumeTaskSpec();
  const jobSpec = createInterviewContextJobTaskSpec();
  const resumeDebug = createInterviewContextDebugDescriptor({
    spec: resumeSpec,
    rawInput: () => plan.resumeText,
  });
  const jobDebug = createInterviewContextDebugDescriptor({
    spec: jobSpec,
    rawInput: () => plan.jobText,
  });
  /** 中文：一次提取操作只组装一次公共运行时；并发目标通过请求作用域隔离。 */
  const adapter = dependencies.createTaskAdapter();

  const [resumeTask, jobTask] = await Promise.allSettled([
    deliverContextOutcome({
      adapter,
      debug: resumeDebug,
      request: {
        spec: resumeSpec,
        sessionId: plan.sessionId,
        presentationTarget: 'resume',
        input: {
          text: plan.resumeText,
          sessionId: plan.sessionId,
          requestMeta: plan.resumeRequestMeta ?? plan.requestMeta,
        },
        taskResourcePolicy: { latencyClass: 'background' },
      },
    }),
    deliverContextOutcome({
      adapter,
      debug: jobDebug,
      request: {
        spec: jobSpec,
        sessionId: plan.sessionId,
        presentationTarget: 'job',
        input: {
          text: plan.jobText,
          sessionId: plan.sessionId,
          requestMeta: plan.jobRequestMeta ?? plan.requestMeta,
        },
        taskResourcePolicy: { latencyClass: 'background' },
      },
    }),
  ]);

  const resumeDelivery =
    resumeTask.status === 'fulfilled' ? resumeTask.value : {};
  const jobDelivery = jobTask.status === 'fulfilled' ? jobTask.value : {};
  const internalResumeResult = resumeDelivery.result;
  const internalJobResult = jobDelivery.result;
  const resumeFailure =
    resumeTask.status === 'rejected'
      ? resumeTask.reason
      : resumeDelivery.failure;
  const jobFailure =
    jobTask.status === 'rejected' ? jobTask.reason : jobDelivery.failure;
  const resumeResult = internalResumeResult
    ? toInterviewContextBusinessResult(internalResumeResult)
    : undefined;
  const jobResult = internalJobResult
    ? toInterviewContextBusinessResult(internalJobResult)
    : undefined;

  return {
    ...(resumeResult ? { resumeResult } : {}),
    ...(jobResult ? { jobResult } : {}),
    ...(resumeFailure ? { resumeFailure } : {}),
    ...(jobFailure ? { jobFailure } : {}),
  };
};

/**
 * Requests interview-context extraction through the active AI provider.
 */
export const requestInterviewContextExtraction = (
  plan: InterviewContextExtractionPlan
): Promise<InterviewContextExtractionOutcome> =>
  executeInterviewContextExtraction(plan, {
    createTaskAdapter: createInterviewContextTaskAdapter,
  });

/** 中文：上下文流尚未形成 Delivery 时，统一报告一次准备或启动失败。 */
export const reportInterviewContextExtractionFailure = (
  /** 中文：当前上下文请求的稳定任务和页面作用域。 */
  failure: AiTaskBusinessFailureReport
): AiTaskUserFacingTerminalEvent | undefined =>
  createInterviewContextTaskAdapter().reportFailure(failure);

type InterviewContextStreamTaskInput = {
  /** 待解析的完整简历或岗位原文。 */
  text: string;
  /** 当前面试会话 ID，仅用于取消和遥测作用域。 */
  sessionId?: string;
  /** 中文：当前上下文提取请求的稳定编号。 */
  requestId?: number;
  /** 中文：页面快照使用的提取目标。 */
  presentationTarget?: string;
  /** 上层已经生成的请求元数据。 */
  requestMeta?: AiRequestMeta;
};

const startInterviewContextExtractionStream = <
  TTaskInput extends InterviewContextStreamTaskInput,
  TResult extends ResumeExtractionResult | JobDescriptionExtractionResult,
  TPartial extends
    | InterviewContextResumeStreamPartial
    | InterviewContextJobStreamPartial,
>(input: {
  /** 当前上下文任务的 Prompt、Schema 和结果解释规格。 */
  spec: AiTaskSpec<
    TTaskInput,
    AiQuestionInput,
    AiProviderTransportResult,
    TResult
  >;
  /** 当前上下文流式任务的输入。 */
  taskInput: TTaskInput;
  /** 中文：当前上下文请求的稳定编号，用于页面快照作用域。 */
  requestId?: number;
  /** 中文：页面快照使用的提取目标。 */
  presentationTarget?: string;
  /** 接收原始文本和 reasoning 增量。 */
  onPartial?: (partial: TPartial) => void;
  /** 接收已经由 TaskSpec 解释的最终结果。 */
  onDone?: (
    result: TResult,
    /** 中文：当前终态对应的唯一业务交付对象。 */
    delivery: AiTaskBusinessDelivery<TResult>
  ) => void | Promise<void>;
  /** 把公共请求生命周期交给上下文展示和持久化边界。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 接收公共 Token 更新；计算和快照合并由 Preload 完成。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 接收公共流式页面交付统计；只在请求终态回调一次。 */
  onStreamDeliveryStats?: (stats: AiStreamDeliveryStats) => void;
  /** 接收统一流错误和当前 partial。 */
  onError?: (
    error: unknown,
    partial?: TPartial,
    /** 已由当前 TaskSpec 解释的可恢复结果。 */
    recoveredResult?: TResult,
    /** 中文：当前失败/partial 终态对应的唯一业务交付对象。 */
    delivery?: AiTaskBusinessDelivery<TResult>
  ) => void | Promise<void>;
}): AiTaskStreamDeliverySession<void> => {
  let partialRawText = '';
  let accumulatedReasoning = '';
  let latestPartial: TPartial | undefined;
  let latestInterpretError: unknown;
  /** 流式终态对应的错误，供统一业务 Handler 解释 failed/partial 结果。 */
  let terminalError: unknown = new Error('interview_context_stream_completed');
  const debug = createInterviewContextDebugDescriptor({
    spec: input.spec,
    rawInput: () => input.taskInput.text,
    rawOutput: () => partialRawText || undefined,
    reasoning: () => accumulatedReasoning || undefined,
    qualitySource: () => latestInterpretError,
  });

  return createInterviewContextTaskAdapter().executeStreamTask({
    input: input.taskInput,
    spec: input.spec,
    requestId: input.requestId,
    sessionId: input.taskInput.sessionId,
    presentationTarget: input.presentationTarget,
    taskResourcePolicy: { latencyClass: 'background' },
    onTokenTelemetryChange: input.onTokenTelemetryChange,
    onStreamDeliveryStats: input.onStreamDeliveryStats,
    onInterpretError: error => {
      latestInterpretError = error;
    },
    onStreamEvent: (event: UnifiedAiTaskStreamEvent<TResult>) => {
      if (event.type === 'text-delta') {
        const delta = event.delta as AiRawResultDelta;
        partialRawText += delta.text;
        if (delta.reasoning) {
          accumulatedReasoning = delta.reasoning.startsWith(
            accumulatedReasoning
          )
            ? delta.reasoning
            : accumulatedReasoning + delta.reasoning;
        }
        latestPartial = {
          rawText: partialRawText,
          reasoning: accumulatedReasoning || undefined,
        } as TPartial;
        input.onPartial?.(latestPartial);
        return;
      }

      if (event.type === 'error') {
        terminalError = event.error;
      }
    },
    onLifecycle: input.onLifecycle,
    debug,
    handler: {
      handle: async (delivery: AiTaskBusinessDelivery<TResult>) => {
        if (delivery.outcome.status === 'failed') {
          await input.onError?.(
            delivery.outcome.error,
            latestPartial,
            undefined,
            delivery
          );
        } else {
          const result = toInterviewContextBusinessResult(
            delivery.outcome.result
          );
          if (delivery.outcome.cause !== undefined) {
            await input.onError?.(
              terminalError,
              latestPartial,
              result,
              delivery
            );
          } else {
            await input.onDone?.(result, delivery);
          }
        }
      },
    },
    onDiscarded: async () => {
      // superseded 不进入业务 Handler；公共 Executor 已负责结束交付和 Debug 状态。
    },
  });
};

export const startInterviewContextResumeExtractionStream = (
  input: StartInterviewContextResumeExtractionStreamInput
) => {
  const spec = createInterviewContextResumeTaskSpec();
  return startInterviewContextExtractionStream({
    spec,
    taskInput: {
      text: input.text,
      sessionId: input.sessionId,
      requestMeta: input.requestMeta,
    },
    requestId: input.requestId,
    presentationTarget: input.presentationTarget ?? 'resume',
    onPartial: input.onPartial,
    onDone: input.onDone,
    onError: input.onError,
    onLifecycle: input.onLifecycle,
    onTokenTelemetryChange: input.onTokenTelemetryChange,
    onStreamDeliveryStats: input.onStreamDeliveryStats,
  });
};

export const startInterviewContextJobExtractionStream = (
  input: StartInterviewContextJobExtractionStreamInput
) => {
  const spec = createInterviewContextJobTaskSpec();
  return startInterviewContextExtractionStream({
    spec,
    taskInput: {
      text: input.text,
      sessionId: input.sessionId,
      requestMeta: input.requestMeta,
    },
    requestId: input.requestId,
    presentationTarget: input.presentationTarget ?? 'job',
    onPartial: input.onPartial,
    onDone: input.onDone,
    onError: input.onError,
    onLifecycle: input.onLifecycle,
    onTokenTelemetryChange: input.onTokenTelemetryChange,
    onStreamDeliveryStats: input.onStreamDeliveryStats,
  });
};

export const stopInterviewContextExtractionStream = (scopeKey: string) => {
  cancelInterviewContextTask(scopeKey);
};

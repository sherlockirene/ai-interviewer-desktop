import type { AiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
  AiRequestResourcePolicy,
  AiTaskFailureOrigin,
  AiTaskRequestContext,
  AiTaskType,
} from 'lib/ai/types';
import type { AiTaskPromptDiagnostics } from 'lib/debug/aiTaskDebug';
import type { AiTokenTelemetryUpdate } from 'preload/ai/request/aiTokenTelemetryStore';
import type { AiTaskRuntimeScope } from 'renderer/application/runtime/factories/createAiTaskRuntime';
import type {
  AiTaskInputPreparationRequest,
  UnifiedAiTaskRequestInput,
  UnifiedAiTaskStreamRequestInput,
} from './aiRequestExecution';
import type { AiTaskPreparationDeps } from './aiRequestFlowTypes';
import {
  type AiTaskBusinessDelivery,
  type AiTaskBusinessTelemetry,
  toAiTaskBusinessTelemetry,
} from './aiTaskBusinessDelivery';
import type { AiTaskDebugDescriptor } from './aiTaskDebugDelivery';
import type { AiTaskDeliveryExecutor } from './aiTaskDeliveryExecutor';
import type {
  AiTaskBusinessResultHandler,
  AiTaskStreamDeliverySession,
} from './aiTaskDeliveryTypes';
import type { AiTaskDiscardedOutcome } from './aiTaskOutcome';
import type { UnifiedAiTaskStreamEvent } from './aiTaskStreamExecution';
import type {
  AiTaskUserFacingNotificationContext,
  AiTaskUserFacingTerminalEvent,
} from './aiTaskUserFacingState';
import { createAiTaskPromptDiagnostics } from './createExtractionPromptDiagnostics';

/** 中文：运行时组合层注入的任务策略解析器；适配器不读取设置或选择 Provider。 */
export type AiTaskExecutionPolicyResolver = (input: {
  /** 中文：当前任务的稳定 TaskSpec 类型。 */
  taskType: AiTaskType;
  /** 中文：TaskSpec 声明的资源默认值。 */
  taskResourcePolicy?: AiRequestResourcePolicy;
}) => AiTaskExecutionPolicy;

/** 中文：业务层只提供领域 Debug 补充项，公共字段由适配层自动采集。 */
export type AiTaskBusinessDebugOptions<TResult> = Omit<
  AiTaskDebugDescriptor<TResult>,
  | 'taskType'
  | 'promptContractVersion'
  | 'rawInput'
  | 'rawResult'
  | 'promptDiagnostics'
  | 'streamDelivery'
> & {
  /** 中文：业务原始输入；缺省使用实际发送给 Provider 的 question。 */
  rawInput?: () => string;
};

/** 中文：Delivery 尚未创建时，业务向公共边界报告准备或启动失败。 */
export type AiTaskBusinessFailureReport = {
  /** 中文：失败所属的稳定 TaskSpec 类型。 */
  taskType: AiTaskType;
  /** 中文：本次请求的稳定编号；不依赖页面当前选中项。 */
  requestId: number | string;
  /** 中文：请求所属的面试会话，用于隔离并发终态。 */
  sessionId?: string;
  /** 中文：请求关联的卡片标识。 */
  cardId?: string;
  /** 中文：页面快照使用的任务目标。 */
  target?: string;
  /** 中文：当前错误发生的原始错误。 */
  error: unknown;
  /** 中文：调用边界确认的错误来源。 */
  fallbackOrigin: AiTaskFailureOrigin;
  /** 中文：公共执行链已经确定的 Provider、模型和请求上下文。 */
  requestContext?: Partial<AiTaskRequestContext>;
  /** 中文：公共终态通知需要的可选动作参数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
};

/** 中文：业务适配层创建公共输入准备和结果交付能力的最小依赖。 */
export type AiTaskBusinessAdapterFactoryInput = {
  /** 中文：按请求作用域执行一次输入准备，不发起 Provider 请求。 */
  prepareTaskInput: <TTaskInput>(
    /** 中文：当前请求合并后的会话、卡片和遥测作用域。 */
    scope: AiTaskRuntimeScope,
    /** 中文：当前任务的输入准备回调及请求身份。 */
    request: AiTaskInputPreparationRequest<TTaskInput>
  ) => Promise<TTaskInput>;
  /** 中文：按请求作用域创建一次独立的公共 Delivery Executor。 */
  createDeliveryExecutor: (
    scope?: AiTaskRuntimeScope
  ) => AiTaskDeliveryExecutor;
  /** 中文：由运行时组合层提供的任务资源策略解析器，不在业务适配器内读取设置。 */
  resolveTaskExecutionPolicy: AiTaskExecutionPolicyResolver;
  /** 中文：适配器默认绑定的会话、分组和卡片作用域。 */
  scope?: AiTaskRuntimeScope;
};

/** 中文：等待和流式任务共用的领域输入及公共观察参数。 */
type AiTaskBusinessRequestBase<TTaskInput, TResult> = {
  /** 中文：当前任务的 Prompt、Schema 和结果解释契约。 */
  spec: AiTaskSpec<
    TTaskInput,
    AiQuestionInput,
    AiProviderTransportResult,
    TResult
  >;
  /** 中文：当前请求的领域输入；等待型任务也可以改用 prepareInput。 */
  input?: TTaskInput;
  /** 中文：在公共请求边界内准备领域输入，不负责选择 Provider。 */
  prepareInput?: (
    deps: AiTaskPreparationDeps
  ) => TTaskInput | Promise<TTaskInput>;
  /** 中文：TaskSpec 声明的资源默认值，由公共适配器解析最终策略。 */
  taskResourcePolicy?: AiRequestResourcePolicy;
  /** 中文：请求级卡片作用域覆盖。 */
  cardId?: string;
  /** 中文：请求级稳定编号覆盖。 */
  requestId?: number;
  /** 中文：请求级 Token/计费分组覆盖。 */
  groupId?: string;
  /** 中文：请求所属的面试会话，用于页面快照隔离。 */
  sessionId?: string;
  /** 中文：页面快照使用的任务目标。 */
  presentationTarget?: string;
  /** 中文：接收公共层组装后的实际请求。 */
  onPreparedInput?: (preparedInput: AiQuestionInput) => void | Promise<void>;
  /** 中文：接收公共层拿到的原始 Provider 结果。 */
  onRawResult?: (result: AiProviderTransportResult) => void;
  /** 中文：接收公共生命周期。 */
  onLifecycle?: UnifiedAiTaskRequestInput<TTaskInput, TResult>['onLifecycle'];
  /** 中文：公共终态通知需要的可选动作参数；业务只提供数据。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
  /** 中文：接收公共页面交付统计，不参与页面状态或 Token 计算。 */
  onStreamDeliveryStats?: (stats: AiStreamDeliveryStats) => void;
  /** 中文：接收当前请求的公共 Token 更新，不参与计算。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 中文：领域 Debug 补充项；公共请求字段由适配器统一绑定。 */
  debug?: AiTaskBusinessDebugOptions<TResult>;
};

/** 中文：等待型任务交给业务 Handler 的适配参数。 */
export type AiTaskBusinessWaitRequest<TTaskInput, TResult, THandled> =
  AiTaskBusinessRequestBase<TTaskInput, TResult> & {
    /** 中文：接收唯一终态业务交付对象并负责领域提交。 */
    handler: AiTaskBusinessResultHandler<TResult, THandled>;
    /** 中文：公共层丢弃旧请求时的领域收口。 */
    onDiscarded?: (
      outcome: AiTaskDiscardedOutcome
    ) => THandled | Promise<THandled>;
  };

/** 中文：等待型任务直接取得唯一业务交付对象的适配参数。 */
export type AiTaskBusinessDeliveryRequest<TTaskInput, TResult> =
  AiTaskBusinessRequestBase<TTaskInput, TResult>;

/** 中文：流式任务的领域增量、终态 Handler 和公共观察参数。 */
export type AiTaskBusinessStreamRequest<TTaskInput, TResult, THandled> = Omit<
  AiTaskBusinessRequestBase<TTaskInput, TResult>,
  'input' | 'prepareInput'
> & {
  /** 中文：已经准备好的当前任务领域输入。 */
  input: TTaskInput;
  /** 中文：接收 TaskSpec 投影后的业务增量和终态事件。 */
  onStreamEvent?: (event: UnifiedAiTaskStreamEvent<TResult>) => void;
  /** 中文：接收任务解释错误。 */
  onInterpretError?: (error: unknown) => void;
  /** 中文：接收唯一终态业务交付对象并负责领域提交。 */
  handler: AiTaskBusinessResultHandler<TResult, THandled>;
  /** 中文：公共层丢弃旧请求时的领域收口。 */
  onDiscarded?: (
    outcome: AiTaskDiscardedOutcome
  ) => THandled | Promise<THandled>;
};

/** 中文：统一业务适配器，同时暴露等待和流式两种明确交付方式。 */
export type AiTaskBusinessAdapter = {
  /** 中文：在统一公共依赖边界内准备任务输入，不选择 Provider 或发请求。 */
  prepareTaskInput: <TTaskInput>(
    input: AiTaskInputPreparationRequest<TTaskInput>
  ) => Promise<TTaskInput>;
  /** 中文：解析策略后执行等待型任务并调用一次业务 Handler。 */
  executeWaitTask: <TTaskInput, TResult, THandled>(
    input: AiTaskBusinessWaitRequest<TTaskInput, TResult, THandled>
  ) => Promise<THandled>;
  /** 中文：解析策略后执行等待型任务，并明确把 Delivery 交给调用方管理。 */
  executeWaitTaskWithDelivery: <TTaskInput, TResult>(
    input: AiTaskBusinessDeliveryRequest<TTaskInput, TResult>
  ) => Promise<AiTaskBusinessDelivery<TResult>>;
  /** 中文：解析策略后启动流式任务并返回传输控制与终态完成 Promise。 */
  executeStreamTask: <TTaskInput, TResult, THandled>(
    input: AiTaskBusinessStreamRequest<TTaskInput, TResult, THandled>
  ) => AiTaskStreamDeliverySession<THandled>;
  /** 中文：在尚未创建 Delivery 的阶段发布一次公共失败终态。 */
  reportFailure: (
    /** 中文：当前准备或启动失败及其请求作用域。 */
    input: AiTaskBusinessFailureReport
  ) => AiTaskUserFacingTerminalEvent | undefined;
};

/** 中文：每个请求独立保存公共 Debug 和 Token 观察结果，禁止跨请求共享。 */
type AiTaskBusinessObservation<TResult> = {
  /** 中文：最近一次公共请求输入。 */
  preparedInput?: AiQuestionInput;
  /** 中文：最近一次原始 Provider 结果。 */
  rawResult?: AiProviderTransportResult;
  /** 中文：公共 Prompt 安全诊断。 */
  promptDiagnostics?: AiTaskPromptDiagnostics;
  /** 中文：最近一次 Token 更新；终态交付只读取这一份快照。 */
  telemetry?: AiTaskBusinessTelemetry;
  /** 中文：请求终态时记录公共原始增量与页面交付快照数量。 */
  streamDelivery?: AiStreamDeliveryStats;
};

/** 中文：把默认作用域与请求级作用域合并，保持会话和并发隔离。 */
const mergeRuntimeScope = <TTaskInput, TResult>(
  /** 中文：适配器默认绑定的作用域。 */
  defaultScope: AiTaskRuntimeScope | undefined,
  /** 中文：当前请求可选的作用域覆盖。 */
  request: Pick<
    AiTaskBusinessRequestBase<TTaskInput, TResult>,
    'cardId' | 'groupId' | 'requestId' | 'sessionId' | 'presentationTarget'
  >
): AiTaskRuntimeScope => ({
  ...defaultScope,
  ...(request.cardId !== undefined ? { cardId: request.cardId } : {}),
  ...(request.groupId !== undefined ? { groupId: request.groupId } : {}),
  ...(request.sessionId !== undefined ? { sessionId: request.sessionId } : {}),
  ...(request.presentationTarget !== undefined
    ? { target: request.presentationTarget }
    : {}),
});

/** 中文：为一次业务请求生成公共 Request Input、Debug 和 Token 观察闭包。 */
const createRequestBinding = <TTaskInput, TResult>(input: {
  /** 中文：当前业务任务的公共请求参数。 */
  request: AiTaskBusinessRequestBase<TTaskInput, TResult>;
  /** 中文：当前适配器的默认作用域。 */
  defaultScope?: AiTaskRuntimeScope;
  /** 中文：当前运行时提供的任务资源策略解析器。 */
  resolveTaskExecutionPolicy: AiTaskExecutionPolicyResolver;
}) => {
  const policy = input.resolveTaskExecutionPolicy({
    taskType: input.request.spec.taskType,
    taskResourcePolicy: input.request.taskResourcePolicy,
  });
  const observation: AiTaskBusinessObservation<TResult> = {};

  const onPreparedInput = async (
    /** 中文：公共预算合并后实际发送给 Provider 的请求。 */
    preparedInput: AiQuestionInput
  ): Promise<void> => {
    observation.preparedInput = preparedInput;
    const callback = input.request.onPreparedInput?.(preparedInput);
    observation.promptDiagnostics = await createAiTaskPromptDiagnostics({
      taskType: input.request.spec.taskType,
      prepared: preparedInput,
      executionPolicy: policy,
      promptContractVersion: input.request.spec.promptContractVersion,
    });
    await callback;
  };

  const onRawResult = (result: AiProviderTransportResult): void => {
    observation.rawResult = result;
    input.request.onRawResult?.(result);
  };

  const onTokenTelemetryChange = (update: AiTokenTelemetryUpdate): void => {
    observation.telemetry = toAiTaskBusinessTelemetry(update);
    try {
      input.request.onTokenTelemetryChange?.(update);
    } catch {
      // 中文：业务 Token 观察回调异常不得影响 Provider 请求和结果交付。
    }
  };

  const onStreamDeliveryStats = (stats: AiStreamDeliveryStats): void => {
    observation.streamDelivery = stats;
    try {
      input.request.onStreamDeliveryStats?.(stats);
    } catch {
      // 中文：页面性能观测异常不得影响流式请求和终态交付。
    }
  };

  const { rawInput, rawOutput, reasoning, ...debugExtensions } =
    input.request.debug ?? {};
  const mergedScope = mergeRuntimeScope(input.defaultScope, input.request);
  const debug: AiTaskDebugDescriptor<TResult> = {
    ...debugExtensions,
    taskType: input.request.spec.taskType,
    promptContractVersion: input.request.spec.promptContractVersion,
    rawInput: rawInput ?? (() => observation.preparedInput?.question ?? ''),
    rawResult: () => observation.rawResult,
    promptDiagnostics: () => observation.promptDiagnostics,
    streamDelivery: () => observation.streamDelivery,
    ...(rawOutput ? { rawOutput } : {}),
    ...(reasoning ? { reasoning } : {}),
  };

  const request = {
    ...(input.request.input !== undefined
      ? { input: input.request.input }
      : {}),
    ...(input.request.prepareInput
      ? { prepareInput: input.request.prepareInput }
      : {}),
    spec: input.request.spec,
    ...(mergedScope.cardId !== undefined ? { cardId: mergedScope.cardId } : {}),
    ...(input.request.requestId !== undefined
      ? { requestId: input.request.requestId }
      : {}),
    ...(mergedScope.groupId !== undefined
      ? { groupId: mergedScope.groupId }
      : {}),
    ...(mergedScope.sessionId !== undefined
      ? { sessionId: mergedScope.sessionId }
      : {}),
    ...(mergedScope.target !== undefined
      ? { presentationTarget: mergedScope.target }
      : {}),
    ...(input.request.notificationContext
      ? { notificationContext: input.request.notificationContext }
      : {}),
    resourcePolicy: policy.resourcePolicy,
    ...(policy.selectionSnapshot
      ? { selectionSnapshot: policy.selectionSnapshot }
      : {}),
    onPreparedInput,
    onRawResult,
    onLifecycle: input.request.onLifecycle,
    onTokenTelemetryChange,
    onStreamDeliveryStats,
  };

  return {
    request,
    debug,
    resolveTelemetry: () => observation.telemetry,
    scope: mergedScope,
  };
};

/** 创建一次业务域复用的公共 AI 任务适配器。 */
export const createAiTaskBusinessAdapter = (
  /** 中文：创建公共 Delivery Executor 的工厂及默认请求作用域。 */
  input: AiTaskBusinessAdapterFactoryInput
): AiTaskBusinessAdapter => {
  const createExecutor = <TTaskInput, TResult>(
    /** 中文：当前请求的领域输入和作用域覆盖。 */
    request: AiTaskBusinessRequestBase<TTaskInput, TResult>
  ): AiTaskDeliveryExecutor =>
    input.createDeliveryExecutor(mergeRuntimeScope(input.scope, request));

  const executeWaitTaskWithDelivery = async <TTaskInput, TResult>(
    /** 中文：当前请求需要由业务工作流延迟完成的交付参数。 */
    requestInput: AiTaskBusinessDeliveryRequest<TTaskInput, TResult>
  ): Promise<AiTaskBusinessDelivery<TResult>> => {
    const binding = createRequestBinding({
      request: requestInput,
      defaultScope: input.scope,
      resolveTaskExecutionPolicy: input.resolveTaskExecutionPolicy,
    });
    return createExecutor(requestInput).executeWaitTaskWithDelivery({
      request: binding.request as UnifiedAiTaskRequestInput<
        TTaskInput,
        TResult
      >,
      debug: binding.debug,
      resolveTelemetry: binding.resolveTelemetry,
    });
  };

  return {
    prepareTaskInput: <TTaskInput>(
      requestInput: AiTaskInputPreparationRequest<TTaskInput>
    ) => {
      const scope = mergeRuntimeScope(input.scope, requestInput);
      return input.prepareTaskInput(scope, {
        ...requestInput,
        ...(scope.cardId !== undefined ? { cardId: scope.cardId } : {}),
        ...(scope.groupId !== undefined ? { groupId: scope.groupId } : {}),
        ...(scope.sessionId !== undefined
          ? { sessionId: scope.sessionId }
          : {}),
      });
    },

    executeWaitTask: async <TTaskInput, TResult, THandled>(
      requestInput: AiTaskBusinessWaitRequest<TTaskInput, TResult, THandled>
    ) => {
      const binding = createRequestBinding({
        request: requestInput,
        defaultScope: input.scope,
        resolveTaskExecutionPolicy: input.resolveTaskExecutionPolicy,
      });
      return createExecutor(requestInput).executeWaitTask({
        request: binding.request as UnifiedAiTaskRequestInput<
          TTaskInput,
          TResult
        >,
        handler: requestInput.handler,
        onDiscarded: requestInput.onDiscarded,
        debug: binding.debug,
        resolveTelemetry: binding.resolveTelemetry,
      });
    },

    executeWaitTaskWithDelivery,

    executeStreamTask: <TTaskInput, TResult, THandled>(
      requestInput: AiTaskBusinessStreamRequest<TTaskInput, TResult, THandled>
    ) => {
      const binding = createRequestBinding({
        request: requestInput,
        defaultScope: input.scope,
        resolveTaskExecutionPolicy: input.resolveTaskExecutionPolicy,
      });
      return createExecutor(requestInput).executeStreamTask({
        request: {
          ...binding.request,
          /** 中文：保留业务层的原始增量观察，不参与公共 Token 计算。 */
          onStreamEvent: requestInput.onStreamEvent,
          /** 中文：把 TaskSpec 解释错误交给业务 Debug/状态层观察。 */
          onInterpretError: requestInput.onInterpretError,
        } as UnifiedAiTaskStreamRequestInput<TTaskInput, TResult>,
        handler: requestInput.handler,
        onDiscarded: requestInput.onDiscarded,
        debug: binding.debug,
        resolveTelemetry: binding.resolveTelemetry,
      });
    },

    reportFailure: (
      /** 中文：当前准备或启动失败及其请求作用域。 */
      failure: AiTaskBusinessFailureReport
    ) => {
      const scope = {
        ...(failure.sessionId !== undefined
          ? { sessionId: failure.sessionId }
          : input.scope?.sessionId !== undefined
            ? { sessionId: input.scope.sessionId }
            : {}),
        taskType: failure.taskType,
        ...(failure.target !== undefined
          ? { target: failure.target }
          : input.scope?.target !== undefined
            ? { target: input.scope.target }
            : {}),
        ...(failure.cardId !== undefined
          ? { cardId: failure.cardId }
          : input.scope?.cardId !== undefined
            ? { cardId: input.scope.cardId }
            : {}),
        requestId: String(failure.requestId),
      };
      const executor = input.createDeliveryExecutor({
        ...(input.scope?.groupId !== undefined
          ? { groupId: input.scope.groupId }
          : {}),
        ...(scope.sessionId !== undefined
          ? { sessionId: scope.sessionId }
          : {}),
        ...(scope.cardId !== undefined ? { cardId: scope.cardId } : {}),
        ...(scope.target !== undefined ? { target: scope.target } : {}),
      });
      return executor.reportFailure({
        scope,
        error: failure.error,
        fallbackOrigin: failure.fallbackOrigin,
        ...(failure.requestContext
          ? { requestContext: failure.requestContext }
          : {}),
        ...(failure.notificationContext
          ? { notificationContext: failure.notificationContext }
          : {}),
      });
    },
  };
};

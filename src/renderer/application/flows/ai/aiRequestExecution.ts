import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
// aiRequestExecution exposes the single renderer-side TaskRunner boundary.
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiProviderTransportResult, AiQuestionInput } from 'lib/ai/types';
import type { AiTokenTelemetryUpdate } from 'preload/ai/request/aiTokenTelemetryStore';
import type {
  AiRequestDeps,
  AiTaskPreparationDeps,
} from './aiRequestFlowTypes';
import type { AiTaskLifecycle } from './aiTaskLifecycle';
import type {
  AiTaskDiscardedOutcome,
  AiTaskExecutionOutcome,
} from './aiTaskOutcome';
import { createAiTaskLifecycleForUnpreparedInput } from './aiTaskRequestPreparation';
import {
  type AiTaskStreamExecutionSession,
  type UnifiedAiTaskStreamEvent,
  streamAiTaskWithDeps,
} from './aiTaskStreamExecution';
import type { AiTaskUserFacingNotificationContext } from './aiTaskUserFacingState';
import { executeAiTaskWithDepsOutcome } from './executeAiTask';

/** 只把输入准备需要的依赖交给任务回调，隔离 Provider 和 transport 控制。 */
const createTaskPreparationDeps = (
  /** 中文：统一编排器持有的完整窗口依赖。 */
  deps: AiRequestDeps
): AiTaskPreparationDeps => ({
  logger: deps.logger,
  getAiRequestTimeoutMs: deps.getAiRequestTimeoutMs,
  requestId: deps.requestId,
  ...(deps.cardId !== undefined ? { cardId: deps.cardId } : {}),
  ...(deps.groupId !== undefined ? { groupId: deps.groupId } : {}),
  ...(deps.sessionId !== undefined ? { sessionId: deps.sessionId } : {}),
  contextAssembler: deps.contextAssembler,
  memoryProvider: deps.memoryProvider,
  interviewCardRepository: deps.interviewCardRepository,
  getMemoryConfig: deps.getMemoryConfig,
  ...(deps.getSystemPrompt ? { getSystemPrompt: deps.getSystemPrompt } : {}),
  ...(deps.getInterviewContext
    ? { getInterviewContext: deps.getInterviewContext }
    : {}),
  ...(deps.onMemorySearchDegraded
    ? { onMemorySearchDegraded: deps.onMemorySearchDegraded }
    : {}),
  ...(deps.onShortTermMemoryDegraded
    ? { onShortTermMemoryDegraded: deps.onShortTermMemoryDegraded }
    : {}),
});

/**
 * 共享等待型任务入口的参数；任务差异只存在于 TaskSpec，不存在于执行分支。
 *
 * `input` 适合已经准备好的任务数据；需要复用窗口上下文装配的业务可以
 * 使用 `prepareInput`，但仍然会回到同一个 TaskRunner 和 transport 边界。
 */
export type UnifiedAiTaskRequestInput<TTaskInput, TResult> = {
  /** 当前业务任务的输入数据。 */
  input?: TTaskInput;
  /** 在共享请求依赖上准备任务输入；不能在这里选择 Provider 或响应契约。 */
  prepareInput?: (
    deps: AiTaskPreparationDeps
  ) => TTaskInput | Promise<TTaskInput>;
  /** 当前任务定义 Prompt 组装、Schema 和结果解释。 */
  spec: AiTaskSpec<
    TTaskInput,
    AiQuestionInput,
    AiProviderTransportResult,
    TResult
  >;
  /** 当前任务最终采用的资源策略。 */
  resourcePolicy?: import('lib/ai/types').AiRequestResourcePolicy;
  /** 中文：输入准备之前冻结的正式能力选择，不从新设置重选。 */
  selectionSnapshot?: import('lib/ai/types').AiRequestSelectionSnapshot;
  /** 请求级卡片覆盖，用于复用既有日志与取消作用域。 */
  cardId?: string;
  /** 请求级稳定编号；缺省使用编排器当前编号。 */
  requestId?: number;
  /** 请求级 Provider 计费/遥测分组。 */
  groupId?: string;
  /** 中文：请求所属的面试会话，用于页面快照隔离。 */
  sessionId?: string;
  /** 中文：页面快照使用的任务目标。 */
  presentationTarget?: string;
  /** 中文：公共终态通知需要的可选动作参数。 */
  notificationContext?: AiTaskUserFacingNotificationContext;
  /** 观察合并资源策略后的实际请求输入，用于 debug 诊断。 */
  onPreparedInput?: (preparedInput: AiQuestionInput) => void | Promise<void>;
  /** 观察未解析 transport 结果，用于 debug 与 Provider 元数据记录。 */
  onRawResult?: (result: AiProviderTransportResult) => void;
  /** 将等待型和流式任务共用的生命周期交给业务交付边界。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 中文：由公共 Delivery 内部启用，暂存等待型任务的页面终态。 */
  deferPresentationTerminal?: boolean;
  /** 中文：向公共 Delivery 交付唯一的等待型页面终态发布器。 */
  onPresentationFinalizer?: (
    /** 中文：业务交付完成后发布一次页面终态的回调。 */
    finalizer: import('./aiTaskPresentationStore').AiTaskPresentationFinalizer
  ) => void;
  /** 中文：只观察本次请求的公共 Token 更新，不参与 Token 计算。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
};

/** 任务输入准备请求；只负责收集上下文并组装业务输入，不发起 Provider 请求。 */
export type AiTaskInputPreparationRequest<TTaskInput> = {
  /** 中文：按本次请求绑定的身份和作用域准备任务输入。 */
  prepareInput: (
    deps: AiTaskPreparationDeps
  ) => TTaskInput | Promise<TTaskInput>;
  /** 中文：请求级稳定编号；缺省复用编排器默认编号。 */
  requestId?: number;
  /** 中文：请求关联的卡片标识。 */
  cardId?: string;
  /** 中文：请求关联的计费/遥测分组。 */
  groupId?: string;
  /** 中文：请求所属的面试会话，用于生成稳定的生命周期作用域。 */
  sessionId?: string;
};

/** 统一 TaskRunner 的流式请求参数；输入已经准备好，结果由 TaskSpec 解释。 */
export type UnifiedAiTaskStreamRequestInput<TTaskInput, TResult> = Omit<
  UnifiedAiTaskRequestInput<TTaskInput, TResult>,
  'input' | 'prepareInput'
> & {
  /** 当前流式任务的业务输入。 */
  input: TTaskInput;
  /** 接收 TaskSpec 投影后的增量和已解释的最终结果。 */
  onStreamEvent?: (event: UnifiedAiTaskStreamEvent<TResult>) => void;
  /** 将公共生命周期交给需要延迟提交保护的上层适配器。 */
  onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
  /** 观察归一化前的任务解释错误，仅供任务 Debug 使用。 */
  onInterpretError?: (error: unknown) => void;
  /** 中文：接收公共页面交付统计，不参与任务结果处理。 */
  onStreamDeliveryStats?: (stats: AiStreamDeliveryStats) => void;
  /** 公共生命周期丢弃旧请求时通知交付层完成收口，不进入业务流事件。 */
  onDiscarded?: (outcome: AiTaskDiscardedOutcome) => void;
  /** 中文：由公共 Delivery 入口启用，延迟唯一终态快照直到业务结果补齐。 */
  deferPresentationTerminal?: boolean;
  /** 中文：在 Provider 可能同步回调前，把唯一终态发布器交给公共 Delivery。 */
  onPresentationFinalizer?: (
    finalizer: import('./aiTaskPresentationStore').AiTaskPresentationFinalizer
  ) => void;
};

/**
 * Renderer 侧唯一 AI TaskRunner。
 *
 * 它只负责把任务规格接到公共执行核心，不区分 QA、extraction 或其他业务名称。
 */
export class UnifiedAiRequestOrchestrator {
  constructor(private readonly deps: AiRequestDeps) {}

  /** 生成一次请求绑定的完整依赖快照，等待与流式入口共用。 */
  private createTaskDeps(input: {
    /** 中文：请求级稳定编号；缺省使用编排器默认编号。 */
    requestId?: number;
    /** 中文：请求关联的卡片标识。 */
    cardId?: string;
    /** 中文：请求关联的计费/遥测分组。 */
    groupId?: string;
    /** 中文：请求所属的面试会话。 */
    sessionId?: string;
    /** 中文：页面快照使用的任务目标。 */
    presentationTarget?: string;
    /** 中文：本次请求的 Token 更新观察器。 */
    onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  }): AiRequestDeps {
    const onTokenTelemetryChange =
      this.deps.onTokenTelemetryChange || input.onTokenTelemetryChange
        ? (update: AiTokenTelemetryUpdate): void => {
            this.deps.onTokenTelemetryChange?.(update);
            input.onTokenTelemetryChange?.(update);
          }
        : undefined;
    return {
      ...this.deps,
      requestId: input.requestId ?? this.deps.requestId,
      cardId: input.cardId ?? this.deps.cardId,
      groupId: input.groupId ?? this.deps.groupId,
      sessionId: input.sessionId ?? this.deps.sessionId,
      presentationTarget:
        input.presentationTarget ?? this.deps.presentationTarget,
      ...(onTokenTelemetryChange ? { onTokenTelemetryChange } : {}),
    };
  }

  /**
   * 在统一 TaskRunner 内准备任务输入；只做上下文组装，不选择 transport 或 Provider。
   * 流式任务需要异步组装上下文时，先通过此入口完成准备，再进入 executeStreamTask。
   */
  public prepareTaskInput<TTaskInput>(
    /** 中文：当前任务的输入组装回调和请求身份。 */
    input: AiTaskInputPreparationRequest<TTaskInput>
  ): Promise<TTaskInput> {
    const taskDeps = this.createTaskDeps(input);
    return Promise.resolve(
      input.prepareInput(createTaskPreparationDeps(taskDeps))
    );
  }

  updateMemoryDeps(
    memoryProvider: AiRequestDeps['memoryProvider'],
    contextAssembler: AiRequestDeps['contextAssembler']
  ): void {
    this.deps.memoryProvider = memoryProvider;
    this.deps.contextAssembler = contextAssembler;
  }

  /**
   * 通过统一 TaskRunner 交付完整 Outcome；业务 Handler 应从这里接收终态。
   */
  public async executeWaitTask<TTaskInput, TResult>(
    /** 当前任务的 Prompt/Schema/解析规格与业务输入。 */
    input: UnifiedAiTaskRequestInput<TTaskInput, TResult>
  ): Promise<AiTaskExecutionOutcome<TResult>> {
    const taskDeps = this.createTaskDeps(input);
    let taskInput: TTaskInput | undefined;
    try {
      taskInput = input.prepareInput
        ? await input.prepareInput(createTaskPreparationDeps(taskDeps))
        : input.input;
    } catch (error) {
      const preparationLifecycle = createAiTaskLifecycleForUnpreparedInput({
        spec: input.spec,
        deps: taskDeps,
        rawInput: input.input,
      });
      input.onLifecycle?.(preparationLifecycle);
      return {
        status: 'failed',
        error,
        requestContext: {
          taskType: input.spec.taskType,
          scopeKey: preparationLifecycle.scopeKey,
        },
      };
    }
    if (taskInput === undefined) {
      const error = new Error('AI task input is required');
      const preparationLifecycle = createAiTaskLifecycleForUnpreparedInput({
        spec: input.spec,
        deps: taskDeps,
        rawInput: input.input,
      });
      input.onLifecycle?.(preparationLifecycle);
      return {
        status: 'failed',
        error,
        requestContext: {
          taskType: input.spec.taskType,
          scopeKey: preparationLifecycle.scopeKey,
        },
      };
    }
    return executeAiTaskWithDepsOutcome({
      deps: taskDeps,
      spec: input.spec,
      input: taskInput,
      resourcePolicy: input.resourcePolicy,
      selectionSnapshot: input.selectionSnapshot,
      onLifecycle: input.onLifecycle,
      onPreparedInput: input.onPreparedInput,
      onRawResult: input.onRawResult,
      deferPresentationTerminal: input.deferPresentationTerminal,
      onPresentationFinalizer: input.onPresentationFinalizer,
    });
  }

  /**
   * 启动一个统一任务流；流式与等待请求共享 TaskSpec、超时、取消和解释链。
   */
  public executeStreamTask<TTaskInput, TResult>(
    /** 当前流式任务的 Prompt/Schema/解析规格与业务输入。 */
    input: UnifiedAiTaskStreamRequestInput<TTaskInput, TResult>
  ): AiTaskStreamExecutionSession<TResult> {
    const taskDeps = this.createTaskDeps(input);
    return streamAiTaskWithDeps({
      deps: taskDeps,
      spec: input.spec,
      input: input.input,
      resourcePolicy: input.resourcePolicy,
      selectionSnapshot: input.selectionSnapshot,
      notificationContext: input.notificationContext,
      onStreamEvent: input.onStreamEvent,
      onLifecycle: input.onLifecycle,
      onPreparedInput: input.onPreparedInput,
      onRawResult: input.onRawResult,
      onInterpretError: input.onInterpretError,
      onStreamDeliveryStats: input.onStreamDeliveryStats,
      onDiscarded: input.onDiscarded,
      deferPresentationTerminal: input.deferPresentationTerminal,
      onPresentationFinalizer: input.onPresentationFinalizer,
    });
  }
}

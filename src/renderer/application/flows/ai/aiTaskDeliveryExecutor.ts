import { annotateAiTaskDeliveryFailure } from 'lib/ai/aiTaskFailure';

import type {
  UnifiedAiTaskRequestInput,
  UnifiedAiTaskStreamRequestInput,
} from './aiRequestExecution';
import {
  type AiTaskBusinessDelivery,
  type AiTaskBusinessTelemetry,
  createAiTaskBusinessDelivery,
} from './aiTaskBusinessDelivery';
import {
  type AiTaskDebugDescriptor,
  createAiTaskDebugHandler,
  registerAiTaskDebugAfterCommit,
  writeAiTaskDebugForDiscarded,
} from './aiTaskDebugDelivery';
import type {
  AiTaskBusinessDeliveryRequest,
  AiTaskBusinessResultHandler,
  AiTaskBusinessStreamDeliveryRequest,
  AiTaskDeliveryExecutionPort,
  AiTaskStreamDeliverySession,
  AiTaskTaskDeliveryRequest,
} from './aiTaskDeliveryTypes';
import type { AiTaskLifecycle } from './aiTaskLifecycle';
import type {
  AiTaskDeliveryContext,
  AiTaskExecutionOutcome,
  AiTaskOutcome,
} from './aiTaskOutcome';
import {
  AiTaskDiscardedError,
  createAiTaskDeliveryContext,
  createAiTaskDiscardedOutcome,
  createAiTaskFailedOutcome,
} from './aiTaskOutcome';
import type {
  AiTaskPresentationFinalizer,
  AiTaskPresentationScope,
} from './aiTaskPresentationStore';
import { createAiTaskStreamDeliveryLifecycle } from './aiTaskStreamDeliveryLifecycle';
import type { AiTaskStreamExecutionSession } from './aiTaskStreamExecution';
import {
  type AiTaskUserFacingStateRegistry,
  type AiTaskUserFacingTerminalEvent,
  type PublishAiTaskUserFacingFailureInput,
  getAiTaskUserFacingStateRegistry,
  publishAiTaskUserFacingFailure,
} from './aiTaskUserFacingState';

/** 统一管理一次任务交付过程中的生命周期和一次性交付上下文。 */
type AiTaskDeliveryContextState = {
  /** 记录 TaskRunner 创建的公共生命周期。 */
  setLifecycle: (lifecycle: AiTaskLifecycle) => void;
  /** 读取当前请求生命周期。 */
  getLifecycle: () => AiTaskLifecycle | undefined;
  /** 延迟创建并复用同一个业务提交上下文。 */
  getContext: () => AiTaskDeliveryContext;
};

/** 中文：读取公共 Token 快照失败时不影响业务结果交付。 */
const resolveDeliveryTelemetry = (
  /** 中文：当前请求的 Token 快照读取函数。 */
  resolver?: () => AiTaskBusinessTelemetry | undefined
): AiTaskBusinessTelemetry | undefined => {
  try {
    return resolver?.();
  } catch {
    return undefined;
  }
};

/** 创建等待型和流式交付共同使用的生命周期/提交状态容器。 */
const createAiTaskDeliveryContextState = (): AiTaskDeliveryContextState => {
  let lifecycle: AiTaskLifecycle | undefined;
  let deliveryContext: AiTaskDeliveryContext | undefined;

  return {
    setLifecycle: nextLifecycle => {
      lifecycle = nextLifecycle;
      if (!deliveryContext) {
        deliveryContext = createAiTaskDeliveryContext(lifecycle);
      }
    },
    getLifecycle: () => lifecycle,
    getContext: () => {
      if (!deliveryContext) {
        deliveryContext = createAiTaskDeliveryContext(lifecycle);
      }
      return deliveryContext;
    },
  };
};

/** 从 TaskRunner 请求参数构造业务交付复用的用户终态作用域。 */
const resolveDeliveryPresentationScope = <TTaskInput, TResult>(
  /** 中文：包含 TaskSpec 和请求身份的统一执行参数。 */
  request: UnifiedAiTaskRequestInput<TTaskInput, TResult>,
  /** 中文：TaskRunner 创建的生命周期；请求未显式编号时提供真实编号。 */
  lifecycle?: AiTaskLifecycle
): AiTaskPresentationScope | undefined => {
  const taskType = request.spec?.taskType;
  const requestId = request.requestId ?? lifecycle?.requestId;
  if (!taskType || requestId === undefined) return undefined;
  return {
    ...(request.sessionId ? { sessionId: request.sessionId } : {}),
    taskType,
    ...(request.presentationTarget
      ? { target: request.presentationTarget }
      : {}),
    ...(request.cardId ? { cardId: request.cardId } : {}),
    requestId: String(requestId),
  };
};

/** 中文：为等待和流式入口绑定同一个 Delivery 终态实现，避免业务层重复接线。 */
const createBoundBusinessDelivery = <TTaskInput, TResult>(input: {
  /** 中文：当前请求的统一任务参数，用于计算请求级页面作用域。 */
  request:
    | UnifiedAiTaskRequestInput<TTaskInput, TResult>
    | UnifiedAiTaskStreamRequestInput<TTaskInput, TResult>;
  /** 中文：已经由 TaskRunner 解释完成的普通业务终态。 */
  outcome: AiTaskOutcome<TResult>;
  /** 中文：当前请求唯一的生命周期和提交门禁上下文。 */
  context: AiTaskDeliveryContext;
  /** 中文：当前窗口的低频用户终态注册表。 */
  registry: AiTaskUserFacingStateRegistry;
  /** 中文：终态交付前读取的公共 Token 快照。 */
  telemetry?: AiTaskBusinessTelemetry;
  /** 中文：公共流终态发布回调；业务补齐结果后由 Delivery 触发一次。 */
  presentationFinalizer?: AiTaskPresentationFinalizer;
}): AiTaskBusinessDelivery<TResult> => {
  const presentationScope = resolveDeliveryPresentationScope(
    input.request,
    input.context.lifecycle
  );
  const delivery = createAiTaskBusinessDelivery({
    outcome: input.outcome,
    context: input.context,
    requestContext: input.outcome.requestContext,
    ...(presentationScope ? { presentationScope } : {}),
    ...(input.telemetry ? { telemetry: input.telemetry } : {}),
    ...(input.presentationFinalizer
      ? { presentationFinalizer: input.presentationFinalizer }
      : {}),
    /** 中文：公共 Delivery 直接持有低频终态依赖，业务层不再接线协调器。 */
    userFacing: {
      registry: input.registry,
      ...(input.request.notificationContext
        ? { notificationContext: input.request.notificationContext }
        : {}),
    },
  });
  return delivery;
};

/**
 * 统一 AI 任务结果交付边界。
 *
 * 它只收口执行结果到业务 Handler 的公共流程，不包含任何任务判断和业务写入。
 */
export class AiTaskDeliveryExecutor {
  constructor(
    /** 中文：统一 TaskRunner 的执行端口，负责请求生命周期和 TaskSpec 结果解释。 */
    private readonly execution: AiTaskDeliveryExecutionPort,
    /** 中文：公共活动注册表；用于让提前 discarded 的请求可靠退出运行态。 */
    private readonly userFacingStateRegistry: AiTaskUserFacingStateRegistry = getAiTaskUserFacingStateRegistry()
  ) {}

  /** 把未进入业务 Handler 的丢弃结果发布为静默公共终态。 */
  private publishDiscarded<TTaskInput, TResult>(
    /** 中文：包含稳定任务与页面作用域的统一请求。 */
    request: UnifiedAiTaskRequestInput<TTaskInput, TResult>,
    /** 中文：可选生命周期用于补足请求编号。 */
    lifecycle?: AiTaskLifecycle
  ): void {
    const scope = resolveDeliveryPresentationScope(request, lifecycle);
    if (!scope) return;
    this.userFacingStateRegistry.publish({
      scope,
      status: 'discarded',
      hasUsableResult: false,
      persistence: 'skipped',
      occurredAt: new Date().toISOString(),
    });
  }

  /** 请求在启动或执行边界同步失败时发布公共失败终态。 */
  private publishExecutionFailure<TTaskInput, TResult>(
    /** 中文：当前请求对应的统一任务请求。 */
    request: UnifiedAiTaskRequestInput<TTaskInput, TResult>,
    /** 中文：当前请求生命周期，用于补足真实请求编号。 */
    lifecycle: AiTaskLifecycle | undefined,
    /** 中文：启动或执行边界抛出的错误。 */
    error?: unknown
  ): void {
    const scope = resolveDeliveryPresentationScope(request, lifecycle);
    if (!scope) return;
    if (error === undefined) {
      this.publishDiscarded(request, lifecycle);
      return;
    }
    this.reportFailure({
      scope,
      error,
      fallbackOrigin: 'delivery',
      ...(request.notificationContext
        ? { notificationContext: request.notificationContext }
        : {}),
    });
  }

  /**
   * 在 Delivery 尚未创建时发布一次公共失败终态。
   *
   * 业务层只提供错误和请求作用域，注册表及幂等发布仍由公共执行器持有。
   */
  public reportFailure(
    /** 中文：准备或同步启动阶段捕获的失败及其完整请求作用域。 */
    input: Omit<PublishAiTaskUserFacingFailureInput, 'registry'>
  ): AiTaskUserFacingTerminalEvent | undefined {
    return publishAiTaskUserFacingFailure({
      ...input,
      registry: this.userFacingStateRegistry,
    });
  }

  /**
   * 执行一次任务并返回 Outcome 与唯一交付上下文；三种公开入口共用此收口。
   */
  private async executeOutcomeWithContext<TTaskInput, TResult>(
    /** 当前任务的统一执行参数。 */
    request: UnifiedAiTaskRequestInput<TTaskInput, TResult>
  ): Promise<{
    /** TaskRunner 已确认的完整、部分、失败或丢弃终态。 */
    outcome: AiTaskExecutionOutcome<TResult>;
    /** 与本次请求绑定的唯一业务提交上下文。 */
    context: AiTaskDeliveryContext;
    /** 中文：等待型任务暂存的页面终态发布器，由 Delivery 完成后调用。 */
    presentationFinalizer?: AiTaskPresentationFinalizer;
  }> {
    const state = createAiTaskDeliveryContextState();
    let presentationFinalizer: AiTaskPresentationFinalizer | undefined;
    let outcome: AiTaskExecutionOutcome<TResult>;
    try {
      outcome = await this.execution.executeWaitTask({
        ...request,
        /** 中文：等待型任务与流式任务统一由 Delivery 发布页面终态。 */
        deferPresentationTerminal: true,
        /** 中文：保存公共执行器创建的唯一等待型终态发布器。 */
        onPresentationFinalizer: finalizer => {
          presentationFinalizer = finalizer;
        },
        onLifecycle: nextLifecycle => {
          const scope = resolveDeliveryPresentationScope(
            request,
            nextLifecycle
          );
          if (scope) {
            this.userFacingStateRegistry.start(scope);
          }
          state.setLifecycle(nextLifecycle);
          request.onLifecycle?.(nextLifecycle);
        },
      });
    } catch (error) {
      /** 中文：执行端口异常也转为 failed Outcome，避免业务层回到裸异常路径。 */
      outcome = { status: 'failed', error };
    }

    if (outcome.status === 'discarded') {
      await state.getContext().completeCommit(false);
      presentationFinalizer?.();
      this.publishDiscarded(request, state.getLifecycle());
      return { outcome, context: state.getContext(), presentationFinalizer };
    }

    const lifecycle = state.getLifecycle();
    const discardReason = lifecycle?.discardReason();
    if (lifecycle && discardReason) {
      const discarded = createAiTaskDiscardedOutcome(lifecycle, discardReason);
      await state.getContext().completeCommit(false);
      presentationFinalizer?.();
      this.publishDiscarded(request, lifecycle);
      return {
        outcome: discarded,
        context: state.getContext(),
        presentationFinalizer,
      };
    }

    return { outcome, context: state.getContext(), presentationFinalizer };
  }

  /**
   * 统一把非 discarded 终态交给业务 Handler，并执行一次 complete/失败收口。
   * 等待和流式只负责提供输入与终态时机，不再各自复制提交门禁逻辑。
   */
  private async deliverOutcomeToHandler<TTaskInput, TResult, THandled>(input: {
    /** 中文：等待或流式任务的统一请求参数。 */
    request:
      | UnifiedAiTaskRequestInput<TTaskInput, TResult>
      | UnifiedAiTaskStreamRequestInput<TTaskInput, TResult>;
    /** 中文：已由 TaskRunner 确认的普通、部分或失败终态。 */
    outcome: AiTaskOutcome<TResult>;
    /** 中文：当前请求唯一的提交门禁上下文。 */
    context: AiTaskDeliveryContext;
    /** 中文：公共执行器暂存的页面终态发布器。 */
    presentationFinalizer?: AiTaskPresentationFinalizer;
    /** 中文：任务领域 Debug 扩展；公共层只负责调用。 */
    debug?: AiTaskDebugDescriptor<TResult>;
    /** 中文：读取本次请求最终 Token 快照的函数。 */
    resolveTelemetry?: () => AiTaskBusinessTelemetry | undefined;
    /** 中文：消费统一业务交付对象的领域 Handler。 */
    handler: AiTaskBusinessResultHandler<TResult, THandled>;
  }): Promise<THandled> {
    const delivery = createBoundBusinessDelivery({
      request: input.request,
      outcome: input.outcome,
      context: input.context,
      registry: this.userFacingStateRegistry,
      telemetry: resolveDeliveryTelemetry(input.resolveTelemetry),
      presentationFinalizer: input.presentationFinalizer,
    });
    const handler = input.debug
      ? createAiTaskDebugHandler({
          handler: input.handler,
          debug: input.debug,
        })
      : input.handler;
    try {
      const handled = await handler.handle(delivery);
      await delivery.complete();
      return handled;
    } catch (error) {
      try {
        await delivery.complete({
          failureOverride: { error, origin: 'delivery' },
        });
      } catch {
        // 业务异常优先保留；公共收口失败不能形成第二个未处理异常。
      }
      throw error;
    }
  }

  /** 执行等待型任务并把统一业务交付对象交给 Handler。 */
  public async executeWaitTask<TTaskInput, TResult, THandled>(
    /** 中文：当前等待型任务的执行参数和唯一业务交付 Handler。 */
    input: AiTaskBusinessDeliveryRequest<TTaskInput, TResult, THandled>
  ): Promise<THandled> {
    const { outcome, context, presentationFinalizer } =
      await this.executeOutcomeWithContext(input.request);

    if (outcome.status === 'discarded') {
      if (input.debug) {
        await writeAiTaskDebugForDiscarded(input.debug, outcome);
      }
      if (input.onDiscarded) {
        return input.onDiscarded(outcome);
      }
      throw new AiTaskDiscardedError(outcome);
    }

    return this.deliverOutcomeToHandler({
      request: input.request,
      outcome,
      context,
      presentationFinalizer,
      debug: input.debug,
      resolveTelemetry: input.resolveTelemetry,
      handler: input.handler,
    });
  }

  /**
   * 执行等待型任务并明确把唯一业务交付对象交给调用方管理。
   *
   * 只有确实需要延迟业务提交的工作流才应使用此入口；普通新任务优先使用
   * executeWaitTask，由公共执行器自动完成 complete/discard 收口。
   */
  public async executeWaitTaskWithDelivery<TTaskInput, TResult>(
    /** 中文：当前等待型任务的统一执行参数。 */
    input: AiTaskTaskDeliveryRequest<TTaskInput, TResult>
  ): Promise<AiTaskBusinessDelivery<TResult>> {
    const { outcome, context, presentationFinalizer } =
      await this.executeOutcomeWithContext(input.request);

    if (outcome.status === 'discarded') {
      if (input.debug) {
        await writeAiTaskDebugForDiscarded(input.debug, outcome);
      }
      throw new AiTaskDiscardedError(outcome);
    }

    const delivery = createBoundBusinessDelivery({
      request: input.request,
      outcome,
      context,
      registry: this.userFacingStateRegistry,
      telemetry: resolveDeliveryTelemetry(input.resolveTelemetry),
      presentationFinalizer,
    });
    if (input.debug) {
      registerAiTaskDebugAfterCommit(delivery, input.debug);
    }
    return delivery;
  }

  /** 启动流式业务任务，并等待终态 Handler 与最终业务收口完成。 */
  public executeStreamTask<TTaskInput, TResult, THandled>(
    /** 中文：当前流式任务的执行参数和唯一业务交付 Handler。 */
    input: AiTaskBusinessStreamDeliveryRequest<TTaskInput, TResult, THandled>
  ): AiTaskStreamDeliverySession<THandled> {
    const state = createAiTaskDeliveryContextState();
    const streamDeliveryLifecycle =
      createAiTaskStreamDeliveryLifecycle<THandled>();
    /** 中文：当前流请求的唯一终态 Presentation 发布器，由公共执行器持有。 */
    let presentationFinalizer: AiTaskPresentationFinalizer | undefined;

    const deliverTerminal = async (
      /** 中文：已由统一流执行器解释的任务终态。 */
      outcome: AiTaskExecutionOutcome<TResult>
    ): Promise<void> => {
      await streamDeliveryLifecycle.deliverTerminal(async () => {
        if (outcome.status === 'discarded') {
          await state.getContext().completeCommit(false);
          this.publishDiscarded(input.request, state.getLifecycle());
          if (input.debug) {
            await writeAiTaskDebugForDiscarded(input.debug, outcome);
          }
          presentationFinalizer?.();
          return input.onDiscarded
            ? await input.onDiscarded(outcome)
            : undefined;
        }

        const lifecycle = state.getLifecycle();
        const discardReason = lifecycle?.discardReason();
        if (lifecycle && discardReason) {
          await state.getContext().completeCommit(false);
          const discarded = {
            ...createAiTaskDiscardedOutcome(lifecycle, discardReason),
          };
          this.publishDiscarded(input.request, lifecycle);
          if (input.debug) {
            await writeAiTaskDebugForDiscarded(input.debug, discarded);
          }
          presentationFinalizer?.();
          return input.onDiscarded
            ? await input.onDiscarded(discarded)
            : undefined;
        }

        return this.deliverOutcomeToHandler({
          request: input.request,
          outcome,
          context: state.getContext(),
          presentationFinalizer,
          debug: input.debug,
          resolveTelemetry: input.resolveTelemetry,
          handler: input.handler,
        });
      });
    };

    let session: AiTaskStreamExecutionSession<unknown>;
    try {
      if (!this.execution.executeStreamTask) {
        throw annotateAiTaskDeliveryFailure(
          new Error('AI task stream execution is not available'),
          'handler'
        );
      }
      session = this.execution.executeStreamTask({
        ...input.request,
        onLifecycle: nextLifecycle => {
          const scope = resolveDeliveryPresentationScope(
            input.request,
            nextLifecycle
          );
          if (scope) {
            this.userFacingStateRegistry.start(scope);
          }
          state.setLifecycle(nextLifecycle);
          input.request.onLifecycle?.(nextLifecycle);
        },
        onStreamEvent: event => {
          input.request.onStreamEvent?.(event);
          if (event.type === 'done' || event.type === 'error') {
            void deliverTerminal(event.outcome);
          }
        },
        onDiscarded: outcome => {
          void deliverTerminal(outcome);
        },
        /** 中文：把流式终态交给 Delivery，避免执行器和 QA 各写一次页面结果。 */
        deferPresentationTerminal: true,
        /** 中文：在同步 Provider 回调前完成发布器绑定，避免结果先于 Delivery 到达。 */
        onPresentationFinalizer: finalizer => {
          presentationFinalizer = finalizer;
        },
      });
      presentationFinalizer = session.finalizePresentation;
    } catch (error) {
      // 中文：没有外部 Session 也交付同一个 failed Outcome，禁止绕过业务终态清理。
      void deliverTerminal(createAiTaskFailedOutcome(error));
      session = {
        cancelMode: 'hard',
        cancel: () => undefined,
        unsubscribe: () => undefined,
        finalizePresentation: () => undefined,
      };
    }
    const returnedSession: AiTaskStreamDeliverySession<THandled> = {
      cancelMode: session.cancelMode,
      cancel: session.cancel,
      unsubscribe: session.unsubscribe,
      session,
      completion: streamDeliveryLifecycle.completion,
    };
    return returnedSession;
  }
}

// Generic business execution scope; it does not own Provider or metering lifecycle.

/** 中文：通用 AI 业务编排作用域的依赖；不包含 Provider 协议和计费逻辑。 */
export type AiCapabilityExecutionScopeInput<
  TContext extends object,
  TOperation,
  TResult,
  TEvent,
> = {
  /** 中文：业务在入口冻结的执行身份；作用域只保存这份快照。 */
  context: TContext;
  /** 中文：可选的单次操作取消信号；由调用方从操作上下文取出。 */
  getOperationSignal?: (operation: TOperation) => AbortSignal | undefined;
  /** 中文：执行一项业务操作；真正的 Provider/计费请求由调用方继续委托公共入口。 */
  executeOperation?: (
    /** 中文：当前业务操作，不含作用域自动管理的取消信号。 */
    operation: TOperation,
    /** 中文：当前作用域的只读身份快照。 */
    context: Readonly<TContext>,
    /** 中文：作用域与单次操作合并后的取消信号。 */
    signal: AbortSignal
  ) => Promise<TResult>;
  /** 中文：把已投影的业务事件交给唯一业务事件出口。 */
  onEvent?: (event: TEvent, context: Readonly<TContext>) => void;
  /** 中文：业务层可选的事件投影；作用域不理解事件内容。 */
  projectEvent?: (event: TEvent) => TEvent;
  /** 中文：作用域取消时释放仍由业务持有的 Provider/输入资源。 */
  onCancel?: () => Promise<void> | void;
};

/** 中文：通用业务编排作用域；不产生 Provider 终态，也不执行计费收口。 */
export type AiCapabilityExecutionScope<
  TContext extends object,
  TOperation,
  TResult,
  TEvent,
> = {
  /** 中文：当前业务请求的不可变身份快照。 */
  context: Readonly<TContext>;
  /** 中文：执行一项操作并注入作用域取消信号。 */
  execute: (operation: TOperation) => Promise<TResult>;
  /** 中文：执行不需要统一操作输入的业务步骤并注入作用域取消信号。 */
  run: <TValue>(
    operation: (input: {
      /** 中文：当前业务作用域的身份快照。 */
      context: Readonly<TContext>;
      /** 中文：作用域取消时必须传递到底层任务。 */
      signal: AbortSignal;
    }) => Promise<TValue> | TValue
  ) => Promise<TValue>;
  /** 中文：向业务事件出口发布事件；作用域关闭后丢弃迟到事件。 */
  publish: (event: TEvent) => boolean;
  /** 中文：真正取消作用域，并释放业务持有的底层资源。 */
  cancel: () => Promise<void>;
  /** 中文：正常关闭作用域，不伪造取消事件或执行额外资源回调。 */
  close: () => void;
  /** 中文：判断作用域是否仍允许开始操作和交付事件。 */
  isActive: () => boolean;
};

const createAbortError = (): Error =>
  new DOMException('AI capability scope cancelled', 'AbortError') as Error;

const createMergedSignal = (
  /** 中文：业务作用域级取消信号。 */
  scopeSignal: AbortSignal,
  /** 中文：单次操作自己的可选取消信号。 */
  operationSignal: AbortSignal | undefined
): { signal: AbortSignal; dispose: () => void } => {
  const controller = new AbortController();
  const abort = () => controller.abort();

  if (scopeSignal.aborted || operationSignal?.aborted) {
    controller.abort();
  } else {
    scopeSignal.addEventListener('abort', abort, { once: true });
    operationSignal?.addEventListener('abort', abort, { once: true });
  }

  return {
    signal: controller.signal,
    dispose: () => {
      scopeSignal.removeEventListener('abort', abort);
      operationSignal?.removeEventListener('abort', abort);
    },
  };
};

const createAbortPromise = (
  /** 中文：作用域或单次操作取消信号。 */
  signal: AbortSignal
): { promise: Promise<never>; dispose: () => void } => {
  let rejectOnAbort: (() => void) | undefined;
  const promise = new Promise<never>((_, reject) => {
    rejectOnAbort = () => reject(createAbortError());
    if (signal.aborted) {
      rejectOnAbort();
      return;
    }
    signal.addEventListener('abort', rejectOnAbort, { once: true });
  });
  return {
    promise,
    dispose: () => {
      if (rejectOnAbort) {
        signal.removeEventListener('abort', rejectOnAbort);
      }
    },
  };
};

/** 创建不拥有 Provider/计费终态的通用 AI 业务编排作用域。 */
export const createAiCapabilityExecutionScope = <
  TContext extends object,
  TOperation = never,
  TResult = never,
  TEvent = never,
>(
  /** 中文：本次业务作用域的身份、操作执行和事件投影依赖。 */
  input: AiCapabilityExecutionScopeInput<TContext, TOperation, TResult, TEvent>
): AiCapabilityExecutionScope<TContext, TOperation, TResult, TEvent> => {
  const context = Object.freeze({ ...input.context }) as Readonly<TContext>;
  const controller = new AbortController();
  let active = true;
  let cancelPromise: Promise<void> | null = null;

  const execute = async (operation: TOperation): Promise<TResult> => {
    if (!active) {
      throw createAbortError();
    }
    if (!input.executeOperation) {
      throw new Error(
        'AI capability scope operation executor is not configured'
      );
    }
    const mergedSignal = createMergedSignal(
      controller.signal,
      input.getOperationSignal?.(operation)
    );
    const operationPromise = Promise.resolve().then(() => {
      if (!active) {
        throw createAbortError();
      }
      return input.executeOperation?.(
        operation,
        context,
        mergedSignal.signal
      ) as Promise<TResult>;
    });
    // 中文：取消竞速后仍消费底层迟到拒绝，避免未处理 Promise。
    void operationPromise.catch(() => undefined);
    const abortRace = createAbortPromise(mergedSignal.signal);
    void abortRace.promise.catch(() => undefined);
    try {
      return await Promise.race([operationPromise, abortRace.promise]);
    } finally {
      abortRace.dispose();
      mergedSignal.dispose();
    }
  };

  const run = async <TValue>(
    /** 中文：需要复用作用域身份和取消信号的业务步骤。 */
    operation: (input: {
      /** 中文：当前业务作用域身份。 */
      context: Readonly<TContext>;
      /** 中文：当前业务作用域取消信号。 */
      signal: AbortSignal;
    }) => Promise<TValue> | TValue
  ): Promise<TValue> => {
    if (!active) {
      throw createAbortError();
    }
    const operationPromise = Promise.resolve().then(() => {
      if (!active) {
        throw createAbortError();
      }
      return operation({ context, signal: controller.signal });
    });
    // 中文：作用域取消后仍消费业务步骤的迟到拒绝。
    void operationPromise.catch(() => undefined);
    const abortRace = createAbortPromise(controller.signal);
    void abortRace.promise.catch(() => undefined);
    try {
      return await Promise.race([operationPromise, abortRace.promise]);
    } finally {
      abortRace.dispose();
    }
  };

  return {
    context,
    execute,
    run,
    publish: event => {
      if (!active) {
        return false;
      }
      let projectedEvent = event;
      try {
        projectedEvent = input.projectEvent?.(event) ?? event;
        input.onEvent?.(projectedEvent, context);
      } catch {
        // 中文：业务投影或观察器异常不能改变作用域的取消状态。
      }
      return true;
    },
    cancel: () => {
      if (cancelPromise) {
        return cancelPromise;
      }
      cancelPromise = (async () => {
        if (!active) {
          return;
        }
        active = false;
        controller.abort();
        await input.onCancel?.();
      })();
      return cancelPromise;
    },
    close: () => {
      if (!active) {
        return;
      }
      active = false;
      controller.abort();
    },
    isActive: () => active,
  };
};

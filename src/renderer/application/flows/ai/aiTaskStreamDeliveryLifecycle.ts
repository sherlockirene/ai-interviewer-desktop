/** 中文：一次流式业务交付的终态门禁与完成状态。 */
export type AiTaskStreamDeliveryLifecycle<THandled> = {
  /** 中文：等待终态业务 Handler 与提交流程结束的唯一 Promise。 */
  readonly completion: Promise<THandled | undefined>;
  /** 中文：至多执行一次终态交付，并把成功或异常结算到 completion。 */
  deliverTerminal: (
    /** 中文：当前流式终态对应的业务交付工作。 */
    deliver: () => THandled | undefined | Promise<THandled | undefined>
  ) => Promise<void>;
};

/** 创建单个流式请求专属的终态门禁与 completion 所有者。 */
export const createAiTaskStreamDeliveryLifecycle = <
  THandled,
>(): AiTaskStreamDeliveryLifecycle<THandled> => {
  let terminalDelivered = false;
  let resolveCompletion: (value: THandled | undefined) => void = () =>
    undefined;
  let rejectCompletion: (error: unknown) => void = () => undefined;
  const completion = new Promise<THandled | undefined>((resolve, reject) => {
    resolveCompletion = resolve;
    rejectCompletion = reject;
  });

  // 中文：调用方可能不等待 completion；预先标记 rejection 已被观察，避免未处理 Promise。
  void completion.catch(() => undefined);

  return {
    completion,
    deliverTerminal: async deliver => {
      if (terminalDelivered) return;
      terminalDelivered = true;

      try {
        resolveCompletion(await deliver());
      } catch (error) {
        rejectCompletion(error);
      }
    },
  };
};

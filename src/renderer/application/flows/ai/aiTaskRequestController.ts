import type {
  AiTaskPresentationPhase,
  AiTaskPresentationRegistry,
  AiTaskPresentationScope,
  AiTaskPresentationSnapshot,
  AiTaskPresentationStore,
} from './aiTaskPresentationStore';
import type { AiTaskUserFacingTerminalEvent } from './aiTaskUserFacingState';

/** 中文：请求控制器与页面快照使用同一份完整请求作用域。 */
export type AiTaskRequestScope = AiTaskPresentationScope;

/** 中文：只保存请求身份和生命周期的通用状态，不保存任务结果正文。 */
export type AiTaskRequestState =
  | { status: 'idle' }
  | {
      /** 中文：当前请求的生命周期阶段。 */
      status: Exclude<AiTaskPresentationPhase, 'idle'>;
      /** 中文：控制器内部递增的本地请求代数。 */
      generation: number;
      /** 中文：当前请求所属的任务类型。 */
      taskType: string;
      /** 中文：当前请求的稳定编号。 */
      requestId: string;
      /** 中文：当前请求所属的会话。 */
      sessionId?: string;
      /** 中文：当前请求关联的目标。 */
      target?: string;
      /** 中文：当前请求关联的卡片。 */
      cardId?: string;
      /** 中文：提交给任务的原始问题；只用于生命周期和重试上下文。 */
      question: string;
      /** 中文：请求开始时绑定的输入图片引用。 */
      inputImages?: string[];
      /** 中文：失败终态的原始错误；成功和取消状态没有此字段。 */
      error?: unknown;
      /** 中文：结果已经展示但业务持久化失败时的标记。 */
      persistenceStatus?: 'failed';
    };

/** 中文：请求控制器生命周期变化的监听函数。 */
export type AiTaskRequestStateListener = (
  /** 中文：当前请求控制器的最新生命周期状态。 */
  state: AiTaskRequestState
) => void;

/** 中文：创建通用请求控制器时可注入的公共页面快照注册表。 */
export type AiTaskRequestControllerOptions = {
  /** 中文：按完整请求作用域管理页面快照；缺省使用窗口级注册表。 */
  registry: AiTaskPresentationRegistry;
};

/** 中文：启动一次 AI 请求时必须固定的请求身份和展示输入。 */
export type AiTaskRequestStartInput = {
  /** 中文：当前请求的完整作用域，包含 task/session/card/request 身份。 */
  scope: AiTaskRequestScope;
  /** 中文：用户提交的原始问题文本。 */
  question: string;
  /** 中文：当前请求携带的输入图片引用。 */
  inputImages?: string[];
};

/** 中文：按作用域字段比较请求身份，不依赖对象属性插入顺序。 */
const areRequestScopesEqual = (
  /** 中文：当前控制器绑定的请求作用域。 */
  left: AiTaskRequestScope,
  /** 中文：公共终态事件携带的请求作用域。 */
  right: AiTaskRequestScope
): boolean =>
  left.sessionId === right.sessionId &&
  left.taskType === right.taskType &&
  left.target === right.target &&
  left.cardId === right.cardId &&
  left.requestId === right.requestId;

/** 中文：通用请求控制器，负责生命周期和取消上下文，不负责解释或保存结果。 */
export class AiTaskRequestController {
  private readonly registry: AiTaskPresentationRegistry;
  private generationCounter = 0;
  private state: AiTaskRequestState = { status: 'idle' };
  private currentScope: AiTaskRequestScope | undefined;
  private presentationStore: AiTaskPresentationStore<unknown> | undefined;
  private releaseStoreSubscription: (() => void) | undefined;
  private readonly listeners = new Set<AiTaskRequestStateListener>();

  constructor(options: AiTaskRequestControllerOptions) {
    this.registry = options.registry;
  }

  /** 中文：读取当前请求的低频生命周期状态；不包含实时结果正文。 */
  public getState(): AiTaskRequestState {
    return this.state;
  }

  /** 中文：读取当前请求作用域；空闲时返回 undefined。 */
  public getCurrentPresentationScope(): AiTaskRequestScope | undefined {
    return this.currentScope;
  }

  /** 中文：读取当前请求编号；空闲时返回 undefined。 */
  public getCurrentRequestId(): string | undefined {
    return this.currentScope?.requestId;
  }

  /** 中文：读取当前请求所属会话；空闲时返回 undefined。 */
  public getCurrentSessionId(): string | undefined {
    return this.currentScope?.sessionId;
  }

  /** 中文：读取当前请求页面快照；正文和 TaskSpec 结果只从这里取得。 */
  public getPresentationSnapshot<TResult = unknown>():
    | AiTaskPresentationSnapshot<TResult>
    | undefined {
    return this.presentationStore?.getSnapshot() as
      | AiTaskPresentationSnapshot<TResult>
      | undefined;
  }

  /** 中文：读取当前有效请求中未受页面节流影响的原始正文。 */
  public getContextRawText(): string {
    return this.presentationStore?.getContextRawText() ?? '';
  }

  /** 中文：在同一请求作用域补充最终领域结果；不会创建第二个 Store。 */
  public publishPresentation<TResult = unknown>(
    /** 中文：当前请求的正文、阶段、Token 观测或 TaskSpec 结果更新。 */
    update: Omit<AiTaskPresentationSnapshot<TResult>, 'scope'>,
    /** 中文：可选的请求代数；提供后拒绝迟到的旧请求写入。 */
    generation?: number
  ): boolean {
    const store = this.presentationStore as
      | AiTaskPresentationStore<TResult>
      | undefined;
    const scope = this.currentScope;
    if (
      !store ||
      !scope ||
      this.state.status === 'idle' ||
      (generation !== undefined && !this.isCurrentGeneration(generation))
    ) {
      return false;
    }
    store.publish({ scope, ...update });
    return true;
  }

  /** 中文：订阅低频生命周期；不会因流式正文增量触发通知。 */
  public subscribe(listener: AiTaskRequestStateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** 中文：启动新请求并绑定唯一 Presentation Store；同一控制器的旧请求先标记停止。 */
  public start(input: AiTaskRequestStartInput): { generation: number } {
    if (
      this.state.status === 'requesting' ||
      this.state.status === 'streaming'
    ) {
      this.markStopped(this.state.generation);
    }
    this.detachPresentationStore();

    this.generationCounter += 1;
    this.currentScope = input.scope;
    this.presentationStore = this.registry.getOrCreate(input.scope);
    // 中文：控制器持有一个内部订阅，保证业务处理完成前终态快照不会被注册表提前释放。
    this.releaseStoreSubscription = this.presentationStore.subscribe(
      () => undefined
    );
    this.presentationStore.publish({
      scope: input.scope,
      phase: 'requesting',
      rawText: '',
    });
    this.state = {
      status: 'requesting',
      generation: this.generationCounter,
      taskType: input.scope.taskType,
      requestId: input.scope.requestId,
      ...(input.scope.sessionId ? { sessionId: input.scope.sessionId } : {}),
      ...(input.scope.target ? { target: input.scope.target } : {}),
      ...(input.scope.cardId ? { cardId: input.scope.cardId } : {}),
      question: input.question,
      ...(input.inputImages ? { inputImages: [...input.inputImages] } : {}),
    };
    this.notify();
    return { generation: this.generationCounter };
  }

  /** 中文：确认请求已经进入流式阶段；实时增量仍由公共 Store 发布。 */
  public markStreaming(generation: number): boolean {
    if (
      !this.isCurrentGeneration(generation) ||
      this.state.status !== 'requesting'
    ) {
      return false;
    }
    this.state = { ...this.state, status: 'streaming' };
    this.notify();
    return true;
  }

  /** 中文：判断代数是否仍属于当前请求；stopped/failed 仍保留一次终态交接上下文。 */
  public isCurrentGeneration(generation: number): boolean {
    return this.state.status !== 'idle' && this.state.generation === generation;
  }

  /** 中文：判断请求是否仍可启动 Provider transport 或接收正常结果。 */
  public isGenerationActive(generation: number): boolean {
    return (
      this.isCurrentGeneration(generation) &&
      (this.state.status === 'requesting' || this.state.status === 'streaming')
    );
  }

  /** 中文：标记请求成功终态；具体结果由 Presentation Store 保存。 */
  public markCompleted(generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) {
      return false;
    }
    if (
      this.state.status !== 'requesting' &&
      this.state.status !== 'streaming' &&
      this.state.status !== 'stopped'
    ) {
      return false;
    }
    this.state = { ...this.state, status: 'completed', error: undefined };
    this.publishLifecyclePhase('completed');
    this.notify();
    return true;
  }

  /** 中文：标记取消或超时停止；不删除 Store 中已经收到的有效内容。 */
  public markStopped(generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) {
      return false;
    }
    if (
      this.state.status !== 'requesting' &&
      this.state.status !== 'streaming' &&
      this.state.status !== 'stopped'
    ) {
      return false;
    }
    this.state = { ...this.state, status: 'stopped', error: undefined };
    this.publishLifecyclePhase('stopped');
    this.notify();
    return true;
  }

  /** 中文：标记请求失败；保留 Store 中的原始文本和已投影结果。 */
  public markFailed(generation: number, error: unknown): boolean {
    if (!this.isCurrentGeneration(generation)) {
      return false;
    }
    if (
      this.state.status !== 'requesting' &&
      this.state.status !== 'streaming' &&
      this.state.status !== 'stopped'
    ) {
      return false;
    }
    this.state = { ...this.state, status: 'failed', error };
    this.publishLifecyclePhase('failed');
    this.notify();
    return true;
  }

  /** 中文：记录业务持久化失败，但绝不删除已经展示的结果。 */
  public markPersistenceFailed(generation: number): boolean {
    if (!this.isCurrentGeneration(generation)) {
      return false;
    }
    if (this.state.status !== 'completed' && this.state.status !== 'stopped') {
      return false;
    }
    this.state = { ...this.state, persistenceStatus: 'failed' };
    this.notify();
    return true;
  }

  /**
   * 中文：把公共 Delivery 已确认的唯一终态投影到页面控制器。
   *
   * 业务层不再根据原始异常自行决定 completed/stopped/failed；这里只按公共事件
   * 做一次页面状态映射。事件作用域和本地代数任一不匹配时，拒绝迟到结果。
   */
  public applyTerminalEvent(
    /** 中文：公共 Delivery 发布的唯一用户可见终态。 */
    event: AiTaskUserFacingTerminalEvent,
    /** 中文：发起本次请求时绑定的控制器代数。 */
    generation: number,
    /** 中文：页面需要保留的领域错误；公共事件没有时使用事件错误信封。 */
    error?: unknown
  ): boolean {
    if (
      !this.isCurrentGeneration(generation) ||
      !this.currentScope ||
      !areRequestScopesEqual(this.currentScope, event.scope)
    ) {
      return false;
    }

    switch (event.status) {
      case 'completed':
        return this.markCompleted(generation);
      case 'partial':
        return this.markStopped(generation);
      case 'cancelled':
        this.reset();
        return true;
      case 'discarded':
        this.reset();
        return true;
      case 'failed':
        return this.markFailed(generation, error ?? event.failure);
      case 'persistence_failed': {
        const phase = this.presentationStore?.getSnapshot().phase;
        const transitioned =
          phase === 'stopped'
            ? this.markStopped(generation)
            : this.markCompleted(generation);
        return transitioned && this.markPersistenceFailed(generation);
      }
    }
  }

  /** 中文：取消当前控制器并释放其页面快照作用域；底层真实 transport 由公共取消入口处理。 */
  public reset(): void {
    this.detachPresentationStore();
    this.currentScope = undefined;
    this.state = { status: 'idle' };
    this.notify();
  }

  /** 中文：释放控制器订阅和当前页面快照；仅供运行时销毁使用。 */
  public dispose(): void {
    this.reset();
    this.listeners.clear();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) {
      listener(this.state);
    }
  }

  private publishLifecyclePhase(
    phase: Exclude<AiTaskPresentationPhase, 'idle'>
  ): void {
    const store = this.presentationStore;
    const scope = this.currentScope;
    if (!store || !scope) {
      return;
    }
    const snapshot = store.getSnapshot();
    if (snapshot.phase === phase) {
      return;
    }
    store.publish({ ...snapshot, scope, phase });
  }

  private detachPresentationStore(): void {
    this.releaseStoreSubscription?.();
    this.releaseStoreSubscription = undefined;
    if (this.currentScope) {
      this.registry.release(this.currentScope);
    }
    this.presentationStore = undefined;
  }
}

/** 中文：创建请求控制器，显式要求注入公共 Presentation Store 注册表。 */
export const createAiTaskRequestController = (
  /** 中文：请求控制器使用的公共页面状态依赖。 */
  options: AiTaskRequestControllerOptions
): AiTaskRequestController => new AiTaskRequestController(options);

import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';

/** 中文：公共页面快照使用的任务生命周期阶段。 */
export type AiTaskPresentationPhase =
  | 'idle'
  | 'requesting'
  | 'streaming'
  | 'completed'
  | 'stopped'
  | 'failed';

/** 中文：一次具体 AI 请求的页面订阅作用域。 */
export type AiTaskPresentationScope = {
  /** 中文：当前面试会话；不同会话的请求不能复用快照。 */
  sessionId?: string;
  /** 中文：当前任务类型，用于区分问答、提取、计划和复盘。 */
  taskType: string;
  /** 中文：当前任务目标，例如 resume、job、card 或 session。 */
  target?: string;
  /** 中文：当前关联的面试卡片；单卡任务需要按卡片隔离。 */
  cardId?: string;
  /** 中文：一次具体请求的稳定编号；同会话并行请求也必须区分。 */
  requestId: string;
};

/** 中文：供任务叶子 UI 读取的公共 AI 页面快照。 */
export type AiTaskPresentationSnapshot<TResult = unknown> = {
  /** 中文：当前快照所属的完整请求作用域。 */
  scope: AiTaskPresentationScope;
  /** 中文：当前请求的生命周期阶段。 */
  phase: AiTaskPresentationPhase;
  /** 中文：当前请求累计的原始文本。 */
  rawText: string;
  /** 中文：当前请求累计的 reasoning 文本，没有时为空。 */
  reasoning?: string;
  /** 中文：TaskSpec 投影出的可展示增量或终态结果。 */
  result?: TResult;
  /** 中文：当前请求的公共 Token 观测快照。 */
  telemetry?: AiTokenTelemetrySnapshot;
};

/** 中文：单个请求作用域的只读快照和订阅能力。 */
export type AiTaskPresentationStore<TResult = unknown> = {
  /** 中文：读取不受页面节流影响的当前请求原始正文。 */
  getContextRawText: () => string;
  /** 中文：更新上下文专用原始正文，不通知 UI 订阅者。 */
  setContextRawText: (rawText: string) => void;
  /** 中文：读取当前稳定快照；没有发布时始终返回同一个对象。 */
  getSnapshot: () => AiTaskPresentationSnapshot<TResult>;
  /** 中文：订阅当前作用域变化；解除订阅不会取消真实 AI 请求。 */
  subscribe: (listener: () => void) => () => void;
  /** 中文：发布当前作用域的新快照并通知本作用域订阅者。 */
  publish: (snapshot: AiTaskPresentationSnapshot<TResult>) => void;
  /** 中文：把当前快照重置为空闲状态；不清理订阅者。 */
  clear: () => void;
};

/** 中文：公共 TaskRunner 向页面快照 Store 发布的内容，不暴露内部 scope 写入权。 */
export type AiTaskPresentationUpdate<TResult = unknown> = Omit<
  AiTaskPresentationSnapshot<TResult>,
  'scope'
>;

/** 中文：业务完成结果后可补齐的页面字段；生命周期阶段仍由公共执行器控制。 */
export type AiTaskPresentationFinalizationUpdate<TResult = unknown> = {
  /** 中文：业务结果对应的原始文本；缺省沿用公共流执行器累计的文本。 */
  rawText?: string;
  /** 中文：业务结果对应的 reasoning；缺省沿用公共流执行器累计的内容。 */
  reasoning?: string;
  /** 中文：业务层完成领域映射后需要展示的最终结果。 */
  result?: TResult;
};

/** 中文：公共流执行器延迟发布终态时交给唯一 Delivery 的发布回调。 */
export type AiTaskPresentationFinalizer<TResult = unknown> = (
  /** 中文：业务层补齐的最终页面字段；不允许修改请求作用域和生命周期阶段。 */
  update?: AiTaskPresentationFinalizationUpdate<TResult>
) => void;

/** 中文：绑定单次请求作用域的公共页面发布器。 */
export type AiTaskPresentationPublisher<TResult = unknown> = {
  /** 中文：当前请求对应的 Store；未注入页面注册表时为空。 */
  readonly store?: AiTaskPresentationStore<TResult>;
  /** 中文：发布当前请求的页面快照更新。 */
  publish: (
    /** 中文：不包含 scope 的页面快照更新，由发布器自动补齐作用域。 */
    update: AiTaskPresentationUpdate<TResult>
  ) => void;
};

/** 中文：按完整请求作用域创建和释放页面快照 Store。 */
export type AiTaskPresentationRegistry = {
  /** 中文：取得或创建一个独立请求作用域的 Store。 */
  getOrCreate: <TResult = unknown>(
    /** 中文：需要订阅的完整请求作用域。 */
    scope: AiTaskPresentationScope
  ) => AiTaskPresentationStore<TResult>;
  /** 中文：释放请求作用域，阻止迟到事件继续写入旧快照。 */
  release: (
    /** 中文：需要释放的完整请求作用域。 */
    scope: AiTaskPresentationScope
  ) => void;
};

/** 中文：把全部作用域字段编码为稳定的 Map 键，避免不同请求互相覆盖。 */
const toScopeKey = (scope: AiTaskPresentationScope): string =>
  JSON.stringify([
    scope.sessionId ?? null,
    scope.taskType,
    scope.target ?? null,
    scope.cardId ?? null,
    scope.requestId,
  ]);

/** 中文：创建指定请求作用域的空闲初始快照。 */
const createInitialSnapshot = (
  /** 中文：初始快照所属的完整请求作用域。 */
  scope: AiTaskPresentationScope
): AiTaskPresentationSnapshot => ({
  scope,
  phase: 'idle',
  rawText: '',
});

/** 中文：判断页面快照是否已经进入不可继续接收流式增量的终态。 */
const isTerminalPhase = (phase: AiTaskPresentationPhase): boolean =>
  phase === 'completed' || phase === 'stopped' || phase === 'failed';

/** 中文：创建一个只向本作用域监听者广播的外部状态 Store。 */
const createStore = <TResult>(
  /** 中文：Store 固定绑定的请求作用域。 */
  scope: AiTaskPresentationScope,
  /** 中文：终态且无订阅者时，从注册表释放当前 Store。 */
  releaseWhenUnused: () => void
): AiTaskPresentationStore<TResult> & { dispose: () => void } => {
  const scopeKey = toScopeKey(scope);
  const listeners = new Set<() => void>();
  const initialSnapshot = createInitialSnapshot(
    scope
  ) as AiTaskPresentationSnapshot<TResult>;
  let snapshot = initialSnapshot;
  let isTerminal = false;
  let disposed = false;
  let contextRawText = '';

  const releaseIfUnused = (): void => {
    if (isTerminal && listeners.size === 0) {
      releaseWhenUnused();
    }
  };

  return {
    getContextRawText: () => contextRawText,
    setContextRawText: rawText => {
      if (!disposed && !isTerminal) contextRawText = rawText;
    },
    getSnapshot: () => snapshot,
    subscribe: listener => {
      if (disposed) {
        return () => undefined;
      }
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
        releaseIfUnused();
      };
    },
    publish: nextSnapshot => {
      if (disposed) {
        return;
      }
      if (toScopeKey(nextSnapshot.scope) !== scopeKey) {
        throw new Error('AI task presentation snapshot scope mismatch');
      }
      snapshot = nextSnapshot;
      isTerminal = isTerminalPhase(nextSnapshot.phase);
      for (const listener of [...listeners]) {
        listener();
      }
      releaseIfUnused();
    },
    clear: () => {
      if (disposed) {
        return;
      }
      snapshot = initialSnapshot;
      contextRawText = '';
      isTerminal = false;
      for (const listener of [...listeners]) {
        listener();
      }
    },
    dispose: () => {
      disposed = true;
      isTerminal = false;
      listeners.clear();
      snapshot = initialSnapshot;
      contextRawText = '';
    },
  };
};

/** 中文：创建按请求作用域隔离的公共页面快照注册表。 */
export const createAiTaskPresentationRegistry =
  (): AiTaskPresentationRegistry => {
    const stores = new Map<
      string,
      AiTaskPresentationStore<unknown> & { dispose: () => void }
    >();

    return {
      getOrCreate: <TResult = unknown>(scope: AiTaskPresentationScope) => {
        const scopeKey = toScopeKey(scope);
        const existing = stores.get(scopeKey);
        if (existing) {
          return existing as AiTaskPresentationStore<TResult>;
        }
        const store = createStore<TResult>(scope, () => {
          const current = stores.get(scopeKey);
          const currentStore = store;
          if (!currentStore || current !== currentStore) {
            return;
          }
          stores.delete(scopeKey);
          currentStore.dispose();
        });
        stores.set(
          scopeKey,
          store as AiTaskPresentationStore<unknown> & { dispose: () => void }
        );
        return store;
      },
      release: scope => {
        const scopeKey = toScopeKey(scope);
        const store = stores.get(scopeKey);
        if (!store) {
          return;
        }
        stores.delete(scopeKey);
        store.dispose();
      },
    };
  };

/** 中文：为统一 TaskRunner 创建绑定单次请求作用域的页面发布器。 */
export const createAiTaskPresentationPublisher = <TResult>(input: {
  /** 中文：公共页面快照注册表；未提供时保持无页面发布的兼容行为。 */
  registry?: AiTaskPresentationRegistry;
  /** 中文：当前发布器固定绑定的完整请求作用域。 */
  scope: AiTaskPresentationScope;
}): AiTaskPresentationPublisher<TResult> => {
  const store = input.registry?.getOrCreate<TResult>(input.scope);
  return {
    store,
    publish: update => {
      store?.publish({ scope: input.scope, ...update });
    },
  };
};

/** 中文：窗口内默认共享的页面快照注册表，供运行时和叶子 UI 使用同一实例。 */
const defaultAiTaskPresentationRegistry = createAiTaskPresentationRegistry();

/** 中文：读取窗口级公共页面快照注册表；不创建任务、不执行网络请求。 */
export const getAiTaskPresentationRegistry = (): AiTaskPresentationRegistry =>
  defaultAiTaskPresentationRegistry;

// 中文：把公共 AI 任务页面快照绑定到精确请求作用域，供叶子 UI 使用。
import { useMemo, useSyncExternalStore } from 'react';
import {
  type AiTaskPresentationRegistry,
  type AiTaskPresentationScope,
  type AiTaskPresentationSnapshot,
  type AiTaskPresentationStore,
  getAiTaskPresentationRegistry,
} from '../../application/flows/ai/aiTaskPresentationStore';

type PresentationSource<TResult> = {
  /** 中文：订阅当前请求作用域的快照变化。 */
  subscribe: (listener: () => void) => () => void;
  /** 中文：读取当前请求作用域的稳定快照。 */
  getSnapshot: () => AiTaskPresentationSnapshot<TResult> | null;
};

const EMPTY_SNAPSHOT: null = null;

/** 中文：把作用域编码为 Hook 的稳定依赖键，避免对象每次重建导致重复订阅。 */
const getScopeKey = (scope: AiTaskPresentationScope | null): string =>
  scope
    ? JSON.stringify([
        scope.sessionId ?? null,
        scope.taskType,
        scope.target ?? null,
        scope.cardId ?? null,
        scope.requestId,
      ])
    : '__disabled__';

/** 中文：为一个精确请求作用域创建 React 外部状态订阅源。 */
const createSource = <TResult>(
  /** 中文：当前叶子组件要消费的请求作用域；null 表示不订阅。 */
  scope: AiTaskPresentationScope | null,
  /** 中文：生产使用窗口级注册表，测试可注入独立注册表。 */
  registry: AiTaskPresentationRegistry
): PresentationSource<TResult> => {
  if (!scope) {
    return {
      subscribe: () => () => undefined,
      getSnapshot: () => EMPTY_SNAPSHOT,
    };
  }

  const store = registry.getOrCreate<TResult>(scope);
  const stableStore: AiTaskPresentationStore<TResult> = store;
  return {
    subscribe: stableStore.subscribe,
    getSnapshot: stableStore.getSnapshot,
  };
};

/**
 * 中文：叶子 UI 只订阅一个完整 AI 请求作用域；退订不会取消真实网络请求。
 */
export const useAiTaskPresentationState = <TResult = unknown>(
  /** 中文：要读取的完整请求作用域；没有活动请求时传 null。 */
  scope: AiTaskPresentationScope | null,
  /** 中文：公共页面快照注册表；默认使用当前窗口单例。 */
  registry: AiTaskPresentationRegistry = getAiTaskPresentationRegistry()
): AiTaskPresentationSnapshot<TResult> | null => {
  const scopeKey = getScopeKey(scope);
  const source = useMemo(
    () => createSource<TResult>(scope, registry),
    [registry, scopeKey]
  );

  return useSyncExternalStore(
    source.subscribe,
    source.getSnapshot,
    source.getSnapshot
  );
};

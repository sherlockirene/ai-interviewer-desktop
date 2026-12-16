import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ActiveReplayAnswerSnapshot } from 'renderer/application/domain/replay/core/read/ReplayInterviewCardRepository';
import { toAiAnswerStateView } from 'renderer/application/flows/ai/aiTaskAnswerView';
import { getAiTaskPresentationRegistry } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import {
  AiTaskRequestController,
  type AiTaskRequestState,
} from 'renderer/application/flows/ai/aiTaskRequestController';
import type { InterviewProductStatus } from 'renderer/application/types/InterviewApplicationTypes';
import type { AiAnswerState } from 'renderer/domain/ai/contracts';
import {
  type ReplayErrorStateMap,
  getReplayCardErrorStatus,
} from './replayErrorState';

declare global {
  interface Window {
    /** 中文：跨 StrictMode 挂载保留的按会话/卡片隔离的通用请求控制器。 */
    __AI_TASK_REQUEST_CONTROLLERS__?: Map<string, AiTaskRequestController>;
  }
}

/** 中文：读取窗口级控制器表；只保存生命周期，不保存结果正文。 */
const getGlobalTaskControllers = (): Map<string, AiTaskRequestController> => {
  const runtimeWindow = window;
  if (!runtimeWindow.__AI_TASK_REQUEST_CONTROLLERS__) {
    runtimeWindow.__AI_TASK_REQUEST_CONTROLLERS__ = new Map();
  }
  return runtimeWindow.__AI_TASK_REQUEST_CONTROLLERS__;
};

/** 中文：从请求控制器同步冻结同一会话内正在生成的问答正文。 */
export const captureActiveReplayAnswers = (
  /** 中文：窗口内按卡片隔离的请求控制器。 */ controllers: Iterable<AiTaskRequestController>,
  /** 中文：本次上下文所属会话。 */ sessionId: string
): ActiveReplayAnswerSnapshot[] => {
  const snapshots: ActiveReplayAnswerSnapshot[] = [];
  for (const controller of controllers) {
    const state = controller.getState();
    if (
      (state.status !== 'requesting' && state.status !== 'streaming') ||
      state.sessionId !== sessionId ||
      state.taskType !== 'interview-answer' ||
      !state.cardId
    )
      continue;
    snapshots.push({
      sessionId,
      cardId: state.cardId,
      requestId: state.requestId,
      generation: state.generation,
      controllerIdentity: controller,
      rawText: controller.getContextRawText(),
    });
  }
  return snapshots;
};

/** 中文：检查冻结快照是否仍属于同一会话、卡片和当前请求版本。 */
export const isReplayAnswerSnapshotCurrent = (
  /** 中文：窗口内请求控制器。 */ controllers: Iterable<AiTaskRequestController>,
  /** 中文：此前同步冻结的流式答案。 */ snapshot: ActiveReplayAnswerSnapshot
): boolean => {
  for (const controller of controllers) {
    const state = controller.getState();
    if (
      controller === snapshot.controllerIdentity &&
      state.status !== 'idle' &&
      state.status !== 'failed' &&
      state.status !== 'stopped' &&
      state.generation === snapshot.generation &&
      state.taskType === 'interview-answer' &&
      state.sessionId === snapshot.sessionId &&
      state.cardId === snapshot.cardId &&
      state.requestId === snapshot.requestId
    )
      return true;
  }
  return false;
};

/** 中文：读取当前窗口已有控制器，不创建新的任务。 */
export const getReplayAnswerControllers =
  (): Iterable<AiTaskRequestController> =>
    typeof window === 'undefined'
      ? []
      : (window.__AI_TASK_REQUEST_CONTROLLERS__?.values() ?? []);

/** 中文：按会话和卡片生成稳定键，允许多个会话并行请求。 */
const toTaskControllerKey = (
  /** 中文：请求所属的复盘会话。 */
  sessionId: string | null | undefined,
  /** 中文：请求所属的复盘卡片。 */
  cardId: string
): string =>
  `${encodeURIComponent(sessionId ?? '')}\u0000${encodeURIComponent(cardId)}`;

/** 中文：生成当前会话的命名空间，清理时不会触碰其他会话。 */
const toSessionNamespace = (
  /** 中文：当前复盘会话 ID。 */
  sessionId: string | null | undefined
): string => `${encodeURIComponent(sessionId ?? '')}\u0000`;

/** 中文：从会话命名空间键中恢复卡片 ID。 */
const getCardIdFromTaskKey = (
  /** 中文：会话和卡片拼接后的控制器键。 */
  key: string,
  /** 中文：当前会话键前缀。 */
  namespace: string
): string => decodeURIComponent(key.slice(namespace.length));

/** 中文：使用一帧合并低频控制器状态，避免同步订阅触发渲染期 setState。 */
const scheduleFrame = (callback: () => void): (() => void) => {
  if (typeof window !== 'undefined' && window.requestAnimationFrame) {
    const frameId = window.requestAnimationFrame(callback);
    return () => window.cancelAnimationFrame(frameId);
  }
  const timeoutId = setTimeout(callback, 16);
  return () => clearTimeout(timeoutId);
};

/** 中文：复盘覆盖层按卡片保存的低频状态；正文仍由卡片叶子订阅 Store。 */
export const useReplayOverlayTaskState = (
  /** 中文：当前选中的卡片。 */
  activeCardId: string | null,
  /** 中文：当前会话中仍存在的卡片。 */
  existingCardIds?: string[],
  /** 中文：当前复盘会话 ID。 */
  sessionId?: string | null
) => {
  const sessionNamespace = toSessionNamespace(sessionId);
  const currentNamespaceRef = useRef(sessionNamespace);
  const previousNamespaceRef = useRef(sessionNamespace);
  const sessionChangedDuringRender =
    previousNamespaceRef.current !== sessionNamespace;
  if (sessionChangedDuringRender) {
    previousNamespaceRef.current = sessionNamespace;
    currentNamespaceRef.current = sessionNamespace;
  }

  const controllersRef = useRef<Map<string, AiTaskRequestController> | null>(
    null
  );
  const subscriptionsRef = useRef<Map<string, () => void>>(new Map());
  if (!controllersRef.current) {
    controllersRef.current = getGlobalTaskControllers();
  }
  const controllers = controllersRef.current;

  const [taskStateByCardId, setTaskStateByCardId] = useState<
    Map<string, AiAnswerState>
  >(new Map());
  const [errorStatusByCardId, setErrorStatusByCardId] =
    useState<ReplayErrorStateMap>({});
  const [stateSessionNamespace, setStateSessionNamespace] =
    useState(sessionNamespace);
  const emptyTaskStateByCardId = useMemo(
    () => new Map<string, AiAnswerState>(),
    []
  );
  const visibleTaskStateByCardId =
    sessionChangedDuringRender || stateSessionNamespace !== sessionNamespace
      ? emptyTaskStateByCardId
      : taskStateByCardId;
  const pendingTaskStateRef = useRef<Map<string, AiAnswerState>>(new Map());
  const frameCancelRef = useRef<(() => void) | null>(null);
  const existingCardIdsKey = existingCardIds?.join('\u0000') ?? null;

  const flushTaskState = useCallback(() => {
    frameCancelRef.current = null;
    const pending = pendingTaskStateRef.current;
    pendingTaskStateRef.current = new Map();
    if (pending.size === 0) return;
    setTaskStateByCardId(previous => {
      let next: Map<string, AiAnswerState> | undefined;
      for (const [cardId, state] of pending) {
        if (previous.get(cardId) === state) continue;
        next ??= new Map(previous);
        next.set(cardId, state);
      }
      return next ?? previous;
    });
  }, []);

  const scheduleTaskState = useCallback(
    (cardId: string, state: AiAnswerState) => {
      pendingTaskStateRef.current.set(cardId, state);
      if (frameCancelRef.current) return;
      frameCancelRef.current = scheduleFrame(flushTaskState);
    },
    [flushTaskState]
  );

  const subscribeToTaskController = useCallback(
    (key: string, cardId: string, controller: AiTaskRequestController) => {
      if (subscriptionsRef.current.has(key)) return;
      const unsubscribe = controller.subscribe(state => {
        if (currentNamespaceRef.current !== sessionNamespace) return;
        scheduleTaskState(
          cardId,
          toAiAnswerStateView(state, controller.getPresentationSnapshot())
        );
      });
      subscriptionsRef.current.set(key, unsubscribe);
    },
    [scheduleTaskState, sessionNamespace]
  );

  const getOrCreateTaskController = useCallback(
    (cardId: string): AiTaskRequestController => {
      const key = toTaskControllerKey(sessionId, cardId);
      let controller = controllers.get(key);
      if (!controller) {
        controller = new AiTaskRequestController({
          registry: getAiTaskPresentationRegistry(),
        });
        controllers.set(key, controller);
      }
      subscribeToTaskController(key, cardId, controller);
      return controller;
    },
    [controllers, sessionId, subscribeToTaskController]
  );

  const cleanupTaskControllerForCard = useCallback(
    (cardId: string): void => {
      const key = toTaskControllerKey(sessionId, cardId);
      subscriptionsRef.current.get(key)?.();
      subscriptionsRef.current.delete(key);
      controllers.get(key)?.dispose();
      controllers.delete(key);
      setTaskStateByCardId(previous => {
        if (!previous.has(cardId)) return previous;
        const next = new Map(previous);
        next.delete(cardId);
        return next;
      });
    },
    [controllers, sessionId]
  );

  const getTaskStateForCard = useCallback(
    (cardId: string): AiAnswerState => {
      const controller = controllers.get(
        toTaskControllerKey(sessionId, cardId)
      );
      return controller
        ? toAiAnswerStateView(
            controller.getState(),
            controller.getPresentationSnapshot()
          )
        : (visibleTaskStateByCardId.get(cardId) ?? { status: 'idle' });
    },
    [controllers, sessionId, visibleTaskStateByCardId]
  );

  const activeTaskController = useMemo(
    () => (activeCardId ? getOrCreateTaskController(activeCardId) : null),
    [activeCardId, getOrCreateTaskController]
  );

  const taskState = useMemo((): AiAnswerState => {
    if (activeCardId) return getTaskStateForCard(activeCardId);
    for (const [key, controller] of controllers) {
      if (!key.startsWith(sessionNamespace)) continue;
      const state = controller.getState();
      if (state.status === 'requesting' || state.status === 'streaming') {
        return toAiAnswerStateView(state, controller.getPresentationSnapshot());
      }
    }
    return { status: 'idle' };
  }, [activeCardId, controllers, getTaskStateForCard, sessionNamespace]);

  useEffect(() => {
    if (!activeCardId || !activeTaskController) return;
    scheduleTaskState(
      activeCardId,
      toAiAnswerStateView(
        activeTaskController.getState(),
        activeTaskController.getPresentationSnapshot()
      )
    );
  }, [activeCardId, activeTaskController, scheduleTaskState]);

  useEffect(() => {
    if (!existingCardIds) return;
    const existing = new Set(existingCardIds);
    const toCleanup: string[] = [];
    for (const [key, controller] of controllers) {
      if (!key.startsWith(sessionNamespace)) continue;
      const cardId = getCardIdFromTaskKey(key, sessionNamespace);
      if (!existing.has(cardId) && controller.getState().status === 'idle') {
        toCleanup.push(cardId);
      }
    }
    for (const cardId of toCleanup) cleanupTaskControllerForCard(cardId);
  }, [
    cleanupTaskControllerForCard,
    controllers,
    existingCardIdsKey,
    sessionNamespace,
  ]);

  useEffect(() => {
    setStateSessionNamespace(sessionNamespace);
    pendingTaskStateRef.current.clear();
    frameCancelRef.current?.();
    frameCancelRef.current = null;
    setTaskStateByCardId(previous => (previous.size ? new Map() : previous));

    for (const [key, controller] of controllers) {
      if (!key.startsWith(sessionNamespace)) continue;
      const cardId = getCardIdFromTaskKey(key, sessionNamespace);
      subscribeToTaskController(key, cardId, controller);
      // 中文：重挂载时订阅可能已存在，不能依赖 subscribe 的首次回调补齐当前低频状态。
      // 中文：这里只排队生命周期快照，不读取或广播流式正文，仍保持页面渲染隔离。
      scheduleTaskState(
        cardId,
        toAiAnswerStateView(
          controller.getState(),
          controller.getPresentationSnapshot()
        )
      );
    }

    return () => {
      const currentNamespace = currentNamespaceRef.current;
      for (const [key, unsubscribe] of subscriptionsRef.current) {
        if (key.startsWith(currentNamespace)) continue;
        unsubscribe();
        subscriptionsRef.current.delete(key);
      }
    };
  }, [
    controllers,
    scheduleTaskState,
    sessionNamespace,
    subscribeToTaskController,
  ]);

  useEffect(() => {
    return () => {
      frameCancelRef.current?.();
      frameCancelRef.current = null;
      pendingTaskStateRef.current.clear();
      for (const unsubscribe of subscriptionsRef.current.values())
        unsubscribe();
      subscriptionsRef.current.clear();
    };
  }, []);

  const resetTaskStateForCard = useCallback(
    (cardId: string): void => {
      getOrCreateTaskController(cardId).reset();
    },
    [getOrCreateTaskController]
  );

  const setErrorStatusForCard = useCallback(
    (cardId: string, value: InterviewProductStatus | null): void => {
      setErrorStatusByCardId(previous => {
        const next = { ...previous };
        if (value === null) delete next[cardId];
        else next[cardId] = value;
        return next;
      });
    },
    []
  );

  const cleanupTaskControllersExcept = useCallback(
    (cardIdsToKeep: string[]): void => {
      const keep = new Set(cardIdsToKeep);
      for (const key of [...controllers.keys()]) {
        if (!key.startsWith(sessionNamespace)) continue;
        const cardId = getCardIdFromTaskKey(key, sessionNamespace);
        if (!keep.has(cardId)) cleanupTaskControllerForCard(cardId);
      }
    },
    [cleanupTaskControllerForCard, controllers, sessionNamespace]
  );

  return {
    /** 中文：按卡片保存的低频请求状态；不包含流式正文增量。 */
    taskStateByCardId: visibleTaskStateByCardId,
    getTaskStateForCard,
    taskState,
    activeErrorStatus: useMemo(
      () => getReplayCardErrorStatus(errorStatusByCardId, activeCardId),
      [activeCardId, errorStatusByCardId]
    ),
    resetTaskStateForCard,
    setErrorStatusForCard,
    activeTaskController,
    getTaskControllerForCard: getOrCreateTaskController,
    cleanupTaskControllerForCard,
    cleanupTaskControllersExcept,
    /** 中文：供视图迁移期间读取当前状态类型，禁止把正文写回本地 Map。 */
    getTaskRequestState: (cardId: string): AiTaskRequestState =>
      getOrCreateTaskController(cardId).getState(),
  };
};

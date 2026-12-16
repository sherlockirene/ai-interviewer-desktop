import { useSyncExternalStore } from 'react';
import type {
  AiTaskRequestController,
  AiTaskRequestState,
} from '../application/flows/ai/aiTaskRequestController';

/** 中文：空闲快照使用稳定引用，避免没有控制器时产生无意义渲染。 */
const IDLE_STATE: AiTaskRequestState = { status: 'idle' };

/** 中文：订阅通用请求控制器的低频生命周期；不会订阅 Presentation Store 增量。 */
export const useAiTaskRequestState = (
  /** 中文：当前组件需要观察的任务控制器；没有请求时可以为空。 */
  controller: AiTaskRequestController | null | undefined
): AiTaskRequestState =>
  useSyncExternalStore(
    onStoreChange => controller?.subscribe(() => onStoreChange()) ?? (() => undefined),
    () => controller?.getState() ?? IDLE_STATE,
    () => IDLE_STATE
  );

// STT 会话路由上下文：在设置边界与活动会话之间传递不可变快照。
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';

/** 中文：一次活动 STT 会话固定使用的路由和代际信息。 */
export type SttSessionRouteSnapshot = Readonly<{
  /** 中文：本次会话启动时解析出的 Provider/source/model 路由。 */
  route: SttCapabilityRoute;
  /** 中文：本次会话的代际编号，用于避免旧会话结束新会话。 */
  generation: number;
  /** 中文：本次 STT 会话跨 Renderer、Preload 和 Main 传递的唯一身份。 */
  sessionId: string;
  /** 中文：本次 STT 会话的并发隔离作用域。 */
  scopeKey: string;
}>;

/** 中文：由 Facade、事件桥和执行入口共享的 STT 活动会话上下文。 */
export type SttSessionRouteContext = {
  /** 中文：开始一次会话并保存本次不可变路由快照。 */
  begin: (route: SttCapabilityRoute) => SttSessionRouteSnapshot;
  /** 中文：读取当前活动会话；没有活动会话时返回 null。 */
  current: () => SttSessionRouteSnapshot | null;
  /** 中文：只结束指定代际，避免旧会话清除新会话。 */
  end: (generation?: number) => void;
};

/** 中文：判断两个会话路由是否代表同一份设置选择快照。 */
export const isSameSttCapabilityRoute = (
  /** 中文：需要比较的第一份 STT 路由。 */
  left: SttCapabilityRoute,
  /** 中文：需要比较的第二份 STT 路由。 */
  right: SttCapabilityRoute
): boolean =>
  left.domain === right.domain &&
  left.providerId === right.providerId &&
  left.serviceId === right.serviceId &&
  left.executionKind === right.executionKind &&
  left.mode === right.mode &&
  left.source === right.source &&
  left.audioSource === right.audioSource &&
  (left.model ?? null) === (right.model ?? null) &&
  left.selectionKey === right.selectionKey &&
  left.fallbackReason === right.fallbackReason;

/**
 * 创建一个不读取设置 Store 的 STT 会话路由上下文。
 *
 * 设置层只负责调用 begin；活动请求和事件链只能读取 current。
 */
export const createSttSessionRouteContext = (): SttSessionRouteContext => {
  let generation = 0;
  let active: SttSessionRouteSnapshot | null = null;

  const createSessionId = (): string => {
    const globalCrypto = globalThis.crypto;
    if (globalCrypto && 'randomUUID' in globalCrypto) {
      return `stt-session-${globalCrypto.randomUUID()}`;
    }
    return `stt-session-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  };

  return {
    begin: route => {
      generation += 1;
      const sessionId = createSessionId();
      const snapshot: SttSessionRouteSnapshot = Object.freeze({
        route: Object.freeze({ ...route }),
        generation,
        /** 中文：由会话边界一次生成，后续层只传递不重新生成。 */
        sessionId,
        /** 中文：同一会话使用同一作用域，避免迟到事件污染其他会话。 */
        scopeKey: `stt-scope-${sessionId}`,
      });
      active = snapshot;
      return snapshot;
    },
    current: () => active,
    end: expectedGeneration => {
      if (
        active &&
        (expectedGeneration === undefined ||
          active.generation === expectedGeneration)
      ) {
        active = null;
      }
    },
  };
};

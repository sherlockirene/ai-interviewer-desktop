// Shared QA telemetry group-id helpers for renderer/preload alignment.

/** 中文：一次 QA Token 观测对应的完整请求身份。 */
export type QaTelemetryRequestIdentity = {
  /** 中文：本次回答所属的卡片。 */
  cardId?: string;
  /** 中文：本次回答所属的面试会话；实时面试没有会话时使用默认段。 */
  sessionId?: string | null;
  /** 中文：本次回答的稳定请求编号；缺失时不允许退化成卡片级聚合。 */
  requestId?: string | number;
};

const encodeIdentitySegment = (value: string): string =>
  encodeURIComponent(value.trim() || '__empty__');

/**
 * 中文：构造 QA 单次请求的 Token 分组；请求端与回答叶子必须传同一组身份。
 */
export const buildQaTelemetryGroupId = (
  /** 中文：用于避免同卡重试、跨会话请求相互聚合的完整身份。 */
  identity: QaTelemetryRequestIdentity
): string | undefined => {
  const cardId = identity.cardId?.trim();
  const requestId =
    identity.requestId === undefined ? undefined : String(identity.requestId);
  if (!cardId || !requestId) {
    return undefined;
  }
  const sessionId = identity.sessionId?.trim() || '__default__';
  return [
    'qa',
    'session',
    encodeIdentitySegment(sessionId),
    'card',
    encodeIdentitySegment(cardId),
    'request',
    encodeIdentitySegment(requestId),
  ].join(':');
};

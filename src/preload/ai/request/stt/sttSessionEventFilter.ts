import type { SttSessionContext } from './sttExecutionTypes';
import type { SttLocalProviderSessionEvent } from './sttProviderAdapter';

/** 中文：本地 STT 事件过滤所需的不可变会话身份。 */
export type SttSessionEventFilterContext = Pick<
  SttSessionContext,
  'generation' | 'scopeKey' | 'sessionId'
>;

/**
 * 创建本地 STT 事件身份和分段顺序过滤器。
 *
 * 过滤器只处理公共会话身份与分段水位，不解释 Provider 协议；任何本地
 * Adapter 都可以复用这条规则，避免每个平台重新维护迟到事件逻辑。
 */
export const createSttSessionEventFilter = (
  /** 中文：当前公共 STT 会话冻结的代次、作用域和唯一身份。 */
  context: SttSessionEventFilterContext
): ((event: SttLocalProviderSessionEvent) => boolean) => {
  /** 中文：当前会话已经观察到的最高识别分段编号。 */
  let highestSegmentId: number | null = null;
  /** 中文：每个识别分段已经交付的最高修订号。 */
  const latestSegmentRevisions = new Map<number, number>();

  return (
    /** 中文：待判断是否属于当前会话的本地 Provider 事件。 */
    event: SttLocalProviderSessionEvent
  ): boolean => {
    const eventContext = event.context;
    const segmentIdentity = event.segmentIdentity;
    if (
      eventContext.sessionGeneration !== context.generation ||
      eventContext.scopeKey !== context.scopeKey ||
      eventContext.sessionId !== context.sessionId ||
      (segmentIdentity !== undefined &&
        segmentIdentity.sessionId !== context.sessionId)
    ) {
      return false;
    }
    if (!segmentIdentity) {
      return true;
    }
    if (
      highestSegmentId !== null &&
      segmentIdentity.segmentId < highestSegmentId
    ) {
      return false;
    }
    const revision = segmentIdentity.revision ?? 0;
    const latestRevision = latestSegmentRevisions.get(
      segmentIdentity.segmentId
    );
    if (latestRevision !== undefined && revision <= latestRevision) {
      return false;
    }
    highestSegmentId = Math.max(
      highestSegmentId ?? segmentIdentity.segmentId,
      segmentIdentity.segmentId
    );
    latestSegmentRevisions.set(segmentIdentity.segmentId, revision);
    return true;
  };
};

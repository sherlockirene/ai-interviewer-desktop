import type { MacosNativeTranscriptEvent } from 'shared/stt/macosNativeTranscriptEvent';

/** 中文：macOS 分段事件投影结果；确认文本与当前临时文本始终分离。 */
export type MacosTranscriptProjectionResult = {
  /** 中文：本次原生快照应交给公共执行器的处理决策。 */
  decision:
    | 'replace_partial'
    | 'commit_final'
    | 'ignore_stale'
    | 'ignore_duplicate_final';
  /** 中文：当前识别分段的最新临时文本。 */
  provisionalText: string;
  /** 中文：当前原生分段可持久化的最终文本增量。 */
  finalText: string;
  /** 中文：触发本次投影决策的原生事件。 */
  event: MacosNativeTranscriptEvent;
};

/**
 * 中文：把 Apple Speech 的累计快照投影为公共 STT 事件。
 *
 * 该状态只属于 macOS Adapter 边界，Renderer 不需要知道 Provider 的
 * 累计改写协议，也不需要按 Provider ID 再做一次分派。
 */
export const createMacosTranscriptProjection = () => {
  let sessionId: string | null = null;
  let provisionalText = '';
  const lastRevisionBySegment = new Map<number, number>();
  const confirmedSegments = new Set<number>();

  const reset = (nextSessionId: string) => {
    sessionId = nextSessionId;
    provisionalText = '';
    lastRevisionBySegment.clear();
    confirmedSegments.clear();
  };

  return {
    apply(event: MacosNativeTranscriptEvent): MacosTranscriptProjectionResult {
      if (event.sessionId !== sessionId) reset(event.sessionId);
      const lastRevision = lastRevisionBySegment.get(event.segmentId) ?? 0;
      if (event.revision <= lastRevision) {
        return {
          decision: 'ignore_stale',
          provisionalText,
          finalText: '',
          event,
        };
      }
      lastRevisionBySegment.set(event.segmentId, event.revision);
      if (event.kind === 'partial') {
        provisionalText = event.text.trim();
        return {
          decision: 'replace_partial',
          provisionalText,
          finalText: '',
          event,
        };
      }
      if (confirmedSegments.has(event.segmentId)) {
        return {
          decision: 'ignore_duplicate_final',
          provisionalText,
          finalText: '',
          event,
        };
      }
      confirmedSegments.add(event.segmentId);
      provisionalText = '';
      return {
        decision: 'commit_final',
        provisionalText,
        finalText: event.text.trim(),
        event,
      };
    },
    reset: () => reset(''),
  };
};

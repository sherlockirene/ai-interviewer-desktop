// Shared STT provider adapter types for unified event and config contracts.
import type {
  SttEventContext,
  SttEventProviderMeta,
  SttTextMode,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';

/**
 * Unified STT event kinds emitted by provider adapters.
 */
export type SttUnifiedEventKind = 'partial' | 'final' | 'error';

/**
 * Unified STT event payload emitted by provider adapters.
 */
export type SttUnifiedEvent =
  | {
      kind: 'partial';
      text: string;
      /** 中文：Preload 已确定的临时文本追加/替换语义。 */
      textMode?: SttTextMode;
      /** 中文：产生该事件的 STT 会话代际。 */
      sessionGeneration?: SttEventContext['sessionGeneration'];
      /** 中文：完整会话身份；用于 Renderer 侧再次校验并发隔离。 */
      context?: SttEventContext;
      /** 中文：结果所属的稳定分段身份；业务去重不依赖 Provider 名称。 */
      segmentIdentity?: SttTranscriptSegmentIdentity;
      /** 中文：Provider 原始诊断元数据；不参与业务分派。 */
      providerMeta?: SttEventProviderMeta;
    }
  | {
      kind: 'final';
      text: string;
      /** 中文：Preload 已确定的最终文本追加/替换语义。 */
      textMode?: SttTextMode;
      /** 中文：产生该事件的 STT 会话代际。 */
      sessionGeneration?: SttEventContext['sessionGeneration'];
      /** 中文：完整会话身份；用于 Renderer 侧再次校验并发隔离。 */
      context?: SttEventContext;
      /** 中文：结果所属的稳定分段身份；业务去重不依赖 Provider 名称。 */
      segmentIdentity?: SttTranscriptSegmentIdentity;
      /** 中文：Provider 原始诊断元数据；不参与业务分派。 */
      providerMeta?: SttEventProviderMeta;
    }
  | {
      kind: 'error';
      error: unknown;
      /** 中文：产生该事件的 STT 会话代际。 */
      sessionGeneration?: SttEventContext['sessionGeneration'];
      /** 中文：完整会话身份；用于 Renderer 侧再次校验并发隔离。 */
      context?: SttEventContext;
      /** 中文：Provider 原始诊断元数据；不参与业务分派。 */
      providerMeta?: SttEventProviderMeta;
    };

/**
 * Unified STT configuration for cross-provider adapters.
 */
export type SttUnifiedConfig = {
  deviceId?: string;
  language?: string;
  silenceMs?: number;
  audio?: {
    sampleRate: number;
    channels: number;
    bitDepth: number;
  };
  providerSpecific?: Record<string, unknown>;
};

/**
 * Unified STT event bridge supporting a single event stream.
 */
export type SttUnifiedEventBridge = {
  onEvent: (listener: (event: SttUnifiedEvent) => void) => () => void;
};

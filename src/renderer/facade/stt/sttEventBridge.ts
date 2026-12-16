import type {
  SttEventContext,
  SttEventProviderMeta,
  SttTextMode,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';

/** 中文：Renderer 订阅的公共 STT 事件桥；文本已在 Preload 边界完成投影。 */
export type SttEventBridge = {
  /** 中文：订阅已经具备追加或替换语义的临时文本事件。 */
  onPartial: (
    listener: (
      /** 中文：Preload 投影后的 partial 文本。 */
      text: string,
      /** 中文：产生该事件的 STT 会话身份。 */
      context?: SttEventContext,
      /** 中文：Provider 诊断元数据，不参与业务分派。 */
      providerMeta?: SttEventProviderMeta,
      /** 中文：结果所属的稳定识别分段身份。 */
      segmentIdentity?: SttTranscriptSegmentIdentity,
      /** 中文：当前临时文本是追加增量还是替换快照。 */
      textMode?: SttTextMode
    ) => void
  ) => () => void;
  /** 中文：订阅已经具备公共文本语义的最终事件。 */
  onFinal: (
    listener: (
      /** 中文：Preload 投影后的 final 文本。 */
      text: string,
      /** 中文：产生该事件的 STT 会话身份。 */
      context?: SttEventContext,
      /** 中文：Provider 诊断元数据，不参与业务分派。 */
      providerMeta?: SttEventProviderMeta,
      /** 中文：结果所属的稳定识别分段身份。 */
      segmentIdentity?: SttTranscriptSegmentIdentity,
      /** 中文：当前文本的追加或替换语义。 */
      textMode?: SttTextMode
    ) => void
  ) => () => void;
  /** 中文：订阅已经按公共错误契约归一化的错误事件。 */
  onError: (
    listener: (
      /** 中文：公共 STT 错误。 */
      error: unknown,
      /** 中文：产生该错误的 STT 会话身份。 */
      context?: SttEventContext,
      /** 中文：Provider 诊断元数据，不参与业务分派。 */
      providerMeta?: SttEventProviderMeta,
      /** 中文：错误关联的识别分段身份。 */
      segmentIdentity?: SttTranscriptSegmentIdentity
    ) => void
  ) => () => void;
};

import type { SttServiceExecutionKind } from 'shared/stt/providerCapabilities';

/** 中文：Pending STT 面板消费的展示策略，不包含 Provider 或设置状态。 */
export type SttPresentationPolicy = Readonly<{
  /** 中文：partial 是否直接作为编辑区的行内临时文本展示。 */
  inlinePartial: boolean;
  /** 中文：是否显示按次服务使用的转写操作浮层。 */
  showTranscriptOverlay: boolean;
  /** 中文：是否在面板头部显示持续监听电平状态。 */
  showMicIndicator: boolean;
  /** 中文：是否显示一句话识别的句窗音频捕获模块。 */
  showAudioCapturePanel: boolean;
}>;

/**
 * 中文：按冻结的 STT 执行形态选择展示策略。
 *
 * 缺失执行形态时按 unary 处理，保持非主屏旧调用方的既有展示行为；
 * 主屏运行时始终传入冻结 Route 的 executionKind。
 */
export const resolveSttPresentationPolicy = (
  /** 中文：设置边界冻结的 STT Service 执行形态。 */
  executionKind: SttServiceExecutionKind | null | undefined
): SttPresentationPolicy => {
  if (executionKind === 'unary') {
    return {
      inlinePartial: true,
      showTranscriptOverlay: false,
      showMicIndicator: false,
      showAudioCapturePanel: true,
    };
  }
  if (executionKind === 'local_session' || executionKind === 'streaming') {
    return {
      inlinePartial: true,
      showTranscriptOverlay: false,
      showMicIndicator: true,
      showAudioCapturePanel: false,
    };
  }
  return {
    inlinePartial: false,
    showTranscriptOverlay: true,
    showMicIndicator: false,
    showAudioCapturePanel: true,
  };
};

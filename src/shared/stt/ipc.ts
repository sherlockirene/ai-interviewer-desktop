// Shared IPC channel names for STT main/preload bridging.

export const STT_IPC_CHANNELS = {
  start: 'stt:start',
  sendAudio: 'stt:send-audio',
  stop: 'stt:stop',
  cancel: 'stt:cancel',
  rotateTranscriptSegmentAtSend: 'stt:rotate-transcript-segment-at-send',
  updateConfig: 'stt:update-config',
  listDevices: 'stt:list-devices',
  /** 中文：请求 macOS Speech 使用 URL 识别一个已关闭音频文件。 */
  transcribeFile: 'stt:transcribe-file',
  /** 中文：按稳定请求 ID 取消 macOS 已关闭音频文件识别。 */
  cancelFileTranscription: 'stt:cancel-file-transcription',
  partial: 'stt:partial',
  final: 'stt:final',
  macosTranscript: 'stt:macos-transcript',
  error: 'stt:error',
  /** 中文：本地模型 STT 会话启动请求。 */
  sherpaOnnxStart: 'stt:sherpa-onnx:start',
  /** 中文：向指定本地模型 STT 会话发送 PCM 请求。 */
  sherpaOnnxSendAudio: 'stt:sherpa-onnx:send-audio',
  /** 中文：完成指定本地模型 STT 会话并获取最终文本。 */
  sherpaOnnxFinish: 'stt:sherpa-onnx:finish',
  /** 中文：取消并释放指定本地模型 STT 会话。 */
  sherpaOnnxClose: 'stt:sherpa-onnx:close',
} as const;

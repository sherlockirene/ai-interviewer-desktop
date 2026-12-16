// macOS Speech Main 层内部事件契约。
import type { Logger } from 'lib/logger/Logger';
import type {
  MacosNativeErrorEnvelope,
  MacosNativeTranscriptEnvelope,
} from 'shared/stt/macosNativeTranscriptEvent';

/** 原生识别事件最终汇入现有 STT IPC 的处理器集合。 */
export interface SttEventHandlers {
  logger: Logger;
  onPartial: (event: MacosNativeTranscriptEnvelope) => void;
  onFinal: (event: MacosNativeTranscriptEnvelope) => void;
  onError: (error: MacosNativeErrorEnvelope) => void;
}

// macOS Speech 原生模块与 Main 层之间的强类型契约。
import type { AppError } from 'shared/appError';
import type { MacosNativeTranscriptEvent } from 'shared/stt/macosNativeTranscriptEvent';
import type {
  MacosSttAuthorizationStatus,
  SttAudioInput,
  SttInputDevice,
  SttTranscriptBoundary,
} from 'shared/stt/types';

/** 原生识别启动参数；只包含 macOS Speech 运行时实际消费的字段。 */
export interface MacSpeechNativeConfig {
  /** 中文：固定为公共 STT Source 推送的外部音频模式。 */
  inputMode: 'external_audio';
  /** 中文：外部音频输入的采样率；缺省使用 STT 公共默认值。 */
  sampleRate?: number;
  /** 中文：外部音频输入的声道数；缺省使用单声道。 */
  channels?: number;
  /** 中文：原生 Speech 使用的语言；缺省使用系统默认语言。 */
  language?: string;
  /** 中文：静音多久后封存当前识别分段，单位为毫秒。 */
  autoCommitSilenceMs?: number;
}

/** 识别过程中允许热更新的最小配置。 */
export interface MacSpeechNativeMutableConfig {
  autoCommitSilenceMs: number;
}

/** 中文：macOS 原生 URL 识别一个已关闭音频文件时的输入。 */
export interface MacSpeechNativeFileRequest {
  /** 中文：用于取消和跨层诊断关联的稳定请求 ID。 */
  requestId: string;
  /** 中文：已关闭 WAV 文件的绝对路径。 */
  storageRef: string;
  /** 中文：本次文件任务冻结的识别语言。 */
  language?: string;
}

/** 中文：macOS 原生文件识别返回的统一最终文本。 */
export interface MacSpeechNativeFileResult {
  /** 中文：与输入一一对应的稳定请求 ID。 */
  requestId: string;
  /** 中文：Apple Speech 对完整文件返回的最终文本。 */
  text: string;
}

/** 原生线程向 Main 层投递的事件回调集合。 */
export interface MacSpeechNativeHandlers {
  onPartial: (event: MacosNativeTranscriptEvent) => void;
  onFinal: (event: MacosNativeTranscriptEvent) => void;
  onError: (error: AppError) => void;
}

/** 原生模块唯一公开接口，屏蔽 Swift/N-API 的具体实现。 */
export interface MacSpeechNativeBinding {
  getAuthorizationStatus(): Promise<MacosSttAuthorizationStatus>;
  requestAuthorization(): Promise<MacosSttAuthorizationStatus>;
  listInputDevices(): Promise<SttInputDevice[]>;
  start(
    /** 中文：原生 Speech 启动配置；可指定由外部统一来源供给音频。 */
    config: MacSpeechNativeConfig,
    handlers: MacSpeechNativeHandlers
  ): Promise<void>;
  /** 中文：把公共来源产生的统一音频片段交给原生 Speech 会话。 */
  sendAudio(
    /** 中文：当前冻结会话对应的 WAV/PCM 音频片段。 */
    input: SttAudioInput
  ): Promise<void>;
  updateConfig(config: MacSpeechNativeMutableConfig): void;
  /** 中文：原子退休当前识别分段；保持 Speech 监听并返回退休水位。 */
  rotateTranscriptSegmentAtSend(): SttTranscriptBoundary | null;
  /** 中文：使用原生 URL 请求转写一个已关闭文件，不复用实时音频引擎。 */
  transcribeFile(
    /** 中文：已关闭文件的路径、语言和稳定请求 ID。 */
    input: MacSpeechNativeFileRequest
  ): Promise<MacSpeechNativeFileResult>;
  /** 中文：按稳定请求 ID取消一个正在进行的原生文件识别任务。 */
  cancelFileTranscription(
    /** 中文：需要精确取消的文件请求 ID。 */
    requestId: string
  ): void;
  /** 中文：正常结束原生识别，并返回停止阶段确认的最终分段事件。 */
  stop(): Promise<MacosNativeTranscriptEvent | null>;
  /** 中文：立即取消原生识别，不等待最终分段；用于用户取消和异常收口。 */
  cancel(): Promise<void>;
  shutdown(): Promise<void>;
}

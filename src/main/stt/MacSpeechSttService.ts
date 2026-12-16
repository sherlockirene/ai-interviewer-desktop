// 由 Electron Main 持有的 macOS Speech 进程内原生服务。
import { app } from 'electron';

import type {
  MacosNativeTranscriptEvent,
  MacosSttStartInput,
} from 'shared/stt/macosNativeTranscriptEvent';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
} from 'shared/stt/fileTranscription';
import type {
  MacosSttAuthorizationStatus,
  SttAudioInput,
  SttInputDevice,
  SttListenConfig,
  SttTranscriptBoundary,
} from 'shared/stt/types';
import { MacSpeechNativeAdapter } from './macSpeech/nativeAdapter';
import { loadMacSpeechNativeBinding } from './macSpeech/nativeLoader';
import type { MacSpeechNativeBinding } from './macSpeech/nativeTypes';
import { requestNativeAuthorization } from './macSpeech/permissionWorkflow';
import type { SttEventHandlers } from './macSpeech/types';

const createProductionBinding = (): MacSpeechNativeBinding =>
  loadMacSpeechNativeBinding({
    platform: process.platform,
    runtime: process.versions.electron ? 'electron' : 'node',
    projectRoot: app.isPackaged ? process.resourcesPath : process.cwd(),
  });

/**
 * 统一协调权限、设备和识别生命周期，不再创建任何辅助进程。
 */
export class MacSpeechSttService {
  private readonly adapter: MacSpeechNativeAdapter;

  constructor(
    private readonly handlers: SttEventHandlers,
    private readonly binding: MacSpeechNativeBinding = createProductionBinding()
  ) {
    this.adapter = new MacSpeechNativeAdapter(binding, handlers);
  }

  public getAuthorizationStatus(): Promise<MacosSttAuthorizationStatus> {
    return this.binding.getAuthorizationStatus();
  }

  public requestAuthorization(): Promise<MacosSttAuthorizationStatus> {
    return requestNativeAuthorization({
      binding: this.binding,
    });
  }

  public listInputDevices(): Promise<SttInputDevice[]> {
    return this.binding.listInputDevices();
  }

  public async start(input: MacosSttStartInput): Promise<void> {
    const config = input.config;
    if (this.adapter.isRunning()) {
      return;
    }
    if (!config?.audioSource) {
      throw {
        /** 中文：缺失公共音频来源属于冻结路由契约错误。 */
        code: 'provider_not_configured',
        /** 中文：macOS Speech 不允许回退到 Provider 内部采集。 */
        reason: 'stt_audio_source_required',
      };
    }
    // 中文：权限由公共 AuthorizationCenter 在进入本 IPC 前统一检查；此处不重复探测或缓存。
    await this.adapter.start(
      {
        /** 中文：显式音频来源由公共 Source 采集，Provider 只消费外部片段。 */
        inputMode: 'external_audio',
        ...(config?.language ? { language: config.language } : {}),
        ...(typeof config?.autoCommitSilenceMs === 'number'
          ? { autoCommitSilenceMs: config.autoCommitSilenceMs }
          : {}),
      },
      input.context
    );
  }

  /** 中文：把公共 STT 来源片段交给当前 macOS Speech Provider。 */
  public async sendAudio(
    /** 中文：当前冻结会话对应的统一 WAV/PCM 音频片段。 */
    input: SttAudioInput
  ): Promise<void> {
    await this.adapter.sendAudio(input);
  }

  /** 中文：在发送边界原子退休当前原生分段，保持 Speech 会话监听。 */
  public rotateTranscriptSegmentAtSend(): SttTranscriptBoundary | null {
    return this.adapter.rotateTranscriptSegmentAtSend();
  }

  /** 中文：使用 macOS 原生 URL 请求完整转写已关闭音频文件。 */
  public transcribeFile(
    /** 中文：保存音频请求的稳定身份、路径和冻结语言。 */
    input: Pick<SttFileTranscriptionRequest, 'requestId' | 'storageRef' | 'language'>
  ): Promise<SttFileTranscriptionResult> {
    if (this.adapter.isRunning()) {
      return Promise.reject({
        /** 中文：实时 macOS 会话运行时拒绝第二个原生 Speech 任务。 */
        code: 'conflict',
        reason: 'stt_not_idle',
      });
    }
    return this.binding.transcribeFile(input);
  }

  /** 中文：按稳定请求 ID取消 macOS 原生文件识别，不影响其他 STT 会话。 */
  public cancelFileTranscription(
    /** 中文：需要精确取消的保存音频请求 ID。 */
    requestId: string
  ): void {
    this.binding.cancelFileTranscription(requestId);
  }

  public async stop(): Promise<MacosNativeTranscriptEvent | null> {
    return this.adapter.stop();
  }

  public async cancel(): Promise<void> {
    await this.adapter.cancel();
  }

  public async shutdown(): Promise<void> {
    await this.adapter.shutdown();
  }

  public async updateConfig(config: SttListenConfig): Promise<void> {
    if (typeof config.autoCommitSilenceMs !== 'number') {
      return;
    }
    this.adapter.updateConfig({
      autoCommitSilenceMs: config.autoCommitSilenceMs,
    });
  }
}

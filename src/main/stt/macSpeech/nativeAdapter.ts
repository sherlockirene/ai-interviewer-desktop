import type {
  MacosNativeErrorEnvelope,
  MacosNativeTranscriptEnvelope,
} from 'shared/stt/macosNativeTranscriptEvent';
import type { MacosNativeTranscriptEvent } from 'shared/stt/macosNativeTranscriptEvent';
import { isMacosSttDiagnosticEnabled } from 'shared/stt/macosSttDiagnostic';
import type {
  SttAudioInput,
  SttSessionEventContext,
  SttTranscriptBoundary,
} from 'shared/stt/types';
import type {
  MacSpeechNativeBinding,
  MacSpeechNativeConfig,
  MacSpeechNativeHandlers,
  MacSpeechNativeMutableConfig,
} from './nativeTypes';
// 将 macOS Speech 原生事件安全适配到现有 Main 层 STT handlers。
import type { SttEventHandlers } from './types';

/**
 * 管理单个原生识别实例，并通过会话代际隔离停止后的迟到回调。
 */
export class MacSpeechNativeAdapter {
  private running = false;
  private shutdownRequested = false;
  private generation = 0;
  /** 中文：原生启动尚未返回时保留同一个启动操作，避免重复 start。 */
  private startingPromise: Promise<void> | null = null;
  /** 中文：启动竞态中的取消操作，避免启动完成后重复释放原生任务。 */
  private pendingCancelPromise: Promise<void> | null = null;
  /** 中文：正常停止只允许存在一个等待原生终态的操作。 */
  private stopPromise: Promise<MacosNativeTranscriptEvent | null> | null = null;

  constructor(
    private readonly binding: MacSpeechNativeBinding,
    private readonly handlers: SttEventHandlers
  ) {}

  public isRunning(): boolean {
    return this.running;
  }

  public async start(
    /** 中文：原生 Speech 实际消费的本地配置。 */
    config: MacSpeechNativeConfig,
    /** 中文：本次原生会话必须携带的公共 STT 身份。 */
    context: SttSessionEventContext
  ): Promise<void> {
    if (this.running || this.shutdownRequested) {
      return;
    }
    if (this.startingPromise) {
      await this.startingPromise;
      return;
    }
    const generation = ++this.generation;
    const startOperation = (async () => {
      await this.binding.start(config, {
        onPartial: text => {
          if (this.isCurrent(generation)) {
            this.logTranscript(text);
            const event: MacosNativeTranscriptEnvelope = {
              event: text,
              context,
            };
            this.handlers.onPartial(event);
          }
        },
        onFinal: text => {
          if (this.isCurrent(generation)) {
            this.logTranscript(text);
            const event: MacosNativeTranscriptEnvelope = {
              event: text,
              context,
            };
            this.handlers.onFinal(event);
          }
        },
        onError: error => {
          if (this.isCurrent(generation)) {
            const event: MacosNativeErrorEnvelope = {
              error,
              context,
            };
            this.handlers.onError(event);
          }
        },
      });
      if (generation === this.generation && !this.shutdownRequested) {
        this.running = true;
        return;
      }
      // 中文：stop 已经先于 start 返回时，禁止这次启动成为活动会话；若 stop
      // 尚未发出则在此补发一次底层停止，确保不会遗留原生任务。
      if (!this.pendingCancelPromise) {
        await this.binding.cancel();
      }
    })();
    this.startingPromise = startOperation;
    try {
      await startOperation;
    } finally {
      if (this.startingPromise === startOperation) {
        this.startingPromise = null;
      }
    }
  }

  public updateConfig(config: MacSpeechNativeMutableConfig): void {
    if (!this.running || this.shutdownRequested) {
      return;
    }
    this.binding.updateConfig(config);
  }

  /** 中文：把公共音频来源的片段转发给当前原生 Speech 会话。 */
  public async sendAudio(
    /** 中文：当前冻结会话对应的统一 WAV/PCM 音频片段。 */
    input: SttAudioInput
  ): Promise<void> {
    if (!this.running || this.shutdownRequested) {
      throw {
        code: 'conflict',
        reason: 'stt_not_running',
      };
    }
    await this.binding.sendAudio(input);
  }

  /** 中文：在发送边界原子退休当前识别分段，保持 Speech 会话监听。 */
  public rotateTranscriptSegmentAtSend(): SttTranscriptBoundary | null {
    if (!this.running || this.shutdownRequested) {
      return null;
    }
    return this.binding.rotateTranscriptSegmentAtSend();
  }

  public async stop(): Promise<MacosNativeTranscriptEvent | null> {
    if (this.stopPromise) {
      return this.stopPromise;
    }
    if (this.startingPromise) {
      if (this.pendingCancelPromise) {
        // 中文：启动竞态中已有取消操作时，复用它，禁止重复触发原生 cancel。
        await this.pendingCancelPromise.catch(() => undefined);
        return null;
      }
      this.running = false;
      this.generation += 1;
      const starting = this.startingPromise;
      const stopping = this.binding.cancel();
      this.pendingCancelPromise = stopping;
      try {
        await Promise.allSettled([starting, stopping]);
        await stopping.catch(() => undefined);
        return null;
      } finally {
        if (this.pendingCancelPromise === stopping) {
          this.pendingCancelPromise = null;
        }
      }
    }
    if (!this.running) {
      return null;
    }
    const stopping = (async () => {
      try {
        // 中文：保持当前代际直到原生 stop 返回，允许最后一条 final 事件正常交付。
        return await this.binding.stop();
      } finally {
        this.running = false;
        this.generation += 1;
      }
    })();
    this.stopPromise = stopping;
    try {
      return await stopping;
    } finally {
      if (this.stopPromise === stopping) {
        this.stopPromise = null;
      }
    }
  }

  public async cancel(): Promise<void> {
    if (this.startingPromise) {
      if (this.pendingCancelPromise) {
        await this.pendingCancelPromise.catch(() => undefined);
        return;
      }
      this.running = false;
      this.generation += 1;
      const starting = this.startingPromise;
      const cancelling = this.binding.cancel();
      this.pendingCancelPromise = cancelling;
      try {
        await Promise.allSettled([starting, cancelling]);
      } finally {
        if (this.pendingCancelPromise === cancelling) {
          this.pendingCancelPromise = null;
        }
      }
      return;
    }
    if (!this.running) {
      return;
    }
    this.running = false;
    this.generation += 1;
    await this.binding.cancel();
  }

  public async shutdown(): Promise<void> {
    if (this.shutdownRequested) {
      return;
    }
    this.shutdownRequested = true;
    this.running = false;
    this.generation += 1;
    await this.binding.shutdown();
  }

  private isCurrent(generation: number): boolean {
    return (
      this.running && !this.shutdownRequested && generation === this.generation
    );
  }

  private logTranscript(
    event: Parameters<MacSpeechNativeHandlers['onPartial']>[0]
  ): void {
    if (!isMacosSttDiagnosticEnabled()) {
      return;
    }
    this.handlers.logger.debug('[stt:macos:diag] native-emitted', {
      sessionId: event.sessionId,
      segmentId: event.segmentId,
      revision: event.revision,
      kind: event.kind,
      sourceLength: event.text.length,
    });
  }
}

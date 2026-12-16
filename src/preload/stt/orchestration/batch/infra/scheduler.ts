// scheduler coordinates partial/final batch transcriptions.
import type { AppError } from 'shared/appError';
import type { SttAudioInput } from 'shared/stt/types';
import type { CommitOptions } from '../../../runtime/execution/sentenceCommitExecution';
import { runSentenceCommitTranscription } from '../../../runtime/execution/sentenceCommitExecution';
import {
  type StreamingExecutionRequestContext,
  runStreamingTranscription,
} from '../../../runtime/execution/streamingExecution';
import type { SttBatchBuffer } from './buffer';
import type { SttBatchTranscribeOptions } from './client';

const PARTIAL_INTERVAL_MS = 3500;
const PARTIAL_WINDOW_SECONDS = 6;

type SchedulerDeps = {
  /** 中文：当前调度会话冻结的 Provider 标识，用于日志和诊断。 */
  getProviderId: () => string;
  /** 中文：当前 Registry 声明的单次音频最大字节数。 */
  getMaxAudioBytes: () => number | undefined;
  buffer: SttBatchBuffer;
  /** 中文：通过活动 STT 会话执行器提交音频操作。 */
  executeTranscription: (
    /** 中文：调度器生成的音频快照。 */
    input: SttAudioInput,
    /** 中文：本次音频操作的阶段和稳定身份。 */
    options: SttBatchTranscribeOptions,
    /** 中文：本次请求的取消与会话身份上下文。 */
    requestContext: StreamingExecutionRequestContext
  ) => Promise<{ text: string }>;
  /** 中文：把调度结果交给活动会话执行器的唯一事件出口。 */
  publishEvent: (event: {
    /** 中文：当前音频操作的统一交付阶段。 */
    phase: 'partial' | 'final' | 'error' | 'failed' | 'cancelled' | 'timeout';
    /** 中文：成功交付的识别文本；错误时为空字符串。 */
    text: string;
    /** 中文：策略或 Provider 失败时的应用错误。 */
    error?: AppError;
  }) => boolean;
  isAbortError: (error: unknown) => boolean;
  mapProviderError: (error: unknown) => AppError;
};

/**
 * Manages timed partial requests and finalization requests.
 */
export class SttBatchScheduler {
  private readonly buffer: SttBatchBuffer;
  private readonly getProviderId: () => string;
  private readonly getMaxAudioBytes: SchedulerDeps['getMaxAudioBytes'];
  private readonly executeTranscription: SchedulerDeps['executeTranscription'];
  private readonly publishEvent: SchedulerDeps['publishEvent'];
  private readonly isAbortError: (error: unknown) => boolean;
  private readonly mapProviderError: (error: unknown) => AppError;
  private partialTimer: ReturnType<typeof setInterval> | null = null;
  private activeController: AbortController | null = null;
  private activeRequestId = 0;
  private commitRequestId = 0;
  private partialInFlight = false;

  constructor(deps: SchedulerDeps) {
    this.buffer = deps.buffer;
    this.getProviderId = deps.getProviderId;
    this.getMaxAudioBytes = deps.getMaxAudioBytes;
    this.executeTranscription = deps.executeTranscription;
    this.publishEvent = deps.publishEvent;
    this.isAbortError = deps.isAbortError;
    this.mapProviderError = deps.mapProviderError;
  }

  public startPartialTimer(): void {
    this.clearPartialTimer();
    this.partialTimer = setInterval(() => {
      void this.runPartialTranscription();
    }, PARTIAL_INTERVAL_MS);
  }

  public clearPartialTimer(): void {
    if (!this.partialTimer) {
      return;
    }
    clearInterval(this.partialTimer);
    this.partialTimer = null;
  }

  public cancelRequests(): void {
    this.activeRequestId += 1;
    this.activeController?.abort();
    this.activeController = null;
    this.partialInFlight = false;
  }

  public async runPartialTranscription(): Promise<void> {
    if (this.partialInFlight) {
      return;
    }
    this.partialInFlight = true;
    try {
      await runStreamingTranscription(
        {
          getProviderId: this.getProviderId,
          executeTranscription: this.executeTranscription,
          getSnapshot: seconds => this.buffer.getSnapshot(seconds),
          publishEvent: this.publishEvent,
          isAbortError: this.isAbortError,
          mapProviderError: this.mapProviderError,
          acquireRequestContext: () => this.acquireRequestContext(),
        },
        {
          segmentKind: 'partial',
          partialWindowSeconds: PARTIAL_WINDOW_SECONDS,
        }
      );
    } finally {
      this.partialInFlight = false;
    }
  }

  public async runFinalTranscription(): Promise<void> {
    await runStreamingTranscription(
      {
        getProviderId: this.getProviderId,
        executeTranscription: this.executeTranscription,
        getSnapshot: seconds => this.buffer.getSnapshot(seconds),
        publishEvent: this.publishEvent,
        isAbortError: this.isAbortError,
        mapProviderError: this.mapProviderError,
        acquireRequestContext: () => this.acquireRequestContext(),
      },
      {
        segmentKind: 'final',
      }
    );
  }

  public async runCommitTranscription(
    options: CommitOptions
  ): Promise<string | undefined> {
    return runSentenceCommitTranscription(
      {
        /** 中文：把当前调度会话冻结的 Provider 标识传给句窗策略。 */
        getProviderId: this.getProviderId,
        /** 中文：句窗大小上限来自 Provider 能力声明，不在执行器内硬编码。 */
        getMaxAudioBytes: this.getMaxAudioBytes,
        buffer: this.buffer,
        executeTranscription: this.executeTranscription,
        publishEvent: this.publishEvent,
        isAbortError: this.isAbortError,
        mapProviderError: this.mapProviderError,
        nextCommitRequestId: () => {
          this.commitRequestId += 1;
          return this.commitRequestId;
        },
        acquireRequestContext: () => this.acquireRequestContext(),
      },
      options
    );
  }

  private acquireRequestContext(): StreamingExecutionRequestContext {
    this.activeRequestId += 1;
    const requestId = this.activeRequestId;
    this.activeController?.abort();
    this.activeController = new AbortController();

    return {
      /** 中文：调度器为当前请求生成的稳定标识。 */
      requestId: `stt-batch-${requestId}`,
      signal: this.activeController.signal,
      isCurrent: () => requestId === this.activeRequestId,
      release: () => {
        if (requestId === this.activeRequestId) {
          this.activeController = null;
        }
      },
    };
  }
}

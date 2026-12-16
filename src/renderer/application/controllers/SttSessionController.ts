// SttSessionController manages continuous listening state and transcript updates.
import type { SttState } from '../types/InterviewApplicationTypes';
import {
  clampWindowBufferedSec,
  clampWindowDurationSec,
} from './sttSession/providerPolicy';
import {
  buildClearTranscriptState,
  buildIdleState,
  buildListeningFinalState,
  buildListeningPartialState,
  buildListeningState,
  buildResetState,
} from './sttSession/sessionLifecycle';

/**
 */
export class SttSessionController {
  private state: SttState = {
    status: 'idle',
    questionDisplayMode: 'raw',
  };

  /**
   */
  public getState(): SttState {
    return this.state;
  }

  /**
   * 记录启停操作，避免稳定 listening 状态尚未变化时重复触发音频 IO。
   */
  public setOperation(value: 'idle' | 'starting' | 'stopping'): boolean {
    const current = this.state.operation ?? 'idle';
    // 启动允许被用户取消；其余进行中的操作仍互斥，避免重复音频 IO。
    const cancelsStart = current === 'starting' && value === 'stopping';
    if (
      current === value ||
      (current !== 'idle' && value !== 'idle' && !cancelsStart)
    ) {
      return false;
    }
    if (value === 'idle') {
      const { operation: _operation, ...stableState } = this.state;
      this.state = stableState;
      return true;
    }
    this.state = { ...this.state, operation: value };
    return true;
  }

  /**
   * Starts listening and clears transient error metadata.
   */
  public startListening(): boolean {
    if (this.state.status === 'listening') {
      return false;
    }
    this.state = buildListeningState(this.state);
    if (this.state.commitFailed) {
      this.state = {
        ...this.state,
        commitFailed: false,
      };
    }
    return true;
  }

  /**
   * Stops listening without discarding the last final transcript.
   */
  public stopListening(): boolean {
    if (this.state.status === 'idle') {
      return false;
    }
    this.state = buildIdleState(this.state);
    return true;
  }

  /**
   * Updates partial text while listening.
   */
  public setPartialText(
    text: string,
    options: { replace?: boolean } = {}
  ): boolean {
    if (this.state.status !== 'listening') {
      return false;
    }
    const normalized = text.trimEnd();
    if (options.replace) {
      this.state = buildListeningPartialState(
        this.state,
        normalized || undefined
      );
      return true;
    }
    const previous = this.state.partialText ?? '';
    const next = normalized ? `${previous}${normalized}` : '';
    this.state = buildListeningPartialState(this.state, next || undefined);
    return true;
  }

  /**
   * Commits a final transcript while listening.
   */
  public setFinalText(text: string): boolean {
    if (this.state.status !== 'listening') {
      return false;
    }
    // 中文：公共边界已经把累计/改写文本投影为业务可消费文本，Controller 不再二次猜测。
    const normalized = text.trimEnd();
    this.state = buildListeningFinalState(
      this.state,
      (normalized || this.state.finalText) ?? '',
      undefined
    );
    return true;
  }

  /**
   * Updates the formatted transcript for alternate display.
   */
  public setFormattedFinalText(text: string | null): boolean {
    const normalized = text?.trim() || '';
    const formattedFinalText = normalized || undefined;
    if (this.state.formattedFinalText === formattedFinalText) {
      return false;
    }
    this.state = {
      ...this.state,
      formattedFinalText,
      questionDisplayMode: formattedFinalText
        ? (this.state.questionDisplayMode ?? 'raw')
        : 'raw',
    };
    return true;
  }

  /**
   * Toggles the preferred question display mode.
   */
  public toggleQuestionDisplayMode(): boolean {
    if (!this.state.finalText || !this.state.formattedFinalText) {
      this.state = {
        ...this.state,
        questionDisplayMode: 'raw',
      };
      return false;
    }
    this.state = {
      ...this.state,
      questionDisplayMode:
        this.state.questionDisplayMode === 'formatted' ? 'raw' : 'formatted',
    };
    return true;
  }

  /**
   * Clears to the idle baseline and removes transient text.
   */
  public reset(): void {
    const { operation: _operation, ...stableState } = buildResetState(
      this.state
    );
    this.state = stableState;
  }

  /**
   * Clears transcript buffers while preserving the current listen status.
   */
  public clearTranscript(): void {
    this.state = buildClearTranscriptState(this.state);
  }

  public setWindowDurationSec(value: number): boolean {
    const next = clampWindowDurationSec(value);
    if (this.state.windowDurationSec === next) {
      return false;
    }
    this.state = {
      ...this.state,
      windowDurationSec: next,
    };
    return true;
  }

  public setWindowBufferedSec(value: number): boolean {
    const duration = this.state.windowDurationSec ?? 60;
    const next = clampWindowBufferedSec(value, duration);
    if (this.state.windowBufferedSec === next) {
      return false;
    }
    this.state = {
      ...this.state,
      windowBufferedSec: next,
    };
    return true;
  }

  public setCommitInFlight(value: boolean): boolean {
    if (this.state.commitInFlight === value) {
      return false;
    }
    this.state = {
      ...this.state,
      commitInFlight: value,
    };
    return true;
  }

  public setCommitFailed(value: boolean): boolean {
    if (this.state.commitFailed === value) {
      return false;
    }
    this.state = {
      ...this.state,
      commitFailed: value,
    };
    return true;
  }

  public markWindowCommitCompleted(timestamp = Date.now()): boolean {
    const nextState: SttState = {
      ...this.state,
      commitInFlight: false,
      commitFailed: false,
      lastCommitAt: timestamp,
      windowBufferedSec: 0,
    };
    if (
      this.state.lastCommitAt === nextState.lastCommitAt &&
      this.state.windowBufferedSec === nextState.windowBufferedSec &&
      this.state.commitInFlight === nextState.commitInFlight
    ) {
      return false;
    }
    this.state = nextState;
    return true;
  }
}

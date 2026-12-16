// interviewPendingQuestion manages pending question lifecycle and acceptance.
import type { Logger } from 'lib/logger/Logger';
import {
  buildMacosSttDiagnosticMeta,
  isMacosSttDiagnosticEnabled,
  resolveMacosSttDiagnosticCorrelation,
} from 'shared/stt/macosSttDiagnostic';
import type { SttTranscriptSegmentIdentity } from 'shared/stt/types';
import type {
  AcceptedPendingQuestion,
  PendingQuestion,
} from '../../../types/InterviewApplicationTypes';
import {
  mergePendingQuestionWithFinalText,
  normalizePendingQuestionText,
  resolvePendingQuestionDelta,
} from './pendingQuestionMerge';

export type PendingQuestionDeps = {
  logger: Logger;
  notify: () => void;
  createCardId: () => string;
};

/** 中文：STT final 的稳定分段身份，用于区分重放和用户真实重复发言。 */
export type SttPendingSegmentIdentity = SttTranscriptSegmentIdentity;

/**
 * Encapsulates pending question updates and acceptance decisions.
 */
export class InterviewPendingQuestionManager {
  private readonly logger: Logger;
  private readonly notify: () => void;
  private readonly createCardId: () => string;
  private pendingQuestion?: PendingQuestion;
  private acceptedPendingQuestion?: AcceptedPendingQuestion;
  private lastSttAppendSnapshot?: PendingQuestion;
  private lastSttAppendText: string | null = null;
  private staleReplayGuardNormalizedText: string | null = null;
  /** 中文：最近一次带稳定身份的 STT 会话，用于分段幂等。 */
  private segmentSessionId: string | null = null;
  /** 中文：已经交付给业务的 STT 分段编号。 */
  private readonly confirmedSegmentIds = new Set<number>();

  constructor(deps: PendingQuestionDeps) {
    this.logger = deps.logger;
    this.notify = deps.notify;
    this.createCardId = deps.createCardId;
  }

  public getPendingQuestion(): PendingQuestion | undefined {
    return this.pendingQuestion;
  }

  public getAcceptedPendingQuestion(): AcceptedPendingQuestion | undefined {
    return this.acceptedPendingQuestion;
  }

  public setPendingQuestion(text: string, source: 'user'): void {
    this.pendingQuestion = {
      text,
      source,
      timestamp: Date.now(),
    };
    this.lastSttAppendSnapshot = undefined;
    this.lastSttAppendText = null;
    this.staleReplayGuardNormalizedText = null;
    this.notify();
  }

  /**
   * Appends normalized STT final deltas to the pending question.
   */
  public appendFromStt(
    finalText: string,
    segmentIdentity?: SttPendingSegmentIdentity
  ): void {
    const trimmed = finalText.trim();
    if (!trimmed) {
      return;
    }
    if (segmentIdentity) {
      if (segmentIdentity.sessionId !== this.segmentSessionId) {
        this.segmentSessionId = segmentIdentity.sessionId;
        this.confirmedSegmentIds.clear();
      }
      if (this.confirmedSegmentIds.has(segmentIdentity.segmentId)) return;
      this.confirmedSegmentIds.add(segmentIdentity.segmentId);
    }
    const normalizedTrimmed = normalizePendingQuestionText(trimmed);
    if (!this.pendingQuestion && this.staleReplayGuardNormalizedText) {
      if (normalizedTrimmed === this.staleReplayGuardNormalizedText) {
        this.staleReplayGuardNormalizedText = null;
        return;
      }
      this.staleReplayGuardNormalizedText = null;
    }
    const delta = segmentIdentity
      ? trimmed
      : resolvePendingQuestionDelta(
          this.pendingQuestion?.text ?? this.lastSttAppendText,
          trimmed
        );
    if (!delta) {
      return;
    }
    this.lastSttAppendSnapshot = this.pendingQuestion
      ? { ...this.pendingQuestion }
      : undefined;
    const nextText = this.pendingQuestion
      ? segmentIdentity
        ? this.pendingQuestion.text.trim()
          ? `${this.pendingQuestion.text.trim()}, ${trimmed}`
          : trimmed
        : mergePendingQuestionWithFinalText(this.pendingQuestion.text, trimmed)
      : delta;
    const correlation = resolveMacosSttDiagnosticCorrelation(trimmed);
    if (segmentIdentity) {
      if (isMacosSttDiagnosticEnabled()) {
        this.logger.debug('[stt:macos:diag] pending-applied', {
          sessionId: segmentIdentity.sessionId,
          segmentId: segmentIdentity.segmentId,
          revision: segmentIdentity.revision ?? null,
          kind: 'final',
          sourceLength: trimmed.length,
          pendingBeforeLength: this.pendingQuestion?.text.length ?? 0,
          pendingAfterLength: nextText.length,
          applied: true,
        });
      }
    }
    if (correlation && isMacosSttDiagnosticEnabled()) {
      const safeMeta = buildMacosSttDiagnosticMeta({
        ...correlation,
        kind: 'final',
        text: trimmed,
        baseline: this.pendingQuestion?.text ?? '',
        decision: 'append_final',
        outputText: nextText,
      });
      this.logger.debug('[stt:macos:diag] pending-applied', {
        ...safeMeta,
        applied: true,
      });
    }
    const timestamp = Date.now();
    this.pendingQuestion = {
      text: nextText,
      source: 'stt',
      timestamp,
    };
    this.lastSttAppendText = trimmed;
    this.logger.info('pending_question_created', {
      timestamp,
      source: 'stt',
    });
  }

  public acceptPendingQuestion(
    mode: 'create' | 'reuse',
    /** 中文：可选的提交时 Pending 时间戳；用于忽略迟到的旧接受动作。 */
    expectedTimestamp?: number
  ): void {
    if (
      !this.pendingQuestion ||
      (expectedTimestamp !== undefined &&
        this.pendingQuestion.timestamp !== expectedTimestamp)
    ) {
      return;
    }
    const acceptedSnapshot = this.pendingQuestion;
    if (mode === 'create') {
      this.staleReplayGuardNormalizedText =
        acceptedSnapshot.source === 'stt'
          ? normalizePendingQuestionText(acceptedSnapshot.text)
          : null;
      this.lastSttAppendText =
        acceptedSnapshot.source === 'stt' ? acceptedSnapshot.text : null;
      const cardId = this.createCardId();
      this.acceptedPendingQuestion = {
        cardId,
        questionText: acceptedSnapshot.text,
        timestamp: Date.now(),
      };
    } else {
      this.staleReplayGuardNormalizedText = null;
      this.acceptedPendingQuestion = undefined;
      this.lastSttAppendText = null;
    }
    this.pendingQuestion = undefined;
    this.lastSttAppendSnapshot = undefined;
    this.logger.info('pending_question_accepted', {
      timestamp: Date.now(),
      source: 'user',
    });
    this.notify();
  }

  public dismissPendingQuestion(
    /** 中文：可选的提交时 Pending 时间戳；用于忽略迟到的旧清理动作。 */
    expectedTimestamp?: number
  ): boolean {
    if (
      !this.pendingQuestion ||
      (expectedTimestamp !== undefined &&
        this.pendingQuestion.timestamp !== expectedTimestamp)
    ) {
      return false;
    }
    const dismissedSnapshot = this.pendingQuestion;
    this.pendingQuestion = undefined;
    this.lastSttAppendSnapshot = undefined;
    if (dismissedSnapshot.source === 'stt') {
      this.lastSttAppendText = dismissedSnapshot.text;
      this.staleReplayGuardNormalizedText = normalizePendingQuestionText(
        dismissedSnapshot.text
      );
    } else {
      this.lastSttAppendText = null;
      this.staleReplayGuardNormalizedText = null;
    }
    this.logger.info('pending_question_dismissed', {
      timestamp: Date.now(),
      source: 'user',
    });
    this.notify();
    return true;
  }

  public undoLastSttAppend(): void {
    if (!this.pendingQuestion || this.pendingQuestion.source !== 'stt') {
      this.lastSttAppendSnapshot = undefined;
      return;
    }
    const snapshot = this.lastSttAppendSnapshot;
    this.pendingQuestion = snapshot ? { ...snapshot } : undefined;
    this.lastSttAppendSnapshot = undefined;
    this.lastSttAppendText = this.pendingQuestion?.text ?? null;
    this.logger.info('pending_question_undo', {
      timestamp: Date.now(),
      source: 'user',
    });
    this.notify();
  }

  public clearSttAppendContext(): void {
    this.lastSttAppendSnapshot = undefined;
    this.lastSttAppendText = null;
    this.staleReplayGuardNormalizedText = null;
  }

  public reset(): void {
    this.pendingQuestion = undefined;
    this.acceptedPendingQuestion = undefined;
    this.lastSttAppendSnapshot = undefined;
    this.lastSttAppendText = null;
    this.staleReplayGuardNormalizedText = null;
  }
}

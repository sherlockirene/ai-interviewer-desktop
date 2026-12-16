// Unit tests for InterviewPendingQuestionManager STT append semantics.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMacosSttDiagnosticSession } from 'shared/stt/macosSttDiagnostic';

import { InterviewPendingQuestionManager } from '../handlers/interviewPendingQuestion';

const createManager = () => {
  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  const notify = vi.fn();
  const manager = new InterviewPendingQuestionManager({
    logger,
    notify,
    createCardId: () => 'card-1',
  });
  return { manager, notify, logger };
};
const originalDiagnostic = process.env.MACOS_STT_DIAGNOSTIC;

describe('InterviewPendingQuestionManager', () => {
  afterEach(() => {
    process.env.MACOS_STT_DIAGNOSTIC = originalDiagnostic;
  });
  it('deduplicates the same macOS segment but allows the same phrase in a later segment', () => {
    const { manager } = createManager();

    manager.appendFromStt('重复内容', { sessionId: 's1', segmentId: 1 });
    manager.appendFromStt('重复内容', { sessionId: 's1', segmentId: 1 });
    manager.appendFromStt('重复内容', { sessionId: 's1', segmentId: 2 });

    expect(manager.getPendingQuestion()?.text).toBe('重复内容, 重复内容');
  });
  it('appends STT final deltas and can undo to previous text', () => {
    const { manager, notify } = createManager();

    manager.setPendingQuestion('manual', 'user');
    manager.appendFromStt('delta');

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'manual, delta',
        source: 'stt',
      })
    );

    manager.undoLastSttAppend();

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'manual',
        source: 'user',
      })
    );
    expect(notify).toHaveBeenCalled();
  });

  it('clears pending question when undoing the first STT append', () => {
    const { manager } = createManager();

    manager.appendFromStt('first');
    manager.undoLastSttAppend();

    expect(manager.getPendingQuestion()).toBeUndefined();
  });

  it('does not undo after user edits overwrite STT context', () => {
    const { manager } = createManager();

    manager.appendFromStt('delta');
    manager.setPendingQuestion('manual edit', 'user');
    manager.undoLastSttAppend();

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'manual edit',
        source: 'user',
      })
    );
  });

  it('deduplicates overlapping final segments', () => {
    const { manager } = createManager();

    manager.appendFromStt('Hello world');
    manager.appendFromStt('world again');

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'Hello world, again',
        source: 'stt',
      })
    );
  });

  it('skips appending when normalized text is already present', () => {
    const { manager } = createManager();

    manager.appendFromStt('Hello world');
    manager.appendFromStt('Hello, world');

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'Hello world',
        source: 'stt',
      })
    );
  });

  it('deduplicates normalized overlap with punctuation differences', () => {
    const { manager } = createManager();

    manager.appendFromStt('Hello world');
    manager.appendFromStt('world，again');

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'Hello world, again',
        source: 'stt',
      })
    );
  });

  it('ignores immediate stale replay after accepting STT pending question', () => {
    const { manager } = createManager();

    manager.appendFromStt('First question');
    manager.acceptPendingQuestion('create');

    expect(manager.getPendingQuestion()).toBeUndefined();

    manager.appendFromStt('First question');
    expect(manager.getPendingQuestion()).toBeUndefined();

    manager.appendFromStt('Second question');
    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'Second question',
        source: 'stt',
      })
    );
  });

  it('strips previously accepted STT prefix from first cumulative replay of next round', () => {
    const { manager } = createManager();

    manager.appendFromStt('First question');
    manager.acceptPendingQuestion('create');

    manager.appendFromStt('First question Second question');

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: 'Second question',
        source: 'stt',
      })
    );
  });

  it('ignores stale replay after dismissing stt pending question', () => {
    const { manager } = createManager();

    manager.appendFromStt('第一句');
    manager.dismissPendingQuestion();

    manager.appendFromStt('第一句');
    expect(manager.getPendingQuestion()).toBeUndefined();
  });

  it('keeps delta-only append after dismiss when provider returns cumulative text', () => {
    const { manager } = createManager();

    manager.appendFromStt('第一句');
    manager.dismissPendingQuestion();

    manager.appendFromStt('第一句 第二句');
    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: '第二句',
        source: 'stt',
      })
    );
  });

  it('does not dismiss a newer pending question when the submitted timestamp is stale', () => {
    const { manager } = createManager();
    const now = vi.spyOn(Date, 'now').mockReturnValue(101);

    manager.setPendingQuestion('问题A', 'user');
    const submittedPendingTimestamp = manager.getPendingQuestion()?.timestamp;

    now.mockReturnValue(202);
    manager.setPendingQuestion('问题B', 'user');
    manager.dismissPendingQuestion(submittedPendingTimestamp);

    expect(manager.getPendingQuestion()).toEqual(
      expect.objectContaining({
        text: '问题B',
        timestamp: 202,
      })
    );
    now.mockRestore();
  });

  it('logs a correlated Pending write without transcript content', () => {
    process.env.MACOS_STT_DIAGNOSTIC = '1';
    const { manager, logger } = createManager();
    createMacosSttDiagnosticSession('session-10').recordOutput('敏感增量', 4);

    manager.appendFromStt('敏感增量');

    expect(logger.debug).toHaveBeenCalledWith(
      '[stt:macos:diag] pending-applied',
      expect.objectContaining({
        sessionId: 'session-10',
        eventSeq: 4,
        applied: true,
      })
    );
    expect(JSON.stringify(logger.debug.mock.calls)).not.toContain('敏感增量');
  });
});

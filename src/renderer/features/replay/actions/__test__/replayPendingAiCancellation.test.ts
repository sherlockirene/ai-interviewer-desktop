import { expect, it } from 'vitest';
import { cancelReplayPendingAi, registerReplayPendingAi } from '../replayPendingAiCancellation';

it('取消只影响指定会话卡片，旧任务清理不影响新任务', () => {
  const first = registerReplayPendingAi('session-1', 'card');
  const other = registerReplayPendingAi('session-2', 'card');
  cancelReplayPendingAi('session-1', 'card');
  expect(first.signal.aborted).toBe(true);
  expect(other.signal.aborted).toBe(false);
  const replacement = registerReplayPendingAi('session-1', 'card');
  first.release();
  cancelReplayPendingAi('session-1', 'card');
  expect(replacement.signal.aborted).toBe(true);
  other.release();
  replacement.release();
});

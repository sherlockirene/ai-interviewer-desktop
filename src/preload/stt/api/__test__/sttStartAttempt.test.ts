import { describe, expect, it } from 'vitest';
import {
  createSttStartAttempt,
  waitForSttStartAttempt,
} from '../sttStartAttempt';

describe('STT start attempt', () => {
  it('取消启动尝试时立即结束等待中的权限或 Provider 操作', async () => {
    const attempt = createSttStartAttempt();
    const pending = waitForSttStartAttempt(
      attempt,
      new Promise<void>(() => undefined)
    );

    attempt.cancelled = true;
    attempt.cancel();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});

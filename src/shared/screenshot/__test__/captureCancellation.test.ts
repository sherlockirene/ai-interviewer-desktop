// 截图取消必须穿过 Electron 的异常包装，同时保留真实失败。
import { describe, expect, it } from 'vitest';
import { isScreenshotCaptureCancelled } from '../captureCancellation';

describe('screenshot cancellation boundary', () => {
  it.each([
    new Error('capture_cancelled'),
    new Error(
      "Error invoking remote method 'ocr:capture-region': Error: capture_cancelled"
    ),
    { code: 'capture_cancelled' },
    { message: 'capture_cancelled' },
    'capture_cancelled',
  ])('recognizes a stable cancellation signal: %j', error => {
    expect(isScreenshotCaptureCancelled(error)).toBe(true);
  });
  it.each([
    undefined,
    null,
    new Error('capture_failed'),
    { code: 'permission_denied' },
    new Error('capture_cancelled_unexpected_suffix'),
  ])('does not silence a genuine failure: %j', error => {
    expect(isScreenshotCaptureCancelled(error)).toBe(false);
  });
});

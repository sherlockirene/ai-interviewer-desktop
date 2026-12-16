import { describe, expect, it } from 'vitest';

import { classifyInteractiveCaptureError } from '../interactiveCaptureError';

describe('classifyInteractiveCaptureError', () => {
  it('交互截图命令成功但没有输出文件时视为用户取消', () => {
    expect(
      classifyInteractiveCaptureError({
        /** 中文：模拟 screencapture 成功返回但没有生成输出文件。 */
        code: 'ENOENT',
        /** 中文：文件读取阶段的 ENOENT 才代表截图没有产出。 */
        syscall: 'open',
        path: '/tmp/ai-interviewer-shot/capture.png',
      })
    ).toBe('capture_cancelled');
  });

  it('不把找不到 screencapture 命令误归类为截图没有产出', () => {
    expect(
      classifyInteractiveCaptureError({
        /** 中文：模拟系统找不到截图命令本身。 */
        code: 'ENOENT',
        path: 'screencapture',
      })
    ).toBe('capture_failed');
  });

  it('保留其他截图命令异常为真实失败', () => {
    expect(classifyInteractiveCaptureError(new Error('command failed'))).toBe(
      'capture_failed'
    );
  });
});

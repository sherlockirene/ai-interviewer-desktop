import { beforeEach, describe, expect, it, vi } from 'vitest';

const captureScreenshotViaMain = vi.fn();
const captureScreenshotViaDesktop = vi.fn();
const captureScreenshotViaDisplayMedia = vi.fn();

vi.mock('electron', () => ({
  /** 中文：测试 macOS 交互截图失败时不应进入显示器选择回退。 */
  desktopCapturer: undefined,
}));

vi.mock('../captureViaMain', () => ({
  captureScreenshotViaMain: (...args: unknown[]) =>
    captureScreenshotViaMain(...args),
}));

vi.mock('../captureViaDesktop', () => ({
  captureScreenshotViaDesktop: (...args: unknown[]) =>
    captureScreenshotViaDesktop(...args),
}));

vi.mock('../captureViaDisplayMedia', () => ({
  captureScreenshotViaDisplayMedia: (...args: unknown[]) =>
    captureScreenshotViaDisplayMedia(...args),
}));

describe('captureScreenshot', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('Windows treats interactive region selection cancellation as a silent result', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32');
    try {
      captureScreenshotViaMain.mockRejectedValueOnce(
        new Error('capture_cancelled')
      );
      const { captureScreenshot } = await import('../captureScreenshot');
      await expect(captureScreenshot()).resolves.toBeUndefined();
      expect(captureScreenshotViaMain).toHaveBeenCalledOnce();
      expect(captureScreenshotViaDisplayMedia).not.toHaveBeenCalled();
      expect(captureScreenshotViaDesktop).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('macOS 交互截图取消时静默结束，不启动非等价的显示器回退', async () => {
    captureScreenshotViaMain.mockRejectedValueOnce(
      new Error('capture_cancelled')
    );
    const { captureScreenshot } = await import('../captureScreenshot');

    await expect(captureScreenshot()).resolves.toBeUndefined();
    expect(captureScreenshotViaDisplayMedia).not.toHaveBeenCalled();
    expect(captureScreenshotViaDesktop).not.toHaveBeenCalled();
  });

  it('交互截图的真实失败仍向调用方抛出并记录诊断', async () => {
    captureScreenshotViaMain.mockRejectedValueOnce(new Error('capture_failed'));
    const { captureScreenshot } = await import('../captureScreenshot');

    await expect(captureScreenshot()).rejects.toThrow('capture_failed');
    expect(captureScreenshotViaDisplayMedia).not.toHaveBeenCalled();
    expect(captureScreenshotViaDesktop).not.toHaveBeenCalled();
  });
});

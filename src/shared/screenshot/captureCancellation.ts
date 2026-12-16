// 取消判断独立于选择器协议，避免沙盒 preload 被打包成跨入口共享 require。

/** 中文：识别 Electron IPC 包装后的用户取消；只匹配稳定截图取消码。 */
export const isScreenshotCaptureCancelled = (error: unknown): boolean => {
  const candidate =
    error && typeof error === 'object'
      ? (error as { code?: unknown; message?: unknown })
      : undefined;
  if (candidate?.code === 'capture_cancelled') return true;
  const message = typeof error === 'string' ? error : candidate?.message;
  return typeof message === 'string' && /\bcapture_cancelled\b/.test(message);
};

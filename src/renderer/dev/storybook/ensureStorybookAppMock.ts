// Storybook runtime helpers for Electron preload API compatibility.
import type { ShortcutAPI } from 'preload/shortcut/shortcutApi';
import { createShortcutPreviewApi } from './fixtures/shortcutPreviewApi';

const createShortcutMock = (): ShortcutAPI =>
  createShortcutPreviewApi('normal');

export const ensureStorybookAppMock = (targetWindow: Window): void => {
  // Storybook 不运行 Electron preload，这里补齐 UI 渲染所需的最小全局接口。
  if (!targetWindow.App) {
    (targetWindow as unknown as Record<string, unknown>).App = {};
  }

  if (!targetWindow.App.shortcut) {
    targetWindow.App.shortcut = createShortcutMock();
  }
};

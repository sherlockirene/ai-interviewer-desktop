// Vitest setup for renderer unit tests.
import i18next from 'i18next';
import 'i18n'; // 初始化 i18n
import { afterEach, beforeEach, vi } from 'vitest';

// 模拟控制面请求固定使用本机地址，避免沿用开发者的生产配置。
process.env.API_BASE_URL = 'http://localhost:8787';

const TEST_LANGUAGE = process.env.TEST_LANGUAGE === 'zh-CN' ? 'zh-CN' : 'en';

const resetTestLanguage = async (): Promise<void> => {
  if (i18next.language !== TEST_LANGUAGE) {
    await i18next.changeLanguage(TEST_LANGUAGE);
  }
};

await resetTestLanguage();

beforeEach(async () => {
  await resetTestLanguage();
});

afterEach(async () => {
  await resetTestLanguage();
});

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// Mock useShortcutActionWiring globally to prevent test failures from components
// that wire shortcut actions to existing UI handlers.
vi.mock(
  'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring',
  () => ({
    useShortcutActionWiring: () => undefined,
  })
);

// Mock window.App.shortcut for tests using useShortcutActions directly
if (typeof window !== 'undefined') {
  if (!window.App) {
    (window as unknown as Record<string, unknown>).App =
      {} as typeof window.App;
  }
  const shortcutMock = {
    getConfig: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    getDefaults: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
    removeBinding: () =>
      Promise.resolve({
        config: { version: 1, bindings: [], lastModified: 0 },
      }),
    resetDefaults: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    setContext: () => Promise.resolve(),
    validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
    onConfigChanged: () => () => undefined,
    onActionTriggered: () => () => undefined,
    onRegisterFailed: () => () => undefined,
  };
  (window.App as Record<string, unknown>).shortcut = shortcutMock as never;
}

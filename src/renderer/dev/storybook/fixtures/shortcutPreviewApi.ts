// 中文：预览专用内存接口，演示全部内置动作；不调用 Electron 注册或持久化。
import type { ShortcutAPI } from 'preload/shortcut/shortcutApi';
import type {
  ShortcutAction,
  ShortcutActionId,
  ShortcutCategory,
  ShortcutConfig,
  ShortcutScope,
} from 'shared/shortcut/types';

/** 中文：每项为动作 ID、分类、默认组合和默认来源；对应当前内置动作目录。 */
const actionSeeds: [
  ShortcutActionId,
  ShortcutCategory,
  string,
  ShortcutScope,
][] = [
  ['app.openSettings', 'window', 'Mod+,', 'local'],
  ['window.toggleVisibility', 'window', 'Mod+Shift+H', 'global'],
  ['window.toggleAlwaysOnTop', 'window', 'Mod+Shift+P', 'global'],
  ['capture.screenshot', 'capture', 'Mod+Shift+S', 'global'],
  ['stt.toggleRecording', 'stt', 'Mod+Shift+T', 'global'],
  ['ai.send', 'ai', 'Mod+Enter', 'local'],
  ['ai.regenerate', 'ai', 'Mod+Shift+R', 'local'],
  ['prompter.toggleMode', 'prompter', 'Ctrl+Shift+V', 'local'],
  ['window.increaseOpacity', 'window', 'Mod+Shift+Right', 'global'],
  ['window.decreaseOpacity', 'window', 'Mod+Shift+Left', 'global'],
  ['session.create', 'session', 'Mod+N', 'local'],
];
const dualScopeActions = new Set<ShortcutActionId>([
  'capture.screenshot',
  'stt.toggleRecording',
  'window.increaseOpacity',
  'window.decreaseOpacity',
]);
const conflictMessage = '此组合与另一个快捷键冲突，请重新录制。（演示）';

/** 中文：mode 控制正常保存、持续加载或验证拒绝，仅在 Storybook 内生效。 */
export function createShortcutPreviewApi(
  mode: 'normal' | 'loading' | 'conflict' | 'save-failed' | 'invalid'
): ShortcutAPI {
  const actions: ShortcutAction[] = actionSeeds.map(
    ([id, category, accelerator, scope]) => ({
      id,
      category,
      label: id,
      description: id,
      target: 'renderer',
      allowScopes: dualScopeActions.has(id) ? ['local', 'global'] : [scope],
      defaultBindings: [{ accelerator, scope }],
    })
  );
  const defaults: ShortcutConfig = {
    version: 1,
    lastModified: 0,
    bindings: actionSeeds.map(([actionId, , accelerator, scope]) => ({
      id: `preview-${actionId}-${scope}`,
      actionId,
      accelerator,
      scope,
      enabled: true,
      platform: 'all',
      source: 'default',
      priority: 0,
    })),
  };
  let config = structuredClone(defaults);
  if (mode === 'invalid') config.bindings[0].accelerator = 'Shift+！';
  const noop = () => () => undefined;
  return {
    getConfig: () =>
      mode === 'loading'
        ? new Promise(() => undefined)
        : Promise.resolve(structuredClone(config)),
    getAllActions: () => Promise.resolve(actions),
    getDefaults: () => Promise.resolve(structuredClone(defaults)),
    validateBinding: async () => ({ valid: true, conflicts: [] }),
    updateBinding: async binding => {
      if (mode === 'save-failed')
        throw new Error('Isolated preview save failure');
      if (mode === 'conflict')
        return {
          saved: false,
          conflicts: [
            {
              level: 'error',
              source: 'internal',
              message: conflictMessage,
              affectedBindings: [binding.id],
            },
          ],
        };
      const exists = config.bindings.some(item => item.id === binding.id);
      config = {
        ...config,
        bindings: exists
          ? config.bindings.map(item =>
              item.id === binding.id ? binding : item
            )
          : [...config.bindings, binding],
      };
      return { saved: true, conflicts: [], config: structuredClone(config) };
    },
    removeBinding: async id => {
      config = {
        ...config,
        bindings: config.bindings.filter(item => item.id !== id),
      };
      return { config: structuredClone(config) };
    },
    resetDefaults: async () => {
      config = structuredClone(defaults);
      return structuredClone(config);
    },
    setContext: async () => undefined,
    onConfigChanged: noop,
    onActionTriggered: noop,
    onRegisterFailed: noop,
    onVisibilityChanged: noop,
    testTriggerAction: async () => false,
  };
}

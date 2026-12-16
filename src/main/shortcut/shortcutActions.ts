import type { ShortcutAction } from 'shared/shortcut/types';

export const BUILT_IN_ACTIONS: ShortcutAction[] = [
  {
    id: 'app.openSettings', label: 'shortcut.action.openSettings', description: 'shortcut.action.openSettings.description',
    category: 'window', target: 'renderer', allowScopes: ['local'],
    defaultBindings: [{ accelerator: 'Mod+,', scope: 'local' }],
  },
  {
    id: 'window.toggleVisibility', label: 'shortcut.action.toggleVisibility', description: 'shortcut.action.toggleVisibility.description',
    category: 'window', target: 'main', allowScopes: ['global'],
    defaultBindings: [{ accelerator: 'Mod+Shift+H', scope: 'global' }],
  },
  {
    id: 'window.toggleAlwaysOnTop', label: 'shortcut.action.toggleAlwaysOnTop', description: 'shortcut.action.toggleAlwaysOnTop.description',
    category: 'window', target: 'renderer', allowScopes: ['global'],
    defaultBindings: [{ accelerator: 'Mod+Shift+P', scope: 'global' }],
  },
  {
    id: 'capture.screenshot', label: 'shortcut.action.screenshot', description: 'shortcut.action.screenshot.description',
    category: 'capture', target: 'renderer', allowScopes: ['global', 'local'],
    defaultBindings: [{ accelerator: 'Mod+Shift+S', scope: 'global' }],
  },
  {
    id: 'stt.toggleRecording', label: 'shortcut.action.toggleRecording', description: 'shortcut.action.toggleRecording.description',
    category: 'stt', target: 'renderer', allowScopes: ['global', 'local'],
    defaultBindings: [{ accelerator: 'Mod+Shift+T', scope: 'global' }],
  },
  {
    id: 'ai.send', label: 'shortcut.action.aiSend', description: 'shortcut.action.aiSend.description',
    category: 'ai', target: 'renderer', allowScopes: ['local'],
    defaultBindings: [{ accelerator: 'Mod+Enter', scope: 'local', when: 'canSubmitPendingQuestion == true && !modalOpen' }],
  },
  {
    id: 'ai.regenerate', label: 'shortcut.action.aiRegenerate', description: 'shortcut.action.aiRegenerate.description',
    category: 'ai', target: 'renderer', allowScopes: ['local'],
    defaultBindings: [{ accelerator: 'Mod+Shift+R', scope: 'local', when: 'hasLastAnswer && !modalOpen' }],
  },
  {
    id: 'prompter.toggleMode', label: 'shortcut.action.prompterToggleMode', description: 'shortcut.action.prompterToggleMode.description',
    category: 'prompter', target: 'renderer', allowScopes: ['local'],
    defaultBindings: [{ accelerator: 'Ctrl+Shift+V', scope: 'local', when: 'prompterVisible == true' }],
  },
  {
    id: 'window.increaseOpacity',
    label: 'shortcut.action.increaseOpacity',
    description: 'shortcut.action.increaseOpacity.description',
    category: 'window',
    target: 'renderer',
    allowScopes: ['global', 'local'],
    defaultBindings: [{ accelerator: 'Mod+Shift+Right', scope: 'global' }],
  },
  {
    id: 'window.decreaseOpacity',
    label: 'shortcut.action.decreaseOpacity',
    description: 'shortcut.action.decreaseOpacity.description',
    category: 'window',
    target: 'renderer',
    allowScopes: ['global', 'local'],
    defaultBindings: [{ accelerator: 'Mod+Shift+Left', scope: 'global' }],
  },
  {
    id: 'session.create',
    label: 'shortcut.action.sessionCreate',
    description: 'shortcut.action.sessionCreate.description',
    category: 'session',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [{ accelerator: 'Mod+N', scope: 'local' }],
  },
];

// Storybook stories for ShortcutSettingsView.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ShortcutSettingsView } from '../ShortcutSettingsView';

const meta = {
  title: 'Components/ShortcutSettings/ShortcutSettingsView',
  component: ShortcutSettingsView,
  tags: ['autodocs'],
  parameters: {
    // Mock the window.App.shortcut API for storybook
    beforeAll: () => {
      if (typeof window !== 'undefined') {
        if (!window.App) {
          (window as unknown as Record<string, unknown>).App = {} as typeof window.App;
        }
        window.App.shortcut = {
          getConfig: () =>
            Promise.resolve({
              version: 1,
              lastModified: Date.now(),
              bindings: [
                {
                  id: 'default-window.toggleAlwaysOnTop-global-Mod+Shift+P',
                  actionId: 'window.toggleAlwaysOnTop',
                  accelerator: 'Mod+Shift+P',
                  scope: 'global',
                  enabled: true,
                  platform: 'all',
                  priority: 0,
                  source: 'default',
                },
                {
                  id: 'default-capture.screenshot-global-Mod+Shift+S',
                  actionId: 'capture.screenshot',
                  accelerator: 'Mod+Shift+S',
                  scope: 'global',
                  enabled: true,
                  platform: 'all',
                  priority: 0,
                  source: 'default',
                },
                {
                  id: 'default-stt.toggleRecording-global-Mod+Shift+T',
                  actionId: 'stt.toggleRecording',
                  accelerator: 'Mod+Shift+T',
                  scope: 'global',
                  enabled: true,
                  platform: 'all',
                  priority: 0,
                  source: 'default',
                },
                {
                  id: 'default-ai.send-local-Mod+Enter',
                  actionId: 'ai.send',
                  accelerator: 'Mod+Enter',
                  scope: 'local',
                  enabled: true,
                  platform: 'all',
                  priority: 0,
                  source: 'default',
                  when: "focusedArea == 'chatInput' && !modalOpen",
                },
                {
                  id: 'default-ai.regenerate-local-Mod+Shift+R',
                  actionId: 'ai.regenerate',
                  accelerator: 'Mod+Shift+R',
                  scope: 'local',
                  enabled: true,
                  platform: 'all',
                  priority: 0,
                  source: 'default',
                  when: 'hasLastAnswer && !modalOpen',
                },
                {
                  id: 'default-prompter.toggleMode-local-Ctrl+Shift+V',
                  actionId: 'prompter.toggleMode',
                  accelerator: 'Ctrl+Shift+V',
                  scope: 'local',
                  enabled: true,
                  platform: 'all',
                  priority: 0,
                  source: 'default',
                  when: 'prompterVisible == true',
                },
              ],
            }),
          getAllActions: () =>
            Promise.resolve([
              {
                id: 'window.toggleAlwaysOnTop', label: 'Toggle Always on Top', description: '',
                category: 'window' as const, target: 'renderer' as const, allowScopes: ['global'],
                defaultBindings: [{ accelerator: 'Mod+Shift+P', scope: 'global' }],
              },
              {
                id: 'capture.screenshot', label: 'Screenshot', description: '',
                category: 'capture' as const, target: 'renderer' as const, allowScopes: ['global', 'local'],
                defaultBindings: [{ accelerator: 'Mod+Shift+S', scope: 'global' }],
              },
              {
                id: 'stt.toggleRecording', label: 'Toggle Recording', description: '',
                category: 'stt' as const, target: 'renderer' as const, allowScopes: ['global', 'local'],
                defaultBindings: [{ accelerator: 'Mod+Shift+T', scope: 'global' }],
              },
              {
                id: 'ai.send', label: 'Send AI Request', description: '',
                category: 'ai' as const, target: 'renderer' as const, allowScopes: ['local'],
                defaultBindings: [{ accelerator: 'Mod+Enter', scope: 'local' }],
              },
              {
                id: 'ai.regenerate', label: 'Regenerate Answer', description: '',
                category: 'ai' as const, target: 'renderer' as const, allowScopes: ['local'],
                defaultBindings: [{ accelerator: 'Mod+Shift+R', scope: 'local' }],
              },
              {
                id: 'prompter.toggleMode', label: 'Toggle Prompter', description: '',
                category: 'prompter' as const, target: 'renderer' as const, allowScopes: ['local'],
                defaultBindings: [{ accelerator: 'Ctrl+Shift+V', scope: 'local' }],
              },
            ]),
          getDefaults: () =>
            Promise.resolve({
              version: 1,
              lastModified: Date.now(),
              bindings: [],
            }),
          updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
          removeBinding: () =>
            Promise.resolve({
              config: {
                version: 1,
                lastModified: Date.now(),
                bindings: [],
              },
            }),
          resetDefaults: () =>
            Promise.resolve({
              version: 1,
              lastModified: Date.now(),
              bindings: [],
            }),
          setContext: () => Promise.resolve(),
          validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
          onConfigChanged: () => () => undefined,
          onActionTriggered: () => () => undefined,
          onRegisterFailed: () => () => undefined,
        } as unknown as typeof window.App.shortcut;
      }
    },
  },
} satisfies Meta<typeof ShortcutSettingsView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithUserBinding: Story = {
  parameters: {
    beforeAll: () => {
      if (typeof window !== 'undefined') {
        if (!window.App) {
          (window as unknown as Record<string, unknown>).App = {} as typeof window.App;
        }
        window.App.shortcut = {
          getConfig: () =>
            Promise.resolve({
              version: 1,
              lastModified: Date.now(),
              bindings: [
                {
                  id: 'default-capture.screenshot-global-Mod+Shift+S',
                  actionId: 'capture.screenshot',
                  accelerator: 'Mod+Shift+S',
                  scope: 'global',
                  enabled: true,
                  platform: 'all',
                  priority: 0,
                  source: 'default',
                },
                {
                  id: 'user-capture.screenshot-local-Mod+Shift+D',
                  actionId: 'capture.screenshot',
                  accelerator: 'Mod+Shift+D',
                  scope: 'local',
                  enabled: false,
                  platform: 'all',
                  priority: 0,
                  source: 'user',
                },
              ],
            }),
          getAllActions: () =>
            Promise.resolve([
              {
                id: 'capture.screenshot', label: 'Screenshot', description: '',
                category: 'capture' as const, target: 'renderer' as const, allowScopes: ['global', 'local'],
                defaultBindings: [{ accelerator: 'Mod+Shift+S', scope: 'global' }],
              },
            ]),
          getDefaults: () =>
            Promise.resolve({
              version: 1,
              lastModified: Date.now(),
              bindings: [],
            }),
          updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
          removeBinding: () =>
            Promise.resolve({
              config: {
                version: 1,
                lastModified: Date.now(),
                bindings: [],
              },
            }),
          resetDefaults: () =>
            Promise.resolve({
              version: 1,
              lastModified: Date.now(),
              bindings: [],
            }),
          setContext: () => Promise.resolve(),
          validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
          onConfigChanged: () => () => undefined,
          onActionTriggered: () => () => undefined,
          onRegisterFailed: () => () => undefined,
        } as unknown as typeof window.App.shortcut;
      }
    },
  },
};

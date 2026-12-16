import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ShortcutAction, ShortcutBinding } from 'shared/shortcut/types';

// Mock fs/promises
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
  rename: vi.fn(),
  writeFile: vi.fn(),
}));

// Mock electron to provide app.getPath
vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/mock/userData') },
}));

const { ShortcutStore } = await import('../ShortcutStore');
const { readFile, rename, writeFile } = await import('node:fs/promises');

const sampleActions: ShortcutAction[] = [
  {
    id: 'ai.send',
    label: 'AI Send',
    description: 'Send to AI',
    category: 'ai',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [
      { accelerator: 'Mod+Enter', scope: 'local', when: "focusedArea == 'chatInput'" },
    ],
  },
  {
    id: 'window.toggleVisibility',
    label: 'Toggle Visibility',
    description: 'Show/hide overlay',
    category: 'window',
    target: 'main',
    allowScopes: ['global'],
    defaultBindings: [
      { accelerator: 'Mod+Shift+O', scope: 'global' },
    ],
  },
];

describe('ShortcutStore', () => {
  let store: InstanceType<typeof ShortcutStore>;

  beforeEach(() => {
    vi.clearAllMocks();
    store = new ShortcutStore();
  });

  describe('expandDefaults', () => {
    it('expands presets into full bindings', () => {
      const bindings = store.expandDefaults(sampleActions);
      expect(bindings).toHaveLength(2);
      expect(bindings[0].source).toBe('default');
      expect(bindings[0].actionId).toBe('ai.send');
      expect(bindings[0].enabled).toBe(true);
      expect(bindings[0].platform).toBe('all');
    });

    it('assigns unique ids to expanded bindings', () => {
      const bindings = store.expandDefaults(sampleActions);
      const ids = bindings.map((b: ShortcutBinding) => b.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('uses preset platform when specified', () => {
      const actions: ShortcutAction[] = [{
        id: 'window.toggleVisibility',
        label: 'Toggle',
        description: 'Toggle',
        category: 'window',
        target: 'main',
        allowScopes: ['global'],
        defaultBindings: [{
          accelerator: 'Mod+Shift+O', scope: 'global', platform: 'darwin',
        }],
      }];
      const bindings = store.expandDefaults(actions);
      expect(bindings[0].platform).toBe('darwin');
    });
  });

  describe('getDefaults', () => {
    it('returns a ShortcutConfig with expanded defaults', () => {
      const config = store.getDefaults(sampleActions);
      expect(config.version).toBe(1);
      expect(config.bindings).toHaveLength(2);
      expect(config.lastModified).toBeGreaterThan(0);
    });
  });

  describe('load', () => {
    it('migrates the old default visibility shortcut without changing user bindings', async () => {
      const old = { version: 1, lastModified: 1, bindings: [
        { id: 'old', actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+O', scope: 'global', enabled: true, platform: 'all', source: 'default' },
        { id: 'custom', actionId: 'ai.send', accelerator: 'Mod+Enter', scope: 'local', enabled: true, platform: 'all', source: 'user' },
      ] };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(old));
      const config = await store.load(sampleActions);
      expect(config.bindings[0].accelerator).toBe('Mod+Shift+H');
      expect(config.bindings[1]).toEqual(old.bindings[1]);
    });

    it('keeps the previous default when the new combination is already in use', async () => {
      const old = { version: 1, lastModified: 1, bindings: [
        { id: 'old', actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+O', scope: 'global', enabled: true, platform: 'all', source: 'default' },
        { id: 'custom', actionId: 'ai.send', accelerator: 'Mod+Shift+H', scope: 'global', enabled: true, platform: 'all', source: 'user' },
      ] };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(old));
      const config = await store.load(sampleActions);
      expect(config.bindings[0].accelerator).toBe('Mod+Shift+O');
    });

    it('preserves an explicitly customized visibility shortcut', async () => {
      const custom = { id: 'user', actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+O', scope: 'global', enabled: true, platform: 'all', source: 'user' };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({ version: 1, lastModified: 1, bindings: [custom] }));
      const config = await store.load(sampleActions);
      expect(config.bindings.find(binding => binding.id === custom.id)).toEqual(custom);
    });

    it('recognizes platform-specific aliases occupying the new shortcut', async () => {
      const old = { version: 1, lastModified: 1, bindings: [
        { id: 'old', actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+O', scope: 'global', enabled: true, platform: 'all', source: 'default' },
        { id: 'custom', actionId: 'ai.send', accelerator: 'Command+Shift+H', scope: 'global', enabled: true, platform: 'darwin', source: 'user' },
      ] };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(old));
      const config = await store.load(sampleActions);
      expect(config.bindings[0].accelerator).toBe('Mod+Shift+O');
    });
    it('returns defaults when file does not exist', async () => {
      vi.mocked(readFile).mockRejectedValue(new Error('ENOENT'));
      const config = await store.load(sampleActions);
      expect(config.bindings).toHaveLength(2);
      expect(config.bindings[0].source).toBe('default');
    });

    it('returns persisted config when available', async () => {
      const persisted = {
        version: 1,
        bindings: [{
          id: 'user-1',
          actionId: 'ai.send' as const,
          accelerator: 'Cmd+Return',
          scope: 'local' as const,
          enabled: true,
          platform: 'darwin' as const,
          source: 'user' as const,
        }],
        lastModified: 1234567890,
      };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(persisted));
      const config = await store.load(sampleActions);
      // saved binding + merged default for window.toggleVisibility
      expect(config.bindings).toHaveLength(2);
      expect(config.bindings[0].source).toBe('user');
    });

    it('migrates old config versions', async () => {
      const oldConfig = {
        version: 0,
        bindings: [],
        lastModified: 0,
      };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(oldConfig));
      const config = await store.load(sampleActions);
      expect(config.version).toBe(1);
    });

    it('falls back to defaults on corrupt JSON', async () => {
      vi.mocked(readFile).mockResolvedValue('not valid json');
      const config = await store.load(sampleActions);
      expect(config.bindings).toHaveLength(2);
    });

    it('merges default bindings for newly-added actions not in saved config', async () => {
      const oldConfig = {
        version: 1,
        bindings: [
          { id: 'b1', actionId: 'ai.send', accelerator: 'Mod+Enter', scope: 'local', enabled: true, platform: 'all', source: 'default' },
        ],
        lastModified: 1234567890,
      };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(oldConfig));

      const allActions = [
        { id: 'ai.send', label: 'Send', description: 'Send', category: 'ai', target: 'renderer', allowScopes: ['local'], defaultBindings: [{ accelerator: 'Mod+Enter', scope: 'local' }] },
        { id: 'window.increaseOpacity', label: 'Opacity+', description: 'Increase', category: 'window', target: 'renderer', allowScopes: ['global'], defaultBindings: [{ accelerator: 'Mod+Shift+Right', scope: 'global' }] },
      ] as ShortcutAction[];

      const config = await store.load(allActions);
      expect(config.bindings).toHaveLength(2);
      expect(config.bindings.some(b => b.actionId === 'ai.send')).toBe(true);
      expect(config.bindings.some(b => b.actionId === 'window.increaseOpacity')).toBe(true);
    });

    it('does not duplicate defaults for actions already in saved config', async () => {
      const oldConfig = {
        version: 1,
        bindings: [
          { id: 'b1', actionId: 'ai.send', accelerator: 'Mod+Enter', scope: 'local', enabled: true, platform: 'all', source: 'default' },
        ],
        lastModified: 1234567890,
      };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(oldConfig));

      const allActions = [
        { id: 'ai.send', label: 'Send', description: 'Send', category: 'ai', target: 'renderer', allowScopes: ['local'], defaultBindings: [{ accelerator: 'Mod+Enter', scope: 'local' }] },
      ] as ShortcutAction[];

      const config = await store.load(allActions);
      expect(config.bindings).toHaveLength(1); // no duplicate
    });

    it('migrates saved default AI send binding away from focused input requirement', async () => {
      const persisted = {
        version: 1,
        bindings: [
          {
            id: 'default-ai.send-local-Mod+Enter',
            actionId: 'ai.send',
            accelerator: 'Mod+Enter',
            scope: 'local',
            enabled: true,
            when: "focusedArea == 'chatInput' && !modalOpen",
            platform: 'all',
            source: 'default',
          },
        ],
        lastModified: 1234567890,
      };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(persisted));

      const config = await store.load([
        {
          id: 'ai.send',
          label: 'Send',
          description: 'Send',
          category: 'ai',
          target: 'renderer',
          allowScopes: ['local'],
          defaultBindings: [
            {
              accelerator: 'Mod+Enter',
              scope: 'local',
              when: 'canSubmitPendingQuestion == true && !modalOpen',
            },
          ],
        },
      ] as ShortcutAction[]);

      expect(config.bindings[0].when).toBe(
        'canSubmitPendingQuestion == true && !modalOpen'
      );
    });

    it('preserves user customized AI send binding conditions', async () => {
      const persisted = {
        version: 1,
        bindings: [
          {
            id: 'user-ai-send',
            actionId: 'ai.send',
            accelerator: 'Mod+Enter',
            scope: 'local',
            enabled: true,
            when: "focusedArea == 'chatInput' && !modalOpen",
            platform: 'all',
            source: 'user',
          },
        ],
        lastModified: 1234567890,
      };
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(persisted));

      const config = await store.load([
        {
          id: 'ai.send',
          label: 'Send',
          description: 'Send',
          category: 'ai',
          target: 'renderer',
          allowScopes: ['local'],
          defaultBindings: [
            {
              accelerator: 'Mod+Enter',
              scope: 'local',
              when: 'canSubmitPendingQuestion == true && !modalOpen',
            },
          ],
        },
      ] as ShortcutAction[]);

      expect(config.bindings[0].when).toBe(
        "focusedArea == 'chatInput' && !modalOpen"
      );
    });
  });

  describe('save', () => {
    it('persists config to disk', async () => {
      const config = store.getDefaults(sampleActions);
      await store.save(config);
      expect(writeFile).toHaveBeenCalled();
      expect(rename).toHaveBeenCalled();
    });
  });
});

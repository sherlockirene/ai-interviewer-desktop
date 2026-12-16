import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ShortcutBinding, ShortcutPlatform } from 'shared/shortcut/types';
import type { NormalizedKeyCombo } from 'shared/shortcut/types';

const resolverMock = {
  platform: 'darwin',
  resolve: vi.fn((acc: string): NormalizedKeyCombo => {
    const parts = acc.split('+');
    const key = parts[parts.length - 1];
    const modifiers = parts.slice(0, -1);
    return { accelerator: acc, modifiers, key };
  }),
  parse: vi.fn(),
  validate: vi.fn(),
};

const gsMock = {
  register: vi.fn(),
  unregister: vi.fn(),
  unregisterAll: vi.fn(),
  isRegistered: vi.fn(),
};

vi.mock('lib/logger', () => ({
  createAppLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

const { GlobalAdapter } = await import('../GlobalAdapter');

describe('GlobalAdapter', () => {
  let adapter: InstanceType<typeof GlobalAdapter>;

  const enabledGlobalBinding: ShortcutBinding = {
    id: 'b1',
    actionId: 'window.toggleVisibility',
    accelerator: 'Cmd+Shift+O',
    scope: 'global',
    enabled: true,
    platform: 'all',
    source: 'default',
  };

  const disabledBinding: ShortcutBinding = {
    id: 'b2',
    actionId: 'window.toggleVisibility',
    accelerator: 'Cmd+Shift+O',
    scope: 'global',
    enabled: false,
    platform: 'all',
    source: 'default',
  };

  const localBinding: ShortcutBinding = {
    id: 'b3',
    actionId: 'ai.send',
    accelerator: 'Mod+Enter',
    scope: 'local',
    enabled: true,
    platform: 'all',
    source: 'default',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    gsMock.register.mockReturnValue(true);
    adapter = new GlobalAdapter(
      gsMock as unknown as typeof import('electron').globalShortcut,
      resolverMock as unknown as import('../ShortcutResolver').ShortcutResolver,
      'darwin' as ShortcutPlatform,
    );
  });

  describe('register', () => {
    it('does not pass invalid or printable-only shortcuts to native registration', () => {
      for (const accelerator of ['Shift+！', 'Shift+1', 'Alt+8', 'Escape']) {
        expect(adapter.register({ ...enabledGlobalBinding, accelerator }, vi.fn())).toBe(false);
      }
      expect(gsMock.register).not.toHaveBeenCalled();
    });
    it('registers an enabled global binding and stores cleanup', () => {
      const callback = vi.fn();
      const result = adapter.register(enabledGlobalBinding, callback);

      expect(result).toBe(true);
      expect(gsMock.register).toHaveBeenCalledWith('Cmd+Shift+O', callback);
    });

    it('returns false when globalShortcut.register fails', () => {
      gsMock.register.mockReturnValue(false);
      const callback = vi.fn();
      const result = adapter.register(enabledGlobalBinding, callback);

      expect(result).toBe(false);
      expect(gsMock.register).toHaveBeenCalledWith('Cmd+Shift+O', callback);
    });

    it('skips registration for disabled binding and returns true', () => {
      const callback = vi.fn();
      const result = adapter.register(disabledBinding, callback);

      expect(result).toBe(true);
      expect(gsMock.register).not.toHaveBeenCalled();
    });

    it('skips registration for non-global scope and returns true', () => {
      const callback = vi.fn();
      const result = adapter.register(localBinding, callback);

      expect(result).toBe(true);
      expect(gsMock.register).not.toHaveBeenCalled();
    });
  });

  describe('registerAll', () => {
    it('isolates native exceptions and continues registering other bindings', () => {
      gsMock.register.mockImplementationOnce(() => { throw new TypeError('native conversion failure'); });
      expect(() => adapter.registerAll([enabledGlobalBinding, { ...enabledGlobalBinding, id: 'next', accelerator: 'Mod+Shift+K' }], vi.fn())).not.toThrow();
      expect(gsMock.register).toHaveBeenCalledTimes(2);
    });
    it('registers all eligible bindings and returns results', () => {
      const callback = vi.fn();
      const bindings = [enabledGlobalBinding, disabledBinding, localBinding];
      const results = adapter.registerAll(bindings, callback);

      expect(results).toHaveLength(3);
      expect(results[0]).toEqual({ bindingId: 'b1', ok: true });
      expect(results[1]).toEqual({ bindingId: 'b2', ok: true });
      expect(results[2]).toEqual({ bindingId: 'b3', ok: true });
      expect(gsMock.register).toHaveBeenCalledTimes(1);
    });

    it('reports failure when globalShortcut.register returns false', () => {
      gsMock.register.mockReturnValue(false);
      const callback = vi.fn();
      const results = adapter.registerAll([enabledGlobalBinding], callback);

      expect(results).toHaveLength(1);
      expect(results[0]).toEqual({ bindingId: 'b1', ok: false, reason: 'os-conflict' });
    });
  });

  describe('unregisterAll', () => {
    it('unregisters all and clears internal registrations', () => {
      adapter.register(enabledGlobalBinding, vi.fn());
      expect(gsMock.register).toHaveBeenCalledTimes(1);

      adapter.unregisterAll();
      expect(gsMock.unregisterAll).toHaveBeenCalledTimes(1);

      // After unregisterAll, previously bound cleanup should not fail
      adapter.unregister(enabledGlobalBinding);
    });
  });

  describe('isRegistered', () => {
    it('delegates to globalShortcut.isRegistered', () => {
      gsMock.isRegistered.mockReturnValue(true);
      expect(adapter.isRegistered('Cmd+Shift+O')).toBe(true);
      expect(gsMock.isRegistered).toHaveBeenCalledWith('Cmd+Shift+O');
    });
  });
});

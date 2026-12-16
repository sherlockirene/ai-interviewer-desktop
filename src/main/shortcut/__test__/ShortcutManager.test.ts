import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { ShortcutBinding, ShortcutConfig, ShortcutAction, ShortcutContext } from 'shared/shortcut/types';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';

// Mock fs/promises for ShortcutStore persistence
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
  rename: vi.fn(),
  writeFile: vi.fn(),
}));

// Mock electron for ShortcutStore app.getPath and app.dock
vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/mock/userData'),
    setActivationPolicy: vi.fn(),
    dock: { show: vi.fn(), hide: vi.fn(), setIcon: vi.fn() },
  },
  nativeImage: {
    createFromPath: vi.fn(() => ({
      isEmpty: () => false,
    })),
  },
}));

// Mock node:path for setDockIcon
vi.mock('node:path', () => ({
  join: (...args: string[]) => args.join('/'),
}));

const gsMock = {
  register: vi.fn(),
  unregister: vi.fn(),
  unregisterAll: vi.fn(),
  isRegistered: vi.fn(),
};

const mockWindow = (overrides: Record<string, unknown> = {}) => ({
  isMinimized: vi.fn(() => false),
  isVisible: vi.fn(() => true),
  restore: vi.fn(),
  focus: vi.fn(),
  show: vi.fn(),
  hide: vi.fn(),
  ...overrides,
});

vi.mock('lib/logger', () => ({
  createAppLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

const { ShortcutManager } = await import('../ShortcutManager');
const { readFile } = await import('node:fs/promises');

describe('ShortcutManager', () => {
  let ipcSend: ReturnType<typeof vi.fn>;
  let manager: InstanceType<typeof ShortcutManager>;
  const windowRef: { current: Record<string, unknown> } = { current: mockWindow() };

  beforeEach(async () => {
    vi.clearAllMocks();
    gsMock.register.mockReturnValue(true);
    // Simulate no existing config file (returns defaults)
    vi.mocked(readFile).mockRejectedValue(new Error('ENOENT'));
    ipcSend = vi.fn();
    windowRef.current = mockWindow();
    const { app } = await import('electron');
    manager = new ShortcutManager(
      { globalShortcut: gsMock as unknown as Electron.GlobalShortcut, app: app as unknown as Electron.App },
      ipcSend,
      () => windowRef.current as unknown as import('electron').BrowserWindow,
    );
  });

  describe('init', () => {
    it('retains but skips an invalid historical binding and allows editing another binding', async () => {
      const legacy = manager.getDefaults();
      legacy.bindings[0].accelerator = 'Shift+！';
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(legacy));
      await manager.init();
      expect(gsMock.register).not.toHaveBeenCalledWith('Shift+！', expect.anything());
      const config = manager.getConfig()!;
      expect(config.bindings[0].accelerator).toBe('Shift+！');
      config.bindings[1].accelerator = 'Mod+Shift+F11';
      expect((await manager.handleConfigUpdate(config)).saved).toBe(true);
    });

    it.each(['Shift+！', 'Shift+1', 'Alt+A'])('rejects %s before persistence or unregistering', async accelerator => {
      await manager.init();
      const previous = manager.getConfig();
      const config = manager.getConfig()!;
      config.bindings[0].accelerator = accelerator;
      gsMock.unregisterAll.mockClear();
      const fs = await import('node:fs/promises');
      vi.mocked(fs.writeFile).mockClear();
      expect((await manager.handleConfigUpdate(config)).saved).toBe(false);
      expect(fs.writeFile).not.toHaveBeenCalled();
      expect(gsMock.unregisterAll).not.toHaveBeenCalled();
      expect(manager.getConfig()).toEqual(previous);
    });

    it('reports native registration failure without rejecting or losing other bindings', async () => {
      await manager.init();
      gsMock.register.mockImplementationOnce(() => { throw new TypeError('native failure'); });
      const result = await manager.handleConfigUpdate(manager.getConfig()!);
      expect(result.saved).toBe(true);
      expect(result.conflicts).toEqual(expect.arrayContaining([expect.objectContaining({ source: 'os', level: 'error' })]));
    });
    it('registers global bindings on globalShortcut and populates config', async () => {
      await manager.init();

      // BUILT_IN_ACTIONS has 6 global-scoped bindings (4 original + 2 new opacity actions)
      expect(gsMock.register).toHaveBeenCalledTimes(6);
      expect(manager.getConfig()).toBeDefined();
      expect(manager.getConfig()!.bindings).toHaveLength(11);
    });

    it('does not double-initialize', async () => {
      await manager.init();
      gsMock.register.mockClear();

      await manager.init();

      expect(gsMock.register).not.toHaveBeenCalled();
    });
  });

  describe('dock behavior (macOS)', () => {
    it('shows dock icon when window is visible and hides it when hidden', async () => {
      vi.useFakeTimers();
      await manager.init();
      const electron = await import('electron');
      const setActivationPolicy = electron.app.setActivationPolicy as unknown as ReturnType<typeof vi.fn>;

      // Window starts visible: toggleVisibility hides the window, dock should use accessory policy
      windowRef.current = mockWindow({ isVisible: vi.fn(() => true) });
      const handler = (manager as any).dispatcher.handlers.get('window.toggleVisibility');
      handler({ binding: {}, context: {} });

      expect(setActivationPolicy).toHaveBeenCalledWith('accessory');

      vi.clearAllMocks();
      vi.advanceTimersByTime(301);

      // Window is now hidden: toggleVisibility shows the window, dock should use regular policy
      windowRef.current = mockWindow({ isVisible: vi.fn(() => false) });
      handler({ binding: {}, context: {} });

      expect(setActivationPolicy).toHaveBeenCalledWith('regular');

      vi.useRealTimers();
    });
  });

  describe('toggleVisibility reorder and re-entry', () => {
    it('sets dock icon before showing when becoming visible', async () => {
      windowRef.current = mockWindow({
        isMinimized: vi.fn(() => true),
        isVisible: vi.fn(() => false),
      });
      const electron = await import('electron');
      const setActivationPolicy = electron.app.setActivationPolicy as unknown as ReturnType<typeof vi.fn>;
      const winRestore = windowRef.current.restore as unknown as ReturnType<typeof vi.fn>;

      await manager.init();

      const handler = (manager as any).dispatcher.handlers.get('window.toggleVisibility');
      handler({ binding: {}, context: {} });

      // Both should have been called: setActivationPolicy first, then restore
      expect(setActivationPolicy).toHaveBeenCalledWith('regular');
      expect(winRestore).toHaveBeenCalled();

      // ORDER: setActivationPolicy('regular') -> win.restore
      expect(setActivationPolicy.mock.invocationCallOrder[0])
        .toBeLessThan(winRestore.mock.invocationCallOrder[0]);
    });

    it('hides dock before window when hiding', async () => {
      windowRef.current = mockWindow({
        isMinimized: vi.fn(() => false),
        isVisible: vi.fn(() => true),
      });
      const electron = await import('electron');
      const setActivationPolicy = electron.app.setActivationPolicy as unknown as ReturnType<typeof vi.fn>;
      const winHide = windowRef.current.hide as unknown as ReturnType<typeof vi.fn>;

      await manager.init();

      const handler = (manager as any).dispatcher.handlers.get('window.toggleVisibility');
      handler({ binding: {}, context: {} });

      // Both should have been called
      expect(setActivationPolicy).toHaveBeenCalledWith('accessory');
      expect(winHide).toHaveBeenCalled();

      // ORDER: setActivationPolicy('accessory') -> win.hide
      expect(setActivationPolicy.mock.invocationCallOrder[0])
        .toBeLessThan(winHide.mock.invocationCallOrder[0]);
    });

    it('prevents re-entry while toggle is in progress', async () => {
      windowRef.current = mockWindow({
        isMinimized: vi.fn(() => false),
        isVisible: vi.fn(() => true),
      });
      const winHide = windowRef.current.hide as unknown as ReturnType<typeof vi.fn>;

      await manager.init();

      const handler = (manager as any).dispatcher.handlers.get('window.toggleVisibility');

      // First call
      handler({ binding: {}, context: {} });
      expect(winHide).toHaveBeenCalledTimes(1);

      // Simulate re-entry while first call is in progress
      (manager as any).isToggling = true;
      handler({ binding: {}, context: {} });

      // Second call should have been blocked — hide not called again
      expect(winHide).toHaveBeenCalledTimes(1);
    });
  });

    it('blocks rapid toggle within cooldown period', async () => {
      windowRef.current = mockWindow({
        isMinimized: vi.fn(() => false),
        isVisible: vi.fn(() => false),
      });
      const winShow = windowRef.current.show as unknown as ReturnType<typeof vi.fn>;

      vi.useFakeTimers();
      await manager.init();

      const handler = (manager as any).dispatcher.handlers.get('window.toggleVisibility');

      // First toggle — should succeed
      handler({ binding: {}, context: {} });
      expect(winShow).toHaveBeenCalledTimes(1);

      // Second toggle immediately — should be blocked by cooldown
      handler({ binding: {}, context: {} });
      expect(winShow).toHaveBeenCalledTimes(1);

      vi.useRealTimers();
    });

    it('allows toggle after cooldown expires', async () => {
      windowRef.current = mockWindow({
        isMinimized: vi.fn(() => false),
        isVisible: vi.fn(() => false),
      });
      const winShow = windowRef.current.show as unknown as ReturnType<typeof vi.fn>;

      vi.useFakeTimers();
      await manager.init();

      const handler = (manager as any).dispatcher.handlers.get('window.toggleVisibility');

      // First toggle
      handler({ binding: {}, context: {} });
      expect(winShow).toHaveBeenCalledTimes(1);

      // Advance time past 300ms cooldown
      vi.advanceTimersByTime(301);

      // Second toggle — should succeed now
      handler({ binding: {}, context: {} });
      expect(winShow).toHaveBeenCalledTimes(2);

      vi.useRealTimers();
    });

    describe('handleConfigUpdate', () => {
    it('saves and re-registers', async () => {
      await manager.init();
      gsMock.register.mockClear();

      const { writeFile, rename } = await import('node:fs/promises');

      const config = manager.getConfig()!;
      const newConfig: ShortcutConfig = {
        version: 1,
        bindings: config.bindings.map((b) => ({ ...b })),
        lastModified: Date.now(),
      };
      newConfig.bindings[0].accelerator = 'Cmd+Shift+X';

      const result = await manager.handleConfigUpdate(newConfig);

      expect(result.saved).toBe(true);
      expect(result.conflicts).toEqual([]);
      expect(result.config).toBeDefined();
      expect(result.config!.bindings[0].accelerator).toBe('Cmd+Shift+X');
      expect(writeFile).toHaveBeenCalled();
      expect(rename).toHaveBeenCalled();
      expect(gsMock.unregisterAll).toHaveBeenCalled();
      expect(gsMock.register).toHaveBeenCalled();
      expect(ipcSend).toHaveBeenCalledWith(SHORTCUT_IPC_CHANNELS.configChanged, newConfig);
    });

    it('rejects config with internal L1 error', async () => {
      await manager.init();

      const { writeFile } = await import('node:fs/promises');

      const config = manager.getConfig()!;
      const duplicate: ShortcutBinding = {
        id: 'duplicate',
        actionId: config.bindings[0].actionId,
        accelerator: config.bindings[0].accelerator,
        scope: config.bindings[0].scope,
        enabled: true,
        platform: 'all',
        source: 'user',
      };

      const badConfig: ShortcutConfig = {
        version: 1,
        bindings: [...config.bindings, duplicate],
        lastModified: Date.now(),
      };

      const result = await manager.handleConfigUpdate(badConfig);

      expect(result.saved).toBe(false);
      expect(result.conflicts.length).toBeGreaterThan(0);
      expect(writeFile).not.toHaveBeenCalled();
    });
  });

  describe('handleContextUpdate', () => {
    it('propagates to context manager', async () => {
      await manager.init();

      manager.handleContextUpdate({ isRecordingShortcut: true, focusedArea: 'chatInput' });

      expect((manager as any).contextManager.getContext().isRecordingShortcut).toBe(true);
      expect((manager as any).contextManager.getContext().focusedArea).toBe('chatInput');
    });
  });

  describe('getDefaults', () => {
    it('returns all default bindings', () => {
      const defaults = manager.getDefaults();

      expect(defaults.bindings).toHaveLength(11);
      expect(defaults.bindings.every((b: ShortcutBinding) => b.source === 'default')).toBe(true);
    });
  });

  describe('destroy', () => {
    it('unregisters all global shortcuts', async () => {
      await manager.init();

      manager.destroy();

      expect(gsMock.unregisterAll).toHaveBeenCalled();
    });
  });
});

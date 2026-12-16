import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ShortcutAction, ShortcutBinding, ShortcutContext } from 'shared/shortcut/types';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';

const mockLogger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

vi.mock('lib/logger', () => ({
  createAppLogger: () => mockLogger,
}));

const { ShortcutDispatcher } = await import('../ShortcutDispatcher');

describe('ShortcutDispatcher', () => {
  let ipcSend: ReturnType<typeof vi.fn>;

  const mainAction: ShortcutAction = {
    id: 'window.toggleVisibility',
    label: 'Toggle Visibility',
    description: 'Show/hide overlay',
    category: 'window',
    target: 'main',
    allowScopes: ['global'],
    defaultBindings: [{ accelerator: 'Mod+Shift+O', scope: 'global' }],
  };

  const rendererAction: ShortcutAction = {
    id: 'ai.send',
    label: 'AI Send',
    description: 'Send to AI',
    category: 'ai',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [{ accelerator: 'Mod+Enter', scope: 'local' }],
  };

  const sampleBinding: ShortcutBinding = {
    id: 'b1',
    actionId: 'window.toggleVisibility',
    accelerator: 'Cmd+Shift+O',
    scope: 'global',
    enabled: true,
    platform: 'all',
    source: 'default',
  };

  const sampleContext: ShortcutContext = {
    route: '/',
    focusedArea: 'none',
    modalOpen: false,
    isRecordingShortcut: false,
    prompterVisible: false,
    hasLastAnswer: false,
    canSubmitPendingQuestion: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    ipcSend = vi.fn();
  });

  it('calls registered handler for main-target action', () => {
    const handler = vi.fn();
    const dispatcher = new ShortcutDispatcher(ipcSend);

    dispatcher.registerMainHandler('window.toggleVisibility', handler);
    dispatcher.dispatch({
      action: mainAction,
      binding: sampleBinding,
      context: sampleContext,
    });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({
      binding: sampleBinding,
      context: sampleContext,
    });
  });

  it('sends IPC for renderer-target action', () => {
    const dispatcher = new ShortcutDispatcher(ipcSend);

    dispatcher.dispatch({
      action: rendererAction,
      binding: { ...sampleBinding, id: 'b2', actionId: 'ai.send' },
      context: sampleContext,
    });

    expect(ipcSend).toHaveBeenCalledWith(
      SHORTCUT_IPC_CHANNELS.actionTriggered,
      { actionId: 'ai.send', bindingId: 'b2' },
    );
  });

  it('logs warning for unregistered main action without crashing', () => {
    const dispatcher = new ShortcutDispatcher(ipcSend);

    dispatcher.dispatch({
      action: mainAction,
      binding: sampleBinding,
      context: sampleContext,
    });

    expect(mockLogger.warn).toHaveBeenCalled();
  });

  it('catches error thrown by handler without crashing', () => {
    const dispatcher = new ShortcutDispatcher(ipcSend);
    dispatcher.registerMainHandler('window.toggleVisibility', () => {
      throw new Error('test handler error');
    });

    expect(() => {
      dispatcher.dispatch({
        action: mainAction,
        binding: sampleBinding,
        context: sampleContext,
      });
    }).not.toThrow();

    expect(mockLogger.error).toHaveBeenCalledWith(
      'ShortcutDispatcher.dispatch failed',
      { error: expect.any(String) },
    );
  });
});

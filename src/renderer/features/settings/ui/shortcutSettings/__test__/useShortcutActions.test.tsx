// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useShortcutActions } from '../useShortcutActions';
import type { ShortcutActionId } from 'shared/shortcut/types';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';

describe('useShortcutActions', () => {
  let actionCallback:
    | ((data: { actionId: string; bindingId: string }) => void)
    | null = null;

  beforeEach(() => {
    actionCallback = null;

    // Override the global mock to capture the onActionTriggered callback
    window.App.shortcut = {
      onActionTriggered: vi.fn(
        (cb: (data: { actionId: string; bindingId: string }) => void) => {
          actionCallback = cb;
          return () => {};
        }
      ),
    } as unknown as typeof window.App.shortcut;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not throw when shortcut preload API is unavailable', async () => {
    window.App.shortcut = undefined as unknown as typeof window.App.shortcut;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    function TestComponent() {
      useShortcutActions();
      return null;
    }

    await expect(
      act(async () => {
        root.render(<TestComponent />);
      })
    ).resolves.toBeUndefined();

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('catches handler exception without breaking the listener', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const onSuccess = vi.fn();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    let registerHandler = null as unknown as ReturnType<
      typeof useShortcutActions
    >['registerHandler'];

    function TestComponent() {
      const { registerHandler: rh } = useShortcutActions();
      registerHandler = rh;
      return null;
    }

    await act(async () => {
      root.render(<TestComponent />);
    });

    // Register a handler that throws
    const unsub1 = registerHandler('ai.send' as ShortcutActionId, () => {
      throw new Error('handler error');
    });
    // Register a handler that succeeds
    const unsub2 = registerHandler(
      'capture.screenshot' as ShortcutActionId,
      () => {
        onSuccess();
      }
    );

    // Trigger the throwing handler — should NOT propagate
    expect(() => {
      act(() => {
        actionCallback!({ actionId: 'ai.send', bindingId: 'binding-1' });
      });
    }).not.toThrow();

    // Verify the error was logged
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[shortcut] handler error:',
      'ai.send',
      expect.any(Error)
    );

    // Trigger the non-throwing handler — should still work
    act(() => {
      actionCallback!({
        actionId: 'capture.screenshot',
        bindingId: 'binding-2',
      });
    });

    expect(onSuccess).toHaveBeenCalledTimes(1);

    unsub1();
    unsub2();
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    consoleErrorSpy.mockRestore();
  });

  it('emits notification when handler throws and notificationCenter is provided', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const mockNotify = vi.fn();
    const mockNotificationCenter = {
      notify: mockNotify,
    } as unknown as NotificationCenter;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    let registerHandler = null as unknown as ReturnType<
      typeof useShortcutActions
    >['registerHandler'];

    function TestComponent() {
      const { registerHandler: rh } = useShortcutActions({
        notificationCenter: mockNotificationCenter,
      });
      registerHandler = rh;
      return null;
    }

    await act(async () => {
      root.render(<TestComponent />);
    });

    registerHandler('capture.screenshot' as ShortcutActionId, () => {
      throw new Error('screenshot failed');
    });

    act(() => {
      actionCallback!({
        actionId: 'capture.screenshot',
        bindingId: 'binding-1',
      });
    });

    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'warning',
        code: 'retryable',
        reason: 'shortcut_handler_error',
        message: expect.stringContaining('capture.screenshot'),
      })
    );

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    consoleErrorSpy.mockRestore();
  });

  it('does not emit notification when notificationCenter is not provided', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    let registerHandler = null as unknown as ReturnType<
      typeof useShortcutActions
    >['registerHandler'];

    function TestComponent() {
      const { registerHandler: rh } = useShortcutActions();
      registerHandler = rh;
      return null;
    }

    await act(async () => {
      root.render(<TestComponent />);
    });

    registerHandler('ai.send' as ShortcutActionId, () => {
      throw new Error('handler error');
    });

    // Should not throw even without notificationCenter
    expect(() => {
      act(() => {
        actionCallback!({ actionId: 'ai.send', bindingId: 'binding-1' });
      });
    }).not.toThrow();

    expect(consoleErrorSpy).toHaveBeenCalled();

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
    consoleErrorSpy.mockRestore();
  });
});

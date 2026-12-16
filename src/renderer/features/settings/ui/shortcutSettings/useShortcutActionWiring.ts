import { useEffect } from 'react';
import { useShortcutActions } from './useShortcutActions';
import type { ShortcutActionId } from 'shared/shortcut/types';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';

interface ShortcutActionCallbacks {
  onAiSend?: () => void;
  onAiRegenerate?: () => void;
  onScreenshot?: () => void;
  onToggleStt?: () => void;
  onToggleAlwaysOnTop?: () => void;
  onTogglePrompterMode?: () => void;
  onOpenSettings?: () => void;
  onIncreaseOpacity?: () => void;
  onDecreaseOpacity?: () => void;
  onCreateSession?: () => void;
}

export function useShortcutActionWiring(callbacks: ShortcutActionCallbacks) {
  const { registerHandler } = useShortcutActions({
    notificationCenter: getNotificationRuntime().center,
  });

  useEffect(() => {
    const unsubs: (() => void)[] = [];
    if (callbacks.onAiSend) unsubs.push(registerHandler('ai.send' as ShortcutActionId, callbacks.onAiSend));
    if (callbacks.onAiRegenerate) unsubs.push(registerHandler('ai.regenerate' as ShortcutActionId, callbacks.onAiRegenerate));
    if (callbacks.onScreenshot) unsubs.push(registerHandler('capture.screenshot' as ShortcutActionId, callbacks.onScreenshot));
    if (callbacks.onToggleStt) unsubs.push(registerHandler('stt.toggleRecording' as ShortcutActionId, callbacks.onToggleStt));
    if (callbacks.onToggleAlwaysOnTop) unsubs.push(registerHandler('window.toggleAlwaysOnTop' as ShortcutActionId, callbacks.onToggleAlwaysOnTop));
    if (callbacks.onTogglePrompterMode) unsubs.push(registerHandler('prompter.toggleMode' as ShortcutActionId, callbacks.onTogglePrompterMode));
    if (callbacks.onOpenSettings) unsubs.push(registerHandler('app.openSettings' as ShortcutActionId, callbacks.onOpenSettings));
    if (callbacks.onIncreaseOpacity) unsubs.push(registerHandler('window.increaseOpacity' as ShortcutActionId, callbacks.onIncreaseOpacity));
    if (callbacks.onDecreaseOpacity) unsubs.push(registerHandler('window.decreaseOpacity' as ShortcutActionId, callbacks.onDecreaseOpacity));
    if (callbacks.onCreateSession) unsubs.push(registerHandler('session.create' as ShortcutActionId, callbacks.onCreateSession));
    return () => { for (const u of unsubs) u(); };
  }, [callbacks, registerHandler]);
}

import type { ShortcutAction, ShortcutActionId, ShortcutBinding, ShortcutContext } from 'shared/shortcut/types';
import { SHORTCUT_IPC_CHANNELS } from 'shared/shortcut/ipc';
import { createAppLogger } from 'lib/logger';

const logger = createAppLogger('main');

export type DispatchInput = { action: ShortcutAction; binding: ShortcutBinding; context: ShortcutContext };
export type MainHandler = (input: { binding: ShortcutBinding; context: ShortcutContext }) => void;

export class ShortcutDispatcher {
  private handlers = new Map<ShortcutActionId, MainHandler>();
  constructor(private ipcSend: (channel: string, ...args: unknown[]) => void) {}

  registerMainHandler(actionId: ShortcutActionId, handler: MainHandler): void {
    this.handlers.set(actionId, handler);
  }

  dispatch(input: DispatchInput): void {
    try {
      const { action, binding, context } = input;
      if (action.target === 'main') {
        const handler = this.handlers.get(action.id);
        if (handler) { handler({ binding, context }); }
        else { logger.warn(`No main handler registered for action: ${action.id}`); }
        return;
      }
      if (action.target === 'renderer') {
        this.ipcSend(SHORTCUT_IPC_CHANNELS.actionTriggered, { actionId: action.id, bindingId: binding.id });
      }
    } catch (err) {
      logger.error('ShortcutDispatcher.dispatch failed', { error: String(err) });
    }
  }
}

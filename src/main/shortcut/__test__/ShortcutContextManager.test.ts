import { describe, expect, it, beforeEach } from 'vitest';
import { DEFAULT_SHORTCUT_CONTEXT } from 'shared/shortcut/types';
import { ShortcutContextManager } from '../ShortcutContextManager';

describe('ShortcutContextManager', () => {
  let manager: ShortcutContextManager;
  beforeEach(() => {
    manager = new ShortcutContextManager();
  });

  it('starts with default context', () => {
    expect(manager.getContext()).toEqual(DEFAULT_SHORTCUT_CONTEXT);
  });
  it('updates context with partial', () => {
    manager.updateContext({ focusedArea: 'chatInput', modalOpen: true });
    const ctx = manager.getContext();
    expect(ctx.focusedArea).toBe('chatInput');
    expect(ctx.modalOpen).toBe(true);
    expect(ctx.route).toBe('/chat');
  });
  it('evaluates when expression against current context', () => {
    manager.updateContext({ focusedArea: 'chatInput' });
    expect(manager.evaluateWhen("focusedArea == 'chatInput'").matched).toBe(true);
  });
  it('returns matched: true for undefined expression', () => {
    expect(manager.evaluateWhen(undefined).matched).toBe(true);
  });
});

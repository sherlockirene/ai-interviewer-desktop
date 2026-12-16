import { describe, it, expect } from 'vitest';
import { BUILT_IN_ACTIONS } from '../shortcutActions';

describe('shortcutActions', () => {
  it('uses a distinguishable key for window visibility', () => {
    const action = BUILT_IN_ACTIONS.find(a => a.id === 'window.toggleVisibility');
    expect(action?.defaultBindings[0].accelerator).toBe('Mod+Shift+H');
  });
  it('includes session.create action with Mod+N default binding', () => {
    const action = BUILT_IN_ACTIONS.find((a) => a.id === 'session.create');
    expect(action).toBeDefined();
    expect(action!.category).toBe('session');
    expect(action!.target).toBe('renderer');
    expect(action!.allowScopes).toEqual(['local']);
    expect(action!.defaultBindings).toHaveLength(1);
    expect(action!.defaultBindings[0].accelerator).toBe('Mod+N');
    expect(action!.defaultBindings[0].scope).toBe('local');
  });

  it('has unique action IDs', () => {
    const ids = BUILT_IN_ACTIONS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

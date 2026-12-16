import { describe, expect, it, beforeEach } from 'vitest';
import type { ShortcutAction, ShortcutActionId, ShortcutBinding, NormalizedKeyCombo } from 'shared/shortcut/types';
import { ShortcutRegistry } from '../ShortcutRegistry';

const sampleActions: ShortcutAction[] = [
  {
    id: 'ai.send', label: 'Send', description: 'Send to AI',
    category: 'ai', target: 'renderer', allowScopes: ['local'], defaultBindings: [],
  },
  {
    id: 'window.toggleVisibility', label: 'Toggle', description: 'Show/hide',
    category: 'window', target: 'main', allowScopes: ['global'], defaultBindings: [],
  },
];

const sampleBindings: ShortcutBinding[] = [
  {
    id: 'b1', actionId: 'ai.send', accelerator: 'Mod+Enter', scope: 'local',
    enabled: true, when: "focusedArea == 'chatInput'", platform: 'all', source: 'default',
  },
  {
    id: 'b2', actionId: 'ai.send', accelerator: 'Enter', scope: 'local',
    enabled: true, when: "focusedArea == 'promptEditor'", platform: 'all', source: 'user',
  },
  {
    id: 'b3', actionId: 'window.toggleVisibility', accelerator: 'Mod+Shift+O',
    scope: 'global', enabled: true, platform: 'all', source: 'default',
  },
  {
    id: 'b4', actionId: 'ai.send', accelerator: 'Mod+Enter', scope: 'local',
    enabled: false, platform: 'all', source: 'user',
  },
];

describe('ShortcutRegistry', () => {
  let registry: ShortcutRegistry;

  beforeEach(() => {
    registry = new ShortcutRegistry();
    registry.registerActions(sampleActions);
    registry.setBindings(sampleBindings);
  });

  it('getAction returns action by id', () => {
    const action = registry.getAction('ai.send');
    expect(action).toBeDefined();
    expect(action!.label).toBe('Send');
  });

  it('does not treat explicit Ctrl as Command on macOS', () => {
    registry.setBindings([{ ...sampleBindings[0], accelerator: 'Ctrl+Shift+1' }]);
    expect(registry.match({ accelerator: 'Cmd+Shift+1', modifiers: ['Cmd', 'Shift'], key: '1' }, 'local')).toHaveLength(0);
    expect(registry.match({ accelerator: 'Ctrl+Shift+1', modifiers: ['Ctrl', 'Shift'], key: '1' }, 'local')).toHaveLength(1);
  });

  it('resolves Mod to the platform command without conflating explicit modifiers', () => {
    const windows = new ShortcutRegistry('win32');
    windows.setBindings(sampleBindings);
    expect(windows.match({ accelerator: 'Ctrl+Enter', modifiers: ['Ctrl'], key: 'Enter' }, 'local')).toHaveLength(1);
    expect(windows.match({ accelerator: 'Cmd+Enter', modifiers: ['Cmd'], key: 'Enter' }, 'local')).toHaveLength(0);
  });

  it('getAction returns undefined for unknown id', () => {
    expect(registry.getAction('unknown' as ShortcutActionId)).toBeUndefined();
  });

  it('getAllActions returns all registered actions', () => {
    expect(registry.getAllActions()).toHaveLength(2);
  });

  it('match returns enabled binding matching combo and scope', () => {
    const combo: NormalizedKeyCombo = { accelerator: 'Cmd+Enter', modifiers: ['Cmd'], key: 'Enter' };
    const result = registry.match(combo, 'local');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('b1');
  });

  it('match returns multiple candidates for same combo with different when', () => {
    const combo: NormalizedKeyCombo = { accelerator: 'Enter', modifiers: [], key: 'Enter' };
    const result = registry.match(combo, 'local');
    expect(result).toHaveLength(1);
  });

  it('match returns empty for unmatched scope', () => {
    const combo: NormalizedKeyCombo = { accelerator: 'Cmd+Enter', modifiers: ['Cmd'], key: 'Enter' };
    const result = registry.match(combo, 'global');
    expect(result).toHaveLength(0);
  });

  it('match does not return disabled bindings', () => {
    const combo: NormalizedKeyCombo = { accelerator: 'Cmd+Enter', modifiers: ['Cmd'], key: 'Enter' };
    const result = registry.match(combo, 'local');
    expect(result.find((b) => b.id === 'b4')).toBeUndefined();
  });

  it('match normalizes Mod modifier in matching', () => {
    const combo: NormalizedKeyCombo = { accelerator: 'Mod+Enter', modifiers: ['Mod'], key: 'Enter' };
    const result = registry.match(combo, 'local');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('b1');
  });

  it('getBindingsForAction returns all bindings for an action', () => {
    const bindings = registry.getBindingsForAction('ai.send');
    expect(bindings).toHaveLength(3); // includes disabled one
  });

  it('getBindingsForAction returns empty for unknown action', () => {
    expect(registry.getBindingsForAction('unknown' as ShortcutActionId)).toHaveLength(0);
  });
});

// Unit tests for ShortcutSettingsView (grid layout).
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ShortcutSettingsView } from '../ShortcutSettingsView';
import type { ShortcutAction, ShortcutConfig } from 'shared/shortcut/types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const MOCK_ACTIONS: ShortcutAction[] = [
  {
    id: 'window.toggleAlwaysOnTop',
    label: 'Toggle Always on Top',
    description: 'Toggle the always-on-top state of the window',
    category: 'window',
    target: 'renderer',
    allowScopes: ['global'],
    defaultBindings: [{ accelerator: 'Mod+Shift+P', scope: 'global' }],
  },
  {
    id: 'capture.screenshot',
    label: 'Screenshot',
    description: 'Capture a screenshot',
    category: 'capture',
    target: 'renderer',
    allowScopes: ['global', 'local'],
    defaultBindings: [{ accelerator: 'Mod+Shift+S', scope: 'global' }],
  },
  {
    id: 'ai.send',
    label: 'Send AI Request',
    description: 'Send the current question to AI',
    category: 'ai',
    target: 'renderer',
    allowScopes: ['local'],
    defaultBindings: [{ accelerator: 'Mod+Enter', scope: 'local' }],
  },
];

const MOCK_CONFIG: ShortcutConfig = {
  version: 1,
  lastModified: Date.now(),
  bindings: [
    {
      id: 'default-window.toggleAlwaysOnTop-global-Mod+Shift+P',
      actionId: 'window.toggleAlwaysOnTop',
      accelerator: 'Mod+Shift+P',
      scope: 'global',
      enabled: true,
      platform: 'all',
      priority: 0,
      source: 'default',
    },
    {
      id: 'default-capture.screenshot-global-Mod+Shift+S',
      actionId: 'capture.screenshot',
      accelerator: 'Mod+Shift+S',
      scope: 'global',
      enabled: true,
      platform: 'all',
      priority: 0,
      source: 'default',
    },
  ],
};

describe('ShortcutSettingsView', () => {
  beforeEach(() => {
    if (!window.App) {
      (window as unknown as Record<string, unknown>).App = {} as typeof window.App;
    }
    window.App.shortcut = {
      getConfig: () => Promise.resolve(MOCK_CONFIG),
      getDefaults: () => Promise.resolve(MOCK_CONFIG),
      getAllActions: () => Promise.resolve(MOCK_ACTIONS),
      updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
      removeBinding: () =>
        Promise.resolve({ config: MOCK_CONFIG }),
      resetDefaults: () => Promise.resolve(MOCK_CONFIG),
      setContext: () => Promise.resolve(),
      validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
      onConfigChanged: () => () => undefined,
      onActionTriggered: () => () => undefined,
      onRegisterFailed: () => () => undefined,
    } as unknown as typeof window.App.shortcut;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders header with title and restore defaults button', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    expect(container.textContent).toContain('shortcuts.title');
    expect(container.textContent).toContain('shortcuts.restoreDefaults');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('renders action rows from getAllActions', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    // Labels from i18n
    expect(container.textContent).toContain('shortcuts.actions.window.toggleAlwaysOnTop.label');
    expect(container.textContent).toContain('shortcuts.actions.capture.screenshot.label');
    expect(container.textContent).toContain('shortcuts.actions.ai.send.label');

    // Descriptions from i18n
    expect(container.textContent).toContain('shortcuts.actions.window.toggleAlwaysOnTop.description');
    expect(container.textContent).toContain('shortcuts.actions.capture.screenshot.description');
    expect(container.textContent).toContain('shortcuts.actions.ai.send.description');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('provides stable layout cells for both scopes without duplicating controls', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(<ShortcutSettingsView />));
    expect(container.querySelectorAll('[data-shortcut-cell="action"]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-shortcut-cell="local"]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-shortcut-cell="global"]')).toHaveLength(3);
    expect(container.querySelector('[data-shortcut-cell="local"]')?.getAttribute('data-scope-label')).toBe('shortcuts.localShortcut');
    act(() => root.unmount());
  });

  it('shows column headers for local and global shortcut', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    expect(container.textContent).toContain('shortcuts.localShortcut');
    expect(container.textContent).toContain('shortcuts.globalShortcut');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('shows ShortcutRecorder with accelerator for existing bindings', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    // Existing bindings have accelerators (formatted for display on darwin)
    expect(container.textContent).toContain('\u2318\u21E7P');  // ⌘⇧P
    expect(container.textContent).toContain('\u2318\u21E7S');  // ⌘⇧S

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('shows Click to record for allowed scope without binding', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    // capture.screenshot allows local scope but no local binding exists
    expect(container.textContent).toContain('shortcuts.recordPlaceholder');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('shows dash for scopes not allowed by action', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    // window.toggleAlwaysOnTop only allows global, so local shows 'shortcuts.notAvailable'
    // ai.send only allows local, so global shows 'shortcuts.notAvailable'
    const notAvailableCount = (container.textContent!.match(/shortcuts\.notAvailable/g) || []).length;
    expect(notAvailableCount).toBeGreaterThanOrEqual(2);

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('shows loading placeholder when config is null', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // Override getConfig to return null to trigger loading
    window.App.shortcut.getConfig = () => Promise.resolve(null as unknown as ShortcutConfig);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    expect(container.textContent).toContain('shortcuts.loading');

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('renders power toggle icons for existing bindings', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<ShortcutSettingsView />);
    });

    // Power (enabled) or PowerOff (disabled) icons should be present for existing bindings
    // SVG elements with these icons are rendered inside the toggle buttons
    const buttons = container.querySelectorAll('button');
    const toggleButtons = Array.from(buttons).filter(btn =>
      btn.querySelector('svg')
    );
    expect(toggleButtons.length).toBeGreaterThanOrEqual(2);

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});

// @vitest-environment jsdom
// Storybook preload mock regression tests.
import { describe, expect, it } from 'vitest';

import { ensureStorybookAppMock } from '../ensureStorybookAppMock';

describe('ensureStorybookAppMock', () => {
  it('fills shortcut preload API when Storybook has no Electron preload', async () => {
    (window as unknown as Record<string, unknown>).App = {};

    ensureStorybookAppMock(window);

    expect(window.App.shortcut).toBeDefined();
    const actions = await window.App.shortcut.getAllActions();
    expect(actions).toHaveLength(11);
    expect(actions.map(action => action.id)).toContain('app.openSettings');
    await expect(window.App.shortcut.getConfig()).resolves.toMatchObject({
      bindings: expect.arrayContaining([
        expect.objectContaining({
          actionId: 'app.openSettings',
          accelerator: 'Mod+,',
          scope: 'local',
        }),
      ]),
    });
    await expect(window.App.shortcut.setContext({})).resolves.toBeUndefined();
    expect(window.App.shortcut.onActionTriggered(() => undefined)).toEqual(
      expect.any(Function)
    );
  });
});

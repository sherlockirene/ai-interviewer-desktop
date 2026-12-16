// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { SettingsPageShell } from '../SettingsPageShell';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  Reflect.deleteProperty(window, 'App');
  document.body.innerHTML = '';
});

describe('SettingsPageShell Windows viewport', () => {
  it('marks the workspace to use the height remaining below the Windows titlebar', () => {
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { runtime: { platform: 'win32' } },
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => {
      root.render(
        <SettingsPageShell
          isEmbedded={false}
          header={<h1>设置</h1>}
          sectionNav={<nav>设置导航</nav>}
        >
          <section>设置内容</section>
        </SettingsPageShell>
      );
    });

    expect(
      container
        .querySelector('.settings-workspace')
        ?.getAttribute('data-windows-window-frame')
    ).toBe('true');
  });
});

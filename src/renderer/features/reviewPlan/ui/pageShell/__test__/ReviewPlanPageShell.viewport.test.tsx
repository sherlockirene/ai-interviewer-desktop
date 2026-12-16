// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { ReviewPlanPageShell } from '../ReviewPlanPageShell';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  Reflect.deleteProperty(window, 'App');
  document.body.innerHTML = '';
});

describe('ReviewPlanPageShell Windows viewport', () => {
  it('fills only the content viewport below the custom Windows titlebar', () => {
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
        <MemoryRouter>
          <ReviewPlanPageShell>
            <div>计划内容</div>
          </ReviewPlanPageShell>
        </MemoryRouter>
      );
    });

    const page = container.querySelector('[data-testid="review-plan-page"]');
    expect(page?.className).toContain('h-full');
    expect(page?.className).toContain('w-full');
  });
});

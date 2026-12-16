// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { MainScreenPanels } from '../MainScreenPanels';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('MainScreenPanels layout', () => {
  it('exposes the persisted review-plan page from the top-level header', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MemoryRouter>
          <MainScreenPanels
            shouldShowHeaderBar
            title="Title"
            description="Description"
            detailPanel={<div>detail</div>}
          />
        </MemoryRouter>
      );
    });

    const reviewPlanLink = container.querySelector(
      'a[href="/review"]'
    ) as HTMLAnchorElement | null;
    expect(reviewPlanLink).not.toBeNull();
    expect(reviewPlanLink?.textContent).toBe('Review plans');
  });

  it('keeps root container shrinkable inside parent flex layouts', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenPanels
          shouldShowHeaderBar={false}
          title="Title"
          description="Description"
          detailPanel={<div>detail</div>}
        />
      );
    });

    const rootNode = container.firstElementChild as HTMLElement | null;
    expect(rootNode).not.toBeNull();
    expect(rootNode?.className).toContain('min-h-0');
    expect(rootNode?.className).toContain('w-full');
  });

  it('does not force remaining-height fill on panel root', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenPanels
          shouldShowHeaderBar={false}
          title="Title"
          description="Description"
          detailPanel={<div>detail</div>}
        />
      );
    });

    const rootNode = container.firstElementChild as HTMLElement | null;
    expect(rootNode).not.toBeNull();
    expect(rootNode?.className).not.toContain('flex-1');
  });

  it('renders detail panel directly without redundant wrapper in no-header mode', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainScreenPanels
          shouldShowHeaderBar={false}
          title="Title"
          description="Description"
          detailPanel={<div data-testid="detail-panel">detail</div>}
        />
      );
    });

    const rootNode = container.firstElementChild as HTMLElement | null;
    expect(rootNode).not.toBeNull();
    expect(rootNode?.children).toHaveLength(1);
    expect(rootNode?.firstElementChild?.getAttribute('data-testid')).toBe(
      'detail-panel'
    );
  });
});

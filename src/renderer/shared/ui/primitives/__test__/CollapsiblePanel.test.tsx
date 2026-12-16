// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CollapsiblePanel } from '../CollapsiblePanel';

describe('CollapsiblePanel', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  };

  it('should render panel with title', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <CollapsiblePanel title="Test Panel" isOpen={false} onToggle={() => {}}>
          <p>Panel content</p>
        </CollapsiblePanel>
      );
    });

    expect(container.textContent).toContain('Test Panel');

    cleanup(container, root);
  });

  it('should hide children when closed', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <CollapsiblePanel title="Test Panel" isOpen={false} onToggle={() => {}}>
          <p>Hidden content</p>
        </CollapsiblePanel>
      );
    });

    expect(container.textContent).not.toContain('Hidden content');

    cleanup(container, root);
  });

  it('should show children when open', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <CollapsiblePanel title="Test Panel" isOpen={true} onToggle={() => {}}>
          <p>Visible content</p>
        </CollapsiblePanel>
      );
    });

    expect(container.textContent).toContain('Visible content');

    cleanup(container, root);
  });

  it('should call onToggle when button is clicked', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onToggle = vi.fn();

    act(() => {
      root.render(
        <CollapsiblePanel title="Test Panel" isOpen={false} onToggle={onToggle}>
          <p>Panel content</p>
        </CollapsiblePanel>
      );
    });

    const button = container.querySelector('button');
    expect(button).toBeTruthy();

    act(() => {
      button?.click();
    });

    expect(onToggle).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });

  it('should have data-collapsible-panel attribute', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <CollapsiblePanel title="Test Panel" isOpen={false} onToggle={() => {}}>
          <p>Panel content</p>
        </CollapsiblePanel>
      );
    });

    const panel = container.querySelector('[data-collapsible-panel]');
    expect(panel).toBeTruthy();

    cleanup(container, root);
  });

  it('should apply custom className', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <CollapsiblePanel title="Test Panel" isOpen={false} onToggle={() => {}} className="custom-class">
          <p>Panel content</p>
        </CollapsiblePanel>
      );
    });

    const panel = container.querySelector('[data-collapsible-panel]');
    expect(panel?.classList.contains('custom-class')).toBe(true);

    cleanup(container, root);
  });

  it('should render without a dedicated separator element between header and content', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <CollapsiblePanel title="Test Panel" isOpen={true} onToggle={() => {}}>
          <p>Panel content</p>
        </CollapsiblePanel>
      );
    });

    const panel = container.querySelector('[data-collapsible-panel]');
    expect(panel).toBeTruthy();
    expect(panel?.querySelector('hr')).toBeNull();
    expect(container.textContent).toContain('Panel content');

    cleanup(container, root);
  });
});

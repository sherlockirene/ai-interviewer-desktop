// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Text } from '../Text';

describe('Text', () => {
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

  it('should render content', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<Text content="Hello World" />);
    });

    expect(container.textContent).toContain('Hello World');

    cleanup(container, root);
  });

  it('should apply variant classes', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<Text content="Title" variant="title" />);
    });

    const element = container.querySelector('[data-text-variant="title"]');
    expect(element).toBeTruthy();
    expect(element?.textContent).toBe('Title');

    cleanup(container, root);
  });

  it('should separate title and body line-height hierarchy', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <div>
          <Text content="Title" variant="title" />
          <Text content="Body" variant="body" />
        </div>
      );
    });

    const title = container.querySelector('[data-text-variant="title"]');
    const body = container.querySelector('[data-text-variant="body"]');

    expect(title?.className).toContain('leading');
    expect(body?.className).toContain('leading');
    expect(title?.className).not.toBe(body?.className);

    cleanup(container, root);
  });
});

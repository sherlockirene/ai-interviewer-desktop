// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BulletList } from '../BulletList';

describe('BulletList', () => {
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

  it('should render list items', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<BulletList items={['Item 1', 'Item 2', 'Item 3']} />);
    });

    expect(container.textContent).toContain('Item 1');
    expect(container.textContent).toContain('Item 2');
    expect(container.textContent).toContain('Item 3');

    cleanup(container, root);
  });

  it('should respect maxVisible prop', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<BulletList items={['1', '2', '3', '4', '5']} maxVisible={3} />);
    });

    expect(container.textContent).toContain('1');
    expect(container.textContent).toContain('2');
    expect(container.textContent).toContain('3');
    expect(container.textContent).not.toContain('4');
    expect(container.textContent).toContain('+2 more');

    cleanup(container, root);
  });

  it('should call onExpandChange when expand button is clicked', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onExpandChange = vi.fn();

    act(() => {
      root.render(
        <BulletList
          items={['1', '2', '3', '4', '5']}
          maxVisible={3}
          onExpandChange={onExpandChange}
        />
      );
    });

    const button = container.querySelector('button');
    expect(button).toBeTruthy();

    act(() => {
      button?.click();
    });

    expect(onExpandChange).toHaveBeenCalledWith(true);

    cleanup(container, root);
  });

  it('should render all items when expanded is true', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <BulletList
          items={['1', '2', '3', '4', '5']}
          maxVisible={3}
          expanded={true}
        />
      );
    });

    expect(container.textContent).toContain('1');
    expect(container.textContent).toContain('2');
    expect(container.textContent).toContain('3');
    expect(container.textContent).toContain('4');
    expect(container.textContent).toContain('5');
    expect(container.textContent).not.toContain('more');

    cleanup(container, root);
  });

  it('should use custom renderItem when provided', () => {
    const container = createContainer();
    const root = createRoot(container);

    const items = [
      { title: 'Task 1', status: 'done' },
      { title: 'Task 2', status: 'pending' },
    ];

    act(() => {
      root.render(
        <BulletList
          items={items}
          renderItem={(item) => `${item.title} (${item.status})`}
        />
      );
    });

    expect(container.textContent).toContain('Task 1 (done)');
    expect(container.textContent).toContain('Task 2 (pending)');

    cleanup(container, root);
  });

  it('should handle empty list', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<BulletList items={[]} />);
    });

    const list = container.querySelector('ul');
    expect(list).toBeTruthy();
    expect(list?.children.length).toBe(0);

    cleanup(container, root);
  });

  it('should apply custom className', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<BulletList items={['Item 1']} className="custom-class" />);
    });

    const list = container.querySelector('ul');
    expect(list?.classList.contains('custom-class')).toBe(true);

    cleanup(container, root);
  });

  it('should have data-bullet-list attribute', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<BulletList items={['Item 1']} />);
    });

    const list = container.querySelector('[data-bullet-list]');
    expect(list).toBeTruthy();

    cleanup(container, root);
  });

  it('should render a bullet marker before each item', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<BulletList items={['Item 1']} />);
    });

    const firstItem = container.querySelector('li');
    expect(firstItem).toBeTruthy();

    const marker = firstItem?.querySelector('span[aria-hidden="true"]');
    expect(marker?.textContent).toBe('•');

    cleanup(container, root);
  });
});

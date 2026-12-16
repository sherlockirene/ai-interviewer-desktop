// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ChipCloud } from '../ChipCloud';

describe('ChipCloud', () => {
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

  it('should render chips', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<ChipCloud items={['React', 'TypeScript', 'Node.js']} />);
    });

    expect(container.textContent).toContain('React');
    expect(container.textContent).toContain('TypeScript');
    expect(container.textContent).toContain('Node.js');

    cleanup(container, root);
  });

  it('should respect maxRows', () => {
    const container = createContainer();
    const root = createRoot(container);
    const manyItems = Array.from({ length: 20 }, (_, i) => `Skill ${i}`);

    act(() => {
      root.render(<ChipCloud items={manyItems} maxRows={2} />);
    });

    // Should show "+X more" indicator
    expect(container.textContent).toMatch(/\+\d+ more/);

    cleanup(container, root);
  });

  it('should return null when items is empty', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<ChipCloud items={[]} />);
    });

    expect(container.firstChild).toBeNull();

    cleanup(container, root);
  });

  it('should apply colorScheme classes', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<ChipCloud items={['Test']} colorScheme="skill" />);
    });

    const chip = container.querySelector('span');
    expect(chip).toBeTruthy();
    expect(chip?.classList.contains('bg-[var(--ui-status-success-surface)]')).toBe(true);

    cleanup(container, root);
  });

  it('should render chips with rounded soft-surface styling', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<ChipCloud items={['Test']} />);
    });

    const chip = container.querySelector('[data-chip-cloud] span');
    expect(chip?.className).toContain('rounded');
    expect(chip?.className).toContain('ring');

    cleanup(container, root);
  });

  it('should apply custom className', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<ChipCloud items={['Item 1']} className="custom-class" />);
    });

    const wrapper = container.querySelector('div');
    expect(wrapper?.classList.contains('custom-class')).toBe(true);

    cleanup(container, root);
  });

  it('should have data-chip-cloud attribute', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<ChipCloud items={['Item 1']} />);
    });

    const cloud = container.querySelector('[data-chip-cloud]');
    expect(cloud).toBeTruthy();

    cleanup(container, root);
  });
});

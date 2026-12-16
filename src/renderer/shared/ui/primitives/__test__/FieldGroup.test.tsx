// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { FieldGroup } from '../FieldGroup';

describe('FieldGroup', () => {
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

  it('should render with title', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <FieldGroup title="Personal Information">
          <div>Content</div>
        </FieldGroup>
      );
    });

    expect(container.textContent).toContain('Personal Information');
    expect(container.textContent).toContain('Content');

    cleanup(container, root);
  });

  it('should use vertical layout by default', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <FieldGroup title="Default Layout">
          <div>Item 1</div>
          <div>Item 2</div>
        </FieldGroup>
      );
    });

    const contentDiv = container.querySelector('[data-field-group] > div');
    expect(contentDiv?.className).toContain('space-y-2');

    cleanup(container, root);
  });

  it('should use horizontal layout when specified', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <FieldGroup title="Horizontal Layout" layout="horizontal">
          <div>Item 1</div>
          <div>Item 2</div>
        </FieldGroup>
      );
    });

    const contentDiv = container.querySelector('[data-field-group] > div');
    expect(contentDiv?.className).toContain('flex');
    expect(contentDiv?.className).toContain('gap-4');

    cleanup(container, root);
  });

  it('should render a flat container without card chrome', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <FieldGroup title="Surface">
          <div>Content</div>
        </FieldGroup>
      );
    });

    const element = container.querySelector('[data-field-group]');
    expect(element?.className).toContain('space-y-4');
    expect(element?.className).not.toContain('rounded');
    expect(element?.className).not.toContain('bg-zinc');
    expect(element?.className).not.toContain('ring');
    expect(element?.className).not.toContain('border-t');

    cleanup(container, root);
  });

  it('should have data-field-group attribute', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <FieldGroup title="Test">
          <div>Content</div>
        </FieldGroup>
      );
    });

    const element = container.querySelector('[data-field-group]');
    expect(element).toBeTruthy();

    cleanup(container, root);
  });

  it('should apply custom className', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <FieldGroup title="Custom Class" className="custom-class another-class">
          <div>Content</div>
        </FieldGroup>
      );
    });

    const element = container.querySelector('[data-field-group]');
    expect(element?.className).toContain('custom-class');
    expect(element?.className).toContain('another-class');
    expect(element?.className).toContain('space-y');
    expect(element?.className).not.toContain('rounded');

    cleanup(container, root);
  });

  it('should render title with proper styling classes', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <FieldGroup title="Styled Title">
          <div>Content</div>
        </FieldGroup>
      );
    });

    const title = container.querySelector('h3');
    expect(title?.className).toContain('text-sm');
    expect(title?.className).toContain('font-semibold');
    expect(title?.className).toContain('text-[var(--ui-text-primary)]');
    expect(title?.className).toContain('uppercase');
    expect(title?.className).toContain('tracking-wider');

    cleanup(container, root);
  });
});

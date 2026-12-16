// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Timeline } from '../Timeline';

describe('Timeline', () => {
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

  it('should render timeline items', () => {
    const container = createContainer();
    const root = createRoot(container);

    const items = [
      { degree: 'B.S. Computer Science', school: 'MIT', years: '2018-2022' },
      { degree: 'M.S. AI', school: 'Stanford', years: '2022-2024' },
    ];

    act(() => {
      root.render(
        <Timeline
          items={items}
          format={{ title: 'degree', subtitle: 'school', period: 'years' }}
        />
      );
    });

    expect(container.textContent).toContain('B.S. Computer Science');
    expect(container.textContent).toContain('MIT');
    expect(container.textContent).toContain('2018-2022');
    expect(container.textContent).toContain('M.S. AI');
    expect(container.textContent).toContain('Stanford');

    cleanup(container, root);
  });

  it('should return null when items is empty', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<Timeline items={[]} format={{ title: 'name' }} />);
    });

    expect(container.firstChild).toBeNull();

    cleanup(container, root);
  });

  it('should render all format fields (title, subtitle, period, description)', () => {
    const container = createContainer();
    const root = createRoot(container);

    const items = [
      {
        role: 'Software Engineer',
        company: 'Tech Corp',
        duration: '2020-2022',
        details: 'Full-stack development',
      },
    ];

    act(() => {
      root.render(
        <Timeline
          items={items}
          format={{
            title: 'role',
            subtitle: 'company',
            period: 'duration',
            description: 'details',
          }}
        />
      );
    });

    expect(container.textContent).toContain('Software Engineer');
    expect(container.textContent).toContain('Tech Corp');
    expect(container.textContent).toContain('2020-2022');
    expect(container.textContent).toContain('Full-stack development');

    cleanup(container, root);
  });

  it('should handle array description by joining with commas', () => {
    const container = createContainer();
    const root = createRoot(container);

    const items = [
      {
        project: 'AI Platform',
        tasks: ['Design', 'Implementation', 'Testing'],
      },
    ];

    act(() => {
      root.render(
        <Timeline
          items={items}
          format={{ title: 'project', description: 'tasks' }}
        />
      );
    });

    expect(container.textContent).toContain('AI Platform');
    expect(container.textContent).toContain('Design, Implementation, Testing');

    cleanup(container, root);
  });

  it('should have data-timeline attribute', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <Timeline items={[{ name: 'Test' }]} format={{ title: 'name' }} />
      );
    });

    const timeline = container.querySelector('[data-timeline]');
    expect(timeline).toBeTruthy();

    cleanup(container, root);
  });

  it('should render connector line between timeline items', () => {
    const container = createContainer();
    const root = createRoot(container);

    const items = [
      { role: 'Developer' },
      { role: 'Designer' },
    ];

    act(() => {
      root.render(<Timeline items={items} format={{ title: 'role' }} />);
    });

    const lines = container.querySelectorAll('[role="presentation"]');
    expect(lines.length).toBe(1);

    cleanup(container, root);
  });

  it('should apply custom className', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <Timeline
          items={[{ name: 'Test' }]}
          format={{ title: 'name' }}
          className="custom-timeline"
        />
      );
    });

    const timeline = container.querySelector('[data-timeline]');
    expect(timeline?.classList.contains('custom-timeline')).toBe(true);

    cleanup(container, root);
  });

  it('should not render subtitle when format.subtitle is not provided', () => {
    const container = createContainer();
    const root = createRoot(container);

    const items = [
      { role: 'Developer', company: 'Acme' },
    ];

    act(() => {
      root.render(
        <Timeline items={items} format={{ title: 'role' }} />
      );
    });

    // Title should be rendered
    expect(container.textContent).toContain('Developer');
    // Subtitle should not appear since not in format
    expect(container.textContent).not.toContain('Acme');

    cleanup(container, root);
  });

  it('should not render period when item lacks the period field', () => {
    const container = createContainer();
    const root = createRoot(container);

    const items = [
      { role: 'Developer' },
    ];

    act(() => {
      root.render(
        <Timeline items={items} format={{ title: 'role', period: 'years' }} />
      );
    });

    expect(container.textContent).toContain('Developer');
    // Should not crash or render undefined
    expect(container.textContent).not.toContain('undefined');

    cleanup(container, root);
  });
});

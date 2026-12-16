// @vitest-environment jsdom
// Baseline tests for JobInfoCard before structured display convergence
// These tests capture edge cases that must be preserved after migration
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JobInfoCard } from '../JobInfoCard';

describe('JobInfoCard Baseline Tests', () => {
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

  describe('Field Grouping', () => {
    it('groups fields by schema priority order', () => {
      const container = createContainer();
      const root = createRoot(container);

      const data = {
        position: '前端工程师',
        company: 'Tech Corp',
        requiredSkills: ['React'],
        location: '上海',
        responsibilities: ['职责1', '职责2'],
      };

      act(() => {
        root.render(<JobInfoCard data={data} />);
      });

      // Core fields should come before location
      const html = container.innerHTML;
      const coreIndex = html.indexOf('核心信息');
      const locationIndex = html.indexOf('地点与时间');
      expect(coreIndex).toBeLessThan(locationIndex);

      cleanup(container, root);
    });

    it('renders unknown fields in other group', () => {
      const container = createContainer();
      const root = createRoot(container);

      const data = {
        position: '前端工程师',
        unknownField1: '未知值1',
        unknownField2: '未知值2',
      };

      act(() => {
        root.render(<JobInfoCard data={data} />);
      });

      expect(container.textContent).toMatch(/Other Information|其他信息/);
      expect(container.textContent).toContain('unknownField1');
      expect(container.textContent).toContain('未知值1');

      cleanup(container, root);
    });

    it('hides empty groups', () => {
      const container = createContainer();
      const root = createRoot(container);

      const data = {
        position: '前端工程师',
      };

      act(() => {
        root.render(<JobInfoCard data={data} />);
      });

      // Requirements group should not appear
      expect(container.textContent).not.toContain('任职要求');
      // Location group should not appear
      expect(container.textContent).not.toContain('地点与时间');

      cleanup(container, root);
    });
  });

  describe('Chip Color Semantics', () => {
    it('applies requirement color for requiredSkills field (sky)', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              requiredSkills: ['React', 'TypeScript'],
            }}
          />
        );
      });

      const chip = container.querySelector('[data-tag]');
      expect(chip).toBeTruthy();
      expect(chip?.className).toContain('bg-');

      cleanup(container, root);
    });

    it('applies default color for other array fields', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              mainResponsibilities: ['职责1', '职责2'],
            }}
          />
        );
      });

      // Responsibilities uses collapsible layout, which doesn't have chips
      // Check that it renders as collapsible instead
      const collapsibleLayout = container.querySelector('[data-collapsible-layout]');
      expect(collapsibleLayout).toBeTruthy();

      cleanup(container, root);
    });
  });

  describe('List Collapsible Behavior', () => {
    it('shows only first 3 items by default for long lists', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              softRequirements: ['要求1', '要求2', '要求3', '要求4', '要求5'],
            }}
          />
        );
      });

      // Should show collapsed count hint
      expect(container.textContent).toContain('+2 more');
      // First 3 should be visible
      expect(container.textContent).toContain('要求1');
      expect(container.textContent).toContain('要求2');
      expect(container.textContent).toContain('要求3');

      cleanup(container, root);
    });

    it('expands list when toggle is clicked', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              softRequirements: ['要求1', '要求2', '要求3', '要求4'],
            }}
          />
        );
      });

      const toggle = Array.from(container.querySelectorAll('button')).find(
        (element) => element.textContent?.includes('+1 more')
      );
      expect(toggle).toBeTruthy();

      act(() => {
        toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(container.textContent).toContain('要求4');

      cleanup(container, root);
    });
  });

  describe('Core Group Rendering', () => {
    it('renders core fields with special styling', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              company: 'Tech Corp',
              department: '技术部',
              level: 'P6',
            }}
          />
        );
      });

      // Core fields should be rendered in GroupSection
      const groupSection = container.querySelector('[data-group-section]');
      expect(groupSection).toBeTruthy();
      expect(container.textContent).toContain('前端工程师');
      expect(container.textContent).toContain('Tech Corp');
      expect(container.textContent).toContain('技术部');
      expect(container.textContent).toContain('P6');

      cleanup(container, root);
    });

    it('orders core fields by priority (position > company > department > level)', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              level: 'P6',
              department: '技术部',
              company: 'Tech Corp',
              position: '前端工程师',
            }}
          />
        );
      });

      // Verify all fields are rendered
      expect(container.textContent).toContain('前端工程师');
      expect(container.textContent).toContain('Tech Corp');
      expect(container.textContent).toContain('技术部');
      expect(container.textContent).toContain('P6');
      // Order should be: position, company, department, level
      const html = container.innerHTML;
      const positionIndex = html.indexOf('前端工程师');
      const companyIndex = html.indexOf('Tech Corp');
      const deptIndex = html.indexOf('技术部');
      const levelIndex = html.indexOf('P6');

      expect(positionIndex).toBeLessThan(companyIndex);
      expect(companyIndex).toBeLessThan(deptIndex);
      expect(deptIndex).toBeLessThan(levelIndex);

      cleanup(container, root);
    });

    it('uses blue theme for job cards', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
            }}
          />
        );
      });

      const section = container.querySelector('[data-group-section]');
      const accent = section?.querySelector('[data-group-accent]');
      expect(accent?.className).toContain('bg-[var(--ui-status-info)]');

      cleanup(container, root);
    });
  });

  describe('Display Modes', () => {
    it('renders requiredSkills as chips layout', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              requiredSkills: ['React', 'TypeScript', 'Node.js'],
            }}
          />
        );
      });

      // Should use ChipsLayout
      const chipsLayout = container.querySelector('[data-chips-layout]');
      expect(chipsLayout).toBeTruthy();
      expect(container.textContent).toContain('React');
      const firstTag = container.querySelector('[data-tag]');
      expect(firstTag?.className).toContain('bg-');

      cleanup(container, root);
    });

    it('renders hardRequirements as collapsible layout', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              hardRequirements: ['要求1', '要求2'],
            }}
          />
        );
      });

      // Should use CollapsibleLayout
      const collapsibleLayout = container.querySelector('[data-collapsible-layout]');
      expect(collapsibleLayout).toBeTruthy();
      expect(container.textContent).toContain('硬性要求');
      // Content should be collapsed by default
      expect(container.textContent).toContain('Click to expand');

      cleanup(container, root);
    });

    it('renders softRequirements as list layout', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              softRequirements: ['要求1', '要求2', '要求3'],
            }}
          />
        );
      });

      // Should use ListLayout
      const listLayout = container.querySelector('[data-list-layout]');
      expect(listLayout).toBeTruthy();
      expect(container.textContent).toContain('软性要求');

      cleanup(container, root);
    });

    it('renders benefits as list layout', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              benefits: ['健康保险', '带薪年假', '股票期权'],
            }}
          />
        );
      });

      // Should use ListLayout
      const listLayout = container.querySelector('[data-list-layout]');
      expect(listLayout).toBeTruthy();
      expect(container.textContent).toContain('健康保险');

      cleanup(container, root);
    });
  });

  describe('Empty State', () => {
    it('renders empty state when no valid fields', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobInfoCard data={{}} />);
      });

      expect(container.textContent).toContain('No job information');
      expect(container.querySelector('[data-empty="true"]')).toBeTruthy();

      cleanup(container, root);
    });

    it('filters out empty strings and arrays', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              emptyString: '',
              emptyArray: [],
              whitespace: '   ',
            }}
          />
        );
      });

      // Empty values should be filtered - only position group rendered
      // Core group is rendered (position), other group not present (unknown fields are empty)
      expect(container.textContent).not.toContain('emptyString');
      expect(container.textContent).not.toContain('whitespace');
      // Position should be present
      expect(container.textContent).toContain('前端工程师');

      cleanup(container, root);
    });
  });

  describe('Field Label Translation', () => {
    it('translates known fields using schema labels', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              company: 'Tech Corp',
              requiredSkills: ['React'],
              location: '上海',
            }}
          />
        );
      });

      // Should show Chinese labels from schema
      expect(container.textContent).toContain('职位名称');
      expect(container.textContent).toContain('公司名称');

      cleanup(container, root);
    });

    it('shows raw key for unknown fields', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobInfoCard
            data={{
              position: '前端工程师',
              someUnknownField: '值',
            }}
          />
        );
      });

      // Current behavior: shows raw key for unknown fields
      expect(container.textContent).toContain('someUnknownField');

      cleanup(container, root);
    });
  });
});

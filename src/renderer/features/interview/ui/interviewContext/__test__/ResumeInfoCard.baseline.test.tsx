// @vitest-environment jsdom
// Baseline tests for ResumeInfoCard before structured display convergence
// These tests capture edge cases that must be preserved after migration
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ResumeInfoCard } from '../ResumeInfoCard';

describe('ResumeInfoCard Baseline Tests', () => {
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
        selfEvaluation: '自我评价内容',
        name: '张三',
        education: ['本科'],
        coreSkills: ['React'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={data} />);
      });

      // Core fields should come before selfEvaluation
      const html = container.innerHTML;
      const coreIndex = html.indexOf('核心信息');
      const selfEvalIndex = html.indexOf('自我评价');
      expect(coreIndex).toBeLessThan(selfEvalIndex);

      cleanup(container, root);
    });

    it('renders unknown fields in other group', () => {
      const container = createContainer();
      const root = createRoot(container);

      const data = {
        name: '张三',
        unknownField1: '未知值1',
        unknownField2: '未知值2',
      };

      act(() => {
        root.render(<ResumeInfoCard data={data} />);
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
        name: '张三',
      };

      act(() => {
        root.render(<ResumeInfoCard data={data} />);
      });

      // Education group should not appear
      expect(container.textContent).not.toContain('教育背景');

      cleanup(container, root);
    });
  });

  describe('Chip Color Semantics', () => {
    it('applies skill color for coreSkills field', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              coreSkills: ['React', 'TypeScript'],
            }}
          />
        );
      });

      const chip = container.querySelector('[data-tag]');
      expect(chip).toBeTruthy();
      expect(chip?.className).toContain('bg-');

      cleanup(container, root);
    });

    it('applies requirement color for requiredSkills field', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              requiredSkills: ['Java', 'Python'],
            }}
          />
        );
      });

      const chip = container.querySelector('[data-tag]');
      expect(chip).toBeTruthy();
      expect(chip?.className).toContain('bg-');

      cleanup(container, root);
    });
  });

  describe('List Collapsible Behavior', () => {
    it('shows only first 3 items by default for long lists', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              responsibilities: ['职责1', '职责2', '职责3', '职责4', '职责5'],
            }}
          />
        );
      });

      // Should show collapsed count hint
      expect(container.textContent).toContain('+2 more');
      // First 3 should be visible
      expect(container.textContent).toContain('职责1');
      expect(container.textContent).toContain('职责2');
      expect(container.textContent).toContain('职责3');

      cleanup(container, root);
    });

    it('expands list when toggle is clicked', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              responsibilities: ['职责1', '职责2', '职责3', '职责4'],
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

      expect(container.textContent).toContain('职责4');

      cleanup(container, root);
    });
  });

  describe('Core Group Rendering', () => {
    it('renders core fields with special styling', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              currentPosition: '前端工程师',
              yearsOfExperience: '5年',
            }}
          />
        );
      });

      // Core fields should be rendered in GroupSection
      const groupSection = container.querySelector('[data-group-section]');
      expect(groupSection).toBeTruthy();
      expect(container.textContent).toContain('张三');
      expect(container.textContent).toContain('前端工程师');

      cleanup(container, root);
    });

    it('orders core fields by priority (name > currentPosition > yearsOfExperience)', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              yearsOfExperience: '5年',
              currentPosition: '前端工程师',
              name: '张三',
            }}
          />
        );
      });

      // Verify all fields are rendered
      expect(container.textContent).toContain('张三');
      expect(container.textContent).toContain('前端工程师');
      expect(container.textContent).toContain('5年');
      // Order should be: name, currentPosition, yearsOfExperience
      const html = container.innerHTML;
      const nameIndex = html.indexOf('张三');
      const positionIndex = html.indexOf('前端工程师');
      const yearsIndex = html.indexOf('5年');

      expect(nameIndex).toBeLessThan(positionIndex);
      expect(positionIndex).toBeLessThan(yearsIndex);

      cleanup(container, root);
    });
  });

  describe('Nested extractedInfo wrapper regression', () => {
    it('unwraps extractedInfo wrapper and renders inner fields instead of wrapper key', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              extractedInfo: {
                extractedInfo: {
                  name: '张三',
                  currentPosition: '前端工程师',
                },
              },
            }}
          />
        );
      });

      expect(container.textContent).toContain('姓名');
      expect(container.textContent).toContain('张三');
      expect(container.textContent).toContain('当前职位');
      expect(container.textContent).not.toContain('extractedInfo');

      cleanup(container, root);
    });
  });

  describe('Complex Structure Detection', () => {
    it('renders object arrays through the structured display fallback', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              education: [
                { school: '清华', degree: '本科' },
                { school: '北大', degree: '硕士' },
              ],
            }}
          />
        );
      });

      // Should render the structured display card wrapper
      const resumeCard = container.querySelector('[data-resume-card]');
      expect(resumeCard).toBeTruthy();
      // Timeline should be present
      expect(container.textContent).toContain('清华');
      expect(container.textContent).toContain('北大');

      cleanup(container, root);
    });

    it('uses legacy layout for simple string-only data', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              location: '北京',
              coreSkills: ['React', 'Vue'],
            }}
          />
        );
      });

      // Should use grouped legacy layout
      const groupSection = container.querySelector('[data-group-section]');
      expect(groupSection).toBeTruthy();

      cleanup(container, root);
    });
  });

  describe('Empty State', () => {
    it('renders empty state when no valid fields', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<ResumeInfoCard data={{}} />);
      });

      expect(container.textContent).toContain('No resume information');
      expect(container.querySelector('[data-empty="true"]')).toBeTruthy();

      cleanup(container, root);
    });

    it('filters out empty strings and arrays', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              emptyString: '',
              emptyArray: [],
              whitespace: '   ',
            }}
          />
        );
      });

      // Empty values should be filtered - only name group rendered
      // Core group is rendered (name), other group not present (unknown fields are empty)
      const sections = container.querySelectorAll('[data-group-section]');
      // Core section may or may not be present based on field grouping
      // Just verify empty fields are filtered
      expect(container.textContent).not.toContain('emptyString');
      expect(container.textContent).not.toContain('whitespace');
      // Name should be present
      expect(container.textContent).toContain('张三');

      cleanup(container, root);
    });
  });

  describe('Field Label Translation', () => {
    it('translates known fields using schema labels', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
              yearsOfExperience: '5年',
            }}
          />
        );
      });

      // Should show Chinese labels from schema
      expect(container.textContent).toContain('姓名');
      expect(container.textContent).toContain('工作年限');

      cleanup(container, root);
    });

    it('shows raw key for unknown fields', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeInfoCard
            data={{
              name: '张三',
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

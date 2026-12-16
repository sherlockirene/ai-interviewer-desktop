// @vitest-environment jsdom
// TDD Tests for JobInfoCard component
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JobInfoCard } from '../JobInfoCard';
import type { ExtractedJobInfo } from 'shared/interview-context/types';
import { jobDisplayConfig } from '../../structuredDisplay/config/jobDisplayConfig';

describe('JobInfoCard', () => {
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

  describe('basic rendering', () => {
    it('renders with core group section', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Should show "核心信息" group section
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('前端工程师');
      cleanup(container, root);
    });

    it('renders single string field as text', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        location: '上海',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      expect(container.textContent).toContain('前端工程师');
      expect(container.textContent).toContain('上海');
      cleanup(container, root);
    });

    it('renders array field as tags/chips', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        requiredSkills: ['React', 'TypeScript', 'Node.js'],
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      expect(container.textContent).toContain('React');
      expect(container.textContent).toContain('TypeScript');
      expect(container.textContent).toContain('Node.js');
      cleanup(container, root);
    });

    it('renders mixed string and array fields', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        company: 'Tech Corp',
        requiredSkills: ['React', 'TypeScript'],
        location: '上海',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      expect(container.textContent).toContain('前端工程师');
      expect(container.textContent).toContain('Tech Corp');
      expect(container.textContent).toContain('上海');
      expect(container.textContent).toContain('React');
      expect(container.textContent).toContain('TypeScript');
      cleanup(container, root);
    });
  });

  describe('field labels', () => {
    it('renders group section titles', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        location: '上海',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Group titles are shown
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('地点与时间');
      cleanup(container, root);
    });

    it('translates common field names to Chinese', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        company: 'Tech Corp',
        requiredSkills: ['React'],
        location: '上海',
        salaryRange: '30-50K',
        department: '技术部',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Group titles
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('任职要求');
      expect(container.textContent).toContain('地点与时间');
      expect(container.textContent).toContain('薪酬福利');
      cleanup(container, root);
    });
  });

  describe('empty state', () => {
    it('renders empty state message when data is empty object', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {};

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      expect(container.textContent).toContain('No job information');
      cleanup(container, root);
    });

    it('renders empty state message when data has no valid fields', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '',
        requiredSkills: [],
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      expect(container.textContent).toContain('No job information');
      cleanup(container, root);
    });
  });

  describe('UI styling', () => {
    it('applies editorial section split styles via GroupSection', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      const groupSection = container.querySelector('[data-group-section]');
      expect(groupSection?.className).toContain('space-y-3');
      expect(groupSection?.className).toContain('py-4');
      cleanup(container, root);
    });

    it('renders core fields as plain detail layout without hero card', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        company: 'Tech Corp',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      const hero = container.querySelector('[data-hero-layout]');
      expect(hero).toBeNull();
      expect(container.textContent).toContain('职位名称');
      expect(container.textContent).toContain('公司名称');
      cleanup(container, root);
    });

    it('renders tags with distinct styles', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        requiredSkills: ['React', 'TypeScript'],
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      const chipCloud = container.querySelector('[data-chip-cloud]');
      expect(chipCloud).toBeTruthy();
      const firstChip = chipCloud?.querySelector('span');
      expect(firstChip?.className).toContain('bg-');
      cleanup(container, root);
    });
  });

  describe('long text handling', () => {
    it('handles long text fields gracefully', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        description: '这是一个详细的岗位描述，包含了很多关于职位的信息，需要正确显示在卡片中而不破坏布局',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      expect(container.textContent).toContain('这是一个详细的岗位描述');
      cleanup(container, root);
    });

    it('handles many array items', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        requirements: ['React', 'TypeScript', 'Node.js', 'Vue', 'Angular', 'Python', 'Go', 'Rust', 'Java', 'C++'],
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      expect(container.textContent).toContain('C++');
      cleanup(container, root);
    });
  });

  describe('grouped layout', () => {
    it('passes adapter-generated displayModel to primitives card', async () => {
      vi.resetModules();

      const displayModel = {
        theme: 'blue' as const,
        sections: [
          {
            key: 'core',
            title: '核心信息',
            fields: [
              {
                key: 'position',
                label: '职位名称',
                kind: 'text' as const,
                value: '前端工程师',
                textVariant: 'subtitle' as const,
              },
            ],
          },
        ],
      };

      const mapExtractedInfoToDisplayModel = vi.fn(() => displayModel);
      const primitivesSpy = vi.fn(() => <div data-mocked-primitives>mocked</div>);

      vi.doMock(
        'renderer/domain/display/adapters/mapExtractedInfoToDisplayModel',
        () => ({
          mapExtractedInfoToDisplayModel,
        })
      );
      vi.doMock('../PrimitivesStructuredInfoCard', () => ({
        PrimitivesStructuredInfoCard: primitivesSpy,
      }));

      const { JobInfoCard: MockedJobInfoCard } = await import('../JobInfoCard');

      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
      };

      act(() => {
        root.render(<MockedJobInfoCard data={jobInfo} />);
      });

      expect(mapExtractedInfoToDisplayModel).toHaveBeenCalledWith({
        data: jobInfo,
        config: jobDisplayConfig,
      });
      expect(primitivesSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          displayModel,
          emptyState: {
            title: 'No job information',
            message: 'Select a job to see details',
          },
        }),
        undefined
      );
      expect(container.querySelector('[data-mocked-primitives]')).toBeTruthy();

      cleanup(container, root);
      vi.doUnmock(
        'renderer/domain/display/adapters/mapExtractedInfoToDisplayModel'
      );
      vi.doUnmock('../PrimitivesStructuredInfoCard');
    });

    it('renders core group as detail list layout', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '高级前端工程师',
        company: '某节跳动',
        level: 'P6',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Should render "核心信息" group section
      expect(container.textContent).toContain('核心信息');
      const heroLayout = container.querySelector('[data-hero-layout]');
      expect(heroLayout).toBeNull();
      expect(container.textContent).toContain('职位名称');
      expect(container.textContent).toContain('职级');
      cleanup(container, root);
    });

    it('groups fields by Schema groups in correct priority order', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        company: 'Tech Corp',
        requiredSkills: ['React'],
        location: '上海',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Should show group sections
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('地点与时间');
      expect(container.textContent).toContain('任职要求');
      cleanup(container, root);
    });

    it('renders responsibilities as collapsible layout', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        mainResponsibilities: ['负责前端架构', '带领技术团队'],
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Should use CollapsibleLayout
      const collapsibleLayout = container.querySelector('[data-collapsible-layout]');
      expect(collapsibleLayout).toBeTruthy();
      expect(container.textContent).toContain('主要职责');
      // Content should be collapsed by default
      expect(container.textContent).toContain('Click to expand');
      cleanup(container, root);
    });

    it('renders skills as chips layout', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        requiredSkills: ['React', 'TypeScript', 'Node.js'],
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Should use ChipsLayout
      const chipsLayout = container.querySelector('[data-chips-layout]');
      expect(chipsLayout).toBeTruthy();
      expect(container.textContent).toContain('React');
      const firstTag = container.querySelector('[data-tag]');
      expect(firstTag?.className).toContain('ui-status-info');
      cleanup(container, root);
    });

    it('renders unknown fields in other section', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
        customField1: '自定义值1',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      // Should show "Other Information" / "其他信息" group for unknown fields
      expect(container.textContent).toMatch(/Other Information|其他信息/);
      // Should display raw key for unknown fields
      expect(container.textContent).toContain('customField1');
      cleanup(container, root);
    });

    it('uses blue theme for job cards', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        position: '前端工程师',
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      const section = container.querySelector('[data-group-section]');
      const title = section?.querySelector('[data-group-title]');
      expect(title?.className).toContain('text-[var(--ui-text-subtle)]');
      expect(title?.className).toContain(
        'text-[length:var(--ui-font-size-11px)]'
      );
      const accent = section?.querySelector('[data-group-accent]');
      expect(accent?.className).toContain('bg-[var(--ui-status-info)]');
      cleanup(container, root);
    });

    it('renders nested objects through the table primitive', () => {
      const container = createContainer();
      const root = createRoot(container);
      const jobInfo: ExtractedJobInfo = {
        interviewFlow: {
          rounds: 3,
          owner: '招聘经理',
        },
      };

      act(() => {
        root.render(<JobInfoCard data={jobInfo} />);
      });

      const table = container.querySelector('[data-data-table]');
      expect(table).toBeTruthy();
      expect(container.textContent).toContain('rounds');
      expect(container.textContent).toContain('招聘经理');
      cleanup(container, root);
    });
  });
});

// @vitest-environment jsdom
// TDD Tests for ResumeInfoCard component
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ResumeInfoCard } from '../ResumeInfoCard';
import type { ExtractedResumeInfo } from 'shared/interview-context/types';
import { resumeDisplayConfig } from '../../structuredDisplay/config/resumeDisplayConfig';

describe('ResumeInfoCard', () => {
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
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Should show "核心信息" group section
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('张三');
      cleanup(container, root);
    });

    it('renders single string field as text', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        education: '本科',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      expect(container.textContent).toContain('张三');
      expect(container.textContent).toContain('本科');
      cleanup(container, root);
    });

    it('renders array field as tags/chips', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        coreSkills: ['React', 'TypeScript', 'Node.js'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      expect(container.textContent).toContain('React');
      expect(container.textContent).toContain('TypeScript');
      expect(container.textContent).toContain('Node.js');
      cleanup(container, root);
    });

    it('renders mixed string and array fields', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        coreSkills: ['React', 'TypeScript'],
        education: '本科',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      expect(container.textContent).toContain('张三');
      expect(container.textContent).toContain('本科');
      expect(container.textContent).toContain('React');
      expect(container.textContent).toContain('TypeScript');
      cleanup(container, root);
    });
  });

  describe('field labels and groups', () => {
    it('renders group section titles', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        education: '本科',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Group titles are shown
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('教育背景');
      cleanup(container, root);
    });

    it('translates common field names to Chinese', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        coreSkills: ['React'],
        education: '本科',
        currentCompany: 'Tech Corp',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Group titles and field labels
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('核心技能');
      expect(container.textContent).toContain('教育背景');
      expect(container.textContent).toContain('当前公司');
      cleanup(container, root);
    });
  });

  describe('empty state', () => {
    it('renders empty state message when data is empty object', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {};

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      expect(container.textContent).toContain('No resume information');
      cleanup(container, root);
    });

    it('renders empty state message when data has no valid fields', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '',
        skills: [],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      expect(container.textContent).toContain('No resume information');
      cleanup(container, root);
    });
  });

  describe('UI styling', () => {
    it('applies editorial section split styles via GroupSection', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      const groupSection = container.querySelector('[data-group-section]');
      expect(groupSection?.className).toContain('space-y-3');
      expect(groupSection?.className).toContain('py-4');
      cleanup(container, root);
    });

    it('renders core fields as plain detail layout without hero card', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        currentPosition: '前端工程师',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      const hero = container.querySelector('[data-hero-layout]');
      expect(hero).toBeNull();
      expect(container.textContent).toContain('姓名');
      expect(container.textContent).toContain('当前职位');
      cleanup(container, root);
    });

    it('renders tags with distinct styles', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        coreSkills: ['React', 'TypeScript'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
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
      const resumeInfo: ExtractedResumeInfo = {
        summary: '这是一段很长的个人简介，包含了很多详细信息，需要正确显示在卡片中而不破坏布局',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      expect(container.textContent).toContain('这是一段很长的个人简介');
      cleanup(container, root);
    });

    it('handles many array items', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        coreSkills: ['React', 'TypeScript', 'Node.js', 'Vue', 'Angular', 'Python', 'Go', 'Rust'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      expect(container.textContent).toContain('Rust');
      cleanup(container, root);
    });

    it('renders duplicate skills without key warning', () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        coreSkills: ['Lua', 'Lua', 'Python'], // Intentionally duplicate
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Verify rendering success and no key duplicate warning
      expect(container.textContent).toContain('Lua');
      expect(container.textContent).toContain('Python');

      // Verify no React key duplicate warning was logged
      const keyWarnings = consoleError.mock.calls.filter(
        call => typeof call[0] === 'string' && call[0].includes('same key')
      );
      expect(keyWarnings).toHaveLength(0);

      // Cleanup
      cleanup(container, root);
      consoleError.mockRestore();
    });
  });

  describe('grouped layout', () => {
    it('passes adapter-generated displayModel to primitives card', async () => {
      vi.resetModules();

      const displayModel = {
        theme: 'emerald' as const,
        sections: [
          {
            key: 'core',
            title: '核心信息',
            fields: [
              {
                key: 'name',
                label: '姓名',
                kind: 'text' as const,
                value: '张三',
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

      const { ResumeInfoCard: MockedResumeInfoCard } = await import('../ResumeInfoCard');

      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
      };

      act(() => {
        root.render(<MockedResumeInfoCard data={resumeInfo} />);
      });

      expect(mapExtractedInfoToDisplayModel).toHaveBeenCalledWith({
        data: resumeInfo,
        config: resumeDisplayConfig,
      });
      expect(primitivesSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          displayModel,
          emptyState: {
            title: 'No resume information',
            message: 'Upload a resume to see details',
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
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        currentPosition: '资深前端工程师',
        yearsOfExperience: '5年',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Should render "核心信息" group section
      expect(container.textContent).toContain('核心信息');
      const heroLayout = container.querySelector('[data-hero-layout]');
      expect(heroLayout).toBeNull();
      expect(container.textContent).toContain('姓名');
      expect(container.textContent).toContain('工作年限');
      cleanup(container, root);
    });

    it('groups fields by Schema groups in correct priority order', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        education: '本科',
        workExperience: ['公司A', '公司B'],
        coreSkills: ['React'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Should show group sections in priority order
      expect(container.textContent).toContain('核心信息');
      expect(container.textContent).toContain('教育背景');
      expect(container.textContent).toContain('工作经历');
      // Skills should be in core group
      expect(container.textContent).toContain('核心技能');
      cleanup(container, root);
    });

    it('renders work experience as list layout', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        workExperience: ['某节跳动 - 高级前端', '阿里巴巴 - 前端工程师'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Should use ListLayout - check for data-list-layout
      const listLayout = container.querySelector('[data-list-layout]');
      expect(listLayout).toBeTruthy();
      expect(container.textContent).toContain('工作经历');
      cleanup(container, root);
    });

    it('renders project experience as collapsible layout', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        projectExperience: ['项目A: 电商平台', '项目B: 内部系统'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Should use CollapsibleLayout - check for data-collapsible-layout
      const collapsibleLayout = container.querySelector('[data-collapsible-layout]');
      expect(collapsibleLayout).toBeTruthy();
      expect(container.textContent).toContain('项目经历');
      // Content should be collapsed by default
      expect(container.textContent).toContain('Click to expand');
      cleanup(container, root);
    });

    it('renders skills as chips layout', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        coreSkills: ['React', 'TypeScript', 'Node.js'],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Should use ChipsLayout - check for data-chips-layout
      const chipsLayout = container.querySelector('[data-chips-layout]');
      expect(chipsLayout).toBeTruthy();
      expect(container.textContent).toContain('React');
      expect(container.textContent).toContain('TypeScript');
      cleanup(container, root);
    });

    it('renders unknown fields in other section', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        name: '张三',
        customField1: '自定义值1',
        unknownField: '未知字段值',
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      // Should show "Other Information" / "其他信息" group for unknown fields
      expect(container.textContent).toMatch(/Other Information|其他信息/);
      // Should display raw key for unknown fields
      expect(container.textContent).toContain('customField1');
      expect(container.textContent).toContain('unknownField');
      cleanup(container, root);
    });

    it('renders unknown dated object arrays through the timeline primitive', () => {
      const container = createContainer();
      const root = createRoot(container);
      const resumeInfo: ExtractedResumeInfo = {
        customTimeline: [
          {
            companyName: '示例公司',
            role: '前端工程师',
            period: '2021-2023',
            achievements: ['设计系统'],
          },
        ],
      };

      act(() => {
        root.render(<ResumeInfoCard data={resumeInfo} />);
      });

      const timeline = container.querySelector('[data-timeline]');
      expect(timeline).toBeTruthy();
      expect(container.textContent).toContain('示例公司');
      expect(container.textContent).toContain('2021-2023');
      cleanup(container, root);
    });
  });
});

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InterviewContextWordCloudPanel } from '../InterviewContextWordCloudPanel';
import type { ExtractedResumeInfo } from 'shared/interview-context/types';

describe('InterviewContextWordCloudPanel', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (
    container: HTMLDivElement,
    root: ReturnType<typeof createRoot>
  ) => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  };

  const sampleInfo: ExtractedResumeInfo = {
    name: '张八条',
    currentPosition: '前端工程师',
    yearsOfExperience: '3-4年',
    coreSkills: ['TypeScript', 'React', 'Node.js'],
    education: ['武汉大学 计算机科学'],
    workExperience: ['工业软件开发工程师'],
    projectExperience: ['CAD模块重构'],
  };

  it('renders theme differences for resume and job', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <>
          <InterviewContextWordCloudPanel
            entity="resume"
            structuredInfo={sampleInfo}
          />
          <InterviewContextWordCloudPanel
            entity="job"
            structuredInfo={{
              position: '工业软件开发工程师',
              company: '某工业平台公司',
              requiredSkills: ['C++', 'Qt'],
            }}
          />
        </>
      );
    });

    expect(
      container.querySelector('[data-word-cloud-panel="resume"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-word-cloud-panel="job"]')
    ).toBeTruthy();
    const resumeCanvas = container.querySelector(
      '[data-word-cloud-panel="resume"] > div'
    ) as HTMLElement | null;
    const jobCanvas = container.querySelector(
      '[data-word-cloud-panel="job"] > div'
    ) as HTMLElement | null;
    expect(resumeCanvas?.className).toContain('ui-word-cloud');
    expect(jobCanvas?.className).toContain('ui-word-cloud');
    expect(resumeCanvas?.className).toContain('h-[360px]');
    expect(jobCanvas?.className).toContain('h-[360px]');
    expect(container.querySelectorAll('[data-cloud-orbit]').length).toBe(0);
    expect(container.querySelectorAll('[data-cloud-ambient]').length).toBe(4);
    cleanup(container, root);
  });

  it('does not render inline controls in panel', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextWordCloudPanel
          entity="resume"
          structuredInfo={sampleInfo}
        />
      );
    });

    expect(container.querySelector('input[data-control]')).toBeNull();
    expect(container.querySelectorAll('[data-cloud-edge]').length).toBeGreaterThan(
      0
    );
    expect(container.querySelectorAll('[data-cloud-token]').length).toBeGreaterThan(
      0
    );

    cleanup(container, root);
  });

  it('editorial preview preserves words without relationship lines and uses selective motion', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => root.render(<InterviewContextWordCloudPanel entity="resume" structuredInfo={sampleInfo} appearance="editorial" />));
    expect(container.querySelector('[data-cloud-appearance="editorial"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-cloud-edge]')).toHaveLength(0);
    expect(container.querySelectorAll('.ui-cloud-star')).toHaveLength(0);
    expect(container.querySelectorAll('[data-cloud-drift="still"]').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-cloud-drift="horizontal"]').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-cloud-token]')).toHaveLength(8);
    cleanup(container, root);
  });

  it('supports an embedded frame without introducing a nested card border', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextWordCloudPanel
          entity="resume"
          structuredInfo={sampleInfo}
          frame="embedded"
        />
      );
    });

    const canvas = container.querySelector(
      '[data-word-cloud-panel="resume"] > div'
    ) as HTMLElement | null;
    expect(canvas?.className).toContain('border-0');
    expect(canvas?.className).toContain('rounded-none');
    expect(canvas?.className).toContain('shadow-none');
    cleanup(container, root);
  });

  it('renders a quiet readable headline without decorative glow', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextWordCloudPanel
          entity="resume"
          structuredInfo={sampleInfo}
        />
      );
    });

    const centerWord = container.querySelector('[data-cloud-headline]');
    expect(centerWord).toBeTruthy();
    expect(centerWord?.className).not.toContain('pulse');
    expect((centerWord as HTMLElement)?.style.fontSize).toBe('40px');
    const headlineShell = container.querySelector(
      '[data-cloud-headline-shell]'
    ) as HTMLElement | null;
    expect(headlineShell).toBeTruthy();
    expect(headlineShell?.className).toContain('relative');
    expect(headlineShell?.className).toContain('inline-flex');
    const primaryGlow = container.querySelector(
      '[data-cloud-headline-glow="primary"]'
    ) as HTMLElement | null;
    const secondaryGlow = container.querySelector(
      '[data-cloud-headline-glow="secondary"]'
    ) as HTMLElement | null;
    expect(primaryGlow).toBeTruthy();
    expect(secondaryGlow).toBeTruthy();
    for (const token of container.querySelectorAll<HTMLElement>('[data-cloud-token]')) {
      expect(token.style.opacity).toBe('1');
      expect(token.style.filter).toBe('');
      expect(token.style.textShadow).toBe('');
    }
    const headlineAnchor = container.querySelector(
      '[data-cloud-headline-anchor]'
    ) as HTMLElement | null;
    expect(headlineAnchor).toBeTruthy();
    expect(headlineAnchor?.style.left).toBe('50%');
    expect(headlineAnchor?.style.top).toBe('50%');

    cleanup(container, root);
  });
});

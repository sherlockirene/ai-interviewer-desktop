// @vitest-environment jsdom
// 受控结构化详情展开（structuredDetailsExpanded）测试：
// 宣发视频/外部编排需要逐帧受控展开「展开更多」详情区。

import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { InterviewContextPanel } from '../InterviewContextPanel';

import {
  cleanup,
  createContainer,
  mockJobInfo,
  mockResumeInfo,
} from './interviewContextPanelTestUtils';

const summaryProps = {
  resume: mockResumeInfo,
  job: mockJobInfo,
};

const queryDetails = (container: HTMLDivElement) =>
  container.querySelector('[data-entries-container]');

const queryCloudToggle = (
  container: HTMLDivElement,
  entity: 'resume' | 'job'
) =>
  container.querySelector<HTMLElement>(
    `[data-context-cloud-toggle="${entity}"]`
  );

describe('InterviewContextPanel controlled structured details', () => {
  it('renders structured details when structuredDetailsExpanded is true', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel {...summaryProps} structuredDetailsExpanded />
      );
    });

    const details = queryDetails(container);
    expect(details).toBeTruthy();
    expect(details?.childElementCount).toBeGreaterThan(0);
    expect(container.textContent).toContain('张三');
    cleanup(container, root);
  });

  it('does not expose a cloud toggle when expanded state is controlled without a callback', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          {...summaryProps}
          structuredDetailsExpanded={false}
        />
      );
    });

    const cloud = container.querySelector<HTMLElement>(
      '[data-context-cloud-region]'
    );
    expect(cloud).toBeTruthy();
    expect(cloud?.getAttribute('role')).toBeNull();
    act(() => {
      cloud?.click();
    });

    expect(queryDetails(container)?.childElementCount ?? 0).toBe(0);
    expect(container.querySelector('[data-summary-expand-toggle]')).toBeNull();
    cleanup(container, root);
  });

  it('includes the extraction summary in the cloud toggle area and shows a hover hint', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          {...summaryProps}
          resume={{ ...mockResumeInfo, compactSummary: '简历摘要' }}
        />
      );
    });

    const toggle = queryCloudToggle(container, 'resume');
    const summary = container.querySelector(
      '[data-context-card="resume"] [data-context-quality-summary]'
    );
    const hint = container.querySelector<HTMLElement>(
      '[data-context-expand-hint="resume"]'
    );

    expect(toggle).toBeTruthy();
    expect(summary?.closest('[data-context-cloud-toggle="resume"]')).toBe(
      toggle
    );
    expect(hint?.textContent).toBe('点击展开');
    expect(hint?.className).toContain('group-hover:opacity-100');
    act(() => {
      summary?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(
      container.querySelector('[data-context-expand-hint="resume"]')?.textContent
    ).toBe('点击收起');
    cleanup(container, root);
  });

  it('expands and collapses both detail cards by clicking either word cloud', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel {...summaryProps} />);
    });

    expect(queryDetails(container)?.childElementCount ?? 0).toBe(0);

    expect(container.querySelector('[data-summary-expand-toggle]')).toBeNull();
    const resumeCloud = queryCloudToggle(container, 'resume');
    const jobCloud = queryCloudToggle(container, 'job');
    expect(resumeCloud?.getAttribute('role')).toBe('button');
    expect(resumeCloud?.getAttribute('aria-expanded')).toBe('false');
    expect(jobCloud?.getAttribute('aria-expanded')).toBe('false');
    act(() => {
      resumeCloud?.click();
    });

    expect(
      container.querySelectorAll('[data-entries-container] > *').length
    ).toBeGreaterThan(0);
    expect(
      queryCloudToggle(container, 'resume')?.getAttribute('aria-expanded')
    ).toBe('true');
    expect(
      queryCloudToggle(container, 'job')?.getAttribute('aria-expanded')
    ).toBe('true');

    act(() => {
      jobCloud?.click();
    });

    expect(container.querySelectorAll('[data-entries-container] > *')).toHaveLength(0);
    expect(
      queryCloudToggle(container, 'resume')?.getAttribute('aria-expanded')
    ).toBe('false');
    expect(
      queryCloudToggle(container, 'job')?.getAttribute('aria-expanded')
    ).toBe('false');

    act(() => {
      resumeCloud?.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: ' ',
          bubbles: true,
          cancelable: true,
        })
      );
    });

    expect(queryDetails(container)?.childElementCount).toBeGreaterThan(0);
    expect(
      queryCloudToggle(container, 'resume')?.getAttribute('aria-expanded')
    ).toBe('true');
    cleanup(container, root);
  });
});

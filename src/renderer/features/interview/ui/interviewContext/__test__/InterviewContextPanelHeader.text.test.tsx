// @vitest-environment jsdom
// Text configuration tests for InterviewContextPanelHeader.

import { describe, it, expect, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InterviewContextPanelHeader } from '../InterviewContextPanelHeader';
import type { InterviewContextPanelHeaderProps } from '../InterviewContextPanelHeader';
import type { InterviewContextPanelText } from '../InterviewContextPanel.text';

import {
  cleanup,
  createContainer,
} from './interviewContextPanelTestUtils';

const defaultText: InterviewContextPanelText = {
  titleLabel: '面试标题',
  titlePlaceholder: '输入面试标题...',
  unnamedInterview: '未命名面试',
  exportLabel: 'Export',
  endInterviewLabel: 'End Interview',
  panelTitle: '面试上下文',
  resumePrefix: '简历',
  jobPrefix: '岗位',
  stateLabels: {
    extracted: '已提取',
    notExtracted: '未提取',
    extractFailed: '提取失败',
  },
};

const defaultProps: InterviewContextPanelHeaderProps = {
  resumeStateLabel: '已提取',
  resumeStateTone: 'success',
  jobStateLabel: '未提取',
  jobStateTone: 'neutral',
  onToggleCollapse: vi.fn(),
  text: defaultText,
};

describe('InterviewContextPanelHeader - text configuration', () => {
  it('renders with provided text configuration', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanelHeader {...defaultProps} />);
    });

    // State labels come from props, not text config
    expect(container.textContent).toContain('已提取');
    expect(container.textContent).toContain('未提取');
    expect(container.querySelector('[data-testid="context-prefix-indicator"]')).not.toBeNull();
    cleanup(container, root);
  });

  it('renders title input with correct label and placeholder when showActions is true', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanelHeader
          {...defaultProps}
          showActions={true}
          title="Test Interview"
        />
      );
    });

    const titleInput = container.querySelector('input#interview-title');
    expect(titleInput).not.toBeNull();
    expect(titleInput?.getAttribute('placeholder')).toBe('输入面试标题...');
    expect(titleInput).not.toBeNull();

    const label = container.querySelector('label[for="interview-title"]');
    expect(label?.textContent).toBe('面试标题');

    cleanup(container, root);
  });

  it('does not render Export/End buttons in context header', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanelHeader
          {...defaultProps}
          showActions={true}
        />
      );
    });

    expect(container.textContent).not.toContain('Export');
    expect(container.textContent).not.toContain('End Interview');
    cleanup(container, root);
  });

  it('uses custom text configuration when provided', () => {
    const container = createContainer();
    const root = createRoot(container);

    const customText: InterviewContextPanelText = {
      ...defaultText,
      exportLabel: '导出',
      endInterviewLabel: '结束面试',
      resumePrefix: 'Resume',
      jobPrefix: 'Job',
    };

    act(() => {
      root.render(
        <InterviewContextPanelHeader
          {...defaultProps}
          text={customText}
          showActions={true}
        />
      );
    });

    // titleLabel is used by the sr-only label
    expect(container.textContent).toContain('面试标题');
    // panelTitle is not rendered in the header directly
    expect(container.textContent).not.toContain('面试上下文');
    cleanup(container, root);
  });

  it('uses header surface as collapse toggle instead of prefix button', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanelHeader
          {...defaultProps}
          showActions={true}
        />
      );
    });

    expect(container.querySelector('[data-testid="context-header-toggle"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="context-prefix-toggle"]')).toBeNull();
    cleanup(container, root);
  });
});

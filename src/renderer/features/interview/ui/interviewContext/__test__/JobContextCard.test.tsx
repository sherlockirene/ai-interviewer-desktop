// @vitest-environment jsdom
// TDD Tests for JobContextCard - Single-sided container component
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { JobContextCard } from '../JobContextCard';
import { INTERVIEW_CONTEXT_TEXT } from '../../../text/interviewText';
import type { JobDescriptionInfo } from 'shared/interview-context/types';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import {
  getAiTaskPresentationRegistry,
  type AiTaskPresentationScope,
} from 'renderer/application/flows/ai/aiTaskPresentationStore';

describe('JobContextCard', () => {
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

  const mockJobInfo: JobDescriptionInfo = {
    rawText: '岗位描述原始文本',
    extractedInfo: {
      position: '高级前端工程师',
      department: '技术部',
      requiredSkills: ['React', 'TypeScript'],
    },
  };

  describe('view mode', () => {
    it('renders structured job view when has extracted info and not in raw edit mode', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
          />
        );
      });

      const structuredView = container.querySelector('[data-structured-job-view]');
      expect(structuredView).toBeTruthy();
      expect(container.textContent).toContain('高级前端工程师');
      const entries = container.querySelector('[data-entries-container]');
      expect(entries?.className.includes('overflow-y-auto')).toBe(false);

      cleanup(container, root);
    });

    it('does not render an empty card when no job source or result exists', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobContextCard
            job={{ rawText: '', extractedInfo: {} }}
            isRawEditing={false}
          />
        );
      });

      expect(container.querySelector('[data-context-card="job"]')).toBeNull();
      expect(container.textContent).not.toContain('No job information');

      cleanup(container, root);
    });

    it('renders the cleaned job summary with versioned core completeness', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobContextCard
            job={{
              rawText: '岗位原文',
              extractedInfo: { position: '平台工程师' },
              compactSummary: '招聘具备分布式系统经验的平台工程师',
              extractionQuality: {
                contractVersion: 'job-context-quality-v1',
                state: 'partial',
                corePercentage: 25,
                groups: [],
                acceptedPaths: ['position'],
                extensionPaths: [],
              },
            }}
            status="success"
          />
        );
      });

      expect(container.textContent).toContain(
        '招聘具备分布式系统经验的平台工程师'
      );
      expect(container.textContent).toContain('25%');
      expect(container.textContent).not.toContain('Partial');
      cleanup(container, root);
    });

    it('displays loading state with telemetry', () => {
      const container = createContainer();
      const root = createRoot(container);

      const tokenTelemetry: AiTokenTelemetrySnapshot = {
        estimatedInputTokens: 800,
        estimatedOutputTokens: 400,
        actualInputTokens: 800,
        actualOutputTokens: 400,
        source: 'estimated',
      };

      act(() => {
        root.render(
          <JobContextCard
            job={{ rawText: '', extractedInfo: {} }}
            isRawEditing={false}
            isLoading={true}
            tokenTelemetry={tokenTelemetry}
          />
        );
      });

      const loadingIndicator = container.querySelector('[data-loading-indicator]');
      expect(loadingIndicator).toBeTruthy();
      expect(container.querySelector('[data-context-token-estimate]')).toBeTruthy();
      expect(container.textContent).toContain(INTERVIEW_CONTEXT_TEXT.job.status.loadingTitle);
      expect(container.querySelectorAll('[data-loading-indicator]')).toHaveLength(1);
      expect(container.textContent).toContain('800');
      expect(container.textContent).toContain('400');

      cleanup(container, root);
    });

    it('renders a recoverable error surface when extraction has no usable result', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onSubmitExtract = vi.fn();
      const onStartRawEdit = vi.fn();

      act(() => {
        root.render(
          <JobContextCard
            job={{ rawText: '保留的岗位原文', extractedInfo: {} }}
            status="error"
            onSubmitExtract={onSubmitExtract}
            onStartRawEdit={onStartRawEdit}
          />
        );
      });

      expect(container.querySelector('[data-context-error-state]')).toBeTruthy();
      expect(container.textContent).toContain(INTERVIEW_CONTEXT_TEXT.job.status.errorTitle);

      const retryButton = container.querySelector('[data-context-retry]');
      const returnButton = container.querySelector('[data-context-return-upload]');
      expect(retryButton).toBeTruthy();
      expect(returnButton).toBeTruthy();

      act(() => {
        retryButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        returnButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(onSubmitExtract).toHaveBeenCalledTimes(1);
      expect(onStartRawEdit).toHaveBeenCalledTimes(1);
      cleanup(container, root);
    });

    it('只显示自己请求作用域的流式快照，不显示其他请求内容', () => {
      const container = createContainer();
      const root = createRoot(container);
      const registry = getAiTaskPresentationRegistry();
      // 中文：两个请求只差 requestId，用于验证同一会话内的请求隔离。
      const ownScope: AiTaskPresentationScope = {
        sessionId: 'job-card-test-session',
        taskType: 'interview-context-job',
        target: 'job',
        requestId: 'own-request',
      };
      const otherScope: AiTaskPresentationScope = {
        ...ownScope,
        requestId: 'other-request',
      };
      const ownStore = registry.getOrCreate(ownScope);
      const otherStore = registry.getOrCreate(otherScope);

      act(() => {
        root.render(
          <JobContextCard
            job={{ rawText: '', extractedInfo: {} }}
            isRawEditing={false}
            isLoading={true}
            presentationScope={ownScope}
          />
        );
      });

      act(() => {
        otherStore.publish({
          scope: otherScope,
          phase: 'streaming',
          rawText: '其他请求不应显示的内容',
        });
        ownStore.publish({
          scope: ownScope,
          phase: 'streaming',
          rawText: '当前岗位请求的流式内容',
        });
      });

      expect(container.textContent).toContain('当前岗位请求的流式内容');
      expect(container.textContent).not.toContain('其他请求不应显示的内容');

      cleanup(container, root);
      registry.release(ownScope);
      registry.release(otherScope);
    });

    it('displays first-token latency in loading telemetry when performance exists', () => {
      const container = createContainer();
      const root = createRoot(container);

      const tokenTelemetry: AiTokenTelemetrySnapshot = {
        estimatedInputTokens: 800,
        estimatedOutputTokens: 400,
        source: 'estimated',
      };

      act(() => {
        root.render(
          <JobContextCard
            job={{ rawText: '', extractedInfo: {} }}
            isRawEditing={false}
            isLoading={true}
            tokenTelemetry={tokenTelemetry}
            performance={{
              totalDurationMs: 850,
              firstTokenLatencyMs: 95,
              streamDeltaCount: 2,
              streamFallbackOccurred: false,
            }}
          />
        );
      });

      expect(container.textContent).toContain('95ms');

      cleanup(container, root);
    });

    it('shows performance details toggle when final usage and performance exist', () => {
      const container = createContainer();
      const root = createRoot(container);

      const tokenTelemetry: AiTokenTelemetrySnapshot = {
        estimatedInputTokens: 800,
        estimatedOutputTokens: 400,
        actualInputTokens: 760,
        actualOutputTokens: 420,
        source: 'provider_usage',
      };

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
            status="success"
            showStructuredDetails
            tokenTelemetry={tokenTelemetry}
            performance={{
              totalDurationMs: 980,
              firstTokenLatencyMs: 95,
              streamDeltaCount: 7,
              streamFallbackOccurred: false,
            }}
          />
        );
      });

      expect(container.textContent).toContain('Details');

      cleanup(container, root);
    });

    it('renders upload edit area and token usage/performance after stop', () => {
      const container = createContainer();
      const root = createRoot(container);

      const tokenTelemetry: AiTokenTelemetrySnapshot = {
        estimatedInputTokens: 800,
        estimatedOutputTokens: 400,
        actualInputTokens: 760,
        actualOutputTokens: 320,
        source: 'provider_usage',
      };

      act(() => {
        root.render(
          <JobContextCard
            job={{ rawText: '', extractedInfo: {} }}
            isRawEditing={true}
            status="error"
            tokenTelemetry={tokenTelemetry}
            performance={{
              totalDurationMs: 760,
              firstTokenLatencyMs: 100,
              streamDeltaCount: 4,
              streamFallbackOccurred: false,
            }}
          />
        );
      });

      const uploader = container.querySelector('[data-job-uploader]');
      expect(uploader).toBeTruthy();
      expect(container.textContent).toContain('Details');

      cleanup(container, root);
    });
  });

  describe('raw edit mode', () => {
    it('renders JobDescriptionInput when isRawEditing=true', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={true}
            draftText="新的岗位描述"
          />
        );
      });

      const input = container.querySelector('[data-job-uploader]');
      expect(input).toBeTruthy();

      cleanup(container, root);
    });

    it('calls onDraftTextChange when text changes in raw edit mode', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onDraftTextChange = vi.fn();

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={true}
            draftText="初始内容"
            onDraftTextChange={onDraftTextChange}
          />
        );
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      expect(textarea).toBeTruthy();

      act(() => {
        fireEvent.change(textarea, { target: { value: '新的岗位描述' } });
      });

      expect(onDraftTextChange).toHaveBeenCalledWith('新的岗位描述');

      cleanup(container, root);
    });

    it('calls onSubmitExtract when submit button clicked', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onSubmitExtract = vi.fn();

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={true}
            draftText="有内容的岗位"
            onSubmitExtract={onSubmitExtract}
          />
        );
      });

      const submitButton = container.querySelector('[data-submit-job-extract]');
      expect(submitButton).toBeTruthy();
      if (!submitButton) throw new Error('Submit button not found');

      act(() => {
        fireEvent.click(submitButton);
      });

      expect(onSubmitExtract).toHaveBeenCalled();

      cleanup(container, root);
    });

    it('calls onStopExtract when stop button clicked during loading', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onStopExtract = vi.fn();

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
            draftText="岗位内容"
            isLoading={true}
            onStopExtract={onStopExtract}
          />
        );
      });

      // When loading, stop button should be in the header (view mode)
      const stopButton = container.querySelector('[data-stop-job-extract]');
      expect(stopButton).toBeTruthy();
      if (!stopButton) throw new Error('Stop button not found');

      act(() => {
        fireEvent.click(stopButton);
      });

      expect(onStopExtract).toHaveBeenCalled();

      cleanup(container, root);
    });
  });

  describe('structured edit mode', () => {
    it('renders structured edit form when isStructuredEditing=true', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
            isStructuredEditing={true}
          />
        );
      });

      const editForm = container.querySelector('[data-structured-edit-form]');
      expect(editForm).toBeTruthy();

      cleanup(container, root);
    });

    it('calls onSaveStructuredEdit when save button clicked', async () => {
      const container = createContainer();
      const root = createRoot(container);
      const onSaveStructuredEdit = vi.fn().mockResolvedValue(undefined);

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
            isStructuredEditing={true}
            onSaveStructuredEdit={onSaveStructuredEdit}
          />
        );
      });

      const saveButton = container.querySelector('[data-testid="done-job-structured"]');
      expect(saveButton).toBeTruthy();
      if (!saveButton) throw new Error('Save button not found');

      await act(async () => {
        fireEvent.click(saveButton);
      });

      expect(onSaveStructuredEdit).toHaveBeenCalled();

      cleanup(container, root);
    });

    it('keeps nested object shape when saving json structured fields', async () => {
      const container = createContainer();
      const root = createRoot(container);
      const onSaveStructuredEdit = vi.fn().mockResolvedValue(undefined);

      act(() => {
        root.render(
          <JobContextCard
            job={{
              rawText: '岗位描述原始文本',
              extractedInfo: {
                interviewFlow: {
                  rounds: 3,
                  owner: '招聘经理',
                },
              },
            }}
            isRawEditing={false}
            isStructuredEditing={true}
            onSaveStructuredEdit={onSaveStructuredEdit}
          />
        );
      });

      const jsonArea = container.querySelector(
        '[data-json-field="true"]'
      ) as HTMLTextAreaElement | null;
      expect(jsonArea).toBeTruthy();
      if (!jsonArea) throw new Error('JSON field not found');

      act(() => {
        fireEvent.change(jsonArea, {
          target: {
            value: '{\n  "rounds": 4,\n  "owner": "技术负责人"\n}',
          },
        });
      });

      const saveButton = container.querySelector('[data-testid="done-job-structured"]');
      expect(saveButton).toBeTruthy();
      if (!saveButton) throw new Error('Save button not found');

      await act(async () => {
        fireEvent.click(saveButton);
      });

      expect(onSaveStructuredEdit).toHaveBeenCalledWith({
        interviewFlow: {
          rounds: 4,
          owner: '技术负责人',
        },
      });

      cleanup(container, root);
    });
  });

  describe('action buttons', () => {
    it('calls onStartRawEdit when reupload button clicked', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onStartRawEdit = vi.fn();

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
            onStartRawEdit={onStartRawEdit}
          />
        );
      });

      const reuploadButton = container.querySelector('[data-testid="reupload-job-raw"]');
      expect(reuploadButton).toBeTruthy();
      if (!reuploadButton) throw new Error('Reupload button not found');

      act(() => {
        fireEvent.click(reuploadButton);
      });

      expect(onStartRawEdit).toHaveBeenCalled();

      cleanup(container, root);
    });

    it('calls onStartStructuredEdit when edit button clicked', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onStartStructuredEdit = vi.fn();

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
            onStartStructuredEdit={onStartStructuredEdit}
          />
        );
      });

      const editButton = container.querySelector('[data-testid="edit-job-structured"]');
      expect(editButton).toBeTruthy();
      if (!editButton) throw new Error('Edit button not found');

      act(() => {
        fireEvent.click(editButton);
      });

      expect(onStartStructuredEdit).toHaveBeenCalled();

      cleanup(container, root);
    });

    it('calls onCancelRawEdit when cancel button clicked in raw edit', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onCancelRawEdit = vi.fn();

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={true}
            draftText="内容"
            onCancelRawEdit={onCancelRawEdit}
          />
        );
      });

      const cancelButton = container.querySelector('[data-cancel-job-raw-edit]');
      expect(cancelButton).toBeTruthy();
      if (!cancelButton) throw new Error('Cancel button not found');

      act(() => {
        fireEvent.click(cancelButton);
      });

      expect(onCancelRawEdit).toHaveBeenCalled();

      cleanup(container, root);
    });
  });

  describe('decoupled from resume card', () => {
    it('remains in view mode when resume enters raw edit', () => {
      // This test verifies the architecture fix:
      // JobContextCard should not be affected by resume card state
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobContextCard
            job={mockJobInfo}
            isRawEditing={false}
          />
        );
      });

      // Job card should show structured view
      const structuredView = container.querySelector('[data-structured-job-view]');
      expect(structuredView).toBeTruthy();

      // Even if resume card changes to raw edit, this component stays the same
      // (because state is controlled by parent via props, not shared)

      cleanup(container, root);
    });
  });

  describe('camera anchor', () => {
    it('marks the card root with data-context-card="job"', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobContextCard job={mockJobInfo} isRawEditing={false} />);
      });

      // 宣传片镜头层按该属性锚定岗位卡（简历之后平移到岗位）。
      const anchored = container.querySelector('[data-context-card="job"]');
      expect(anchored).toBeTruthy();
      expect(anchored?.tagName.toLowerCase()).toBe('section');

      cleanup(container, root);
    });
  });
});

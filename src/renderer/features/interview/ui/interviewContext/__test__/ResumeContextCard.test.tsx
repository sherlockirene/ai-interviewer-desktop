// @vitest-environment jsdom
// TDD Tests for ResumeContextCard - Single-sided container component
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { ResumeContextCard } from '../ResumeContextCard';
import { INTERVIEW_CONTEXT_TEXT } from '../../../text/interviewText';
import type { ResumeInfo } from 'shared/interview-context/types';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import {
  getAiTaskPresentationRegistry,
  type AiTaskPresentationScope,
} from 'renderer/application/flows/ai/aiTaskPresentationStore';

describe('ResumeContextCard', () => {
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

  const mockResumeInfo: ResumeInfo = {
    rawText: '简历原始文本',
    extractedInfo: {
      name: '张三',
      currentPosition: '资深前端工程师',
      yearsOfExperience: '5年',
    },
  };

  describe('view mode', () => {
    it('renders structured resume view when has extracted info and not in raw edit mode', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
          />
        );
      });

      // Should render the structured view
      const structuredView = container.querySelector('[data-structured-resume-view]');
      expect(structuredView).toBeTruthy();
      expect(container.textContent).toContain('张三');
      const entries = container.querySelector('[data-entries-container]');
      expect(entries?.className.includes('overflow-y-auto')).toBe(false);

      cleanup(container, root);
    });

    it('does not render an empty card when no resume source or result exists', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{ rawText: '', extractedInfo: {} }}
            isRawEditing={false}
          />
        );
      });

      expect(container.querySelector('[data-context-card="resume"]')).toBeNull();
      expect(container.textContent).not.toContain('No resume information');

      cleanup(container, root);
    });

    it('renders valid summary and quality when structured fields are empty', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{
              rawText: '简历原文',
              extractedInfo: {},
              compactSummary: '候选人有丰富的前端项目经验',
              extractionQuality: {
                contractVersion: 'resume-context-quality-v1',
                state: 'partial',
                corePercentage: 0,
                groups: [],
                acceptedPaths: [],
                extensionPaths: [],
              },
            }}
            status="success"
          />
        );
      });

      expect(
        container.querySelector('[data-structured-resume-view]')
      ).toBeTruthy();
      expect(container.querySelector('[data-context-quality-summary]')).toBeTruthy();
      expect(container.textContent).toContain('候选人有丰富的前端项目经验');
      expect(container.textContent).toContain('0%');
      expect(container.querySelector('[data-entries-container]')).toBeFalsy();
      cleanup(container, root);
    });

    it('does not invent completeness for legacy summary-only data', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{
              rawText: '旧简历',
              compactSummary: '旧会话中的候选人摘要',
            }}
          />
        );
      });

      expect(container.textContent).toContain('旧会话中的候选人摘要');
      expect(container.querySelector('[data-quality-percentage]')).toBeFalsy();
      cleanup(container, root);
    });

    it('displays loading state with telemetry', () => {
      const container = createContainer();
      const root = createRoot(container);

      const tokenTelemetry: AiTokenTelemetrySnapshot = {
        estimatedInputTokens: 1000,
        estimatedOutputTokens: 500,
        actualInputTokens: 1000,
        actualOutputTokens: 500,
        source: 'estimated',
      };

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{ rawText: '', extractedInfo: {} }}
            isRawEditing={false}
            isLoading={true}
            tokenTelemetry={tokenTelemetry}
          />
        );
      });

      const loadingIndicator = container.querySelector('[data-loading-indicator]');
      expect(loadingIndicator).toBeTruthy();
      expect(container.querySelector('[data-context-token-estimate]')).toBeTruthy();
      expect(container.textContent).toContain(INTERVIEW_CONTEXT_TEXT.resume.status.loadingTitle);
      expect(container.querySelectorAll('[data-loading-indicator]')).toHaveLength(1);
      expect(container.textContent).toContain('1000');
      expect(container.textContent).toContain('500');

      cleanup(container, root);
    });

    it('renders a recoverable error surface when extraction has no usable result', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onSubmitExtract = vi.fn();
      const onStartRawEdit = vi.fn();

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{ rawText: '保留的简历原文', extractedInfo: {} }}
            status="error"
            onSubmitExtract={onSubmitExtract}
            onStartRawEdit={onStartRawEdit}
          />
        );
      });

      expect(container.querySelector('[data-context-error-state]')).toBeTruthy();
      expect(container.textContent).toContain(INTERVIEW_CONTEXT_TEXT.resume.status.errorTitle);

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

    it('keeps partial content visible and moves the recovery hint below the word cloud', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{
              rawText: '简历原文',
              extractedInfo: { name: '张三', skills: ['React'] },
              compactSummary: '候选人具备前端开发经验',
              extractionQuality: {
                contractVersion: 'resume-context-quality-v1',
                state: 'partial',
                corePercentage: 64,
                groups: [],
                acceptedPaths: ['name'],
                extensionPaths: [],
              },
            }}
            status="partial"
          />
        );
      });

      const cloud = container.querySelector('[data-word-cloud-panel="resume"]');
      const notice = container.querySelector('[data-context-partial-notice]');

      expect(cloud).toBeTruthy();
      expect(container.querySelector('.ui-original-garden')?.getAttribute('data-light-treatment')).toBe('edge');
      expect(notice).toBeTruthy();
      expect(notice?.textContent).toContain(INTERVIEW_CONTEXT_TEXT.resume.status.partialHint);
      expect(
        cloud &&
          notice &&
          Boolean(
            cloud.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING
          )
      ).toBe(true);
      expect(container.querySelector('[role="progressbar"]')).toBeFalsy();
      cleanup(container, root);
    });

    it('keeps result details and token usage inside one horizontal gutter', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{
              rawText: '简历原文',
              extractedInfo: { name: '张三', skills: ['React'] },
              compactSummary: '候选人具备前端开发经验',
            }}
            status="success"
            showStructuredDetails
            tokenTelemetry={{
              estimatedInputTokens: 120,
              estimatedOutputTokens: 48,
              actualInputTokens: 120,
              actualOutputTokens: 48,
              source: 'provider_usage',
            }}
          />
        );
      });

      const resultContent = container.querySelector(
        '[data-context-result-state]'
      );

      expect(resultContent).toBeTruthy();
      expect(resultContent?.className).toContain('px-4');
      expect(
        resultContent?.querySelector('[data-context-result-footer]')
      ).toBeTruthy();
      expect(
        resultContent?.querySelector('[data-entries-container]')
      ).toBeTruthy();
      expect(
        resultContent?.querySelector('[data-testid="token-usage-display"]')
      ).toBeTruthy();

      cleanup(container, root);
    });

    it('只显示自己请求作用域的流式快照，不显示其他请求内容', () => {
      const container = createContainer();
      const root = createRoot(container);
      const registry = getAiTaskPresentationRegistry();
      // 中文：两个请求只差 requestId，用于验证同一会话内的请求隔离。
      const ownScope: AiTaskPresentationScope = {
        sessionId: 'resume-card-test-session',
        taskType: 'interview-context-resume',
        target: 'resume',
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
          <ResumeContextCard
            resume={{ rawText: '', extractedInfo: {} }}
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
          rawText: '当前简历请求的流式内容',
        });
      });

      expect(container.textContent).toContain('当前简历请求的流式内容');
      expect(container.textContent).not.toContain('其他请求不应显示的内容');

      cleanup(container, root);
      registry.release(ownScope);
      registry.release(otherScope);
    });

    it('displays first-token latency in loading telemetry when performance exists', () => {
      const container = createContainer();
      const root = createRoot(container);

      const tokenTelemetry: AiTokenTelemetrySnapshot = {
        estimatedInputTokens: 1000,
        estimatedOutputTokens: 500,
        source: 'estimated',
      };

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{ rawText: '', extractedInfo: {} }}
            isRawEditing={false}
            isLoading={true}
            tokenTelemetry={tokenTelemetry}
            performance={{
              totalDurationMs: 900,
              firstTokenLatencyMs: 120,
              streamDeltaCount: 3,
              streamFallbackOccurred: false,
            }}
          />
        );
      });

      expect(container.textContent).toContain('120ms');

      cleanup(container, root);
    });

    it('shows performance details toggle when final usage and performance exist', () => {
      const container = createContainer();
      const root = createRoot(container);

      const tokenTelemetry: AiTokenTelemetrySnapshot = {
        estimatedInputTokens: 1000,
        estimatedOutputTokens: 500,
        actualInputTokens: 900,
        actualOutputTokens: 450,
        source: 'provider_usage',
      };

      act(() => {
        root.render(
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
            status="success"
            showStructuredDetails
            tokenTelemetry={tokenTelemetry}
            performance={{
              totalDurationMs: 1200,
              firstTokenLatencyMs: 120,
              streamDeltaCount: 8,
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
        estimatedInputTokens: 1000,
        estimatedOutputTokens: 500,
        actualInputTokens: 920,
        actualOutputTokens: 410,
        source: 'provider_usage',
      };

      act(() => {
        root.render(
          <ResumeContextCard
            resume={{ rawText: '', extractedInfo: {} }}
            isRawEditing={true}
            status="error"
            tokenTelemetry={tokenTelemetry}
            performance={{
              totalDurationMs: 820,
              firstTokenLatencyMs: 120,
              streamDeltaCount: 5,
              streamFallbackOccurred: false,
            }}
          />
        );
      });

      const uploader = container.querySelector('[data-resume-uploader]');
      expect(uploader).toBeTruthy();
      expect(container.textContent).toContain('Details');

      cleanup(container, root);
    });
  });

  describe('raw edit mode', () => {
    it('renders ResumeUploader when isRawEditing=true', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={true}
            draftText="新的简历内容"
          />
        );
      });

      // Should render uploader in raw edit mode
      const uploader = container.querySelector('[data-resume-uploader]');
      expect(uploader).toBeTruthy();

      cleanup(container, root);
    });

    it('calls onDraftTextChange when text changes in raw edit mode', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onDraftTextChange = vi.fn();

      act(() => {
        root.render(
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={true}
            draftText="初始内容"
            onDraftTextChange={onDraftTextChange}
          />
        );
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      expect(textarea).toBeTruthy();

      act(() => {
        fireEvent.change(textarea, { target: { value: '新的简历内容' } });
      });

      expect(onDraftTextChange).toHaveBeenCalledWith('新的简历内容');

      cleanup(container, root);
    });

    it('calls onSubmitExtract when submit button clicked in raw edit mode', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onSubmitExtract = vi.fn();

      act(() => {
        root.render(
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={true}
            draftText="有内容的简历"
            onSubmitExtract={onSubmitExtract}
          />
        );
      });

      const submitButton = container.querySelector('[data-submit-resume-extract]');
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
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
            draftText="简历内容"
            isLoading={true}
            onStopExtract={onStopExtract}
          />
        );
      });

      // When loading, stop button should be in the header (view mode)
      const stopButton = container.querySelector('[data-stop-resume-extract]');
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
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
            isStructuredEditing={true}
          />
        );
      });

      // Should show structured editing UI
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
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
            isStructuredEditing={true}
            onSaveStructuredEdit={onSaveStructuredEdit}
          />
        );
      });

      const saveButton = container.querySelector('[data-testid="done-resume-structured"]');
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
          <ResumeContextCard
            resume={{
              rawText: '简历原始文本',
              extractedInfo: {
                profile: {
                  name: '张三',
                  city: '北京',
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
            value: '{\n  "name": "张三",\n  "city": "上海"\n}',
          },
        });
      });

      const saveButton = container.querySelector('[data-testid="done-resume-structured"]');
      expect(saveButton).toBeTruthy();
      if (!saveButton) throw new Error('Save button not found');

      await act(async () => {
        fireEvent.click(saveButton);
      });

      expect(onSaveStructuredEdit).toHaveBeenCalledWith({
        profile: {
          name: '张三',
          city: '上海',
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
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
            onStartRawEdit={onStartRawEdit}
          />
        );
      });

      const reuploadButton = container.querySelector('[data-testid="reupload-resume-raw"]');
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
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
            onStartStructuredEdit={onStartStructuredEdit}
          />
        );
      });

      const editButton = container.querySelector('[data-testid="edit-resume-structured"]');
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
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={true}
            draftText="内容"
            onCancelRawEdit={onCancelRawEdit}
          />
        );
      });

      const cancelButton = container.querySelector('[data-cancel-resume-raw-edit]');
      expect(cancelButton).toBeTruthy();
      if (!cancelButton) throw new Error('Cancel button not found');

      act(() => {
        fireEvent.click(cancelButton);
      });

      expect(onCancelRawEdit).toHaveBeenCalled();

      cleanup(container, root);
    });
  });

  describe('decoupled from job card', () => {
    it('does not affect job card state when entering raw edit', () => {
      // This test verifies the architecture fix:
      // ResumeContextCard should not use shared rawEditingTarget state
      // Each card manages its own isRawEditing prop independently
      const container = createContainer();
      const root = createRoot(container);

      const onStartRawEdit = vi.fn();

      act(() => {
        root.render(
          <ResumeContextCard
            resume={mockResumeInfo}
            isRawEditing={false}
            onStartRawEdit={onStartRawEdit}
          />
        );
      });

      // Click reupload - should only trigger callback, not change shared state
      const reuploadButton = container.querySelector('[data-testid="reupload-resume-raw"]');
      if (!reuploadButton) throw new Error('Reupload button not found');
      act(() => {
        fireEvent.click(reuploadButton);
      });

      // Callback should be called, parent decides whether to update
      expect(onStartRawEdit).toHaveBeenCalled();

      // Component remains in view mode (parent controls state via props)
      const structuredView = container.querySelector('[data-structured-resume-view]');
      expect(structuredView).toBeTruthy();

      cleanup(container, root);
    });
  });

  // TDD Red Phase: Detect duplicate stream text rendering
  describe('stream text rendering', () => {
    it('should NOT render stream text twice when loading with existing extracted data', () => {
      // This test verifies the bug: when isLoading=true and extracted data exists,
      // stream text should only appear once, not twice
      const container = createContainer();
      const root = createRoot(container);

      const resumeWithExtractedData: ResumeInfo = {
        rawText: '简历原始文本',
        extractedInfo: {
          name: '张三',
          skills: ['React', 'TypeScript'],
        },
      };

      const streamContent = '{"name":"张三","skills":["React","TypeScript"]}';
      const registry = getAiTaskPresentationRegistry();
      const presentationScope: AiTaskPresentationScope = {
        sessionId: 'resume-stream-rendering-test',
        taskType: 'interview-context-resume',
        target: 'resume',
        requestId: 'stream-rendering',
      };
      const presentationStore = registry.getOrCreate(presentationScope);

      act(() => {
        root.render(
          <ResumeContextCard
            resume={resumeWithExtractedData}
            isRawEditing={false}
            isLoading={true}
            presentationScope={presentationScope}
          />
        );
        presentationStore.publish({
          scope: presentationScope,
          phase: 'streaming',
          rawText: streamContent,
        });
      });

      // Count how many times the stream text appears in the DOM
      const streamPreElements = container.querySelectorAll('[data-resume-stream-preview]');

      // Red test: stream text should appear exactly once, not twice
      // Current bug: it appears twice - once in renderView() and once in structured resume view
      expect(streamPreElements.length).toBe(1);

      cleanup(container, root);
      registry.release(presentationScope);
    });

    it('should NOT render stream text in structured resume view when isLoading is passed', () => {
      // Verify that structured resume view receives isLoading=false even when parent is loading
      const container = createContainer();
      const root = createRoot(container);

      const resumeWithExtractedData: ResumeInfo = {
        rawText: '简历原始文本',
        extractedInfo: {
          name: '张三',
        },
      };

      act(() => {
        root.render(
          <ResumeContextCard
            resume={resumeWithExtractedData}
            isRawEditing={false}
            isLoading={true}
          />
        );
      });

      // When isLoading=true, renderView() should show loading view, not structured resume view
      const loadingIndicator = container.querySelector('[data-loading-indicator]');
      expect(loadingIndicator).toBeTruthy();

      // structured resume view should NOT be rendered during loading
      const structuredView = container.querySelector('[data-structured-resume-view]');
      expect(structuredView).toBeFalsy();

      cleanup(container, root);
    });

    it('完成后只显示结构化简历，不继续显示流式原文', () => {
      // 中文：成功终态由解析后的结构化结果负责展示，流式原文只属于 loading/partial/error。
      const container = createContainer();
      const root = createRoot(container);

      const resumeWithExtractedData: ResumeInfo = {
        rawText: '简历原始文本',
        extractedInfo: {
          name: '张三',
        },
      };

      act(() => {
        root.render(
          <ResumeContextCard
            resume={resumeWithExtractedData}
            isRawEditing={false}
            isLoading={false}
          />
        );
      });

      // When isLoading=false and has extracted data, structured resume view should be rendered
      const structuredView = container.querySelector('[data-structured-resume-view]');
      expect(structuredView).toBeTruthy();

      // 中文：成功终态不应继续渲染流式原文预览。
      const streamPre = container.querySelector('[data-resume-stream-preview]');
      expect(streamPre).toBeFalsy();

      cleanup(container, root);
    });
  });

  describe('camera anchor', () => {
    it('marks the card root with data-context-card="resume"', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <ResumeContextCard resume={mockResumeInfo} isRawEditing={false} />
        );
      });

      // 宣传片镜头层按该属性锚定简历卡（先居中简历、再平移岗位）。
      const anchored = container.querySelector(
        '[data-context-card="resume"]'
      );
      expect(anchored).toBeTruthy();
      expect(anchored?.tagName.toLowerCase()).toBe('section');

      cleanup(container, root);
    });
  });
});

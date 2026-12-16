// @vitest-environment jsdom
// 验证主屏真实业务区域只响应自己所属的 AI 作用域快照。

import { Profiler, act } from 'react';
import type { ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { getAiTaskPresentationRegistry } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { getAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/aiRenderLifecycleDiagnostics';
import {
  MainScreenContextRegion,
  MainScreenReplayRegion,
} from '../MainScreen.regions';
import { createMockSession } from '../ui/__test__/interviewReplayDetailSessionTestUtils';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];
const mountedContainers: HTMLDivElement[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  for (const container of mountedContainers.splice(0)) {
    container.remove();
  }
  getAiRenderLifecycleDiagnostics()?.reset();
});

const createScope = (input: {
  /** 中文：任务所属的面试会话。 */
  sessionId: string;
  /** 中文：本次页面快照对应的任务类型。 */
  taskType: string;
  /** 中文：本次任务在页面中的展示目标。 */
  target: string;
  /** 中文：同一任务类型下的请求实例编号。 */
  requestId: string;
  /** 中文：问答任务关联的卡片；上下文任务不传。 */
  cardId?: string;
}): AiTaskPresentationScope => input;

const createOverlayViewState = (): InterviewViewState => ({
  status: 'awaiting_ai',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    all: [
      {
        cardId: 'production-tree-card',
        questionText: '请解释缓存失效。',
        isActive: true,
      },
    ],
    activeCardId: 'production-tree-card',
    totalCount: 1,
    hasMore: false,
  },
});

const createContextProps = (
  resumeScope: AiTaskPresentationScope,
  jobScope: AiTaskPresentationScope
): ComponentProps<typeof MainScreenContextRegion> =>
  ({
    hasSelectedSession: true,
    collapsed: false,
    onToggleCollapse: () => undefined,
    interviewContextEnabled: true,
    sessionId: 'production-regions-session',
    sessionTitle: '隔离测试会话',
    resume: { rawText: '简历原文', extractedInfo: { name: '候选人' } },
    jobDescription: {
      rawText: '岗位原文',
      extractedInfo: { title: '工程师' },
    },
    resumeStatus: 'loading',
    jobStatus: 'loading',
    isResumeLoading: true,
    isJobLoading: true,
    /** 中文：让真实上下文区域订阅到简历最近一次请求的公共快照。 */
    activeResumeRequestId: null,
    lastResumeRequestId: 1,
    /** 中文：让真实上下文区域同时建立岗位请求的独立作用域。 */
    activeJobRequestId: null,
    lastJobRequestId: 2,
    draftResumeText: '简历原文',
    draftJobText: '岗位原文',
    resumePresentationScope: resumeScope,
    jobPresentationScope: jobScope,
    resumeExtractionTokenTelemetry: null,
    jobExtractionTokenTelemetry: null,
    resumeExtractionTelemetryGroupId: null,
    jobExtractionTelemetryGroupId: null,
    resumeExtractionPerformance: null,
    jobExtractionPerformance: null,
    resumeExtractionModel: null,
    jobExtractionModel: null,
  }) as unknown as ComponentProps<typeof MainScreenContextRegion>;

const createReplayProps = (
  session: ReturnType<typeof createMockSession>,
  overlayViewState: InterviewViewState,
  taskController: AiTaskRequestController
): ComponentProps<typeof MainScreenReplayRegion> =>
  ({
    shouldShowHeaderBar: false,
    title: 'Interview',
    description: '隔离测试',
    className: 'w-full',
    session,
    overlayViewState,
    isAlwaysOnTop: false,
    showOverlayWhenEmpty: false,
    interviewContextEnabled: true,
    cardQuery: '',
    onCardQueryChange: () => undefined,
    onOverlayAction: () => undefined,
    onLoadMoreCards: () => undefined,
    onRuntimeAction: () => undefined,
    onUpdateSession: () => undefined,
    taskController,
    viewMode: 'standard',
    onViewModeChange: () => undefined,
  }) as ComponentProps<typeof MainScreenReplayRegion>;

describe('MainScreen 真实区域作用域渲染隔离', () => {
  it('QA 快照只提交复盘区域，简历快照只提交上下文区域', () => {
    const diagnostics = getAiRenderLifecycleDiagnostics();
    diagnostics?.reset();
    const container = document.createElement('div');
    document.body.appendChild(container);
    mountedContainers.push(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const sessionId = 'production-regions-session';
    const cardId = 'production-tree-card';
    const resumeScope = createScope({
      sessionId,
      taskType: 'interview-context-resume',
      target: 'resume',
      requestId: '1',
    });
    const jobScope = createScope({
      sessionId,
      taskType: 'interview-context-job',
      target: 'job',
      requestId: '2',
    });
    const qaScope = createScope({
      sessionId,
      taskType: 'interview-answer',
      target: 'card',
      cardId,
      requestId: 'production-tree-qa-request',
    });
    const registry = getAiTaskPresentationRegistry();
    const qaStore = registry.getOrCreate(qaScope);
    const resumeStore = registry.getOrCreate(resumeScope);
    const requestController = new AiTaskRequestController({ registry });
    const started = requestController.start({
      scope: qaScope,
      question: '请解释缓存失效。',
    });
    if (!requestController.markStreaming(started.generation)) {
      throw new Error('无法建立隔离测试的 QA 流。');
    }

    const renderCounts = { context: 0, replay: 0 };
    const onContextRender = () => {
      renderCounts.context += 1;
    };
    const onReplayRender = () => {
      renderCounts.replay += 1;
    };
    const session = createMockSession(sessionId);
    const overlayViewState = createOverlayViewState();

    act(() => {
      root.render(
        <main>
          <Profiler id="main-context-region" onRender={onContextRender}>
            <MainScreenContextRegion
              {...createContextProps(resumeScope, jobScope)}
            />
          </Profiler>
          <Profiler id="main-replay-region" onRender={onReplayRender}>
            <MainScreenReplayRegion
              {...createReplayProps(session, overlayViewState, requestController)}
            />
          </Profiler>
        </main>
      );
    });
    const initialCounts = { ...renderCounts };
    const initialLifecycle = diagnostics?.getSnapshot() ?? {};

    act(() => {
      qaStore.publish({
        scope: qaScope,
        phase: 'streaming',
        rawText: '{"summary":"QA 增量"}',
        result: {
          summary: 'QA 增量',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'pending',
            explanation: 'pending',
          },
        },
      });
    });

    expect(container.textContent).toContain('QA 增量');
    expect(renderCounts.replay).toBeGreaterThan(initialCounts.replay);
    expect(renderCounts.context).toBe(initialCounts.context);
    expect(
      diagnostics?.getSnapshot()['ai-task-answer-area']?.renderCount ?? 0
    ).toBeGreaterThan(initialLifecycle['ai-task-answer-area']?.renderCount ?? 0);
    expect(
      diagnostics?.getSnapshot()['main-context-region']?.renderCount ?? 0
    ).toBe(initialLifecycle['main-context-region']?.renderCount ?? 0);

    const afterQaCounts = { ...renderCounts };
    act(() => {
      resumeStore.publish({
        scope: resumeScope,
        phase: 'streaming',
        rawText: '简历增量',
      });
    });

    expect(container.textContent).toContain('简历增量');
    expect(renderCounts.context).toBeGreaterThan(afterQaCounts.context);
    expect(renderCounts.replay).toBe(afterQaCounts.replay);
    expect(
      diagnostics?.getSnapshot()['resume-context-card']?.renderCount ?? 0
    ).toBeGreaterThan(initialLifecycle['resume-context-card']?.renderCount ?? 0);
    expect(
      diagnostics?.getSnapshot()['main-replay-region']?.renderCount ?? 0
    ).toBe(initialLifecycle['main-replay-region']?.renderCount ?? 0);

    act(() => {
      requestController.reset();
    });
    registry.release(qaScope);
    registry.release(resumeScope);
  });
});

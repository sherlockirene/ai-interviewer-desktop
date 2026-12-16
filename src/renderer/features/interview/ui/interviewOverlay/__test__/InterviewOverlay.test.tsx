// @vitest-environment jsdom
// Unit tests for InterviewOverlay composition rendering.
import { cleanup } from '@testing-library/react';
import { act } from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import { InterviewOverlay } from 'renderer/features/interview/ui';
import { AiTaskRequestController } from 'renderer/application/flows/ai/aiTaskRequestController';
import {
  getAiTaskPresentationRegistry,
  type AiTaskPresentationScope,
} from 'renderer/application/flows/ai/aiTaskPresentationStore';
import {
  aiLabelMap,
  STATUS_BAR_TEXT,
  sttLabelMap,
} from 'renderer/shared/ui/StatusBar/statusBarMessages';
import { ANSWER_AREA_TEXT } from 'renderer/features/interview/ui/answerArea/answerAreaText';

/** 中文：客户端挂载 InterviewOverlay，验证依赖 useSyncExternalStore 的真实页面快照。 */
const renderOverlayInClient = async (
  /** 中文：需要在浏览器运行时验证的覆盖层元素。 */
  element: ReactElement
): Promise<string> => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  const html = container.innerHTML;
  act(() => {
    root.unmount();
  });
  container.remove();
  return html;
};

/** 中文：创建生产 QA 父级会接收的低频请求状态，流式正文不再从 ViewState 读取。 */
const createStreamingOrchestrator = (input: {
  /** 中文：当前回答对应的问题文本。 */
  question: string;
  /** 中文：当前回答对应的卡片 ID。 */
  cardId: string;
  /** 中文：当前请求的跨层唯一编号。 */
  requestId: string;
  /** 中文：用于驱动叶子展示的有效增量。 */
  delta: {
    summary?: string;
    keyPoints?: string[];
    explanation?: string;
  };
  /** 中文：当前问题附带的图片引用。 */
  inputImages?: string[];
}): AiTaskRequestController => {
  const registry = getAiTaskPresentationRegistry();
  const taskController = new AiTaskRequestController({ registry });
  const scope: AiTaskPresentationScope = {
    taskType: 'interview-answer',
    target: 'card',
    cardId: input.cardId,
    requestId: input.requestId,
  };
  const started = taskController.start({
    scope,
    question: input.question,
    ...(input.inputImages ? { inputImages: input.inputImages } : {}),
  });
  if (!taskController.markStreaming(started.generation)) {
    throw new Error('failed to begin test QA stream');
  }
  registry.getOrCreate(scope).publish({
    scope,
    phase: 'streaming',
    rawText: JSON.stringify(input.delta),
    result: {
      summary: input.delta.summary ?? '',
      keyPoints: input.delta.keyPoints ?? [],
      explanation: input.delta.explanation ?? '',
      fieldStatus: {
        summary: input.delta.summary ? 'streaming' : 'pending',
        keyPoints: input.delta.keyPoints?.length ? 'streaming' : 'pending',
        explanation: input.delta.explanation ? 'streaming' : 'pending',
      },
    },
  });
  return taskController;
};

describe('InterviewOverlay', () => {
  afterEach(() => {
    cleanup();
  });

  it('切换会话获得 AI 编排器时保持 Hook 顺序不变', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const taskController = new AiTaskRequestController({
      registry: getAiTaskPresentationRegistry(),
    });
    const baseProps = {
      viewState: {
        status: 'idle' as const,
        stt: { status: 'idle' as const },
        ai: { status: 'idle' as const },
        cards: {
          all: [],
          activeCardId: null,
          totalCount: 0,
          hasMore: false,
        },
      },
      isAlwaysOnTop: true,
      onUserAction: () => undefined,
    };

    expect(() => {
      act(() => {
        root.render(<InterviewOverlay {...baseProps} />);
      });
      act(() => {
        root.render(
          <InterviewOverlay
            {...baseProps}
            selectedSessionId="session-1"
            taskController={taskController}
          />
        );
      });
    }).not.toThrow();

    act(() => {
      root.unmount();
    });
  });

  it('renders the question and status text', async () => {
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'capturing',
          stt: {
            status: 'listening',
            finalText: 'What is a closure in JavaScript?',
          },
          ai: { status: 'idle' },
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'What is a closure in JavaScript?',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 0,
            hasMore: false,
          },
        }}
        isAlwaysOnTop={true}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain('pending-question-toolbar');
    expect(html).toContain('What is a closure in JavaScript?');
    expect(html).toContain(sttLabelMap.capturing);
    expect(html).toContain(aiLabelMap.idle);
    expect(html).toContain(STATUS_BAR_TEXT.hint.label);
  });

  it('passes selectedSessionId to pending panel for screenshot persistence', async () => {
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'idle',
          stt: { status: 'idle' },
          ai: { status: 'idle' },
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'Q1',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 0,
            hasMore: false,
          },
        }}
        selectedSessionId="session-replay-1"
        isAlwaysOnTop={true}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain('data-session-id="session-replay-1"');
    expect(html).toContain('data-has-session="true"');
  });

  it('does not render audio evidence in the answer viewport', () => {
    const html = renderToString(
      <InterviewOverlay
        viewState={{
          status: 'idle',
          stt: { status: 'idle' },
          ai: { status: 'idle' },
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'Q1',
                isActive: true,
                audioBindings: {
                  questionSource: [],
                  candidateAnswerSource: [
                    {
                      segmentId: 'local-audio-1',
                      audioParty: 'local',
                      semanticRole: 'candidate_answer_source',
                      durationSec: 3,
                      effectiveSpeechSec: 2,
                      storageRef: '/tmp/local.wav',
                      capturedAt: 10,
                      boundAt: 20,
                      captureConfig: { mode: 'device' },
                    },
                  ],
                },
              },
            ],
            activeCardId: 'card-1',
            totalCount: 1,
            hasMore: false,
          },
        }}
        isAlwaysOnTop={true}
        showPendingQuestionPanel={false}
        onUserAction={() => undefined}
      />
    );

    expect(html).not.toContain('data-testid="card-audio-bindings-summary"');
  });

  it('shows the answer error when an AI request is blocked', async () => {
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'permission_denied',
          stt: { status: 'idle' },
          ai: {
            status: 'failed',
            generation: 1,
            question: 'What is reserve?',
            error: {
              type: 'provider',
              message: 'Authentication required',
            },
          },
          taskStateByCardId: new Map([
            [
              'card-1',
              {
                status: 'failed' as const,
                generation: 1,
                question: 'What is reserve?',
                cardId: 'card-1',
                error: {
                  type: 'provider' as const,
                  message: 'Authentication required',
                },
              },
            ],
          ]),
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'What is reserve?',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 0,
            hasMore: false,
          },
        }}
        isAlwaysOnTop={true}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.error.label);
  });

  it('shows streaming partial answer for the active request card', async () => {
    const orchestrator = createStreamingOrchestrator({
      question: 'Explain cache invalidation.',
      cardId: 'card-1',
      requestId: 'overlay-streaming-request',
      delta: {
        summary: 'Partial streamed summary',
        keyPoints: ['Partial point'],
      },
    });
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'awaiting_ai',
          stt: { status: 'listening' },
          ai: {
            status: 'streaming',
            generation: 1,
            question: 'Explain cache invalidation.',
            cardId: 'card-1',
            partialAnswer: {
              summary: 'Partial streamed summary',
              keyPoints: ['Partial point'],
              explanation: '',
              fieldStatus: {
                summary: 'streaming',
                keyPoints: 'streaming',
                explanation: 'pending',
              },
            },
            stream: {
              phase: 'streaming',
              partialAnswer: {
                summary: 'Partial streamed summary',
                keyPoints: ['Partial point'],
                explanation: '',
                fieldStatus: {
                  summary: 'streaming',
                  keyPoints: 'streaming',
                  explanation: 'pending',
                },
              },
              deltaCount: 5,
              firstDeltaAt: Date.now() - 1000,
              lastDeltaAt: Date.now() - 100,
            },
          },
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'Explain cache invalidation.',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 0,
            hasMore: false,
          },
        }}
        isAlwaysOnTop={true}
        taskController={orchestrator}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.stream.streaming);
    expect(html).toContain('Partial streamed summary');
  });

  it('请求失败但已有有效结果时仍在 QA 卡片中展示部分答案', async () => {
    const taskController = createStreamingOrchestrator({
      question: 'Explain partial failure handling.',
      cardId: 'card-1',
      requestId: 'overlay-partial-failure-request',
      delta: {
        summary: '失败前已经生成的有效摘要',
        keyPoints: ['失败前已经生成的有效要点'],
      },
    });
    const requestState = taskController.getState();
    if (requestState.status !== 'streaming') {
      throw new Error('failed to create streaming request for partial failure');
    }
    const generation = requestState.generation;
    expect(taskController.markFailed(generation, new Error('stream interrupted'))).toBe(true);

    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'awaiting_ai',
          stt: { status: 'idle' },
          ai: { status: 'idle' },
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'Explain partial failure handling.',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 1,
            hasMore: false,
          },
        }}
        selectedSessionId="overlay-partial-failure-session"
        isAlwaysOnTop={true}
        showPendingQuestionPanel={false}
        taskController={taskController}
        surfaceVariant="qa-card"
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain('失败前已经生成的有效摘要');
    expect(html).toContain('失败前已经生成的有效要点');
    expect(html).toContain('data-testid="answer-area-partial-failure"');
    expect(html).not.toContain('data-answer-area-error-surface="qa-card"');
  });

  it('renders the scoped presentation snapshot for the active QA request', () => {
    const taskController = new AiTaskRequestController({
      registry: getAiTaskPresentationRegistry(),
    });
    const requestId = 'overlay-presentation-request';
    const scope: AiTaskPresentationScope = {
      sessionId: 'overlay-presentation-session',
      taskType: 'interview-answer',
      target: 'card',
      cardId: 'card-1',
      requestId,
    };
    const otherScope: AiTaskPresentationScope = {
      ...scope,
      requestId: 'overlay-other-request',
    };
    const registry = getAiTaskPresentationRegistry();
    const ownStore = registry.getOrCreate(scope);
    const otherStore = registry.getOrCreate(otherScope);
    const { generation } = taskController.start({
      scope,
      question: 'Explain scoped rendering.',
    });

    expect(generation).toBeGreaterThan(0);
    expect(taskController.markStreaming(generation)).toBe(true);

    otherStore.publish({
      scope: otherScope,
      phase: 'streaming',
      rawText: '其他请求不应显示的答案',
      result: {
        summary: '其他请求不应显示的摘要',
        keyPoints: [],
        explanation: '',
        fieldStatus: {
          summary: 'streaming',
          keyPoints: 'pending',
          explanation: 'pending',
        },
      },
    });
    ownStore.publish({
      scope,
      phase: 'streaming',
      rawText: '当前请求原始增量',
      result: {
        summary: '当前请求公共快照摘要',
        keyPoints: ['当前请求关键点'],
        explanation: '当前请求公共快照解释',
        fieldStatus: {
          summary: 'streaming',
          keyPoints: 'streaming',
          explanation: 'streaming',
        },
      },
    });

    const html = renderToString(
      <InterviewOverlay
        viewState={{
          status: 'awaiting_ai',
          stt: { status: 'idle' },
          ai: { status: 'idle' },
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'Explain scoped rendering.',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 1,
            hasMore: false,
          },
        }}
        selectedSessionId={scope.sessionId}
        isAlwaysOnTop={true}
        showPendingQuestionPanel={false}
        taskController={taskController}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain('当前请求公共快照摘要');
    expect(html).toContain('当前请求公共快照解释');
    expect(html).not.toContain('其他请求不应显示的答案');
    expect(html).not.toContain('其他请求不应显示的摘要');

    registry.release(scope);
    registry.release(otherScope);
  });

  it('preserves inputImages in resolved answer during streaming state', async () => {
    // This test verifies that inputImages come from aiState single source
    // during streaming, independent from card snapshot fields.
    const orchestrator = createStreamingOrchestrator({
      question: 'Explain cache invalidation.',
      cardId: 'card-1',
      requestId: 'overlay-input-images-request',
      inputImages: ['app://screenshots/session-1/test.png'],
      delta: {
        summary: 'Partial streamed summary',
        keyPoints: ['Partial point'],
      },
    });
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'awaiting_ai',
          stt: { status: 'listening' },
          ai: {
            status: 'streaming',
            generation: 1,
            question: 'Explain cache invalidation.',
            cardId: 'card-1',
            inputImages: ['app://screenshots/session-1/test.png'],
            partialAnswer: {
              summary: 'Partial streamed summary',
              keyPoints: ['Partial point'],
              explanation: '',
              fieldStatus: {
                summary: 'streaming',
                keyPoints: 'streaming',
                explanation: 'pending',
              },
            },
            stream: {
              phase: 'streaming',
              partialAnswer: {
                summary: 'Partial streamed summary',
                keyPoints: ['Partial point'],
                explanation: '',
                fieldStatus: {
                  summary: 'streaming',
                  keyPoints: 'streaming',
                  explanation: 'pending',
                },
              },
              deltaCount: 5,
              firstDeltaAt: Date.now() - 1000,
              lastDeltaAt: Date.now() - 100,
            },
          },
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'Explain cache invalidation.',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 0,
            hasMore: false,
          },
        }}
        isAlwaysOnTop={true}
        taskController={orchestrator}
        onUserAction={() => undefined}
      />
    );

    // During streaming, images should now be visible in AnswerAreaAwaiting
    expect(html).toContain(ANSWER_AREA_TEXT.stream.streaming);
    expect(html).toContain('Partial streamed summary');
    // Images should be visible during streaming
    expect(html).toContain('app://screenshots/session-1/test.png');
  });

  it('shows inputImages when answer is generated', async () => {
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'generated',
          stt: { status: 'listening' },
          ai: {
            status: 'completed',
            generation: 1,
            question: 'Explain cache invalidation.',
            cardId: 'card-1',
            answer: {
              summary: 'Complete answer',
              keyPoints: ['Point 1'],
              explanation: 'Full explanation',
              inputImages: ['app://screenshots/session-1/test.png'],
            },
            performance: {
              totalDurationMs: 2000,
              streamDeltaCount: 0,
              streamFallbackOccurred: false,
            },
          },
          taskStateByCardId: new Map([
            [
              'card-1',
              {
                status: 'completed' as const,
                generation: 1,
                question: 'Explain cache invalidation.',
                cardId: 'card-1',
                answer: {
                  summary: 'Complete answer',
                  keyPoints: ['Point 1'],
                  explanation: 'Full explanation',
                  inputImages: ['app://screenshots/session-1/test.png'],
                },
                performance: {
                  totalDurationMs: 2000,
                  streamDeltaCount: 0,
                  streamFallbackOccurred: false,
                },
              },
            ],
          ]),
          cards: {
            all: [
              {
                cardId: 'card-1',
                questionText: 'Explain cache invalidation.',
                isActive: true,
              },
            ],
            activeCardId: 'card-1',
            totalCount: 0,
            hasMore: false,
          },
        }}
        isAlwaysOnTop={true}
        onUserAction={() => undefined}
      />
    );

    // When answer is generated, image preview should be visible
    expect(html).toContain('app://screenshots/session-1/test.png');
  });

  it('shows inputImages from the request controller during streaming even when card has no images', async () => {
    const orchestrator = createStreamingOrchestrator({
      question: '请分析截图',
      cardId: 'card-2',
      requestId: 'overlay-image-streaming-request',
      inputImages: ['app://screenshots/session-abc/shot-9.png'],
      delta: { summary: 'partial' },
    });
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'awaiting_ai',
          stt: { status: 'listening' },
          ai: {
            status: 'streaming',
            generation: 2,
            question: '请分析截图',
            cardId: 'card-2',
            inputImages: ['app://screenshots/session-abc/shot-9.png'],
            partialAnswer: {
              summary: 'partial',
              keyPoints: [],
              explanation: '',
              fieldStatus: {
                summary: 'streaming',
                keyPoints: 'pending',
                explanation: 'pending',
              },
            },
            stream: {
              phase: 'streaming',
              partialAnswer: {
                summary: 'partial',
                keyPoints: [],
                explanation: '',
                fieldStatus: {
                  summary: 'streaming',
                  keyPoints: 'pending',
                  explanation: 'pending',
                },
              },
              deltaCount: 1,
              firstDeltaAt: Date.now() - 200,
              lastDeltaAt: Date.now() - 100,
            },
          },
          cards: {
            all: [
              {
                cardId: 'card-2',
                questionText: '请分析截图',
                isActive: true,
              },
            ],
            activeCardId: 'card-2',
            totalCount: 0,
            hasMore: false,
          },
        }}
        isAlwaysOnTop={true}
        taskController={orchestrator}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain('app://screenshots/session-abc/shot-9.png');
  });

  it('renders macOS inline provisional transcript below the draft editor', async () => {
    // macOS 原生识别（transcript-only provider）：partial 以内联草稿形式
    // 出现在输入框下方，而不是旧的 bottom-full 字幕浮层。
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'capturing',
          stt: { status: 'listening', partialText: '如何保证缓存与数据' },
          ai: { status: 'idle' },
        }}
        sttExecutionKind="local_session"
        isAlwaysOnTop={false}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain('pending-stt-inline-partial');
    expect(html).toContain('如何保证缓存与数据');
  });

  it('keeps the legacy transcript path when no transcript-only provider is set', async () => {
    // 未指定 provider 时行为不变：partial 不走内联草稿。
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'capturing',
          stt: { status: 'listening', partialText: '如何保证缓存与数据' },
          ai: { status: 'idle' },
        }}
        isAlwaysOnTop={false}
        onUserAction={() => undefined}
      />
    );

    expect(html).not.toContain('pending-stt-inline-partial');
  });

  it('passes local audio capture state through to the editor toolbar', async () => {
    // 本机音频采集开启时：麦克风开关呈按下态并显示采集状态标签。
    const html = await renderOverlayInClient(
      <InterviewOverlay
        viewState={{
          status: 'capturing',
          stt: { status: 'listening' },
          ai: { status: 'idle' },
        }}
        sttExecutionKind="local_session"
        localAudioCaptureEnabled={true}
        localAudioInputDetected={true}
        isAlwaysOnTop={false}
        onUserAction={() => undefined}
      />
    );

    expect(html).toContain('local-audio-capture-status');
    expect(html).toMatch(
      /data-testid="local-audio-capture-toggle"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="local-audio-capture-toggle"/
    );
  });
});

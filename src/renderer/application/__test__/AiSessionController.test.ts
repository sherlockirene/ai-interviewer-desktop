// Unit tests for AiSessionController state transitions.
import { describe, expect, it } from 'vitest';

import { AiSessionController } from '../controllers/AiSessionController';

const startRequest = (
  controller: AiSessionController,
  question: string,
  cardId?: string
) => {
  const requestController = controller.getRequestController();
  const started = requestController.start({
    scope: {
      sessionId: 'session-1',
      taskType: 'interview-answer',
      target: 'card',
      ...(cardId ? { cardId } : {}),
      requestId: `request-${question}`,
    },
    question,
  });
  return { requestController, generation: started.generation };
};

describe('AiSessionController', () => {
  it('projects the request controller lifecycle to the session view', () => {
    const controller = new AiSessionController();
    const { requestController, generation } = startRequest(
      controller,
      'Explain throttling.'
    );

    expect(controller.getState()).toMatchObject({
      status: 'requesting',
      question: 'Explain throttling.',
    });
    expect(requestController.markStreaming(generation)).toBe(true);
    const generatingState = controller.getState();
    expect(generatingState.status).toBe('streaming');
    if (generatingState.status === 'streaming') {
      expect(generatingState.question).toBe('Explain throttling.');
      expect(generatingState.cardId).toBeUndefined();
      expect(generatingState.stream.phase).toBe('streaming');
      expect(generatingState.partialAnswer).toMatchObject({
        summary: '',
        keyPoints: [],
        explanation: '',
        reasoning: '',
      });
    }
    requestController.publishPresentation(
      {
        phase: 'completed',
        rawText: 'Tokens refill over time to allow bursts.',
        result: {
          summary: 'Use token buckets.',
          keyPoints: ['Limit bursts', 'Enforce average rate'],
          explanation: 'Tokens refill over time to allow bursts.',
        },
      },
      generation
    );
    expect(requestController.markCompleted(generation)).toBe(true);
    const completedState = controller.getState();
    expect(completedState.status).toBe('completed');
    if (completedState.status === 'completed') {
      expect(completedState.question).toBe('Explain throttling.');
    }
  });

  it('records errors during waiting or generating', () => {
    const controller = new AiSessionController();
    const { requestController, generation } = startRequest(
      controller,
      'Explain caching.'
    );

    expect(requestController.markFailed(generation, new Error('failed'))).toBe(
      true
    );
    const errorState = controller.getState();
    expect(errorState.status).toBe('failed');
    if (errorState.status === 'failed') {
      expect(errorState.question).toBe('Explain caching.');
    }
  });

  it('cancels active requests', () => {
    const controller = new AiSessionController();

    startRequest(controller, 'Explain retries.');
    expect(controller.cancel()).toBe(true);
    expect(controller.getState()).toEqual({ status: 'idle' });
  });

  it('resets the request controller to the idle baseline', () => {
    const controller = new AiSessionController();

    startRequest(controller, 'Explain retries.');
    controller.reset();
    expect(controller.getState()).toMatchObject({
      status: 'idle',
    });
  });

  it('重置会话门面时作用于最新的并发请求控制器', () => {
    const controller = new AiSessionController();
    const latestRequestController = controller.createRequestController();
    latestRequestController.start({
      /** 中文：最新并发请求的完整作用域。 */
      scope: {
        sessionId: 'session-1',
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-latest',
        requestId: 'request-latest',
      },
      /** 中文：最新并发请求提交给任务链路的问题文本。 */
      question: 'Latest request',
    });

    controller.reset();

    expect(controller.getState()).toEqual({ status: 'idle' });
  });

  it('为并发请求创建独立控制器且旧请求不会覆盖最新投影', () => {
    const session = new AiSessionController();
    const firstRequest = session.createRequestController();
    const firstStart = firstRequest.start({
      /** 中文：第一个并发 QA 请求的完整作用域。 */
      scope: {
        sessionId: 'session-1',
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-1',
        requestId: 'request-1',
      },
      /** 中文：第一个请求提交给 TaskSpec 的问题文本。 */
      question: 'Question 1',
    });
    firstRequest.markStreaming(firstStart.generation);

    const secondRequest = session.createRequestController();
    const secondStart = secondRequest.start({
      /** 中文：第二个并发 QA 请求的完整作用域。 */
      scope: {
        sessionId: 'session-1',
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-2',
        requestId: 'request-2',
      },
      /** 中文：第二个请求提交给 TaskSpec 的问题文本。 */
      question: 'Question 2',
    });
    secondRequest.markStreaming(secondStart.generation);

    expect(session.getState()).toMatchObject({
      status: 'streaming',
      cardId: 'card-2',
    });

    firstRequest.markStopped(firstStart.generation);

    expect(session.getState()).toMatchObject({
      status: 'streaming',
      cardId: 'card-2',
    });
  });

});

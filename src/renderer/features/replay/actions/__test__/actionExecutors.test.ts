// Tests for replay overlay action executors
import { describe, expect, it, vi } from 'vitest';

import { createTestAiTaskRequestController } from '../../../../application/flows/ai/__test__/testAiTaskRequestController';
import type { AiTaskRequestController } from '../../../../application/flows/ai/aiTaskRequestController';
import { executeReplayCancelAnswer } from '../actionExecutors';

/** 中文：启动一个复盘卡片请求并进入流式阶段，供取消路径复用。 */
const startStreamingTask = (
  controller: AiTaskRequestController,
  input: {
    /** 中文：发送给 AI 的问题文本。 */
    question: string;
    /** 中文：当前复盘卡片 ID。 */
    cardId: string;
    /** 中文：用于验证取消时保留请求上下文的请求 ID。 */
    requestId?: string;
    /** 中文：当前复盘会话 ID。 */
    sessionId?: string;
  }
): number => {
  const request = controller.start({
    scope: {
      sessionId: input.sessionId ?? 'session-1',
      taskType: 'interview-answer',
      target: 'card',
      cardId: input.cardId,
      requestId: input.requestId ?? 'request-1',
    },
    question: input.question,
  });
  controller.markStreaming(request.generation);
  return request.generation;
};

describe('executeReplayCancelAnswer', () => {
  it('取消传输但不拥有卡片持久化', async () => {
    const setErrorStatus = vi.fn();
    const cancelAnswer = vi.fn();
    const updateCard = vi.fn();

    await executeReplayCancelAnswer({
      replayService: {
        cancelAnswer,
        updateCard,
      } as never,
      cardId: 'card-1',
      requestController: null,
      setErrorStatus,
    });

    expect(cancelAnswer).toHaveBeenCalledWith('card-1');
    expect(setErrorStatus).toHaveBeenCalledWith(null);
    expect(updateCard).not.toHaveBeenCalled();
  });

  it('只关闭 UI 生命周期，把结果交给唯一终态交付入口', async () => {
    const setErrorStatus = vi.fn();
    const cancelAnswer = vi.fn();
    const updateCard = vi.fn();
    const requestController = createTestAiTaskRequestController();
    startStreamingTask(requestController, {
      question: 'Q1',
      cardId: 'card-1',
    });

    await executeReplayCancelAnswer({
      replayService: { cancelAnswer, updateCard } as never,
      cardId: 'card-1',
      requestController,
      setErrorStatus,
    });

    expect(cancelAnswer).toHaveBeenCalledWith('card-1', 'session-1');
    expect(updateCard).not.toHaveBeenCalled();
    expect(requestController.getState().status).toBe('stopped');
    expect(requestController.getState()).not.toHaveProperty('answer');
    expect(setErrorStatus).toHaveBeenCalledWith(null);
  });

  it('取消动作不会在公共终态交付前清理请求快照', async () => {
    const requestController = createTestAiTaskRequestController();
    startStreamingTask(requestController, {
      question: 'Q1',
      cardId: 'card-1',
    });
    const cancelAnswer = vi.fn();
    const updateCard = vi.fn();

    await executeReplayCancelAnswer({
      replayService: { cancelAnswer, updateCard } as never,
      cardId: 'card-1',
      requestController,
      setErrorStatus: vi.fn(),
    });

    expect(updateCard).not.toHaveBeenCalled();
    expect(requestController.getState().status).toBe('stopped');
    expect(requestController.getPresentationSnapshot()).toBeDefined();
  });

  it('重复取消保持幂等，不重复写入卡片结果', async () => {
    const setErrorStatus = vi.fn();
    const cancelAnswer = vi.fn();
    const updateCard = vi.fn();
    const requestController = createTestAiTaskRequestController();
    startStreamingTask(requestController, {
      question: 'Q1',
      cardId: 'card-1',
    });

    const input = {
      replayService: { cancelAnswer, updateCard } as never,
      cardId: 'card-1',
      requestController,
      setErrorStatus,
    };
    await executeReplayCancelAnswer(input);
    await executeReplayCancelAnswer(input);

    expect(cancelAnswer).toHaveBeenCalledTimes(2);
    expect(updateCard).not.toHaveBeenCalled();
    expect(requestController.getState().status).toBe('stopped');
  });

  it('取消使用请求启动时绑定的会话，而不是取消时的页面会话', async () => {
    const requestController = createTestAiTaskRequestController();
    startStreamingTask(requestController, {
      question: 'Q1',
      cardId: 'card-1',
      requestId: 'request-1',
      sessionId: 'session-started',
    });
    const cancelAnswer = vi.fn();

    await executeReplayCancelAnswer({
      replayService: { cancelAnswer } as never,
      cardId: 'card-1',
      requestController,
      setErrorStatus: vi.fn(),
    });

    expect(cancelAnswer).toHaveBeenCalledWith('card-1', 'session-started');
  });
});

describe('复盘请求控制器集成', () => {
  it('记录请求身份并按代数推进 requesting 到 streaming', () => {
    const requestController = createTestAiTaskRequestController();
    const generation = startStreamingTask(requestController, {
      question: 'test question',
      cardId: 'card-1',
    });

    expect(generation).toBe(1);
    expect(requestController.getState()).toMatchObject({
      status: 'streaming',
      generation,
      cardId: 'card-1',
    });
    expect(requestController.isCurrentGeneration(generation)).toBe(true);
  });

  it('停止请求只关闭生命周期，不制造 partial 结果', () => {
    const requestController = createTestAiTaskRequestController();
    const generation = startStreamingTask(requestController, {
      question: 'Q1',
      cardId: 'card-1',
    });

    expect(requestController.markStopped(generation)).toBe(true);
    expect(requestController.getState().status).toBe('stopped');
    expect(requestController.getPresentationSnapshot()).not.toHaveProperty(
      'result'
    );
  });
});

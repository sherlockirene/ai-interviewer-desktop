// @vitest-environment jsdom
// 复盘视图只消费卡片作用域快照；生命周期状态不再承载逐字符正文。

import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { AiAnswerState } from '../domain/ai/contracts';
import type { InterviewReplayViewState } from '../application/types/InterviewReplayTypes';
import type { AiTaskRequestController } from '../application/flows/ai/aiTaskRequestController';
import { buildReplayOverlayViewState } from '../features/replay/model/replayOverlayViewModel';
import { useReplayOverlayTaskState } from '../features/replay/hooks/useReplayOverlayTaskState';

/** 中文：测试中用完整请求作用域推进卡片控制器到流式阶段。 */
const startTask = (
  /** 中文：本卡片请求控制器。 */
  controller: AiTaskRequestController,
  /** 中文：问题文本。 */
  question: string,
  /** 中文：卡片 ID。 */
  cardId: string,
  /** 中文：稳定请求编号。 */
  requestId: string
): number => {
  const request = controller.start({
    scope: {
      taskType: 'interview-answer',
      target: 'card',
      cardId,
      requestId,
    },
    question,
  });
  controller.markStreaming(request.generation);
  return request.generation;
};

const baseReplayViewState = (cards: InterviewReplayViewState['cards']): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards,
  cardsStatus: 'ready',
  cardsTotalCount: cards.length,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

const streamingState = (summary: string): AiAnswerState => ({
  status: 'streaming',
  generation: 1,
  question: summary,
  partialAnswer: {
    summary,
    keyPoints: [],
    explanation: '',
    fieldStatus: {
      summary: 'streaming',
      keyPoints: 'pending',
      explanation: 'pending',
    },
  },
  stream: {
    partialAnswer: {
      summary,
      keyPoints: [],
      explanation: '',
      fieldStatus: {
        summary: 'streaming',
        keyPoints: 'pending',
        explanation: 'pending',
      },
    },
    phase: 'streaming',
    deltaCount: 0,
    firstDeltaAt: undefined,
    lastDeltaAt: undefined,
  },
});

describe('复盘卡片显示和状态灯隔离', () => {
  afterEach(() => cleanup());

  it('多个卡片的作用域状态可以同时存在，互不覆盖', () => {
    const taskStateByCardId = new Map<string, AiAnswerState>([
      ['card-a', streamingState('A answer')],
      ['card-b', streamingState('B answer')],
    ]);
    const overlayState = buildReplayOverlayViewState({
      replayViewState: baseReplayViewState([
        { cardId: 'card-a', interviewId: 'session-1', questionText: 'Q1', createdAt: 1 },
        { cardId: 'card-b', interviewId: 'session-1', questionText: 'Q2', createdAt: 2 },
      ]),
      activeCardId: 'card-b',
      pendingQuestion: undefined,
      aiState: taskStateByCardId.get('card-b')!,
      taskStateByCardId,
      errorStatus: null,
    });

    expect(overlayState.status).toBe('awaiting_ai');
    expect(overlayState.cards?.all.find(card => card.cardId === 'card-a')?.answer?.summary).toBe('A answer');
    expect(overlayState.cards?.all.find(card => card.cardId === 'card-b')?.answer?.summary).toBe('B answer');
  });

  it('卡片流式时整体状态显示为生成中，完成时显示成功', () => {
    const card = { cardId: 'card-a', interviewId: 'session-1', questionText: 'Q1', createdAt: 1 };
    const streaming = streamingState('Streaming');
    const awaiting = buildReplayOverlayViewState({
      replayViewState: baseReplayViewState([card]),
      activeCardId: card.cardId,
      pendingQuestion: undefined,
      aiState: streaming,
      taskStateByCardId: new Map([[card.cardId, streaming]]),
      errorStatus: null,
    });
    expect(awaiting.status).toBe('awaiting_ai');

    const completed: AiAnswerState = {
      status: 'completed',
      generation: 1,
      question: 'Q1',
      answer: { summary: 'Final', keyPoints: ['K1'], explanation: '' },
      performance: {
        totalDurationMs: 100,
        streamDeltaCount: 0,
        streamFallbackOccurred: false,
      },
    };
    const generated = buildReplayOverlayViewState({
      replayViewState: baseReplayViewState([{ ...card, summary: 'Final' }]),
      activeCardId: card.cardId,
      pendingQuestion: undefined,
      aiState: completed,
      taskStateByCardId: new Map([[card.cardId, completed]]),
      errorStatus: null,
    });
    expect(generated.status).toBe('generated');
  });

  it('卡片编排器只暴露本卡片的生命周期状态', () => {
    const { result } = renderHook(() => useReplayOverlayTaskState(null, ['card-a', 'card-b']));
    const orchestratorA = result.current.getTaskControllerForCard('card-a');
    const orchestratorB = result.current.getTaskControllerForCard('card-b');
    startTask(orchestratorA, 'Q1', 'card-a', 'request-a');
    startTask(orchestratorB, 'Q2', 'card-b', 'request-b');

    expect(result.current.getTaskStateForCard('card-a')).toMatchObject({ status: 'streaming', cardId: 'card-a' });
    expect(result.current.getTaskStateForCard('card-b')).toMatchObject({ status: 'streaming', cardId: 'card-b' });
  });

  it('卡片完成后的最终 Token 只来自本卡片结果', () => {
    const state: AiAnswerState = {
      status: 'completed',
      generation: 2,
      question: 'Q1',
      answer: {
        summary: 'Summary',
        keyPoints: [],
        explanation: 'Exp',
        usage: {
          unit: 'token',
          inputQuantity: 100,
          outputQuantity: 200,
          quantity: 300,
        },
      },
      performance: {
        totalDurationMs: 1000,
        streamDeltaCount: 0,
        streamFallbackOccurred: false,
      },
    };
    const result = buildReplayOverlayViewState({
      replayViewState: baseReplayViewState([{
        cardId: 'card-a',
        interviewId: 'session-1',
        questionText: 'Q1',
        answerText: 'Answer',
        summary: 'Summary',
        finalTokenUsage: { input: 100, output: 200 },
        createdAt: 1,
      }]),
      activeCardId: 'card-a',
      pendingQuestion: undefined,
      aiState: state,
      taskStateByCardId: new Map([['card-a', state]]),
      errorStatus: null,
    });
    expect(result.cards?.all[0]?.finalTokenUsage).toEqual({ input: 100, output: 200 });
  });
});

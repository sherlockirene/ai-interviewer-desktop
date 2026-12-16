// ReplayReviewCoordinator 的公开边界测试。

import { describe, expect, it, vi } from 'vitest';

import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';

import * as replayCore from '../../index';
import { ReplayReviewCoordinator } from '../ReplayReviewCoordinator';
import { ReplayCardReviewWorkflow } from '../ReplayCardReviewWorkflow';
import { createReplayStateStore } from '../../read/interviewReplayState';

describe('ReplayReviewCoordinator', () => {
  it('模拟面试复盘使用目标卡片快照在后台生成', async () => {
    const generate = vi.spyOn(ReplayCardReviewWorkflow.prototype, 'generate').mockResolvedValue(undefined);
    const coordinator = new ReplayReviewCoordinator({ facade: {} as never, logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }, state: createReplayStateStore(), updateCard: vi.fn(), persistBatchCard: vi.fn(), updateSession: vi.fn(), boundAudioTranscription: {} as never });
    const card = { cardId: 'q1', interviewId: 's1', questionText: '题目', createdAt: 1 };
    expect(coordinator.generateMockCardReview).toBeTypeOf('function');
    await coordinator.generateMockCardReview?.('s1', card);
    expect(generate).toHaveBeenCalledWith('s1', 'q1', { cardSnapshot: card, stateSync: 'batch' });
    generate.mockRestore();
  });
  it('从 replay core 暴露完整的面试者复盘协调器', () => {
    const Coordinator = (replayCore as Record<string, unknown>)
      .ReplayReviewCoordinator as { prototype?: Record<string, unknown> };
    expect(Coordinator).toBeTypeOf('function');
    expect(Coordinator.prototype?.resetCancellation).toBeTypeOf('function');
  });

  it('从 replay core 分别暴露单卡与整轮复盘工作流', () => {
    const exports = replayCore as Record<string, unknown>;
    expect(exports.ReplayCardReviewWorkflow).toBeTypeOf('function');
    expect(exports.ReplaySessionReviewWorkflow).toBeTypeOf('function');
  });

  it('标记非当前页面会话的整轮复盘过期时使用目标会话', async () => {
    const state = createReplayStateStore();
    const selectedSession = {
      id: 'session-current',
      title: '当前会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {},
    };
    const targetSession = {
      id: 'session-target',
      title: '后台会话',
      description: '',
      interviewer: '',
      startedAt: 2,
      endedAt: null,
      tags: [],
      metadata: {
        review: {
          status: 'ready',
          result: { summary: '旧结果' },
        },
      },
    };
    state.setViewState({
      selectedSessionId: selectedSession.id,
      selectedSession,
      sessions: [selectedSession, targetSession],
    });
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const coordinator = new ReplayReviewCoordinator({
      facade: {} as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      state,
      updateCard: vi.fn().mockResolvedValue(undefined),
      persistBatchCard: vi.fn().mockResolvedValue(undefined),
      updateSession,
      boundAudioTranscription: {} as never,
    });

    await coordinator.markSessionReviewStale(targetSession.id);

    expect(updateSession).toHaveBeenCalledWith(
      targetSession.id,
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({ status: 'stale' }),
        }),
      })
    );
  });
});

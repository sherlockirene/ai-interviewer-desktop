// @vitest-environment jsdom
// 验证 QA 高频状态变化不会改变复盘动作入口的函数身份。

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import type { UseReplayOverlayActionsInput } from '../useReplayOverlayActions';
import { useReplayOverlayActions } from '../useReplayOverlayActions';

const createReplayViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: null,
  selectedSession: null,
  cards: [],
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  cardsStatus: 'ready',
  reviewStatus: 'idle',
  sessionQuery: '',
  cardQuery: '',
});

/** 创建动作 Hook 的测试输入；字段与生产 Hook 的公共动作上下文保持一致。 */
const createInput = (
  overrides: Partial<UseReplayOverlayActionsInput> = {}
): UseReplayOverlayActionsInput => ({
  viewState: createReplayViewState(),
  activeCardId: null,
  setActiveCardId: vi.fn(),
  setPendingQuestion: vi.fn(),
  setCaptureDraft: vi.fn(),
  clearSttAppendContext: vi.fn(),
  resetTaskStateForCard: vi.fn(),
  setErrorStatus: vi.fn(),
  setErrorStatusForCard: vi.fn(),
  runtimeService: {} as never,
  pendingQuestion: undefined,
  captureDraft: undefined,
  interviewMode: 'interviewee',
  activeTaskController: null,
  getTaskControllerForCard: () => ({}) as never,
  interviewAnswerApplicationService: {} as never,
  blockSessionReviewForRealtimeStt: () => false,
  viewModelBuildMs: 0,
  ...overrides,
});

describe('useReplayOverlayActions render isolation', () => {
  it('QA 状态变化时保持稳定的复盘动作入口', () => {
    const firstInput = createInput();
    const { result, rerender } = renderHook(
      ({ input }: { input: UseReplayOverlayActionsInput }) =>
        useReplayOverlayActions(input),
      { initialProps: { input: firstInput } }
    );
    const firstAction = result.current.onOverlayAction;

    rerender({
      input: createInput({
        viewState: { ...firstInput.viewState },
      }),
    });

    expect(result.current.onOverlayAction).toBe(firstAction);
  });

  it('稳定动作入口执行时读取最新的会话状态', async () => {
    const latestRuntimeService = {
      deleteCard: vi.fn().mockResolvedValue(true),
    };
    const firstInput = createInput();
    const { result, rerender } = renderHook(
      ({ input }: { input: UseReplayOverlayActionsInput }) =>
        useReplayOverlayActions(input),
      { initialProps: { input: firstInput } }
    );

    rerender({
      input: createInput({
        viewState: {
          ...firstInput.viewState,
          selectedSessionId: 'session-latest',
        },
        activeCardId: 'card-1',
        runtimeService: latestRuntimeService as never,
      }),
    });

    await act(async () => {
      await result.current.onOverlayAction({
        type: 'DELETE_CARD',
        cardId: 'card-1',
      });
    });

    expect(latestRuntimeService.deleteCard).toHaveBeenCalledWith(
      'session-latest',
      'card-1'
    );
  });
});

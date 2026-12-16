// @vitest-environment jsdom
// 中文：验证正式会话重试动作复用回放服务的首屏加载入口。
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { InterviewReplayService } from
  'renderer/application/domain/replay/core/facade/InterviewReplayService';
import type { InterviewReplayViewState } from
  'renderer/application/types/InterviewReplayTypes';
import { useReplaySessionActions } from '../useReplaySessionActions';

describe('useReplaySessionActions retry', () => {
  it('reloads sessions through the production replay service action', () => {
    const runtimeService = {
      loadSessions: vi.fn(),
    } as unknown as InterviewReplayService;
    const viewState = {
      sessions: [],
    } as unknown as InterviewReplayViewState;
    const { result } = renderHook(() =>
      useReplaySessionActions({ runtimeService, viewState, interviewMode: 'interviewee' })
    );

    expect(result.current.onRetryLoadSessions).toBeTypeOf('function');
    act(() => result.current.onRetryLoadSessions());

    expect(runtimeService.loadSessions).toHaveBeenCalledTimes(1);
  });
});

it('返回主页时取消选择，不创建会话', () => {
  const runtimeService = { deselectSession: vi.fn(), createSession: vi.fn() } as unknown as InterviewReplayService;
  const viewState = { sessions: [] } as unknown as InterviewReplayViewState;
  const { result } = renderHook(() => useReplaySessionActions({ runtimeService, viewState, interviewMode: 'interviewee' }));
  act(() => result.current.onReturnHome());
  expect(runtimeService.deselectSession).toHaveBeenCalledOnce();
  expect(runtimeService.createSession).not.toHaveBeenCalled();
});

it('创建模拟会话时保存来源标记', async () => {
  const createSession = vi.fn().mockResolvedValue({ id: 'mock-1' });
  const runtimeService = { createSession } as unknown as InterviewReplayService;
  const viewState = { sessions: [] } as unknown as InterviewReplayViewState;
  const { result } = renderHook(() => useReplaySessionActions({ runtimeService, viewState, interviewMode: 'interviewee' }));
  await act(async () => { expect(await result.current.onCreateMockSession()).toBe('mock-1'); });
  expect(createSession).toHaveBeenCalledWith({ metadata: { kind: 'mock' } });
});

it('连续点击模拟面试入口只创建一个会话', async () => {
  let finish!: (value: { id: string }) => void;
  const createSession = vi.fn(() => new Promise<{ id: string }>(resolve => { finish = resolve; }));
  const runtimeService = { createSession } as unknown as InterviewReplayService;
  const viewState = { sessions: [] } as unknown as InterviewReplayViewState;
  const { result } = renderHook(() => useReplaySessionActions({ runtimeService, viewState, interviewMode: 'interviewee' }));
  let first!: Promise<string | null>;
  let second!: Promise<string | null>;
  act(() => { first = result.current.onCreateMockSession(); second = result.current.onCreateMockSession(); });
  expect(createSession).toHaveBeenCalledOnce();
  await act(async () => { finish({ id: 'mock-1' }); await Promise.all([first, second]); });
});

it('模拟会话创建失败后允许再次尝试', async () => {
  const createSession = vi.fn().mockRejectedValueOnce(new Error('保存失败')).mockResolvedValueOnce({ id: 'mock-2' });
  const runtimeService = { createSession } as unknown as InterviewReplayService;
  const viewState = { sessions: [] } as unknown as InterviewReplayViewState;
  const { result } = renderHook(() => useReplaySessionActions({ runtimeService, viewState, interviewMode: 'interviewee' }));
  await expect(result.current.onCreateMockSession()).rejects.toThrow('保存失败');
  await expect(result.current.onCreateMockSession()).resolves.toBe('mock-2');
  expect(createSession).toHaveBeenCalledTimes(2);
});

it('延迟保存的回答始终写入原模拟会话', async () => {
  const updateCandidateAnswer = vi.fn().mockResolvedValue(undefined);
  const runtimeService = { getViewState: () => ({ selectedSessionId: 'another-session' }), updateCandidateAnswer } as unknown as InterviewReplayService;
  const viewState = { sessions: [] } as unknown as InterviewReplayViewState;
  const { result } = renderHook(() => useReplaySessionActions({ runtimeService, viewState, interviewMode: 'interviewee' }));
  const save = (result.current as unknown as { onUpdateCandidateAnswerForSession?: (sessionId: string, cardId: string, text: string) => Promise<void> }).onUpdateCandidateAnswerForSession;
  expect(save).toBeTypeOf('function');
  if (!save) return;
  await save('mock-original', 'q1', '最后的回答');
  expect(updateCandidateAnswer).toHaveBeenCalledWith('mock-original', 'q1', '最后的回答');
});

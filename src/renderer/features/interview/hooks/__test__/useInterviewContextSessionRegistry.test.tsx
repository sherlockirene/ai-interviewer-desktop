// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { InterviewSession } from 'shared/interview-replay/types';
import { useInterviewContextSessionRegistry } from '../useInterviewContextSessionRegistry';

describe('useInterviewContextSessionRegistry', () => {
  it('持久化 await 期间请求失效时返回不可提交并停止更新本地快照', async () => {
    let resolveUpdate: (() => void) | undefined;
    const onUpdateSession = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveUpdate = resolve;
        })
    );
    const session: InterviewSession = {
      id: 'session-1',
      title: '面试会话',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {},
    };
    const { result } = renderHook(() =>
      useInterviewContextSessionRegistry({
        session,
        onUpdateSession,
      })
    );

    let canCommit = true;
    let persisted = true;
    await act(async () => {
      const pending = result.current.persistContext(
        'session-1',
        { resume: { rawText: '新简历' } },
        undefined,
        () => canCommit
      );
      canCommit = false;
      resolveUpdate?.();
      persisted = await pending;
    });

    expect(persisted).toBe(false);
  });
});

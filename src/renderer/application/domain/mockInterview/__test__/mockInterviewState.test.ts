// 模拟面试轮次必须在回答完成后推进，并拒绝过期的异步结果。
import { describe, expect, it } from 'vitest';
import { initialMockInterviewState, transitionMockInterview } from '../mockInterviewState';

describe('模拟面试轮次', () => {
  it('从准备到提问、作答和提交，保存完成后才等待下一题', () => {
    let state = transitionMockInterview(initialMockInterviewState, { type: 'start', requestId: 'q1' });
    state = transitionMockInterview(state, { type: 'questionReady', requestId: 'q1', questionId: 'card1' });
    state = transitionMockInterview(state, { type: 'submitAnswer' });
    expect(state.phase).toBe('saving');
    state = transitionMockInterview(state, { type: 'answerSaved', requestId: 'q2' });
    expect(state).toMatchObject({ phase: 'generating', requestId: 'q2', questionId: 'card1' });
  });
  it('忽略已经失效的提问结果', () => {
    const current = transitionMockInterview(initialMockInterviewState, { type: 'start', requestId: 'new' });
    expect(transitionMockInterview(current, { type: 'questionReady', requestId: 'old', questionId: 'stale' })).toEqual(current);
  });
});

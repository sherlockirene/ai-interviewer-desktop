import { describe, expect, it } from 'vitest';
import type { AiQuestionInput } from 'lib/ai/types';
import {
  buildPendingSubmitAction,
  buildPendingSubmitUiState,
} from '../pendingSubmitAction';

describe('buildPendingSubmitAction', () => {
  it('builds a QA request in interviewee mode', () => {
    const result = buildPendingSubmitAction({
      mode: 'interviewee',
      text: '  什么是闭包？ ',
      activeCardId: 'card-1',
    });

    expect(result).toEqual({
      action: {
        type: 'AI_REQUEST_ANSWER',
        question: '什么是闭包？',
        forceCreateCard: true,
      },
      submitDisabled: false,
    });
  });

  it('keeps multimodal ai input only in interviewee QA mode', () => {
    const aiInput = {
      question: '图片里这段代码有什么问题？',
      images: ['app://screenshots/session-1/a.png'],
    } as unknown as AiQuestionInput;

    const result = buildPendingSubmitAction({
      mode: 'interviewee',
      text: '原始转写',
      activeCardId: 'card-1',
      aiInput,
    });

    expect(result.action).toEqual({
      type: 'AI_REQUEST_ANSWER',
      question: '图片里这段代码有什么问题？',
      forceCreateCard: true,
      aiInput,
    });
  });

  it('builds a candidate answer draft in interviewer mode', () => {
    const result = buildPendingSubmitAction({
      mode: 'interviewer',
      text: '候选人回答会用缓存减少重复计算',
      activeCardId: 'card-1',
      now: 100,
      createId: () => 'draft-1',
    });

    expect(result.action).toEqual({
      type: 'SUBMIT_CAPTURE_DRAFT',
      draft: expect.objectContaining({
        id: 'draft-1',
        kind: 'candidate_answer',
        text: '候选人回答会用缓存减少重复计算',
        semanticRole: 'candidate_answer_source',
      }),
    });
    expect(result.submitDisabled).toBe(false);
    expect(
      result.action?.type === 'SUBMIT_CAPTURE_DRAFT'
        ? result.action.draft
        : undefined
    ).not.toHaveProperty('targetCardId');
  });

  it('carries pending text provenance into the candidate answer draft', () => {
    const result = buildPendingSubmitAction({
      mode: 'interviewer',
      text: '用户修订的回答',
      source: 'user',
      activeCardId: 'card-1',
      now: 100,
      createId: () => 'draft-user',
    });

    expect(
      result.action?.type === 'SUBMIT_CAPTURE_DRAFT'
        ? result.action.draft?.source
        : undefined
    ).toBe('user');
  });

  it('blocks interviewer submit when active card is missing', () => {
    const result = buildPendingSubmitAction({
      mode: 'interviewer',
      text: '候选人回答',
      activeCardId: null,
      now: 100,
      createId: () => 'draft-should-not-exist',
    });

    expect(result).toEqual({
      action: null,
      submitDisabled: true,
    });
  });
});

describe('buildPendingSubmitUiState', () => {
  it('returns default pending UI in interviewee mode', () => {
    expect(
      buildPendingSubmitUiState({
        mode: 'interviewee',
        activeCardId: 'card-1',
        text: {
          modeLabel: '候选人回答草稿',
          missingActiveCardHint: '请先创建或选择当前问题卡',
          submitForAssessment: '提交并评分',
        },
      })
    ).toEqual({
      modeLabel: undefined,
      helperText: undefined,
      sendLabel: undefined,
      submitDisabled: false,
    });
  });

  it('returns interviewer labels and disables submit without active card', () => {
    expect(
      buildPendingSubmitUiState({
        mode: 'interviewer',
        activeCardId: null,
        text: {
          modeLabel: '候选人回答草稿',
          missingActiveCardHint: '请先创建或选择当前问题卡',
          submitForAssessment: '提交并评分',
        },
      })
    ).toEqual({
      modeLabel: '候选人回答草稿',
      helperText: '请先创建或选择当前问题卡',
      sendLabel: '提交并评分',
      submitDisabled: true,
    });
  });
});

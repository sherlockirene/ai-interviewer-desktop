// Unit tests for MainScreen status model derivation.
import { describe, expect, it } from 'vitest';

import { buildStatusModel } from '../mainScreenModel';
import type { InterviewViewState } from
  'renderer/application/types/InterviewApplicationTypes';
import { MAIN_SCREEN_TEXT } from '../../text/mainScreenText';

const createIdleViewState = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
});

describe('buildStatusModel', () => {
  it('只生成麦克风和 STT 状态，不把 AI 任务状态带入状态栏模型', () => {
    const model = buildStatusModel({
      viewState: {
        ...createIdleViewState(),
        status: 'retryable_error',
        ai: {
          status: 'failed',
          generation: 1,
          question: 'Test question',
          error: { type: 'network' },
        },
      },
      text: MAIN_SCREEN_TEXT,
    });

    expect(model).toEqual({
      micState: 'idle',
      sttState: 'idle',
      micErrorMessage: undefined,
      sttErrorMessage: undefined,
    });
  });

  it('保留麦克风权限错误的局部状态', () => {
    const permissionDeniedState: InterviewViewState = {
      ...createIdleViewState(),
      status: 'permission_denied',
    };

    const model = buildStatusModel({
      viewState: permissionDeniedState,
      text: MAIN_SCREEN_TEXT,
    });

    expect(model.micState).toBe('error');
    expect(model.sttState).toBe('error');
    expect(model.micErrorMessage).toBe(MAIN_SCREEN_TEXT.status.permissionDenied);
  });
});

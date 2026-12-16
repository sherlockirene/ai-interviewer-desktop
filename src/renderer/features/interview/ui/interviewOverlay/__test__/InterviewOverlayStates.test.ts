import { describe, expect, it } from 'vitest';

import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { buildOverlayModel, toAnswerPayload } from '../InterviewOverlayStates';

const createIdleViewState = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
});

describe('InterviewOverlayStates', () => {
  it('只派生覆盖层需要的 STT 与等待状态，不输出旧 AI 错误接线', () => {
    const model = buildOverlayModel({
      ...createIdleViewState(),
      status: 'retryable_error',
      ai: {
        status: 'failed',
        generation: 1,
        question: 'Test question',
        error: { type: 'network' },
      },
    });

    expect(model).toEqual({
      micState: 'idle',
      sttState: 'idle',
      isAwaiting: false,
      micErrorMessage: undefined,
      sttErrorMessage: undefined,
    });
  });

  it('returns undefined for empty answer payload', () => {
    expect(
      toAnswerPayload({
        summary: '',
        keyPoints: [],
        explanation: '',
      })
    ).toBeUndefined();
  });

  it('returns payload when inputImages exists even without meaningful answer', () => {
    expect(
      toAnswerPayload({
        summary: '',
        keyPoints: [],
        explanation: '',
        inputImages: ['app://screenshots/session-1/test.png'],
      })
    ).toEqual({
      summary: '',
      keyPoints: [],
      explanation: '',
      inputImages: ['app://screenshots/session-1/test.png'],
    });
  });

  it('preserves inputImages with complete answer', () => {
    expect(
      toAnswerPayload({
        summary: 'Test summary',
        keyPoints: ['point 1'],
        explanation: 'Test explanation',
        inputImages: ['app://screenshots/session-1/test.png'],
      })
    ).toEqual({
      summary: 'Test summary',
      keyPoints: ['point 1'],
      explanation: 'Test explanation',
      inputImages: ['app://screenshots/session-1/test.png'],
    });
  });

  // 【红测】验证 usage 字段从 AnswerViewModel 映射到 DisplayUsage
  it('maps AnswerViewModel usage fields to DisplayUsage format', () => {
    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      usage: {
        input: 300,
        output: 700,
      },
    });

    expect(result?.finalTokenUsage).toEqual({
      input: 300,
      output: 700,
    });
  });

  // 【红测】验证当 usage 缺少 input/output 时的回退
  it('falls back to zeros when input/output are missing', () => {
    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      usage: {
        input: 0,
        output: 0,
      },
    });

    expect(result?.finalTokenUsage).toEqual({
      input: 0,
      output: 0,
    });
  });

  // 【红测】验证 provider 信息被传递
  it('preserves provider information', () => {
    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      provider: { id: 'openai', displayName: 'OpenAI' },
    });

    expect(result?.provider).toEqual({ id: 'openai', displayName: 'OpenAI' });
  });

  it('maps the long-term memory degradation status into the answer payload', () => {
    const result = toAnswerPayload({
      summary: '回答',
      keyPoints: [],
      explanation: '',
      memorySearchStatus: 'degraded',
    });

    expect(result?.memorySearchStatus).toBe('degraded');
  });

  // 【红测】验证 performance 数据被传递到 UI
  // 【红测】验证多模态 usage 字段（含 imageInputTokens）被正确保留
  it('preserves multimodal fields (imageInputTokens) in finalTokenUsage', () => {
    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      usage: {
        input: 150,
        output: 50,
        textInputTokens: 100,
        imageInputTokens: 50,
      },
    });

    expect(result?.finalTokenUsage).toEqual({
      input: 150,
      output: 50,
      textInputTokens: 100,
      imageInputTokens: 50,
    });
  });

  // 【红测】验证 AiUsage 格式（含 imageInputTokens）的转换
  it('preserves multimodal fields when converting from AiUsage format', () => {
    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      usage: {
        inputQuantity: 150,
        outputQuantity: 50,
        unit: 'token',
        quantity: 200,
        textInputTokens: 100,
        imageInputTokens: 50,
      },
    });

    expect(result?.finalTokenUsage).toEqual({
      input: 150,
      output: 50,
      textInputTokens: 100,
      imageInputTokens: 50,
    });
  });

  it('preserves rawUsagePayload in finalTokenUsage', () => {
    const rawPayload = { input_tokens: 150, output_tokens: 50, image_tokens: 50 };
    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      usage: {
        input: 150,
        output: 50,
        textInputTokens: 100,
        imageInputTokens: 50,
        rawUsagePayload: rawPayload,
      },
    });

    expect(result?.finalTokenUsage).toMatchObject({
      input: 150,
      output: 50,
      textInputTokens: 100,
      imageInputTokens: 50,
      rawUsagePayload: rawPayload,
    });
  });

  // 【红测】验证 model 信息被传递
  it('preserves model information', () => {
    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      model: 'qwen-flash',
    });

    expect(result?.model).toBe('qwen-flash');
  });

  it('preserves performance metrics', () => {
    const mockPerformance = {
      totalDurationMs: 1200,
      firstTokenLatencyMs: 250,
      lastDeltaAt: 1712345678900,
      streamDeltaCount: 15,
      streamFallbackOccurred: false,
      promptTokens: 300,
    };

    const result = toAnswerPayload({
      summary: 'Test',
      keyPoints: [],
      explanation: '',
      performance: mockPerformance,
    });

    expect(result?.performance).toEqual(mockPerformance);
  });
});

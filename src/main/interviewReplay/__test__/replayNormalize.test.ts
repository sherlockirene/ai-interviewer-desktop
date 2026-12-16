import { describe, expect, it } from 'vitest';

import { normalizeCard } from '../replayNormalize';

describe('normalizeCard', () => {
  it('保留 AI 卡片的模型和性能数据', () => {
    /** 中文：标准化前由公共 AI 交付层提供的卡片元数据。 */
    const performance = {
      totalDurationMs: 8621,
      firstTokenLatencyMs: 923.22,
      streamDeltaCount: 136,
      streamFallbackOccurred: false,
    };

    const normalized = normalizeCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '问题',
      createdAt: 1,
      provider: { id: 'deepseek', displayName: 'DeepSeek' },
      model: 'deepseek-flash',
      performance,
    });

    expect(normalized.model).toBe('deepseek-flash');
    expect(normalized.performance).toEqual(performance);
  });
});

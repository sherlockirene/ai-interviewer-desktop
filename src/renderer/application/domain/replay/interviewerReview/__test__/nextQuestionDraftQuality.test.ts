import { describe, expect, it } from 'vitest';

import { assessNextQuestionDraftQuality, repeatsCandidateAnswer } from '../nextQuestionDraftQuality';

it('识别把实际回答原样当成下一题，忽略标点和空白', () => {
  expect(repeatsCandidateAnswer('我会使用业务唯一键去重。', '我会使用业务唯一键去重')).toBe(true);
  expect(repeatsCandidateAnswer('如何使用业务唯一键去重？', '我会使用业务唯一键去重')).toBe(false);
  expect(repeatsCandidateAnswer('', '')).toBe(false);
});

describe('nextQuestionDraftQuality', () => {
  it('将四项核心内容充分且不重复的草稿判定为结构完整', () => {
    expect(
      assessNextQuestionDraftQuality({
        questionText: '在高并发缓存中，你会如何同时处理线程安全和性能损耗？',
        referenceAnswer: {
          summary: '应根据共享状态范围选择同步策略，并用测量结果控制性能成本。',
          keyPoints: ['识别共享状态', '选择同步粒度', '基准测试性能变化'],
          explanation:
            '优质回答应先说明哪些状态会被并发访问，再比较互斥锁、无锁结构或线程局部存储的边界，最后用吞吐量和延迟数据验证取舍。',
        },
      })
    ).toEqual({ issues: [], level: 'complete' });
  });

  it('字段齐全但要点不足或解释明显过短时判定为内容较简略', () => {
    expect(
      assessNextQuestionDraftQuality({
        questionText: '如何处理并发缓存？',
        referenceAnswer: {
          summary: '需要兼顾线程安全性和性能损耗。',
          keyPoints: ['线程安全性', '性能损耗'],
          explanation: '选择合适的锁。',
        },
      })
    ).toEqual({
      issues: ['summary_too_brief', 'too_few_key_points', 'explanation_too_brief'],
      level: 'brief',
    });
  });

  it('任一核心字段为空时判定为关键内容缺失', () => {
    expect(
      assessNextQuestionDraftQuality({
        questionText: '如何处理并发缓存？',
        referenceAnswer: {
          summary: '',
          keyPoints: [],
          explanation: '',
        },
      })
    ).toEqual({
      issues: ['missing_summary', 'missing_key_points', 'missing_explanation'],
      level: 'missing',
    });
  });
});

// 模拟与历史实时会话的分类约定。
import { describe, expect, it } from 'vitest';
import { getInterviewSessionKind } from '../interviewSessionKind';

describe('会话来源', () => {
  it('仅明确标记的模拟会话归入模拟组', () => {
    expect(getInterviewSessionKind({ kind: 'mock' })).toBe('mock');
    expect(getInterviewSessionKind({ kind: 'live' })).toBe('live');
    expect(getInterviewSessionKind({})).toBe('live');
  });
});

// 中文：阅读停留时间随文案长度增加，同时受每幕节奏上限约束。
import { describe, expect, it } from 'vitest';
import {
  estimateGuideReadingMs,
  stageNarration,
} from '../guideNarration';

describe('stage narration', () => {
  it('provides a title and explanatory copy for each guided scene', () => {
    expect(Object.keys(stageNarration)).toEqual([
      'overview',
      'evidence',
      'practice',
    ]);
    for (const narration of Object.values(stageNarration)) {
      expect(narration.label.trim().length).toBeGreaterThan(0);
      expect(narration.title.trim().length).toBeGreaterThan(0);
      expect(narration.body.trim().length).toBeGreaterThan(0);
    }
  });

  it('keeps short explanations readable and gives longer copy more time', () => {
    const short = estimateGuideReadingMs('先看表现', '找到需要复盘的回答。');
    const longer = estimateGuideReadingMs(
      '先看整轮表现，找到最值得复盘的回答',
      '对照分数变化和稳定性，定位表现波动的地方。'
    );

    expect(short).toBeGreaterThanOrEqual(4800);
    expect(longer).toBeGreaterThan(short);
  });

  it('adds reading pauses for sentence punctuation', () => {
    const plain = estimateGuideReadingMs(
      '先看整轮表现'.repeat(2),
      '找到值得复盘的回答'.repeat(2)
    );
    const punctuated = estimateGuideReadingMs(
      '先看整轮表现，'.repeat(2),
      '找到值得复盘的回答。'.repeat(2)
    );

    expect(punctuated).toBeGreaterThan(plain);
  });

  it('includes the current interaction narration in the reading estimate', () => {
    const base = estimateGuideReadingMs(
      '先从整轮表现找到最值得复盘的重点',
      '看分数变化和稳定性，定位最值得复盘的回答。'
    );
    const withAction = estimateGuideReadingMs(
      '先从整轮表现找到最值得复盘的重点',
      '看分数变化和稳定性，定位最值得复盘的回答。',
      '选择示例面试，打开完整复盘'
    );

    expect(withAction).toBeGreaterThan(base);
  });

  it('caps exceptionally long copy so one scene cannot stall the tour', () => {
    expect(estimateGuideReadingMs('长标题'.repeat(100), '解释'.repeat(100))).toBe(
      12500
    );
  });
});

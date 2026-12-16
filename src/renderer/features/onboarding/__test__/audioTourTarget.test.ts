// 中文：音频设备引导必须指向底部真实入口，而非旧顶部控件。
import { describe, expect, it } from 'vitest';
import { getShimmerTargets, getTourSteps } from '../tourSteps';

describe('音频设备引导', () => {
  it('提示和高亮均指向设备入口，并从上方展示', () => {
    expect(getTourSteps()[7]?.target).toBe('[data-testid="audio-devices-toggle"]');
    expect(getTourSteps()[7]?.placement).toBe('top');
    expect(getShimmerTargets()[7]).toBe('[data-testid="audio-devices-toggle"]');
  });
});

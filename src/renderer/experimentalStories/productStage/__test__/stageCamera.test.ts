// 中文：章节焦点变化不能裁掉完整软件上下文。
import { describe, expect, it } from 'vitest';
import { fitStageCamera } from '../stageCamera';
describe('stage camera', () => {
  it('keeps the complete application visible when a target is provided', () => {
    const result = fitStageCamera({ width: 1000, height: 600 }, { x: 300, y: 200, width: 400, height: 200 });
    expect(result).toEqual({ scale: 1, x: 0, y: 0 });
  });
  it('keeps the full application frame for small targets too', () => {
    expect(fitStageCamera({ width: 1000, height: 600 }, { x: 400, y: 200, width: 10, height: 10 })).toEqual({ scale: 1, x: 0, y: 0 });
  });
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('falls back for invalid width %s', width => {
    expect(fitStageCamera({ width: 1000, height: 600 }, { x: 0, y: 0, width, height: 100 })).toEqual({ scale: 1, x: 0, y: 0 });
  });
});

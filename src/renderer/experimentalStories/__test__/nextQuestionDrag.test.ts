import { describe, expect, it } from 'vitest';
import { clampPanelPosition } from '../nextQuestionDrag';

describe('出题助手拖动范围', () => {
  it('保留窗口内的位置', () => {
    expect(clampPanelPosition({ x: 120, y: 80 }, { width: 300, height: 200 }, { width: 1000, height: 700 })).toEqual({ x: 120, y: 80 });
  });
  it('窗口边缘限制面板，窗口小于面板时仍保留入口', () => {
    expect(clampPanelPosition({ x: 900, y: -20 }, { width: 300, height: 200 }, { width: 1000, height: 700 })).toEqual({ x: 700, y: 0 });
    expect(clampPanelPosition({ x: 20, y: 30 }, { width: 300, height: 200 }, { width: 100, height: 100 })).toEqual({ x: 0, y: 0 });
  });
});

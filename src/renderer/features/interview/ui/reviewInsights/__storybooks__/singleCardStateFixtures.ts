// 单卡非 ready Story 使用的安全降级展示数据。
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';

/** 单卡空态和错误态不会展示该占位模型。 */
export const EMPTY_CARD_DISPLAY_MODEL: DisplayModel = {
  layout: {
    narrowLayout: 'stack',
    primaryFieldKeys: [],
    summarySectionKeys: [],
  },
  sections: [],
  theme: 'neutral',
};

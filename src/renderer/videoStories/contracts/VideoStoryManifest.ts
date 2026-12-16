/** 正式视频基线支持的交付画幅。 */
export type VideoStoryFormat = 'landscape' | 'vertical' | 'square' | 'hero';

/** 可被宣传片稳定定位、验证并复用的 Story 元数据。 */
export interface VideoStoryManifest {
  /** 永久 ID；破坏性视觉变更通过版本后缀升级。 */
  id: string;
  version: number;
  title: string;
  stateIds: readonly string[];
  anchors: readonly string[];
  formats: readonly VideoStoryFormat[];
  canvas: Readonly<{ width: number; height: number }>;
}

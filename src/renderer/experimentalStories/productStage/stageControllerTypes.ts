// 中文：集中定义产品舞台控制器的输入与生命周期状态。
export type StageControllerStatus =
  | 'loading'
  | 'ready'
  | 'intro'
  | 'complete'
  | 'exploring'
  | 'error';

export interface StageControllerOptions {
  autoPlay: boolean;
  failure: boolean;
  /** 官网全屏 CTA 明确请求导览，即使内嵌视口较窄也播放。 */
  guideOnSmallScreens?: boolean;
}

// 中文：复习计划 UI 读写持久数据所需的轻量 preload facade；不加载 AI 执行服务。
import { createPreloadReviewPlanFacade } from 'renderer/facade/preload/PreloadReviewPlanFacade';

/** 中文：复用唯一 preload facade，供轻量 UI 与完整运行时共享同一数据入口。 */
export const reviewPlanFacade = createPreloadReviewPlanFacade();

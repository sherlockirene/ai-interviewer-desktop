import type { AiQuestionInput } from 'lib/ai/types';

/** 中文：一次失败提问的可恢复输入及其原始 STT 录音归属。 */
export type PendingQuestionFailure = {
  /** 中文：失败时用户编辑器中的原始问题文本。 */
  text: string;
  /** 中文：失败轮次冻结的截图及模型输入。 */
  aiInput?: AiQuestionInput;
  /** 中文：隔离不同问题的唯一恢复身份。 */
  recoveryId: string;
  /** 中文：失败录音所属的 STT 生命周期；重试时必须沿用。 */
  sttSessionIdentity: string | null;
  /** 中文：录音收尾失败时原来选中的卡片；卡片切换后丢弃旧恢复入口。 */
  sourceCardId?: string | null;
  /** 中文：true 表示失败轮次必须重试最终 STT 收尾。 */
  requireFinalizedStt?: boolean;
  /** 中文：自动问题强制新建卡片；恢复时沿用原意图。 */
  forceCreateCard?: boolean;
  /** 中文：自动问题的原 STT 生命周期已结束，不能把新音频当作旧轮重试。 */
  retryUnavailable?: boolean;
  /** 中文：只用于组件仍挂载时移除对应截图缩略图。 */
  screenshotIds?: string[];
};

/** 中文：为每次人工或自动提问生成独立恢复身份。 */
export const createPendingQuestionRecoveryId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

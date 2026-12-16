// AI task commit identity shared by renderer, preload, and main persistence.

/**
 * AI 任务结果进入持久化层时携带的提交身份；同一 scope 只接受更高版本。
 */
export type AiTaskCommitContext = {
  /** 当前 AI 请求所属的稳定生命周期作用域。 */
  scopeKey: string;
  /** 跨应用重启可比较的请求版本；同一作用域内较旧版本不能覆盖较新版本。 */
  requestVersion: number;
};

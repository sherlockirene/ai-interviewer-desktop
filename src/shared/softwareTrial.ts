/** 中文：软件试用只读接口使用的主进程 IPC 通道。 */
export const SOFTWARE_TRIAL_IPC_CHANNELS = {
  /** 中文：读取当前应用版本对应的只读试用状态。 */
  getStatus: 'software-trial:get-status',
} as const;

/** 中文：渲染进程读取的本版本试用快照，不包含任何可写本机标识。 */
export type SoftwareTrialStatus = {
  /** 中文：生成该试用窗口的桌面应用版本号。 */
  appVersion: string;
  /** 中文：该版本首次启动并创建试用记录的 Unix 毫秒时间戳。 */
  startedAt: number;
  /** 中文：该版本试用窗口的固定到期 Unix 毫秒时间戳。 */
  expiresAt: number;
  /** 中文：按本机最后观察时间计算的剩余毫秒数。 */
  remainingMs: number;
  /** 中文：当前版本的试用窗口是否已到期。 */
  isExpired: boolean;
};

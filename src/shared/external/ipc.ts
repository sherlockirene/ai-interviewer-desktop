// IPC channel names for safe external-link operations.

/** 中文：外部链接能力的唯一 IPC 通道，和系统权限车道完全分离。 */
export const EXTERNAL_IPC_CHANNELS = {
  /** 中文：请求主进程使用系统默认浏览器打开外部链接。 */
  openExternal: 'external:open-external',
} as const;

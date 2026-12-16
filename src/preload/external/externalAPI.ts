// Preload bridge for safe external-link operations.
import { ipcRenderer } from 'electron';

import { EXTERNAL_IPC_CHANNELS } from 'shared/external/ipc';

/** 中文：创建只暴露安全外链动作的 preload API。 */
export const createExternalAPI = () => ({
  /** 中文：请求主进程打开经过协议校验的外部链接。 */
  openExternal: (
    /** 中文：待打开的外部链接；主进程会再次校验协议。 */
    url: string
  ): Promise<void> =>
    ipcRenderer.invoke(EXTERNAL_IPC_CHANNELS.openExternal, url),
});

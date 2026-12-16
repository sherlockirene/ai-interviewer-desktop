// Registers main-process IPC handlers for safe external-link operations.
import { ipcMain, shell } from 'electron';

import { EXTERNAL_IPC_CHANNELS } from 'shared/external/ipc';

/** 中文：只允许用户可见的 http/https 外链，拒绝脚本和任意自定义协议。 */
const isHttpUrl = (
  /** 中文：待检查的外部链接字符串。 */
  value: string
): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

/** 中文：注册独立外链能力，不再借用权限 IPC 作为兼容入口。 */
export const registerExternalIpc = (): void => {
  ipcMain.handle(
    EXTERNAL_IPC_CHANNELS.openExternal,
    async (
      /** 中文：外链请求来自受信任的 preload 桥；参数仍在主进程校验。 */
      _event,
      /** 中文：Renderer 请求打开的外部链接。 */
      url: string
    ): Promise<void> => {
      if (!isHttpUrl(url)) {
        return;
      }
      await shell.openExternal(url);
    }
  );
};

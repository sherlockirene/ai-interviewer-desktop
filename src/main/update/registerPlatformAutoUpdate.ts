// 按平台选择更新实现，避免把 macOS 的 DMG 处理流程用于 Windows。
import type { Logger } from 'lib/logger/Logger';
import { registerAutoUpdate } from './registerAutoUpdate';
import { registerWindowsAutoUpdate } from './registerWindowsAutoUpdate';

/** Mac 原注册保持不变；Windows 在 NSIS 安装前回收活动服务。 */
export const registerPlatformAutoUpdate = (
  options: { logger: Logger; beforeWindowsInstall?: () => Promise<void> },
  platform: string = process.platform
) =>
  platform === 'win32'
    ? registerWindowsAutoUpdate({
        logger: options.logger,
        beforeInstall: options.beforeWindowsInstall,
      })
    : registerAutoUpdate({ logger: options.logger });

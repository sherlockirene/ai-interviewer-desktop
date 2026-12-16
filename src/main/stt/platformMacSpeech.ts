// Apple 语音模块只能在 macOS 装配，Windows 启动不加载其原生二进制。
/** 保留 Mac 注册行为，其余平台返回缺失的可选系统能力。 */
export const registerPlatformMacSpeech = <T>(
  platform: string,
  register: () => T
): T | null => (platform === 'darwin' ? register() : null);

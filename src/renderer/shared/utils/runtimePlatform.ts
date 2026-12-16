// 从正式桥接或浏览器获取平台，允许 renderer 在无 Node 全局变量时启动。
/** preload 的实际平台优先；Node 回退仅用于非浏览器测试宿主。 */
export const getRendererPlatform = (): string => {
  const bridged =
    typeof window !== 'undefined' ? window.App?.runtime?.platform : undefined;
  if (bridged) return bridged;
  if (typeof process !== 'undefined') return process.platform;
  const platform = typeof navigator !== 'undefined' ? navigator.platform : '';
  if (/win/i.test(platform)) return 'win32';
  if (/linux/i.test(platform)) return 'linux';
  return 'darwin';
};

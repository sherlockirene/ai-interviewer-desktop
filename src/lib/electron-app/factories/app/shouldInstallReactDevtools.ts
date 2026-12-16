/** 中文：判断开发启动是否需要加载非核心的 React 调试扩展。 */
export interface ShouldInstallReactDevtoolsInput {
  /** 中文：当前主进程是否以开发模式运行。 */
  isDev: boolean;
  /** 中文：Electron 主进程启动参数。 */
  argv: readonly string[];
}

/** 中文：CDP 实机测试可跳过可能阻塞窗口启动的 React 调试扩展。 */
export const shouldInstallReactDevtools = ({
  isDev,
  argv,
}: ShouldInstallReactDevtoolsInput): boolean =>
  isDev && !argv.includes('--skip-react-devtools-install');

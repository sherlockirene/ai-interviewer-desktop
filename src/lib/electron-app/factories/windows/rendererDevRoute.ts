/** 中文：打包权限 Shell 连接 Renderer 开发服务器时使用的路由参数。 */
export type RendererDevRouteInput = {
  /** 中文：Renderer Vite 开发服务器地址。 */
  serverUrl: string;
  /** 中文：Electron 窗口对应的 hash 路由标识。 */
  windowId: string;
  /** 中文：需要传给 Renderer 的窗口查询参数。 */
  query?: Record<string, unknown>;
};

/** 中文：解析打包开发 App 获取 Renderer HMR 地址所需的启动信息。 */
export type RendererDevServerResolutionInput = {
  /** 中文：LaunchServices 传入的 Electron 主进程参数。 */
  argv?: readonly string[];
  /** 中文：Electron 进程继承的 Renderer 开发服务器地址。 */
  envValue?: string;
};

/** 中文：LaunchServices 传给打包开发 App 的 Renderer HMR 参数前缀。 */
const RENDERER_DEV_SERVER_ARGUMENT_PREFIX = '--renderer-dev-server-url=';

/**
 * 解析 Renderer HMR 地址。
 *
 * macOS `open` 通过 LaunchServices 启动 Bundle 时不保证自定义环境变量
 * 完整传递，因此命令行参数优先，环境变量只作为直接启动和测试回退。
 */
export const resolveRendererDevServerUrl = (
  /** 中文：本次 Electron 进程可见的命令行和环境变量。 */
  input: RendererDevServerResolutionInput
): string | undefined => {
  const argument = input.argv?.find(value =>
    value.startsWith(RENDERER_DEV_SERVER_ARGUMENT_PREFIX)
  );
  const argumentValue = argument
    ?.slice(RENDERER_DEV_SERVER_ARGUMENT_PREFIX.length)
    .trim();
  if (argumentValue) {
    return argumentValue;
  }
  const envValue = input.envValue?.trim();
  return envValue || undefined;
};

/**
 * 生成与 electron-router-dom 一致的开发路由 URL。
 *
 * 打包权限 Shell 的 `app.isPackaged` 为 true，不能依赖第三方路由器的
 * 未打包分支；该函数只负责把已知开发服务器地址转换成同样的 hash 路由。
 */
export const resolveRendererDevUrl = (
  /** 中文：本次窗口连接 Renderer HMR 所需的开发路由参数。 */
  input: RendererDevRouteInput
): string => {
  const serverUrl = input.serverUrl.replace(/\/+$/, '');
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(input.query ?? {})) {
    query.set(key, String(value));
  }
  const queryString = query.toString();
  if (!queryString) {
    return `${serverUrl}/#/${input.windowId}`;
  }
  return `${serverUrl}/?${queryString}#/${input.windowId}?${queryString}`;
};

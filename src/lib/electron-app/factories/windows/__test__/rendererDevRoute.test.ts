import { describe, expect, it } from 'vitest';

import {
  resolveRendererDevServerUrl,
  resolveRendererDevUrl,
} from '../rendererDevRoute';

describe('resolveRendererDevUrl', () => {
  it('保留窗口路由和查询参数，供打包权限 Shell 连接 Renderer HMR', () => {
    expect(
      resolveRendererDevUrl({
        /** 中文：Vite Renderer 开发服务器地址。 */
        serverUrl: 'http://localhost:4927/',
        /** 中文：当前 Electron 窗口的路由标识。 */
        windowId: 'main',
        /** 中文：窗口启动时需要传给 Renderer 的查询参数。 */
        query: { session: 'dev', debug: true },
      })
    ).toBe('http://localhost:4927/?session=dev&debug=true#/main?session=dev&debug=true');
  });

  it('无查询参数时只生成一个标准窗口路由', () => {
    expect(
      resolveRendererDevUrl({
        /** 中文：Vite Renderer 开发服务器地址。 */
        serverUrl: 'http://127.0.0.1:4927',
        /** 中文：当前 Electron 窗口的路由标识。 */
        windowId: 'about',
      })
    ).toBe('http://127.0.0.1:4927/#/about');
  });

  it('优先读取 open --args 传入的地址，并以环境变量作为开发进程回退', () => {
    expect(
      resolveRendererDevServerUrl({
        /** 中文：LaunchServices 传给打包 App 的参数。 */
        argv: [
          '/Applications/面试舱.app/Contents/MacOS/面试舱',
          '--renderer-dev-server-url=http://localhost:4927',
        ],
        /** 中文：测试环境中继承的开发服务器地址。 */
        envValue: 'http://localhost:4000',
      })
    ).toBe('http://localhost:4927');
    expect(
      resolveRendererDevServerUrl({
        /** 中文：没有命令行参数时使用环境变量。 */
        envValue: 'http://localhost:4000',
      })
    ).toBe('http://localhost:4000');
  });
});

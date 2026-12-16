// 只启动并保活 Renderer Vite 服务，供签名 macOS 开发 Shell 连接。
import { createServer } from 'vite';

import { resolveRendererDevServerConfig } from './rendererDevServerConfig';

const closeSignals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];

const main = async (): Promise<void> => {
  const electronViteConfig = await import('../electron.vite.config');
  const rendererConfig = electronViteConfig.default.renderer
    ? resolveRendererDevServerConfig({
        /** 中文：复用 electron.vite.config.ts 的 Renderer 配置。 */
        config: electronViteConfig.default.renderer,
        /** 中文：独立 Vite 服务运行的桌面项目根目录。 */
        projectRoot: process.cwd(),
      })
    : undefined;

  if (!rendererConfig) {
    throw new Error('Renderer Vite config is not defined');
  }

  const server = await createServer(rendererConfig);
  await server.listen();
  server.printUrls();

  let isClosing = false;
  const close = async (): Promise<void> => {
    if (isClosing) {
      return;
    }
    isClosing = true;
    await server.close();
    process.exit(0);
  };

  for (const signal of closeSignals) {
    process.once(signal, () => {
      void close();
    });
  }

  await new Promise<void>(() => {
    // 中文：保持 Renderer 服务存活，直到父启动器或用户发送终止信号。
  });
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'renderer dev server failed'}\n`
  );
  process.exitCode = 1;
});

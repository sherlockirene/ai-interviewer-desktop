// 组装独立 Renderer Vite 服务所需的项目根目录。
import { resolve } from 'node:path';

import type { InlineConfig } from 'vite';

/** 独立 Renderer Vite 服务配置的输入。 */
export type RendererDevServerConfigInput = {
  /** 中文：electron.vite.config.ts 中复用的 Renderer 配置。 */
  config: InlineConfig;
  /** 中文：当前桌面项目的绝对路径。 */
  projectRoot: string;
};

/** 为独立 Renderer 服务补上 index.html 所在的根目录。 */
export const resolveRendererDevServerConfig = ({
  config,
  projectRoot,
}: RendererDevServerConfigInput): InlineConfig => ({
  ...config,
  root: resolve(projectRoot, 'src/renderer'),
  server: {
    ...config.server,
    /** 中文：Electron 固定连接 4927；端口冲突必须失败，禁止静默切换到其他端口。 */
    strictPort: true,
  },
});

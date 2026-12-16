// Renderer-only Vite 服务配置契约测试。
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { resolveRendererDevServerConfig } from '../rendererDevServerConfig';

describe('resolveRendererDevServerConfig', () => {
  it('为独立 Renderer 服务定位 src/renderer 根目录', () => {
    const projectRoot = '/workspace/ai-interviewer';

    const config = resolveRendererDevServerConfig({
      /** 中文：测试时传入的 Renderer Vite 基础配置。 */
      config: {
        server: { port: 4927 },
      },
      /** 中文：待运行桌面项目的绝对路径。 */
      projectRoot,
    });

    expect(config.root).toBe(resolve(projectRoot, 'src/renderer'));
    expect(config.server?.port).toBe(4927);
    expect(config.server?.strictPort).toBe(true);
  });
});

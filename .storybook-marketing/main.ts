// 中文：只构建宣传舞台，禁止公开其他实验和生产验收目录。
import type { StorybookConfig } from '@storybook/react-vite';
import { mergeConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
const config: StorybookConfig = {
  stories: [
    '../src/renderer/experimentalStories/productStage/ProductStage.stories.tsx',
  ],
  addons: [],
  framework: { name: '@storybook/react-vite', options: {} },
  async viteFinal(config_) {
    return mergeConfig(config_, {
      // 中文：宣传 AppRoot 会加载文档 Worker，Worker 需独立解析 tsconfig 路径别名。
      worker: { format: 'es', plugins: () => [tsconfigPaths()] },
      plugins: [tsconfigPaths()],
    });
  },
};
export default config;

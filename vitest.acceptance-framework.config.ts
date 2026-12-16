import tsconfigPaths from 'vite-tsconfig-paths';
// 中文：验收框架测试自动发现；与浏览器场景和普通 Story 初始化完全隔离。
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: [
      'src/renderer/dev/storybook/__test__/**/*.test.{ts,tsx}',
      'src/renderer/app/__storybooks__/acceptance/__test__/**/*.test.{ts,tsx}',
      'scripts/__test__/acceptance*.test.{ts,tsx}',
      'src/renderer/application/runtime/bootstrap/__test__/*Credential*Runtime.test.{ts,tsx}',
    ],
    // 中文：同目录普通 mock 工具不属于生产验收边界，仅运行验收和依赖规则。
    exclude: ['**/ensureStorybookAppMock.test.ts', '**/node_modules/**'],
    setupFiles: ['src/renderer/vitest.setup.ts'],
    environment: 'node',
    fileParallelism: false,
    maxWorkers: 1,
  },
});

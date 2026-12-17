import { defineConfig } from 'vitest/config';
import { DEFERRED_SUBSCRIPTION_TEST_TAG } from './src/renderer/dev/storybook/fullApplicationAcceptanceMatrix';

/** 中文：只运行生产视觉验收入口，禁止复用普通 Story 的装饰器和测试初始化。 */
export default defineConfig(async () => {
  const [{ storybookTest }, { default: react }, { default: tsconfigPaths }] =
    await Promise.all([
      import('@storybook/addon-vitest/vitest-plugin'),
      import('@vitejs/plugin-react'),
      import('vite-tsconfig-paths'),
    ]);
  return {
    define: {
      'import.meta.env.ACCEPTANCE_MODE': JSON.stringify(
        process.env.ACCEPTANCE_MODE || 'dark'
      ),
    },
    plugins: [
      react(),
      tsconfigPaths(),
      storybookTest({
        configDir: '.storybook-acceptance',
        tags: { skip: [DEFERRED_SUBSCRIPTION_TEST_TAG] },
      }),
    ],
    test: {
      fileParallelism: false,
      maxWorkers: 1,
      testTimeout: 30000,
      browser: {
        enabled: true,
        headless: true,
        provider: 'playwright',
        /** 中文：使用本机 Chrome；不同平台可通过环境变量选择已安装的浏览器通道。 */
        instances: [
          {
            browser: 'chromium',
            launch: {
              // Storybook 模拟点击没有用户激活；仅无头验收明确允许媒体启动。
              args: ['--autoplay-policy=no-user-gesture-required'],
              channel: process.env.ACCEPTANCE_BROWSER_CHANNEL || 'chrome',
            },
          },
        ],
      },
      setupFiles: ['.storybook-acceptance/vitest.setup.ts'],
    },
    optimizeDeps: {
      include: ['mammoth', 'pdfjs-dist/legacy/build/pdf.mjs'],
    },
  };
});

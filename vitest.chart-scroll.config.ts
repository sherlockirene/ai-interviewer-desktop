// 真实 Chromium 滚动回归：验证暂停、继续与反向滚动的显现进度。
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const [{ storybookTest }, { default: react }, { default: tsconfigPaths }] =
    await Promise.all([
      import('@storybook/addon-vitest/vitest-plugin'),
      import('@vitejs/plugin-react'),
      import('vite-tsconfig-paths'),
    ]);
  return {
    optimizeDeps: { include: ['@storybook/react-vite'] },
    plugins: [
      react(),
      tsconfigPaths(),
      storybookTest({
        configDir: process.env.CHART_STORYBOOK_CONFIG || '.storybook',
      }),
    ],
    test: {
      fileParallelism: false,
      maxWorkers: 1,
      browser: {
        enabled: true,
        headless: true,
        provider: 'playwright',
        instances: [
          {
            browser: 'chromium',
            launch: {
              channel: process.env.ACCEPTANCE_BROWSER_CHANNEL || 'chrome',
              args:
                process.env.CHART_REDUCED_MOTION === 'true'
                  ? ['--force-prefers-reduced-motion']
                  : [],
            },
          },
        ],
      },
      setupFiles: ['src/storybook/chartScroll.vitest.setup.ts'],
    },
  };
});

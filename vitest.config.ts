import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const dirname =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig(async () => {
  const { default: tsconfigPaths } = await import('vite-tsconfig-paths');
  const alias = {
    shared: path.resolve(dirname, 'src/shared'),
    lib: path.resolve(dirname, 'src/lib'),
    renderer: path.resolve(dirname, 'src/renderer'),
  };

  const projects: any[] = [
    {
      extends: true,
      plugins: [tsconfigPaths()],
      resolve: { alias },
      test: {
        name: 'unit',
        environment: 'node',
        include: [
          'src/**/*.test.ts',
          'src/**/*.test.tsx',
          'scripts/**/*.test.ts',
        ],
        exclude: ['**/.worktrees/**', '**/node_modules/**'],
        setupFiles: ['src/renderer/vitest.setup.ts'],
      },
    },
  ];

  if (process.env.STORYBOOK_TESTS === 'true') {
    const [{ storybookTest }, { default: react }, { default: tailwindcss }] =
      await Promise.all([
        import('@storybook/addon-vitest/vitest-plugin'),
        import('@vitejs/plugin-react'),
        import('@tailwindcss/vite'),
      ]);

    projects.push({
      extends: true,
      root: dirname,
      plugins: [
        // The plugin will run tests for the stories defined in your Storybook config
        // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
        react(),
        tailwindcss(),
        tsconfigPaths(),
        storybookTest({ configDir: '.storybook' }),
      ],
      resolve: { alias },
      test: {
        name: 'storybook',
        browser: {
          enabled: true,
          headless: true,
          provider: 'playwright',
          instances: [{ browser: 'chromium' }],
        },
        setupFiles: ['src/storybook/vitest.setup.ts'],
      },
    });
  }

  return {
    plugins: [tsconfigPaths()],
    resolve: { alias },
    projects,
    test: {
      include: [
        'src/**/*.test.ts',
        'src/**/*.test.tsx',
        'scripts/**/*.test.ts',
      ],
      setupFiles: ['src/renderer/vitest.setup.ts'],
      exclude: ['**/.worktrees/**', '**/node_modules/**'],
      coverage: {
        provider: 'v8',
        lines: 70,
        statements: 70,
        functions: 70,
        branches: 60,
        include: [
          'src/renderer/application/**',
          'src/renderer/facade/**',
          'src/lib/**',
          'src/shared/**',
        ],
        exclude: [
          '**/node_modules/**',
          '**/dist/**',
          '**/.storybook/**',
          '**/__storybooks__/**',
          '**/*.stories.*',
          '**/output.tailwind.css',
          '**/*.d.ts',
          '**/types.ts',
          '**/*Types.ts',
          '**/*types.ts',
          '**/electron-router-dom.ts',
          'src/lib/ai/AiProvider.ts',
          'src/lib/audio/capture/AudioInput.ts',
          'src/lib/audio/recording/AudioFileWriter.ts',
          'src/lib/ai/AiProvider.ts',
          'src/lib/ocr/providers/TesseractOcrProvider.ts',
          'src/lib/logger/Logger.ts',
          'src/lib/memory/EmbeddingProvider.ts',
          'src/lib/memory/VectorStore.ts',
          'src/renderer/facade/SettingsFacade.ts',
          'src/shared/appError.ts',
          'src/shared/constants.ts',
          'src/shared/utils.ts',
          'src/renderer/components/**',
          'src/renderer/screens/**',
          'src/renderer/dev/**',
          'src/main/**',
          'src/preload/**',
          'src/lib/electron-app/**',
        ],
      },
    },
  };
});

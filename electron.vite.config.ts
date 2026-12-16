import { readFileSync } from 'node:fs';
import { dirname, normalize, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { codeInspectorPlugin } from 'code-inspector-plugin';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import { loadEnv } from 'vite';
import { describeDevApi } from './scripts/devApiTarget';
import { documentParserAssets } from './scripts/documentParserAssets';
import { createWindowsReleaseBuildEnvironment } from './scripts/windowsReleaseBuild';
import { createWindowsTestBuildEnvironment } from './scripts/windowsTestBuild';
import { resolveAuthApiBaseUrl } from './src/preload/auth/authConfig';

const isWindowsTestBuild = process.env.BUILD_CHANNEL === 'windows-test';
if (isWindowsTestBuild) {
  Object.assign(process.env, createWindowsTestBuildEnvironment(process.env));
}
const isWindowsReleaseBuild = process.env.BUILD_CHANNEL === 'windows-release';
if (isWindowsReleaseBuild) {
  Object.assign(process.env, createWindowsReleaseBuildEnvironment(process.env));
}

// Keep release credentials separate from local development settings.
// CI sets these via GitHub Secrets — process.env takes precedence.
// Renderer-only 启动器不经过 electron-vite CLI，使用 NODE_ENV 保持开发配置。
const isDev =
  process.argv.includes('dev') ||
  process.env.NODE_ENV === 'development' ||
  process.env.PRELOAD_NODE_ENV === 'development';
// Keep preload's development-only branches statically removable in production builds.
const preloadNodeEnv =
  process.env.PRELOAD_NODE_ENV ??
  process.env.NODE_ENV ??
  (isDev ? 'development' : 'production');
if (!isDev && !isWindowsTestBuild && !isWindowsReleaseBuild) {
  try {
    for (const line of readFileSync(resolve('.env.release'), 'utf-8').split(
      '\n'
    )) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (val && process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    /* .env.release absent (CI or first run) — rely on process.env */
  }
}

// 开发者可在本机覆盖地址，显式命令行配置和 Windows 专用通道优先。
const localDevApi =
  isDev && !isWindowsTestBuild && !isWindowsReleaseBuild
    ? loadEnv('development', process.cwd(), 'API_BASE_URL').API_BASE_URL
    : undefined;

const apiBaseUrl = localDevApi?.trim() || resolveAuthApiBaseUrl();
const devApiInfo =
  isDev && !isWindowsTestBuild && !isWindowsReleaseBuild
    ? describeDevApi(apiBaseUrl)
    : null;
if (devApiInfo) process.stdout.write(`[面试舱 API] ${devApiInfo.message}\n`);

import reactPlugin from '@vitejs/plugin-react';
import injectProcessEnvPlugin from 'rollup-plugin-inject-process-env';
import tsconfigPathsPlugin from 'vite-tsconfig-paths';

import { main, resources } from './package.json';
import { settings } from './src/lib/electron-router-dom';

const [nodeModules, devFolder] = normalize(dirname(main)).split(/\/|\\/g);
const devPath = [nodeModules, devFolder].join('/');

const tsconfigPaths = tsconfigPathsPlugin({
  projects: [resolve('tsconfig.json')],
});

export default defineConfig({
  main: {
    define: { __DEV_API_INFO__: JSON.stringify(devApiInfo) },
    plugins: [
      tsconfigPaths,
      externalizeDepsPlugin({
        exclude: ['electron-context-menu'],
      }),
    ],

    build: {
      rollupOptions: {
        plugins: [
          injectProcessEnvPlugin({
            APPLE_SIGNING_MODE: process.env.APPLE_SIGNING_MODE ?? 'ad-hoc',
            ELECTRON_UPDATE_PROVIDER:
              process.env.ELECTRON_UPDATE_PROVIDER ?? 'github',
            ELECTRON_UPDATE_BASE_URL:
              process.env.ELECTRON_UPDATE_BASE_URL ?? '',
          }),
        ],

        input: {
          index: resolve('src/main/index.ts'),
          localSttWorker: resolve('src/main/stt/sherpaOnnxUtilityEntry.ts'),
          localTtsWorker: resolve('src/main/tts/ttsUtilityEntry.ts'),
          localOcrWorker: resolve('src/main/ocr/localOcrUtilityEntry.ts'),
        },

        output: {
          dir: resolve(devPath, 'main'),
        },
      },
    },
  },

  preload: {
    define: {
      'process.env.NODE_ENV': JSON.stringify(preloadNodeEnv),
      'process.env.ENABLE_DEV_STT_MOCK': JSON.stringify(
        process.env.ENABLE_DEV_STT_MOCK ?? ''
      ),
      'process.env.API_BASE_URL': JSON.stringify(apiBaseUrl),
    },

    plugins: [tsconfigPaths, externalizeDepsPlugin()],

    build: {
      outDir: resolve(devPath, 'preload'),
      rollupOptions: {
        input: {
          index: resolve('src/preload/index.ts'),
          regionSelection: resolve(
            'src/preload/screenshot/regionSelectionPreload.ts'
          ),
        },
      },
    },
  },

  renderer: {
    define: {
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV),
      'process.env.ENABLE_DEV_STT_MOCK': JSON.stringify(
        process.env.ENABLE_DEV_STT_MOCK ?? ''
      ),
      'process.env.DEV_ONLY_TEST': JSON.stringify(process.env.DEV_ONLY_TEST),
      'process.platform': JSON.stringify(process.platform),
    },

    // 中文：预构建文件解析依赖，避免首次拖入文件时 Vite 重载渲染页。
    optimizeDeps: {
      include: ['mammoth', 'pdfjs-dist/legacy/build/pdf.mjs'],
    },

    server: {
      port: settings.port,
      // Disable HMR in E2E test mode to prevent WebSocket spam
      hmr: process.env.E2E_TEST === 'true' ? false : {},
    },

    plugins: [
      tsconfigPaths,
      documentParserAssets(),
      tailwindcss(),
      reactPlugin(),

      codeInspectorPlugin({
        bundler: 'vite',
        hotKeys: ['altKey'],
        hideConsole: true,
      }),
    ],

    publicDir: resolve(resources, 'public'),

    // 中文：解析线程使用本地 ES 模块，独立继承共享层路径解析能力。
    worker: {
      format: 'es',
      plugins: () => [
        tsconfigPathsPlugin({ projects: [resolve('tsconfig.json')] }),
      ],
    },

    build: {
      outDir: resolve(devPath, 'renderer'),

      rollupOptions: {
        plugins: [
          injectProcessEnvPlugin({
            NODE_ENV: 'production',
            platform: process.platform,
          }),
        ],

        input: {
          index: resolve('src/renderer/index.html'),
          regionSelection: resolve('src/renderer/regionSelection.html'),
        },

        output: {
          dir: resolve(devPath, 'renderer'),
        },
      },
    },
  },
});

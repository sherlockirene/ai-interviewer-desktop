import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Arch } from 'electron-builder';
import type { Configuration } from 'electron-builder';
import { LOCAL_MODEL_RUNTIME_RESOURCES } from './scripts/localModelPackaging';
import { verifyLocalModelRuntimeResources } from './src/main/localModels/verifyRuntimeResources';

import {
  author as _author,
  description,
  displayName,
  main,
  name,
  resources,
  version,
} from './package.json';

// Load .env.release for release builds (CI sets env vars via Secrets).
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

import { resolveMacAppIdentifier } from './scripts/macAppIdentity';
import { normalizeMacReleaseArch } from './scripts/releaseArchitecture';
import { verifyMacSpeechNativePackage } from './scripts/verify-mac-speech-native-package';
import { embedAppUpdateBundleConfig } from './src/lib/electron-app/release/utils/appUpdateBundleConfig';
import { getDevFolder } from './src/lib/electron-app/release/utils/path';

const author = _author?.name ?? _author;
const currentYear = new Date().getFullYear();
const appId = resolveMacAppIdentifier({
  /** 中文：复用 package.json 的应用名称生成 Bundle ID。 */
  packageName: name,
  /** 中文：复用 package.json 的作者名称生成 Bundle ID。 */
  authorName: author,
});

const artifactName = [`${name}-v${version}`, '-${os}-${arch}.${ext}'].join('');

export default {
  appId,
  productName: process.env.PRODUCT_NAME_OVERRIDE || displayName,
  copyright: `Copyright © ${currentYear} — 面试舱`,

  directories: {
    app: getDevFolder(main),
    output: `dist/v${version}`,
  },

  // 中文：应用目录位于根 node_modules 下，默认重建器会扫描开发依赖中的悬空链接。
  // 中文：legacy 仍按生产依赖树重建原生模块，避免将根目录无关的可选开发依赖纳入扫描。
  nativeRebuilder: 'legacy',

  extraResources: [
    { from: 'EULA.md', to: 'EULA.md' },
    ...LOCAL_MODEL_RUNTIME_RESOURCES,
    {
      from: 'native-build/electron/mac-speech',
      to: 'native-build/electron/mac-speech',
      filter: ['macSpeechNative.node', 'meta.json'],
    },
    {
      from: 'resources/qdrant',
      to: 'qdrant',
      filter: ['qdrant'],
    },
  ],

  publish: undefined,

  afterPack: async context => {
    verifyLocalModelRuntimeResources(
      resolve(
        context.appOutDir,
        context.electronPlatformName === 'darwin'
          ? `${context.packager.appInfo.productFilename}.app/Contents/Resources`
          : 'resources'
      ),
      `${context.electronPlatformName === 'win32' ? 'win' : context.electronPlatformName}-${Arch[context.arch]}`
    );

    await embedAppUpdateBundleConfig({
      appOutDir: context.appOutDir,
      productFilename: context.packager.appInfo.productFilename,
      packageName: name,
      provider:
        process.env.ELECTRON_UPDATE_PROVIDER === 'generic'
          ? 'generic'
          : 'github',
      updateBaseUrl: process.env.ELECTRON_UPDATE_BASE_URL,
      arch: normalizeMacReleaseArch(process.arch),
    });
  },

  afterSign: async context => {
    if (process.env.CSC_IDENTITY_AUTO_DISCOVERY !== 'true') return;
    verifyMacSpeechNativePackage({
      appPath: resolve(
        context.appOutDir,
        `${context.packager.appInfo.productFilename}.app`
      ),
      expectedArch: normalizeMacReleaseArch(process.arch),
    });
  },

  mac: {
    artifactName,
    icon: `${resources}/build/icons/icon.icns`,
    category: 'public.app-category.utilities',
    target: ['zip', 'dmg', 'dir'],
    extendInfo: {
      NSSpeechRecognitionUsageDescription:
        'Enable speech recognition for live interview transcription.',
      NSMicrophoneUsageDescription:
        'Enable microphone access for live interview transcription.',
      /** 中文：声明 macOS 桌面系统音频采集用途，避免权限已授权但音频流无效。 */
      NSAudioCaptureUsageDescription:
        'Enable system audio capture for live interview transcription.',
      NSScreenCaptureUsageDescription:
        'Enable screen capture for interview question screenshots.',
    },
  },

  linux: {
    artifactName,
    icon: `${resources}/build/icons/icon.png`,
    category: 'Utilities',
    synopsis: description,
    target: ['AppImage', 'deb', 'pacman', 'freebsd', 'rpm'],
  },

  win: {
    artifactName,
    icon: `${resources}/build/icons/icon.ico`,
    extraResources: [
      {
        from: `${resources}/build/icons/icon.ico`,
        to: 'windows-titlebar-icon.ico',
      },
    ],
    target: ['zip', 'portable'],
  },
} satisfies Configuration;

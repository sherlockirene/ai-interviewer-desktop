#!/usr/bin/env node

/**
 * auto-native.mjs
 *
 * 自动分析 better-sqlite3 Native 构建状态，
 * 并按环境生成或链接目标 ABI 的 native 模块。
 *
 * 用法：
 *   node auto-native.mjs node        // build/link system native
 *   node auto-native.mjs electron    // build/link electron native
 *   node auto-native.mjs auto        // auto detect (默认)
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const mode = process.argv[2] || 'auto';
const projectRoot = process.cwd();
const require = createRequire(import.meta.url);

// native build cache location
const buildRoot = path.join(projectRoot, 'native-build');

const sqlitePkgRelPath = 'better-sqlite3';
const nativeDirs = {
  node: path.join(buildRoot, 'node'),
  electron: path.join(buildRoot, 'electron'),
};
const macSpeechAddonDir = path.join(
  projectRoot,
  'src/main/stt/native/macos-addon'
);
const macSpeechBinaryName = 'macSpeechNative.node';

const META_FILE = 'meta.json';

function log(...args) {
  console.log('[native-auto]', ...args);
}

function runCmd(cmd) {
  log(cmd);
  execSync(cmd, { stdio: 'inherit' });
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// 获取 pnpm better-sqlite3 实际路径
function getPnpmModuleDir() {
  const pnpmModules = path.join(projectRoot, 'node_modules', '.pnpm');
  const pkgGlob = `${sqlitePkgRelPath}@`;
  // 找到第一个包含 better-sqlite3 的路径
  const dirs = fs.readdirSync(pnpmModules).filter(d => d.startsWith(pkgGlob));
  if (dirs.length === 0) {
    throw new Error('无法找到 pnpm better-sqlite3 包路径');
  }
  return path.join(pnpmModules, dirs[0], 'node_modules', sqlitePkgRelPath);
}

const moduleDir = getPnpmModuleDir();
log('Found better-sqlite3 at', moduleDir);

function getMetaPath(target) {
  return path.join(nativeDirs[target], META_FILE);
}

function readMeta(target) {
  const metaPath = getMetaPath(target);
  if (!fs.existsSync(metaPath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch {
    return null;
  }
}

function writeMeta(target, meta) {
  ensureDir(nativeDirs[target]);
  fs.writeFileSync(getMetaPath(target), JSON.stringify(meta, null, 2), 'utf8');
}

function getNodeRuntimeInfo() {
  return {
    runtime: 'node',
    version: process.versions.node,
    abi: process.versions.modules,
    platform: process.platform,
    arch: process.arch,
  };
}

function getElectronRuntimeInfo() {
  const electronPkgPath = path.join(
    projectRoot,
    'node_modules',
    'electron',
    'package.json'
  );
  if (!fs.existsSync(electronPkgPath)) {
    throw new Error(
      '未找到 electron/package.json，无法判断 Electron 运行时版本'
    );
  }

  const electronPkg = JSON.parse(fs.readFileSync(electronPkgPath, 'utf8'));
  const version = electronPkg.version;
  let abi = null;

  try {
    const nodeAbi = require('node-abi');
    abi = nodeAbi.getAbi(version, 'electron');
  } catch {
    log(
      'node-abi 不可用，将仅按 Electron 版本判断缓存是否失效（建议安装 node-abi 以提升准确性）'
    );
  }

  return {
    runtime: 'electron',
    version,
    abi,
    platform: process.platform,
    arch: process.arch,
  };
}

function getExpectedRuntimeInfo(target) {
  if (target === 'node') {
    return getNodeRuntimeInfo();
  }
  return getElectronRuntimeInfo();
}

function copyBuildToCache(target) {
  const source = path.join(moduleDir, 'build');
  const dest = path.join(nativeDirs[target], 'build');
  if (!fs.existsSync(source)) {
    throw new Error(`未找到 native build 输出目录: ${source}`);
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(source, dest, { recursive: true, force: true });
}

function buildForNode() {
  ensureDir(nativeDirs.node);
  log('Building native for SYSTEM Node...');
  runCmd(`npx node-gyp rebuild --directory ${moduleDir}`);
  copyBuildToCache('node');
  writeMeta('node', {
    builtAt: new Date().toISOString(),
    ...getNodeRuntimeInfo(),
  });
}

function buildForElectron() {
  ensureDir(nativeDirs.electron);
  log('Building native for ELECTRON...');
  runCmd(
    `pnpm exec electron-rebuild -f -w better-sqlite3 --module-dir ${projectRoot}`
  );
  copyBuildToCache('electron');
  writeMeta('electron', {
    builtAt: new Date().toISOString(),
    ...getElectronRuntimeInfo(),
  });
}

function linkNative(target) {
  const targetDir = nativeDirs[target];
  if (!fs.existsSync(targetDir)) {
    throw new Error(`native 目录不存在: ${targetDir}`);
  }
  const dest = path.join(moduleDir, 'build');
  if (fs.existsSync(dest)) {
    fs.rmSync(dest, { recursive: true, force: true });
  }
  log(`Link build folder from ${target} native`);
  fs.symlinkSync(`${targetDir}/build`, dest, 'junction');
}

function ensureBuilt(target) {
  const dir = nativeDirs[target];
  const marker = path.join(dir, 'build');
  const expected = getExpectedRuntimeInfo(target);
  const meta = readMeta(target);

  const needsBuild =
    !fs.existsSync(marker) ||
    !meta ||
    meta.runtime !== expected.runtime ||
    meta.platform !== expected.platform ||
    meta.arch !== expected.arch ||
    (expected.abi !== null && meta.abi !== expected.abi) ||
    meta.version !== expected.version;

  if (needsBuild) {
    log(`${target} native not built, start building...`);
    if (meta) {
      log(
        `native cache mismatch, expected runtime=${expected.runtime} version=${expected.version} abi=${expected.abi}, got runtime=${meta.runtime} version=${meta.version} abi=${meta.abi}`
      );
    }
    if (target === 'node') buildForNode();
    if (target === 'electron') buildForElectron();
  } else {
    log(
      `${target} native already built (runtime=${meta.runtime}, version=${meta.version}, abi=${meta.abi})`
    );
  }
}

function getMacSpeechCacheDir(target) {
  return path.join(nativeDirs[target], 'mac-speech');
}

function getMacSpeechSourceMtime() {
  const sourcePaths = [
    path.join(macSpeechAddonDir, 'binding.gyp'),
    path.join(macSpeechAddonDir, 'src'),
    path.join(macSpeechAddonDir, 'swift'),
    path.join(macSpeechAddonDir, 'scripts'),
  ];
  let latest = 0;
  const visit = entryPath => {
    const stat = fs.statSync(entryPath);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(entryPath)) {
        visit(path.join(entryPath, child));
      }
      return;
    }
    latest = Math.max(latest, stat.mtimeMs);
  };
  for (const sourcePath of sourcePaths) {
    visit(sourcePath);
  }
  return latest;
}

function buildMacSpeechNative(target, runtimeInfo) {
  const targetArgs =
    target === 'electron'
      ? ` --target=${runtimeInfo.version} --dist-url=https://electronjs.org/headers`
      : '';
  runCmd(
    `pnpm exec node-gyp rebuild --directory ${macSpeechAddonDir} --arch=${runtimeInfo.arch}${targetArgs}`
  );
  const source = path.join(
    macSpeechAddonDir,
    'build',
    'Release',
    macSpeechBinaryName
  );
  if (!fs.existsSync(source)) {
    throw new Error(`未找到 macOS Speech 原生模块: ${source}`);
  }
  const cacheDir = getMacSpeechCacheDir(target);
  ensureDir(cacheDir);
  fs.copyFileSync(source, path.join(cacheDir, macSpeechBinaryName));
  fs.writeFileSync(
    path.join(cacheDir, META_FILE),
    JSON.stringify(
      {
        builtAt: new Date().toISOString(),
        nativeApiVersion: '6',
        sourceMtime: getMacSpeechSourceMtime(),
        ...runtimeInfo,
      },
      null,
      2
    ),
    'utf8'
  );
}

function ensureMacSpeechNativeBuilt(target) {
  if (process.platform !== 'darwin') {
    return;
  }
  const runtimeInfo = getExpectedRuntimeInfo(target);
  const cacheDir = getMacSpeechCacheDir(target);
  const binaryPath = path.join(cacheDir, macSpeechBinaryName);
  const metaPath = path.join(cacheDir, META_FILE);
  let meta = null;
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch {
    meta = null;
  }
  const needsBuild =
    !fs.existsSync(binaryPath) ||
    !meta ||
    meta.nativeApiVersion !== '6' ||
    meta.runtime !== runtimeInfo.runtime ||
    meta.version !== runtimeInfo.version ||
    meta.arch !== runtimeInfo.arch ||
    meta.sourceMtime !== getMacSpeechSourceMtime();
  if (needsBuild) {
    log(`Building macSpeechNative for ${target}...`);
    buildMacSpeechNative(target, runtimeInfo);
  } else {
    log(`macSpeechNative ${target} cache is ready`);
  }
}

let targetEnv = mode;

if (mode === 'auto') {
  const isElectron =
    !!process.env.ELECTRON_RUN_AS_NODE ||
    !!process.env.ELECTRON_NO_ATTACH_CONSOLE ||
    !!process.env.ELECTRON_ENABLE_LOGGING;

  targetEnv = isElectron ? 'electron' : 'node';
}

log('Target native env:', targetEnv);
ensureBuilt(targetEnv);
linkNative(targetEnv);
ensureMacSpeechNativeBuilt(targetEnv);

log('🍺 Native linking done for', targetEnv);

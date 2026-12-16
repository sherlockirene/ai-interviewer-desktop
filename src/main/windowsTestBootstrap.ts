// 此模块必须作为主进程第一项 import，在其他模块副作用前隔离测试存储。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import { initializeWindowsTestRuntime } from './windowsTestRuntime';

const readMetadata = (): unknown => {
  if (!app.isPackaged || process.platform !== 'win32') return null;
  const manifest = JSON.parse(
    readFileSync(join(app.getAppPath(), 'package.json'), 'utf8')
  );
  if (manifest.releaseChannel !== 'windows-test') return null;
  // 测试身份存在但元数据缺失时停止启动，不降级到正式存储。
  return JSON.parse(
    readFileSync(join(process.resourcesPath, 'windows-test-build.json'), 'utf8')
  );
};

export const windowsTestMetadata = initializeWindowsTestRuntime(
  app,
  readMetadata(),
  process.platform,
  process.arch
);

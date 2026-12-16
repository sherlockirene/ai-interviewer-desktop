// 只读取正式 Windows 包中的公开元数据；测试渠道与 Mac 不受影响。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import { initializeWindowsReleaseRuntime } from './windowsReleaseRuntime';

const readMetadata = (): unknown => {
  if (!app.isPackaged || process.platform !== 'win32') return null;
  const manifest = JSON.parse(
    readFileSync(join(app.getAppPath(), 'package.json'), 'utf8')
  );
  if (manifest.releaseChannel !== 'windows-release') return null;
  const metadata = JSON.parse(
    readFileSync(
      join(process.resourcesPath, 'windows-release-build.json'),
      'utf8'
    )
  );
  if (manifest.version !== metadata.version)
    throw new Error('windows_release_version_mismatch');
  return metadata;
};

const metadata = readMetadata();
const windowsNativeSmokeDirectory =
  metadata && process.argv.includes('--windows-native-smoke')
    ? process.env.WINDOWS_RELEASE_SMOKE_USER_DATA
    : undefined;
if (
  metadata &&
  process.argv.includes('--windows-native-smoke') &&
  !windowsNativeSmokeDirectory
) {
  throw new Error('windows_smoke_directory_required');
}
export const windowsReleaseMetadata = initializeWindowsReleaseRuntime(
  app,
  metadata,
  process.platform,
  process.arch,
  windowsNativeSmokeDirectory
);

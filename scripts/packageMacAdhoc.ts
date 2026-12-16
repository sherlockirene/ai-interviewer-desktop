// Runs the native-architecture macOS ad-hoc packaging stages safely.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { resolveMacAppIdentifier } from './macAppIdentity';
import { resolveMacCodeSigningPlan } from './macCodeSigning';
import {
  getElectronBuilderArchFlag,
  getMacAppOutDir,
  isRosettaReleaseRuntime,
  normalizeMacReleaseArch,
} from './releaseArchitecture';
import { verifyMacSpeechNativePackage } from './verify-mac-speech-native-package';

type PackageStage = 'app' | 'resign' | 'artifacts';

const readHardwareArch = (): 'arm64' | 'x64' => {
  const unameArch = execFileSync('uname', ['-m'], { encoding: 'utf8' }).trim();
  return normalizeMacReleaseArch(unameArch === 'x86_64' ? 'x64' : unameArch);
};

const isTranslated = (): boolean => {
  try {
    return (
      execFileSync('sysctl', ['-in', 'sysctl.proc_translated'], {
        encoding: 'utf8',
      }).trim() === '1'
    );
  } catch {
    return false;
  }
};

const run = (command: string, args: string[]): void => {
  process.stdout.write(`[release:mac] ${command} ${args.join(' ')}\n`);
  execFileSync(command, args, { stdio: 'inherit' });
};

const stage = process.argv[2] as PackageStage | undefined;
if (!stage || !['app', 'resign', 'artifacts'].includes(stage)) {
  throw new Error('package stage must be app, resign, or artifacts');
}

const runtimeArch = normalizeMacReleaseArch(process.arch);
const hardwareArch = readHardwareArch();
if (isRosettaReleaseRuntime(hardwareArch, runtimeArch, isTranslated())) {
  throw new Error(
    'release is running under Rosetta; use an arm64 Node runtime on Apple Silicon'
  );
}
if (runtimeArch !== hardwareArch) {
  throw new Error(
    `release runtime architecture ${runtimeArch} does not match hardware ${hardwareArch}`
  );
}

const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
  /** 中文：用于解析当前打包输出目录的版本号。 */
  version: string;
  /** 中文：用于生成与 electron-builder 一致的 Bundle ID。 */
  name: string;
  /** 中文：用于生成与 electron-builder 一致的 Bundle ID。 */
  author: string | { name: string };
};
const appPath = getMacAppOutDir(packageJson.version, runtimeArch);
const archFlag = getElectronBuilderArchFlag(runtimeArch);
const signingPlan = resolveMacCodeSigningPlan({
  /** 中文：与 electron-builder 配置保持一致的主应用 Bundle ID。 */
  appIdentifier: resolveMacAppIdentifier({
    /** 中文：读取 package.json 的应用名称。 */
    packageName: packageJson.name,
    /** 中文：读取 package.json 的作者名称。 */
    authorName:
      typeof packageJson.author === 'string'
        ? packageJson.author
        : packageJson.author.name,
  }),
  /** 中文：正式签名身份由发布环境注入，本地没有时使用 ad-hoc。 */
  signingIdentity: process.env.MACOS_SIGNING_IDENTITY,
  /** 中文：仅 dev:macos-stt 设置，避免发布 ad-hoc 行为被改变。 */
  useStableAdhoc: process.env.MACOS_STABLE_ADHOC_SIGNING === '1',
});

if (stage === 'app') {
  run('pnpm', [
    'exec',
    'electron-builder',
    '--mac',
    'dir',
    archFlag,
    '--publish',
    'never',
  ]);
} else if (stage === 'resign') {
  process.stdout.write(`[release:mac] signing mode ${signingPlan.mode}\n`);
  const speechNativeBinaryPath = resolve(
    appPath,
    'Contents/Resources/native-build/electron/mac-speech/macSpeechNative.node'
  );
  run('codesign', [...signingPlan.nativeSignArgs, speechNativeBinaryPath]);
  run('codesign', [...signingPlan.deepSignArgs, appPath]);
  if (signingPlan.finalSignArgs.length > 0) {
    run('codesign', [...signingPlan.finalSignArgs, appPath]);
  }
  run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath]);
  verifyMacSpeechNativePackage({ appPath, expectedArch: runtimeArch });
} else {
  run('pnpm', [
    'exec',
    'electron-builder',
    '--prepackaged',
    appPath,
    '--mac',
    'zip',
    'dmg',
    archFlag,
    '--publish',
    'never',
  ]);
}

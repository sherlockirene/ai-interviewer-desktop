import { spawnSync } from 'node:child_process';
// 验证 macOS 发布包内 Speech 原生模块的结构、架构和签名身份。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** 发布门禁的可替换系统依赖，单元测试不执行真实签名命令。 */
export interface MacSpeechPackageVerificationDeps {
  exists: (path: string) => boolean;
  containsLegacyHelper: (appPath: string) => boolean;
  readUsageDescriptions: (appPath: string) => {
    microphone: boolean;
    speech: boolean;
  };
  readBinaryArch: (binaryPath: string) => string;
  readTeamIdentifier: (path: string) => string;
}

export interface MacSpeechPackageVerificationInput {
  appPath: string;
  expectedArch: 'arm64' | 'x64';
  deps?: MacSpeechPackageVerificationDeps;
}

const run = (command: string, args: string[]): string => {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${command} failed: ${result.stderr.trim()}`);
  }
  return `${result.stdout}${result.stderr}`;
};

const walkContains = (root: string, pattern: RegExp): boolean => {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (pattern.test(entry.name)) {
      return true;
    }
    if (entry.isDirectory() && walkContains(path, pattern)) {
      return true;
    }
  }
  return false;
};

const defaultDeps: MacSpeechPackageVerificationDeps = {
  exists: existsSync,
  containsLegacyHelper: appPath =>
    walkContains(appPath, /SpeechSttHelper|speech-stt-helper/),
  readUsageDescriptions: appPath => {
    const info = readFileSync(join(appPath, 'Contents/Info.plist'), 'utf8');
    return {
      microphone: info.includes('NSMicrophoneUsageDescription'),
      speech: info.includes('NSSpeechRecognitionUsageDescription'),
    };
  },
  readBinaryArch: binaryPath => run('file', [binaryPath]),
  readTeamIdentifier: path => {
    const output = run('codesign', ['-dv', '--verbose=4', path]);
    return output.match(/TeamIdentifier=([^\n]+)/)?.[1]?.trim() ?? 'not set';
  },
};

/** 验证原生模块存在、无旧 Helper、用途描述完整且签名身份一致。 */
export const verifyMacSpeechNativePackage = (
  input: MacSpeechPackageVerificationInput
): void => {
  const deps = input.deps ?? defaultDeps;
  const binaryPath = join(
    input.appPath,
    'Contents/Resources/native-build/electron/mac-speech/macSpeechNative.node'
  );
  if (!deps.exists(binaryPath)) {
    throw new Error(`missing macSpeechNative.node: ${binaryPath}`);
  }
  if (deps.containsLegacyHelper(input.appPath)) {
    throw new Error('package contains legacy helper artifact');
  }
  const usage = deps.readUsageDescriptions(input.appPath);
  if (!usage.microphone || !usage.speech) {
    throw new Error('missing microphone or speech usage descriptions');
  }
  const actualArch = deps.readBinaryArch(binaryPath);
  const expectedToken = input.expectedArch === 'x64' ? 'x86_64' : 'arm64';
  if (!actualArch.includes(expectedToken)) {
    throw new Error(
      `native architecture mismatch: expected=${expectedToken}, actual=${actualArch}`
    );
  }
  const appTeam = deps.readTeamIdentifier(input.appPath);
  const nativeTeam = deps.readTeamIdentifier(binaryPath);
  if (appTeam !== nativeTeam) {
    throw new Error(
      `native Team ID mismatch: app=${appTeam}, native=${nativeTeam}`
    );
  }
};

/** 解析直接调用或 pnpm `--` 转发后的门禁参数。 */
export const parseMacSpeechVerificationArgs = (
  rawArgs: string[]
): MacSpeechPackageVerificationInput => {
  const args = rawArgs[0] === '--' ? rawArgs.slice(1) : rawArgs;
  const [appPath, arch] = args;
  if (!appPath || (arch !== 'arm64' && arch !== 'x64')) {
    throw new Error(
      'usage: verify-mac-speech-native-package.ts <app> <arm64|x64>'
    );
  }
  return { appPath, expectedArch: arch };
};

if (process.argv[1]?.endsWith('verify-mac-speech-native-package.ts')) {
  verifyMacSpeechNativePackage(
    parseMacSpeechVerificationArgs(process.argv.slice(2))
  );
}

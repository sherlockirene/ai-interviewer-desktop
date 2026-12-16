// 完整签名 macOS 开发应用的启动计划测试。
import { describe, expect, it } from 'vitest';

import {
  buildPackagedDevOpenEnv,
  findConflictingAppPaths,
  findRunningAppPaths,
  resolvePackagedDevPlan,
} from '../packagedDevPlan';

describe('resolvePackagedDevPlan', () => {
  it('passes isolated environment through macOS open without exposing remote secrets', () => {
    expect(buildPackagedDevOpenEnv({ INTERVIEWER_DEV_PROFILE: '1', INTERVIEWER_DEV_LOCAL_QDRANT: '1' })).toEqual([
      '--env', 'INTERVIEWER_DEV_PROFILE=1', '--env', 'INTERVIEWER_DEV_LOCAL_QDRANT=1',
      '--env', 'QDRANT_URL=http://127.0.0.1:16343',
    ]);
    expect(buildPackagedDevOpenEnv({ INTERVIEWER_DEV_PROFILE: '1', QDRANT_URL: 'https://secret@example.com' })).toEqual([
      '--env', 'INTERVIEWER_DEV_PROFILE=1', '--env', 'QDRANT_URL=https://remote.invalid',
    ]);
  });

  it('resolves the electron-builder app executable for the host architecture', () => {
    expect(
      resolvePackagedDevPlan({
        platform: 'darwin',
        arch: 'arm64',
        version: '0.0.37',
        productName: '面试舱',
      })
    ).toEqual({
      appPath: 'dist/v0.0.37/mac-arm64/面试舱.app',
      logDirectory: 'native-build/macos-stt-logs',
      stdoutPath: 'native-build/macos-stt-logs/app.stdout.log',
      stderrPath: 'native-build/macos-stt-logs/app.stderr.log',
      rendererDevServerUrl: 'http://localhost:4927',
      rendererDevServerCommand: 'pnpm',
      rendererDevServerArgs: [
        'exec',
        'tsx',
        './scripts/run-renderer-dev-server.ts',
      ],
      launchCommand: '/usr/bin/open',
      launchArgs: [
        '-n',
        '-W',
        '--stdout',
        'native-build/macos-stt-logs/app.stdout.log',
        '--stderr',
        'native-build/macos-stt-logs/app.stderr.log',
        'dist/v0.0.37/mac-arm64/面试舱.app',
        '--args',
        '--renderer-dev-server-url=http://localhost:4927',
      ],
    });
  });

  it('rejects the packaged development workflow outside macOS', () => {
    expect(() =>
      resolvePackagedDevPlan({
        platform: 'win32',
        arch: 'x64',
        version: '0.0.37',
        productName: '面试舱',
      })
    ).toThrow(/macOS/);
  });

  it('declares the Renderer HMR server separately from the packaged permission Shell', () => {
    const plan = resolvePackagedDevPlan({
      /** 中文：开发启动计划只在 macOS 权限 Bundle 上运行。 */
      platform: 'darwin',
      /** 中文：当前机器使用 Apple Silicon 原生架构。 */
      arch: 'arm64',
      /** 中文：测试打包版本号。 */
      version: '0.0.37',
      /** 中文：测试产品显示名称。 */
      productName: '面试舱',
    });

    expect(plan.rendererDevServerUrl).toBe('http://localhost:4927');
    expect(plan.rendererDevServerArgs).toEqual([
      'exec',
      'tsx',
      './scripts/run-renderer-dev-server.ts',
    ]);
  });

  it('forwards a loopback debugging port to the signed permission app', () => {
    const plan = resolvePackagedDevPlan(
      {
        platform: 'darwin',
        arch: 'arm64',
        version: '0.0.37',
        productName: '面试舱',
      },
      42321
    );

    expect(plan.launchArgs.slice(-4)).toEqual([
      '--args',
      '--renderer-dev-server-url=http://localhost:4927',
      '--remote-debugging-port=42321',
      '--skip-react-devtools-install',
    ]);
  });

  it('rejects an invalid debugging port', () => {
    expect(() =>
      resolvePackagedDevPlan(
        {
          platform: 'darwin',
          arch: 'arm64',
          version: '0.0.37',
          productName: '面试舱',
        },
        70000
      )
    ).toThrow(/调试端口/);
  });

  it('识别同 Bundle 的已安装应用，避免 dev 命令静默落到旧实例', () => {
    const runningProcesses = [
      '/Applications/面试舱.app/Contents/MacOS/面试舱',
      '/Applications/面试舱.app/Contents/Frameworks/面试舱 Helper.app/Contents/MacOS/面试舱 Helper',
      '/Users/developer/Code/interviewer_workspace/ai-interviewer/dist/v0.0.37/mac-arm64/面试舱.app/Contents/MacOS/面试舱',
    ].join('\n');

    expect(
      findConflictingAppPaths({
        /** 中文：模拟 macOS ps 输出的进程命令行。 */
        psOutput: runningProcesses,
        /** 中文：当前 dev 启动器准备运行的打包应用路径。 */
        expectedAppPath:
          '/Users/developer/Code/interviewer_workspace/ai-interviewer/dist/v0.0.37/mac-arm64/面试舱.app',
        /** 中文：用于排除 Electron Helper 子进程的产品名。 */
        productName: '面试舱',
      })
    ).toEqual(['/Applications/面试舱.app']);
  });

  it('同一打包应用已经运行时不报告冲突', () => {
    expect(
      findConflictingAppPaths({
        /** 中文：只包含当前 dev 应用主进程的命令行。 */
        psOutput:
          '/Users/developer/Code/interviewer_workspace/ai-interviewer/dist/v0.0.37/mac-arm64/面试舱.app/Contents/MacOS/面试舱',
        /** 中文：当前 dev 启动器准备运行的打包应用路径。 */
        expectedAppPath:
          '/Users/developer/Code/interviewer_workspace/ai-interviewer/dist/v0.0.37/mac-arm64/面试舱.app',
        /** 中文：用于匹配主进程路径的产品名。 */
        productName: '面试舱',
      })
    ).toEqual([]);
  });

  it('只提取产品主进程路径，排除 Electron Helper 子进程', () => {
    expect(
      findRunningAppPaths({
        /** 中文：模拟应用主进程和多个 Electron Helper 的命令行。 */
        psOutput: [
          '/Applications/面试舱.app/Contents/MacOS/面试舱',
          '/Applications/面试舱.app/Contents/Frameworks/面试舱 Helper.app/Contents/MacOS/面试舱 Helper',
          '/Users/developer/Code/interviewer_workspace/ai-interviewer/dist/v0.0.37/mac-arm64/面试舱.app/Contents/MacOS/面试舱',
        ].join('\n'),
        /** 中文：用于匹配主进程路径的产品名。 */
        productName: '面试舱',
      })
    ).toEqual([
      '/Applications/面试舱.app',
      '/Users/developer/Code/interviewer_workspace/ai-interviewer/dist/v0.0.37/mac-arm64/面试舱.app',
    ]);
  });
});

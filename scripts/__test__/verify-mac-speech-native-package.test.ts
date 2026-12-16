// macOS Speech 原生模块发布包门禁测试。
import { describe, expect, it, vi } from 'vitest';

import {
  parseMacSpeechVerificationArgs,
  verifyMacSpeechNativePackage,
} from '../verify-mac-speech-native-package';

const createDeps = () => ({
  exists: vi.fn(() => true),
  containsLegacyHelper: vi.fn(() => false),
  readUsageDescriptions: vi.fn(() => ({ microphone: true, speech: true })),
  readBinaryArch: vi.fn(() => 'arm64'),
  readTeamIdentifier: vi.fn((path: string) =>
    path.endsWith('.node') ? 'TEAM123' : 'TEAM123'
  ),
});

describe('verifyMacSpeechNativePackage', () => {
  it('accepts the pnpm argument separator', () => {
    expect(
      parseMacSpeechVerificationArgs(['--', '/tmp/面试舱.app', 'arm64'])
    ).toEqual({ appPath: '/tmp/面试舱.app', expectedArch: 'arm64' });
  });
  it('accepts a complete package with matching identity', () => {
    expect(() =>
      verifyMacSpeechNativePackage({
        appPath: '/tmp/面试舱.app',
        expectedArch: 'arm64',
        deps: createDeps(),
      })
    ).not.toThrow();
  });

  it('rejects a missing native module', () => {
    const deps = createDeps();
    deps.exists.mockReturnValue(false);
    expect(() =>
      verifyMacSpeechNativePackage({
        appPath: '/tmp/面试舱.app',
        expectedArch: 'arm64',
        deps,
      })
    ).toThrow(/macSpeechNative\.node/);
  });

  it('rejects a legacy helper artifact', () => {
    const deps = createDeps();
    deps.containsLegacyHelper.mockReturnValue(true);
    expect(() =>
      verifyMacSpeechNativePackage({
        appPath: '/tmp/面试舱.app',
        expectedArch: 'arm64',
        deps,
      })
    ).toThrow(/legacy helper/);
  });

  it('rejects architecture and Team ID mismatches', () => {
    const archDeps = createDeps();
    archDeps.readBinaryArch.mockReturnValue('x86_64');
    expect(() =>
      verifyMacSpeechNativePackage({
        appPath: '/tmp/面试舱.app',
        expectedArch: 'arm64',
        deps: archDeps,
      })
    ).toThrow(/architecture/);

    const teamDeps = createDeps();
    teamDeps.readTeamIdentifier
      .mockReturnValueOnce('APPTEAM')
      .mockReturnValueOnce('NODETEAM');
    expect(() =>
      verifyMacSpeechNativePackage({
        appPath: '/tmp/面试舱.app',
        expectedArch: 'arm64',
        deps: teamDeps,
      })
    ).toThrow(/Team ID/);
  });

  it('rejects missing privacy usage descriptions', () => {
    const deps = createDeps();
    deps.readUsageDescriptions.mockReturnValue({
      microphone: true,
      speech: false,
    });
    expect(() =>
      verifyMacSpeechNativePackage({
        appPath: '/tmp/面试舱.app',
        expectedArch: 'arm64',
        deps,
      })
    ).toThrow(/usage descriptions/);
  });
});

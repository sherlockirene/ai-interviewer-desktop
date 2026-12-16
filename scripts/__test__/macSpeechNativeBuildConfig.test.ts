// macOS Speech 原生模块的本机架构选择规则测试。
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { resolveMacSpeechBuildArch } from '../macSpeechNativeBuildConfig';

describe('resolveMacSpeechBuildArch', () => {
  it.each([
    {
      hardwareArch: 'arm64',
      nodeArch: 'arm64',
      translated: false,
      expected: 'arm64',
    },
    {
      hardwareArch: 'x86_64',
      nodeArch: 'x64',
      translated: false,
      expected: 'x64',
    },
  ] as const)(
    'selects $expected for native $hardwareArch hardware',
    ({ expected, ...input }) => {
      expect(resolveMacSpeechBuildArch(input)).toBe(expected);
    }
  );

  it('rejects a Rosetta Node runtime on Apple Silicon', () => {
    expect(() =>
      resolveMacSpeechBuildArch({
        hardwareArch: 'arm64',
        nodeArch: 'x64',
        translated: true,
      })
    ).toThrow(/Rosetta/);
  });

  it('rejects mismatched hardware and Node architectures', () => {
    expect(() =>
      resolveMacSpeechBuildArch({
        hardwareArch: 'x86_64',
        nodeArch: 'arm64',
        translated: false,
      })
    ).toThrow(/x86_64.*arm64/);
  });

  it('rejects unknown hardware architectures', () => {
    expect(() =>
      resolveMacSpeechBuildArch({
        hardwareArch: 'riscv64',
        nodeArch: 'arm64',
        translated: false,
      })
    ).toThrow(/riscv64/);
  });
});

describe('macSpeechNative build contract', () => {
  it('declares a target-architecture N-API module with required frameworks', () => {
    const addonRoot = resolve('src/main/stt/native/macos-addon');
    const bindingPath = resolve(addonRoot, 'binding.gyp');

    expect(existsSync(bindingPath)).toBe(true);
    const binding = readFileSync(bindingPath, 'utf8');
    expect(binding).toContain('macSpeechNative');
    expect(binding).toContain('target_arch');
    expect(binding).toContain('-framework Speech');
    expect(binding).toContain('-framework AVFoundation');
    expect(binding).toContain('-framework CoreAudio');
    expect(binding).not.toContain('-arch arm64');
  });
});

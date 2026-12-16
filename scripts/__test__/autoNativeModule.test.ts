// Regression test for loading the native build helper consistently on Node 20.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('auto-native module contract', () => {
  it('uses an explicit ESM extension in every package script', () => {
    const packageJson = JSON.parse(
      readFileSync(resolve('package.json'), 'utf8')
    ) as { scripts: Record<string, string> };

    expect(existsSync(resolve('scripts/auto-native.mjs'))).toBe(true);
    expect(packageJson.scripts['auto-native']).toContain('auto-native.mjs');
    expect(packageJson.scripts['auto-native-node']).toContain('auto-native.mjs');
    expect(packageJson.scripts['auto-native-electron']).toContain(
      'auto-native.mjs'
    );
  });

  it('declares the Node 20 release baseline used by native builds', () => {
    const packageJson = JSON.parse(
      readFileSync(resolve('package.json'), 'utf8')
    ) as { engines?: { node?: string } };

    expect(readFileSync(resolve('.nvmrc'), 'utf8').trim()).toBe('20.20.0');
    expect(packageJson.engines?.node).toBe('>=20.19.0');
  });

  it('builds and caches macSpeechNative for both runtime modes', () => {
    const script = readFileSync(resolve('scripts/auto-native.mjs'), 'utf8');

    expect(script).toContain('macSpeechNative.node');
    expect(script).toContain("'mac-speech'");
    expect(script).toContain('ensureMacSpeechNativeBuilt');
  });

  it('uses the same ABI version for the macSpeech cache and runtime loader', () => {
    const script = readFileSync(resolve('scripts/auto-native.mjs'), 'utf8');

    // 中文：缓存标记必须和原生模块导出的 ABI 版本一致，避免旧二进制被误认为可用。
    expect(script).toContain("nativeApiVersion: '6'");
    expect(script).toContain("meta.nativeApiVersion !== '6'");
  });
});

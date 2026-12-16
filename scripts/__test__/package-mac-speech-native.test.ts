// macOS 发布命令只构建进程内原生模块的契约测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
  scripts: Record<string, string>;
};

describe('macOS Speech native packaging', () => {
  it.each([
    'package:prod:mac:adhoc',
    'package:prod:mac:developerid',
  ])('uses the shared native build in %s', scriptName => {
    expect(packageJson.scripts[scriptName]).toContain('auto-native-electron');
    expect(packageJson.scripts[scriptName]).not.toContain(
      'build:stt-helper:macos'
    );
  });

  it('removes local release publisher commands', () => {
    expect(packageJson.scripts['release:mac:adhoc:publish']).toBeUndefined();
    expect(packageJson.scripts['release:mac:publish']).toBeUndefined();
    expect(packageJson.scripts['release:publish']).toBeUndefined();
  });

  it('does not expose legacy helper commands or environment variables', () => {
    const serialized = JSON.stringify(packageJson.scripts);
    expect(serialized).not.toContain('SpeechSttHelper');
    expect(serialized).not.toContain('MAC_SPEECH_STT_');
    expect(packageJson.scripts['build:stt-helper:macos']).toBeUndefined();
  });

  it('keeps stable development signing in the shared packaging entry', () => {
    const source = readFileSync(resolve('scripts/packageMacAdhoc.ts'), 'utf8');

    expect(source).toContain('resolveMacCodeSigningPlan');
    expect(source).toContain('signingPlan.deepSignArgs');
    expect(source).toContain('signingPlan.finalSignArgs');
  });

  it('signs the bundled speech addon before signing the outer app', () => {
    const source = readFileSync(resolve('scripts/packageMacAdhoc.ts'), 'utf8');
    const nativePathIndex = source.indexOf(
      "'Contents/Resources/native-build/electron/mac-speech/macSpeechNative.node'"
    );
    const nativeSignIndex = source.indexOf(
      '...signingPlan.nativeSignArgs',
      nativePathIndex
    );
    const appSignIndex = source.indexOf(
      "run('codesign', [...signingPlan.deepSignArgs, appPath]);"
    );

    expect(nativePathIndex).toBeGreaterThanOrEqual(0);
    expect(nativeSignIndex).toBeGreaterThan(nativePathIndex);
    expect(nativeSignIndex).toBeLessThan(appSignIndex);
  });
});

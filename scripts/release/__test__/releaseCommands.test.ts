// 对外发布只有统一的全平台 CI 入口；本地命令只构建测试包。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scripts } from '../../../package.json';

describe('public release commands', () => {
  it('keeps only all-platform uploader commands', () => {
    expect(scripts['release:upload-oss']).toBe('tsx scripts/release/uploadRelease.ts all');
    expect(scripts['release:upload-oss:mac']).toBeUndefined();
    expect(scripts['release:upload-oss:windows']).toBeUndefined();
    expect(scripts['release:upload-github']).toBe('tsx scripts/release/uploadGithubRelease.ts all');
    expect(scripts['release:upload-github:mac']).toBeUndefined();
    expect(scripts['release:upload-github:windows']).toBeUndefined();
    expect(scripts['release:windows']).toBe('tsx scripts/release/releaseWindows.ts');
  });
  it('checks tag before Mac packaging and records the successful output', () => {
    expect(scripts['release:mac:adhoc']).toBe('tsx scripts/release/releaseMac.ts');
    const source = readFileSync('scripts/release/releaseMac.ts', 'utf8');
    expect(source.indexOf('resolveReleaseIdentity(root)')).toBeLessThan(source.indexOf("runPnpm(['run', 'package:prod:mac:adhoc'])"));
    expect(source).toContain('writeReleaseManifest');
  });
});

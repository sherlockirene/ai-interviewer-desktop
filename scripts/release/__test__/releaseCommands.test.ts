// 对外命令不接受版本覆盖，保留旧 Mac 打包器并明确三个上传入口。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scripts } from '../../../package.json';

describe('public release commands', () => {
  it('routes platform uploads through validated orchestration', () => {
    expect(scripts['release:upload-oss']).toBe('tsx scripts/release/uploadRelease.ts all');
    expect(scripts['release:upload-oss:mac']).toBe('tsx scripts/release/uploadRelease.ts mac');
    expect(scripts['release:upload-oss:windows']).toBe('tsx scripts/release/uploadRelease.ts windows');
    expect(scripts['release:windows']).toBe('tsx scripts/release/releaseWindows.ts');
  });
  it('checks tag before Mac packaging and records the successful output', () => {
    expect(scripts['release:mac:adhoc']).toBe('tsx scripts/release/releaseMac.ts');
    const source = readFileSync('scripts/release/releaseMac.ts', 'utf8');
    expect(source.indexOf('resolveReleaseIdentity(root)')).toBeLessThan(source.indexOf("runPnpm(['run', 'package:prod:mac:adhoc'])"));
    expect(source).toContain('writeReleaseManifest');
  });
});

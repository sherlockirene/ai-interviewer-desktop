// 中文：legacy 发布入口已禁用，不得调用外部 GitHub 写接口。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('GitHub 发布测试的文件系统隔离', () => {
  it('legacy publisher 明确退出且不再包含上传调用', () => {
    const source = readFileSync(resolve('scripts/__test__/publishToGithub.test.ts'), 'utf8');
    const publisher = readFileSync(resolve('scripts/publishToGithub.mjs'), 'utf8');
    expect(source).toContain('release_legacy_publisher_disabled');
    expect(publisher).toContain('release_legacy_publisher_disabled');
    expect(publisher).not.toContain('release upload');
  });
});

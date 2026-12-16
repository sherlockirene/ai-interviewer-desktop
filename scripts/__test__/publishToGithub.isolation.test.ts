// 中文：安全守门不执行发布测试；禁止测试清理真实工作区产物。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('GitHub 发布测试的文件系统隔离', () => {
  it('夹具必须使用独立临时项目，不能递归删除真实 dist', () => {
    const source = readFileSync(resolve('scripts/__test__/publishToGithub.test.ts'), 'utf8');
    expect(source).toContain('mkdtempSync');
    expect(source).not.toMatch(/rmSync\(path\.join\(process\.cwd\(\),\s*["']dist["']/);
  });
});

// 发布测试不允许递归删除真实 dist，所有夹具必须拥有独立临时根目录。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('release fixture ownership', () => {
  it('never deletes the workspace dist directory from uploader tests', () => {
    const source = readFileSync(new URL('./upload-to-oss.test.ts', import.meta.url), 'utf8');
    expect(source).not.toContain('fs.rmSync(path.join(process.cwd(), "dist")');
    expect(source).toContain('mkdtempSync');
  });
});

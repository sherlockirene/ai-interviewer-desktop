// 复习工作区和专注页使用明确路径的路由结构测试。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('review plan routes', () => {
  it('注册工作区、明确计划路径和独立专注复习路径', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/renderer/app/routes.tsx'),
      'utf8'
    );

    expect(source).toContain('path="/review"');
    expect(source).toContain('path="/review/plans/:planId"');
    expect(source).toContain('path="/review/practice/:sessionId"');
    expect(source).toContain('ReviewPlanWorkspaceContainer');
    expect(source).toContain('ReviewPracticePageContainer');
  });
});

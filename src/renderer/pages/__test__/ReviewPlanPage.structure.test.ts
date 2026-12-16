// 全局复习页必须自行管理滚动，避免路由切换污染面试页面。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const rendererRoot = resolve(__dirname, '../..');

describe('ReviewPlanPage layout structure', () => {
  it('锁定应用根节点并由复习页内部滚动', () => {
    const globals = readFileSync(resolve(rendererRoot, 'globals.css'), 'utf8');
    const page = readFileSync(
      resolve(rendererRoot, 'pages/ReviewPlanWorkspace.container.tsx'),
      'utf8'
    );
    const shell = readFileSync(
      resolve(
        rendererRoot,
        'features/reviewPlan/ui/pageShell/ReviewPlanPageShell.tsx'
      ),
      'utf8'
    );

    expect(globals).toMatch(/html,\s*body,\s*#root\s*\{[^}]*overflow:\s*hidden/s);
    expect(shell).toContain('data-testid="review-plan-scroll-region"');
    expect(`${page}\n${shell}`).not.toContain('<HeaderBar');
  });

  it('为 macOS 窗口控制区和专注复习内容保留安全距离', () => {
    const shell = readFileSync(
      resolve(
        rendererRoot,
        'features/reviewPlan/ui/pageShell/ReviewPlanPageShell.tsx'
      ),
      'utf8'
    );
    const practiceRoute = readFileSync(
      resolve(
        rendererRoot,
        'features/reviewPlan/ReviewPlanPracticeRoute.tsx'
      ),
      'utf8'
    );

    expect(shell).toContain('pt-7');
    expect(practiceRoute).toContain('data-review-practice-safe-area');
    expect(practiceRoute).toContain('返回复习总览');
  });
});

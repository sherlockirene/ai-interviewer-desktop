import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** 中文：读取仓库源码，验证 Storybook 不经由功能 barrel 引入重型模块。 */
const readSource = (/** 中文：相对于前端子仓根目录的源码路径。 */ path: string) => {
  const absolutePath = resolve(process.cwd(), path);
  expect(existsSync(absolutePath), `${path} 应存在`).toBe(true);
  return readFileSync(absolutePath, 'utf8');
};

describe('Storybook dependency boundaries', () => {
  it('通知和 Debug 只依赖轻量预算诊断，不加载 Token 估算器', () => {
    const notificationSource = readSource(
      'src/renderer/application/flows/ai/aiTaskTerminalNotification.ts'
    );
    const debugSource = readSource('src/lib/debug/aiTaskDebugError.ts');

    expect(notificationSource).toContain('aiContextBudgetDiagnostics');
    expect(debugSource).toContain('aiContextBudgetDiagnostics');
    expect(notificationSource).not.toContain(
      "from 'lib/ai/context/aiContextBudget'"
    );
    expect(debugSource).not.toContain(
      "from 'lib/ai/context/aiContextBudget'"
    );
  });

  it('预算通知 Story 用轻量错误类型，不加载完整预算执行模块', () => {
    const budgetStory = readSource(
      'src/renderer/shared/ui/NotificationHost/__storybooks__/AiPreflightBudget.stories.tsx'
    );

    expect(budgetStory).toContain('lib/ai/context/aiContextBudgetError');
    expect(budgetStory).not.toContain(
      "from 'lib/ai/context/aiContextBudget'"
    );
    const errorSource = readSource(
      'src/lib/ai/context/aiContextBudgetError.ts'
    );
    expect(errorSource).not.toContain('estimateTextTokens');
    expect(errorSource).not.toContain('js-tiktoken');
  });

  it('设置页 Story 直接导入实现文件，不经过循环转发 barrel', () => {
    const navigationStory = readSource(
      'src/renderer/app/__storybooks__/SettingsPageNavigationFrame.stories.tsx'
    );
    const workspaceStory = readSource(
      'src/renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsWorkspace.stories.tsx'
    );
    const directImport = 'renderer/features/settings/ui/SettingsPage';

    expect(navigationStory).toContain(directImport);
    expect(workspaceStory).toContain(directImport);
    expect(navigationStory).not.toContain("from 'renderer/features/settings'");
    expect(workspaceStory).not.toContain("from '../..'");
  });

  it('复盘面板只静态依赖轻量 facade，确认时再加载计划运行时', () => {
    const directionsContainer = readSource(
      'src/renderer/features/reviewPlan/ui/journey/ReviewPlanDirectionsContainer.tsx'
    );
    const facadeModule = readSource(
      'src/renderer/application/runtime/bootstrap/reviewPlanFacade.ts'
    );
    const runtimeModule = readSource(
      'src/renderer/application/runtime/bootstrap/reviewPlanRuntime.ts'
    );

    expect(directionsContainer).toContain("from 'renderer/application/runtime/bootstrap/reviewPlanFacade'");
    expect(directionsContainer).not.toContain(
      "from 'renderer/application/runtime/bootstrap/reviewPlanRuntime'"
    );
    expect(directionsContainer).toMatch(
      /import\s*\(\s*['"]renderer\/application\/runtime\/bootstrap\/reviewPlanRuntime['"]\s*\)/
    );
    expect(facadeModule).toContain('createPreloadReviewPlanFacade');
    expect(runtimeModule).toContain("from './reviewPlanFacade'");
  });
});

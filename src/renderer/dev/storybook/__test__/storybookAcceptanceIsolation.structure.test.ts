import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** 中文：读取验收隔离配置，保证验收入口不依赖普通 Story 列表。 */
const readAcceptanceSource = (
  /** 中文：相对于前端子仓根目录的配置路径。 */
  path: string
) => {
  const absolutePath = resolve(process.cwd(), path);
  expect(existsSync(absolutePath), `${path} 应存在`).toBe(true);
  return readFileSync(absolutePath, 'utf8');
};

describe('Full Application Story 隔离边界', () => {
  it('串行浏览器测试独立初始化并清理账户和通知运行时', () => {
    const config = readAcceptanceSource('vitest.acceptance.config.ts');
    expect(config).toContain('fileParallelism: false');
    const setup = readAcceptanceSource('.storybook-acceptance/vitest.setup.ts');
    expect(setup).toContain("from './preview'");
    const harness = readAcceptanceSource('src/renderer/app/__storybooks__/acceptance/AcceptanceHarness.tsx');
    expect(harness).toContain('installFullApplicationAcceptanceRuntime');
    const packageSource = JSON.parse(readAcceptanceSource('package.json'));
    expect(packageSource.scripts['lint:storybook-boundaries']).toContain('generate-acceptance-stories.ts --check');
  });
  it('验收配置只加载正式全应用和登记的能力场景，不扫描普通或实验 Story', () => {
    const config = readAcceptanceSource('.storybook-acceptance/main.ts');

    expect(config).toContain(
      '../src/renderer/app/__storybooks__/FullApplicationAcceptance.stories.tsx'
    );
    expect(config).not.toMatch(/src\/\*\*/);
    expect(config).not.toContain('experimentalStories');
    expect(config).not.toContain('videoStories');
    expect(config).toContain('acceptance/AcceptanceOverview.mdx');
  });

  it('实验 Story 使用独立目录和 Storybook 配置', () => {
    const config = readAcceptanceSource('.storybook-experiments/main.ts');
    const preview = readAcceptanceSource('.storybook-experiments/preview.ts');

    expect(config).toContain(
      '../src/renderer/experimentalStories/**/*.stories.'
    );
    expect(config).not.toContain('FullApplicationAcceptance');
    expect(preview).not.toContain("from '../.storybook/preview'");
    expect(preview).not.toContain('.storybook-acceptance');
  });

  it('验收预览只加载生产主题，不继承普通 Story 的全局装饰器', () => {
    const preview = readAcceptanceSource('.storybook-acceptance/preview.ts');

    expect(preview).toContain("'../output.tailwind.css'");
    expect(preview).toContain("'../src/renderer/shared/ui/theme/theme.css'");
    expect(preview).not.toContain("from '../.storybook/preview'");
    expect(preview).not.toContain('ensureStorybookAppMock');
    expect(preview).not.toContain('experimentalStories');
  });

  it('验收入口仍渲染正式应用根与正式路由树', () => {
    const story = readAcceptanceSource(
      'src/renderer/app/__storybooks__/FullApplicationAcceptance.stories.tsx'
    );

    expect(story).toContain("from './acceptance/AcceptanceHarness'");
    const harness = readAcceptanceSource('src/renderer/app/__storybooks__/acceptance/AcceptanceHarness.tsx');
    expect(harness).toContain("from '../../AppRoot'");
    expect(harness).toContain("from '../../routes'");
    expect(story).not.toContain('experimentalStories');
    expect(story).not.toContain('videoStories');
  });

  it('间接数据依赖和新增场景也纳入门禁，不只检查原顶层入口', () => {
    const guard = readAcceptanceSource('scripts/check-storybook-boundaries.ts');
    expect(guard).toContain('checkAcceptanceDependencies');
    const fixture = readAcceptanceSource('src/renderer/dev/storybook/fullApplicationAcceptanceReviewPlan.ts');
    expect(fixture).not.toContain('renderer/videoStories');
    const preview = readAcceptanceSource('.storybook-acceptance/preview.ts');
    expect(preview).toContain('fontScale');
    expect(preview).toContain('accent');
    expect(preview).not.toContain('FULL_APPLICATION_ACCEPTANCE_SCENARIO_OPTIONS');
  });

  it('结构检查与包脚本提供可重复的边界门禁', () => {
    const packageSource = readAcceptanceSource('package.json');
    const agentGuide = readAcceptanceSource('AGENTS.md');
    const structureCheck = readAcceptanceSource('structure-check.ts');
    const hardcodedStringCheck = readAcceptanceSource(
      'scripts/check-hardcoded-strings.ts'
    );

    expect(packageSource).toContain('check-storybook-boundaries.ts');
    expect(packageSource).toContain('storybook:acceptance');
    expect(packageSource).toContain('storybook:experiments');
    expect(packageSource).toContain('--host 127.0.0.1 -p 6008');
    expect(packageSource).toContain('--host 127.0.0.1 -p 6009');
    expect(packageSource).not.toContain('--host 0.0.0.0');
    expect(structureCheck).toContain("  'experimentalStories',");
    expect(hardcodedStringCheck).toContain("  'experimentalStories',");
    expect(agentGuide).toContain('Full Application');
    expect(agentGuide).toContain('experimentalStories');
    expect(agentGuide).toContain('storybook:experiments');
  });

  it('选中态对比 Story 复用正式控件且只在实验入口加载', () => {
    const story = readAcceptanceSource(
      'src/renderer/experimentalStories/SelectedStateComparison.stories.tsx'
    );

    expect(story).toContain('InterviewReplayListFilters');
    expect(story).toContain('PendingQuestionEditor');
    expect(story).toContain("title: 'Experimental/Selection States'");
    expect(story).toContain("'tint-outline'");
    expect(story).toContain("'raised-neutral'");
    expect(story).toContain("'solid-accent'");
    expect(story).toContain('selectedStateComparison.css');
  });
});

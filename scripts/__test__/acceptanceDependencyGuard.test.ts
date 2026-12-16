// 中文：用最小依赖图验证验收门禁能阻断间接实验/普通 Story 依赖。
import { describe, expect, it } from 'vitest';

describe('生产验收递归依赖门禁', () => {
  it('Docs 样式只能控制说明根容器滚动，不能修改生产页面', async () => {
    const { inspectAcceptanceSource: inspect } = await import('../acceptanceDependencyGuard');
    const path = '/repo/.storybook-acceptance/docs.css';
    expect(inspect(path, '#storybook-docs { height:100%; overflow-y:auto; }').issues).toEqual([]);
    expect(inspect(path, 'body { overflow:auto; }').issues.length).toBeGreaterThan(0);
    expect(inspect(path, '#storybook-docs { background:red; }').issues.length).toBeGreaterThan(0);
  });
  it('拒绝 Preview 装饰器、产品视觉属性和 DOM 样式写入', async () => {
    const { inspectAcceptanceSource: inspect } = await import('../acceptanceDependencyGuard');
    const preview = '/repo/.storybook-acceptance/preview.ts';
    const harness = '/repo/src/renderer/app/__storybooks__/acceptance/AcceptanceHarness.tsx';
    for (const source of [
      'export default { decorators: [(Story) => React.createElement(Story)] };',
      'document.body.style.background = "red";',
      'document.body.classList.add("custom-theme");',
    ]) expect(inspect(preview, source).issues.length).toBeGreaterThan(0);
    for (const source of [
      'const view = <AppRoot style={{background:"red"}} />;',
      'const view = <AppRoot className="custom-theme" />;',
      'const view = <AppRoot {...props} />;',
    ]) expect(inspect(harness, source).issues.length).toBeGreaterThan(0);
  });
  it('读取 MDX 和 CSS 依赖并拒绝数据模块复制产品界面', async () => {
    const guard = await import('../acceptanceDependencyGuard');
    const inspect = Reflect.get(guard, 'inspectAcceptanceSource');
    expect(inspect).toBeTypeOf('function');
    expect(inspect('/repo/docs.mdx', "import * as Preview from '../.storybook/preview';\n<Meta />").imports).toContain('../.storybook/preview');
    expect(inspect('/repo/style.css', "@import url('../experimentalStories/test.css');").imports).toContain('../experimentalStories/test.css');
    expect(inspect('/repo/style.css', '@import url(../experimentalStories/test.css);').imports).toContain('../experimentalStories/test.css');
    expect(inspect('/repo/src/renderer/dev/storybook/data.tsx', 'const view = <div>复制页面</div>;').issues).toHaveLength(1);
    expect(inspect('/repo/src/renderer/app/__storybooks__/acceptance/acceptanceStoryFactory.tsx', 'const view = <UnapprovedPage />;').issues).toHaveLength(1);
  });
  it('拒绝同目录未登记 Story 和间接普通 Preview', async () => {
    const { checkAcceptanceDependencies } = await import('../acceptanceDependencyGuard');
    const entry = '/repo/src/renderer/app/__storybooks__/FullApplicationAcceptance.stories.tsx';
    const graph: Record<string,string[]> = {
      [entry]: ['/repo/src/renderer/app/__storybooks__/Unapproved.stories.tsx', '/repo/src/renderer/dev/storybook/helper.ts'],
      '/repo/src/renderer/dev/storybook/helper.ts': ['/repo/.storybook/preview.ts'],
    };
    expect(checkAcceptanceDependencies([entry], path => graph[path] ?? [], value => value)).toHaveLength(2);
  });
  it('检查间接依赖并允许生产宿主与中立数据', async () => {
    const { checkAcceptanceDependencies } = await import('../acceptanceDependencyGuard');
    const graph: Record<string, string[]> = {
      'acceptance/entry.tsx': ['renderer/app/AppRoot', 'renderer/dev/storybook/data'],
      'renderer/app/AppRoot': [],
      'renderer/dev/storybook/data': ['renderer/videoStories/fixture'],
    };
    expect(checkAcceptanceDependencies(['acceptance/entry.tsx'], path => graph[path] ?? [], value => value)).toEqual([
      expect.stringContaining('renderer/videoStories/fixture'),
    ]);
    graph['renderer/dev/storybook/data'] = ['renderer/dev/storybook/fixtures/plan'];
    expect(checkAcceptanceDependencies(['acceptance/entry.tsx'], path => graph[path] ?? [], value => value)).toEqual([]);
  });
  it('拒绝未获允许的普通 Story 和实验样式，即使依赖存在循环', async () => {
    const { checkAcceptanceDependencies } = await import('../acceptanceDependencyGuard');
    const graph: Record<string, string[]> = { entry: ['helper'], helper: ['entry', 'renderer/foo/__storybooks__/preview', 'renderer/experimentalStories/colors.css'] };
    expect(checkAcceptanceDependencies(['entry'], path => graph[path] ?? [], value => value)).toHaveLength(2);
  });
});

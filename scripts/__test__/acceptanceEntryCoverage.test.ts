// 中文：生产入口登记门禁按真实源码解析和矩阵语义校验，不启动生产运行时。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AcceptanceMatrixDocs } from '../../src/renderer/app/__storybooks__/acceptance/AcceptanceMatrixDocs';
import * as coverage from '../acceptanceDependencyGuard';
import {
  ACCEPTANCE_GAPS,
  ACCEPTANCE_SCENES,
} from '../../src/renderer/dev/storybook/fullApplicationAcceptanceMatrix';

/** 中文：测试使用最小生产入口源码，覆盖提取规则而非伪造 UI。 */
const sources = {
  routes: '<Route path="*"><Route path="/" /><Route path="/review/:id" /><Route path="/dev/test" /></Route>',
  settingsFrame: "const isSettings = location.pathname === '/settings';",
  settingsSections: "function resolveSettingsSectionNavItems() { const labels = { general: text.general }; }",
  settingsPage: "const sectionNavItems = useMemo(() => { const categories = resolveSettingsSectionNavItems(listSettingsSections()); const account = { id: 'account', label: text.account }; return [account, ...categories]; }, []);",
};

const inventory = {
  routes: ['/', '/review/:id', '/settings'],
  settingsSections: ['general', 'account'],
};

/** 中文：覆盖声明只携带正式入口与准备位置，省略无关业务数据。 */
const scenes = [
  { route: '/', preparation: { kind: 'ready' } },
  { route: '/settings', preparation: { kind: 'settings', section: 'general' } },
  { route: '/settings', preparation: { kind: 'settings', section: 'account' } },
  { route: '/review/example', preparation: { kind: 'ready' } },
];

describe('生产入口与视觉验收覆盖', () => {
  it('现有边界命令必须同时执行生产入口覆盖门禁', () => {
    const script = readFileSync('scripts/check-storybook-boundaries.ts', 'utf8');
    expect(script).toContain('readProductionAcceptanceEntries({');
    expect(script).toContain('checkAcceptanceEntryCoverage(');
    expect(script).toContain('Object.values(ACCEPTANCE_SCENES)');
    expect(script).toContain('ACCEPTANCE_GAPS');
  });
  it('提供可执行的入口读取和覆盖校验，不以手写页面清单替代', () => {
    expect(coverage.readProductionAcceptanceEntries).toBeTypeOf('function');
    expect(coverage.checkAcceptanceEntryCoverage).toBeTypeOf('function');
  });

  it('提取正式路由、设置分类与独立设置入口，排除开发路由', () => {
    expect(coverage.readProductionAcceptanceEntries(sources)).toEqual(inventory);
  });

  it('具体场景路径可以覆盖参数路由', () => {
    expect(coverage.checkAcceptanceEntryCoverage(inventory, scenes, [])).toEqual([]);
  });

  it('使用正式路由优先级，静态页面不能误算成参数页覆盖', () => {
    expect(coverage.checkAcceptanceEntryCoverage({
      routes: ['/review/:id', '/review/new'], settingsSections: [],
    }, [{ route: '/review/new', preparation: { kind: 'ready' } }], []))
      .toEqual([expect.stringContaining('/review/:id')]);
  });

  it('正式路由的可选参数与末尾斜线保持相同匹配语义', () => {
    expect(coverage.checkAcceptanceEntryCoverage({
      routes: ['/review/:id?'], settingsSections: [],
    }, [{ route: '/review/', preparation: { kind: 'ready' } }], []))
      .toEqual([]);
  });

  it('新增路由或分类未登记时拦截', () => {
    const issues = coverage.checkAcceptanceEntryCoverage({
      routes: [...inventory.routes, '/new-page'],
      settingsSections: [...inventory.settingsSections, 'new-category'],
    }, scenes, []);
    expect(issues).toEqual(expect.arrayContaining([
      expect.stringContaining('/new-page'),
      expect.stringContaining('new-category'),
    ]));
  });

  it('只允许精确入口且有原因的缺口代替场景，不接受泛泛说明', () => {
    const expanded = { ...inventory, routes: [...inventory.routes, '/new-page'] };
    expect(coverage.checkAcceptanceEntryCoverage(expanded, scenes, [
      { capability: '新页面', reason: '尚需固定入口' },
    ])).toEqual([expect.stringContaining('/new-page')]);
    expect(coverage.checkAcceptanceEntryCoverage(expanded, scenes, [
      { capability: '新页面', reason: '尚需夹具', entry: { kind: 'route', path: '/new-page' } },
    ])).toEqual([]);
    expect(coverage.checkAcceptanceEntryCoverage(expanded, scenes, [
      { capability: '新页面', reason: ' ', entry: { kind: 'route', path: '/new-page' } },
    ])).toEqual(expect.arrayContaining([expect.stringContaining('原因')]));
  });

  it('设置分类缺口绑定精确分类', () => {
    expect(coverage.checkAcceptanceEntryCoverage(inventory, scenes.filter(
      scene => scene.preparation.section !== 'account'
    ), [
      { capability: '账户', reason: '尚需固定场景', entry: { kind: 'settings-section', section: 'account' } },
    ])).toEqual([]);
  });

  it('直接在正式导航数组中增加分类也必须被发现', () => {
    const page = sources.settingsPage.replace('return [account, ...categories]',
      "return [account, { id: 'extra', label: text.extra }, ...categories]");
    expect(coverage.readProductionAcceptanceEntries({ ...sources, settingsPage: page }).settingsSections).toContain('extra');
  });

  it('Docs 展示精确入口缺口，而不是隐藏成泛泛的状态说明', () => {
    expect(renderToStaticMarkup(createElement(AcceptanceMatrixDocs))).toContain('/review/plans/:planId');
  });

  it('删除生产入口后场景或缺口不能继续宣称覆盖', () => {
    const issues = coverage.checkAcceptanceEntryCoverage(inventory, [
      ...scenes,
      { route: '/removed', preparation: { kind: 'ready' } },
      { route: '/settings', preparation: { kind: 'settings', section: 'removed' } },
    ], [
      { capability: '旧页面', reason: '旧缺口', entry: { kind: 'route', path: '/old' } },
    ]);
    expect(issues).toHaveLength(3);
  });

  it('已经有场景的精确缺口必须移除，避免说明持续过期', () => {
    expect(coverage.checkAcceptanceEntryCoverage(inventory, scenes, [
      { capability: '账户', reason: '旧缺口', entry: { kind: 'settings-section', section: 'account' } },
    ])).toEqual([expect.stringContaining('已有场景')]);
  });

  it.each([
    { ...sources, routes: '<Route path={dynamicPath} />' },
    { ...sources, settingsSections: 'const labels = getLabels();' },
    { ...sources, settingsSections: 'function resolveSettingsSectionNavItems() { const labels = { ...other }; }' },
    { ...sources, settingsFrame: 'const isSettings = checkSettings(location);' },
    { ...sources, settingsPage: sources.settingsPage.replace('...categories', '...getOtherCategories()') },
  ])('无法静态确认入口时明确失败，不静默放行', source => {
    expect(() => coverage.readProductionAcceptanceEntries(source)).toThrow();
  });

  it('当前真实生产入口均有场景或精确缺口', () => {
    const read = (path: string) => readFileSync(path, 'utf8');
    const real = coverage.readProductionAcceptanceEntries({
      routes: read('src/renderer/app/routes.tsx'),
      settingsFrame: read('src/renderer/app/SettingsPageNavigationFrame.tsx'),
      settingsSections: read('src/renderer/features/settings/ui/SettingsPage/SettingsPageSections.tsx'),
      settingsPage: read('src/renderer/features/settings/ui/SettingsPage.tsx'),
    });
    expect(real.routes).toContain('/review/plans/:planId');
    expect(real.settingsSections).toHaveLength(7);
    expect(coverage.checkAcceptanceEntryCoverage(real, Object.values(ACCEPTANCE_SCENES), ACCEPTANCE_GAPS)).toEqual([]);
  });
});

// @vitest-environment jsdom
// 中文：账户引导定位完整设置分类，不再依赖主页面账户菜单或旧伸缩面板。
import { afterEach, expect, it, vi } from 'vitest';
import { getServerSettingsSteps } from '../settingsTourSteps';

afterEach(() => { document.body.innerHTML = ''; });

it('登录与套餐步骤都定位账户分类，准备时等待完整表单出现', async () => {
  const navigation = document.createElement('button');
  navigation.dataset.testid = 'settings-section-nav-account';
  const click = vi.fn(() => {
    const billing = document.createElement('section');
    billing.dataset.testid = 'settings-billing-section';
    document.body.append(billing);
  });
  navigation.onclick = click;
  document.body.append(navigation);
  const result = getServerSettingsSteps({ textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {} });
  expect(result.steps[1].target).toBe('[data-testid="settings-billing-section"]');
  await result.steps[0].before?.({} as never);
  expect(click).toHaveBeenCalledOnce();
  expect(document.querySelector('[data-testid="settings-billing-section"]')).not.toBeNull();
});

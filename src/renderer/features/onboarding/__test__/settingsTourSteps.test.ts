// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';

afterEach(() => { document.body.innerHTML = ''; });
import { resolveShimmerTarget, getServerSettingsSteps, getByokSettingsSteps, type SettingsTourContext } from '../settingsTourSteps';

/**
 * resolveShimmerTarget unit tests.
 *
 * Bug 1: domain 'text' should map to store key 'ai' for providerSourceByDomain lookup.
 * Bug 2: domain 'embedding' should use data-embedding-provider-id (not data-provider-id).
 * Bug 3 (no bug): domain 'stt' already works correctly.
 */

const mockProviderSourceByDomain = {
  ai: { openai: 'server' as const, ollama: 'byok' as const },
  embedding: { openai: 'server' as const, ollama: 'byok' as const },
  stt: { macos: 'local' as const, 'tencent-asr': 'server' as const },
};

/** 中文：模拟完整账户分类挂载，不替代导航准备逻辑。 */
function mountBillingTarget(account: HTMLButtonElement): HTMLDivElement {
  const surface = document.createElement('div');
  surface.dataset.settingsSectionFrame = 'account';
  const billing = document.createElement('section');
  billing.dataset.testid = 'settings-billing-section';
  surface.append(billing, account);
  document.body.append(surface);
  return surface;
}

describe('settings workspace tour navigation', () => {
  it('提交步骤聚光整个表单，让验证失败提示和重试输入始终可见', () => {
    const result = getByokSettingsSteps({ textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {} });
    const submit = result.steps.find(step => step.target === '[data-testid="byok-add-submit"]');
    expect(submit?.spotlightTarget).toBe('[data-testid="byok-add-form"]');
  });
  it('账户分类内容挂载后才允许定位，不依赖主菜单伸缩动画', async () => {
    const account = document.createElement('button');
    account.dataset.testid = 'settings-section-nav-account';
    document.body.append(account);
    let ready = false;
    const preparation = getServerSettingsSteps({ textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {} }, true).steps[0].before?.({} as never)?.then(() => { ready = true; });
    for (let frame = 0; frame < 4; frame++) await new Promise(resolve => requestAnimationFrame(resolve));
    expect(ready).toBe(false);
    mountBillingTarget(account);
    await preparation;
    expect(ready).toBe(true);
  });
  it.each(['server', 'byok'] as const)('离开账户后进入 %s 能力时只切换正式分类', async mode => {
    const account = document.createElement('button');
    account.dataset.testid = 'settings-section-nav-account';
    const accountClick = vi.fn();
    account.onclick = accountClick;
    const provider = document.createElement('button');
    provider.dataset.testid = 'settings-section-nav-provider';
    document.body.append(account, provider);
    const result = (mode === 'server' ? getServerSettingsSteps : getByokSettingsSteps)({
      textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {},
    });
    await result.steps.find(step => step.target === '[data-testid="settings-text-cards"]')?.before?.({} as never);
    expect(accountClick).not.toHaveBeenCalled();
  });
  it('离开新增表单步骤时通过原取消动作关闭弹窗，避免遮挡能力卡片', async () => {
    const provider = document.createElement('button');
    provider.dataset.testid = 'settings-section-nav-provider';
    const dialog = document.createElement('div');
    dialog.dataset.testid = 'byok-add-dialog';
    const cancel = document.createElement('button');
    cancel.dataset.testid = 'byok-add-cancel';
    const close = vi.fn(() => dialog.remove());
    cancel.addEventListener('click', close);
    dialog.append(cancel);
    document.body.append(provider, dialog);
    const result = getByokSettingsSteps({ textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {} });
    await result.steps.find(step => step.target === '[data-testid="settings-text-cards"]')?.before?.({} as never);
    expect(close).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-testid="byok-add-dialog"]')).toBeNull();
  });
  it('reentering billing selects the account category without removing its content', async () => {
    const account = document.createElement('button');
    account.dataset.testid = 'settings-section-nav-account';
    const clicks = vi.fn();
    account.addEventListener('click', clicks);
    document.body.append(account);
    const result = getServerSettingsSteps({ textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {} }, true);
    mountBillingTarget(account);
    await result.steps[0].before?.({} as never);
    expect(clicks).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-testid="settings-billing-section"]')).not.toBeNull();
  });
  it('waits for the routed settings navigation to mount before preparing billing', async () => {
    const result = getServerSettingsSteps({
      textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {},
    });
    const clicks = vi.fn();
    const prepare = result.steps[0].before?.({} as never);
    // 中文：整页设置的懒加载晚于子引导挂载，不能把尚未挂载当成无需导航。
    await new Promise(resolve => setTimeout(resolve, 40));
    const account = document.createElement('button');
    account.dataset.testid = 'settings-section-nav-account';
    account.addEventListener('click', clicks);
    document.body.append(account);
    mountBillingTarget(account);
    await prepare;
    expect(clicks).toHaveBeenCalledOnce();
  });
  it('opens a collapsed BYOK form before form or submit and never toggles it closed', async () => {
    const toggle = document.createElement('button');
    const provider = document.createElement('button');
    provider.dataset.testid = 'settings-section-nav-provider';
    toggle.dataset.testid = 'byok-add-toggle';
    const clicks = vi.fn(() => {
      const form = document.createElement('div');
      form.dataset.testid = 'byok-add-form';
      document.body.append(form);
    });
    toggle.addEventListener('click', clicks);
    document.body.append(provider, toggle);
    const result = getByokSettingsSteps({
      textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {},
    });
    for (const target of ['byok-add-form', 'byok-add-submit']) {
      await result.steps.find(step => step.target === '[data-testid="' + target + '"]')?.before?.({} as never);
      expect(document.querySelector('[data-testid="byok-add-form"]')).not.toBeNull();
    }
    expect(clicks).toHaveBeenCalledOnce();
  });
  it('opens account and services before locating server tour targets', async () => {
    const account = document.createElement('button');
    account.dataset.testid = 'settings-section-nav-account';
    const provider = document.createElement('button');
    provider.dataset.testid = 'settings-section-nav-provider';
    document.body.append(account, provider);
    const accountClick = vi.fn();
    const providerClick = vi.fn();
    const embedding = document.createElement('button');
    embedding.dataset.testid = 'settings-provider-tab-embedding';
    document.body.append(embedding);
    const embeddingClick = vi.fn();
    embedding.addEventListener('click', embeddingClick);
    account.addEventListener('click', accountClick);
    provider.addEventListener('click', providerClick);
    const result = getServerSettingsSteps({
      textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {},
    }, true);
    mountBillingTarget(account);
    const accountStep = result.steps.find(step => step.id === 'billing');
    const providerStep = result.steps.find(step => step.target === '[data-testid="settings-text-cards"]');
    expect(accountStep?.before).toBeTypeOf('function');
    expect(providerStep?.before).toBeTypeOf('function');
    await accountStep?.before?.({} as never);
    await providerStep?.before?.({} as never);
    await result.steps.find(step => step.target === '[data-testid="settings-embedding-cards"]')?.before?.({} as never);
    expect(accountClick).toHaveBeenCalledOnce();
    expect(providerClick).toHaveBeenCalledTimes(2);
    expect(embeddingClick).toHaveBeenCalledOnce();
    account.remove(); provider.remove(); embedding.remove();
  });
});

describe('resolveShimmerTarget', () => {
  describe('text/LLM domain', () => {
    it('prefers byok provider when preferredSource is byok', () => {
      const result = resolveShimmerTarget(
        'text',
        ['openai', 'ollama'],
        'byok',
        mockProviderSourceByDomain,
      );
      expect(result).toBe('[data-provider-id="ollama"] [data-testid="provider-card-select"]');
    });

    it('prefers server provider when preferredSource is server', () => {
      const result = resolveShimmerTarget(
        'text',
        ['ollama', 'openai'],
        'server',
        mockProviderSourceByDomain,
      );
      expect(result).toBe('[data-provider-id="openai"] [data-testid="provider-card-select"]');
    });

    it('falls back to first provider when no match for preferredSource', () => {
      const result = resolveShimmerTarget(
        'text',
        ['openai'],
        'byok', // openai is 'server' in the mock, no 'byok' available
        mockProviderSourceByDomain,
      );
      expect(result).toBe('[data-provider-id="openai"] [data-testid="provider-card-select"]');
    });

    it('returns null when no providers available', () => {
      const result = resolveShimmerTarget(
        'text',
        [],
        'byok',
        mockProviderSourceByDomain,
      );
      expect(result).toBeNull();
    });
  });

  describe('embedding domain', () => {
    it('uses data-embedding-provider-id attribute', () => {
      const result = resolveShimmerTarget(
        'embedding',
        ['ollama'],
        'byok',
        mockProviderSourceByDomain,
      );
      expect(result).toBe('[data-embedding-provider-id="ollama"] [data-testid="provider-card-select"]');
    });

    it('prefers byok provider when preferredSource is byok', () => {
      const result = resolveShimmerTarget(
        'embedding',
        ['openai', 'ollama'],
        'byok',
        mockProviderSourceByDomain,
      );
      expect(result).toBe('[data-embedding-provider-id="ollama"] [data-testid="provider-card-select"]');
    });
  });

  describe('stt domain', () => {
    it('uses data-stt-provider-id and stt-provider-select', () => {
      const result = resolveShimmerTarget(
        'stt',
        ['macos'],
        'byok',
        mockProviderSourceByDomain,
      );
      expect(result).toBe('[data-stt-provider-id="macos"] [data-testid="stt-provider-select"]');
    });

    it('prefers server provider when preferredSource is server', () => {
      const result = resolveShimmerTarget(
        'stt',
        ['macos', 'tencent-asr'],
        'server',
        mockProviderSourceByDomain,
      );
      expect(result).toBe('[data-stt-provider-id="tencent-asr"] [data-testid="stt-provider-select"]');
    });
  });
});

const mockCtx: SettingsTourContext = {
  textProviders: ['openai', 'ollama'],
  embeddingProviders: ['openai'],
  sttProviders: ['macos', 'tencent-asr'],
  providerSourceByDomain: mockProviderSourceByDomain,
};

const emptyCtx: SettingsTourContext = {
  textProviders: [],
  embeddingProviders: [],
  sttProviders: [],
  providerSourceByDomain: mockProviderSourceByDomain,
};

describe('getServerSettingsSteps', () => {
  describe('login step insertion', () => {
    it('inserts login step when not authenticated', () => {
      const result = getServerSettingsSteps(mockCtx, false);
      expect(result.steps).toHaveLength(5);
      expect(result.steps[0].target).toBe('[data-testid="settings-billing-section"]');
      expect(result.steps[0].title).toBeDefined();
    });

    it('omits login step when authenticated', () => {
      const result = getServerSettingsSteps(mockCtx, true);
      expect(result.steps).toHaveLength(4);
      // First step should be billing (not login)
      expect(result.steps[0].target).toBe('[data-testid="settings-billing-section"]');
    });

    it('sets login shimmer target at index 0 when not authenticated', () => {
      const result = getServerSettingsSteps(mockCtx, false);
      expect(result.shimmerTargets[0]).toBe('[data-testid="auth-login-submit-button"]');
    });

    it('has no login shimmer when authenticated', () => {
      const result = getServerSettingsSteps(mockCtx, true);
      expect(result.shimmerTargets[0]).toBeNull(); // billing step
    });
  });

  describe('steps/shimmerTargets alignment', () => {
    it('shimmerTargets length equals steps length (not authenticated)', () => {
      const result = getServerSettingsSteps(mockCtx, false);
      expect(result.shimmerTargets).toHaveLength(result.steps.length);
    });

    it('shimmerTargets length equals steps length (authenticated)', () => {
      const result = getServerSettingsSteps(mockCtx, true);
      expect(result.shimmerTargets).toHaveLength(result.steps.length);
    });

    it('billing step shimmer is null', () => {
      const result = getServerSettingsSteps(mockCtx, false);
      // billing is index 1 when login is present
      expect(result.shimmerTargets[1]).toBeNull();
    });

    it('LLM step shimmer targets server provider', () => {
      const result = getServerSettingsSteps(mockCtx, true);
      // LLM is index 1 when authenticated (no login step)
      expect(result.shimmerTargets[1]).toBe('[data-provider-id="openai"] [data-testid="provider-card-select"]');
    });

    it('STT step shimmer targets server provider', () => {
      const result = getServerSettingsSteps(mockCtx, true);
      // STT is index 3 when authenticated
      expect(result.shimmerTargets[3]).toBe('[data-stt-provider-id="tencent-asr"] [data-testid="stt-provider-select"]');
    });
  });

  describe('empty providers', () => {
    it('returns null shimmer for all domain steps when no providers', () => {
      const result = getServerSettingsSteps(emptyCtx, true);
      // indices: 0=billing(null), 1=LLM, 2=embedding, 3=STT
      expect(result.shimmerTargets[1]).toBeNull();
      expect(result.shimmerTargets[2]).toBeNull();
      expect(result.shimmerTargets[3]).toBeNull();
    });
  });
});

describe('getByokSettingsSteps', () => {
  describe('login step insertion', () => {
    it('does not require login for local or BYOK configuration', () => {
      const result = getByokSettingsSteps(mockCtx);
      expect(result.steps).toHaveLength(6);
      expect(result.steps[0].target).toBe('[data-testid="byok-add-toggle"]');
      expect(result.steps.some(step => step.id === 'login')).toBe(false);
    });

    it('omits login step when authenticated', () => {
      const result = getByokSettingsSteps(mockCtx);
      expect(result.steps).toHaveLength(6);
      expect(result.steps[0].target).toBe('[data-testid="byok-add-toggle"]');
    });

    it('does not highlight login when configuring BYOK anonymously', () => {
      const result = getByokSettingsSteps(mockCtx);
      expect(result.shimmerTargets[0]).toBe('[data-testid="byok-add-toggle"]');
    });
  });

  describe('steps/shimmerTargets alignment', () => {
    it('shimmerTargets length equals steps length (not authenticated)', () => {
      const result = getByokSettingsSteps(mockCtx);
      expect(result.shimmerTargets).toHaveLength(result.steps.length);
    });

    it('shimmerTargets length equals steps length (authenticated)', () => {
      const result = getByokSettingsSteps(mockCtx);
      expect(result.shimmerTargets).toHaveLength(result.steps.length);
    });

    it('BYOK toggle/form/submit shimmer targets are correct', () => {
      const result = getByokSettingsSteps(mockCtx);
      // 中文：BYOK 从新增开始，不经过账户页。
      expect(result.shimmerTargets[0]).toBe('[data-testid="byok-add-toggle"]');
      expect(result.shimmerTargets[1]).toBe('[data-testid="byok-add-form"]');
      expect(result.shimmerTargets[2]).toBe('[data-testid="byok-add-submit"]');
    });

    it('LLM step shimmer targets byok provider', () => {
      const result = getByokSettingsSteps(mockCtx);
      expect(result.shimmerTargets[3]).toBe('[data-provider-id="ollama"] [data-testid="provider-card-select"]');
    });
  });
});

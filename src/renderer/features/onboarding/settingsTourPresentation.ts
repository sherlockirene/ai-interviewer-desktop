import type { Step } from 'react-joyride';

/** 中文：读取正式表单的验证锁定状态，不另建凭据验证真相源。 */
export function isSettingsTourValidationPending(): boolean {
  return (
    document.querySelector<HTMLFieldSetElement>('[data-testid="byok-add-form"]')
      ?.disabled === true
  );
}

/** 中文：结束引导或离开新增流程时复用正式取消动作；验证中不强制关闭。 */
export function closeSettingsTourOverlays(): void {
  closeByokDialog();
}

/** 中文：仅关闭新增表单，完整账户分类不再持有账户浮层。 */
function closeByokDialog(): void {
  const cancel = document.querySelector<HTMLButtonElement>(
    '[data-testid="byok-add-dialog"] [data-testid="byok-add-cancel"]'
  );
  if (!isSettingsTourValidationPending() && cancel && !cancel.disabled)
    cancel.click();
}

/** 中文：有界等待路由或账户视图挂载，等待失败交给现有引导异常处理。 */
function waitForSettingsElement(
  /** 中文：正式页面已有的导航或面板定位选择器。 */
  selector: string
): Promise<HTMLElement> {
  return new Promise<HTMLElement>((resolve, reject) => {
    const existing = document.querySelector<HTMLElement>(selector);
    if (existing) {
      resolve(existing);
      return;
    }
    const observer = new MutationObserver(() => {
      const button = document.querySelector<HTMLElement>(selector);
      if (!button) return;
      observer.disconnect();
      clearTimeout(timeout);
      resolve(button);
    });
    // 中文：有界等待；页面未能挂载时交给已有异常退出流程，不永久持有观察器。
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(new Error('Settings navigation did not mount'));
    }, 3000);
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

/** 中文：引导定位前只切换展示分类，等待 React 提交，不改 Provider 或凭据选择。 */
export const prepareSettingsStep = async (
  /** 中文：引导的现有 DOM 定位目标。 */
  target: Step['target'],
  /** 中文：引导实例是否仍存活；异步等待后必须重查，不能打开已退出流程的浮层。 */
  isActive: () => boolean = () => true
): Promise<void> => {
  if (!isActive()) return;
  const isAddFormStep =
    target === '[data-testid="byok-add-form"]' ||
    target === '[data-testid="byok-add-submit"]';
  // 中文：离开新增步骤只调用既有取消入口清理草稿，不直接操作凭据或移除 DOM。
  if (!isAddFormStep) {
    closeByokDialog();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  }
  if (!isActive()) return;
  // 中文：登录与余额共享完整账户分类；步骤身份由引导 id 区分，不依赖旧面板。
  const isAccountStep =
    typeof target === 'string' &&
    target.includes('[data-testid="settings-billing-section"]');
  const category = isAccountStep ? 'account' : 'provider';
  const navigationSelector =
    category === 'account'
      ? '[data-testid="settings-section-nav-account"]'
      : '[data-testid="settings-section-nav-provider"]';
  // 中文：路由和子引导同时启动；整页懒加载完成前不能跳过分类切换。
  const navigation = await waitForSettingsElement(navigationSelector);
  if (!isActive()) return;
  navigation.click();
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  if (category === 'account') {
    // 中文：等待账户分类提交真实表单节点，保证聚光与显示内容一致。
    await waitForSettingsElement('[data-testid="settings-billing-section"]');
    if (!isActive()) return;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  }
  if (!isActive()) return;
  if (category === 'provider') {
    const domain =
      target === '[data-testid="settings-embedding-cards"]'
        ? 'embedding'
        : target === '[data-testid="settings-stt-cards"]'
          ? 'stt'
          : 'text';
    document
      .querySelector<HTMLButtonElement>(
        `[data-testid="settings-provider-tab-${domain}"]`
      )
      ?.click();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    if (!isActive()) return;
    // 中文：表单可从前进或后退进入，重复准备不能折叠已展开表单。
    if (
      isAddFormStep &&
      !document.querySelector('[data-testid="byok-add-form"]')
    ) {
      document
        .querySelector<HTMLButtonElement>('[data-testid="byok-add-toggle"]')
        ?.click();
      await new Promise<void>(resolve =>
        requestAnimationFrame(() => resolve())
      );
    }
  }
};

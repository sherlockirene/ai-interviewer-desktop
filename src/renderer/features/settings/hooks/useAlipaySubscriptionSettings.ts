/** 中文：商用资质取得前仅用于开发/沙箱验收，暂不投入正式业务。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AlipayPendingUpgrade,
  AlipaySubscriptionPlanSummary,
  AlipaySubscriptionSnapshot,
  AlipaySubscriptionUpgradeCheckout,
} from 'shared/billing/alipaySubscription';
import { sortAlipaySubscriptionPlans } from '../model/alipaySubscriptionPlanOrder';

/** 中文：支付宝官方订阅沙箱工作台，固定入口不从服务端或用户输入读取。 */
const ALIPAY_SANDBOX_SUBSCRIPTION_WORKBENCH_URL =
  'https://b.alipay.com/page/checkout-management/subscription-test/sandbox';

/** 中文：订阅账户设置的异步视图状态，不保存或推断服务端套餐权益。 */
export interface AlipaySubscriptionSettingsState {
  /** 中文：从公开套餐目录读取的可展示套餐。 */
  plans: AlipaySubscriptionPlanSummary[];
  /** 中文：服务端确认的当前订阅与待签约信息。 */
  snapshot: AlipaySubscriptionSnapshot | null;
  /** 中文：初次读取公开套餐和账户订阅时显示加载状态。 */
  isLoading: boolean;
  /** 中文：当前正在创建签约链接的套餐 ID。 */
  creatingPlanId: string | null;
  /** 中文：正在提交关闭自动续费请求。 */
  isCancelling: boolean;
  /** 中文：读取数据失败时由界面显示的通用错误。 */
  loadError: boolean;
  /** 中文：签约、打开支付宝或取消失败时显示的通用错误。 */
  actionError: boolean;
  /** 中文：签约或取消成功后的非敏感操作反馈。 */
  actionComplete:
    | 'checkout'
    | 'upgrade-checkout'
    | 'cancelled'
    | 'sandbox-import-copied'
    | 'sandbox-workbench-ready'
    | 'upgrade-sandbox-workbench-ready'
    | null;
  /** 中文：服务端返回的有效签约链接，仅保存在当前页面内存。 */
  pendingCheckoutUrl: string | null;
  /** 中文：刷新当前状态和套餐目录。 */
  refresh: () => Promise<void>;
  /** 中文：用户主动点击时跳过服务端查单节流，立即核对支付宝状态。 */
  refreshProviderStatus: () => Promise<void>;
  /** 中文：创建服务端签约单并打开服务端返回的安全链接。 */
  createCheckout: (planId: string) => Promise<void>;
  /** 中文：创建当前订阅升档请求并保存服务端返回的差额预览。 */
  createUpgrade: (planId: string) => Promise<boolean>;
  /** 中文：重新打开本次页面已创建的支付宝签约链接。 */
  openPendingCheckout: () => Promise<void>;
  /** 中文：用户确认服务端升级差额后打开付款入口。 */
  openPendingUpgrade: () => Promise<void>;
  /** 中文：把仅沙箱返回的完整拉起链复制到系统剪贴板，用于支付宝工作台导入。 */
  copySandboxImportSchema: () => Promise<void>;
  /** 中文：打开支付宝官方订阅沙箱工作台，不打开当前不可用的沙箱短链。 */
  openSandboxWorkbench: () => Promise<void>;
  /** 中文：将当前订阅设置为周期结束后取消。 */
  cancelAtPeriodEnd: () => Promise<void>;
  /** 中文：清除短暂操作反馈。 */
  clearActionFeedback: () => void;
}

/** 中文：通过正式 preload API 读取账户订阅数据并执行订阅操作。 */
export const useAlipaySubscriptionSettings = (
  /** 中文：只有已认证账户才请求当前订阅和允许发起签约。 */
  isAuthenticated: boolean,
  /** 中文：待签约状态转为生效后刷新共享账户额度。 */
  onSubscriptionActivated?: () => void | Promise<void>
): AlipaySubscriptionSettingsState => {
  const [plans, setPlans] = useState<AlipaySubscriptionPlanSummary[]>([]);
  const [snapshot, setSnapshot] = useState<AlipaySubscriptionSnapshot | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [creatingPlanId, setCreatingPlanId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [actionComplete, setActionComplete] = useState<
    | 'checkout'
    | 'upgrade-checkout'
    | 'cancelled'
    | 'sandbox-import-copied'
    | 'sandbox-workbench-ready'
    | 'upgrade-sandbox-workbench-ready'
    | null
  >(null);
  const [pendingCheckoutUrl, setPendingCheckoutUrl] = useState<string | null>(
    null
  );
  const requestVersion = useRef(0);
  const activeRequests = useRef(0);
  const syncedPeriod = useRef<string | null>(null);
  const onActivatedRef = useRef(onSubscriptionActivated);
  onActivatedRef.current = onSubscriptionActivated;

  const refresh = useCallback(
    async (
      /** 中文：静默轮询不触发加载态或错误提示，且不会并发发起。 */
      silent = false,
      /** 中文：用户手动刷新时跳过服务端到支付宝查单的节流间隔。 */
      forceProviderRefresh = false
    ) => {
      if (silent && activeRequests.current > 0) return;
      const version = ++requestVersion.current;
      activeRequests.current += 1;
      if (!silent) setIsLoading(true);
      if (!silent) setLoadError(false);
      try {
        const api = window.App?.alipaySubscription;
        if (!api) throw new Error('subscription_api_unavailable');
        const [nextPlans, nextSnapshot] = await Promise.all([
          silent ? Promise.resolve(null) : api.listPlans(),
          isAuthenticated
            ? api.getMine(forceProviderRefresh)
            : Promise.resolve(null),
        ]);
        if (version !== requestVersion.current) return;
        const active = nextSnapshot?.subscription;
        const period = active
          ? `${active.id}:${active.currentPeriodStart}:${active.planId}:${active.monthlyAmountCents}`
          : null;
        if (period && period !== syncedPeriod.current) {
          void Promise.resolve()
            .then(() => onActivatedRef.current?.())
            .catch(() => {
              if (syncedPeriod.current === period) syncedPeriod.current = null;
            });
        }
        syncedPeriod.current = period;
        if (nextPlans) setPlans(sortAlipaySubscriptionPlans(nextPlans));
        setSnapshot(nextSnapshot);
        setPendingCheckoutUrl(
          nextSnapshot?.pendingCheckout?.checkoutUrl ?? null
        );
      } catch {
        if (version !== requestVersion.current) return;
        if (!silent) setLoadError(true);
        if (!isAuthenticated) setSnapshot(null);
      } finally {
        activeRequests.current -= 1;
        if (version === requestVersion.current && !silent) setIsLoading(false);
      }
    },
    [isAuthenticated]
  );

  const refreshProviderStatus = useCallback(
    () => refresh(false, true),
    [refresh]
  );

  useEffect(() => {
    void refresh();
    return () => {
      requestVersion.current += 1;
    };
  }, [refresh]);

  const hasPendingCheckout = Boolean(
    snapshot?.pendingCheckout || snapshot?.pendingUpgrade
  );
  useEffect(() => {
    if (!isAuthenticated || !hasPendingCheckout) return;
    const update = () => {
      void refresh(true);
    };
    const timer = window.setInterval(update, 5000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [isAuthenticated, hasPendingCheckout, refresh]);

  const clearActionFeedback = useCallback(() => {
    setActionError(false);
    setActionComplete(null);
  }, []);

  const createCheckout = useCallback(
    async (planId: string) => {
      if (!isAuthenticated || creatingPlanId) return;
      setCreatingPlanId(planId);
      setActionError(false);
      setActionComplete(null);
      try {
        const api = window.App?.alipaySubscription;
        if (!api) throw new Error('subscription_api_unavailable');
        const checkout = await api.createCheckout({ planId });
        setSnapshot(current => ({
          subscription: current?.subscription ?? null,
          pendingCheckout: {
            id: checkout.checkoutId,
            planId: checkout.planId,
            amountCents: checkout.amountCents,
            points: checkout.points,
            status: 'PENDING',
            checkoutUrl: checkout.checkoutUrl,
            sandboxImportSchema: checkout.sandboxImportSchema,
            expiresAt: checkout.expiresAt,
          },
          pendingUpgrade: current?.pendingUpgrade ?? null,
        }));
        setPendingCheckoutUrl(checkout.checkoutUrl);
        if (checkout.sandboxImportSchema) {
          setActionComplete('sandbox-workbench-ready');
        } else {
          await window.App.external.openExternal(checkout.checkoutUrl);
          setActionComplete('checkout');
        }
      } catch {
        setActionError(true);
      } finally {
        setCreatingPlanId(null);
      }
    },
    [creatingPlanId, isAuthenticated]
  );

  const createUpgrade = useCallback(
    async (planId: string): Promise<boolean> => {
      const active = snapshot?.subscription;
      if (!isAuthenticated || !active || creatingPlanId) return false;
      setCreatingPlanId(planId);
      setActionError(false);
      setActionComplete(null);
      try {
        const api = window.App?.alipaySubscription;
        if (!api) throw new Error('subscription_api_unavailable');
        const upgrade: AlipaySubscriptionUpgradeCheckout =
          await api.createUpgrade({
            subscriptionId: active.id,
            planId,
          });
        const pendingUpgrade: AlipayPendingUpgrade = {
          id: upgrade.upgradeId,
          subscriptionId: upgrade.subscriptionId,
          status: 'PENDING',
          targetPlanId: upgrade.targetPlanId,
          amountCents: upgrade.amountCents,
          pointsToGrant: upgrade.pointsToGrant,
          monthlyAmountCents: upgrade.monthlyAmountCents,
          checkoutUrl: upgrade.checkoutUrl,
          sandboxImportSchema: upgrade.sandboxImportSchema,
          expiresAt: upgrade.expiresAt,
        };
        setSnapshot(current => ({
          subscription: current?.subscription ?? active,
          pendingCheckout: current?.pendingCheckout ?? null,
          pendingUpgrade,
        }));
        return true;
      } catch {
        setActionError(true);
        return false;
      } finally {
        setCreatingPlanId(null);
      }
    },
    [creatingPlanId, isAuthenticated, snapshot?.subscription]
  );

  const openPendingCheckout = useCallback(async () => {
    if (!pendingCheckoutUrl || snapshot?.pendingCheckout?.sandboxImportSchema)
      return;
    setActionError(false);
    try {
      await window.App.external.openExternal(pendingCheckoutUrl);
      setActionComplete('checkout');
    } catch {
      setActionError(true);
    }
  }, [pendingCheckoutUrl, snapshot?.pendingCheckout?.sandboxImportSchema]);

  const openPendingUpgrade = useCallback(async () => {
    const upgrade = snapshot?.pendingUpgrade;
    if (!upgrade?.checkoutUrl || upgrade.status !== 'PENDING') return;
    setActionError(false);
    if (upgrade.sandboxImportSchema) {
      setActionComplete('upgrade-sandbox-workbench-ready');
      return;
    }
    try {
      await window.App.external.openExternal(upgrade.checkoutUrl);
      setActionComplete('upgrade-checkout');
    } catch {
      setActionError(true);
    }
  }, [snapshot?.pendingUpgrade]);

  const copySandboxImportSchema = useCallback(async () => {
    const pendingUpgrade = snapshot?.pendingUpgrade;
    const upgradeExpired = pendingUpgrade?.status === 'CONFIRMING';
    const schema =
      (upgradeExpired ? null : snapshot?.pendingUpgrade?.sandboxImportSchema) ??
      snapshot?.pendingCheckout?.sandboxImportSchema;
    if (!schema) return;
    setActionError(false);
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('clipboard_unavailable');
      }
      await navigator.clipboard.writeText(schema);
      setActionComplete('sandbox-import-copied');
    } catch {
      setActionError(true);
    }
  }, [
    snapshot?.pendingCheckout?.sandboxImportSchema,
    snapshot?.pendingUpgrade?.sandboxImportSchema,
    snapshot?.pendingUpgrade?.status,
  ]);

  const openSandboxWorkbench = useCallback(async () => {
    const pendingUpgrade = snapshot?.pendingUpgrade;
    const upgradeExpired = pendingUpgrade?.status === 'CONFIRMING';
    if (
      !snapshot?.pendingCheckout?.sandboxImportSchema &&
      (!snapshot?.pendingUpgrade?.sandboxImportSchema || upgradeExpired)
    )
      return;
    setActionError(false);
    try {
      await window.App.external.openExternal(
        ALIPAY_SANDBOX_SUBSCRIPTION_WORKBENCH_URL
      );
    } catch {
      setActionError(true);
    }
  }, [
    snapshot?.pendingCheckout?.sandboxImportSchema,
    snapshot?.pendingUpgrade?.sandboxImportSchema,
    snapshot?.pendingUpgrade?.status,
  ]);

  const cancelAtPeriodEnd = useCallback(async () => {
    const subscription = snapshot?.subscription;
    if (!isAuthenticated || !subscription || isCancelling) return;
    setIsCancelling(true);
    setActionError(false);
    setActionComplete(null);
    try {
      const api = window.App?.alipaySubscription;
      if (!api) throw new Error('subscription_api_unavailable');
      await api.cancelAtPeriodEnd(subscription.id);
      setSnapshot(current =>
        current?.subscription
          ? {
              ...current,
              subscription: {
                ...current.subscription,
                cancelAtPeriodEnd: true,
              },
            }
          : current
      );
      setActionComplete('cancelled');
      await refresh();
    } catch {
      setActionError(true);
    } finally {
      setIsCancelling(false);
    }
  }, [isAuthenticated, isCancelling, refresh, snapshot?.subscription]);

  return {
    plans,
    snapshot,
    isLoading,
    creatingPlanId,
    isCancelling,
    loadError,
    actionError,
    actionComplete,
    pendingCheckoutUrl,
    refresh,
    refreshProviderStatus,
    createCheckout,
    createUpgrade,
    openPendingCheckout,
    openPendingUpgrade,
    copySandboxImportSchema,
    openSandboxWorkbench,
    cancelAtPeriodEnd,
    clearActionFeedback,
  };
};
